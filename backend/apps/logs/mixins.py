"""
Audit logging for DRF ViewSets.

`AuditLogMixin` writes an `ActivityLog` row for every successful write a
ViewSet handles, so new endpoints are covered without remembering to call a
logging helper:

- `perform_create` / `perform_update` / `perform_destroy` log CREATE, UPDATE
  (with a field-level before/after diff) and DELETE.
- Anything else that changes data (custom `@action`s, overridden
  `create`/`update`/`destroy`, bulk operations, imports, uploads) and every
  export is caught in `finalize_response` and logged with the request
  payload and response summary.

A view that already logs explicitly (any helper in `apps.logs.utils`) marks
the request as logged, so the safety net never writes a duplicate row.
"""
import json
import logging

from django.core.serializers.json import DjangoJSONEncoder
from django.db import models

from .models import ActivityLog
from .utils import log_activity, mark_audit_logged, was_audit_logged

logger = logging.getLogger(__name__)

SAFE_METHODS = ('GET', 'HEAD', 'OPTIONS')
CRUD_ACTIONS = {
    'create': ActivityLog.Action.CREATE,
    'update': ActivityLog.Action.UPDATE,
    'partial_update': ActivityLog.Action.UPDATE,
    'destroy': ActivityLog.Action.DELETE,
}

# Never written to the log, whatever the model.
SENSITIVE_FIELDS = {'password', 'old_password', 'new_password', 'new_password_confirm',
                    'password_confirm', 'token', 'refresh', 'access', 'secret', 'api_key'}
MAX_VALUE_CHARS = 1000
MAX_PAYLOAD_CHARS = 4000


def _json_safe(value):
    """Make a model field value storable in a JSONField."""
    if isinstance(value, models.Model):
        return value.pk
    if hasattr(value, 'name') and hasattr(value, 'storage'):  # FieldFile
        return value.name or None
    try:
        return json.loads(json.dumps(value, cls=DjangoJSONEncoder))
    except (TypeError, ValueError):
        return str(value)


def clip(value):
    """Keep huge values (rich-text bodies, JSON blobs) from bloating the log."""
    text = value if isinstance(value, str) else json.dumps(value, cls=DjangoJSONEncoder)
    if len(text) <= MAX_VALUE_CHARS:
        return value
    return f'{text[:MAX_VALUE_CHARS]}… ({len(text)} chars)'


def snapshot(instance):
    """Concrete field values of `instance`, sensitive fields masked."""
    data = {}
    for field in instance._meta.concrete_fields:
        name = field.attname
        if field.name in SENSITIVE_FIELDS:
            continue
        data[field.name] = _json_safe(getattr(instance, name, None))
    for field in instance._meta.many_to_many:
        if instance.pk is None:
            continue
        try:
            data[field.name] = sorted(getattr(instance, field.name).values_list('pk', flat=True))
        except Exception:  # unsaved / prefetched oddities: skip, never fail the request
            continue
    return data


def diff(before, after):
    """`{field: {'old': x, 'new': y}}` for fields whose value changed."""
    ignored = {'updated_at', 'modified_at', 'last_modified'}
    changes = {}
    for key in sorted(set(before) | set(after)):
        if key in ignored:
            continue
        old, new = before.get(key), after.get(key)
        if old != new:
            changes[key] = {'old': clip(old), 'new': clip(new)}
    return changes


def sanitize_payload(data):
    """Request body without secrets or file contents, clipped for storage."""
    if data is None:
        return None
    if hasattr(data, 'lists'):  # QueryDict / MultiValueDict
        data = {k: v if len(v) > 1 else v[0] for k, v in data.lists()}
    if isinstance(data, dict):
        clean = {}
        for key, value in data.items():
            if key in SENSITIVE_FIELDS:
                clean[key] = '***'
            elif hasattr(value, 'read'):  # uploaded file
                clean[key] = {'filename': getattr(value, 'name', ''), 'size': getattr(value, 'size', None)}
            else:
                clean[key] = _json_safe(value)
        data = clean
    else:
        data = _json_safe(data)
    text = json.dumps(data, cls=DjangoJSONEncoder)
    if len(text) > MAX_PAYLOAD_CHARS:
        return {'truncated': text[:MAX_PAYLOAD_CHARS], 'length': len(text)}
    return data


def _response_summary(response):
    """Small scalar facts from a response body (counts, ids, errors)."""
    data = getattr(response, 'data', None)
    if not isinstance(data, dict):
        return None
    summary = {}
    for key, value in data.items():
        if isinstance(value, (int, float, bool)) or (isinstance(value, str) and len(value) <= 200):
            summary[key] = value
        elif isinstance(value, list) and key in ('errors', 'ids', 'failed'):
            summary[key] = clip(value)
    return summary or None


class AuditLogMixin:
    """
    Add to any ViewSet that writes data. Optional hooks:

    - `audit_model_name`: label used in the log (defaults to the model class).
    - `audit_label(obj)`: human-readable name of an object.
    - `audit_skip_actions`: action names the safety net must ignore.
    """

    audit_model_name = None
    audit_skip_actions = ()

    # ---- helpers -------------------------------------------------------
    def audit_label(self, obj):
        return str(obj)

    def _audit_model(self):
        queryset = getattr(self, 'queryset', None)
        if queryset is not None:
            return queryset.model
        serializer_class = getattr(self, 'serializer_class', None)
        meta = getattr(serializer_class, 'Meta', None)
        return getattr(meta, 'model', None)

    def _audit_model_name(self):
        if self.audit_model_name:
            return self.audit_model_name
        model = self._audit_model()
        return model.__name__ if model else self.__class__.__name__.replace('ViewSet', '')

    def audit(self, action, description, obj=None, **kwargs):
        """Write one log row for this request (and mark it as logged)."""
        try:
            return log_activity(
                request=self.request,
                action=action,
                description=description,
                model_name=kwargs.pop('model_name', None) or (
                    obj.__class__.__name__ if obj is not None else self._audit_model_name()),
                obj=obj,
                **kwargs,
            )
        except Exception:
            logger.exception('Audit log write failed for %s', description)
            return None

    # ---- CRUD helpers (call these from custom perform_* overrides) ------
    def audit_created(self, obj, description=None):
        return self.audit(
            ActivityLog.Action.CREATE,
            description or f'Created {obj.__class__.__name__}: {self.audit_label(obj)}',
            obj=obj,
            changes={'new': snapshot(obj)},
        )

    def audit_updated(self, obj, before, description=None, extra_changes=None):
        """Log an update; `before` is `snapshot(obj)` taken before saving."""
        changes = diff(before, snapshot(obj))
        if extra_changes:
            changes.update(extra_changes)
        base = description or f'Updated {obj.__class__.__name__}: {self.audit_label(obj)}'
        return self.audit(
            ActivityLog.Action.UPDATE,
            base + (f' ({", ".join(changes)})' if changes else ' (no field changes)'),
            obj=obj,
            changes=changes or None,
        )

    def audit_deleted(self, instance, pk, label, before, description=None):
        """Log a delete; capture pk/label/snapshot before deleting."""
        # Soft deletes keep the row; link the log to it.
        still_exists = type(instance)._base_manager.filter(pk=pk).exists()
        return self.audit(
            ActivityLog.Action.DELETE,
            description or f'Deleted {instance.__class__.__name__}: {label}',
            obj=instance if still_exists else None,
            model_name=instance.__class__.__name__,
            object_repr=label[:200],
            severity=ActivityLog.Severity.WARNING,
            changes={'old': before},
            metadata={'object_id': pk},
        )

    # ---- default CRUD ----------------------------------------------------
    def perform_create(self, serializer):
        super().perform_create(serializer)
        self.audit_created(serializer.instance)

    def perform_update(self, serializer):
        before = snapshot(serializer.instance)
        super().perform_update(serializer)
        self.audit_updated(serializer.instance, before)

    def perform_destroy(self, instance):
        pk, label, before = instance.pk, self.audit_label(instance), snapshot(instance)
        super().perform_destroy(instance)
        self.audit_deleted(instance, pk, label, before)

    # ---- safety net ----------------------------------------------------
    def _infer_action(self, request):
        name = getattr(self, 'action', None) or ''
        if name in CRUD_ACTIONS:
            return CRUD_ACTIONS[name]
        lowered = name.lower()
        if 'export' in lowered or 'download' in lowered:
            return ActivityLog.Action.EXPORT
        if 'import' in lowered:
            return ActivityLog.Action.IMPORT
        if 'bulk_delete' in lowered or 'bulk-delete' in lowered:
            return ActivityLog.Action.BULK_DELETE
        if 'bulk' in lowered:
            return ActivityLog.Action.BULK_UPDATE
        if 'upload' in lowered or request.FILES:
            return ActivityLog.Action.FILE_UPLOAD
        if 'restore' in lowered:
            return ActivityLog.Action.RESTORE
        if 'delete' in lowered or request.method == 'DELETE':
            return ActivityLog.Action.DELETE
        if request.method == 'POST' and name in ('', 'create'):
            return ActivityLog.Action.CREATE
        return ActivityLog.Action.UPDATE

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        try:
            self._audit_fallback(request, response)
        except Exception:
            logger.exception('Audit fallback failed')
        return response

    def _audit_fallback(self, request, response):
        if response.status_code >= 400 or was_audit_logged(request):
            return
        name = getattr(self, 'action', None) or ''
        if name in self.audit_skip_actions:
            return
        is_export = 'export' in name.lower() or 'download' in name.lower()
        if request.method in SAFE_METHODS and not is_export:
            return

        action = self._infer_action(request)
        model_name = self._audit_model_name()
        lookup = {k: v for k, v in self.kwargs.items()} if getattr(self, 'kwargs', None) else {}
        target = f' {", ".join(f"{k}={v}" for k, v in lookup.items())}' if lookup else ''
        metadata = {'view_action': name or request.method.lower()}
        if lookup:
            metadata['lookup'] = lookup
        if request.method in SAFE_METHODS:
            params = {k: v for k, v in request.query_params.items()}
            if params:
                metadata['query'] = params
        else:
            payload = sanitize_payload(getattr(request, 'data', None))
            if payload:
                metadata['payload'] = payload
        summary = _response_summary(response)
        if summary:
            metadata['result'] = summary

        self.audit(
            action,
            f'{ActivityLog.Action(action).label} {model_name}{target} via {name or request.method}',
            model_name=model_name,
            severity=(ActivityLog.Severity.WARNING
                      if action in (ActivityLog.Action.BULK_DELETE, ActivityLog.Action.DELETE)
                      else ActivityLog.Severity.INFO),
            metadata=metadata,
        )
        mark_audit_logged(request)

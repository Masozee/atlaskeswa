"""
Utility functions for activity logging
"""
from .models import ActivityLog


AUDIT_FLAG = '_audit_logged'


def mark_audit_logged(request):
    """Flag a request as audit-logged so the ViewSet safety net skips it."""
    for target in (request, getattr(request, '_request', None)):
        if target is not None:
            try:
                setattr(target, AUDIT_FLAG, True)
            except AttributeError:
                pass


def was_audit_logged(request):
    return bool(getattr(request, AUDIT_FLAG, False))


def get_client_ip(request):
    """Extract client IP from request"""
    x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    if x_forwarded_for:
        ip = x_forwarded_for.split(',')[0].strip()
    else:
        ip = request.META.get('REMOTE_ADDR')
    return ip


def log_activity(
    request,
    action,
    description,
    model_name='',
    object_repr='',
    obj=None,
    severity=ActivityLog.Severity.INFO,
    changes=None,
    metadata=None
):
    """
    Create an activity log entry.

    Args:
        request: The HTTP request object
        action: ActivityLog.Action choice
        description: Human-readable description of the action
        model_name: Name of the model being acted upon
        object_repr: String representation of the object
        obj: The model instance (optional, for content_type)
        severity: ActivityLog.Severity choice
        changes: Dict of before/after values
        metadata: Additional context data
    """
    from django.contrib.contenttypes.models import ContentType

    user = getattr(request, 'user', None)
    user = user if user is not None and user.is_authenticated else None
    username = user.email if user else 'anonymous'

    log_data = {
        'user': user,
        'username': username,
        'action': action,
        'severity': severity,
        'description': description,
        'model_name': model_name,
        'object_repr': object_repr,
        'ip_address': get_client_ip(request),
        'user_agent': request.META.get('HTTP_USER_AGENT', '')[:500],
        'request_method': request.method,
        'request_path': request.path[:500],
        'changes': changes,
        'metadata': metadata,
    }

    # Add content type if object is provided
    if obj is not None:
        log_data['content_type'] = ContentType.objects.get_for_model(obj)
        # object_id is a PositiveIntegerField: only integer keys fit.
        if isinstance(obj.pk, int):
            log_data['object_id'] = obj.pk
        if not object_repr:
            log_data['object_repr'] = str(obj)[:200]

    entry = ActivityLog.objects.create(**log_data)
    mark_audit_logged(request)
    return entry


def log_create(request, obj, description=None):
    """Log a CREATE action"""
    model_name = obj.__class__.__name__
    desc = description or f'Created {model_name}: {obj}'
    return log_activity(
        request=request,
        action=ActivityLog.Action.CREATE,
        description=desc,
        model_name=model_name,
        obj=obj,
    )


def log_update(request, obj, description=None, changes=None):
    """Log an UPDATE action"""
    model_name = obj.__class__.__name__
    desc = description or f'Updated {model_name}: {obj}'
    return log_activity(
        request=request,
        action=ActivityLog.Action.UPDATE,
        description=desc,
        model_name=model_name,
        obj=obj,
        changes=changes,
    )


def log_delete(request, obj, description=None):
    """Log a DELETE action"""
    model_name = obj.__class__.__name__
    desc = description or f'Deleted {model_name}: {obj}'
    return log_activity(
        request=request,
        action=ActivityLog.Action.DELETE,
        description=desc,
        model_name=model_name,
        object_repr=str(obj)[:200],
    )


def log_soft_delete(request, obj, description=None):
    """Log a DELETE action for a soft delete (row still exists).

    Unlike `log_delete`, this passes `obj` so the log keeps a content_type /
    object_id link back to the trashed row — the row is still there, so the
    link stays resolvable and the trash bin can be joined to its audit trail.
    """
    model_name = obj.__class__.__name__
    desc = description or f'Moved {model_name} to trash: {obj}'
    return log_activity(
        request=request,
        action=ActivityLog.Action.DELETE,
        description=desc,
        model_name=model_name,
        obj=obj,
    )


def log_restore(request, obj, description=None):
    """Log a RESTORE action (row brought back out of the trash)."""
    model_name = obj.__class__.__name__
    desc = description or f'Restored {model_name} from trash: {obj}'
    return log_activity(
        request=request,
        action=ActivityLog.Action.RESTORE,
        description=desc,
        model_name=model_name,
        obj=obj,
    )


def log_bulk_soft_delete(request, objs, description=None):
    """Log a BULK_DELETE action for a batch soft delete."""
    objs = list(objs)
    model_name = objs[0].__class__.__name__ if objs else 'DynamicSurveyResponse'
    desc = description or f'Moved {len(objs)} {model_name} rows to trash'
    return log_activity(
        request=request,
        action=ActivityLog.Action.BULK_DELETE,
        description=desc,
        model_name=model_name,
        object_repr=', '.join(str(o) for o in objs)[:200],
        metadata={'ids': [o.pk for o in objs]},
    )


def _survey_label(survey):
    """Human-readable label for either Survey or DynamicSurveyResponse.

    DynamicSurveyResponse.service is nullable; fall back to template name
    so logging never crashes on a service-less response.
    """
    service = getattr(survey, 'service', None)
    if service is not None:
        return f'service: {service.name}'
    template = getattr(survey, 'template', None)
    if template is not None:
        return f'template: {template.name}'
    return f'#{survey.pk}'


def log_survey_submit(request, survey):
    """Log survey submission"""
    return log_activity(
        request=request,
        action=ActivityLog.Action.SURVEY_SUBMIT,
        description=f'Submitted survey for {_survey_label(survey)}',
        model_name=survey.__class__.__name__,
        obj=survey,
    )


def log_survey_verify(request, survey):
    """Log survey verification"""
    return log_activity(
        request=request,
        action=ActivityLog.Action.SURVEY_VERIFY,
        description=f'Verified survey for {_survey_label(survey)}',
        model_name=survey.__class__.__name__,
        obj=survey,
    )


def log_survey_reject(request, survey, reason=''):
    """Log survey rejection"""
    return log_activity(
        request=request,
        action=ActivityLog.Action.SURVEY_REJECT,
        description=f'Rejected survey for {_survey_label(survey)}',
        model_name=survey.__class__.__name__,
        obj=survey,
        metadata={'rejection_reason': reason} if reason else None,
    )


def log_export(request, model_name, format_type, count=0):
    """Log data export"""
    return log_activity(
        request=request,
        action=ActivityLog.Action.EXPORT,
        description=f'Exported {count} {model_name} records to {format_type}',
        model_name=model_name,
        metadata={'format': format_type, 'record_count': count},
    )


def log_file_upload(request, obj, filename):
    """Log file upload"""
    model_name = obj.__class__.__name__
    return log_activity(
        request=request,
        action=ActivityLog.Action.FILE_UPLOAD,
        description=f'Uploaded file: {filename}',
        model_name=model_name,
        obj=obj,
        metadata={'filename': filename},
    )

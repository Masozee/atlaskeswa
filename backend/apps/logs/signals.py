"""Mirror Django admin edits (`/admin/`) into ActivityLog."""
import logging

from django.contrib.admin.models import ADDITION, CHANGE, DELETION, LogEntry, LogEntryManager
from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import ActivityLog

logger = logging.getLogger(__name__)

ADMIN_ACTIONS = {
    ADDITION: ActivityLog.Action.CREATE,
    CHANGE: ActivityLog.Action.UPDATE,
    DELETION: ActivityLog.Action.DELETE,
}


@receiver(post_save, sender=LogEntry, dispatch_uid='mirror_admin_log_entry')
def mirror_admin_log_entry(sender, instance, created, **kwargs):
    if created:
        mirror(instance)


def _wrap_log_actions():
    """Admin bulk actions (e.g. "delete selected") write LogEntry rows with
    bulk_create, which sends no post_save. Mirror those rows too."""
    original = LogEntryManager.log_actions
    if getattr(original, '_audit_wrapped', False):
        return

    def log_actions(self, *args, **kwargs):
        result = original(self, *args, **kwargs)
        if isinstance(result, list) and len(result) > 1:
            for entry in result:
                mirror(entry)
        return result

    log_actions._audit_wrapped = True
    LogEntryManager.log_actions = log_actions


_wrap_log_actions()


def mirror(instance):
    try:
        action = ADMIN_ACTIONS.get(instance.action_flag, ActivityLog.Action.UPDATE)
        model_name = instance.content_type.model_class().__name__ if instance.content_type else ''
        object_id = int(instance.object_id) if str(instance.object_id or '').isdigit() else None
        user = instance.user
        ActivityLog.objects.create(
            user=user,
            username=getattr(user, 'email', '') or str(user),
            action=action,
            severity=ActivityLog.Severity.WARNING if action == ActivityLog.Action.DELETE else ActivityLog.Severity.INFO,
            description=f'[Django admin] {ActivityLog.Action(action).label} {model_name}: {instance.object_repr}',
            content_type=instance.content_type,
            object_id=object_id,
            model_name=model_name,
            object_repr=(instance.object_repr or '')[:200],
            request_path='/admin/',
            metadata={'source': 'django_admin', 'change_message': instance.get_change_message()},
        )
    except Exception:
        logger.exception('Failed to mirror admin LogEntry %s', instance.pk)

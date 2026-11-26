from django.test import TestCase
from django.contrib.auth import get_user_model
from .models import ActivityLog, SystemError, ImportExportLog

User = get_user_model()


class ActivityLogTests(TestCase):
    """Test cases for ActivityLog model"""

    def setUp(self):
        self.user = User.objects.create_user(email='testuser@example.com', password='pass')

    def test_create_activity_log(self):
        """Test creating an activity log"""
        log = ActivityLog.objects.create(
            user=self.user,
            username=self.user.email,
            action=ActivityLog.Action.LOGIN,
            severity=ActivityLog.Severity.INFO,
            description='User logged in'
        )
        
        self.assertEqual(log.action, ActivityLog.Action.LOGIN)
        self.assertEqual(log.severity, ActivityLog.Severity.INFO)


class SystemErrorTests(TestCase):
    """Test cases for SystemError model"""

    def test_create_system_error(self):
        """Test creating a system error"""
        error = SystemError.objects.create(
            severity=SystemError.Severity.ERROR,
            error_type=SystemError.ErrorType.DATABASE,
            error_message='Database connection failed'
        )
        
        self.assertEqual(error.severity, SystemError.Severity.ERROR)
        self.assertFalse(error.is_resolved)
        self.assertEqual(error.occurrence_count, 1)


class ImportExportLogTests(TestCase):
    """Test cases for ImportExportLog model"""

    def setUp(self):
        self.user = User.objects.create_user(email='testuser@example.com', password='pass')

    def test_create_import_log(self):
        """Test creating an import log"""
        log = ImportExportLog.objects.create(
            operation=ImportExportLog.Operation.IMPORT,
            status=ImportExportLog.Status.COMPLETED,
            user=self.user,
            username=self.user.email,
            model_name='Service',
            file_format=ImportExportLog.Format.CSV,
            file_name='services.csv',
            total_records=100,
            successful_records=95,
            failed_records=5
        )
        
        self.assertEqual(log.success_rate, 95.0)


# ---------------------------------------------------------------------------
# Audit trail coverage: every write endpoint must leave an ActivityLog row.
# ---------------------------------------------------------------------------
from django.contrib.admin.models import CHANGE, DELETION, LogEntry
from rest_framework.test import APITestCase

from apps.directory.models import KategoriLayanan
from apps.publications.models import Publication, SitePage
from apps.settings.models import SystemSettings


class AuditTrailAPITests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(email='admin@example.com', password='pw-12345678', role='ADMIN')
        self.client.force_authenticate(self.admin)
        ActivityLog.objects.all().delete()

    def logs(self, **filters):
        return ActivityLog.objects.filter(**filters)

    def test_publication_create_update_delete_are_logged_with_diff(self):
        res = self.client.post('/v1/publications/', {
            'slug': 'rilis', 'type': 'SIARAN_PERS', 'status': 'DRAFT', 'date': '2026-11-24',
            'title': 'Rilis', 'excerpt': 'x', 'author': 'Tim', 'body': [],
        }, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        created = self.logs(action='CREATE', model_name='Publication').get()
        self.assertEqual(created.user, self.admin)
        self.assertEqual(created.changes['new']['title'], 'Rilis')

        res = self.client.patch('/v1/publications/rilis/', {'title': 'Rilis Baru'}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        updated = self.logs(action='UPDATE', model_name='Publication').get()
        self.assertEqual(updated.changes['title'], {'old': 'Rilis', 'new': 'Rilis Baru'})

        self.assertEqual(self.client.delete('/v1/publications/rilis/').status_code, 204)
        deleted = self.logs(action='DELETE', model_name='Publication').get()
        self.assertIn('Rilis Baru', deleted.object_repr)
        self.assertEqual(ActivityLog.objects.count(), 3)  # no duplicate rows

    def test_site_page_update_and_reset_are_logged(self):
        res = self.client.patch('/v1/site-content/beranda/', {'content': {'hero_title': 'Halo'}}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        log = self.logs(model_name='SitePage').get()
        self.assertEqual(log.action, 'CREATE')
        self.assertEqual(log.changes['hero_title'], {'old': None, 'new': 'Halo'})

        self.client.patch('/v1/site-content/beranda/', {'content': {'hero_title': 'Hai'}}, format='json')
        self.assertEqual(self.logs(action='UPDATE', model_name='SitePage').get().changes['hero_title'],
                         {'old': 'Halo', 'new': 'Hai'})

        self.assertEqual(self.client.delete('/v1/site-content/beranda/').status_code, 204)
        self.assertTrue(self.logs(action='DELETE', model_name='SitePage').exists())
        self.assertFalse(SitePage.objects.exists())

    def test_settings_change_is_logged(self):
        res = self.client.patch('/v1/settings/system/1/', {'app_name': 'Yakkum Baru'}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        log = self.logs(action='SETTINGS_CHANGE').get()
        self.assertEqual(log.changes['app_name'], {'old': 'Yakkum', 'new': 'Yakkum Baru'})

    def test_user_update_and_password_change_are_logged(self):
        other = User.objects.create_user(email='s@example.com', password='pw-12345678', role='SURVEYOR')
        res = self.client.patch(f'/v1/accounts/users/{other.pk}/', {'first_name': 'Budi'}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        update_log = self.logs(action='UPDATE', model_name='User').get()
        self.assertEqual(update_log.changes['first_name'], {'old': '', 'new': 'Budi'})
        self.assertNotIn('password', update_log.changes)

        res = self.client.post('/v1/accounts/users/change_password/', {
            'old_password': 'pw-12345678', 'new_password': 'New-pass-98765', 'new_password_confirm': 'New-pass-98765',
        }, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        pw_log = self.logs(action='PASSWORD_CHANGED').get()
        self.assertNotIn('New-pass', str(pw_log.metadata) + str(pw_log.changes))

    def test_bulk_delete_and_export_are_caught_by_safety_net(self):
        a = KategoriLayanan.objects.create(code='A1', name='A')
        b = KategoriLayanan.objects.create(code='B1', name='B')
        res = self.client.post('/v1/directory/kategori-layanan/bulk-delete/', {'ids': [a.pk, b.pk]}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        log = self.logs(action='BULK_DELETE').get()
        self.assertEqual(log.metadata['payload']['ids'], [a.pk, b.pk])
        self.assertEqual(log.metadata['result']['deleted'], 2)

        res = self.client.get('/v1/directory/kategori-layanan/export/?file_format=csv')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.logs(action='EXPORT').get().metadata['query'], {'file_format': 'csv'})

    def test_failed_and_read_requests_are_not_logged(self):
        self.client.get('/v1/publications/')
        self.client.post('/v1/publications/', {'title': ''}, format='json')  # 400
        self.assertFalse(ActivityLog.objects.exists())

    def test_django_admin_edits_are_mirrored(self):
        settings_obj = SystemSettings.load()
        LogEntry.objects.log_actions(self.admin.pk, [settings_obj], CHANGE, change_message='[]',
                                     single_object=True)
        log = self.logs(model_name='SystemSettings').get()
        self.assertEqual(log.action, 'UPDATE')
        self.assertEqual(log.metadata['source'], 'django_admin')

    def test_django_admin_bulk_delete_is_mirrored(self):
        a = KategoriLayanan.objects.create(code='A1', name='A')
        b = KategoriLayanan.objects.create(code='B1', name='B')
        LogEntry.objects.log_actions(self.admin.pk, [a, b], DELETION)
        self.assertEqual(self.logs(action='DELETE', model_name='KategoriLayanan').count(), 2)

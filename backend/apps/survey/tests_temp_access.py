"""Temporary editor access: generating a new password ends every open session."""

import time
from datetime import datetime, timezone as dt_timezone

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import AccessToken

from .models import DynamicSurveyResponse, SurveyTemplate, TemporaryEditorAccess

User = get_user_model()


class TemporaryEditorSessionTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(email='admin@example.com', password='pw-12345678', role='ADMIN')
        surveyor = User.objects.create_user(email='s@example.com', password='pw-12345678', role='SURVEYOR')
        template = SurveyTemplate.objects.create(name='OMMHA', code='T')
        self.response = DynamicSurveyResponse.objects.create(
            template=template, surveyor=surveyor, survey_date=datetime(2026, 7, 1, tzinfo=dt_timezone.utc),
        )
        self.url = f'/v1/surveys/responses/{self.response.pk}/'
        self.access_url = f'{self.url}temp-access/'

    def generate(self):
        self.client.force_authenticate(self.admin)
        res = self.client.post(self.access_url)
        self.client.force_authenticate(None)
        self.assertEqual(res.status_code, 201, res.data)
        return res.data['email'], res.data['password']

    def login(self, email, password):
        return self.client.post('/v1/accounts/auth/login/', {'email': email, 'password': password}, format='json')

    def get_response(self, token):
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        try:
            return self.client.get(self.url)
        finally:
            self.client.credentials()

    def old_session_token(self, email):
        """An access token issued before the latest password generation."""
        token = AccessToken.for_user(User.objects.get(email=email))
        token['iat'] = int(time.time()) - 60
        return str(token)

    def test_new_password_ends_open_sessions(self):
        email, first_password = self.generate()
        self.assertEqual(self.get_response(str(AccessToken.for_user(User.objects.get(email=email)))).status_code, 200)

        _, second_password = self.generate()

        res = self.get_response(self.old_session_token(email))
        self.assertEqual(res.status_code, 401)
        self.assertEqual(self.login(email, first_password).status_code, 401)

        # Signing in again with the new password works straight away.
        login = self.login(email, second_password)
        self.assertEqual(login.status_code, 200, login.data)
        self.assertEqual(self.get_response(login.data['access']).status_code, 200)

    def test_refresh_token_of_old_session_is_refused(self):
        email, password = self.generate()
        refresh = self.login(email, password).data['refresh']
        self.generate()
        res = self.client.post('/v1/accounts/auth/refresh/', {'refresh': refresh}, format='json')
        self.assertEqual(res.status_code, 401)

    def test_revoke_ends_open_sessions(self):
        email, _ = self.generate()
        token = self.old_session_token(email)
        self.client.force_authenticate(self.admin)
        self.client.delete(self.access_url)
        self.client.force_authenticate(None)
        self.assertEqual(self.get_response(token).status_code, 401)
        self.assertIsNotNone(TemporaryEditorAccess.objects.get(user__email=email).sessions_valid_after)

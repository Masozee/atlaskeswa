"""
JWT authentication that also enforces the limits of temporary editor accounts.

Temporary editors (role TEMP_EDITOR) are throwaway logins an admin generates to
let someone fix a single survey response. Two rules apply to them on every API
request:

1. The account stops working once its access window has passed, and any
   token issued before the latest password generation or revocation is
   refused, so the holder has to sign in again.
2. It can only reach the endpoints the survey edit page needs, and only for its
   own survey response and that response's template.

This lives in the authentication class rather than RBACValidationMiddleware
because the middleware runs before DRF resolves the JWT, so for token-based
requests it only ever sees an anonymous user.
"""

import re

from django.utils import timezone
from rest_framework import exceptions
from rest_framework_simplejwt.authentication import JWTAuthentication

TEMP_EDITOR_ROLE = 'TEMP_EDITOR'


def get_temp_access(user):
    """Return the user's TemporaryEditorAccess row, or None."""
    from apps.survey.models import TemporaryEditorAccess

    try:
        return user.temp_survey_access
    except TemporaryEditorAccess.DoesNotExist:
        return None


def temp_editor_is_expired(user):
    access = get_temp_access(user)
    return access is None or access.expires_at <= timezone.now()


def _allowed_routes(access):
    """(methods, path regex) pairs a temporary editor may call."""
    rid = access.response_id
    tid = access.response.template_id
    return [
        ({'GET'}, r'^/v1/accounts/users/me/$'),
        ({'POST'}, r'^/v1/accounts/auth/logout/$'),
        ({'GET', 'PUT', 'PATCH'}, rf'^/v1/surveys/responses/{rid}/$'),
        ({'GET'}, rf'^/v1/surveys/templates/{tid}/(active_questions/|active_sections/)?$'),
        # Lookup lists used by location questions in the form.
        ({'GET'}, r'^/v1/surveys/geographic-units/(\d+/)?$'),
    ]


class ScopedJWTAuthentication(JWTAuthentication):
    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            return None

        user, token = result
        if getattr(user, 'role', None) != TEMP_EDITOR_ROLE:
            return result

        access = get_temp_access(user)
        if access is None or access.expires_at <= timezone.now():
            raise exceptions.AuthenticationFailed(
                'Akses editor sementara telah berakhir.', code='temp_access_expired'
            )

        # `iat` has whole-second precision; compare against the same so a login
        # made right after the new password was generated is not refused.
        valid_after = access.sessions_valid_after
        issued_at = token.get('iat')
        if valid_after is not None and (issued_at is None or issued_at < int(valid_after.timestamp())):
            raise exceptions.AuthenticationFailed(
                'Sesi berakhir karena akses editor sementara diperbarui. Silakan masuk lagi.',
                code='temp_session_revoked',
            )

        path = request.path
        method = request.method.upper()
        for methods, pattern in _allowed_routes(access):
            if method in methods and re.match(pattern, path):
                return result

        raise exceptions.PermissionDenied(
            'Akun editor sementara hanya dapat mengubah survei yang ditugaskan.'
        )

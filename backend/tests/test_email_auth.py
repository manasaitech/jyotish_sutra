import os
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
project_root = os.path.dirname(backend_dir)
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)
if project_root not in sys.path:
    sys.path.insert(0, project_root)

import api.auth as auth_api
import utils.email_auth_store as email_auth_store
from db import get_db
from db.models.identity import AuthProvider, User
from main import app


class _InMemoryQuery:
    def __init__(self, rows):
        self._rows = list(rows)

    def filter(self, *args, **kwargs):
        return self

    def first(self):
        return self._rows[0] if self._rows else None


class _FakeSession:
    """Minimal in-memory SQLAlchemy Session stand-in for auth unit tests."""

    def __init__(self):
        self.users_by_email = {}
        self.providers_by_email = {}
        self._last_model = None

    def query(self, model):
        self._last_model = model
        if model is User:
            return _InMemoryQuery(self.users_by_email.values())
        if model is AuthProvider:
            return _InMemoryQuery(self.providers_by_email.values())
        return _InMemoryQuery([])

    def add(self, obj):
        if isinstance(obj, User):
            if not getattr(obj, "id", None):
                obj.id = f"user-{len(self.users_by_email) + 1}"
            self.users_by_email[(obj.email or "").lower()] = obj
        elif isinstance(obj, AuthProvider):
            key = (obj.provider_email or obj.provider_uid or "").lower()
            self.providers_by_email[key] = obj

    def flush(self):
        pass

    def commit(self):
        pass

    def refresh(self, obj):
        pass


class _NotFoundError(Exception):
    pass


class EmailAuthTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        app.dependency_overrides.clear()
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.otp_file = Path(self.tmp_dir.name) / "email_otps.json"
        self.fake_db = _FakeSession()
        self.sent_emails = []

        app.dependency_overrides[get_db] = lambda: self.fake_db

        # Force OTP store to use isolated temporary JSON file rather than live DB
        self.patchers = [
            patch.object(email_auth_store, "_ensure_otp_table", return_value=False),
            patch.object(email_auth_store, "get_otp_store_file", return_value=self.otp_file),
            patch.object(
                auth_api,
                "send_login_otp_email",
                side_effect=lambda to_email, otp_code, purpose="login": (
                    self.sent_emails.append(
                        {"to_email": to_email, "otp_code": otp_code, "purpose": purpose}
                    )
                    or (True, None)
                ),
            ),
        ]
        for p in self.patchers:
            p.start()

    def tearDown(self):
        for p in reversed(self.patchers):
            p.stop()
        app.dependency_overrides.clear()
        self.tmp_dir.cleanup()

    def _mock_fb_auth(self):
        created_users = {}

        def get_user_by_email(email):
            if email not in created_users:
                err = _NotFoundError("User not found")
                err.__class__.__name__ = "UserNotFoundError"
                raise err
            return created_users[email]

        def create_user(email, display_name=None, email_verified=False):
            u = SimpleNamespace(
                uid=f"fb_{len(created_users) + 1}",
                email=email,
                display_name=display_name,
                email_verified=email_verified,
            )
            created_users[email] = u
            return u

        def update_user(uid, email_verified=None):
            for u in created_users.values():
                if u.uid == uid:
                    if email_verified is not None:
                        u.email_verified = email_verified
                    return u
            return SimpleNamespace(uid=uid, email_verified=True)

        mock_fb = MagicMock()
        mock_fb.get_user_by_email.side_effect = get_user_by_email
        mock_fb.create_user.side_effect = create_user
        mock_fb.update_user.side_effect = update_user
        mock_fb.create_custom_token.side_effect = lambda uid: f"custom-token-for-{uid}".encode("utf-8")
        return mock_fb

    def test_send_otp_cooldown_and_verify_login(self):
        res_bad = self.client.post(
            "/api/auth/email-otp/send",
            json={"email": "not-an-email", "purpose": "login"},
        )
        self.assertEqual(res_bad.status_code, 400)

        res_ok = self.client.post(
            "/api/auth/email-otp/send",
            json={"email": "Seeker@Example.com", "purpose": "login"},
        )
        self.assertEqual(res_ok.status_code, 200)
        body = res_ok.json()
        self.assertTrue(body["success"])
        self.assertEqual(body["email"], "seeker@example.com")
        self.assertEqual(len(self.sent_emails), 1)
        otp_code = self.sent_emails[0]["otp_code"]
        self.assertEqual(len(otp_code), 6)
        self.assertTrue(otp_code.isdigit())

        # Immediate resend hits 30s cooldown
        res_cooldown = self.client.post(
            "/api/auth/email-otp/send",
            json={"email": "seeker@example.com", "purpose": "login"},
        )
        self.assertEqual(res_cooldown.status_code, 429)

        # Wrong OTP decrements remaining attempts
        res_wrong = self.client.post(
            "/api/auth/email-otp/verify",
            json={"email": "seeker@example.com", "otp_code": "000000" if otp_code != "000000" else "111111"},
        )
        self.assertEqual(res_wrong.status_code, 400)
        self.assertIn("Incorrect OTP", res_wrong.json()["detail"])

        # Correct OTP mints Firebase custom token and marks user verified
        mock_fb = self._mock_fb_auth()
        with patch.object(auth_api, "fb_auth", mock_fb):
            res_verify = self.client.post(
                "/api/auth/email-otp/verify",
                json={"email": "seeker@example.com", "otp_code": otp_code},
            )
        self.assertEqual(res_verify.status_code, 200)
        verify_data = res_verify.json()
        self.assertTrue(verify_data["success"])
        self.assertTrue(verify_data["email_verified"])
        self.assertEqual(verify_data["custom_token"], "custom-token-for-fb_1")

    def test_signup_with_otp_and_rejects_duplicate_signup(self):
        mock_fb = self._mock_fb_auth()
        email = "new.seeker@example.com"
        password = "NewPassword123"

        with patch.object(auth_api, "fb_auth", mock_fb):
            res_send = self.client.post(
                "/api/auth/email-otp/send",
                json={"email": email, "purpose": "signup"},
            )
        self.assertEqual(res_send.status_code, 200)
        self.assertEqual(res_send.json()["purpose"], "signup")
        otp_code = self.sent_emails[-1]["otp_code"]

        with patch.object(auth_api, "fb_auth", mock_fb):
            res_verify = self.client.post(
                "/api/auth/email-otp/verify",
                json={"email": email, "otp_code": otp_code, "password": password},
            )
        self.assertEqual(res_verify.status_code, 200)
        self.assertEqual(res_verify.json()["purpose"], "signup")

        # Duplicate signup attempt should be rejected with 409
        with patch.object(auth_api, "fb_auth", mock_fb):
            res_dup = self.client.post(
                "/api/auth/email-otp/send",
                json={"email": email, "purpose": "signup"},
            )
        self.assertEqual(res_dup.status_code, 409)
        self.assertIn("already exists", res_dup.json()["detail"].lower())

        # Existing Google / Firebase-only user without email-password provider is also rejected with 409
        google_email = "google.user@example.com"
        mock_fb.create_user(email=google_email, display_name="Google Seeker", email_verified=True)
        with patch.object(auth_api, "fb_auth", mock_fb):
            res_google_dup = self.client.post(
                "/api/auth/email-otp/send",
                json={"email": google_email, "purpose": "signup"},
            )
        self.assertEqual(res_google_dup.status_code, 409)
        self.assertIn("already exists", res_google_dup.json()["detail"].lower())

    def test_otp_send_fails_loudly_when_smtp_fails_and_allows_retry(self):
        mock_fb = self._mock_fb_auth()
        email = "retry.seeker@example.com"

        with patch.object(auth_api, "fb_auth", mock_fb), patch.object(
            auth_api, "send_login_otp_email", return_value=(False, "SMTP connection refused")
        ):
            res_fail = self.client.post(
                "/api/auth/email-otp/send",
                json={"email": email, "purpose": "signup"},
            )
        self.assertEqual(res_fail.status_code, 503)
        self.assertIn("SMTP connection refused", res_fail.json()["detail"])

        # Immediate retry must succeed (not blocked by 30s cooldown) once SMTP recovers
        with patch.object(auth_api, "fb_auth", mock_fb):
            res_retry = self.client.post(
                "/api/auth/email-otp/send",
                json={"email": email, "purpose": "signup"},
            )
        self.assertEqual(res_retry.status_code, 200)

    def test_manual_email_password_triggers_otp_then_allows_password_login(self):
        mock_fb = self._mock_fb_auth()
        email = "astro.user@example.com"
        password = "StrongPassword123"

        # 1. First-time manual email+password login automatically triggers OTP verification
        with patch.object(auth_api, "fb_auth", mock_fb):
            res_first = self.client.post(
                "/api/auth/email-password/login",
                json={"email": email, "password": password},
            )
        self.assertEqual(res_first.status_code, 200)
        first_data = res_first.json()
        self.assertTrue(first_data["success"])
        self.assertTrue(first_data["requires_otp"])
        self.assertEqual(first_data["purpose"], "set_password")
        self.assertEqual(len(self.sent_emails), 1)
        otp_code = self.sent_emails[0]["otp_code"]

        # 2. Verify OTP and persist hashed password
        with patch.object(auth_api, "fb_auth", mock_fb):
            res_verify = self.client.post(
                "/api/auth/email-otp/verify",
                json={"email": email, "otp_code": otp_code, "password": password},
            )
        self.assertEqual(res_verify.status_code, 200)
        self.assertIn(email, self.fake_db.providers_by_email)
        stored_hash = self.fake_db.providers_by_email[email].provider_data["password_hash"]
        self.assertNotEqual(stored_hash, password)
        self.assertTrue(email_auth_store.verify_password_hash(password, stored_hash))

        # 3. Wrong password is rejected with 401
        with patch.object(auth_api, "fb_auth", mock_fb):
            res_wrong_pw = self.client.post(
                "/api/auth/email-password/login",
                json={"email": email, "password": "WrongPassword99"},
            )
        self.assertEqual(res_wrong_pw.status_code, 401)

        # 4. Correct password logs right in without OTP
        with patch.object(auth_api, "fb_auth", mock_fb):
            res_good_pw = self.client.post(
                "/api/auth/email-password/login",
                json={"email": email, "password": password},
            )
        self.assertEqual(res_good_pw.status_code, 200)
        good_data = res_good_pw.json()
        self.assertTrue(good_data["success"])
        self.assertFalse(good_data["requires_otp"])
        self.assertEqual(good_data["custom_token"], "custom-token-for-fb_1")


if __name__ == "__main__":
    unittest.main()

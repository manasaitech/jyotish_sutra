import os
import sys
import unittest
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
project_root = os.path.dirname(backend_dir)
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)
if project_root not in sys.path:
    sys.path.insert(0, project_root)

from main import app
from api.campaign import require_admin_user
from db import get_db


class DesignConfigTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        app.dependency_overrides.clear()
        self.override_patcher = patch("api.design_config._read_local_override", return_value=None)
        self.override_patcher.start()

    def tearDown(self):
        self.override_patcher.stop()
        app.dependency_overrides.clear()

    def test_get_design_falls_back_to_design_1_on_missing_or_db_error(self):
        broken_db = MagicMock()
        broken_db.query.side_effect = RuntimeError("DB unavailable")
        app.dependency_overrides[get_db] = lambda: broken_db

        res = self.client.get("/api/config/design")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["active_design"], "design_1")
        self.assertFalse(data["is_preview"])
        self.assertFalse(data["is_admin"])

    def test_get_design_supports_built_design_3_and_falls_back_on_unknown(self):
        setting = MagicMock()
        setting.value = "design_3"
        fake_db = MagicMock()
        fake_db.query.return_value.filter.return_value.first.return_value = setting
        app.dependency_overrides[get_db] = lambda: fake_db

        res = self.client.get("/api/config/design")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["active_design"], "design_3")
        self.assertEqual(data["configured_design"], "design_3")

        setting.value = "design_999"
        res_invalid = self.client.get("/api/config/design")
        self.assertEqual(res_invalid.status_code, 200)
        self.assertEqual(res_invalid.json()["active_design"], "design_1")

    def test_normal_user_cannot_override_via_preview_query(self):
        setting = MagicMock()
        setting.value = "design_1"
        fake_db = MagicMock()
        fake_db.query.return_value.filter.return_value.first.return_value = setting
        app.dependency_overrides[get_db] = lambda: fake_db

        # Unauthenticated preview attempt
        res_anon = self.client.get("/api/config/design?preview=design_2")
        self.assertEqual(res_anon.status_code, 200)
        self.assertEqual(res_anon.json()["active_design"], "design_1")
        self.assertFalse(res_anon.json()["is_preview"])

        # Authenticated non-admin preview attempt
        with patch("api.design_config.verify_firebase_token") as mock_verify, \
             patch("api.design_config._is_admin_from_claims", return_value=False):
            mock_verify.return_value = {"uid": "normal_u1", "email": "user@example.com"}
            res_user = self.client.get(
                "/api/config/design?preview=design_2",
                headers={"Authorization": "Bearer valid_user_token"},
            )
            self.assertEqual(res_user.status_code, 200)
            self.assertEqual(res_user.json()["active_design"], "design_1")
            self.assertFalse(res_user.json()["is_preview"])
            self.assertFalse(res_user.json()["is_admin"])

    def test_admin_can_preview_built_design_server_verified(self):
        setting = MagicMock()
        setting.value = "design_1"
        fake_db = MagicMock()
        fake_db.query.return_value.filter.return_value.first.return_value = setting
        app.dependency_overrides[get_db] = lambda: fake_db

        with patch("api.design_config.verify_firebase_token") as mock_verify, \
             patch("api.design_config._is_admin_from_claims", return_value=True):
            mock_verify.return_value = {"uid": "admin_u1", "email": "admin@example.com"}
            res = self.client.get(
                "/api/config/design?preview=design_2",
                headers={"Authorization": "Bearer valid_admin_token"},
            )
            self.assertEqual(res.status_code, 200)
            data = res.json()
            self.assertEqual(data["active_design"], "design_2")
            self.assertEqual(data["configured_design"], "design_1")
            self.assertTrue(data["is_preview"])
            self.assertTrue(data["is_admin"])

    def test_put_admin_design_requires_auth(self):
        res = self.client.put("/api/admin/design", json={"active_design": "design_2"})
        self.assertEqual(res.status_code, 401)

    def test_put_admin_design_rejects_non_admin(self):
        fake_db = MagicMock()
        fake_user = MagicMock()
        fake_user.id = "u1"
        fake_user.email = "normal@example.com"
        fake_db.query.return_value.filter.return_value.first.side_effect = [fake_user, None]
        app.dependency_overrides[get_db] = lambda: fake_db

        with patch("core.auth.verify_firebase_token") as mock_verify:
            mock_verify.return_value = {"uid": "normal_uid", "email": "normal@example.com"}
            res = self.client.put(
                "/api/admin/design",
                json={"active_design": "design_2"},
                headers={"Authorization": "Bearer user_tok"},
            )
            self.assertEqual(res.status_code, 403)

    def test_put_admin_design_rejects_invalid_value(self):
        fake_admin = MagicMock()
        fake_admin.email = "admin@example.com"
        app.dependency_overrides[require_admin_user] = lambda: fake_admin

        res = self.client.put("/api/admin/design", json={"active_design": "design_99"})
        self.assertEqual(res.status_code, 422)

    def test_put_admin_design_updates_setting(self):
        from datetime import datetime, timezone

        fake_admin = MagicMock()
        fake_admin.email = "admin@example.com"
        setting = MagicMock()
        setting.key = "active_design"
        setting.value = "design_1"
        setting.updated_by = None
        setting.updated_at = datetime.now(timezone.utc)

        fake_db = MagicMock()
        fake_db.query.return_value.filter.return_value.first.return_value = setting
        app.dependency_overrides[require_admin_user] = lambda: fake_admin
        app.dependency_overrides[get_db] = lambda: fake_db

        with patch("api.design_config.ensure_system_settings_table"):
            res = self.client.put("/api/admin/design", json={"active_design": "design_2"})
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertTrue(data["success"])
        self.assertEqual(data["active_design"], "design_2")
        self.assertEqual(data["configured_design"], "design_2")
        self.assertEqual(data["updated_by"], "admin@example.com")

    def test_local_override_is_ignored_in_production(self):
        self.override_patcher.stop()
        try:
            from api.design_config import _read_local_override
            with patch.dict(os.environ, {"ENV": "production", "LOCAL_DESIGN_OVERRIDE": "design_2"}):
                self.assertIsNone(_read_local_override())
            with patch.dict(os.environ, {"ENV": "development", "LOCAL_DESIGN_OVERRIDE": "design_2"}):
                self.assertEqual(_read_local_override(), "design_2")
        finally:
            self.override_patcher.start()


if __name__ == "__main__":
    unittest.main()

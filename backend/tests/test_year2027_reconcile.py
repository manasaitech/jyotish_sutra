import os
import sys
import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
project_root = os.path.dirname(backend_dir)
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)
if project_root not in sys.path:
    sys.path.insert(0, project_root)

from core.auth import require_current_user
from db import get_db
from db.models.billing import Payment
from db.models.identity import User, UserPreference
from main import app


class _InMemoryQuery:
    def __init__(self, rows):
        self._rows = list(rows)

    def filter(self, *args, **kwargs):
        return self

    def first(self):
        return self._rows[0] if self._rows else None


class _FakeBillingSession:
    """In-memory SQLAlchemy Session stand-in for Year-2027 billing reconcile tests."""

    def __init__(self, user, payment, prefs=None):
        self.user = user
        self.payment = payment
        self.prefs = prefs
        self.committed = False

    def query(self, model):
        if model is User:
            return _InMemoryQuery([self.user] if self.user else [])
        if model is Payment:
            return _InMemoryQuery([self.payment] if self.payment else [])
        if model is UserPreference:
            return _InMemoryQuery([self.prefs] if self.prefs else [])
        return _InMemoryQuery([])

    def add(self, obj):
        if isinstance(obj, UserPreference):
            self.prefs = obj

    def commit(self):
        self.committed = True


class Year2027ReconcileTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        app.dependency_overrides.clear()
        self.user = SimpleNamespace(
            id="user-1",
            firebase_uid="uid-reconcile-1",
            email="seeker@example.com",
            display_name="Seeker",
        )
        self.payment = Payment(
            user_id="user-1",
            amount=89.0,
            currency="INR",
            gateway="razorpay",
            gateway_order_id="order_test_123",
            status="pending",
            metadata_={"feature": "year_2027", "year": 2027},
        )
        self.prefs = UserPreference(user_id="user-1", custom_settings={})
        self.fake_db = _FakeBillingSession(self.user, self.payment, self.prefs)

        app.dependency_overrides[require_current_user] = lambda: {"uid": "uid-reconcile-1"}
        app.dependency_overrides[get_db] = lambda: self.fake_db

    def tearDown(self):
        app.dependency_overrides.clear()

    def test_reconcile_captured_payment_credits_pass_idempotently(self):
        fake_rzp = MagicMock()
        fake_rzp.order.fetch.return_value = {"id": "order_test_123", "status": "paid", "amount": 100}
        fake_rzp.order.payments.return_value = {
            "items": [{"id": "pay_cap_1", "status": "captured", "amount": 100}]
        }

        with patch("api.billing.get_razorpay_client", return_value=(fake_rzp, "rzp_live_test")):
            res1 = self.client.post(
                "/api/billing/reconcile-year2027-order",
                json={"order_id": "order_test_123"},
            )
            self.assertEqual(res1.status_code, 200)
            body1 = res1.json()
            self.assertTrue(body1["paid"])
            self.assertEqual(body1["payment_id"], "pay_cap_1")
            self.assertEqual(body1["credits_remaining"], 1)
            self.assertEqual(self.payment.status, "completed")
            self.assertEqual(self.prefs.custom_settings["year_2027_credits"], 1)
            self.assertTrue(self.prefs.custom_settings["year_2027_unlocked"])

            # Second reconcile call stays idempotent
            res2 = self.client.post(
                "/api/billing/reconcile-year2027-order",
                json={"order_id": "order_test_123"},
            )
            self.assertEqual(res2.status_code, 200)
            body2 = res2.json()
            self.assertTrue(body2["paid"])
            self.assertEqual(body2["credits_remaining"], 1)
            self.assertEqual(self.prefs.custom_settings["year_2027_credits"], 1)

    def test_reconcile_authorized_payment_captures_and_credits(self):
        fake_rzp = MagicMock()
        fake_rzp.order.fetch.return_value = {"id": "order_test_123", "status": "attempted", "amount": 100}
        fake_rzp.order.payments.return_value = {
            "items": [{"id": "pay_auth_1", "status": "authorized", "amount": 100}]
        }
        fake_rzp.payment.capture.return_value = {"id": "pay_auth_1", "status": "captured", "amount": 100}

        with patch("api.billing.get_razorpay_client", return_value=(fake_rzp, "rzp_live_test")):
            res = self.client.post(
                "/api/billing/reconcile-year2027-order",
                json={"order_id": "order_test_123"},
            )

        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body["paid"])
        self.assertEqual(body["status"], "captured")
        self.assertEqual(body["payment_id"], "pay_auth_1")
        fake_rzp.payment.capture.assert_called_once_with("pay_auth_1", 100)
        self.assertEqual(self.prefs.custom_settings["year_2027_credits"], 1)

    def test_reconcile_failed_payment_surfaces_exact_gateway_reason(self):
        fake_rzp = MagicMock()
        fake_rzp.order.fetch.return_value = {"id": "order_test_123", "status": "attempted", "amount": 100}
        fake_rzp.order.payments.return_value = {
            "items": [
                {
                    "id": "pay_fail_1",
                    "status": "failed",
                    "error_code": "BAD_REQUEST_ERROR",
                    "error_reason": "payment_risk_check_failed",
                    "error_description": "Payment blocked as website does not match registered website(s)",
                    "created_at": 1798714000,
                }
            ]
        }

        with patch("api.billing.get_razorpay_client", return_value=(fake_rzp, "rzp_live_test")):
            res = self.client.post(
                "/api/billing/reconcile-year2027-order",
                json={"order_id": "order_test_123"},
            )

        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertFalse(body["paid"])
        self.assertEqual(body["status"], "failed")
        self.assertEqual(body["error_reason"], "payment_risk_check_failed")
        self.assertIn("registered website", body["error_description"])
        self.assertEqual(self.payment.status, "failed")
        self.assertFalse(self.prefs.custom_settings.get("year_2027_unlocked", False))

    def test_get_razorpay_client_prefers_razorpay_key_id_over_legacy_key_id(self):
        import api.billing as billing_api

        with patch.dict(
            os.environ,
            {
                "RAZORPAY_KEY_ID": "rzp_live_preferred",
                "RAZORPAY_KEY_SECRET": "sec_preferred",
                "key_id": "rzp_live_stale",
                "key_secret": "sec_stale",
            },
            clear=True,
        ):
            client, kid = billing_api.get_razorpay_client()
            self.assertEqual(kid, "rzp_live_preferred")
            self.assertEqual(client.auth, ("rzp_live_preferred", "sec_preferred"))

    def test_year2027_price_reset_to_89(self):
        import api.billing as billing_api
        import api.year_2027 as year_2027_api

        self.assertEqual(int(billing_api.YEAR_2027_PRICE_INR), 89)
        self.assertEqual(int(year_2027_api.YEAR_2027_PRICE_INR), 89)

    def test_admin_gets_unlimited_year2027_reports_vs_regular_user(self):
        import api.auth as auth_api

        admin_user = SimpleNamespace(
            id="admin-1",
            firebase_uid="uid-admin-1",
            email="anmoldixit091@gmail.com",
            display_name="Admin Anmol",
        )
        regular_user = SimpleNamespace(
            id="user-reg-1",
            firebase_uid="uid-reg-1",
            email="regular@example.com",
            display_name="Regular User",
        )
        reg_prefs = UserPreference(user_id="user-reg-1", custom_settings={"year_2027_credits": 0})
        fake_admin_db = _FakeBillingSession(admin_user, None, UserPreference(user_id="admin-1", custom_settings={"year_2027_credits": 0}))
        fake_reg_db = _FakeBillingSession(regular_user, None, reg_prefs)

        with patch("backend.utils.year_2027_cache.list_cached_reports_for_user", return_value=[{"profile_key": "p1"}, {"profile_key": "p2"}]), \
             patch("api.auth.get_user_subscription_tier", return_value="pro"):
            admin_state = auth_api.get_year_2027_credit_state(
                fake_admin_db, admin_user, owner_uid="uid-admin-1", email_hint="anmoldixit091@gmail.com"
            )
            self.assertTrue(admin_state["has_access"])
            self.assertTrue(admin_state["can_generate_new"])
            self.assertTrue(admin_state["is_unlimited"])
            self.assertTrue(admin_state["is_admin"])
            self.assertEqual(admin_state["reason"], "admin_unlimited")
            remaining = auth_api.consume_year_2027_credit(
                fake_admin_db, admin_user, owner_uid="uid-admin-1", email_hint="anmoldixit091@gmail.com"
            )
            self.assertGreaterEqual(remaining, 999999)

            reg_state = auth_api.get_year_2027_credit_state(
                fake_reg_db, regular_user, owner_uid="uid-reg-1", email_hint="regular@example.com"
            )
            self.assertTrue(reg_state["has_access"])
            self.assertFalse(reg_state["can_generate_new"])
            self.assertFalse(reg_state["is_unlimited"])
            self.assertEqual(reg_state["reason"], "cached_report")

    def test_multi_domain_razorpay_routing_and_public_origin_preservation(self):
        import api.billing as billing_api
        from backend.utils.year_2027_cache import resolve_public_frontend_url

        main_req = SimpleNamespace(headers={"origin": "https://jyotishasutra.com"})
        www_req = SimpleNamespace(headers={"referer": "https://www.jyotishasutra.com/know-your-2027"})
        sub_req = SimpleNamespace(headers={"origin": "https://jyotishasutra.krishnayanai.com"})
        local_req = SimpleNamespace(headers={"origin": "http://localhost:5173"})

        with patch.dict(
            os.environ,
            {
                "RAZORPAY_KEY_ID": "rzp_live_krishnayanai",
                "RAZORPAY_KEY_SECRET": "sec_krishnayanai",
                "RAZORPAY_KEY_ID_MAIN": "rzp_live_jyotishasutra_removed",
                "RAZORPAY_KEY_SECRET_MAIN": "sec_jyotishasutra_removed",
            },
            clear=True,
        ):
            for req in (main_req, www_req, sub_req, local_req):
                client_obj, kid = billing_api.get_razorpay_client_for_request(req)
                self.assertEqual(kid, "rzp_live_krishnayanai")
                self.assertEqual(client_obj.auth, ("rzp_live_krishnayanai", "sec_krishnayanai"))

            # Verify stale key_id_hint does not re-enable removed jyotishasutra instance
            c_hint, k_hint = billing_api.get_razorpay_client_for_request(
                None, key_id_hint="rzp_live_jyotishasutra_removed"
            )
            self.assertEqual(k_hint, "rzp_live_krishnayanai")
            self.assertEqual(c_hint.auth, ("rzp_live_krishnayanai", "sec_krishnayanai"))

        self.assertEqual(
            resolve_public_frontend_url("https://jyotishasutra.krishnayanai.com"),
            "https://jyotishasutra.krishnayanai.com",
        )
        self.assertEqual(
            resolve_public_frontend_url("https://jyotishasutra.com"),
            "https://jyotishasutra.com",
        )
        self.assertNotIn("localhost", resolve_public_frontend_url("http://localhost:5173"))

    def test_gateway_email_sanitization_and_https_mailer_fallback(self):
        import api.billing as billing_api
        import backend.utils.email as email_mod

        self.assertIsNone(billing_api._sanitize_gateway_email(""))
        self.assertIsNone(billing_api._sanitize_gateway_email("void@razorpay.com"))
        self.assertIsNone(billing_api._sanitize_gateway_email("noreply@razorpay.com"))
        self.assertEqual(
            billing_api._sanitize_gateway_email("  User@Example.com "),
            "User@Example.com",
        )

        ok_res = MagicMock(ok=True, status_code=201, text='{"messageId":"123"}')
        with patch.dict(
            os.environ,
            {"BREVO_API_KEY": "xkeysib-test-only", "SMTP_USER": "jyotishasutra@gmail.com"},
            clear=True,
        ), patch("requests.post", return_value=ok_res) as mock_post:
            sent, err = email_mod.send_year2027_direct_link_email(
                "user@example.com",
                "Anmol",
                "https://jyotishasutra.krishnayanai.com/know-your-2027?pass=tok",
                1.0,
                "order_1",
                "pay_1",
            )
            self.assertTrue(sent)
            self.assertIsNone(err)
            self.assertIn("api.brevo.com", mock_post.call_args[0][0])

    def test_year2027_places_curated_hit_skips_external_http_and_caches(self):
        import api.year_2027 as year_2027_api

        with year_2027_api._PLACE_CACHE_LOCK:
            year_2027_api._PLACE_SEARCH_CACHE.clear()

        # Curated exact city must return immediately with zero external requests
        with patch("api.year_2027.requests.get", side_effect=AssertionError("External HTTP should not run")) as mock_get:
            res = self.client.get("/api/year-2027/places?q=Jaipur")
            self.assertEqual(res.status_code, 200)
            results = res.json()["results"]
            self.assertTrue(len(results) >= 1)
            self.assertEqual(results[0]["city"], "Jaipur")
            mock_get.assert_not_called()

        # Unknown city hits Open-Meteo once, skips Nominatim when Open-Meteo matches, and serves repeat from cache
        fake_om = MagicMock(
            ok=True,
            json=lambda: {
                "results": [
                    {
                        "name": "Haldwani",
                        "admin1": "Uttarakhand",
                        "country": "India",
                        "country_code": "IN",
                        "latitude": 29.2183,
                        "longitude": 79.5130,
                        "timezone": "Asia/Kolkata",
                    }
                ]
            },
        )
        with patch("api.year_2027.requests.get", return_value=fake_om) as mock_get:
            res1 = self.client.get("/api/year-2027/places?q=Haldwani")
            self.assertEqual(res1.status_code, 200)
            self.assertEqual(res1.json()["results"][0]["city"], "Haldwani")
            self.assertEqual(mock_get.call_count, 1)  # No redundant Nominatim call

            res2 = self.client.get("/api/year-2027/places?q=Haldwani")
            self.assertEqual(res2.status_code, 200)
            self.assertEqual(res2.json()["results"][0]["city"], "Haldwani")
            self.assertEqual(mock_get.call_count, 1)  # Second call served from cache


if __name__ == "__main__":
    unittest.main()

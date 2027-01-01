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
            amount=1.0,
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


if __name__ == "__main__":
    unittest.main()

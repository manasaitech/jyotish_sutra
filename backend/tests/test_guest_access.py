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
from services.memory.session import session_store


class GuestAccessTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        app.dependency_overrides.clear()

    def tearDown(self):
        app.dependency_overrides.clear()

    def test_prediction_history_allows_guest_cleanly(self):
        res_all = self.client.get("/api/predictions/history")
        self.assertEqual(res_all.status_code, 200)
        self.assertEqual(res_all.json(), {"predictions": {}, "total": 0})

        res_tab = self.client.get("/api/predictions/history/career")
        self.assertEqual(res_tab.status_code, 200)
        self.assertEqual(res_tab.json(), {"found": False, "prediction": None})

    def test_tab_chat_allows_guest_with_3_free_predictions_and_exempt_tabs(self):
        sid = "guest_test_session_123"
        sess = session_store.get_session(sid)
        sess.clear()
        sess["chart_data"] = {
            "mode": "exact",
            "ascendant_sign": "Aries",
            "moon_sign": "Taurus",
            "planets": {
                "sun": {"sign": "Leo", "degree": 12.0, "house": 5, "nakshatra": "Magha", "pada": 1},
                "moon": {"sign": "Taurus", "degree": 5.0, "house": 2, "nakshatra": "Krittika", "pada": 3},
            },
            "houses": {},
        }
        sess["profile"] = {
            "name": "Guest Seeker",
            "date_of_birth": "1995-05-10",
            "time_of_birth": "10:00",
        }

        fake_client = MagicMock()
        fake_client.generate.return_value = "Sample cosmic guidance for guest exploration."

        with patch("api.tab_chat.LLMFactory.get_client", return_value=fake_client):
            # Queries 1..3 consume guest quota
            for idx, tab_name in enumerate(["career", "health", "finance"], start=1):
                res = self.client.post(
                    "/api/tab-chat",
                    json={
                        "session_id": sid,
                        "tab": tab_name,
                        "message": f"Read my {tab_name}",
                        "is_initial": True,
                    },
                )
                self.assertEqual(res.status_code, 200)
                self.assertEqual(res.json()["prediction_requests_used"], idx)

            # Exempt tab (doshas) succeeds even after 3 quota predictions
            res_exempt = self.client.post(
                "/api/tab-chat",
                json={
                    "session_id": sid,
                    "tab": "doshas",
                    "message": "Analyze doshas",
                    "is_initial": True,
                },
            )
            self.assertEqual(res_exempt.status_code, 200)

            # 4th non-exempt tab query is blocked at limit with sign-in message
            res_limit = self.client.post(
                "/api/tab-chat",
                json={
                    "session_id": sid,
                    "tab": "marriage",
                    "message": "Read my love outlook",
                    "is_initial": True,
                },
            )
            self.assertEqual(res_limit.status_code, 403)
            self.assertIn("guest predictions", res_limit.json()["detail"].lower())


if __name__ == "__main__":
    unittest.main()

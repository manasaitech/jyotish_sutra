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

    def test_tab_chat_stream_emits_token_and_done_sse_events(self):
        sid = "guest_stream_session_456"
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
            "name": "Stream Seeker",
            "date_of_birth": "1995-05-10",
            "time_of_birth": "10:00",
        }

        class FakeStreamClient:
            def __init__(self):
                self.prefer_fast = False

            def stream_generate(self, system_prompt, user_prompt, max_tokens=1100, fast_chat=True):
                self.last_fast = fast_chat
                for tok in ["Your ", "career ", "enters ", "a growth phase."]:
                    yield tok

        fake_client = FakeStreamClient()
        with patch("api.tab_chat.LLMFactory.get_client", return_value=fake_client):
            res = self.client.post(
                "/api/tab-chat/stream",
                json={
                    "session_id": sid,
                    "tab": "career",
                    "message": "When is my next promotion?",
                    "is_initial": False,
                },
            )
        self.assertEqual(res.status_code, 200)
        self.assertIn("text/event-stream", res.headers.get("content-type", ""))
        self.assertIn("event: token", res.text)
        self.assertIn("Your ", res.text)
        self.assertIn("event: done", res.text)
        self.assertIn("Your career enters a growth phase.", res.text)
        self.assertTrue(fake_client.last_fast)
        self.assertEqual(len(sess.get("guest_chat_history", [])), 2)

    def test_hybrid_client_stream_prefers_fast_groq_before_claude(self):
        from services.llm.factory import HybridClient

        client = HybridClient(prefer_fast=True)
        with patch.object(client.groq_client, "_get_all_keys", return_value=["gsk_test_key"]), \
             patch.object(client.groq_client, "stream_generate", return_value=iter(["Fast ", "Groq ", "reply"])) as mock_groq_stream, \
             patch.object(client.claude_client, "stream_generate", side_effect=AssertionError("Claude should not be called first")):
            chunks = list(client.stream_generate("sys", "user", max_tokens=600, fast_chat=True))
            self.assertEqual("".join(chunks), "Fast Groq reply")
            mock_groq_stream.assert_called_once()


if __name__ == "__main__":
    unittest.main()

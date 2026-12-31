"""
Regression tests for splitting deterministic Kundli Matching from on-demand AI report generation.
"""

import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))
if str(REPO_ROOT / "backend") not in sys.path:
    sys.path.insert(0, str(REPO_ROOT / "backend"))

from api.matching import router as matching_router


def _build_test_client() -> TestClient:
    app = FastAPI()
    app.include_router(matching_router, prefix="/api")
    return TestClient(app)


SAMPLE_PERSON_A = {
    "name": "Partner A",
    "date_str": "1995-05-15",
    "time_str": "10:30:00",
    "latitude": 28.6139,
    "longitude": 77.2090,
}

SAMPLE_PERSON_B = {
    "name": "Partner B",
    "date_str": "1997-08-22",
    "time_str": "14:45:00",
    "latitude": 19.0760,
    "longitude": 72.8777,
}


class KundliMatchingSplitTests(unittest.TestCase):
    def setUp(self):
        self.client = _build_test_client()

    @patch("api.matching.LLMFactory.get_client")
    def test_match_kundli_default_skips_llm_and_returns_calculations(self, mock_get_client):
        res = self.client.post(
            "/api/match-kundli",
            json={
                "session_id": "test-session",
                "person_a": SAMPLE_PERSON_A,
                "person_b": SAMPLE_PERSON_B,
            },
        )
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        self.assertTrue(body["success"])
        self.assertIsNone(body["ai_report"])
        self.assertIn("ashtakoota", body["matching"])
        self.assertIn("total_score", body["matching"]["ashtakoota"])
        mock_get_client.assert_not_called()

    @patch("api.matching.LLMFactory.get_client")
    def test_match_kundli_with_include_ai_report_true_calls_llm(self, mock_get_client):
        mock_llm = MagicMock()
        mock_llm.generate.return_value = "### Mock AI Compatibility Report\nBalanced match."
        mock_get_client.return_value = mock_llm

        res = self.client.post(
            "/api/match-kundli",
            json={
                "session_id": "test-session",
                "include_ai_report": True,
                "person_a": SAMPLE_PERSON_A,
                "person_b": SAMPLE_PERSON_B,
            },
        )
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        self.assertTrue(body["success"])
        self.assertIn("Mock AI Compatibility Report", body["ai_report"])
        mock_llm.generate.assert_called_once()

    @patch("api.matching.LLMFactory.get_client")
    def test_match_kundli_ai_report_endpoint_uses_computed_matching(self, mock_get_client):
        match_res = self.client.post(
            "/api/match-kundli",
            json={
                "session_id": "test-session",
                "person_a": SAMPLE_PERSON_A,
                "person_b": SAMPLE_PERSON_B,
            },
        )
        self.assertEqual(match_res.status_code, 200)
        matching_data = match_res.json()["matching"]
        mock_get_client.assert_not_called()

        mock_llm = MagicMock()
        mock_llm.generate.return_value = "### On-Demand Compatibility Synthesis\nGreat harmony."
        mock_get_client.return_value = mock_llm

        ai_res = self.client.post(
            "/api/match-kundli/ai-report",
            json={
                "session_id": "test-session",
                "matching": matching_data,
            },
        )
        self.assertEqual(ai_res.status_code, 200, ai_res.text)
        ai_body = ai_res.json()
        self.assertTrue(ai_body["success"])
        self.assertIn("On-Demand Compatibility Synthesis", ai_body["ai_report"])
        mock_llm.generate.assert_called_once()

    def test_match_kundli_ai_report_requires_matching_or_partners(self):
        res = self.client.post(
            "/api/match-kundli/ai-report",
            json={"session_id": "test-session"},
        )
        self.assertEqual(res.status_code, 400)


if __name__ == "__main__":
    unittest.main()

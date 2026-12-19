"""Automated cross-platform Ashtakoota tests comparing JyotishaSutra against
five external Vedic astrology APIs:
  - AstroLogics API
  - Navamsha API
  - AstrologyAPI
  - DivineAPI
  - Prokerala API

Run locally anytime:
  python -m unittest backend/tests/test_external_apis_matching.py -v

Set credentials in `.env` or environment variables to execute live HTTP checks
automatically alongside the contract/parser tests:
  ASTROLOGICS_API_KEY
  NAVAMSHA_API_KEY
  ASTROLOGY_API_KEY (+ optional ASTROLOGY_API_USER_ID)
  DIVINE_API_KEY + DIVINE_ACCESS_TOKEN
  PROKERALA_CLIENT_ID + PROKERALA_CLIENT_SECRET
"""

from __future__ import annotations

import os
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.tests.external_api_clients import (  # noqa: E402
    BENCHMARK_COUPLES,
    PROVIDERS,
    ProviderSpec,
    compute_local_jyotishasutra_score,
    fetch_drik_live,
    generate_random_couples,
    load_repo_dotenv,
    missing_credentials,
    probe_endpoint_reachability,
    run_provider_match,
)


load_repo_dotenv()

PROVIDERS_BY_KEY = {spec.key: spec for spec in PROVIDERS}

SAMPLE_RESPONSES = {
    "astrologics": {
        "data": {
            "total": 24.0,
            "max": 36,
            "kootas": [
                {"name": "varna", "score": 1},
                {"name": "vashya", "score": 0},
                {"name": "tara", "score": 3},
                {"name": "yoni", "score": 1},
                {"name": "graha_maitri", "score": 5},
                {"name": "gana", "score": 6},
                {"name": "bhakoot", "score": 0},
                {"name": "nadi", "score": 8},
            ],
        }
    },
    "navamsha": {
        "statusCode": 200,
        "output": {
            "total_score": 23.0,
            "maximum_score": 36,
            "breakdown": {
                "varna": {"score": 1, "maximum": 1},
                "vashya": {"score": 0.5, "maximum": 2},
                "tara": {"score": 1.5, "maximum": 3},
                "yoni": {"score": 1, "maximum": 4},
                "graha_maitri": {"score": 5, "maximum": 5},
                "gana": {"score": 6, "maximum": 6},
                "bhakoot": {"score": 0, "maximum": 7},
                "nadi": {"score": 8, "maximum": 8},
            },
        },
    },
    "astrologyapi": {
        "varna": {"received_points": 1, "total_points": 1},
        "vashya": {"received_points": 0.5, "total_points": 2},
        "tara": {"received_points": 1.5, "total_points": 3},
        "yoni": {"received_points": 2, "total_points": 4},
        "maitri": {"received_points": 5, "total_points": 5},
        "gan": {"received_points": 6, "total_points": 6},
        "bhakut": {"received_points": 0, "total_points": 7},
        "nadi": {"received_points": 0, "total_points": 8},
        "total": {"total_points": 36, "received_points": 16},
    },
    "divineapi": {
        "success": 1,
        "data": {
            "total_points": 14.0,
            "maximum_points": 36,
            "ashtakoot_milan": {
                "varna": {"points_obtained": 1, "max_points": 1},
                "vashya": {"points_obtained": 2, "max_points": 2},
                "tara": {"points_obtained": 3, "max_points": 3},
                "yoni": {"points_obtained": 3, "max_points": 4},
                "graha_maitri": {"points_obtained": 4, "max_points": 5},
                "gana": {"points_obtained": 1, "max_points": 6},
                "bhakoot": {"points_obtained": 0, "max_points": 7},
                "nadi": {"points_obtained": 0, "max_points": 8},
            },
        },
    },
    "prokerala": {
        "status": "ok",
        "data": {
            "guna_milan": {
                "total_points": 10.0,
                "maximum_points": 36,
                "ashtakoot": [
                    {"name": "varna", "received_points": 0, "total_points": 1},
                    {"name": "vashya", "received_points": 0.5, "total_points": 2},
                    {"name": "tara", "received_points": 1.5, "total_points": 3},
                    {"name": "yoni", "received_points": 3, "total_points": 4},
                    {"name": "graha_maitri", "received_points": 5, "total_points": 5},
                    {"name": "gana", "received_points": 0, "total_points": 6},
                    {"name": "bhakoot", "received_points": 0, "total_points": 7},
                    {"name": "nadi", "received_points": 0, "total_points": 8},
                ],
            }
        },
    },
}


class ExternalMatchingApisTests(unittest.TestCase):
    """Contract tests (always run) and live cross-platform API parity checks."""

    def test_contract_all_five_request_builders_match_schemas(self) -> None:
        """All 5 external provider adapters build valid schema payloads for benchmark pairs."""
        sample = BENCHMARK_COUPLES[0]

        al = PROVIDERS_BY_KEY["astrologics"].payload_builder(sample)
        self.assertEqual(al["person_a"]["date"], "1962-02-02")
        self.assertEqual(al["person_b"]["place"]["longitude"], 80.0444)

        nav = PROVIDERS_BY_KEY["navamsha"].payload_builder(sample)
        self.assertEqual(nav["groom"]["date"], 2)
        self.assertEqual(nav["groom"]["hours"], 11)
        self.assertEqual(nav["bride"]["minutes"], 15)

        aa = PROVIDERS_BY_KEY["astrologyapi"].payload_builder(sample)
        self.assertEqual(aa["m_year"], 1962)
        self.assertEqual(aa["f_year"], 1994)

        dv = PROVIDERS_BY_KEY["divineapi"].payload_builder(sample)
        self.assertEqual(dv["p1_full_name"], "Rajat")
        self.assertEqual(dv["p2_full_name"], "Chunduri")

        pk = PROVIDERS_BY_KEY["prokerala"].payload_builder(sample)
        self.assertEqual(pk["ayanamsa"], 1)
        self.assertTrue(pk["boy_dob"].startswith("1962-02-02T11:37:00+05:30"))
        self.assertEqual(pk["girl_coordinates"], "15.5036,80.0444")

    def test_contract_all_five_response_parsers_normalize_scores(self) -> None:
        """Response parsers normalize total Guna Milan and Koota breakdowns accurately."""
        expected_totals = {
            "astrologics": 24.0,
            "navamsha": 23.0,
            "astrologyapi": 16.0,
            "divineapi": 14.0,
            "prokerala": 10.0,
        }
        for key, expected_total in expected_totals.items():
            spec = PROVIDERS_BY_KEY[key]
            parsed = spec.response_parser(SAMPLE_RESPONSES[key])
            self.assertEqual(parsed.total, expected_total, msg=f"Parser mismatch for {spec.display_name}")
            self.assertEqual(len(parsed.kootas), 8, msg=f"Expected 8 kootas parsed for {spec.display_name}")
            self.assertAlmostEqual(sum(parsed.kootas.values()), expected_total, places=2)

    def test_local_jyotishasutra_baseline_matches_all_five_drik_benchmarks(self) -> None:
        """Verify local JyotishaSutra engine matches Drik Panchang before external API diffs."""
        for couple in BENCHMARK_COUPLES:
            with self.subTest(couple=couple.label):
                self.assertEqual(compute_local_jyotishasutra_score(couple), couple.drik_total)

    @unittest.skipUnless(
        os.environ.get("EXTERNAL_API_PROBE") == "1",
        "Set EXTERNAL_API_PROBE=1 to probe external provider HTTP endpoints",
    )
    def test_live_endpoints_are_reachable(self) -> None:
        """Verify all 5 external API hostnames resolve and answer HTTPS requests."""
        for spec in PROVIDERS:
            with self.subTest(provider=spec.display_name):
                status = probe_endpoint_reachability(spec)
                self.assertIn(status, {200, 400, 401, 403, 405, 422})

    @unittest.skipUnless(
        os.environ.get("EXTERNAL_API_PROBE") == "1",
        "Set EXTERNAL_API_PROBE=1 to probe external provider HTTP endpoints",
    )
    def test_live_drik_panchang_realtime_without_hardcoded_scores(self) -> None:
        """Compare JyotishaSutra against live Drik Panchang on real & unseen random couples."""
        for couple in BENCHMARK_COUPLES[:2]:
            with self.subTest(couple=couple.label):
                local_total = compute_local_jyotishasutra_score(couple)
                drik_live = fetch_drik_live(couple)
                self.assertEqual(
                    local_total,
                    drik_live.total,
                    msg=(
                        f"Real-time mismatch vs Drik Panchang for {couple.label}: "
                        f"JyotishaSutra={local_total}, DrikLive={drik_live.total} ({drik_live.kootas})"
                    ),
                )
        for couple in generate_random_couples(count=2):
            with self.subTest(couple=couple.label):
                local_total = compute_local_jyotishasutra_score(couple)
                drik_live = fetch_drik_live(couple)
                self.assertEqual(len(drik_live.kootas), 8, msg=f"Drik missing kootas: {drik_live.kootas}")
                self.assertEqual(
                    local_total,
                    drik_live.total,
                    msg=(
                        f"Random couple real-time divergence vs Drik for {couple.label} "
                        f"[{couple.vara.place} {couple.vara.date} {couple.vara.time} x "
                        f"{couple.kanya.place} {couple.kanya.date} {couple.kanya.time}]: "
                        f"JyotishaSutra={local_total}, DrikLive={drik_live.total} ({drik_live.kootas})"
                    ),
                )

    def _assert_provider_matches_drik_and_jyotishasutra(self, spec: ProviderSpec) -> None:
        missing = missing_credentials(spec)
        if missing:
            self.skipTest(
                f"{spec.display_name} skipped: set {', '.join(missing)} "
                f"(free tier: {spec.free_tier} via {spec.signup_url})"
            )

        strict = os.environ.get("EXTERNAL_API_STRICT") == "1"
        default_tol = "0.0" if strict else "2.5"
        tolerance = float(os.environ.get("EXTERNAL_API_TOLERANCE", default_tol))
        for couple in BENCHMARK_COUPLES:
            with self.subTest(provider=spec.display_name, couple=couple.label):
                local_total = compute_local_jyotishasutra_score(couple)
                remote = run_provider_match(spec, couple)
                self.assertEqual(len(remote.kootas), 8, msg=f"{spec.display_name} missing kootas: {remote.kootas}")
                self.assertLessEqual(
                    abs(remote.total - local_total),
                    tolerance,
                    msg=(
                        f"{spec.display_name} ({remote.total}/36) != "
                        f"JyotishaSutra ({local_total}/36) for {couple.label} "
                        f"[delta={remote.total - local_total:+.1f}] | kootas={remote.kootas}"
                    ),
                )

    def test_live_astrologics_matches_jyotishasutra(self) -> None:
        """Compare live AstroLogics API /v1/match/ashtakoot across all 5 benchmark couples."""
        self._assert_provider_matches_drik_and_jyotishasutra(PROVIDERS_BY_KEY["astrologics"])

    def test_live_navamsha_matches_jyotishasutra(self) -> None:
        """Compare live Navamsha API /api/v1/compatibility/ashtakoot across all 5 couples."""
        self._assert_provider_matches_drik_and_jyotishasutra(PROVIDERS_BY_KEY["navamsha"])

    def test_live_astrologyapi_matches_jyotishasutra(self) -> None:
        """Compare live AstrologyAPI /v1/match_ashtakoot_points across all 5 couples."""
        self._assert_provider_matches_drik_and_jyotishasutra(PROVIDERS_BY_KEY["astrologyapi"])

    def test_live_divineapi_matches_jyotishasutra(self) -> None:
        """Compare live DivineAPI /indian-api/v2/ashtakoot-milan across all 5 couples."""
        self._assert_provider_matches_drik_and_jyotishasutra(PROVIDERS_BY_KEY["divineapi"])

    def test_live_prokerala_matches_jyotishasutra(self) -> None:
        """Compare live Prokerala API /v2/astrology/kundli-matching across all 5 couples."""
        self._assert_provider_matches_drik_and_jyotishasutra(PROVIDERS_BY_KEY["prokerala"])


if __name__ == "__main__":
    unittest.main()

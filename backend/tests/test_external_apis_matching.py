"""Automated Ashtakoota tests verifying JyotishaSutra against live Drik Panchang
and available external astrology APIs (AstroLogics API & Navamsha API).

Alerts/failures are raised on local rule regressions or Drik Panchang parity
differences. Available third-party APIs are compared without triggering false
alerts on external differences unless EXTERNAL_API_STRICT=1 is set.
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
ACTIVE_EXTERNAL_KEYS = ("astrologics", "navamsha")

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
}


def _configured_external_providers() -> list[ProviderSpec]:
    return [
        PROVIDERS_BY_KEY[k]
        for k in ACTIVE_EXTERNAL_KEYS
        if k in PROVIDERS_BY_KEY and not missing_credentials(PROVIDERS_BY_KEY[k])
    ]


class ExternalMatchingApisTests(unittest.TestCase):
    """Contract tests, live Drik parity assertions, and available third-party API checks."""

    def test_contract_available_provider_request_builders_match_schemas(self) -> None:
        """AstroLogics and Navamsha adapters build valid schema payloads for benchmark pairs."""
        sample = BENCHMARK_COUPLES[0]

        al = PROVIDERS_BY_KEY["astrologics"].payload_builder(sample)
        self.assertEqual(al["person_a"]["date"], "1962-02-02")
        self.assertEqual(al["person_b"]["place"]["longitude"], 80.0444)

        nav = PROVIDERS_BY_KEY["navamsha"].payload_builder(sample)
        self.assertEqual(nav["groom"]["date"], 2)
        self.assertEqual(nav["groom"]["hours"], 11)
        self.assertEqual(nav["bride"]["minutes"], 15)

    def test_contract_available_provider_response_parsers_normalize_scores(self) -> None:
        """Response parsers normalize total Guna Milan and Koota breakdowns accurately."""
        expected_totals = {
            "astrologics": 24.0,
            "navamsha": 23.0,
        }
        for key, expected_total in expected_totals.items():
            spec = PROVIDERS_BY_KEY[key]
            parsed = spec.response_parser(SAMPLE_RESPONSES[key])
            self.assertEqual(parsed.total, expected_total, msg=f"Parser mismatch for {spec.display_name}")
            self.assertEqual(len(parsed.kootas), 8, msg=f"Expected 8 kootas parsed for {spec.display_name}")
            self.assertAlmostEqual(sum(parsed.kootas.values()), expected_total, places=2)

    def test_local_jyotishasutra_baseline_matches_all_five_drik_benchmarks(self) -> None:
        """Verify local JyotishaSutra engine matches all 5 Drik Panchang benchmarks."""
        for couple in BENCHMARK_COUPLES:
            with self.subTest(couple=couple.label):
                self.assertEqual(compute_local_jyotishasutra_score(couple), couple.drik_total)

    @unittest.skipUnless(
        os.environ.get("EXTERNAL_API_PROBE") == "1",
        "Set EXTERNAL_API_PROBE=1 to probe configured external API endpoints",
    )
    def test_live_endpoints_are_reachable(self) -> None:
        """Verify configured available external APIs (AstroLogics & Navamsha) answer HTTPS."""
        configured = _configured_external_providers()
        if not configured:
            self.skipTest("No external API keys configured (ASTROLOGICS_API_KEY / NAVAMSHA_API_KEY).")
        strict = os.environ.get("EXTERNAL_API_STRICT") == "1"
        for spec in configured:
            with self.subTest(provider=spec.display_name):
                try:
                    status = probe_endpoint_reachability(spec)
                    if strict:
                        self.assertIn(status, {200, 400, 401, 403, 405, 422})
                except Exception as exc:
                    if strict:
                        raise
                    print(f"[WARN] {spec.display_name} reachability warning (non-Drik): {exc}")

    @unittest.skipUnless(
        os.environ.get("EXTERNAL_API_PROBE") == "1",
        "Set EXTERNAL_API_PROBE=1 to test live Drik Panchang parity",
    )
    def test_live_drik_panchang_realtime_without_hardcoded_scores(self) -> None:
        """Compare JyotishaSutra against live Drik Panchang on fixed & unseen random couples."""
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

    def _check_available_provider_against_jyotishasutra(self, spec: ProviderSpec) -> None:
        missing = missing_credentials(spec)
        if missing:
            self.skipTest(
                f"{spec.display_name} skipped: set {', '.join(missing)} "
                f"(free tier: {spec.free_tier} via {spec.signup_url})"
            )

        strict = os.environ.get("EXTERNAL_API_STRICT") == "1"
        tolerance = float(os.environ.get("EXTERNAL_API_TOLERANCE", "0.0"))
        for couple in BENCHMARK_COUPLES:
            with self.subTest(provider=spec.display_name, couple=couple.label):
                local_total = compute_local_jyotishasutra_score(couple)
                try:
                    remote = run_provider_match(spec, couple)
                except Exception as exc:
                    if strict:
                        raise
                    print(f"[WARN] {spec.display_name} | {couple.label}: {type(exc).__name__}: {exc}")
                    continue
                self.assertEqual(len(remote.kootas), 8, msg=f"{spec.display_name} missing kootas: {remote.kootas}")
                if strict:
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
        self._check_available_provider_against_jyotishasutra(PROVIDERS_BY_KEY["astrologics"])

    def test_live_navamsha_matches_jyotishasutra(self) -> None:
        """Compare live Navamsha API /api/v1/compatibility/ashtakoot across all 5 couples."""
        self._check_available_provider_against_jyotishasutra(PROVIDERS_BY_KEY["navamsha"])


if __name__ == "__main__":
    unittest.main()

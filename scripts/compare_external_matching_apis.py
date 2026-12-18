"""Cross-platform Ashtakoota verification runner.

Compares local JyotishaSutra 36-Guna scores against Drik Panchang benchmarks and
all configured third-party astrology APIs (AstroLogics, Navamsha, AstrologyAPI,
DivineAPI, Prokerala).

Usage:
  python scripts/compare_external_matching_apis.py
  python scripts/compare_external_matching_apis.py --probe
  python scripts/compare_external_matching_apis.py --markdown-summary --strict
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Dict, List

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.tests.external_api_clients import (  # noqa: E402
    BENCHMARK_COUPLES,
    PROVIDERS,
    compute_local_jyotishasutra_score,
    load_repo_dotenv,
    missing_credentials,
    probe_endpoint_reachability,
    run_provider_match,
)


def main() -> int:
    parser = argparse.ArgumentParser(description="Compare JyotishaSutra Ashtakoota scores with external APIs.")
    parser.add_argument("--probe", action="store_true", help="Probe HTTPS reachability for all 5 external APIs.")
    parser.add_argument("--strict", action="store_true", help="Exit 1 if any live external API differs from JyotishaSutra.")
    parser.add_argument("--markdown-summary", action="store_true", help="Print a Markdown summary table.")
    args = parser.parse_args()

    load_repo_dotenv()

    if args.probe:
        print("=== External API Endpoint Reachability ===")
        for spec in PROVIDERS:
            try:
                status = probe_endpoint_reachability(spec)
                print(f"  [REACHABLE] {spec.display_name:16s} -> {spec.method:4s} {spec.endpoint_url} (HTTP {status})")
            except Exception as exc:
                print(f"  [UNREACHABLE] {spec.display_name:16s} -> {type(exc).__name__}: {exc}")

    configured = []
    unconfigured = []
    for spec in PROVIDERS:
        miss = missing_credentials(spec)
        if miss:
            unconfigured.append((spec, miss))
        else:
            configured.append(spec)

    if unconfigured:
        print("\n=== Unconfigured Providers (set in .env or CI Secrets to enable live runs) ===")
        for spec, miss in unconfigured:
            print(f"  - {spec.display_name:16s}: missing {', '.join(miss)} | {spec.free_tier} | {spec.signup_url}")

    rows: List[Dict[str, str]] = []
    mismatches = 0

    for couple in BENCHMARK_COUPLES:
        js_score = compute_local_jyotishasutra_score(couple)
        row: Dict[str, str] = {
            "Couple": couple.label,
            "Drik": f"{couple.drik_total:.1f}",
            "JyotishaSutra": f"{js_score:.1f}",
        }
        if abs(js_score - couple.drik_total) > 1e-6:
            mismatches += 1
        for spec in configured:
            try:
                res = run_provider_match(spec, couple)
                delta = res.total - js_score
                marker = "OK" if abs(delta) < 1e-6 else f"{delta:+.1f}"
                row[spec.display_name] = f"{res.total:.1f} ({marker})"
                if abs(delta) > 1e-6:
                    mismatches += 1
            except Exception as exc:
                row[spec.display_name] = f"ERR ({type(exc).__name__})"
                mismatches += 1
        rows.append(row)

    headers = ["Couple", "Drik", "JyotishaSutra", *[s.display_name for s in configured]]
    print("\n=== Ashtakoota 36-Guna Cross-Platform Comparison ===")
    if args.markdown_summary:
        print("| " + " | ".join(headers) + " |")
        print("|" + "|".join(["---"] * len(headers)) + "|")
        for row in rows:
            print("| " + " | ".join(row[h] for h in headers) + " |")
    else:
        col_widths = {h: max(len(h), *(len(r[h]) for r in rows)) for h in headers}
        print("  " + " | ".join(h.ljust(col_widths[h]) for h in headers))
        print("  " + "-+-".join("-" * col_widths[h] for h in headers))
        for row in rows:
            print("  " + " | ".join(row[h].ljust(col_widths[h]) for h in headers))

    return 1 if (args.strict and mismatches > 0) else 0


if __name__ == "__main__":
    raise SystemExit(main())

"""Real-time cross-platform Ashtakoota verification runner.

Queries ALL available engines in real time without hardcoded expected scores:
  1. JyotishaSutra Live HTTP (`POST /api/match-kundli`, local ephemeral uvicorn or --jyotisha-url)
  2. Drik Panchang Live Web (`drikpanchang.com` real-time calculation)
  3. Prokerala Web Live (`prokerala.com` real-time calculation)
  4. Any configured developer API keys in `.env` (`NAVAMSHA_API_KEY`, `ASTROLOGICS_API_KEY`, etc.)

Also supports generating unseen random birth profiles (`--random N`) every run.

Usage:
  python scripts/compare_external_matching_apis.py
  python scripts/compare_external_matching_apis.py --random 3 --strict
  python scripts/compare_external_matching_apis.py --jyotisha-url http://127.0.0.1:8000
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import sys
from contextlib import nullcontext
from pathlib import Path
from typing import Dict, List

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.tests.external_api_clients import (  # noqa: E402
    BENCHMARK_COUPLES,
    PROVIDERS,
    BenchmarkCouple,
    compute_local_jyotishasutra_score,
    fetch_drik_live,
    fetch_jyotishasutra_http,
    fetch_prokerala_web_live,
    generate_random_couples,
    load_repo_dotenv,
    missing_credentials,
    probe_endpoint_reachability,
    run_provider_match,
    temporary_jyotishasutra_server,
)


def main() -> int:
    parser = argparse.ArgumentParser(description="Real-time Ashtakoota comparison across JyotishaSutra and external websites/APIs.")
    parser.add_argument("--probe", action="store_true", help="Probe HTTPS reachability for all 5 developer APIs.")
    parser.add_argument("--jyotisha-url", type=str, default=None, help="Existing JyotishaSutra backend URL (default: start ephemeral uvicorn).")
    parser.add_argument("--no-live-server", action="store_true", help="Use in-process Python engine instead of HTTP /api/match-kundli.")
    parser.add_argument("--skip-live-web", action="store_true", help="Skip live Drik Panchang and Prokerala Web calls.")
    parser.add_argument("--random", type=int, default=2, help="Number of unseen random Indian city couples to include (default: 2).")
    parser.add_argument("--random-only", action="store_true", help="Run ONLY randomly generated couples (zero fixed couples).")
    parser.add_argument("--strict", action="store_true", help="Exit 1 if JyotishaSutra differs from Drik Panchang Live.")
    parser.add_argument("--markdown-summary", action="store_true", help="Print a Markdown comparison table.")
    args = parser.parse_args()

    load_repo_dotenv()

    if args.probe:
        print("=== External Developer API Endpoint Reachability ===")
        for spec in PROVIDERS:
            try:
                status = probe_endpoint_reachability(spec)
                print(f"  [REACHABLE]   {spec.display_name:16s} -> {spec.method:4s} {spec.endpoint_url} (HTTP {status})")
            except Exception as exc:
                print(f"  [UNREACHABLE] {spec.display_name:16s} -> {type(exc).__name__}: {exc}")

    configured = [spec for spec in PROVIDERS if not missing_credentials(spec)]
    unconfigured = [(spec, missing_credentials(spec)) for spec in PROVIDERS if missing_credentials(spec)]

    if unconfigured:
        print("\n=== Unconfigured Developer API Keys (optional, live websites run without them) ===")
        for spec, miss in unconfigured:
            print(f"  - {spec.display_name:16s}: missing {', '.join(miss)} | {spec.free_tier} | {spec.signup_url}")

    couples: List[BenchmarkCouple] = []
    if not args.random_only:
        couples.extend(BENCHMARK_COUPLES)
    if args.random > 0:
        couples.extend(generate_random_couples(args.random))

    rows: List[Dict[str, str]] = []
    mismatches = 0

    server_ctx = (
        nullcontext(args.jyotisha_url)
        if args.jyotisha_url
        else (nullcontext(None) if args.no_live_server else temporary_jyotishasutra_server())
    )

    with server_ctx as js_base_url:
        js_col = "JyotishaSutra (Live HTTP)" if js_base_url else "JyotishaSutra (Local)"
        with ThreadPoolExecutor(max_workers=6) as pool:
            for couple in couples:
                print(f"  [LIVE] Checking {couple.label} ...", flush=True)
                js_fut = pool.submit(
                    (lambda c: fetch_jyotishasutra_http(c, base_url=js_base_url).total)
                    if js_base_url
                    else compute_local_jyotishasutra_score,
                    couple,
                )
                drik_fut = pool.submit(fetch_drik_live, couple) if not args.skip_live_web else None
                pk_fut = pool.submit(fetch_prokerala_web_live, couple) if not args.skip_live_web else None
                api_futs = {spec.display_name: pool.submit(run_provider_match, spec, couple) for spec in configured}

                js_score = js_fut.result()
                row: Dict[str, str] = {"Couple": couple.label, js_col: f"{js_score:.1f}"}

                if not args.skip_live_web:
                    try:
                        drik_live = drik_fut.result()
                        delta = js_score - drik_live.total
                        tol = 1e-6 if couple.drik_total >= 0 else 2.0
                        marker = "OK" if abs(delta) < 1e-6 else f"{delta:+.1f}"
                        row["Drik (Live)"] = f"{drik_live.total:.1f} ({marker})"
                        if abs(delta) > tol:
                            mismatches += 1
                    except Exception as exc:
                        row["Drik (Live)"] = f"ERR ({type(exc).__name__})"
                        mismatches += 1

                    try:
                        pk_live = pk_fut.result()
                        pk_delta = pk_live.total - js_score
                        row["ProkeralaWeb (Live)"] = f"{pk_live.total:.1f} ({pk_delta:+.1f})"
                    except Exception as exc:
                        row["ProkeralaWeb (Live)"] = f"ERR ({type(exc).__name__})"

                for display_name, fut in api_futs.items():
                    try:
                        res = fut.result()
                        delta = res.total - js_score
                        marker = "OK" if abs(delta) < 1e-6 else f"{delta:+.1f}"
                        row[f"{display_name} (Live)"] = f"{res.total:.1f} ({marker})"
                    except Exception as exc:
                        row[f"{display_name} (Live)"] = f"ERR ({type(exc).__name__})"

                rows.append(row)

    headers = ["Couple", js_col]
    if not args.skip_live_web:
        headers.extend(["Drik (Live)", "ProkeralaWeb (Live)"])
    headers.extend(f"{s.display_name} (Live)" for s in configured)

    print("\n=== Real-Time Ashtakoota 36-Guna Comparison (No Hardcoded Scores) ===")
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

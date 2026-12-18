"""Automated end-to-end test runner for JyotishaSutra Kundli Matchmaking.

Runs in three stages from a single command:
  1. Unit & Regression Suites (`backend/tests/test_kundli_bhakoot.py`,
     `backend/tests/test_external_apis_matching.py`).
  2. Live FastAPI Service E2E (`uvicorn backend.main:app` over HTTP):
     - Verifies `POST /api/match-kundli` matches all 5 Drik Panchang screenshots
       (Rajat x Chunduri = 24/36, Vikram x Sneha = 23/36, Rohan x Nisha = 16/36,
       Priya x Divya = 14/36, Arjun x Sneha = 10/36).
     - Verifies saved-profile matching round-trip (`POST /api/chart` -> `profile_id`
       -> `POST /api/match-kundli`) and deletes the synthetic test profile afterwards.
  3. External Astrology API Cross-Check (AstroLogics, Navamsha, AstrologyAPI,
     DivineAPI, Prokerala) when configured in `.env` or environment variables.

Usage:
  python test/automate_matchmaking_tests.py
  python test/automate_matchmaking_tests.py --no-live --probe-external
  python test/automate_matchmaking_tests.py --probe-external --email-on-fail
"""

from __future__ import annotations

import argparse
import datetime
import io
import json
import os
import smtplib
import socket
import subprocess
import sys
import time
import unittest
import urllib.request
import uuid
from email.message import EmailMessage
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple


REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.tests.external_api_clients import (  # noqa: E402
    BENCHMARK_COUPLES,
    PROVIDERS,
    load_repo_dotenv,
    missing_credentials,
    probe_endpoint_reachability,
    run_provider_match,
)


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _http_json(
    url: str,
    method: str = "GET",
    payload: Optional[Dict[str, Any]] = None,
    timeout: float = 90.0,
) -> Tuple[int, Dict[str, Any], float]:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Content-Type": "application/json"} if payload is not None else {}
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    started = time.time()
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
        body = json.loads(raw) if raw else {}
        return resp.status, body, time.time() - started


def run_unit_suites(probe_external: bool) -> bool:
    """Discover and execute backend Ashtakoota unit and contract test suites."""
    print("\n=== [1/3] Running Backend Matchmaking Unit & Contract Suites ===")
    prev_probe = os.environ.get("EXTERNAL_API_PROBE")
    if probe_external:
        os.environ["EXTERNAL_API_PROBE"] = "1"
    try:
        tests_dir = str(REPO_ROOT / "backend" / "tests")
        suite = unittest.defaultTestLoader.discover(
            start_dir=tests_dir,
            pattern="test_*.py",
            top_level_dir=tests_dir,
        )
        result = unittest.TextTestRunner(verbosity=2).run(suite)
        return result.wasSuccessful()
    finally:
        if prev_probe is None:
            os.environ.pop("EXTERNAL_API_PROBE", None)
        else:
            os.environ["EXTERNAL_API_PROBE"] = prev_probe


def run_live_api_e2e() -> bool:
    """Boot uvicorn backend.main:app on an ephemeral port and verify live HTTP endpoints."""
    print("\n=== [2/3] Running Live FastAPI E2E Verification (`POST /api/match-kundli`) ===")
    port = _find_free_port()
    base_url = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", str(port)],
        cwd=str(REPO_ROOT),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        text=True,
    )

    test_uid = f"auto-match-test-{uuid.uuid4().hex[:8]}"
    chart_bundle_file = REPO_ROOT / "backend" / "data" / "chart_bundles" / f"{test_uid}.json"
    passed = True

    try:
        for _ in range(60):
            try:
                status, _, _ = _http_json(f"{base_url}/", timeout=2.0)
                if status == 200:
                    break
            except Exception:
                time.sleep(0.5)
        else:
            stderr_tail = (proc.stderr.read() if proc.stderr else "")[-800:]
            print(f"[FAIL] uvicorn failed to start on {base_url}: {stderr_tail}")
            return False

        for couple in BENCHMARK_COUPLES:
            status, body, elapsed = _http_json(
                f"{base_url}/api/match-kundli",
                method="POST",
                payload={
                    "session_id": f"e2e-{couple.vara.name}-{couple.kanya.name}",
                    "person_a": {
                        "name": couple.vara.name,
                        "date_str": couple.vara.date,
                        "time_str": f"{couple.vara.time}:00",
                        "latitude": couple.vara.latitude,
                        "longitude": couple.vara.longitude,
                    },
                    "person_b": {
                        "name": couple.kanya.name,
                        "date_str": couple.kanya.date,
                        "time_str": f"{couple.kanya.time}:00",
                        "latitude": couple.kanya.latitude,
                        "longitude": couple.kanya.longitude,
                    },
                },
            )
            score = float(body["matching"]["ashtakoota"]["total_score"])
            ok = status == 200 and abs(score - couple.drik_total) < 1e-6
            tag = "PASS" if ok else "FAIL"
            print(
                f"  [{tag}] {couple.label:18s} -> HTTP {status} | "
                f"API={score:.1f}/36 (Drik={couple.drik_total:.1f}/36) [{elapsed:.1f}s]"
            )
            if not ok:
                passed = False

        # Verify saved-profile round-trip via /api/chart -> profile_id -> /api/match-kundli
        rajat_chunduri = BENCHMARK_COUPLES[0]
        st_chart, _, _ = _http_json(
            f"{base_url}/api/chart",
            method="POST",
            payload={
                "session_id": test_uid,
                "user_id": test_uid,
                "name": rajat_chunduri.vara.name,
                "date_str": rajat_chunduri.vara.date,
                "time_str": f"{rajat_chunduri.vara.time}:00",
                "latitude": rajat_chunduri.vara.latitude,
                "longitude": rajat_chunduri.vara.longitude,
            },
        )
        st_rt, rt_body, rt_elapsed = _http_json(
            f"{base_url}/api/match-kundli",
            method="POST",
            payload={
                "session_id": test_uid,
                "person_a": {"profile_id": test_uid},
                "person_b": {
                    "name": rajat_chunduri.kanya.name,
                    "date_str": rajat_chunduri.kanya.date,
                    "time_str": f"{rajat_chunduri.kanya.time}:00",
                    "latitude": rajat_chunduri.kanya.latitude,
                    "longitude": rajat_chunduri.kanya.longitude,
                },
            },
        )
        rt_score = float(rt_body["matching"]["ashtakoota"]["total_score"])
        rt_ok = st_chart == 200 and st_rt == 200 and abs(rt_score - rajat_chunduri.drik_total) < 1e-6
        print(
            f"  [{'PASS' if rt_ok else 'FAIL'}] Saved-profile RT -> HTTP {st_chart}/{st_rt} | "
            f"score={rt_score:.1f}/36 [{rt_elapsed:.1f}s]"
        )
        if not rt_ok:
            passed = False

        try:
            _http_json(f"{base_url}/api/profile/{test_uid}", method="DELETE", timeout=10.0)
        except Exception:
            pass
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        if chart_bundle_file.exists():
            chart_bundle_file.unlink()

    return passed


def run_external_api_checks(probe_external: bool, strict_external: bool) -> bool:
    """Verify reachability and score parity against configured third-party APIs."""
    print("\n=== [3/3] Checking Third-Party Astrology APIs ===")
    all_ok = True

    if probe_external:
        for spec in PROVIDERS:
            try:
                status = probe_endpoint_reachability(spec)
                print(f"  [REACHABLE]   {spec.display_name:16s} -> HTTP {status} ({spec.endpoint_url})")
            except Exception as exc:
                print(f"  [UNREACHABLE] {spec.display_name:16s} -> {type(exc).__name__}: {exc}")
                all_ok = False

    configured = [spec for spec in PROVIDERS if not missing_credentials(spec)]
    if not configured:
        print("  [INFO] No external API keys set in .env/env; live score diff skipped.")
        return all_ok

    for spec in configured:
        for couple in BENCHMARK_COUPLES:
            try:
                remote = run_provider_match(spec, couple)
                delta = remote.total - couple.drik_total
                match_ok = abs(delta) < 1e-6
                tag = "PASS" if match_ok else "DIFF"
                print(
                    f"  [{tag}] {spec.display_name:16s} | {couple.label:18s} -> "
                    f"{remote.total:.1f}/36 (Drik={couple.drik_total:.1f}/36, delta={delta:+.1f})"
                )
                if strict_external and not match_ok:
                    all_ok = False
            except Exception as exc:
                print(f"  [ERR]  {spec.display_name:16s} | {couple.label:18s} -> {type(exc).__name__}: {exc}")
                all_ok = False

    return all_ok


def _send_failure_email(summary_lines: List[str], recipient_override: Optional[str] = None) -> None:
    """Send an SMTP failure alert when any matchmaking test stage fails."""
    host = os.environ.get("SMTP_HOST", "").strip()
    port_raw = os.environ.get("SMTP_PORT", "465").strip()
    user = os.environ.get("SMTP_USER", "").strip()
    password = os.environ.get("SMTP_PASSWORD", "").strip()
    sender = os.environ.get("SMTP_FROM", user).strip() or user
    recipient = (recipient_override or os.environ.get("ALERT_EMAIL") or os.environ.get("ADMIN_EMAIL") or "").strip()

    if not (host and user and password and recipient):
        print("[ALERT] Failure email skipped: SMTP_HOST/SMTP_USER/SMTP_PASSWORD or ADMIN_EMAIL not set.")
        return

    port = int(port_raw) if port_raw.isdigit() else 465
    msg = EmailMessage()
    msg["Subject"] = f"[ALERT] JyotishaSutra Matchmaking Tests Failed ({datetime.datetime.now().strftime('%Y-%m-%d %H:%M')})"
    msg["From"] = sender
    msg["To"] = recipient
    msg.set_content("\n".join(summary_lines))

    try:
        if port == 465:
            with smtplib.SMTP_SSL(host, port, timeout=15) as server:
                server.login(user, password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(host, port, timeout=15) as server:
                server.starttls()
                server.login(user, password)
                server.send_message(msg)
        print(f"[ALERT] Failure notification email sent to {recipient}.")
    except Exception as exc:
        print(f"[ALERT] Failed to send failure email: {type(exc).__name__}: {exc}")


class _TeeBuffer(io.TextIOBase):
    """Mirror stdout writes into an in-memory log buffer for failure alerts."""

    def __init__(self, primary: Any) -> None:
        self.primary = primary
        self.buffer: List[str] = []

    def write(self, text: str) -> int:
        self.primary.write(text)
        self.buffer.append(text)
        return len(text)

    def flush(self) -> None:
        self.primary.flush()


def main() -> int:
    parser = argparse.ArgumentParser(description="Automate JyotishaSutra Kundli matchmaking verification.")
    parser.add_argument("--no-live", action="store_true", help="Skip booting local uvicorn HTTP server.")
    parser.add_argument("--probe-external", action="store_true", help="Probe HTTPS endpoints for all 5 external APIs.")
    parser.add_argument("--strict-external", action="store_true", help="Fail if any live external API differs from Drik.")
    parser.add_argument("--email-on-fail", action="store_true", help="Send SMTP email alert if any stage fails.")
    parser.add_argument("--alert-email", type=str, default=None, help="Override recipient email for failure alerts.")
    args = parser.parse_args()

    load_repo_dotenv()

    tee = _TeeBuffer(sys.stdout)
    orig_stdout = sys.stdout
    sys.stdout = tee
    try:
        unit_ok = run_unit_suites(probe_external=args.probe_external)
        live_ok = True if args.no_live else run_live_api_e2e()
        ext_ok = run_external_api_checks(probe_external=args.probe_external, strict_external=args.strict_external)
        overall = unit_ok and live_ok and ext_ok
        print(f"\n=== Automation Summary: unit={unit_ok}, live_e2e={live_ok}, external={ext_ok} ===")
    finally:
        sys.stdout = orig_stdout

    if not overall and args.email_on_fail:
        _send_failure_email(["".join(tee.buffer)[-6000:]], recipient_override=args.alert_email)

    return 0 if overall else 1


if __name__ == "__main__":
    raise SystemExit(main())

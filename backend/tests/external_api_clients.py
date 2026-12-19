"""Adapters and benchmark data for cross-checking Ashtakoota 36-Guna Milan
against five third-party Vedic astrology APIs:
  1. AstroLogics API (https://developers.astrologics.in)
  2. Navamsha API (https://navamsha.in)
  3. AstrologyAPI (https://astrologyapi.com)
  4. DivineAPI (https://divineapi.com)
  5. Prokerala API (https://api.prokerala.com)
"""

from __future__ import annotations

import base64
from contextlib import contextmanager
import datetime
import os
import random
import re
import socket
import subprocess
import sys
import tempfile
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Dict, Iterator, List, Optional, Tuple

import requests


REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_TIMEZONE_HOURS = 5.5
DEFAULT_TIMEZONE_ISO = "+05:30"
LIVE_REQUEST_HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}

_CITY_COORDS: Tuple[Tuple[str, float, float], ...] = (
    ("Delhi", 28.6519, 77.2314),
    ("Mumbai", 19.0728, 72.8825),
    ("Jaipur", 26.9197, 75.7878),
    ("Kolkata", 22.5625, 88.3631),
    ("Ahmedabad", 23.0258, 72.5872),
    ("Chennai", 13.0878, 80.2783),
    ("Hyderabad", 17.3842, 78.4564),
    ("Bengaluru", 12.9719, 77.5936),
    ("Pune", 18.5204, 73.8567),
    ("Lucknow", 26.8467, 80.9462),
    ("Varanasi", 25.3176, 82.9739),
    ("Indore", 22.7196, 75.8577),
    ("Bhopal", 23.2599, 77.4126),
    ("Kochi", 9.9312, 76.2673),
)


@dataclass(frozen=True)
class BenchmarkPerson:
    """Birth details for one chart in the Drik Panchang benchmark set."""

    name: str
    date: str  # YYYY-MM-DD
    time: str  # HH:MM
    place: str
    latitude: float
    longitude: float
    timezone: float = DEFAULT_TIMEZONE_HOURS
    timezone_iso: str = DEFAULT_TIMEZONE_ISO

    @property
    def ymd_hm(self) -> Tuple[int, int, int, int, int]:
        y, m, d = (int(x) for x in self.date.split("-"))
        hh, mm = (int(x) for x in self.time.split(":")[:2])
        return y, m, d, hh, mm

    @property
    def iso_datetime(self) -> str:
        return f"{self.date}T{self.time}:00{self.timezone_iso}"


@dataclass(frozen=True)
class BenchmarkCouple:
    """Verified Drik Panchang Ashtakoota benchmark pair (Vara x Kanya)."""

    label: str
    vara: BenchmarkPerson
    kanya: BenchmarkPerson
    drik_total: float


BENCHMARK_COUPLES: Tuple[BenchmarkCouple, ...] = (
    BenchmarkCouple(
        label="Rajat x Chunduri",
        vara=BenchmarkPerson("Rajat", "1962-02-02", "11:37", "Delhi", 28.6519, 77.2314),
        kanya=BenchmarkPerson("Chunduri", "1994-07-12", "16:15", "Ongole", 15.5036, 80.0444),
        drik_total=24.0,
    ),
    BenchmarkCouple(
        label="Vikram x Sneha",
        vara=BenchmarkPerson("Vikram", "1992-05-14", "07:25", "Mumbai", 19.0728, 72.8825),
        kanya=BenchmarkPerson("Sneha", "1993-03-27", "21:05", "Jaipur", 26.9197, 75.7878),
        drik_total=23.0,
    ),
    BenchmarkCouple(
        label="Rohan x Nisha",
        vara=BenchmarkPerson("Rohan", "1990-08-19", "04:10", "Kolkata", 22.5625, 88.3631),
        kanya=BenchmarkPerson("Nisha", "1994-04-22", "06:05", "Ahmedabad", 23.0258, 72.5872),
        drik_total=16.0,
    ),
    BenchmarkCouple(
        label="Priya x Divya",
        vara=BenchmarkPerson("Priya", "1995-11-02", "18:40", "Chennai", 13.0878, 80.2783),
        kanya=BenchmarkPerson("Divya", "1996-06-18", "09:15", "Hyderabad", 17.3842, 78.4564),
        drik_total=14.0,
    ),
    BenchmarkCouple(
        label="Arjun x Sneha",
        vara=BenchmarkPerson("Arjun", "1991-01-09", "13:50", "Bengaluru", 12.9719, 77.5936),
        kanya=BenchmarkPerson("Sneha", "1993-03-27", "21:05", "Jaipur", 26.9197, 75.7878),
        drik_total=10.0,
    ),
)


@dataclass(frozen=True)
class NormalizedMatchScore:
    """Provider-agnostic 36-point Ashtakoota score breakdown."""

    provider: str
    total: float
    kootas: Dict[str, float]
    raw: Dict[str, Any]


def load_repo_dotenv(dotenv_path: Optional[Path] = None) -> None:
    """Load key=value entries from .env into os.environ without overwriting existing vars."""
    target = dotenv_path or (REPO_ROOT / ".env")
    if not target.is_file():
        return
    for raw_line in target.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key:
            os.environ.setdefault(key, val)


def _canonical_koota_name(raw_name: str) -> str:
    key = raw_name.strip().lower().replace("-", "_").replace(" ", "_")
    aliases = {
        "varna": "varna",
        "vashya": "vashya",
        "vasya": "vashya",
        "tara": "tara",
        "dina": "tara",
        "tara_dina": "tara",
        "yoni": "yoni",
        "graha_maitri": "graha_maitri",
        "maitri": "graha_maitri",
        "gana": "gana",
        "gan": "gana",
        "bhakoot": "bhakoot",
        "bhakut": "bhakoot",
        "rasi": "bhakoot",
        "nadi": "nadi",
    }
    return aliases.get(key, key)


def _astrologics_payload(couple: BenchmarkCouple) -> Dict[str, Any]:
    return {
        "person_a": {
            "date": couple.vara.date,
            "time": couple.vara.time,
            "place": {"latitude": couple.vara.latitude, "longitude": couple.vara.longitude},
        },
        "person_b": {
            "date": couple.kanya.date,
            "time": couple.kanya.time,
            "place": {"latitude": couple.kanya.latitude, "longitude": couple.kanya.longitude},
        },
    }


def _parse_astrologics(payload: Dict[str, Any]) -> NormalizedMatchScore:
    data = payload.get("data", payload)
    kootas: Dict[str, float] = {}
    raw_kootas = data.get("kootas", [])
    if isinstance(raw_kootas, list):
        for item in raw_kootas:
            name = _canonical_koota_name(str(item.get("name") or item.get("label", "")))
            if name and item.get("score") is not None:
                kootas[name] = float(item["score"])
    elif isinstance(raw_kootas, dict):
        for name, item in raw_kootas.items():
            score = item.get("score") if isinstance(item, dict) else item
            if score is not None:
                kootas[_canonical_koota_name(name)] = float(score)
    total = float(data.get("total", sum(kootas.values())))
    return NormalizedMatchScore("AstroLogics API", total, kootas, payload)


def _navamsha_person(person: BenchmarkPerson) -> Dict[str, Any]:
    y, m, d, hh, mm = person.ymd_hm
    return {
        "year": y,
        "month": m,
        "date": d,
        "hours": hh,
        "minutes": mm,
        "seconds": 0,
        "latitude": person.latitude,
        "longitude": person.longitude,
        "timezone": person.timezone,
        "settings": {
            "observation_point": "topocentric",
            "ayanamsha": "lahiri",
            "language": "en",
            "node_type": "mean",
        },
    }


def _navamsha_payload(couple: BenchmarkCouple) -> Dict[str, Any]:
    return {
        "groom": _navamsha_person(couple.vara),
        "bride": _navamsha_person(couple.kanya),
    }


def _parse_navamsha(payload: Dict[str, Any]) -> NormalizedMatchScore:
    data = payload.get("output", payload.get("data", payload))
    kootas: Dict[str, float] = {}
    breakdown = data.get("breakdown", {})
    if isinstance(breakdown, dict):
        for name, item in breakdown.items():
            score = item.get("score") if isinstance(item, dict) else item
            if score is not None:
                kootas[_canonical_koota_name(name)] = float(score)
    total = float(data.get("total_score", data.get("total", sum(kootas.values()))))
    return NormalizedMatchScore("Navamsha API", total, kootas, payload)


def _astrologyapi_payload(couple: BenchmarkCouple) -> Dict[str, Any]:
    my, mm, md, mhh, mmi = couple.vara.ymd_hm
    fy, fm, fd, fhh, fmi = couple.kanya.ymd_hm
    return {
        "m_day": md,
        "m_month": mm,
        "m_year": my,
        "m_hour": mhh,
        "m_min": mmi,
        "m_lat": couple.vara.latitude,
        "m_lon": couple.vara.longitude,
        "m_tzone": couple.vara.timezone,
        "f_day": fd,
        "f_month": fm,
        "f_year": fy,
        "f_hour": fhh,
        "f_min": fmi,
        "f_lat": couple.kanya.latitude,
        "f_lon": couple.kanya.longitude,
        "f_tzone": couple.kanya.timezone,
    }


def _parse_astrologyapi(payload: Dict[str, Any]) -> NormalizedMatchScore:
    kootas: Dict[str, float] = {}
    for raw_key in ("varna", "vashya", "tara", "yoni", "maitri", "graha_maitri", "gan", "gana", "bhakut", "bhakoot", "nadi"):
        entry = payload.get(raw_key)
        if isinstance(entry, dict) and entry.get("received_points") is not None:
            kootas[_canonical_koota_name(raw_key)] = float(entry["received_points"])
    total_block = payload.get("total")
    if isinstance(total_block, dict) and total_block.get("received_points") is not None:
        total = float(total_block["received_points"])
    else:
        total = float(sum(kootas.values()))
    return NormalizedMatchScore("AstrologyAPI", total, kootas, payload)


def _divineapi_payload(couple: BenchmarkCouple, api_key: str) -> Dict[str, Any]:
    p1y, p1m, p1d, p1hh, p1mi = couple.vara.ymd_hm
    p2y, p2m, p2d, p2hh, p2mi = couple.kanya.ymd_hm
    return {
        "api_key": api_key,
        "lan": "en",
        "p1_full_name": couple.vara.name,
        "p1_day": p1d,
        "p1_month": p1m,
        "p1_year": p1y,
        "p1_hour": p1hh,
        "p1_min": p1mi,
        "p1_sec": 0,
        "p1_gender": "male",
        "p1_place": couple.vara.place,
        "p1_lat": couple.vara.latitude,
        "p1_lon": couple.vara.longitude,
        "p1_tzone": couple.vara.timezone,
        "p2_full_name": couple.kanya.name,
        "p2_day": p2d,
        "p2_month": p2m,
        "p2_year": p2y,
        "p2_hour": p2hh,
        "p2_min": p2mi,
        "p2_sec": 0,
        "p2_gender": "female",
        "p2_place": couple.kanya.place,
        "p2_lat": couple.kanya.latitude,
        "p2_lon": couple.kanya.longitude,
        "p2_tzone": couple.kanya.timezone,
    }


def _parse_divineapi(payload: Dict[str, Any]) -> NormalizedMatchScore:
    data = payload.get("data", payload)
    kootas: Dict[str, float] = {}
    milan = data.get("ashtakoot_milan", {})
    if isinstance(milan, dict):
        for name, item in milan.items():
            if isinstance(item, dict) and item.get("points_obtained") is not None:
                kootas[_canonical_koota_name(name)] = float(item["points_obtained"])
    total = float(data.get("total_points", sum(kootas.values())))
    return NormalizedMatchScore("DivineAPI", total, kootas, payload)


def _prokerala_params(couple: BenchmarkCouple) -> Dict[str, Any]:
    return {
        "ayanamsa": 1,
        "la": "en",
        "boy_dob": couple.vara.iso_datetime,
        "boy_coordinates": f"{couple.vara.latitude},{couple.vara.longitude}",
        "girl_dob": couple.kanya.iso_datetime,
        "girl_coordinates": f"{couple.kanya.latitude},{couple.kanya.longitude}",
    }


def _parse_prokerala(payload: Dict[str, Any]) -> NormalizedMatchScore:
    data = payload.get("data", payload)
    guna = data.get("guna_milan", {})
    kootas: Dict[str, float] = {}
    raw_koot = guna.get("ashtakoot", guna.get("koot", []))
    if isinstance(raw_koot, list):
        for item in raw_koot:
            if isinstance(item, dict) and item.get("received_points") is not None:
                kootas[_canonical_koota_name(str(item.get("name", "")))] = float(item["received_points"])
    elif isinstance(raw_koot, dict):
        for name, item in raw_koot.items():
            if isinstance(item, dict) and item.get("received_points") is not None:
                kootas[_canonical_koota_name(name)] = float(item["received_points"])
    total = float(guna.get("total_points", sum(kootas.values())))
    return NormalizedMatchScore("Prokerala API", total, kootas, payload)


@dataclass(frozen=True)
class ProviderSpec:
    """Declarative specification for one third-party Ashtakoota API."""

    key: str
    display_name: str
    endpoint_url: str
    method: str
    required_env_vars: Tuple[str, ...]
    free_tier: str
    signup_url: str
    payload_builder: Callable[[BenchmarkCouple], Dict[str, Any]]
    response_parser: Callable[[Dict[str, Any]], NormalizedMatchScore]
    caller: Callable[["ProviderSpec", BenchmarkCouple, requests.Session, float], NormalizedMatchScore]


def _call_astrologics(spec: ProviderSpec, couple: BenchmarkCouple, session: requests.Session, timeout: float) -> NormalizedMatchScore:
    api_key = os.environ["ASTROLOGICS_API_KEY"]
    resp = session.post(
        spec.endpoint_url,
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
        json=_astrologics_payload(couple),
        timeout=timeout,
    )
    resp.raise_for_status()
    return _parse_astrologics(resp.json())


def _call_navamsha(spec: ProviderSpec, couple: BenchmarkCouple, session: requests.Session, timeout: float) -> NormalizedMatchScore:
    api_key = os.environ["NAVAMSHA_API_KEY"]
    resp = session.post(
        spec.endpoint_url,
        headers={"X-API-Key": api_key, "Content-Type": "application/json"},
        json=_navamsha_payload(couple),
        timeout=timeout,
    )
    resp.raise_for_status()
    return _parse_navamsha(resp.json())


def _call_astrologyapi(spec: ProviderSpec, couple: BenchmarkCouple, session: requests.Session, timeout: float) -> NormalizedMatchScore:
    api_key = os.environ["ASTROLOGY_API_KEY"]
    user_id = os.environ.get("ASTROLOGY_API_USER_ID", "").strip()
    headers: Dict[str, str] = {"Content-Type": "application/json", "Accept-Language": "en"}
    if user_id:
        encoded = base64.b64encode(f"{user_id}:{api_key}".encode("utf-8")).decode("ascii")
        headers["Authorization"] = f"Basic {encoded}"
    else:
        headers["x-astrologyapi-key"] = api_key
    resp = session.post(
        spec.endpoint_url,
        headers=headers,
        json=_astrologyapi_payload(couple),
        timeout=timeout,
    )
    resp.raise_for_status()
    return _parse_astrologyapi(resp.json())


def _call_divineapi(spec: ProviderSpec, couple: BenchmarkCouple, session: requests.Session, timeout: float) -> NormalizedMatchScore:
    api_key = os.environ["DIVINE_API_KEY"]
    access_token = os.environ["DIVINE_ACCESS_TOKEN"]
    resp = session.post(
        spec.endpoint_url,
        headers={"Authorization": f"Bearer {access_token}"},
        json=_divineapi_payload(couple, api_key),
        timeout=timeout,
    )
    resp.raise_for_status()
    return _parse_divineapi(resp.json())


_prokerala_token_cache: Dict[str, str] = {}


def _get_prokerala_token(session: requests.Session, timeout: float) -> str:
    client_id = os.environ["PROKERALA_CLIENT_ID"]
    client_secret = os.environ["PROKERALA_CLIENT_SECRET"]
    cache_key = f"{client_id}:{client_secret[:4]}"
    if cache_key in _prokerala_token_cache:
        return _prokerala_token_cache[cache_key]
    resp = session.post(
        "https://api.prokerala.com/token",
        data={
            "grant_type": "client_credentials",
            "client_id": client_id,
            "client_secret": client_secret,
        },
        timeout=timeout,
    )
    resp.raise_for_status()
    token = resp.json()["access_token"]
    _prokerala_token_cache[cache_key] = token
    return token


def _call_prokerala(spec: ProviderSpec, couple: BenchmarkCouple, session: requests.Session, timeout: float) -> NormalizedMatchScore:
    token = _get_prokerala_token(session, timeout)
    resp = session.get(
        spec.endpoint_url,
        headers={"Authorization": f"Bearer {token}"},
        params=_prokerala_params(couple),
        timeout=timeout,
    )
    resp.raise_for_status()
    return _parse_prokerala(resp.json())


PROVIDERS: Tuple[ProviderSpec, ...] = (
    ProviderSpec(
        key="astrologics",
        display_name="AstroLogics API",
        endpoint_url="https://api.astrologics.in/v1/match/ashtakoot",
        method="POST",
        required_env_vars=("ASTROLOGICS_API_KEY",),
        free_tier="3,000 credits / 30 days (no card)",
        signup_url="https://developers.astrologics.in",
        payload_builder=_astrologics_payload,
        response_parser=_parse_astrologics,
        caller=_call_astrologics,
    ),
    ProviderSpec(
        key="navamsha",
        display_name="Navamsha API",
        endpoint_url="https://api.navamsha.in/api/v1/compatibility/ashtakoot",
        method="POST",
        required_env_vars=("NAVAMSHA_API_KEY",),
        free_tier="10,000 calls / month (no card)",
        signup_url="https://navamsha.in",
        payload_builder=_navamsha_payload,
        response_parser=_parse_navamsha,
        caller=_call_navamsha,
    ),
    ProviderSpec(
        key="astrologyapi",
        display_name="AstrologyAPI",
        endpoint_url="https://json.astrologyapi.com/v1/match_ashtakoot_points",
        method="POST",
        required_env_vars=("ASTROLOGY_API_KEY",),
        free_tier="150 free credits (no card)",
        signup_url="https://astrologyapi.com",
        payload_builder=_astrologyapi_payload,
        response_parser=_parse_astrologyapi,
        caller=_call_astrologyapi,
    ),
    ProviderSpec(
        key="divineapi",
        display_name="DivineAPI",
        endpoint_url="https://astroapi-3.divineapi.com/indian-api/v2/ashtakoot-milan",
        method="POST",
        required_env_vars=("DIVINE_API_KEY", "DIVINE_ACCESS_TOKEN"),
        free_tier="14-day free trial",
        signup_url="https://divineapi.com",
        payload_builder=lambda c: _divineapi_payload(c, "TEST_KEY"),
        response_parser=_parse_divineapi,
        caller=_call_divineapi,
    ),
    ProviderSpec(
        key="prokerala",
        display_name="Prokerala API",
        endpoint_url="https://api.prokerala.com/v2/astrology/kundli-matching",
        method="GET",
        required_env_vars=("PROKERALA_CLIENT_ID", "PROKERALA_CLIENT_SECRET"),
        free_tier="Free sandbox/demo tier",
        signup_url="https://api.prokerala.com",
        payload_builder=_prokerala_params,
        response_parser=_parse_prokerala,
        caller=_call_prokerala,
    ),
)


def missing_credentials(spec: ProviderSpec) -> List[str]:
    """Return missing environment variable names required for this provider."""
    load_repo_dotenv()
    return [var for var in spec.required_env_vars if not os.environ.get(var, "").strip()]


def _retry_on_rate_limit(call_fn: Callable[[], Any], max_attempts: int = 4) -> Any:
    """Retry transient HTTP 429 / 503 responses with bounded exponential backoff."""
    for attempt in range(max_attempts):
        try:
            return call_fn()
        except requests.HTTPError as exc:
            status = exc.response.status_code if exc.response is not None else None
            if status in (429, 503) and attempt + 1 < max_attempts:
                retry_after = exc.response.headers.get("Retry-After") if exc.response is not None else None
                try:
                    delay = max(1.0, min(15.0, float(retry_after))) if retry_after else (1.5 * (2**attempt))
                except ValueError:
                    delay = 1.5 * (2**attempt)
                time.sleep(delay)
                continue
            raise


def run_provider_match(spec: ProviderSpec, couple: BenchmarkCouple, timeout: float = 20.0) -> NormalizedMatchScore:
    """Execute one live Ashtakoota matching call against a third-party API."""
    load_repo_dotenv()
    with requests.Session() as session:
        return _retry_on_rate_limit(lambda: spec.caller(spec, couple, session, timeout))


def compute_local_jyotishasutra_score(couple: BenchmarkCouple) -> float:
    """Compute Ashtakoota Guna Milan total score using the local JyotishaSutra Matchmaking engine."""
    from services.astrology.horoscope import calculate_matching_horoscope_data
    from services.astrology.kundli_matching import calculate_kundli_matching

    chart_a = calculate_matching_horoscope_data(
        *couple.vara.ymd_hm,
        0,
        couple.vara.latitude,
        couple.vara.longitude,
        couple.vara.timezone,
    )
    chart_b = calculate_matching_horoscope_data(
        *couple.kanya.ymd_hm,
        0,
        couple.kanya.latitude,
        couple.kanya.longitude,
        couple.kanya.timezone,
    )
    res = calculate_kundli_matching(chart_a, chart_b, couple.vara.name, couple.kanya.name)
    return float(res["ashtakoota"]["total_score"])


def probe_endpoint_reachability(spec: ProviderSpec, timeout: float = 10.0) -> int:
    """Verify upstream DNS/TLS/HTTP routing without credentials (expects HTTP 401/403/405/404)."""
    method = "GET" if spec.method == "GET" else "POST"
    with requests.Session() as session:
        resp = session.request(method, spec.endpoint_url, timeout=timeout)
        return resp.status_code


def generate_random_couples(count: int = 2, seed: Optional[int] = None) -> List[BenchmarkCouple]:
    """Generate fresh unseen synthetic birth pairs across Indian cities for real-time testing."""
    rng = random.Random(seed)
    couples: List[BenchmarkCouple] = []
    for idx in range(count):
        c1, lat1, lon1 = rng.choice(_CITY_COORDS)
        c2, lat2, lon2 = rng.choice(_CITY_COORDS)
        d1 = datetime.date(1986, 1, 1) + datetime.timedelta(days=rng.randint(0, 6200))
        d2 = datetime.date(1988, 1, 1) + datetime.timedelta(days=rng.randint(0, 6200))
        h1, m1 = rng.randint(0, 23), rng.randint(0, 59)
        h2, m2 = rng.randint(0, 23), rng.randint(0, 59)
        vara = BenchmarkPerson(f"Vara_{idx+1}", d1.isoformat(), f"{h1:02d}:{m1:02d}", c1, lat1, lon1)
        kanya = BenchmarkPerson(f"Kanya_{idx+1}", d2.isoformat(), f"{h2:02d}:{m2:02d}", c2, lat2, lon2)
        couples.append(BenchmarkCouple(f"Random#{idx+1} ({c1} x {c2})", vara, kanya, drik_total=-1.0))
    return couples


def fetch_jyotishasutra_http(
    couple: BenchmarkCouple,
    base_url: str = "http://127.0.0.1:8000",
    timeout: float = 60.0,
) -> NormalizedMatchScore:
    """Fetch a real-time Ashtakoota score from a running JyotishaSutra HTTP backend."""
    url = base_url.rstrip("/") + "/api/match-kundli"
    payload = {
        "session_id": f"realtime-{couple.vara.name}-{couple.kanya.name}",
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
    }
    resp = requests.post(url, json=payload, timeout=timeout)
    resp.raise_for_status()
    data = resp.json()
    ash = data["matching"]["ashtakoota"]
    kootas = {
        _canonical_koota_name(name): float(details["obtained"])
        for name, details in ash.get("factors", {}).items()
    }
    return NormalizedMatchScore("JyotishaSutra HTTP", float(ash["total_score"]), kootas, data)


@contextmanager
def temporary_jyotishasutra_server(host: str = "127.0.0.1", startup_timeout: float = 75.0) -> Iterator[str]:
    """Boot uvicorn backend.main:app on an ephemeral local port and tear it down cleanly."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind((host, 0))
        port = int(sock.getsockname()[1])

    base_url = f"http://{host}:{port}"
    err_file = tempfile.TemporaryFile(mode="w+", encoding="utf-8")
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "backend.main:app", "--host", host, "--port", str(port)],
        cwd=str(REPO_ROOT),
        stdout=subprocess.DEVNULL,
        stderr=err_file,
        text=True,
    )
    try:
        deadline = time.time() + startup_timeout
        while time.time() < deadline:
            try:
                if requests.get(f"{base_url}/", timeout=2.0).status_code == 200:
                    break
            except Exception:
                time.sleep(0.5)
        else:
            err_file.seek(0)
            stderr_tail = err_file.read()[-800:]
            raise RuntimeError(f"uvicorn failed to become ready on {base_url}: {stderr_tail}")
        yield base_url
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        err_file.close()


_geo_lock = threading.Lock()
_drik_geo_cache: Dict[str, Dict[str, Any]] = {}
_prokerala_geo_cache: Dict[str, Tuple[str, str]] = {}


def _drik_geo_lookup(city: str, session: requests.Session, timeout: float) -> Dict[str, Any]:
    with _geo_lock:
        cached = _drik_geo_cache.get(city)
    if cached is not None:
        return cached
    search_term = "Cochin" if city.strip().lower() == "kochi" else city
    resp = session.get(
        "https://www.drikpanchang.com/ajax/geo/dp-city-search.php",
        params={"search": search_term, "prime-geo": "false"},
        headers=LIVE_REQUEST_HEADERS,
        timeout=timeout,
    )
    resp.raise_for_status()
    geonames = resp.json().get("geonames", [])
    if not geonames:
        raise ValueError(f"Drik Panchang geo lookup returned no match for city: {city}")
    india = [g for g in geonames if g.get("country") == "India"]
    chosen = india[0] if india else geonames[0]
    with _geo_lock:
        _drik_geo_cache[city] = chosen
    return chosen


def _drik_koota_extract(clean_pipes_text: str) -> Dict[str, float]:
    koota_map: Dict[str, float] = {}
    for label, key in (
        ("Varna", "varna"),
        ("Vashya", "vashya"),
        ("Tara", "tara"),
        ("Yoni", "yoni"),
        ("Maitri", "graha_maitri"),
        ("Gana", "gana"),
        ("Bhakuta", "bhakoot"),
        ("Nadi", "nadi"),
    ):
        m = re.search(
            rf'\|\s*{label}\s*(?:\|\s*)+\d+(?:\.\d+)?\s*(?:\|\s*)+(\d+(?:\.\d+)?)\s*\|',
            clean_pipes_text,
            re.I,
        )
        if m:
            koota_map[key] = float(m.group(1))
    return koota_map


def fetch_drik_live(couple: BenchmarkCouple, timeout: float = 20.0) -> NormalizedMatchScore:
    """Query Drik Panchang live in real time and return total Guna score + Kootas."""
    with requests.Session() as session:
        g1 = _drik_geo_lookup(couple.vara.place, session, timeout)
        g2 = _drik_geo_lookup(couple.kanya.place, session, timeout)
        d1 = "/".join(reversed(couple.vara.date.split("-")))
        d2 = "/".join(reversed(couple.kanya.date.split("-")))
        payload = {
            "dp_payload": {
                "kundali_id": -100,
                "kundali_name": couple.vara.name,
                "kundali_date": d1,
                "kundali_time": f"{couple.vara.time}:00",
                "kundali_city": g1["city"],
                "kundali_state": g1["state"],
                "kundali_country": g1["country"],
                "kundali_latitude": g1["latitude"],
                "kundali_longitude": g1["longitude"],
                "kundali_elevation": g1["elevation"],
                "kundali_olson_timezone": g1["olson_timezone"],
                "kundali_timezone_offset": g1["timezone_offset"],
                "kundali_ayanamsha": "chitra-paksha",
                "second_kundali_id": -100,
                "second_kundali_name": couple.kanya.name,
                "second_kundali_date": d2,
                "second_kundali_time": f"{couple.kanya.time}:00",
                "second_kundali_city": g2["city"],
                "second_kundali_state": g2["state"],
                "second_kundali_country": g2["country"],
                "second_kundali_latitude": g2["latitude"],
                "second_kundali_longitude": g2["longitude"],
                "second_kundali_elevation": g2["elevation"],
                "second_kundali_olson_timezone": g2["olson_timezone"],
                "second_kundali_timezone_offset": g2["timezone_offset"],
                "second_kundali_ayanamsha": "chitra-paksha",
            }
        }
        def _post_drik() -> requests.Response:
            r = session.post(
                "https://www.drikpanchang.com/ajax/jyotisha/horoscope-match/dp-horoscope-match-post.php",
                headers={
                    **LIVE_REQUEST_HEADERS,
                    "Origin": "https://www.drikpanchang.com",
                    "Referer": "https://www.drikpanchang.com/jyotisha/horoscope-match/horoscope-match.html",
                    "Content-Type": "application/json; charset=utf-8",
                    "X-Requested-With": "XMLHttpRequest",
                },
                json=payload,
                timeout=timeout,
            )
            r.raise_for_status()
            return r

        resp = _retry_on_rate_limit(_post_drik)
        txt = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " | ", resp.text))
        match = re.search(r"Total Guna Milan.{0,200}?(\d+(?:\.\d+)?)\s*(?:\|\s*)+36", txt, re.I)
        if not match:
            raise ValueError(f"Could not parse Drik Panchang Guna score from response: {txt[:300]}")
        banner_total = float(match.group(1))
        kootas = _drik_koota_extract(txt)
        koota_sum = round(sum(kootas.values()), 2) if len(kootas) == 8 else banner_total
        return NormalizedMatchScore(
            "Drik Panchang (Live)",
            banner_total,
            kootas,
            {"koota_sum": koota_sum, "html_length": len(resp.text)},
        )


def _prokerala_geo_lookup(city: str, session: requests.Session, timeout: float) -> Tuple[str, str]:
    with _geo_lock:
        cached = _prokerala_geo_cache.get(city)
    if cached is not None:
        return cached
    resp = session.get(
        "https://www.prokerala.com/astrology/search.php",
        params={"q": city},
        headers=LIVE_REQUEST_HEADERS,
        timeout=timeout,
    )
    resp.raise_for_status()
    rows = resp.json()
    if not rows:
        raise ValueError(f"Prokerala geo lookup returned no match for city: {city}")
    india_rows = [r for r in rows if "|India|IN|" in r]
    parts = (india_rows[0] if india_rows else rows[0]).split("|")
    label = ", ".join(p for p in (parts[1], parts[2], parts[3]) if p)
    result = (parts[0], label)
    with _geo_lock:
        _prokerala_geo_cache[city] = result
    return result


def _prokerala_split_dt(date_str: str, time_str: str) -> Tuple[str, str, str, str, str, str]:
    year, month, day = (str(int(x)) for x in date_str.split("-"))
    hour24, minute = (int(x) for x in time_str.split(":")[:2])
    ampm = "am" if hour24 < 12 else "pm"
    hour12 = hour24 % 12 or 12
    return year, month, day, str(hour12), f"{minute:02d}", ampm


def fetch_prokerala_web_live(couple: BenchmarkCouple, timeout: float = 20.0) -> NormalizedMatchScore:
    """Query Prokerala Web Kundali Matching live without an API key."""
    with requests.Session() as session:
        bloc, blabel = _prokerala_geo_lookup(couple.vara.place, session, timeout)
        gloc, glabel = _prokerala_geo_lookup(couple.kanya.place, session, timeout)
        by, bm, bd, bh, bmi, bap = _prokerala_split_dt(couple.vara.date, couple.vara.time)
        gy, gm, gd, gh, gmi, gap = _prokerala_split_dt(couple.kanya.date, couple.kanya.time)
        resp = session.post(
            "https://www.prokerala.com/astrology/kundali-matching/",
            headers={**LIVE_REQUEST_HEADERS, "Referer": "https://www.prokerala.com/astrology/kundali-matching/"},
            data={
                "compatibility_system": "Guna Milan",
                "bname": couple.vara.name,
                "blocation": blabel,
                "bloc": bloc,
                "byear": by,
                "bmonth": bm,
                "bday": bd,
                "bhour": bh,
                "bmin": bmi,
                "bapm": bap,
                "bgender": "male",
                "gname": couple.kanya.name,
                "glocation": glabel,
                "gloc": gloc,
                "gyear": gy,
                "gmonth": gm,
                "gday": gd,
                "ghour": gh,
                "gmin": gmi,
                "gapm": gap,
                "ggender": "female",
                "p": "1",
            },
            timeout=timeout,
        )
        resp.raise_for_status()
        txt = re.sub(r"\s+", " ", re.sub(r"<script.*?</script>|<style.*?</style>|<[^>]+>", " ", resp.text, flags=re.S))
        match = re.search(r"(?:Your Gun Milan Score|Total Guna Milan Points)\s+(\d+(?:\.\d+)?)\s*/\s*36", txt, re.I)
        if not match:
            raise ValueError("Could not parse Prokerala web Guna score from HTML response.")
        total = float(match.group(1))
        return NormalizedMatchScore("Prokerala Web (Live)", total, {}, {"html_length": len(resp.text)})

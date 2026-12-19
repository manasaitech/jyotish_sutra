"""
Vedic Astrology calculations using Swiss Ephemeris C-bindings.

This module delegates 100% of Julian Day, Ayanamsha, planet positions,
and house/ascendant computations to the compiled Swiss Ephemeris library,
eliminating manual math approximations.
"""

import os
import threading
import swisseph as swe

# Resolve ephemeris files directory path
_BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_EPHEM_PATH = os.path.abspath(os.path.join(
    os.path.dirname(_BACKEND_DIR),  # project root from services/
    "backend", "data", "ephemeris"
))

if os.path.exists(_EPHEM_PATH):
    swe.set_ephe_path(_EPHEM_PATH)

DEFAULT_SIDEREAL_MODE = swe.SIDM_LAHIRI
MATCHING_SIDEREAL_MODE = swe.SIDM_LAHIRI_VP285
_SIDEREAL_LOCK = threading.Lock()

# Set global sidereal mode to Lahiri for all standard chart/Dasha/D1/D9 tabs
swe.set_sid_mode(DEFAULT_SIDEREAL_MODE)


def datetime_to_jd(year: int, month: int, day: int, hour_utc: float) -> float:
    """Convert UTC calendar date and decimal hour to Julian Day Number using Swiss Ephemeris."""
    return swe.julday(year, month, day, hour_utc)


def get_lahiri_ayanamsa(jd: float, sidereal_mode: int | None = None) -> float:
    """Get the true sidereal Ayanamsha from Swiss Ephemeris without leaking mode state."""
    mode = DEFAULT_SIDEREAL_MODE if sidereal_mode is None else sidereal_mode
    with _SIDEREAL_LOCK:
        if mode != DEFAULT_SIDEREAL_MODE:
            swe.set_sid_mode(mode)
        try:
            return swe.get_ayanamsa_ut(jd)
        finally:
            if mode != DEFAULT_SIDEREAL_MODE:
                swe.set_sid_mode(DEFAULT_SIDEREAL_MODE)


def get_sidereal_positions(jd: float, sidereal_mode: int | None = None) -> dict:
    """Calculate geocentric sidereal positions of all planets using Swiss Ephemeris."""
    swe_planets = {
        'sun': swe.SUN,
        'moon': swe.MOON,
        'mercury': swe.MERCURY,
        'venus': swe.VENUS,
        'mars': swe.MARS,
        'jupiter': swe.JUPITER,
        'saturn': swe.SATURN,
    }
    mode = DEFAULT_SIDEREAL_MODE if sidereal_mode is None else sidereal_mode
    positions = {}

    with _SIDEREAL_LOCK:
        if mode != DEFAULT_SIDEREAL_MODE:
            swe.set_sid_mode(mode)
        try:
            # Calculate geocentric positions directly in sidereal mode
            for name, swe_id in swe_planets.items():
                res = swe.calc_ut(jd, swe_id, swe.FLG_SIDEREAL)
                positions[name] = res[0][0]

            # True node for Rahu, Ketu is Rahu + 180
            rahu_res = swe.calc_ut(jd, swe.TRUE_NODE, swe.FLG_SIDEREAL)
            positions['rahu'] = rahu_res[0][0]
            positions['ketu'] = (rahu_res[0][0] + 180.0) % 360.0
        finally:
            if mode != DEFAULT_SIDEREAL_MODE:
                swe.set_sid_mode(DEFAULT_SIDEREAL_MODE)

    return positions


def get_house_cusps(jd: float, lat: float, lon: float, sidereal_mode: int | None = None) -> tuple:
    """Compute Whole Sign house positions and true Sidereal Ascendant using Swiss Ephemeris."""
    mode = DEFAULT_SIDEREAL_MODE if sidereal_mode is None else sidereal_mode
    with _SIDEREAL_LOCK:
        if mode != DEFAULT_SIDEREAL_MODE:
            swe.set_sid_mode(mode)
        try:
            # houses_ex returns (cusps, ascmc) in sidereal mode when FLG_SIDEREAL is passed
            cusps, ascmc = swe.houses_ex(jd, lat, lon, b'W', swe.FLG_SIDEREAL)
        finally:
            if mode != DEFAULT_SIDEREAL_MODE:
                swe.set_sid_mode(DEFAULT_SIDEREAL_MODE)

    # ascmc[0] with FLG_SIDEREAL is already the true sidereal Ascendant
    ascendant_sidereal = ascmc[0] % 360.0

    # Calculate Whole Sign house boundaries based on sidereal Ascendant sign
    asc_sign_idx = int(ascendant_sidereal // 30)
    house_cusps_sidereal = [(asc_sign_idx * 30.0 + i * 30.0) % 360.0 for i in range(12)]

    return ascendant_sidereal, house_cusps_sidereal

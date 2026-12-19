"""
Regression test suite for Ashtakoota 36-Guna Milan aligned with Drik Panchang.
Verifies all 5 benchmark birth-chart pairs (24, 23, 16, 14, 10), Bhakoot & Nadi
Parihara flags with strict 0-point numeric scoring, 15-degree Vashya splits,
and BPHS Naisargika Maitri friendships.
"""

import sys
import unittest
from pathlib import Path
from unittest.mock import patch

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))
if str(REPO_ROOT / "backend") not in sys.path:
    sys.path.insert(0, str(REPO_ROOT / "backend"))

from api.matching import resolve_matching_timezone_offset, resolve_person_chart
from models.request import PersonMatchInput
from services.astrology.horoscope import calculate_horoscope_data, calculate_matching_horoscope_data
from services.astrology.swiss_ephemeris import (
    DEFAULT_SIDEREAL_MODE,
    MATCHING_SIDEREAL_MODE,
    datetime_to_jd,
    get_lahiri_ayanamsa,
)
from services.astrology.kundli_matching import (
    calculate_bhakoot,
    calculate_graha_maitri,
    calculate_kundli_matching,
    calculate_nadi,
    calculate_vashya,
    calculate_yoni,
)


class BhakootStandardAlignmentTests(unittest.TestCase):
    def test_1_rajat_chunduri_matches_24_guna_and_zero_bhakoot(self):
        """Real birth charts from screenshot (1962-02-02 11:37 Delhi vs 1994-07-12 16:15 Ongole) -> 24/36."""
        rajat = calculate_horoscope_data(1962, 2, 2, 11, 37, 0, 28.6519, 77.2314, 5.5)
        chunduri = calculate_horoscope_data(1994, 7, 12, 16, 15, 0, 15.5036, 80.0444, 5.5)

        res = calculate_kundli_matching(rajat, chunduri, "Rajat", "Chunduri")
        bhakoot = res["ashtakoota"]["factors"]["bhakoot"]

        self.assertEqual(bhakoot["obtained"], 0.0)
        self.assertEqual(res["ashtakoota"]["total_score"], 24.0)
        self.assertTrue(bhakoot["cancellation"])
        self.assertFalse(bhakoot["is_dosha"])
        self.assertIn("Jupiter", bhakoot["cancellation_reason"])
        self.assertIn("Sun", bhakoot["cancellation_reason"])

    def test_2_navapanchama_5_9_scores_zero_not_four(self):
        """Standard Ashtakoota Bhakoot is binary (7 or 0); 5/9 Navapanchama must never return 4.0."""
        pairs_5_9 = [
            ("Aries", "Leo"),
            ("Sagittarius", "Leo"),
            ("Gemini", "Aquarius"),
            ("Cancer", "Pisces"),
        ]
        for s1, s2 in pairs_5_9:
            res = calculate_bhakoot(s1, s2)
            self.assertEqual(res["obtained"], 0.0, f"Expected 0.0 for {s1}-{s2}, got {res['obtained']}")

    def test_3_navapanchama_without_friendly_lords_flags_active_dosha(self):
        """5/9 pairs whose Rashi lords are NOT mutual friends must flag an active Bhakoot Dosha."""
        unfriendly_5_9 = [
            ("Gemini", "Aquarius"),  # Mercury -> Saturn = Neutral (0)
            ("Scorpio", "Cancer"),   # Moon -> Mars = Neutral (0)
        ]
        for s1, s2 in unfriendly_5_9:
            res = calculate_bhakoot(s1, s2)
            self.assertEqual(res["obtained"], 0.0)
            self.assertTrue(res["is_dosha"], f"Expected active dosha for {s1}-{s2}")
            self.assertFalse(res["cancellation"])

    def test_4_navapanchama_with_mutual_friend_lords_cancels_dosha(self):
        """5/9 pairs whose Rashi lords are mutual natural friends must cancel Bhakoot Dosha."""
        friendly_5_9 = [
            ("Sagittarius", "Leo"),    # Jupiter & Sun
            ("Aries", "Sagittarius"),  # Mars & Jupiter
            ("Taurus", "Virgo"),       # Venus & Mercury
            ("Pisces", "Scorpio"),     # Jupiter & Mars
        ]
        for s1, s2 in friendly_5_9:
            res = calculate_bhakoot(s1, s2)
            self.assertEqual(res["obtained"], 0.0)
            self.assertTrue(res["cancellation"], f"Expected cancellation for friendly lords {s1}-{s2}")
            self.assertFalse(res["is_dosha"])
            self.assertIn("Mutual friends", res["cancellation_reason"])

    def test_5_dwindwadasa_and_shadashtaka_with_mutual_friend_lords_cancel_dosha(self):
        """2/12 and 6/8 pairs with mutual natural friend lords also qualify for Bhakoot Parihara."""
        friendly_dosha_pairs = [
            ("Leo", "Cancer"),      # 2/12, Sun & Moon (mutual friends)
            ("Taurus", "Gemini"),   # 2/12, Venus & Mercury (mutual friends)
            ("Virgo", "Libra"),     # 2/12, Mercury & Venus (mutual friends)
            ("Leo", "Pisces"),      # 6/8, Sun & Jupiter (mutual friends)
        ]
        for s1, s2 in friendly_dosha_pairs:
            res = calculate_bhakoot(s1, s2)
            self.assertEqual(res["obtained"], 0.0)
            self.assertTrue(res["cancellation"], f"Expected cancellation for {s1}-{s2}")
            self.assertFalse(res["is_dosha"])

    def test_6_drik_vashya_half_sign_split_maitri_and_profile_resolution(self):
        """Verify 15-deg Vashya split, BPHS Moon-Mercury/Moon-Jupiter Maitri, and saved profile loading."""
        # Drik Panchang half-sign split: Sagittarius 0-15 is Manava, 15-30 is Chatushpada
        self.assertEqual(calculate_vashya("Sagittarius", "Leo", 11.95, 9.58)["boy_vashya"], "Manava")
        self.assertEqual(calculate_vashya("Sagittarius", "Leo", 22.0, 9.58)["boy_vashya"], "Chatushpada")
        self.assertEqual(calculate_vashya("Capricorn", "Leo", 10.0, 9.58)["boy_vashya"], "Chatushpada")
        self.assertEqual(calculate_vashya("Capricorn", "Leo", 20.0, 9.58)["boy_vashya"], "Jalachara")

        # BPHS Naisargika Maitri fixes
        self.assertEqual(calculate_graha_maitri("Cancer", "Virgo")["obtained"], 1.0)       # Moon x Mercury
        self.assertEqual(calculate_graha_maitri("Cancer", "Sagittarius")["obtained"], 4.0)  # Moon x Jupiter

        # Saved profile resolution extracts birth_details["name"] and recomputes when longitude missing
        fake_stored = {
            "user_id": "prof-1",
            "birth_details": {
                "name": "Chunduri",
                "date_of_birth": "1994-07-12",
                "time_of_birth": "16:15:00",
                "latitude": 15.5036,
                "longitude": 80.0444,
                "timezone_offset": 5.5,
            },
            "natal_chart": {"natal": {"metadata": {"moon_sign": "Leo", "nakshatra": "Magha"}, "planets": {"moon": {"sign": "Leo"}}}},
        }
        with patch("api.matching.profile_store.load_profile", return_value=fake_stored):
            chart_b, name_b = resolve_person_chart(PersonMatchInput(profile_id="prof-1", name="Fallback"))
        self.assertEqual(name_b, "Chunduri")
        self.assertIsInstance(chart_b["planets"]["moon"]["longitude"], float)

    def test_7_different_dob_time_navapanchama_friendly_lords_vikram_sneha(self):
        """Mumbai (1992-05-14 07:25) x Jaipur (1993-03-27 21:05): Virgo-Taurus 9/5 cancels via Mercury & Venus."""
        vikram = calculate_horoscope_data(1992, 5, 14, 7, 25, 0, 19.0760, 72.8777, 5.5)
        sneha = calculate_horoscope_data(1993, 3, 27, 21, 5, 0, 26.9124, 75.7873, 5.5)

        res = calculate_kundli_matching(vikram, sneha, "Vikram", "Sneha")
        b = res["ashtakoota"]["factors"]["bhakoot"]
        self.assertEqual(res["person_a_details"]["moon_sign"], "Virgo")
        self.assertEqual(res["person_b_details"]["moon_sign"], "Taurus")
        self.assertEqual(b["obtained"], 0.0)
        self.assertEqual(res["ashtakoota"]["total_score"], 23.0)
        self.assertTrue(b["cancellation"])
        self.assertFalse(b["is_dosha"])
        self.assertIn("Mercury", b["cancellation_reason"])
        self.assertIn("Venus", b["cancellation_reason"])

    def test_8_different_dob_time_navapanchama_active_dosha_priya_divya(self):
        """Chennai (1995-11-02 18:40) x Hyderabad (1996-06-18 09:15): Aquarius-Gemini -> 14/36 on Drik Panchang."""
        priya = calculate_horoscope_data(1995, 11, 2, 18, 40, 0, 13.0827, 80.2707, 5.5)
        divya = calculate_horoscope_data(1996, 6, 18, 9, 15, 0, 17.3850, 78.4867, 5.5)

        res = calculate_kundli_matching(priya, divya, "Priya", "Divya")
        b = res["ashtakoota"]["factors"]["bhakoot"]
        self.assertEqual(res["person_a_details"]["moon_sign"], "Aquarius")
        self.assertEqual(res["person_b_details"]["moon_sign"], "Gemini")
        self.assertEqual(b["obtained"], 0.0)
        self.assertEqual(res["ashtakoota"]["total_score"], 14.0)
        self.assertTrue(b["is_dosha"])
        self.assertFalse(b["cancellation"])

    def test_9_different_dob_time_dwindwadasa_friendly_lords_rohan_nisha(self):
        """Kolkata (1990-08-19 04:10) x Ahmedabad (1994-04-22 06:05): Cancer-Leo -> 16/36 on Drik Panchang."""
        rohan = calculate_horoscope_data(1990, 8, 19, 4, 10, 0, 22.5726, 88.3639, 5.5)
        nisha = calculate_horoscope_data(1994, 4, 22, 6, 5, 0, 23.0225, 72.5714, 5.5)

        res = calculate_kundli_matching(rohan, nisha, "Rohan", "Nisha")
        b = res["ashtakoota"]["factors"]["bhakoot"]
        nadi = res["ashtakoota"]["factors"]["nadi"]
        self.assertEqual(res["person_a_details"]["moon_sign"], "Cancer")
        self.assertEqual(res["person_b_details"]["moon_sign"], "Leo")
        self.assertEqual(b["obtained"], 0.0)
        self.assertEqual(nadi["obtained"], 0.0)
        self.assertTrue(nadi["cancellation"])
        self.assertFalse(nadi["is_dosha"])
        self.assertEqual(res["ashtakoota"]["total_score"], 16.0)
        self.assertTrue(b["cancellation"])
        self.assertFalse(b["is_dosha"])
        self.assertIn("Moon", b["cancellation_reason"])
        self.assertIn("Sun", b["cancellation_reason"])

    def test_10_different_dob_time_arjun_sneha_and_active_dosha_regressions(self):
        """Arjun x Sneha -> 10/36 on Drik Panchang; Same-lord Parihara & active 2/12 Dosha stay flagged."""
        sneha = calculate_horoscope_data(1993, 3, 27, 21, 5, 0, 26.9124, 75.7873, 5.5)
        arjun = calculate_horoscope_data(1991, 1, 9, 13, 50, 0, 12.9716, 77.5946, 5.5)
        pooja = calculate_horoscope_data(1997, 2, 14, 10, 45, 0, 9.9312, 76.2673, 5.5)

        # Arjun (Libra) x Sneha (Taurus) -> 8/6, Same lord Venus => 0/7 numerically, dosha cancelled, total 10/36
        res_arjun_sneha = calculate_kundli_matching(arjun, sneha, "Arjun", "Sneha")
        b_same = res_arjun_sneha["ashtakoota"]["factors"]["bhakoot"]
        self.assertEqual(res_arjun_sneha["ashtakoota"]["total_score"], 10.0)
        self.assertEqual(b_same["obtained"], 0.0)
        self.assertTrue(b_same["cancellation"])
        self.assertFalse(b_same["is_dosha"])

        # Taurus (Sneha) x Libra (Arjun) reverse pair keeps Same lord Parihara cancellation
        res_rev = calculate_kundli_matching(sneha, arjun, "Sneha", "Arjun")
        b_rev = res_rev["ashtakoota"]["factors"]["bhakoot"]
        self.assertEqual(b_rev["obtained"], 0.0)
        self.assertTrue(b_rev["cancellation"])
        self.assertFalse(b_rev["is_dosha"])

        # Taurus (Sneha) x Aries (Pooja) -> 12/2, Venus & Mars => 0.0 pts, active dosha
        res_active = calculate_kundli_matching(sneha, pooja, "Sneha", "Pooja")
        b_act = res_active["ashtakoota"]["factors"]["bhakoot"]
        self.assertEqual(b_act["obtained"], 0.0)
        self.assertFalse(b_act["cancellation"])
        self.assertTrue(b_act["is_dosha"])

        # Pushya Nadi exemption preserves cancellation=True while reporting raw 0/8
        nadi_res = calculate_nadi("Pushya", "Purva Phalguni", "Cancer", "Leo")
        self.assertEqual(nadi_res["obtained"], 0.0)
        self.assertTrue(nadi_res["cancellation"])
        self.assertFalse(nadi_res["is_dosha"])

    def test_11_drik_vashya_yoni_abhijit_nadi_floor_rules(self):
        """Verify exact Drik Vashya matrix, Yoni Abhijit overlay, Nadi 8-pt cancellations, and .5 floor."""
        # Drik symmetric Vashya matrix checks
        self.assertEqual(calculate_vashya("Taurus", "Virgo")["obtained"], 1.0)
        self.assertEqual(calculate_vashya("Taurus", "Pisces")["obtained"], 1.0)
        self.assertEqual(calculate_vashya("Virgo", "Pisces")["obtained"], 0.5)
        self.assertEqual(calculate_vashya("Leo", "Pisces")["obtained"], 1.0)
        self.assertEqual(calculate_vashya("Scorpio", "Pisces")["obtained"], 1.0)

        # Drik Yoni matrix (including directional asymmetry) + Abhijit span
        self.assertEqual(calculate_yoni("Mula", "Shravana", "Sagittarius", "Capricorn", 17.0, 10.7)["obtained"], 1.0)
        self.assertEqual(calculate_yoni("Mula", "Shravana", "Sagittarius", "Capricorn", 17.0, 11.2)["obtained"], 2.0)
        self.assertEqual(calculate_yoni("Jyeshtha", "Hasta")["obtained"], 2.0)
        self.assertEqual(calculate_yoni("Hasta", "Jyeshtha")["obtained"], 3.0)
        self.assertEqual(calculate_yoni("Hasta", "Revati")["obtained"], 2.0)
        self.assertEqual(calculate_yoni("Revati", "Hasta")["obtained"], 3.0)

        # Real chart Abhijit boundary couple: Mumbai 1995-12-22 09:53 x Indore 2000-06-20 10:15 -> 16/36 (16.5 floored)
        c_a = calculate_horoscope_data(1995, 12, 22, 9, 53, 0, 19.0728, 72.8825, 5.5)
        c_b = calculate_horoscope_data(2000, 6, 20, 10, 15, 0, 22.7196, 75.8577, 5.5)
        abhi_res = calculate_kundli_matching(c_a, c_b, "Boy", "Girl")
        self.assertEqual(abhi_res["ashtakoota"]["factors"]["yoni"]["girl_animal"], "Mongoose")
        self.assertEqual(abhi_res["ashtakoota"]["factors"]["yoni"]["obtained"], 1.0)
        self.assertEqual(abhi_res["ashtakoota"]["exact_total"], 16.5)
        self.assertEqual(abhi_res["ashtakoota"]["total_score"], 16.0)

        # Drik Nadi 8-point cancellation & 3°20′ Same-Nakshatra/Same-Rashi rules
        self.assertEqual(calculate_nadi("Krittika", "Krittika", "Aries", "Taurus")["obtained"], 8.0)
        self.assertEqual(calculate_nadi("Revati", "Shravana", "Pisces", "Capricorn")["obtained"], 0.0)
        self.assertEqual(calculate_nadi("Ashlesha", "Pushya", "Cancer", "Cancer")["obtained"], 8.0)
        self.assertEqual(calculate_nadi("Rohini", "Rohini", "Taurus", "Taurus", 1, 2)["obtained"], 8.0)
        self.assertEqual(calculate_nadi("Rohini", "Rohini", "Taurus", "Taurus", 1, 1)["obtained"], 0.0)
        # Exact 3°20′ (10/3°) threshold on Rohini (Taurus): 41.49 vs 44.84 -> 36/36; 41.58 vs 44.84 -> 21/36
        c_r1 = calculate_horoscope_data(1995, 1, 13, 4, 0, 0, 28.6519, 77.2314, 5.5)
        c_r_far = calculate_horoscope_data(1995, 1, 12, 21, 12, 0, 28.6519, 77.2314, 5.5)
        c_r_near = calculate_horoscope_data(1995, 1, 12, 21, 24, 0, 28.6519, 77.2314, 5.5)
        self.assertEqual(calculate_kundli_matching(c_r1, c_r_far)["ashtakoota"]["total_score"], 36.0)
        res_near = calculate_kundli_matching(c_r1, c_r_near)
        self.assertEqual(res_near["ashtakoota"]["factors"]["bhakoot"]["obtained"], 0.0)
        self.assertEqual(res_near["ashtakoota"]["factors"]["nadi"]["obtained"], 0.0)
        self.assertEqual(res_near["ashtakoota"]["total_score"], 21.0)

    def test_12_matchmaking_isolated_vp285_and_historical_timezone(self):
        """Matchmaking uses VP285 + historical Olson TZ without altering other tabs' SIDM_LAHIRI."""
        std_chart = calculate_horoscope_data(1992, 5, 14, 7, 25, 0, 19.0728, 72.8825, 5.5)
        match_chart = calculate_matching_horoscope_data(1992, 5, 14, 7, 25, 0, 19.0728, 72.8825, 5.5)

        # Matchmaking Moon shifts by ~0.0064 deg to match Drik VP285 while default chart stays on SIDM_LAHIRI
        jd = datetime_to_jd(1992, 5, 14, 1.0 + 55.0 / 60.0)
        self.assertAlmostEqual(std_chart["metadata"]["ayanamsa"], get_lahiri_ayanamsa(jd, DEFAULT_SIDEREAL_MODE), places=6)
        self.assertAlmostEqual(match_chart["metadata"]["ayanamsa"], get_lahiri_ayanamsa(jd, MATCHING_SIDEREAL_MODE), places=6)
        self.assertNotAlmostEqual(
            std_chart["planets"]["moon"]["longitude"],
            match_chart["planets"]["moon"]["longitude"],
            places=3,
        )
        # Verify global SwissEph ayanamsha was restored to SIDM_LAHIRI for all other tabs
        self.assertAlmostEqual(get_lahiri_ayanamsa(jd), get_lahiri_ayanamsa(jd, DEFAULT_SIDEREAL_MODE), places=7)

        # Historical India War Time (1943 -> +6.5 UTC) vs post-1945 IST (+5.5 UTC)
        self.assertEqual(resolve_matching_timezone_offset(28.6519, 77.2314, "1943-06-15", "12:00:00"), 6.5)
        self.assertEqual(resolve_matching_timezone_offset(28.6519, 77.2314, "1992-05-14", "07:25:00"), 5.5)

        # Saved profiles recompute via Drik VP285 for matchmaking without overwriting saved natal_chart
        saved_profile = {
            "name": "Vikram",
            "birth_details": {
                "name": "Vikram",
                "date_of_birth": "1992-05-14",
                "time_of_birth": "07:25:00",
                "latitude": 19.0728,
                "longitude": 72.8825,
            },
            "natal_chart": std_chart,
        }
        with patch("api.matching.profile_store.load_profile", return_value=saved_profile):
            resolved, pname = resolve_person_chart(PersonMatchInput(profile_id="saved-vikram"))
        self.assertEqual(pname, "Vikram")
        self.assertAlmostEqual(
            resolved["planets"]["moon"]["longitude"],
            match_chart["planets"]["moon"]["longitude"],
            places=6,
        )
        self.assertAlmostEqual(
            saved_profile["natal_chart"]["planets"]["moon"]["longitude"],
            std_chart["planets"]["moon"]["longitude"],
            places=6,
        )


if __name__ == "__main__":
    unittest.main()

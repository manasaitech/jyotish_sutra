import os
import sys
import json
from types import SimpleNamespace
from unittest.mock import MagicMock
from pathlib import Path
from fastapi import FastAPI
from fastapi.testclient import TestClient

backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
project_root = os.path.dirname(backend_dir)
for p in (backend_dir, project_root):
    if p not in sys.path:
        sys.path.insert(0, p)

if "razorpay" not in sys.modules:
    try:
        import razorpay  # noqa: F401
    except ImportError:
        sys.modules["razorpay"] = MagicMock()

from api import year_2027 as year_2027_mod
from api import billing as billing_mod
from api.year_2027 import router as year_2027_router, require_year_2027_access
from api.billing import router as billing_router

app = FastAPI()
app.include_router(year_2027_router, prefix="/api")
app.include_router(billing_router, prefix="/api")

client = TestClient(app)


def _override_paid_access():
    return {"claims": {"uid": "paid_test_uid"}, "reason": "subscription", "tier": "pro"}


def test_year_2027_paywall_blocks_unpaid_and_unauthenticated(monkeypatch):
    app.dependency_overrides.clear()

    # 1. Unauthenticated caller is blocked with 402 on report & pdf and locked on /access
    expected_price = year_2027_mod.YEAR_2027_PRICE_INR
    acc = client.get("/api/year-2027/access")
    assert acc.status_code == 200
    assert acc.json()["has_access"] is False
    assert acc.json()["price_inr"] == expected_price

    rep_res = client.post(
        "/api/year-2027/report",
        json={
            "full_name": "Free User",
            "dob": "18/08/1995",
            "tob": "09:15 AM",
            "place_name": "Jaipur",
            "latitude": 26.9124,
            "longitude": 75.7873,
        },
    )
    assert rep_res.status_code == 402
    assert rep_res.json()["detail"]["code"] == "PAYWALL_REQUIRED"
    assert rep_res.json()["detail"]["price_inr"] == expected_price

    pdf_res = client.post(
        "/api/year-2027/pdf",
        json={"lang": "en", "report": {"natal": {"full_name": "Free"}, "hero": {}, "overview": {}}},
    )
    assert pdf_res.status_code == 402
    assert pdf_res.json()["detail"]["price_inr"] == expected_price

    # 2. Signed-in Free user without pass is also blocked (402)
    monkeypatch.setattr(
        year_2027_mod,
        "_resolve_user_entitlement",
        lambda current_user, db: (False, "locked", "free"),
    )
    res_free = client.get(
        "/api/year-2027/access",
        headers={"Authorization": "Bearer mock_firebase_id_token_free"},
    )
    assert res_free.status_code == 200
    assert res_free.json() == {
        "has_access": False,
        "can_generate_new": False,
        "credits_remaining": 0,
        "cached_report_count": 0,
        "reason": "locked",
        "tier": "free",
        "price_inr": expected_price,
    }


def test_year_2027_open_for_paid_and_89_billing_flow(monkeypatch):
    app.dependency_overrides.clear()

    # 1. Paid subscriber gets open access for primary report
    monkeypatch.setattr(
        year_2027_mod,
        "_resolve_user_entitlement_state",
        lambda current_user, db: {
            "has_access": True,
            "can_generate_new": True,
            "credits_remaining": 0,
            "cached_report_count": 0,
            "reason": "subscription",
            "tier": "standard",
        },
    )
    acc = client.get(
        "/api/year-2027/access",
        headers={"Authorization": "Bearer mock_firebase_id_token_paid"},
    )
    assert acc.status_code == 200
    assert acc.json()["has_access"] is True
    assert acc.json()["reason"] == "subscription"

    # 2. ₹89 Razorpay order creation & HMAC verification flow
    from db.models.billing import Payment
    from db.models.identity import UserPreference

    fake_user = SimpleNamespace(
        id="00000000-0000-0000-0000-000000000089",
        firebase_uid="mock_user_free89",
        email="free89@example.com",
        display_name="Free Seeker",
        phone="",
    )
    fake_prefs = UserPreference(user_id=fake_user.id, custom_settings={})
    fake_payment = Payment(
        user_id=fake_user.id,
        amount=89.0,
        currency="INR",
        gateway="razorpay",
        gateway_order_id="order_y27_test_89",
        gateway_payment_id=None,
        payment_method=None,
        status="pending",
        metadata_={"feature": "year_2027", "year": 2027},
    )

    class _FakeQuery:
        def __init__(self, model):
            self.model = model

        def filter(self, *args, **kwargs):
            return self

        def first(self):
            name = getattr(self.model, "__name__", "")
            if name == "User":
                return fake_user
            if name == "Payment":
                return fake_payment
            if name == "UserPreference":
                return fake_prefs
            return None

    fake_db = MagicMock()
    fake_db.query.side_effect = lambda m: _FakeQuery(m)

    class _FakeRazorpayClient:
        class _Order:
            @staticmethod
            def create(data):
                assert data["amount"] == int(billing_mod.YEAR_2027_PRICE_INR * 100)
                assert data["currency"] == "INR"
                return {"id": "order_y27_test_89"}

        class _Utility:
            @staticmethod
            def verify_payment_signature(payload):
                if payload["razorpay_signature"] != "valid_sig":
                    raise ValueError("bad sig")

        order = _Order()
        utility = _Utility()

    app.dependency_overrides[billing_mod.get_db] = lambda: fake_db
    monkeypatch.setattr(billing_mod, "get_razorpay_client", lambda: (_FakeRazorpayClient(), "rzp_test_key"))
    monkeypatch.setattr(
        "api.auth.get_year_2027_credit_state",
        lambda db, u, owner_uid=None: {
            "has_access": False,
            "can_generate_new": False,
            "credits_remaining": 0,
            "cached_report_count": 0,
            "reason": "locked",
            "tier": "free",
        },
    )

    ord_res = client.post(
        "/api/billing/create-year2027-order",
        headers={"Authorization": "Bearer mock_firebase_id_token_free89"},
    )
    assert ord_res.status_code == 200
    assert ord_res.json()["amount"] == int(billing_mod.YEAR_2027_PRICE_INR * 100)
    assert ord_res.json()["price_inr"] == int(billing_mod.YEAR_2027_PRICE_INR)
    assert ord_res.json()["order_id"] == "order_y27_test_89"

    bad_ver = client.post(
        "/api/billing/verify-year2027-payment",
        headers={"Authorization": "Bearer mock_firebase_id_token_free89"},
        json={
            "razorpay_order_id": "order_y27_test_89",
            "razorpay_payment_id": "pay_123",
            "razorpay_signature": "tampered_sig",
        },
    )
    assert bad_ver.status_code == 400

    # Reset pending status and verify valid signature unlocks feature
    fake_payment.status = "pending"
    ok_ver = client.post(
        "/api/billing/verify-year2027-payment",
        headers={"Authorization": "Bearer mock_firebase_id_token_free89"},
        json={
            "razorpay_order_id": "order_y27_test_89",
            "razorpay_payment_id": "pay_valid_89",
            "razorpay_signature": "valid_sig",
        },
    )
    assert ok_ver.status_code == 200
    assert ok_ver.json()["has_access"] is True
    assert ok_ver.json()["can_generate_new"] is True
    assert ok_ver.json()["credits_remaining"] == 1
    assert fake_payment.status == "completed"
    assert fake_prefs.custom_settings["year_2027_unlocked"] is True
    assert fake_prefs.custom_settings["year_2027_credits"] == 1
    app.dependency_overrides.clear()


def test_year_2027_places_city_and_pincode():
    res_city = client.get("/api/year-2027/places?q=Jaipur")
    assert res_city.status_code == 200
    items = res_city.json()["results"]
    assert any("Jaipur" in x["display_name"] for x in items)
    jaipur = next(x for x in items if "Jaipur" in x["display_name"])
    assert jaipur["timezone_offset"] == 5.5
    assert 26.0 < jaipur["lat"] < 27.5

    res_pin = client.get("/api/year-2027/places?q=302001")
    assert res_pin.status_code == 200
    assert any("Jaipur" in x["display_name"] for x in res_pin.json()["results"])

    res_orai = client.get("/api/year-2027/places?q=Orai")
    assert res_orai.status_code == 200
    orai_items = res_orai.json()["results"]
    assert any("Orai" in x["display_name"] for x in orai_items)
    orai = next(x for x in orai_items if "Orai" in x["display_name"])
    assert 25.5 < orai["lat"] < 26.5
    assert 79.0 < orai["lon"] < 80.0


def test_year_2027_report_complete_structure_and_bilingual(monkeypatch, tmp_path):
    from backend.utils import year_2027_cache

    monkeypatch.setattr(year_2027_cache, "get_store_file", lambda: tmp_path / "struct_cache.json")
    monkeypatch.setattr(year_2027_cache, "_ensure_postgres_table", lambda: False)
    app.dependency_overrides[require_year_2027_access] = _override_paid_access
    payload = {
        "full_name": "Aarav Sharma",
        "dob": "18/08/1995",
        "tob": "09:15 AM",
        "unknown_time": False,
        "place_name": "Jaipur, Rajasthan, India",
        "latitude": 26.9124,
        "longitude": 75.7873,
        "timezone_offset": 5.5,
        "focus_area": "career",
    }
    res = client.post("/api/year-2027/report", json=payload)
    assert res.status_code == 200
    data = res.json()

    assert data["year"] == 2027
    assert data["natal"]["ayanamsa"] == "Lahiri (Chitra Paksha)"
    assert 23.0 < data["natal"]["ayanamsa_deg"] < 25.0
    assert data["natal"]["unknown_time"] is False
    assert data["natal"]["moon_sign"]
    assert data["natal"]["lagna"]
    assert data["natal"]["nakshatra"]

    # Hero Hook Summary
    hero = data["hero"]
    assert 4.5 <= hero["vibe_score"] <= 9.6
    assert hero["headline"]["en"]
    assert hero["headline"]["hinglish"]
    assert len(hero["top_3_predictions"]) == 3
    for pred in hero["top_3_predictions"]:
        assert pred["title"]["en"] and pred["title"]["hinglish"]
        assert pred["window"]["en"]
    assert 1 <= hero["golden_month"]["month_index"] <= 12
    assert 1 <= hero["caution_month"]["month_index"] <= 12

    # Macro Themes: Dasha, Gochar + Sade Sati, Varshaphala
    assert data["dasha_2027"]["primary"]["combination"]
    assert data["varshaphala"]["muntha_sign"]
    assert data["varshaphala"]["varshesh_label"]
    assert 1 <= data["varshaphala"]["muntha_house"] <= 12
    assert len(data["macro_planets"]) == 5

    # 12 Monthly Breakdowns (Jan-Dec) with BAV, Sankranti, Fast Transits, Eclipses, Bilingual copy
    months = data["months"]
    assert len(months) == 12
    assert [m["month_index"] for m in months] == list(range(1, 13))
    for m in months:
        assert 1 <= m["energy_rating"] <= 5
        assert m["status"] in ("high_growth", "steady", "caution")
        assert 0 <= m["bhinna_ashtakavarga"]["avg_bindu"] <= 8
        assert 1 <= m["sankranti"]["natal_house"] <= 12
        assert m["tagline"]["en"] and m["tagline"]["hinglish"]
        assert len(m["predictions"]["en"]) >= 1
        assert len(m["predictions"]["hinglish"]) >= 1
        assert m["remedy"]["en"] and m["remedy"]["hinglish"]

    # 2027 Eclipses populated via Swiss Ephemeris
    assert len(data["eclipses_2027"]) >= 4

    # Structured Overview -> Career -> Relationship -> Finance -> Health -> Conclusion (300-500 words per section)
    from backend.astrology.year_2027_llm import _count_words_in_section

    assert data["overview"]["hook_headline"]["en"]
    assert data["overview"]["summary"]["hinglish"]
    assert data["overview"]["mathematical_basis"]["en"]
    assert len(data["overview"]["highlighted_points"]) >= 3
    assert len(data["overview"]["bullet_points"]) >= 4
    assert _count_words_in_section(data["overview"], "en") >= 300
    assert _count_words_in_section(data["overview"], "hinglish") >= 300
    ov_cr = data["overview"].get("card_recap") or {}
    assert ov_cr.get("hook_line", {}).get("en") and len(ov_cr.get("spots", [])) >= 2

    assert [a["id"] for a in data["aspects"]] == ["career", "relationship", "finance", "health"]
    for asp in data["aspects"]:
        assert asp["hook"]["en"] and asp["hook"]["hinglish"]
        assert asp["gain_focus"]["en"] and asp["caution_note"]["en"]
        assert len(asp["highlighted_points"]) >= 3
        assert len(asp["bullet_points"]) >= 4
        assert _count_words_in_section(asp, "en") >= 300, f"{asp['id']} en word count too low"
        assert _count_words_in_section(asp, "hinglish") >= 300, f"{asp['id']} hinglish word count too low"
        assert 40 <= asp["score"] <= 95
        cr = asp.get("card_recap") or {}
        assert cr.get("hook_line", {}).get("en") and cr.get("kicker", {}).get("hinglish")
        assert len(cr.get("spots", [])) >= 2
        for sp in cr["spots"]:
            assert sp["label"]["en"] and sp["text"]["en"]
            assert sp["tone"] in ("win", "alert", "focus")

    conc = data["conclusion"]
    assert conc["year_outlook"]["en"] and conc["year_outlook"]["hinglish"]
    assert len(conc["highlighted_points"]) >= 3
    assert len(conc["gains"]) >= 3
    assert len(conc["cautions"]) >= 3
    assert _count_words_in_section(conc, "en") >= 300
    assert _count_words_in_section(conc, "hinglish") >= 300
    assert conc["closing_note"]["en"]
    conc_cr = conc.get("card_recap") or {}
    assert conc_cr.get("hook_line", {}).get("en") and len(conc_cr.get("spots", [])) >= 2

    # User-facing forecast sections (overview, aspects, conclusion, top 3 hooks) stay planet/jargon-free
    import re
    jargon_re = re.compile(
        r"\b(?:Sun|Moon|Mars|Mercury|Jupiter|Venus|Saturn|Rahu|Ketu|Surya|Chandra|Mangal|Budh|Shukra|Shani|Muntha|Varshesh|Dasha|Antardasha|Mahadasha|Ashtakavarga|BAV|Nakshatra|Lagna|Guru)\b",
    )
    def _all_str(val):
        if isinstance(val, str):
            yield val
        elif isinstance(val, dict):
            for v in val.values():
                yield from _all_str(v)
        elif isinstance(val, list):
            for v in val:
                yield from _all_str(v)

    for sec_name in ("overview", "aspects", "conclusion"):
        for txt in _all_str(data[sec_name]):
            assert not jargon_re.search(txt), f"Unexpected astro jargon in {sec_name}: {txt}"
    for txt in _all_str(hero["top_3_predictions"]):
        assert not jargon_re.search(txt), f"Unexpected astro jargon in top_3_predictions: {txt}"

    # All 9 essential planets extracted with natal houses & BAV
    assert len(data["essential_planets"]) == 9


def test_year_2027_llm_merge_and_pdf_export(monkeypatch):
    app.dependency_overrides[require_year_2027_access] = _override_paid_access
    from backend.astrology import year_2027_llm

    mock_json = json.dumps({
        "overview": {
            "hook_headline": {"en": "LLM Hook Headline 2027", "hinglish": "LLM Hinglish Headline 2027"},
            "summary": {"en": "Grounded LLM overview summary.", "hinglish": "LLM Hinglish summary."},
        },
        "aspects": [
            {
                "id": "career",
                "best_window": {"en": "Apr–Jun 2027", "hinglish": "Apr–Jun 2027"},
                "hook": {"en": "LLM Career Hook", "hinglish": "LLM Career Hinglish"},
                "what_happens": {"en": "10th house Jupiter activation.", "hinglish": "10th house Guru asar."},
                "gain_focus": {"en": "Promotion push", "hinglish": "Promotion move"},
                "caution_note": {"en": "Avoid impulsive resignations", "hinglish": "Jaldbaazi se bachein"},
            }
        ],
        "conclusion": {
            "year_outlook": {"en": "Net upward arc in H2.", "hinglish": "Doosre hisse mein tez growth."},
            "gains": [
                {"field": {"en": "Tech Career", "hinglish": "Career"}, "period": {"en": "Apr–Jun", "hinglish": "Apr–Jun"}, "summary": {"en": "Leadership wins", "hinglish": "Leadership jeet"}},
                {"field": {"en": "SIP Savings", "hinglish": "Savings"}, "period": {"en": "Oct–Nov", "hinglish": "Oct–Nov"}, "summary": {"en": "Compound gains", "hinglish": "Mazboot savings"}},
            ],
            "cautions": [
                {"area": {"en": "Margin Loans", "hinglish": "Udhar"}, "period": {"en": "Aug 2027", "hinglish": "Aug 2027"}, "summary": {"en": "Stay liquid", "hinglish": "Cash bachayein"}},
                {"area": {"en": "Late Nights", "hinglish": "Neend"}, "period": {"en": "Jun 2027", "hinglish": "Jun 2027"}, "summary": {"en": "Guard sleep", "hinglish": "Neend poori rakhein"}},
            ],
            "closing_note": {"en": "Execute calmly.", "hinglish": "Shanti se aage badhein."},
        },
    })

    # Temporarily enable LLM path with a mocked LLMFactory response
    monkeypatch.delenv("DISABLE_Y27_LLM", raising=False)
    monkeypatch.setenv("GROQ_API_KEY", "test_dummy_key")
    monkeypatch.setattr(
        year_2027_llm,
        "_call_llm_factory",
        lambda sys_p, usr_p, provider="auto", max_tokens=3000: f"```json\n{mock_json}\n```",
    )

    payload = {
        "full_name": "LLM Test Seeker",
        "dob": "11/11/1994",
        "tob": "07:30 AM",
        "unknown_time": False,
        "place_name": "Mumbai, Maharashtra, India",
        "latitude": 19.0760,
        "longitude": 72.8777,
        "timezone_offset": 5.5,
        "focus_area": "career",
    }
    res = client.post("/api/year-2027/report", json=payload)
    assert res.status_code == 200
    rep = res.json()
    assert rep["reasoning_source"] == "llm"
    assert rep["overview"]["hook_headline"]["en"] == "LLM Hook Headline 2027"
    assert rep["aspects"][0]["hook"]["en"] == "LLM Career Hook"
    assert rep["conclusion"]["gains"][0]["field"]["en"] == "Tech Career"

    # Verify PDF endpoint works for both English & Hinglish with dedicated page-per-topic formatting & graphs
    from io import BytesIO
    from pypdf import PdfReader

    for lang_mode in ("en", "hinglish"):
        pdf_res = client.post("/api/year-2027/pdf", json={"lang": lang_mode, "report": rep})
        assert pdf_res.status_code == 200
        assert pdf_res.headers["content-type"] == "application/pdf"
        assert pdf_res.content.startswith(b"%PDF-")
        reader = PdfReader(BytesIO(pdf_res.content))
        assert len(reader.pages) == 8
        p_texts = [(p.extract_text() or "") for p in reader.pages]
        assert "LIFE ASPECT STRENGTH SCORES" in p_texts[0] or "JEEVAN PEHLU SCORE" in p_texts[0]
        assert "CHAPTER 2 OF 8" in p_texts[1]
        assert "CHAPTER 3 OF 8" in p_texts[2]
        assert "CHAPTER 4 OF 8" in p_texts[3]
        assert "CHAPTER 5 OF 8" in p_texts[4]
        assert "CONCLUSION" in p_texts[5] or "NISHKARSH" in p_texts[5]
        assert "MONTHLY MOMENTUM CURVE" in p_texts[6] or "MOMENTUM GRAPH" in p_texts[6]
        assert "BHINNA ASHTAKAVARGA" in p_texts[7]


def test_year_2027_unknown_time_fallback(monkeypatch, tmp_path):
    from backend.utils import year_2027_cache

    monkeypatch.setattr(year_2027_cache, "get_store_file", lambda: tmp_path / "unknown_time_cache.json")
    monkeypatch.setattr(year_2027_cache, "_ensure_postgres_table", lambda: False)
    app.dependency_overrides[require_year_2027_access] = _override_paid_access
    res = client.post(
        "/api/year-2027/report",
        json={
            "full_name": "Priya Verma",
            "dob": "14/02/1998",
            "tob": "",
            "unknown_time": True,
            "place_name": "New Delhi, Delhi, India",
            "latitude": 28.6139,
            "longitude": 77.2090,
            "focus_area": "love",
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["natal"]["unknown_time"] is True
    assert "12:00 PM" in data["natal"]["tob"]
    assert data["natal"]["moon_sign"]


def test_year_2027_subscribe_alerts_validation_and_persistence():
    # Missing both contact fields should fail 422
    bad = client.post("/api/year-2027/subscribe-alerts", json={"full_name": "Tester"})
    assert bad.status_code == 422

    ok = client.post(
        "/api/year-2027/subscribe-alerts",
        json={
            "full_name": "Pytest Seeker",
            "email": "pytest@example.com",
            "moon_sign": "Aries",
            "focus_area": "career",
            "language": "hinglish",
        },
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["status"] == "subscribed"
    assert body["subscription_id"].startswith("Y27-")

    # Clean up test entry from local ledger if created there
    alerts_file = Path(backend_dir) / "data" / "year2027_alerts.json"
    if alerts_file.exists():
        rows = json.loads(alerts_file.read_text(encoding="utf-8"))
        filtered = [r for r in rows if r.get("subscription_id") != body["subscription_id"]]
        alerts_file.write_text(json.dumps(filtered, indent=2), encoding="utf-8")


def test_year_2027_public_sample_report_and_concise_planetary_drivers():
    app.dependency_overrides.clear()

    # Sample report is publicly accessible free of cost even when unauthenticated
    res = client.get("/api/year-2027/sample-report")
    assert res.status_code == 200
    data = res.json()
    assert data.get("is_sample") is True
    assert len(data["macro_planets"]) == 5
    for mp in data["macro_planets"]:
        en_words = len(mp["summary"]["en"].split())
        hi_words = len(mp["summary"]["hinglish"].split())
        assert en_words <= 24, f"Macro planet summary still verbose ({en_words}w): {mp['summary']['en']}"
        assert hi_words <= 26, f"Macro planet Hinglish summary verbose ({hi_words}w): {mp['summary']['hinglish']}"

    # Sample PDF is also free of cost without auth/paywall (attachment & inline frame mode)
    pdf_res = client.get("/api/year-2027/sample-pdf?lang=en")
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert "attachment" in pdf_res.headers.get("content-disposition", "")
    assert pdf_res.content.startswith(b"%PDF-")

    pdf_inline = client.get("/api/year-2027/sample-pdf?lang=en&inline=1")
    assert pdf_inline.status_code == 200
    assert "inline" in pdf_inline.headers.get("content-disposition", "")
    from io import BytesIO
    from pypdf import PdfReader

    reader = PdfReader(BytesIO(pdf_res.content))
    assert len(reader.pages) == 8
    for pg in reader.pages:
        txt = pg.extract_text() or ""
        assert "SAMPLE" in txt
        assert "PREVIEW ONLY" in txt


def test_year_2027_report_caching_and_single_credit_per_89_payment(monkeypatch, tmp_path):
    app.dependency_overrides.clear()

    from backend.utils import year_2027_cache
    from db.models.billing import Payment
    from db.models.identity import UserPreference

    store_file = tmp_path / "y27_reports_test.json"
    monkeypatch.setattr(year_2027_cache, "get_store_file", lambda: store_file)
    monkeypatch.setattr(year_2027_cache, "_ensure_postgres_table", lambda: False)

    fake_user = SimpleNamespace(
        id="00000000-0000-0000-0000-000000000189",
        firebase_uid="mock_cache_credit_user",
        email="cache_user@example.com",
        display_name="Anmol",
        phone="",
    )
    fake_prefs = UserPreference(user_id=fake_user.id, custom_settings={"year_2027_credits": 1, "year_2027_unlocked": True})
    order_seq = {"count": 0}
    payments_by_order = {}

    class _FakeQuery:
        def __init__(self, model):
            self.model = model

        def filter(self, *args, **kwargs):
            return self

        def first(self):
            name = getattr(self.model, "__name__", "")
            if name == "User":
                return fake_user
            if name == "UserPreference":
                return fake_prefs
            if name == "Payment":
                return list(payments_by_order.values())[-1] if payments_by_order else None
            return None

    fake_db = MagicMock()
    fake_db.query.side_effect = lambda m: _FakeQuery(m)
    fake_db.add.side_effect = lambda obj: payments_by_order.__setitem__(getattr(obj, "gateway_order_id", "k"), obj) if isinstance(obj, Payment) else None

    app.dependency_overrides[year_2027_mod.get_db] = lambda: fake_db
    app.dependency_overrides[billing_mod.get_db] = lambda: fake_db
    monkeypatch.setattr("api.auth.get_user_subscription_tier", lambda db, uid: "free")

    engine_calls = {"count": 0}

    def _fake_generate_report(**kwargs):
        engine_calls["count"] += 1
        return {
            "year": 2027,
            "generated_at": "2026-12-31T00:00:00Z",
            "focus_area": "all",
            "natal": {
                "full_name": kwargs["full_name"],
                "first_name": kwargs["full_name"].split()[0],
                "dob": kwargs["dob_str"],
                "tob": kwargs["tob_str"] or "12:00 PM",
                "unknown_time": False,
                "place_name": kwargs["place_name"],
                "latitude": kwargs["latitude"],
                "longitude": kwargs["longitude"],
                "timezone_name": "Asia/Kolkata",
                "timezone_offset": 5.5,
                "ayanamsa": "Lahiri",
                "ayanamsa_deg": 24.2,
                "lagna": "Scorpio",
                "lagna_hindi": "Vrishchika",
                "moon_sign": "Aries",
                "moon_sign_hindi": "Mesha",
                "nakshatra": "Ashwini",
                "pada": 1,
                "nakshatra_lord": "Ketu",
            },
            "hero": {
                "headline": {"en": f"2027 for {kwargs['full_name']}", "hinglish": f"{kwargs['full_name']} ka 2027"},
                "subheadline": {"en": "Good", "hinglish": "Accha"},
                "vibe_score": 7.5,
                "vibe_label": {"en": "Strong", "hinglish": "Mazboot"},
                "top_3_predictions": [],
                "golden_month": {"month_index": 5, "month_name": "May", "score": 85, "tagline": {"en": "May", "hinglish": "May"}, "reason": {"en": "Peak", "hinglish": "Peak"}},
                "caution_month": {"month_index": 8, "month_name": "Aug", "score": 40, "tagline": {"en": "Aug", "hinglish": "Aug"}, "reason": {"en": "Rest", "hinglish": "Rest"}},
            },
            "varshaphala": {"solar_return_date": "2027-09-14", "varsha_lagna": "Scorpio", "muntha_sign": "Pisces", "muntha_house": 5, "varshesh": "Jupiter", "varshesh_label": "Jupiter", "strength_score": 75, "summary": {"en": "Ok", "hinglish": "Ok"}},
            "sade_sati": {"active": False, "label": "None", "label_hinglish": "None", "shifted_mid_year": False},
            "dasha_2027": {"segments": [], "primary": {"mahadasha": "Sun", "antardasha": "Moon", "combination": "Sun-Moon", "start": "2027-01", "end": "2027-12"}},
            "macro_planets": [],
            "months": [],
            "eclipses_2027": [],
        }

    monkeypatch.setattr(year_2027_mod, "generate_2027_annual_report", _fake_generate_report)
    headers = {"Authorization": "Bearer mock_firebase_id_token_cache_credit_user"}

    # Patch firebase verification cleanly for this custom uid
    from core import auth as core_auth

    monkeypatch.setattr(core_auth, "verify_firebase_token", lambda tok: {"uid": "mock_cache_credit_user", "email": "cache_user@example.com"})
    monkeypatch.setattr("api.auth.verify_firebase_token", lambda tok: {"uid": "mock_cache_credit_user", "email": "cache_user@example.com"})

    self_payload = {
        "full_name": "Anmol Dixit",
        "dob": "14/09/2003",
        "tob": "12:50 PM",
        "unknown_time": False,
        "place_name": "Orai, UP",
        "latitude": 25.94,
        "longitude": 79.42,
    }

    # 1. First report consumes the 1 credit & saves to persistent cache
    r1 = client.post("/api/year-2027/report", json=self_payload, headers=headers)
    assert r1.status_code == 200
    assert r1.json()["from_cache"] is False
    assert r1.json()["credits_remaining"] == 0
    assert engine_calls["count"] == 1
    assert fake_prefs.custom_settings["year_2027_credits"] == 0

    # 2. Re-requesting the exact same profile serves from cache with ZERO engine call & ZERO credit cost
    r1_cached = client.post("/api/year-2027/report", json=self_payload, headers=headers)
    assert r1_cached.status_code == 200
    assert r1_cached.json()["from_cache"] is True
    assert engine_calls["count"] == 1

    # 3. Cached reports endpoint returns saved report while showing can_generate_new == False
    cached_list = client.get("/api/year-2027/cached-reports", headers=headers)
    assert cached_list.status_code == 200
    c_body = cached_list.json()
    assert len(c_body["reports"]) == 1
    assert c_body["reports"][0]["full_name"] == "Anmol Dixit"
    assert c_body["access"]["has_access"] is True
    assert c_body["access"]["can_generate_new"] is False
    assert c_body["access"]["credits_remaining"] == 0

    # 4. Generating ANOTHER report for family/friend without paying ₹89 again is blocked (402)
    friend_payload = {
        "full_name": "Riya Sharma",
        "dob": "20/05/1998",
        "tob": "08:30 AM",
        "unknown_time": False,
        "place_name": "Delhi, India",
        "latitude": 28.61,
        "longitude": 77.21,
    }
    r_blocked = client.post("/api/year-2027/report", json=friend_payload, headers=headers)
    assert r_blocked.status_code == 402
    assert r_blocked.json()["detail"]["code"] == "PAYMENT_REQUIRED_FOR_ADDITIONAL"
    assert engine_calls["count"] == 1

    # 5. Creating a new ₹89 order for the additional family/friend report creates a fresh order
    class _FakeRazorpayMulti:
        class _Order:
            @staticmethod
            def create(data):
                order_seq["count"] += 1
                return {"id": f"order_extra_{order_seq['count']}"}

        class _Utility:
            @staticmethod
            def verify_payment_signature(payload):
                if payload["razorpay_signature"] != "valid_sig":
                    raise ValueError("bad sig")

        order = _Order()
        utility = _Utility()

    monkeypatch.setattr(billing_mod, "get_razorpay_client", lambda: (_FakeRazorpayMulti(), "rzp_test_key"))
    ord2 = client.post("/api/billing/create-year2027-order", headers=headers)
    assert ord2.status_code == 200
    assert ord2.json()["already_unlocked"] is False
    assert ord2.json()["order_id"] == "order_extra_1"

    ver2 = client.post(
        "/api/billing/verify-year2027-payment",
        headers=headers,
        json={
            "razorpay_order_id": "order_extra_1",
            "razorpay_payment_id": "pay_extra_89_1",
            "razorpay_signature": "valid_sig",
        },
    )
    assert ver2.status_code == 200
    assert ver2.json()["credits_remaining"] == 1

    # 6. Now family/friend report generates, caches alongside #1, and credit resets to 0
    r2 = client.post("/api/year-2027/report", json=friend_payload, headers=headers)
    assert r2.status_code == 200
    assert r2.json()["from_cache"] is False
    assert r2.json()["credits_remaining"] == 0
    assert engine_calls["count"] == 2

    cached_final = client.get("/api/year-2027/cached-reports", headers=headers).json()
    assert len(cached_final["reports"]) == 2
    assert cached_final["access"]["can_generate_new"] is False
    app.dependency_overrides.clear()


def test_year_2027_guest_zero_login_checkout_report_and_pdf(tmp_path, monkeypatch):
    """Unauthenticated guest on /know-your-2027 pays without login, gets emailed direct link, report & PDF."""
    import api.billing as billing_mod
    import backend.utils.email as email_mod
    import backend.utils.year_2027_cache as cache_mod

    store_file = tmp_path / "guest_reports.json"
    guest_file = tmp_path / "guest_passes.json"
    monkeypatch.setattr(cache_mod, "_DEFAULT_STORE_FILE", store_file)
    monkeypatch.setattr(cache_mod, "_DEFAULT_GUEST_PASS_FILE", guest_file)
    monkeypatch.setattr(cache_mod, "_ensure_postgres_table", lambda: False)
    monkeypatch.setattr(cache_mod, "_ensure_guest_postgres_table", lambda: False)

    emailed = []
    monkeypatch.setattr(
        email_mod,
        "send_year2027_direct_link_email",
        lambda to_email, name, url, amt, oid, pid: emailed.append(
            {"to": to_email, "name": name, "url": url, "amt": amt, "oid": oid, "pid": pid}
        ),
    )

    payload = {
        "full_name": "Kavya Nair",
        "dob": "11/11/1996",
        "tob": "07:45 AM",
        "unknown_time": False,
        "place_name": "Kochi, Kerala, India",
        "latitude": 9.93,
        "longitude": 76.27,
        "focus_area": "career",
        "llm_provider": "auto",
    }

    # Unauthenticated request without guest token is blocked
    unauth = client.post("/api/year-2027/report", json=payload)
    assert unauth.status_code == 402

    expected_price = int(billing_mod.YEAR_2027_PRICE_INR)
    expected_paise = int(billing_mod.YEAR_2027_PRICE_INR * 100)
    order_seq = {"n": 0}

    class _FakeRazorpayGuest:
        class _Order:
            @staticmethod
            def create(data):
                order_seq["n"] += 1
                assert data["amount"] == expected_paise
                assert data["notes"]["feature"] == "year_2027_guest"
                return {"id": f"order_guest_{order_seq['n']}"}

            @staticmethod
            def fetch(order_id):
                return {"id": order_id, "amount": expected_paise, "notes": {"feature": "year_2027_guest"}}

        class _Payment:
            @staticmethod
            def fetch(payment_id):
                return {"id": payment_id, "email": "kavya@example.com"}

        class _Utility:
            @staticmethod
            def verify_payment_signature(sig_payload):
                if sig_payload["razorpay_signature"] != "guest_valid_sig":
                    raise ValueError("Invalid sig")

        order = _Order()
        payment = _Payment()
        utility = _Utility()

    monkeypatch.setattr(billing_mod, "get_razorpay_client", lambda: (_FakeRazorpayGuest(), "rzp_test_guest"))

    # 1. Guest creates Razorpay order with zero login
    ord_res = client.post(
        "/api/billing/create-year2027-guest-order",
        json={"full_name": "Kavya Nair", "email": "kavya@example.com"},
    )
    assert ord_res.status_code == 200
    ord_data = ord_res.json()
    assert ord_data["order_id"] == "order_guest_1"
    assert ord_data["price_inr"] == expected_price
    pass_id = ord_data["pass_id"]

    # 2. Invalid signature fails closed
    bad_ver = client.post(
        "/api/billing/verify-year2027-guest-payment",
        json={
            "razorpay_order_id": "order_guest_1",
            "razorpay_payment_id": "pay_guest_1",
            "razorpay_signature": "tampered_sig",
            "pass_id": pass_id,
        },
    )
    assert bad_ver.status_code == 400

    # 3. Valid Razorpay verification mints signed X-Year2027-Guest-Token (no localhost in direct_link even if localhost sent)
    ver_res = client.post(
        "/api/billing/verify-year2027-guest-payment",
        json={
            "razorpay_order_id": "order_guest_1",
            "razorpay_payment_id": "pay_guest_1",
            "razorpay_signature": "guest_valid_sig",
            "pass_id": pass_id,
            "full_name": "Kavya Nair",
            "email": "kavya@example.com",
            "frontend_origin": "http://localhost:5173",
        },
    )
    assert ver_res.status_code == 200
    v_json = ver_res.json()
    guest_token = v_json["guest_token"]
    assert v_json["credits_remaining"] == 1
    assert v_json["emailed_to"] == "kavya@example.com"
    assert v_json["direct_link"] == f"https://jyotishasutra.com/know-your-2027?pass={guest_token}"
    assert "localhost" not in v_json["direct_link"]
    assert len(emailed) == 0  # Email waits until newly created report URL exists

    guest_headers = {"X-Year2027-Guest-Token": guest_token}

    # 4. Guest generates their personalized 2027 report -> caches it, consumes credit, & emails NEW created report link
    rep_res = client.post("/api/year-2027/report", json=payload, headers=guest_headers)
    assert rep_res.status_code == 200
    rep_data = rep_res.json()
    assert rep_data["from_cache"] is False
    assert rep_data["credits_remaining"] == 0
    assert rep_data["natal"]["full_name"] == "Kavya Nair"
    expected_new_url = f"https://jyotishasutra.com/know-your-2027?pass={guest_token}&report={rep_data['profile_key']}"
    assert rep_data["direct_link"] == expected_new_url
    assert rep_data["emailed_to"] == "kavya@example.com"
    assert len(emailed) == 1
    assert emailed[0]["to"] == "kavya@example.com"
    assert emailed[0]["url"] == expected_new_url
    assert "localhost" not in emailed[0]["url"]

    # 5. Guest downloads 8-page PDF without login using guest_token
    pdf_res = client.post("/api/year-2027/pdf", json={"lang": "en", "report": rep_data}, headers=guest_headers)
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"].startswith("application/pdf")
    assert pdf_res.content[:4] == b"%PDF"

    # 6. Guest cached-reports returns their saved report across refreshes
    cached_res = client.get("/api/year-2027/cached-reports", headers=guest_headers)
    assert cached_res.status_code == 200
    cached_json = cached_res.json()
    assert len(cached_json["reports"]) == 1
    assert cached_json["access"]["has_access"] is True
    assert cached_json["access"]["can_generate_new"] is False

    # 7. Adding a second person without a 2nd ₹89 pass is blocked cleanly (402)
    friend_payload = {
        "full_name": "Arjun Nair",
        "dob": "04/03/1994",
        "tob": "06:15 PM",
        "unknown_time": False,
        "place_name": "Kochi, Kerala, India",
        "latitude": 9.93,
        "longitude": 76.27,
    }
    blocked_res = client.post("/api/year-2027/report", json=friend_payload, headers=guest_headers)
    assert blocked_res.status_code == 402
    assert blocked_res.json()["detail"]["code"] == "PAYMENT_REQUIRED_FOR_ADDITIONAL"

    # 8. Reconcile endpoint handles both captured mobile UPI flows and failed gateway errors
    _FakeRazorpayGuest._Order.payments = staticmethod(
        lambda oid: {"items": [{"id": "pay_guest_reconcile_1", "status": "captured", "email": "kavya@example.com"}]}
        if oid == "order_guest_rec_ok"
        else {
            "items": [
                {
                    "id": "pay_guest_rec_fail",
                    "status": "failed",
                    "error_code": "BAD_REQUEST_ERROR",
                    "error_description": "Payment blocked as website does not match registered website(s)",
                }
            ]
        }
    )
    rec_fail = client.post(
        "/api/billing/reconcile-year2027-guest-order",
        json={"order_id": "order_guest_rec_fail", "pass_id": pass_id},
    )
    assert rec_fail.status_code == 200
    assert rec_fail.json()["paid"] is False
    assert "registered website" in rec_fail.json()["error_description"]

    rec_ok = client.post(
        "/api/billing/reconcile-year2027-guest-order",
        headers=guest_headers,
        json={"order_id": "order_guest_rec_ok", "pass_id": pass_id, "email": "kavya@example.com"},
    )
    assert rec_ok.status_code == 200
    assert rec_ok.json()["paid"] is True
    assert rec_ok.json()["credits_remaining"] == 1
    assert rec_ok.json()["guest_token"]

"""
Publication-Grade ReportLab PDF Generator for "Know Your Year: Aapka 2027 Kaisa Rahega".

Produces an 8-page structured A4 dossier with crisp vector charts and dedicated
page breaks per topic:
  Page 1: Cover Header + KPI Summary + Vibe & Life-Aspect Bar Graph + 1. Overview
  Page 2: 2. Career & Work
  Page 3: 3. Love & Relationships
  Page 4: 4. Finance & Wealth
  Page 5: 5. Health & Vitality
  Page 6: 6. 2027 Conclusion (Overall Trajectory + Gains vs Cautions)
  Page 7: 7. Jan–Dec 2027 Trajectory Line/Area Graph + 12-Month Roadmap Table
  Page 8: 8. Essential Planetary Math (BAV Bindu Graph + 9 Planets + 5 Macro Drivers)
"""

from __future__ import annotations

import math
import os
import re
from io import BytesIO
from typing import Any, Dict, List, Optional, Set
from xml.sax.saxutils import escape

from reportlab.graphics.shapes import (
    Circle,
    Drawing,
    Line,
    Polygon,
    PolyLine,
    Rect,
    String,
)
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.pdfmetrics import registerFontFamily
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

# Normalize problematic Unicode punctuation (non-breaking hyphens U+2011, narrow NBSP U+202F,
# zero-width chars, math minus, ligatures) that render as black tofu boxes in PDFs.
_PDF_CHAR_REPLACEMENTS = str.maketrans({
    "\u2010": "-",
    "\u2011": "-",
    "\u2012": "-",
    "\u2015": "--",
    "\u2212": "-",
    "\ufe58": "-",
    "\ufe63": "-",
    "\uff0d": "-",
    "\u202f": " ",
    "\u00a0": " ",
    "\u2007": " ",
    "\u2008": " ",
    "\u2009": " ",
    "\u200a": " ",
    "\u200b": "",
    "\u200c": "",
    "\u200d": "",
    "\u2060": "",
    "\ufeff": "",
    "\ufffd": "",
    "\u2026": "...",
    "\u2032": "'",
    "\u2033": '"',
    "\ufb01": "fi",
    "\ufb02": "fl",
})

_FONTS_INITIALIZED = False
SERIF_FONT = "Times-Roman"
SERIF_BOLD = "Times-Bold"
SERIF_ITALIC = "Times-Italic"
SANS_FONT = "Helvetica"
SANS_BOLD = "Helvetica-Bold"
SANS_ITALIC = "Helvetica-Oblique"
SYM_FONT: Optional[str] = None
_SANS_SUPPORTED_CPS: Optional[Set[int]] = None


def _extract_cmap(font_path: str) -> Optional[Set[int]]:
    try:
        from fontTools.ttLib import TTFont as FTFont

        cmap = FTFont(font_path).getBestCmap()
        return set(cmap.keys()) if cmap else None
    except Exception:
        return None


def _register_font_quad(family: str, paths: Dict[str, List[str]]) -> Optional[str]:
    """Attempt registering a 4-face TTF family; returns primary file path if successful."""
    chosen: Dict[str, str] = {}
    for role, candidates in paths.items():
        found = next((p for p in candidates if os.path.isfile(p)), None)
        if not found:
            return None
        chosen[role] = found
    try:
        pdfmetrics.registerFont(TTFont(family, chosen["regular"]))
        pdfmetrics.registerFont(TTFont(f"{family}-Bold", chosen["bold"]))
        pdfmetrics.registerFont(TTFont(f"{family}-Italic", chosen["italic"]))
        pdfmetrics.registerFont(TTFont(f"{family}-BoldItalic", chosen["bold_italic"]))
        registerFontFamily(
            family,
            normal=family,
            bold=f"{family}-Bold",
            italic=f"{family}-Italic",
            boldItalic=f"{family}-BoldItalic",
        )
        return chosen["regular"]
    except Exception as exc:
        print(f"[Year2027PDF] Font registration skipped for {family}: {exc}")
        return None


def _ensure_pretty_fonts() -> None:
    """Register editorial Georgia (serif) + clean Segoe UI / DejaVu (sans) fonts once."""
    global _FONTS_INITIALIZED
    global SERIF_FONT, SERIF_BOLD, SERIF_ITALIC
    global SANS_FONT, SANS_BOLD, SANS_ITALIC
    global SYM_FONT, _SANS_SUPPORTED_CPS
    if _FONTS_INITIALIZED:
        return
    _FONTS_INITIALIZED = True

    win_fonts = "C:/Windows/Fonts"
    linux_fonts = "/usr/share/fonts/truetype"

    serif_path = _register_font_quad(
        "Y27Serif",
        {
            "regular": [f"{win_fonts}/georgia.ttf", f"{linux_fonts}/dejavu/DejaVuSerif.ttf"],
            "bold": [f"{win_fonts}/georgiab.ttf", f"{linux_fonts}/dejavu/DejaVuSerif-Bold.ttf"],
            "italic": [f"{win_fonts}/georgiai.ttf", f"{linux_fonts}/dejavu/DejaVuSerif-Italic.ttf"],
            "bold_italic": [f"{win_fonts}/georgiaz.ttf", f"{linux_fonts}/dejavu/DejaVuSerif-BoldItalic.ttf"],
        },
    )
    if serif_path:
        SERIF_FONT = "Y27Serif"
        SERIF_BOLD = "Y27Serif-Bold"
        SERIF_ITALIC = "Y27Serif-Italic"

    sans_path = _register_font_quad(
        "Y27Sans",
        {
            "regular": [f"{win_fonts}/segoeui.ttf", f"{win_fonts}/calibri.ttf", f"{linux_fonts}/dejavu/DejaVuSans.ttf"],
            "bold": [f"{win_fonts}/segoeuib.ttf", f"{win_fonts}/calibrib.ttf", f"{linux_fonts}/dejavu/DejaVuSans-Bold.ttf"],
            "italic": [f"{win_fonts}/segoeuii.ttf", f"{win_fonts}/calibrii.ttf", f"{linux_fonts}/dejavu/DejaVuSans-Oblique.ttf"],
            "bold_italic": [f"{win_fonts}/segoeuiz.ttf", f"{win_fonts}/calibriz.ttf", f"{linux_fonts}/dejavu/DejaVuSans-BoldOblique.ttf"],
        },
    )
    if sans_path:
        SANS_FONT = "Y27Sans"
        SANS_BOLD = "Y27Sans-Bold"
        SANS_ITALIC = "Y27Sans-Italic"
        _SANS_SUPPORTED_CPS = _extract_cmap(sans_path)

    sym_candidate = next(
        (p for p in (f"{win_fonts}/seguisym.ttf", f"{linux_fonts}/dejavu/DejaVuSans.ttf") if os.path.isfile(p)),
        None,
    )
    if sym_candidate:
        try:
            pdfmetrics.registerFont(TTFont("Y27Sym", sym_candidate))
            SYM_FONT = "Y27Sym"
        except Exception:
            SYM_FONT = None


def _sanitize_pdf_text(text: Any) -> str:
    """Normalize invisible/unsupported Unicode glyphs so ReportLab never draws tofu boxes."""
    _ensure_pretty_fonts()
    cleaned = str(text or "").translate(_PDF_CHAR_REPLACEMENTS)
    out: List[str] = []
    for ch in cleaned:
        cp = ord(ch)
        if cp < 32 and ch not in ("\n", "\r", "\t"):
            continue
        if _SANS_SUPPORTED_CPS is not None:
            if cp in _SANS_SUPPORTED_CPS or ch in ("\n", "\r", "\t"):
                out.append(ch)
            elif ch == "★" and SYM_FONT:
                out.append(ch)
            else:
                out.append(" " if cp > 127 and ch.isspace() else ("*" if ch == "★" else ""))
        else:
            # Built-in Type1 fallback: restrict safely to WinAnsi + common symbols supported by Helvetica/Times
            if cp <= 0x00FF or ch in ("–", "—", "‘", "’", "“", "”", "•"):
                out.append(ch)
            elif ch == "→":
                out.append("->")
            elif ch == "★":
                out.append("*")
            elif ch == "₹":
                out.append("Rs. ")
            # skip unknown non-Latin-1 codepoints to prevent black boxes
    return "".join(out)


def _pick(obj: Any, lang: str, fallback: str = "") -> str:
    if isinstance(obj, dict):
        return str(obj.get(lang) or obj.get("en") or fallback)
    if obj is None:
        return fallback
    return str(obj)


def _rich_xml(text: Any) -> str:
    """Sanitize Unicode, escape XML, convert **bold**, and render arrows safely in sans font."""
    normalized = _sanitize_pdf_text(text)
    escaped = escape(normalized)
    # Render → explicitly in sans font (Georgia lacks → while Segoe UI has a crisp →)
    if SANS_FONT != "Helvetica":
        escaped = escaped.replace("→", f"<font name='{SANS_FONT}'>→</font>")
    return re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", escaped)


class _Year2027NumberedCanvas(canvas.Canvas):
    """Canvas with subtle running header and Page X of Y footer."""

    def __init__(
        self,
        *args,
        seeker_name: str = "Seeker",
        lang_mode: str = "en",
        year_label: str = "2027",
        is_sample: bool = False,
        **kwargs,
    ):
        super().__init__(*args, **kwargs)
        self._saved_page_states: List[Dict[str, Any]] = []
        self._seeker_name = seeker_name
        self._lang_mode = lang_mode
        self._year_label = year_label
        self._is_sample = is_sample

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for idx, state in enumerate(self._saved_page_states):
            self.__dict__.update(state)
            self._draw_chrome(idx + 1, num_pages)
            super().showPage()
        super().save()

    def _draw_chrome(self, page_num: int, page_count: int):
        w, h = A4
        self.saveState()
        # Running header on pages 2+
        if page_num > 1:
            self.setStrokeColor(colors.HexColor("#CBD5E1"))
            self.setLineWidth(0.5)
            self.line(40, h - 32, w - 40, h - 32)
            self.setFont(SANS_BOLD, 7.5)
            self.setFillColor(colors.HexColor("#1D4ED8"))
            self.drawString(40, h - 25, f"JYOTISHASUTRA AI · {self._year_label} VEDIC YEAR FORECAST")
            self.setFont(SANS_FONT, 7.5)
            self.setFillColor(colors.HexColor("#64748B"))
            self.drawRightString(w - 40, h - 25, _sanitize_pdf_text(self._seeker_name))

        # Running footer on all pages
        self.setStrokeColor(colors.HexColor("#E2E8F0"))
        self.setLineWidth(0.5)
        self.line(40, 32, w - 40, 32)
        self.setFont(SANS_FONT, 7.5)
        self.setFillColor(colors.HexColor("#64748B"))
        safe_name = _sanitize_pdf_text(self._seeker_name)
        footer_left = (
            f"Prepared for {safe_name} · Lahiri Sidereal & Swiss Ephemeris"
            if self._lang_mode == "en"
            else f"{safe_name} ke liye · Lahiri Sidereal aur Swiss Ephemeris Report"
        )
        self.drawString(40, 20, footer_left)
        self.setFont(SANS_BOLD, 7.5)
        self.setFillColor(colors.HexColor("#334155"))
        self.drawRightString(w - 40, 20, f"Page {page_num} of {page_count}")

        # Diagonal SAMPLE watermark across every page for public free previews
        if self._is_sample:
            self.saveState()
            # Soft tint first; call setFillAlpha AFTER setFillColor so alpha isn't reset to 1.0
            self.setFillColor(colors.HexColor("#94A3B8"))
            if hasattr(self, "setFillAlpha"):
                self.setFillAlpha(0.18)
            self.translate(w / 2.0, h / 2.0)
            self.rotate(40)
            self.setFont(SANS_BOLD, 76)
            self.drawCentredString(0, 10, "SAMPLE")
            self.setFont(SANS_BOLD, 16)
            self.drawCentredString(0, -18, "JYOTISHASUTRA AI · PREVIEW ONLY")
            self.restoreState()

        self.restoreState()


def _build_vibe_and_aspect_chart(
    vibe_score: float,
    aspects: List[Dict[str, Any]],
    varsha_score: int,
    mode: str,
    year_label: str = "2027",
) -> Drawing:
    """Vector Drawing (515 x 106): Left circular Vibe Gauge + Right horizontal Aspect Bars."""
    d = Drawing(515, 106)
    d.add(
        Rect(
            0,
            0,
            515,
            106,
            rx=8,
            ry=8,
            fillColor=colors.HexColor("#F8FAFC"),
            strokeColor=colors.HexColor("#CBD5E1"),
            strokeWidth=0.6,
        )
    )

    # Left Gauge Panel
    cx, cy, r = 68, 55, 33
    d.add(Circle(cx, cy, r, fillColor=colors.white, strokeColor=colors.HexColor("#DBEAFE"), strokeWidth=6))
    # Highlight filled arc segments (36 steps)
    fill_ratio = max(0.05, min(1.0, vibe_score / 10.0))
    steps = max(2, int(round(36 * fill_ratio)))
    arc_pts: List[float] = []
    for i in range(steps + 1):
        ang = math.radians(90.0 - (i * 360.0 / 36.0))
        arc_pts.extend([cx + r * math.cos(ang), cy + r * math.sin(ang)])
    d.add(PolyLine(arc_pts, strokeColor=colors.HexColor("#1D4ED8"), strokeWidth=6))
    d.add(
        String(
            cx,
            cy + 2,
            f"{vibe_score:.1f}",
            textAnchor="middle",
            fontName=SERIF_BOLD,
            fontSize=15,
            fillColor=colors.HexColor("#0F172A"),
        )
    )
    d.add(
        String(
            cx,
            cy - 11,
            "/ 10 VIBE",
            textAnchor="middle",
            fontName=SANS_BOLD,
            fontSize=6.8,
            fillColor=colors.HexColor("#475569"),
        )
    )
    d.add(
        String(
            cx,
            8,
            f"{year_label} Momentum" if mode == "en" else f"{year_label} Raftaar",
            textAnchor="middle",
            fontName=SANS_BOLD,
            fontSize=7.5,
            fillColor=colors.HexColor("#1D4ED8"),
        )
    )

    # Divider
    d.add(Line(136, 12, 136, 94, strokeColor=colors.HexColor("#E2E8F0"), strokeWidth=0.7))

    # Right Horizontal Aspect Score Bars
    d.add(
        String(
            150,
            92,
            "LIFE ASPECT STRENGTH SCORES (OUT OF 100)" if mode == "en" else "JEEVAN PEHLU SCORE (100 MEIN SE)",
            fontName=SANS_BOLD,
            fontSize=7.5,
            fillColor=colors.HexColor("#334155"),
        )
    )

    bar_colors = {
        "career": colors.HexColor("#2563EB"),
        "relationship": colors.HexColor("#E11D48"),
        "finance": colors.HexColor("#059669"),
        "health": colors.HexColor("#0D9488"),
        "varsha": colors.HexColor("#D97706"),
    }
    bars: List[tuple[str, int, colors.Color]] = []
    for a in aspects[:4]:
        aid = str(a.get("id", "career"))
        bars.append((_sanitize_pdf_text(_pick(a.get("title"), mode, aid.capitalize())), int(a.get("score", 70)), bar_colors.get(aid, colors.HexColor("#2563EB"))))
    bars.append(("Varshaphala", int(varsha_score), bar_colors["varsha"]))

    bar_x = 248
    max_w = 220
    for idx, (label, val, col) in enumerate(bars):
        y = 74 - idx * 16
        d.add(String(150, y + 2, label[:19], fontName=SANS_BOLD, fontSize=7.8, fillColor=colors.HexColor("#1E293B")))
        d.add(Rect(bar_x, y, max_w, 9, rx=3, ry=3, fillColor=colors.HexColor("#E2E8F0"), strokeWidth=0))
        fill_w = max(8, (max(0, min(100, val)) / 100.0) * max_w)
        d.add(Rect(bar_x, y, fill_w, 9, rx=3, ry=3, fillColor=col, strokeWidth=0))
        d.add(String(bar_x + max_w + 8, y + 2, f"{val}", fontName=SANS_BOLD, fontSize=8, fillColor=colors.HexColor("#0F172A")))

    return d


def _build_monthly_trajectory_chart(months: List[Dict[str, Any]], golden_idx: int, caution_idx: int, mode: str, year_label: str = "2027") -> Drawing:
    """Vector Line + Shaded Area Graph (515 x 168) for Jan-Dec Monthly Scores."""
    d = Drawing(515, 168)
    d.add(
        Rect(
            0,
            0,
            515,
            168,
            rx=8,
            ry=8,
            fillColor=colors.HexColor("#F8FAFC"),
            strokeColor=colors.HexColor("#CBD5E1"),
            strokeWidth=0.6,
        )
    )
    d.add(
        String(
            14,
            152,
            f"{year_label} MONTHLY MOMENTUM CURVE (JAN – DEC)" if mode == "en" else f"{year_label} HAR MAHINE KA MOMENTUM GRAPH (JAN – DEC)",
            fontName=SANS_BOLD,
            fontSize=8.5,
            fillColor=colors.HexColor("#1E3A8A"),
        )
    )

    gx, gy = 42, 28
    gw, gh = 452, 108

    # Y grid lines (20, 40, 60, 80, 100)
    for y_val in (20, 40, 60, 80, 100):
        yy = gy + ((y_val - 20) / 80.0) * gh
        d.add(Line(gx, yy, gx + gw, yy, strokeColor=colors.HexColor("#E2E8F0"), strokeWidth=0.6))
        d.add(String(gx - 6, yy - 2.5, str(y_val), textAnchor="end", fontName=SANS_FONT, fontSize=7, fillColor=colors.HexColor("#64748B")))

    if not months:
        return d

    pts: List[tuple[float, float, Dict[str, Any]]] = []
    step_x = gw / max(1, len(months) - 1)
    for i, m in enumerate(months):
        px = gx + i * step_x
        score = max(20.0, min(100.0, float(m.get("score", 60))))
        py = gy + ((score - 20.0) / 80.0) * gh
        pts.append((px, py, m))

    # Area fill polygon
    poly_coords: List[float] = [pts[0][0], gy]
    for px, py, _ in pts:
        poly_coords.extend([px, py])
    poly_coords.extend([pts[-1][0], gy])
    d.add(Polygon(poly_coords, fillColor=colors.HexColor("#DBEAFE"), strokeWidth=0))

    # Curve polyline
    line_coords: List[float] = []
    for px, py, _ in pts:
        line_coords.extend([px, py])
    d.add(PolyLine(line_coords, strokeColor=colors.HexColor("#1D4ED8"), strokeWidth=2.2))

    # X labels, colored nodes, and score callouts
    for px, py, m in pts:
        m_idx = m.get("month_index", 0)
        status = m.get("status", "steady")
        dot_col = colors.HexColor("#2563EB")
        if m_idx == golden_idx or status == "high_growth":
            dot_col = colors.HexColor("#059669")
        elif m_idx == caution_idx or status == "caution":
            dot_col = colors.HexColor("#D97706")

        d.add(Circle(px, py, 3.8, fillColor=dot_col, strokeColor=colors.white, strokeWidth=1))
        d.add(
            String(
                px,
                py + 7,
                str(m.get("score", "")),
                textAnchor="middle",
                fontName=SANS_BOLD,
                fontSize=7,
                fillColor=colors.HexColor("#0F172A"),
            )
        )
        d.add(
            String(
                px,
                gy - 12,
                _sanitize_pdf_text(m.get("short_name", "")),
                textAnchor="middle",
                fontName=SANS_BOLD,
                fontSize=7.2,
                fillColor=colors.HexColor("#334155"),
            )
        )

    # Mini Legend
    d.add(Circle(320, 154, 3.2, fillColor=colors.HexColor("#059669"), strokeWidth=0))
    d.add(String(327, 151.5, "High Growth", fontName=SANS_FONT, fontSize=7, fillColor=colors.HexColor("#334155")))
    d.add(Circle(392, 154, 3.2, fillColor=colors.HexColor("#2563EB"), strokeWidth=0))
    d.add(String(399, 151.5, "Steady", fontName=SANS_FONT, fontSize=7, fillColor=colors.HexColor("#334155")))
    d.add(Circle(444, 154, 3.2, fillColor=colors.HexColor("#D97706"), strokeWidth=0))
    d.add(String(451, 151.5, "Caution", fontName=SANS_FONT, fontSize=7, fillColor=colors.HexColor("#334155")))
    return d


def _build_bav_planets_chart(planets: List[Dict[str, Any]], mode: str) -> Drawing:
    """Vector Vertical Bar Graph (515 x 130) for Natal Bhinna Ashtakavarga Strength."""
    d = Drawing(515, 130)
    d.add(
        Rect(
            0,
            0,
            515,
            130,
            rx=8,
            ry=8,
            fillColor=colors.HexColor("#F8FAFC"),
            strokeColor=colors.HexColor("#CBD5E1"),
            strokeWidth=0.6,
        )
    )
    d.add(
        String(
            14,
            114,
            "BHINNA ASHTAKAVARGA PLANETARY STRENGTH (0–8 BINDU)" if mode == "en" else "GRAH BAL — BHINNA ASHTAKAVARGA POINTS (0–8)",
            fontName=SANS_BOLD,
            fontSize=8.2,
            fillColor=colors.HexColor("#1E3A8A"),
        )
    )

    gx, gy = 38, 22
    gw, gh = 458, 76
    for v in (0, 2, 4, 6, 8):
        yy = gy + (v / 8.0) * gh
        col = colors.HexColor("#94A3B8") if v == 4 else colors.HexColor("#E2E8F0")
        d.add(Line(gx, yy, gx + gw, yy, strokeColor=col, strokeWidth=0.8 if v == 4 else 0.5))
        d.add(String(gx - 6, yy - 2.5, str(v), textAnchor="end", fontName=SANS_FONT, fontSize=7, fillColor=colors.HexColor("#64748B")))

    pl_rows = [p for p in planets if p.get("natal_bav") is not None]
    if not pl_rows:
        return d

    slot = gw / len(pl_rows)
    bar_w = min(30, slot * 0.55)
    for i, p in enumerate(pl_rows):
        bx = gx + i * slot + (slot - bar_w) / 2.0
        val = max(0, min(8, int(p.get("natal_bav", 4))))
        bh = max(4, (val / 8.0) * gh)
        b_col = colors.HexColor("#059669") if val >= 5 else (colors.HexColor("#2563EB") if val >= 4 else colors.HexColor("#D97706"))
        d.add(Rect(bx, gy, bar_w, bh, rx=3, ry=3, fillColor=b_col, strokeWidth=0))
        d.add(String(bx + bar_w / 2.0, gy + bh + 4, f"{val}/8", textAnchor="middle", fontName=SANS_BOLD, fontSize=7, fillColor=colors.HexColor("#0F172A")))
        short_p = _sanitize_pdf_text(str(p.get("id", "")).capitalize())
        d.add(String(bx + bar_w / 2.0, gy - 11, short_p, textAnchor="middle", fontName=SANS_BOLD, fontSize=7.2, fillColor=colors.HexColor("#334155")))

    return d


def generate_2027_report_pdf(report: Dict[str, Any], lang: str = "en") -> BytesIO:
    """Build a downloadable multi-page A4 PDF dossier with one topic per page + vector graphs."""
    _ensure_pretty_fonts()
    mode = "hinglish" if str(lang).lower() == "hinglish" else "en"
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=40,
        rightMargin=40,
        topMargin=32,
        bottomMargin=34,
    )

    styles = getSampleStyleSheet()
    blue_primary = colors.HexColor("#1D4ED8")
    navy_dark = colors.HexColor("#1E3A8A")
    slate_dark = colors.HexColor("#0F172A")
    slate_muted = colors.HexColor("#475569")
    soft_bg = colors.HexColor("#F8FAFC")
    blue_soft = colors.HexColor("#EFF6FF")
    highlight_bg = colors.HexColor("#FEF9C3")
    green_soft = colors.HexColor("#ECFDF5")
    amber_soft = colors.HexColor("#FFFBEB")
    border_light = colors.HexColor("#CBD5E1")

    title_style = ParagraphStyle(
        "Y27Title",
        parent=styles["Normal"],
        fontName=SERIF_BOLD,
        fontSize=17.0,
        leading=21.5,
        textColor=colors.white,
        spaceAfter=3,
    )
    subtitle_style = ParagraphStyle(
        "Y27Sub",
        parent=styles["Normal"],
        fontName=SANS_FONT,
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor("#E0E7FF"),
    )
    section_hdr = ParagraphStyle(
        "Y27SectionHdr",
        parent=styles["Normal"],
        fontName=SERIF_BOLD,
        fontSize=14.0,
        leading=18,
        textColor=blue_primary,
        spaceBefore=2,
        spaceAfter=5,
        keepWithNext=True,
    )
    sub_hdr = ParagraphStyle(
        "Y27SubHdr",
        parent=styles["Normal"],
        fontName=SERIF_BOLD,
        fontSize=10.2,
        leading=13.5,
        textColor=navy_dark,
        spaceBefore=4,
        spaceAfter=3,
        keepWithNext=True,
    )
    card_title = ParagraphStyle(
        "Y27CardTitle",
        parent=styles["Normal"],
        fontName=SERIF_BOLD,
        fontSize=15.0,
        leading=18.5,
        textColor=slate_dark,
        spaceAfter=2,
    )
    body_style = ParagraphStyle(
        "Y27Body",
        parent=styles["Normal"],
        fontName=SANS_FONT,
        fontSize=8.8,
        leading=12.2,
        textColor=slate_dark,
        spaceAfter=3.0,
    )
    compact_body = ParagraphStyle(
        "Y27CompactBody",
        parent=styles["Normal"],
        fontName=SANS_FONT,
        fontSize=8.1,
        leading=10.9,
        textColor=slate_dark,
        spaceAfter=2.0,
    )
    bullet_style = ParagraphStyle(
        "Y27Bullet",
        parent=styles["Normal"],
        fontName=SANS_FONT,
        fontSize=8.6,
        leading=11.8,
        leftIndent=9,
        textColor=slate_dark,
        spaceAfter=2.2,
    )
    small_muted = ParagraphStyle(
        "Y27Small",
        parent=styles["Normal"],
        fontName=SANS_FONT,
        fontSize=8.1,
        leading=11.2,
        textColor=slate_muted,
        spaceAfter=2,
    )
    th_style = ParagraphStyle(
        "Y27TH",
        parent=styles["Normal"],
        fontName=SANS_BOLD,
        fontSize=8.2,
        leading=10.5,
        textColor=colors.white,
    )
    td_style = ParagraphStyle(
        "Y27TD",
        parent=styles["Normal"],
        fontName=SANS_FONT,
        fontSize=7.9,
        leading=10.5,
        textColor=slate_dark,
    )

    natal = report.get("natal", {})
    hero = report.get("hero", {})
    overview = report.get("overview", {})
    aspects: List[Dict[str, Any]] = report.get("aspects", [])
    conclusion = report.get("conclusion", {})
    months: List[Dict[str, Any]] = report.get("months", [])
    planets: List[Dict[str, Any]] = report.get("essential_planets", [])
    macro_planets: List[Dict[str, Any]] = report.get("macro_planets", [])

    seeker_full = str(natal.get("full_name") or "Seeker")
    story: List[Any] = []
    star_badge = f"<font name='{SYM_FONT}' color='#B45309'>★</font>" if SYM_FONT else "<font color='#B45309'><b>•</b></font>"

    def _append_highlights(hl: List[Any], font_st: ParagraphStyle = compact_body, two_col: bool = False) -> None:
        if not hl:
            return
        if two_col and len(hl) >= 4:
            grid_rows = []
            for idx in range(0, len(hl), 2):
                left_p = Paragraph(f"{star_badge} {_rich_xml(_pick(hl[idx], mode))}", td_style)
                right_p = (
                    Paragraph(f"{star_badge} {_rich_xml(_pick(hl[idx + 1], mode))}", td_style)
                    if idx + 1 < len(hl)
                    else Paragraph("", td_style)
                )
                grid_rows.append([left_p, right_p])
            hl_tbl = Table(grid_rows, colWidths=[257, 258])
        else:
            hl_html = "<br/>".join(f"{star_badge} {_rich_xml(_pick(item, mode))}" for item in hl)
            hl_tbl = Table([[Paragraph(hl_html, font_st)]], colWidths=[515])
        hl_tbl.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), highlight_bg),
                ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#FACC15")),
                ("PADDING", (0, 0), (-1, -1), 5 if two_col else 6),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ])
        )
        story.append(hl_tbl)
        story.append(Spacer(1, 5))

    # ==========================================================
    # PAGE 1: COVER + VISUAL BAR CHART + SECTION 1: OVERVIEW
    # ==========================================================
    yr = str(report.get("year") or 2027)
    headline = _pick(hero.get("headline") or overview.get("hook_headline"), mode, f"Your {yr} Vedic Year Forecast")
    meta_line = (
        f"Name: {_rich_xml(seeker_full)}  ·  DOB: {_rich_xml(natal.get('dob', '—'))} ({_rich_xml(natal.get('tob', '12:00 PM'))})  ·  "
        f"{_rich_xml(natal.get('moon_sign', ''))} Moon · {_rich_xml(natal.get('lagna', ''))} Lagna · {_rich_xml(natal.get('nakshatra', ''))}"
    )
    banner = Table(
        [[
            Paragraph(
                f"<font size='8' color='#FDE047'><b>JYOTISHASUTRA AI · KNOW YOUR YEAR {yr} REPORT</b></font><br/>",
                subtitle_style,
            )
        ], [
            Paragraph(_rich_xml(headline), title_style)
        ], [
            Paragraph(meta_line, subtitle_style)
        ]],
        colWidths=[515],
    )
    banner.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), navy_dark),
            ("PADDING", (0, 0), (-1, -1), 9),
            ("BOTTOMPADDING", (0, 0), (-1, 0), 2),
            ("TOPPADDING", (0, 1), (-1, 1), 2),
            ("BOTTOMPADDING", (0, 1), (-1, 1), 3),
            ("TOPPADDING", (0, 2), (-1, 2), 1),
        ])
    )
    story.append(banner)
    story.append(Spacer(1, 6))

    golden_m = hero.get("golden_month", {})
    caution_m = hero.get("caution_month", {})
    varsha = report.get("varshaphala", {})
    vibe_score = float(hero.get("vibe_score", 7.0))

    kpi_table = Table(
        [[
            Paragraph(
                f"<b>{yr} Vibe</b><br/><font size='12' color='#1D4ED8'><b>{vibe_score:.1f}/10</b></font>",
                compact_body,
            ),
            Paragraph(
                f"<b>{'Golden Month' if mode == 'en' else 'Lucky Mahina'}</b><br/>"
                f"<font color='#047857'><b>{_rich_xml(golden_m.get('month_name', '—'))}</b> ({golden_m.get('score', '-')}/100)</font>",
                compact_body,
            ),
            Paragraph(
                f"<b>{'Caution Month' if mode == 'en' else 'Savdhaan Mahina'}</b><br/>"
                f"<font color='#B45309'><b>{_rich_xml(caution_m.get('month_name', '—'))}</b> ({caution_m.get('score', '-')}/100)</font>",
                compact_body,
            ),
            Paragraph(
                f"<b>{'Year Momentum' if mode == 'en' else 'Saal Ki Raftaar'}</b><br/>{varsha.get('strength_score', 75)}/100 Peak Index",
                compact_body,
            ),
        ]],
        colWidths=[100, 145, 145, 125],
    )
    kpi_table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), blue_soft),
            ("BOX", (0, 0), (-1, -1), 0.7, border_light),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, border_light),
            ("PADDING", (0, 0), (-1, -1), 6),
        ])
    )
    story.append(kpi_table)
    story.append(Spacer(1, 6))

    # Vector Chart 1: Vibe Ring + Horizontal Life-Aspects Score Bar Chart
    story.append(
        _build_vibe_and_aspect_chart(
            vibe_score=vibe_score,
            aspects=aspects,
            varsha_score=int(varsha.get("strength_score", 75)),
            mode=mode,
            year_label=yr,
        )
    )
    story.append(Spacer(1, 6))

    story.append(
        Paragraph(
            f"1. {yr} OVERVIEW — YOUR YEAR IN A NUTSHELL"
            if mode == "en"
            else f"1. {yr} OVERVIEW — POORE SAAL KA HAAL",
            section_hdr,
        )
    )
    _append_highlights((overview.get("highlighted_points") or [])[:6], compact_body, two_col=True)
    for para in (overview.get("detailed_reading") or [])[:3]:
        txt = _pick(para, mode)
        if txt:
            story.append(Paragraph(_rich_xml(txt), compact_body))
    ov_bullets = (overview.get("bullet_points") or [])[:6]
    if len(ov_bullets) >= 5:
        bp_rows = []
        for idx in range(0, len(ov_bullets), 2):
            l_txt = _pick(ov_bullets[idx], mode)
            r_txt = _pick(ov_bullets[idx + 1], mode) if idx + 1 < len(ov_bullets) else ""
            bp_rows.append([
                Paragraph(f"• {_rich_xml(l_txt)}" if l_txt else "", td_style),
                Paragraph(f"• {_rich_xml(r_txt)}" if r_txt else "", td_style),
            ])
        bp_tbl = Table(bp_rows, colWidths=[257, 258])
        bp_tbl.setStyle(TableStyle([("PADDING", (0, 0), (-1, -1), 2), ("VALIGN", (0, 0), (-1, -1), "TOP")]))
        story.append(bp_tbl)
    else:
        for bp in ov_bullets:
            b_txt = _pick(bp, mode)
            if b_txt:
                story.append(Paragraph(f"• {_rich_xml(b_txt)}", td_style))
    story.append(Spacer(1, 3))

    top3 = hero.get("top_3_predictions", [])
    if top3:
        hook_rows = [[
            Paragraph("<b>Window</b>", th_style),
            Paragraph(f"<b>Top {yr} Hook</b>", th_style),
            Paragraph("<b>Key Takeaway</b>", th_style),
        ]]
        for item in top3[:3]:
            hook_rows.append([
                Paragraph(f"<b>{_rich_xml(_pick(item.get('window'), mode))}</b>", td_style),
                Paragraph(f"<b>{_rich_xml(_pick(item.get('title'), mode))}</b>", td_style),
                Paragraph(_rich_xml(_pick(item.get("description"), mode)), td_style),
            ])
        t_hooks = Table(hook_rows, colWidths=[80, 175, 260])
        t_hooks.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), blue_primary),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, soft_bg]),
                ("GRID", (0, 0), (-1, -1), 0.5, border_light),
                ("PADDING", (0, 0), (-1, -1), 4),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ])
        )
        story.append(t_hooks)

    # ==========================================================
    # PAGES 2–5: DEDICATED PAGE FOR EACH ASPECT
    # (Career -> Relationship -> Finance -> Health)
    # ==========================================================
    aspect_accent = {
        "career": colors.HexColor("#2563EB"),
        "relationship": colors.HexColor("#E11D48"),
        "finance": colors.HexColor("#059669"),
        "health": colors.HexColor("#0D9488"),
    }

    for idx, asp in enumerate(aspects, start=2):
        story.append(PageBreak())

        aid = str(asp.get("id", "career"))
        accent = aspect_accent.get(aid, blue_primary)
        a_title = _pick(asp.get("title"), mode)
        a_score = asp.get("score", "-")
        a_win = _pick(asp.get("best_window"), mode)
        a_hook = _pick(asp.get("hook"), mode)
        a_gain = _pick(asp.get("gain_focus"), mode)
        a_caution = _pick(asp.get("caution_note"), mode)
        a_math = _pick(asp.get("planetary_math"), mode)

        # Top Topic Banner
        chapter_hdr = Table(
            [[
                Paragraph(
                    f"<font color='white'><b>CHAPTER {idx} OF {len(aspects) + 4} · {yr} CONSULTATION</b></font>",
                    small_muted,
                ),
                Paragraph(
                    f"<font color='white'><b>{a_score} / 100</b></font>",
                    ParagraphStyle("ScoreRight", parent=small_muted, alignment=2),
                ),
            ], [
                Paragraph(f"<b>{_rich_xml(a_title)}</b>", card_title),
                "",
            ], [
                Paragraph(
                    f"<b>{'Peak Window:' if mode == 'en' else 'Best Samay:'}</b> {_rich_xml(a_win)}",
                    compact_body,
                ),
                "",
            ], [
                Paragraph(f"<b>Key Hook:</b> {_rich_xml(a_hook)}", body_style),
                "",
            ]],
            colWidths=[390, 125],
        )
        chapter_hdr.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), accent),
                ("BACKGROUND", (0, 1), (-1, -1), soft_bg),
                ("SPAN", (0, 1), (-1, 1)),
                ("SPAN", (0, 2), (-1, 2)),
                ("SPAN", (0, 3), (-1, 3)),
                ("BOX", (0, 0), (-1, -1), 0.8, border_light),
                ("LINEBELOW", (0, 1), (-1, 1), 0.5, border_light),
                ("LINEBELOW", (0, 2), (-1, 2), 0.4, colors.HexColor("#E2E8F0")),
                ("PADDING", (0, 0), (-1, -1), 7),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ])
        )
        story.append(chapter_hdr)
        story.append(Spacer(1, 8))

        # Highlighted Takeaways
        _append_highlights(asp.get("highlighted_points") or [], body_style)

        # Detailed Jyotishi Consultation Reading
        story.append(
            Paragraph(
                "JYOTISHI READING & YEARLY PROGRESSION" if mode == "en" else "JYOTISHI VANI — VISTRIT VISHLESHAN",
                sub_hdr,
            )
        )
        for para in asp.get("detailed_reading") or [asp.get("what_happens")]:
            txt = _pick(para, mode)
            if txt:
                story.append(Paragraph(_rich_xml(txt), body_style))

        story.append(Spacer(1, 4))
        story.append(
            Paragraph(
                "KEY MILESTONES & TIMING BULLETS" if mode == "en" else "MUKHYA EVENTS AUR TIMINGS",
                sub_hdr,
            )
        )
        for bp in asp.get("bullet_points") or []:
            b_txt = _pick(bp, mode)
            if b_txt:
                story.append(Paragraph(f"• {_rich_xml(b_txt)}", bullet_style))

        story.append(Spacer(1, 8))
        gc_tbl = Table(
            [[
                Paragraph(
                    f"<font color='#047857'><b>{'WHERE YOU WILL GAIN' if mode == 'en' else 'JAHAN FAAYDA HOGA'}</b></font><br/>{_rich_xml(a_gain)}",
                    compact_body,
                ),
                Paragraph(
                    f"<font color='#B45309'><b>{'WHERE TO BE CAUTIOUS' if mode == 'en' else 'JAHAN SAVDHAAN RAHEIN'}</b></font><br/>{_rich_xml(a_caution)}",
                    compact_body,
                ),
            ]],
            colWidths=[257, 258],
        )
        gc_tbl.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (0, 0), green_soft),
                ("BACKGROUND", (1, 0), (1, 0), amber_soft),
                ("BOX", (0, 0), (-1, -1), 0.7, border_light),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, border_light),
                ("PADDING", (0, 0), (-1, -1), 8),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ])
        )
        story.append(KeepTogether([gc_tbl, Spacer(1, 5)]))

    # ==========================================================
    # PAGE 6: DEDICATED PAGE FOR 2027 CONCLUSION
    # ==========================================================
    story.append(PageBreak())
    story.append(
        Paragraph(
            f"6. {yr} CONCLUSION — HOW THE YEAR UNFOLDS, GAINS & CAUTIONS"
            if mode == "en"
            else f"6. {yr} NISHKARSH — POORE SAAL KA SARANSH, FAAYDE AUR SAVDHAANIYAN",
            section_hdr,
        )
    )
    if conclusion.get("year_outlook"):
        story.append(Paragraph(_rich_xml(_pick(conclusion.get("year_outlook"), mode)), body_style))
        story.append(Spacer(1, 4))

    _append_highlights(conclusion.get("highlighted_points") or [], body_style)

    for para in conclusion.get("detailed_reading") or []:
        txt = _pick(para, mode)
        if txt:
            story.append(Paragraph(_rich_xml(txt), body_style))

    story.append(Spacer(1, 6))
    gains = conclusion.get("gains", [])
    cautions = conclusion.get("cautions", [])
    gain_lines = "<br/><br/>".join(
        f"• <b>{_rich_xml(_pick(g.get('field'), mode))}</b> ({_rich_xml(_pick(g.get('period'), mode))}):<br/>"
        f"{_rich_xml(_pick(g.get('summary'), mode))}"
        for g in gains
    )
    caution_lines = "<br/><br/>".join(
        f"• <b>{_rich_xml(_pick(c.get('area'), mode))}</b> ({_rich_xml(_pick(c.get('period'), mode))}):<br/>"
        f"{_rich_xml(_pick(c.get('summary'), mode))}"
        for c in cautions
    )
    conc_table = Table(
        [
            [
                Paragraph(
                    f"<b><font color='#047857'>{f'FIELDS YOU WILL GAIN FROM IN {yr}' if mode == 'en' else f'{yr} MEIN IN FIELDS SE FAAYDA'}</font></b>",
                    compact_body,
                ),
                Paragraph(
                    f"<b><font color='#B45309'>{f'THINGS REQUIRING CAUTION IN {yr}' if mode == 'en' else f'{yr} MEIN IN BAATON SE SAVDHAANI'}</font></b>",
                    compact_body,
                ),
            ],
            [
                Paragraph(gain_lines or "—", compact_body),
                Paragraph(caution_lines or "—", compact_body),
            ],
        ],
        colWidths=[257, 258],
    )
    conc_table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (0, -1), green_soft),
            ("BACKGROUND", (1, 0), (1, -1), amber_soft),
            ("BOX", (0, 0), (-1, -1), 0.75, border_light),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, border_light),
            ("PADDING", (0, 0), (-1, -1), 8),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ])
    )
    story.append(conc_table)
    if conclusion.get("closing_note"):
        story.append(Spacer(1, 8))
        closing_box = Table(
            [[
                Paragraph(
                    f"<b>{'Closing Guidance:' if mode == 'en' else 'Aakhiri Salah:'}</b> "
                    f"{_rich_xml(_pick(conclusion.get('closing_note'), mode))}",
                    body_style,
                )
            ]],
            colWidths=[515],
        )
        closing_box.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), blue_soft),
                ("BOX", (0, 0), (-1, -1), 0.7, blue_primary),
                ("PADDING", (0, 0), (-1, -1), 8),
            ])
        )
        story.append(closing_box)

    # ==========================================================
    # PAGE 7: DEDICATED PAGE FOR 12-MONTH GRAPH + ROADMAP TABLE
    # ==========================================================
    if months:
        story.append(PageBreak())
        story.append(
            Paragraph(
                f"7. {yr} MONTHLY MOMENTUM GRAPH & JAN–DEC ROADMAP"
                if mode == "en"
                else f"7. {yr} HAR MAHINE KA GRAPH AUR JAN–DEC ROADMAP",
                section_hdr,
            )
        )
        story.append(
            _build_monthly_trajectory_chart(
                months=months,
                golden_idx=int(golden_m.get("month_index", 0) or 0),
                caution_idx=int(caution_m.get("month_index", 0) or 0),
                mode=mode,
                year_label=yr,
            )
        )
        story.append(Spacer(1, 8))

        m_rows = [[
            Paragraph("<b>Month</b>", th_style),
            Paragraph("<b>Score</b>", th_style),
            Paragraph("<b>Action Prediction & Simple Upay</b>", th_style),
        ]]
        for m in months:
            preds = m.get("predictions", {})
            pred_list = preds.get(mode) or preds.get("en") or []
            pred_line = pred_list[0] if pred_list else ""
            rem_line = _pick(m.get("remedy"), mode)
            m_rows.append([
                Paragraph(f"<b>{_rich_xml(m.get('short_name'))}</b>", td_style),
                Paragraph(f"<b>{m.get('score')}/100</b>", td_style),
                Paragraph(
                    f"<b>{_rich_xml(_pick(m.get('tagline'), mode))}</b> — {_rich_xml(pred_line)}<br/>"
                    f"<font color='#047857'><i>{'Tip:' if mode == 'en' else 'Upay:'} {_rich_xml(rem_line)}</i></font>",
                    td_style,
                ),
            ])
        m_tbl = Table(m_rows, colWidths=[45, 50, 420])
        m_tbl.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), blue_primary),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, soft_bg]),
                ("GRID", (0, 0), (-1, -1), 0.5, border_light),
                ("PADDING", (0, 0), (-1, -1), 4),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ])
        )
        story.append(m_tbl)

    # ==========================================================
    # PAGE 8: DEDICATED PAGE FOR ESSENTIAL PLANETS GRAPH + MACRO DRIVERS
    # ==========================================================
    if planets or macro_planets:
        story.append(PageBreak())
        story.append(
            Paragraph(
                "8. ESSENTIAL PLANETARY MATH & MACRO DRIVERS"
                if mode == "en"
                else "8. ASHTAKAVARGA GRAPH, GRAH STHITI AUR MACRO DRIVERS",
                section_hdr,
            )
        )
        if planets:
            story.append(_build_bav_planets_chart(planets, mode))
            story.append(Spacer(1, 8))

            p_rows = [[
                Paragraph("<b>Planet</b>", th_style),
                Paragraph("<b>Sign & Degree</b>", th_style),
                Paragraph("<b>House</b>", th_style),
                Paragraph("<b>Dignity</b>", th_style),
                Paragraph("<b>BAV</b>", th_style),
            ]]
            for p in planets:
                p_rows.append([
                    Paragraph(f"<b>{_rich_xml(p.get('planet'))}</b>", td_style),
                    Paragraph(f"{_rich_xml(p.get('sign'))} {p.get('degree', 0)}°", td_style),
                    Paragraph(f"H{p.get('house')} (Moon H{p.get('house_from_moon')})", td_style),
                    Paragraph(_rich_xml(p.get("dignity")), td_style),
                    Paragraph(f"{p.get('natal_bav')}/8" if p.get("natal_bav") is not None else "—", td_style),
                ])
            p_tbl = Table(p_rows, colWidths=[115, 115, 110, 125, 50])
            p_tbl.setStyle(
                TableStyle([
                    ("BACKGROUND", (0, 0), (-1, 0), blue_primary),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, soft_bg]),
                    ("GRID", (0, 0), (-1, -1), 0.5, border_light),
                    ("PADDING", (0, 0), (-1, -1), 4.5),
                ])
            )
            story.append(p_tbl)
            story.append(Spacer(1, 8))

        if macro_planets:
            story.append(
                Paragraph(
                    f"KEY PLANETARY DRIVERS FOR {yr} (DASHA · JUPITER · SATURN · RAHU/KETU · VARSHAPHALA)"
                    if mode == "en"
                    else f"{yr} KE MUKHYA PLANETARY DRIVERS",
                    sub_hdr,
                )
            )
            mp_rows = [[
                Paragraph("<b>Driver</b>", th_style),
                Paragraph("<b>Status / Window</b>", th_style),
                Paragraph("<b>Summary</b>", th_style),
            ]]
            for mp in macro_planets:
                mp_rows.append([
                    Paragraph(f"<b>{_rich_xml(mp.get('planet'))}</b>", td_style),
                    Paragraph(_rich_xml(mp.get("badge")), td_style),
                    Paragraph(f"<b>{_rich_xml(_pick(mp.get('title'), mode))}</b>: {_rich_xml(_pick(mp.get('summary'), mode))}", td_style),
                ])
            mp_tbl = Table(mp_rows, colWidths=[95, 115, 305])
            mp_tbl.setStyle(
                TableStyle([
                    ("BACKGROUND", (0, 0), (-1, 0), navy_dark),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, soft_bg]),
                    ("GRID", (0, 0), (-1, -1), 0.5, border_light),
                    ("PADDING", (0, 0), (-1, -1), 4.5),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ])
            )
            story.append(mp_tbl)

    doc.build(
        story,
        canvasmaker=lambda *args, **kwargs: _Year2027NumberedCanvas(
            *args,
            seeker_name=seeker_full,
            lang_mode=mode,
            year_label=yr,
            is_sample=bool(report.get("is_sample")),
            **kwargs,
        ),
    )
    buffer.seek(0)
    return buffer

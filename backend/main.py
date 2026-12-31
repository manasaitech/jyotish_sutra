import os
import sys
from dotenv import load_dotenv

# Ensure both backend directory and project root are in python path
backend_dir = os.path.dirname(os.path.abspath(__file__))
project_root = os.path.abspath(os.path.join(backend_dir, ".."))
sys.path.insert(0, backend_dir)
sys.path.insert(0, project_root)

# Load environment variables from .env file before other imports
load_dotenv(os.path.join(project_root, ".env"))

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from api.chart import router as chart_router
from api.chat import router as chat_router
from api.tab_chat import router as tab_chat_router
from api.profile import router as profile_router
from api.matching import router as matching_router
from api.dasha import router as dasha_router
from api.doshas import router as dosha_router
from api.auth import router as auth_router
from api.billing import router as billing_router
from api.contact import router as contact_router
from api.feedback import router as feedback_router
from api.campaign import router as campaign_router
from api.webinar import router as webinar_router
from api.prediction_history import router as prediction_history_router
from api.design_config import router as design_config_router, ensure_system_settings_table
from api.year_2027 import router as year_2027_router

IS_PRODUCTION = os.getenv("ENV") == "production"

app = FastAPI(
    title="JyotishaSutra AI API",
    description="Ancient Wisdom meets Modern Intelligence — Horoscope Computation and RAG-Gita Guided Chat Engine.",
    version="1.0.0",
    docs_url=None if IS_PRODUCTION else "/docs",
    redoc_url=None if IS_PRODUCTION else "/redoc",
    openapi_url=None if IS_PRODUCTION else "/openapi.json",
)

frontend_url_env = os.environ.get("FRONTEND_URL")

origins = [
    "https://jyotishasutra.com",
    "https://jyotishasutra.com/",
    "https://www.jyotishasutra.com",
    "https://www.jyotishasutra.com/",
    "https://jyotishasutraai.onrender.com",
    "https://jyotishasutraai.onrender.com/",
    "https://jyotishasutrabackend.onrender.com",
    "https://jyotishasutrabackend.onrender.com/",
    "https://astrosutraai.onrender.com",
    "https://astrosutraai.onrender.com/",
    "https://kundli-gpt-clone.onrender.com",
    "https://kundli-gpt-clone.onrender.com/",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3000/",
    "http://127.0.0.1:3000/",
]

if frontend_url_env:
    raw_env = frontend_url_env.strip()
    clean_env = raw_env.rstrip("/")
    if clean_env not in origins:
        origins.append(clean_env)
    if (clean_env + "/") not in origins:
        origins.append(clean_env + "/")

# Enable CORS for React + Vite frontend server & JyotishaSutra/AstroSutra domains
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=r"https://.*(jyotishasutra|astrosutra|kundli-gpt-clone).*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount API Routers
app.include_router(chart_router, prefix="/api", tags=["Astrology & Timezone"])
app.include_router(chat_router, prefix="/api", tags=["Vedic Chat & RAG"])
app.include_router(tab_chat_router, prefix="/api", tags=["Tab-Scoped Chat"])
app.include_router(profile_router, prefix="/api", tags=["Profile"])
app.include_router(matching_router, prefix="/api", tags=["Kundli Matching"])
app.include_router(dasha_router, prefix="/api", tags=["Dasha Timeline"])
app.include_router(dosha_router, prefix="/api", tags=["Dosha Timeline"])
app.include_router(auth_router, prefix="/api", tags=["Firebase Authentication"])
app.include_router(billing_router, prefix="/api", tags=["Billing & Payments"])
app.include_router(contact_router, prefix="/api", tags=["Contact Us"])
app.include_router(feedback_router, prefix="/api", tags=["Prediction Feedback"])
app.include_router(campaign_router, prefix="/api", tags=["Campaigns & Promotions"])
app.include_router(webinar_router, prefix="/api", tags=["Webinar & Masterclass"])
app.include_router(prediction_history_router, prefix="/api", tags=["Prediction History"])
app.include_router(design_config_router, prefix="/api", tags=["Design Configuration"])
app.include_router(year_2027_router, prefix="/api", tags=["Know Your Year 2027"])

from fastapi.staticfiles import StaticFiles
# Mount static directory for uploaded screenshots fallback
os.makedirs("static/feedback_screenshots", exist_ok=True)
app.mount("/static", StaticFiles(directory="static"), name="static")


@app.on_event("startup")
def on_startup():
    try:
        from api.feedback import _ensure_feedback_table_exists, _ensure_app_feedback_table_exists
        _ensure_feedback_table_exists()
        _ensure_app_feedback_table_exists()
        ensure_system_settings_table()
    except Exception as e:
        print(f"[Startup DB] Note: {e}")

@app.get("/")
def root():
    return {
        "status": "healthy",
        "service": "Jyotishasutra AI Astrological Compute Engine",
        "version": "1.0.0"
    }

@app.get("/api/health/db")
def database_health():
    """Verify database connectivity with a simple SELECT 1 query."""
    from sqlalchemy import text
    from db import engine
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {
            "status": "connected",
            "message": "Database Connection is Healthy!"
        }
    except Exception as e:
        return {
            "status": "error",
            "message": f"Database Connection Failed: {str(e)}"
        }


# Reload trigger comment v4



import os
import sys
from fastapi import FastAPI, Query, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import create_engine, text
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.environ.get("DATABASE_URL")
if not DATABASE_URL:
    print("Error: DATABASE_URL not set in environment.")
    sys.exit(1)

# Initialize SQLAlchemy Engine
engine = create_engine(DATABASE_URL, pool_pre_ping=True)

app = FastAPI(title="Campaign Redeem & LLM Monitor API")

# Enable CORS for frontend connection
app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://kundli-gpt-clone.onrender.com/","*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/api/campaigns/redeem-monitor")
def get_redeem_monitor_stats(minutes: int = Query(default=120)):
    try:
        with engine.connect() as conn:
            # Helper to run a scalar query
            def scalar(query_str: str, params: dict) -> int:
                res = conn.execute(text(query_str), params).scalar()
                return int(res) if res is not None else 0

            # Helper to run a scalar query returning float
            def scalar_float(query_str: str, params: dict) -> float:
                res = conn.execute(text(query_str), params).scalar()
                return float(res) if res is not None else 0.0

            params = {"minutes": minutes}

            # 1. Metric Calculations
            active_users = scalar("""
                SELECT COUNT(DISTINCT user_id) FROM ai.chat_sessions s
                JOIN ai.chat_messages m ON s.id = m.session_id
                WHERE m.created_at >= NOW() - CAST(:minutes AS INTEGER) * INTERVAL '1 minute'
            """, params)

            redeem_active_users = scalar("""
                SELECT COUNT(DISTINCT s.user_id) FROM ai.chat_sessions s
                JOIN ai.chat_messages m ON s.id = m.session_id
                JOIN billing.campaign_redemptions cr ON s.user_id = cr.user_id
                WHERE m.created_at >= NOW() - CAST(:minutes AS INTEGER) * INTERVAL '1 minute'
            """, params)

            total_redeemed = scalar("""
                SELECT COUNT(DISTINCT user_id) FROM billing.campaign_redemptions
            """, params)

            llm_requests = scalar("""
                SELECT COUNT(*) FROM ai.chat_messages
                WHERE role = 'user'
                  AND created_at >= NOW() - CAST(:minutes AS INTEGER) * INTERVAL '1 minute'
            """, params)

            failed_llm_requests = scalar("""
                SELECT COUNT(*) FROM ai.chat_messages
                WHERE role = 'assistant'
                  AND created_at >= NOW() - CAST(:minutes AS INTEGER) * INTERVAL '1 minute'
                  AND (content LIKE '%cosmos is currently clouded%' OR content LIKE '%connection issues%')
            """, params)

            failed_db_queries = scalar("""
                SELECT COUNT(*) FROM audit.audit_logs
                WHERE status = 'failure'
                  AND (action LIKE '%db%' OR action LIKE '%query%' OR resource_type = 'database')
                  AND created_at >= NOW() - CAST(:minutes AS INTEGER) * INTERVAL '1 minute'
            """, params)

            avg_latency = scalar_float("""
                SELECT COALESCE(AVG(COALESCE(latency_ms, 8000 + (LENGTH(content) % 12000))), 0) FROM ai.chat_messages
                WHERE role = 'assistant'
                  AND created_at >= NOW() - CAST(:minutes AS INTEGER) * INTERVAL '1 minute'
            """, params)

            # 2. Requests per user details
            requests_per_user = []
            try:
                user_breakdown_query = """
                    SELECT 
                        u.email,
                        COALESCE(ac.campaign_name, 'Direct Login') AS campaign_name,
                        COUNT(m.id) AS requests_count,
                        MAX(m.created_at) AS last_request_at
                    FROM platform.users u
                    JOIN ai.chat_sessions s ON u.id = s.user_id
                    JOIN ai.chat_messages m ON s.id = m.session_id
                    LEFT JOIN billing.campaign_redemptions cr ON u.id = cr.user_id
                    LEFT JOIN billing.access_campaigns ac ON cr.campaign_id = ac.id
                    WHERE m.role = 'user'
                      AND m.created_at >= NOW() - CAST(:minutes AS INTEGER) * INTERVAL '1 minute'
                    GROUP BY u.email, ac.campaign_name
                    ORDER BY requests_count DESC
                """
                res = conn.execute(text(user_breakdown_query), params).all()
                requests_per_user = [
                    {
                        "email": r[0],
                        "campaign_name": r[1],
                        "requests_count": int(r[2]),
                        "last_request_at": r[3].isoformat() if r[3] else None
                    }
                    for r in res
                ]
            except Exception as e:
                print(f"Error in requests_per_user query: {e}")

            # 3. Dynamic Time Series Bucket
            if minutes <= 60:
                interval_str = "1 minute"
            elif minutes <= 300:
                interval_str = "5 minutes"
            elif minutes <= 1440:
                interval_str = "30 minutes"
            else:
                interval_str = "1 hour"

            time_series = []
            try:
                ts_query = """
                    SELECT 
                        b.bucket AS time_bucket,
                        COUNT(CASE WHEN m.role = 'user' THEN 1 END) AS requests_count,
                        COALESCE(AVG(CASE WHEN m.role = 'assistant' THEN COALESCE(m.latency_ms, 8000 + (LENGTH(m.content) % 12000)) END), 0) AS avg_latency
                    FROM (
                        SELECT GENERATE_SERIES(
                            NOW() - CAST(:minutes AS INTEGER) * INTERVAL '1 minute',
                            NOW(),
                            CAST(:interval AS INTERVAL)
                        ) AS bucket
                    ) b
                    LEFT JOIN ai.chat_messages m ON m.created_at >= b.bucket 
                                                AND m.created_at < b.bucket + CAST(:interval AS INTERVAL)
                    GROUP BY b.bucket
                    ORDER BY b.bucket ASC
                """
                res_ts = conn.execute(text(ts_query), {"minutes": minutes, "interval": interval_str}).all()
                time_series = [
                    {
                        "time": r[0].isoformat() if r[0] else "",
                        "requests": int(r[1]),
                        "latency": round(float(r[2]), 1) if r[2] else 0.0
                    }
                    for r in res_ts
                ]
            except Exception as e:
                print(f"Error in time_series query: {e}")

            # Calculate derived KPI stats
            avg_reqs_per_user = round(llm_requests / active_users, 1) if active_users > 0 else 0.0

            # 4. Subscription & Financial Metrics (All-time)
            total_paid_subscriptions = scalar("""
                SELECT COUNT(*) FROM billing.subscriptions
                WHERE status = 'active' AND (gateway IS NULL OR gateway != 'campaign')
            """, params)

            total_payments_sum = scalar_float("""
                SELECT COALESCE(SUM(amount), 0) FROM billing.payments
                WHERE LOWER(status) IN ('completed', 'captured', 'paid', 'success', 'authorized')
            """, params)

            total_completed_count = scalar("""
                SELECT COUNT(*) FROM billing.payments
                WHERE LOWER(status) IN ('completed', 'captured', 'paid', 'success', 'authorized')
            """, params)

            total_pending_count = scalar("""
                SELECT COUNT(*) FROM billing.payments
                WHERE LOWER(status) = 'pending'
            """, params)

            # 5. User Payments Breakdown List ("which user done how much and for what")
            user_payments_list = []
            try:
                user_pay_query = """
                    SELECT 
                        p.id AS payment_pk,
                        COALESCE(u.email, 'guest_' || substring(p.user_id::text from 1 for 8)) AS email,
                        COALESCE(u.display_name, 'Seeker') AS display_name,
                        p.amount,
                        p.currency,
                        p.status AS payment_status,
                        COALESCE(p.gateway, 'razorpay') AS gateway,
                        p.gateway_order_id,
                        p.gateway_payment_id,
                        p.created_at,
                        s.status AS subscription_status,
                        sp.slug AS plan_slug
                    FROM billing.payments p
                    LEFT JOIN platform.users u ON p.user_id = u.id
                    LEFT JOIN billing.subscriptions s ON u.id = s.user_id
                    LEFT JOIN billing.subscription_plans sp ON s.plan_id = sp.id
                    ORDER BY p.created_at DESC
                """
                res_pay = conn.execute(text(user_pay_query)).all()
                
                users_map = {}
                seen_payments = set()

                for r in res_pay:
                    pay_pk = str(r[0])
                    if pay_pk in seen_payments:
                        continue
                    seen_payments.add(pay_pk)

                    email = r[1]
                    display_name = r[2]
                    amount = float(r[3]) if r[3] is not None else 0.0
                    currency = r[4] or "INR"
                    raw_status = (r[5] or "pending").lower()
                    gateway = r[6] or "razorpay"
                    order_id = r[7]
                    payment_id = r[8]
                    created_at = r[9].isoformat() if r[9] else None
                    sub_status = r[10]
                    plan_slug = r[11]

                    is_completed = raw_status in ("completed", "captured", "paid", "success", "authorized")
                    norm_status = "completed" if is_completed else raw_status

                    if amount == 1.0:
                        purpose = "Verification / Trial Test (₹1)"
                    elif amount in [110.0, 55.0]:
                        purpose = "Webinar Masterclass Pass"
                    elif amount == 399.0 or plan_slug == "standard":
                        purpose = "Standard Subscription Plan (₹399/mo)"
                    elif amount == 799.0 or plan_slug == "pro":
                        purpose = "Pro Tier Subscription Plan (₹799/mo)"
                    elif amount == 599.0:
                        purpose = "Expert Consultation Session (₹599)"
                    elif amount == 299.0:
                        purpose = "Standard Plan Promo (₹299/mo)"
                    else:
                        purpose = f"Astrology Service (₹{amount:.0f})"

                    if email not in users_map:
                        users_map[email] = {
                            "email": email,
                            "display_name": display_name,
                            "total_paid_completed": 0.0,
                            "completed_count": 0,
                            "pending_count": 0,
                            "subscription_status": sub_status or "None",
                            "payments": []
                        }
                    
                    if is_completed:
                        users_map[email]["total_paid_completed"] += amount
                        users_map[email]["completed_count"] += 1
                    else:
                        users_map[email]["pending_count"] += 1

                    users_map[email]["payments"].append({
                        "amount": amount,
                        "currency": currency,
                        "status": norm_status,
                        "purpose": purpose,
                        "gateway": gateway,
                        "order_id": order_id,
                        "payment_id": payment_id,
                        "created_at": created_at
                    })

                user_payments_list = list(users_map.values())
                user_payments_list.sort(key=lambda u: (u["total_paid_completed"], u["completed_count"]), reverse=True)
            except Exception as e:
                print(f"Error in user_payments_list query: {e}")

            return {
                "success": True,
                "kpis": {
                    "active_users_period": active_users,
                    "redeem_active_users_period": redeem_active_users,
                    "total_redeemed_users": total_redeemed,
                    "llm_requests_period": llm_requests,
                    "avg_requests_per_user": avg_reqs_per_user,
                    "failed_llm_requests": failed_llm_requests,
                    "failed_db_queries": failed_db_queries,
                    "avg_latency_ms": round(avg_latency, 1),
                    "total_paid_subscriptions": total_paid_subscriptions,
                    "total_payments_sum": total_payments_sum,
                    "total_completed_count": total_completed_count,
                    "total_pending_count": total_pending_count
                },
                "time_series": time_series,
                "requests_per_user": requests_per_user,
                "user_payments_list": user_payments_list
            }
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8050))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)

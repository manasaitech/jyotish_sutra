import os
import smtplib
from typing import Optional
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

def send_subscription_email(user_email: str, user_name: str, tier: str, amount: float, order_id: str, payment_id: str):
    """
    Sends a premium HTML order confirmation email to the user.
    Falls back to rich console logs if SMTP settings are missing from .env.
    """
    smtp_host = os.environ.get("SMTP_HOST")
    smtp_port = os.environ.get("SMTP_PORT")
    smtp_user = os.environ.get("SMTP_USER")
    smtp_pass = os.environ.get("SMTP_PASSWORD")
    if smtp_pass:
        smtp_pass = smtp_pass.replace(" ", "")
    smtp_from = os.environ.get("SMTP_FROM") or smtp_user or "jyotishasutra@gmail.com"

    subject = f"🌌 JyotishaSutra AI — Welcome to the {tier.upper()} Tier!"
    
    html_content = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <title>Order Confirmation</title>
        <style>
            body {{
                font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
                background-color: #FAF8F5;
                color: #2D2721;
                margin: 0;
                padding: 0;
            }}
            .container {{
                max-width: 600px;
                margin: 40px auto;
                background-color: #FFFFFF;
                border-radius: 24px;
                overflow: hidden;
                box-shadow: 0 8px 30px rgba(110, 101, 88, 0.1);
                border: 1px solid #E9DFC8;
            }}
            .header {{
                background: linear-gradient(135deg, #F5E6C8, #FAF8F3);
                padding: 40px 20px;
                text-align: center;
                border-bottom: 1px solid #E9DFC8;
            }}
            .header h1 {{
                margin: 0;
                font-size: 28px;
                color: #C89B3C;
                font-weight: 700;
            }}
            .content {{
                padding: 40px 30px;
                line-height: 1.6;
            }}
            .content h2 {{
                margin-top: 0;
                font-size: 20px;
                color: #6E6558;
            }}
            .invoice-table {{
                width: 100%;
                border-collapse: collapse;
                margin: 24px 0;
            }}
            .invoice-table td {{
                padding: 12px 0;
                border-bottom: 1px solid #FAF8F5;
                font-size: 14px;
            }}
            .invoice-table td.label {{
                color: #6E6558;
                font-weight: 600;
            }}
            .invoice-table td.value {{
                text-align: right;
                font-weight: 700;
                color: #2D2721;
            }}
            .total-row td {{
                border-top: 2px solid #E9DFC8;
                font-size: 16px !important;
                padding-top: 18px !important;
            }}
            .footer {{
                background-color: #FAF8F5;
                padding: 24px 30px;
                text-align: center;
                font-size: 12px;
                color: #6E6558;
                border-top: 1px solid #E9DFC8;
            }}
            .btn {{
                display: inline-block;
                background: linear-gradient(135deg, #C89B3C, #A77C2B);
                color: #FFFFFF !important;
                text-decoration: none;
                padding: 14px 28px;
                border-radius: 14px;
                font-weight: 700;
                margin-top: 20px;
                box-shadow: 0 4px 15px rgba(200, 155, 60, 0.25);
            }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <img src="https://jyotishasutraai.onrender.com/logo.png" alt="JyotishaSutra AI Logo" style="width: 60px; height: 60px; border-radius: 12px; margin-bottom: 12px; object-fit: contain;">
                <h1>JYOTISHASUTRA AI</h1>
                <p style="margin: 8px 0 0 0; color: #6E6558; font-weight: 500;"> Cosmic Upgrade Successful</p>
            </div>
            <div class="content">
                <h2>Namaste {user_name},</h2>
                <p>Your spiritual journey has ascended. Your subscription to the <strong>JyotishaSutra AI {tier.capitalize()} Plan</strong> is now active, unlocking premium Vedic chart features, Vimshottari timelines, and RAG-Gita guided AI chats.</p>
                
                <table class="invoice-table">
                    <tr>
                        <td class="label">Tier Upgraded</td>
                        <td class="value">{tier.capitalize()}</td>
                    </tr>
                    <tr>
                        <td class="label">Order ID</td>
                        <td class="value">{order_id}</td>
                    </tr>
                    <tr>
                        <td class="label">Payment ID</td>
                        <td class="value">{payment_id}</td>
                    </tr>
                    <tr class="total-row">
                        <td class="label" style="font-size: 16px; color: #C89B3C;">Amount Charged</td>
                        <td class="value" style="font-size: 16px; color: #C89B3C;">INR {amount:.2f}</td>
                    </tr>
                </table>

                <p>Please refresh your dashboard to access standard/pro features instantly. If you have any questions or require custom rectifications, do not hesitate to contact our team.</p>
                
                <div style="text-align: center;">
                    <a href="https://jyotishasutraai.onrender.com" class="btn">Go to Dashboard</a>
                </div>
            </div>
            <div class="footer">
                🔒 Secured transaction · Powered by Razorpay · Thank you for trusting JyotishaSutra AI
            </div>
        </div>
    </body>
    </html>
    """

    if smtp_host and smtp_port and smtp_user and smtp_pass:
        try:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = subject
            msg["From"] = smtp_from
            msg["To"] = user_email
            
            part = MIMEText(html_content, "html")
            msg.attach(part)
            
            # Use SSL/TLS based on port
            port = int(smtp_port)
            if port == 465:
                server = smtplib.SMTP_SSL(smtp_host, port, timeout=15)
            else:
                server = smtplib.SMTP(smtp_host, port, timeout=15)
                server.starttls()
                
            server.login(smtp_user, smtp_pass)
            server.sendmail(smtp_from, [user_email], msg.as_string())
            server.quit()
            print(f"[Email Service] Transactional receipt email successfully sent to {user_email}.")
        except Exception as smtp_err:
            print(f"[Email Service] SMTP connection failed to send mail: {smtp_err}")
    else:
        print("\n" + "="*80)
        print(f"[EMAIL MOCK - NO SMTP ENVIRONMENT FOUND]")
        print(f"TO: {user_email}")
        print(f"SUBJECT: {subject}")
        print(f"BODY:\n{html_content}")
        print("="*80 + "\n")


def _send_via_https_api(to_email: str, subject: str, html_content: str, default_from: str) -> Optional[tuple[bool, str | None]]:
    """Send transactional email over HTTPS port 443 (Resend or Brevo) so cloud hosts blocking SMTP succeed."""
    import requests as _req

    resend_key = (os.environ.get("RESEND_API_KEY") or "").strip()
    if resend_key:
        from_addr = (os.environ.get("RESEND_FROM") or os.environ.get("SMTP_FROM") or default_from).strip()
        try:
            r = _req.post(
                "https://api.resend.com/emails",
                headers={
                    "Authorization": f"Bearer {resend_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "from": from_addr,
                    "to": [to_email],
                    "subject": subject,
                    "html": html_content,
                },
                timeout=8,
            )
            if r.ok:
                print(f"[Email Service] Email successfully sent to {to_email} via Resend HTTPS API.")
                return True, None
            err = f"Resend HTTP {r.status_code}: {r.text[:200]}"
            print(f"[Email Service] Resend delivery failed for {to_email}: {err}")
            return False, err
        except Exception as exc:
            err = f"Resend error: {exc}"
            print(f"[Email Service] {err}")
            return False, err

    brevo_key = (os.environ.get("BREVO_API_KEY") or "").strip()
    if brevo_key:
        sender_email = (os.environ.get("BREVO_SENDER_EMAIL") or os.environ.get("SMTP_FROM") or os.environ.get("SMTP_USER") or default_from).strip()
        sender_name = (os.environ.get("BREVO_SENDER_NAME") or "JyotishaSutra AI").strip()
        try:
            r = _req.post(
                "https://api.brevo.com/v3/smtp/email",
                headers={
                    "api-key": brevo_key,
                    "Content-Type": "application/json",
                },
                json={
                    "sender": {"name": sender_name, "email": sender_email},
                    "to": [{"email": to_email}],
                    "subject": subject,
                    "htmlContent": html_content,
                },
                timeout=8,
            )
            if r.ok:
                print(f"[Email Service] Email successfully sent to {to_email} via Brevo HTTPS API.")
                return True, None
            err = f"Brevo HTTP {r.status_code}: {r.text[:200]}"
            print(f"[Email Service] Brevo delivery failed for {to_email}: {err}")
            return False, err
        except Exception as exc:
            err = f"Brevo error: {exc}"
            print(f"[Email Service] {err}")
            return False, err

    return None


def _send_single_email(to_email: str, subject: str, html_content: str) -> tuple[bool, str | None]:
    """Internal helper to dispatch an email via HTTPS API (port 443) or SMTP and report delivery outcome explicitly."""
    smtp_host = (os.environ.get("SMTP_HOST") or "").strip()
    smtp_port = str(os.environ.get("SMTP_PORT") or "465").strip()
    smtp_user = (os.environ.get("SMTP_USER") or "").strip()
    smtp_pass = (os.environ.get("SMTP_PASSWORD") or "").replace(" ", "").strip()
    smtp_from = (os.environ.get("SMTP_FROM") or smtp_user or "jyotishasutra@gmail.com").strip()

    https_res = _send_via_https_api(to_email, subject, html_content, smtp_from)
    if https_res is not None:
        return https_res

    if not (smtp_host and smtp_port and smtp_user and smtp_pass):
        msg = "SMTP email service is not configured on the server."
        print("\n" + "=" * 80)
        print(f"[EMAIL MOCK - NO SMTP SETTINGS FOUND IN ENV] ({msg})")
        print(f"TO: {to_email}")
        print(f"SUBJECT: {subject}")
        print(f"BODY:\n{html_content}")
        print("=" * 80 + "\n")
        return False, msg

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = smtp_from
    msg["To"] = to_email
    msg.attach(MIMEText(html_content, "html"))

    try:
        primary_port = int(smtp_port)
    except ValueError:
        primary_port = 465

    ports_to_try = [primary_port]
    if primary_port == 465:
        ports_to_try.append(587)
    elif primary_port == 587:
        ports_to_try.append(465)

    last_err = None
    for port in ports_to_try:
        try:
            if port == 465:
                server = smtplib.SMTP_SSL(smtp_host, port, timeout=6)
                server.ehlo()
            else:
                server = smtplib.SMTP(smtp_host, port, timeout=6)
                server.ehlo()
                server.starttls()
                server.ehlo()
            server.login(smtp_user, smtp_pass)
            server.sendmail(smtp_from, [to_email], msg.as_string())
            server.quit()
            print(f"[Email Service] Email successfully sent to {to_email} via {smtp_host}:{port}.")
            return True, None
        except Exception as err:
            last_err = f"{type(err).__name__}: {err}"
            print(f"[Email Service] Failed to send email to {to_email} via {smtp_host}:{port}: {last_err}")

    return False, last_err or "SMTP connection failed"


def send_consultation_emails(
    customer_name: str,
    customer_phone: str,
    customer_email: str,
    plan_tier: str,
    amount: float,
    booking_id: str,
    payment_id: str,
    order_id: str,
    topic: str,
    preferred_date: str,
    time_slot: str,
    question: str
):
    """
    Dispatches 2 emails upon successful Razorpay payment for Expert Consultation:
    1. Receipt & confirmation email to Customer.
    2. Booking alert to Guruji & Support (anmoldixit091@gmail.com).
    """
    admin_email = "anmoldixit091@gmail.com"
    plan_title = "Single Focused Query (10-15 Mins)" if plan_tier == 'single' else "Comprehensive Life Guidance (40-60 Mins)"

    # 1. Customer Email HTML
    customer_html = f"""
    <!DOCTYPE html>
    <html>
    <body style="font-family: Arial, sans-serif; background-color: #FAF8F3; padding: 20px; color: #2D2721;">
        <div style="max-width: 600px; margin: 0 auto; background: #FFFDF9; border: 2px solid #E9DFC8; border-radius: 20px; overflow: hidden;">
            <div style="background: linear-gradient(135deg, #7C4D32, #897365); color: #FFF; padding: 25px; text-align: center;">
                <img src="https://jyotishasutraai.onrender.com/logo.png" alt="JyotishaSutra AI Logo" style="width: 48px; height: 48px; border-radius: 10px; margin-bottom: 10px; object-fit: contain;">
                <h1 style="margin: 0; font-size: 24px;">JyotishaSutra AI</h1>
                <p style="margin: 5px 0 0 0; color: #F5E6C8; font-weight: bold;">Appointment Request Confirmed</p>
            </div>
            <div style="padding: 25px; line-height: 1.6;">
                <h2 style="color: #7C4D32;">Namaste {customer_name},</h2>
                <p>Thank you for booking a 1-on-1 expert consultation with <strong>Mr. Sanoj Kumar (Guruji)</strong>, DRDO Scientist & Vedic Astrology Master.</p>
                <div style="background: #FDF9F0; border: 1px solid #E9DFC8; border-radius: 12px; padding: 15px; margin: 20px 0;">
                    <p>📋 <strong>Booking Ref:</strong> <span style="font-family: monospace; font-size: 16px; color: #897365;">{booking_id}</span></p>
                    <p>💳 <strong>Payment ID:</strong> {payment_id}</p>
                    <p>✨ <strong>Consultation Plan:</strong> INR {amount:.2f} ({plan_title})</p>
                    <p>🎯 <strong>Topic:</strong> {topic}</p>
                    <p>📅 <strong>Requested Date/Slot:</strong> {preferred_date} ({time_slot})</p>
                </div>
                <p>Our team will contact you on WhatsApp/Phone (<strong>{customer_phone}</strong>) shortly to confirm your exact appointment schedule.</p>
            </div>
        </div>
    </body>
    </html>
    """

    # 2. Guruji / Admin Alert Email HTML
    admin_html = f"""
    <!DOCTYPE html>
    <html>
    <body style="font-family: Arial, sans-serif; background-color: #F4F4F5; padding: 20px; color: #18181B;">
        <div style="max-width: 600px; margin: 0 auto; background: #FFFFFF; border: 2px solid #D4D4D8; border-radius: 20px; overflow: hidden;">
            <div style="background: #18181B; color: #FFFFFF; padding: 25px; text-align: center;">
                <h2 style="margin: 0;">🙏 NEW EXPERT CONSULTATION BOOKING</h2>
                <p style="margin: 5px 0 0 0; color: #E4E4E7;">Ref ID: {booking_id}</p>
            </div>
            <div style="padding: 25px; line-height: 1.6;">
                <p style="font-size: 16px;"><strong>Guruji & Team,</strong> a new seeker has completed payment for a consultation:</p>
                <table style="width: 100%; border-collapse: collapse; margin: 15px 0;">
                    <tr><td style="padding: 8px 0; border-bottom: 1px solid #E4E4E7;"><strong>Seeker Name:</strong></td><td>{customer_name}</td></tr>
                    <tr><td style="padding: 8px 0; border-bottom: 1px solid #E4E4E7;"><strong>Phone / WhatsApp:</strong></td><td>{customer_phone}</td></tr>
                    <tr><td style="padding: 8px 0; border-bottom: 1px solid #E4E4E7;"><strong>Email:</strong></td><td>{customer_email}</td></tr>
                    <tr><td style="padding: 8px 0; border-bottom: 1px solid #E4E4E7;"><strong>Plan:</strong></td><td>INR {amount:.2f} ({plan_title})</td></tr>
                    <tr><td style="padding: 8px 0; border-bottom: 1px solid #E4E4E7;"><strong>Category / Topic:</strong></td><td>{topic}</td></tr>
                    <tr><td style="padding: 8px 0; border-bottom: 1px solid #E4E4E7;"><strong>Date & Time Slot:</strong></td><td>{preferred_date} ({time_slot})</td></tr>
                    <tr><td style="padding: 8px 0; border-bottom: 1px solid #E4E4E7;"><strong>Payment ID:</strong></td><td>{payment_id}</td></tr>
                    <tr><td style="padding: 8px 0; border-bottom: 1px solid #E4E4E7;"><strong>Order ID:</strong></td><td>{order_id}</td></tr>
                    <tr><td style="padding: 8px 0;"><strong>Seeker Notes / Question:</strong></td><td>{question or "N/A"}</td></tr>
                </table>
            </div>
        </div>
    </body>
    </html>
    """

    # Send email to Customer if valid email provided
    if customer_email and "@" in customer_email and not customer_email.endswith("@consultation.jyotishasutra.ai"):
        _send_single_email(customer_email, f"🌌 JyotishaSutra AI — Consultation Confirmed ({booking_id})", customer_html)

    # Send alert email to Guruji & Support (anmoldixit091@gmail.com)
    _send_single_email(admin_email, f"🙏 New Consultation Paid (₹{amount}) — {customer_name} ({booking_id})", admin_html)


def send_webinar_email(
    customer_name: str,
    customer_email: str,
    customer_phone: str,
    ticket_number: str,
    payment_id: str = "N/A",
    order_id: str = "N/A",
    amount: float = 1.0
):
    """Sends a premium webinar pass & payment invoice receipt email to attendee and alert to admin."""
    admin_email = os.environ.get("ADMIN_EMAIL", "anmoldixit091@gmail.com")
    meet_link = "https://meet.google.com/nqt-djfb-qxm"
    
    html_content = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <title>Webinar Pass & Payment Invoice</title>
        <style>
            body {{
                font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
                background-color: #FAF8F5;
                color: #2D2721;
                margin: 0;
                padding: 0;
            }}
            .container {{
                max-width: 600px;
                margin: 40px auto;
                background-color: #FFFFFF;
                border-radius: 24px;
                overflow: hidden;
                box-shadow: 0 8px 30px rgba(110, 101, 88, 0.1);
                border: 1px solid #E9DFC8;
            }}
            .header {{
                background: linear-gradient(135deg, #F5E6C8, #FAF8F3);
                padding: 40px 20px;
                text-align: center;
                border-bottom: 1px solid #E9DFC8;
            }}
            .header h1 {{
                margin: 0;
                font-size: 28px;
                color: #C89B3C;
                font-weight: 700;
            }}
            .pass-badge {{
                display: inline-block;
                background-color: rgba(200, 155, 60, 0.12);
                border: 1px solid rgba(200, 155, 60, 0.35);
                color: #A77C2B;
                padding: 4px 14px;
                border-radius: 20px;
                font-size: 11px;
                font-weight: 700;
                text-transform: uppercase;
                letter-spacing: 1.5px;
                margin-top: 8px;
            }}
            .content {{
                padding: 40px 30px;
                line-height: 1.6;
            }}
            .content h2 {{
                margin-top: 0;
                font-size: 20px;
                color: #6E6558;
            }}
            .ticket-card {{
                background: linear-gradient(135deg, #FDF9F0, #FAF4E6);
                border: 2px dashed #C89B3C;
                border-radius: 16px;
                padding: 20px;
                margin: 24px 0;
            }}
            .ticket-code {{
                font-family: 'Courier New', Courier, monospace;
                font-size: 18px;
                font-weight: bold;
                color: #C89B3C;
                background: #FFFFFF;
                padding: 4px 12px;
                border-radius: 8px;
                border: 1px solid #E9DFC8;
                display: inline-block;
            }}
            .invoice-table {{
                width: 100%;
                border-collapse: collapse;
                margin: 24px 0;
                font-size: 14px;
            }}
            .invoice-table td {{
                padding: 12px 0;
                border-bottom: 1px solid #FAF8F5;
            }}
            .invoice-table td.label {{
                color: #6E6558;
                font-weight: 600;
            }}
            .invoice-table td.value {{
                text-align: right;
                font-weight: 700;
                color: #2D2721;
            }}
            .total-row td {{
                border-top: 2px solid #E9DFC8;
                font-size: 16px !important;
                padding-top: 18px !important;
            }}
            .status-paid {{
                color: #059669;
                background-color: #ECFDF5;
                border: 1px solid #A7F3D0;
                padding: 2px 8px;
                border-radius: 6px;
                font-size: 12px;
                font-weight: 700;
            }}
            .btn {{
                display: inline-block;
                background: linear-gradient(135deg, #C89B3C, #A77C2B);
                color: #FFFFFF !important;
                text-decoration: none;
                padding: 14px 28px;
                border-radius: 14px;
                font-weight: 700;
                margin-top: 20px;
                box-shadow: 0 4px 15px rgba(200, 155, 60, 0.25);
            }}
            .footer {{
                background-color: #FAF8F5;
                padding: 24px 30px;
                text-align: center;
                font-size: 12px;
                color: #6E6558;
                border-top: 1px solid #E9DFC8;
            }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <img src="https://jyotishasutraai.onrender.com/logo.png" alt="JyotishaSutra AI Logo" style="width: 60px; height: 60px; border-radius: 12px; margin-bottom: 12px; object-fit: contain;">
                <h1>JYOTISHASUTRA AI</h1>
                <div class="pass-badge">Official Webinar Pass &amp; Payment Invoice</div>
            </div>
            
            <div class="content">
                <h2>Namaste {customer_name},</h2>
                <p>Thank you for registering for the <strong>Vedic Astrology Masterclass Live Webinar</strong>. Your payment has been processed successfully.</p>
                
                <!-- Official Digital Pass Box -->
                <div class="ticket-card">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                        <span style="font-size: 13px; font-weight: bold; color: #6E6558; text-transform: uppercase;">Pass Code</span>
                        <span class="ticket-code">{ticket_number}</span>
                    </div>
                    <table style="width: 100%; font-size: 13px; color: #2D2721; margin-top: 10px;">
                        <tr>
                            <td style="padding: 4px 0;"><strong>Event:</strong> Vedic Astrology Masterclass</td>
                        </tr>
                        <tr>
                            <td style="padding: 4px 0;"><strong>Date &amp; Time:</strong> Sunday, Sept 6, 2026 (11:00 AM - 1:00 PM IST)</td>
                        </tr>
                        <tr>
                            <td style="padding: 4px 0;"><strong>Join Link:</strong> <a href="{meet_link}" style="color: #C89B3C; font-weight: bold;">{meet_link}</a></td>
                        </tr>
                    </table>
                </div>

                <!-- Tax / Payment Invoice Breakdown -->
                <h3 style="font-size: 15px; color: #6E6558; margin-top: 25px; margin-bottom: 10px; text-transform: uppercase; letter-spacing: 0.5px;">Payment &amp; Billing Invoice</h3>
                <table class="invoice-table">
                    <tr>
                        <td class="label">Attendee Name</td>
                        <td class="value">{customer_name}</td>
                    </tr>
                    <tr>
                        <td class="label">Email Address</td>
                        <td class="value">{customer_email}</td>
                    </tr>
                    <tr>
                        <td class="label">Phone / WhatsApp</td>
                        <td class="value">{customer_phone}</td>
                    </tr>
                    <tr>
                        <td class="label">Razorpay Order ID</td>
                        <td class="value" style="font-family: monospace;">{order_id}</td>
                    </tr>
                    <tr>
                        <td class="label">Razorpay Payment ID</td>
                        <td class="value" style="font-family: monospace;">{payment_id}</td>
                    </tr>
                    <tr>
                        <td class="label">Payment Status</td>
                        <td class="value"><span class="status-paid">PAID</span></td>
                    </tr>
                    <tr class="total-row">
                        <td class="label" style="font-size: 15px; color: #C89B3C;">Total Amount Charged</td>
                        <td class="value" style="font-size: 16px; color: #C89B3C;">INR {amount:.2f}</td>
                    </tr>
                </table>

                <div style="text-align: center; margin-top: 25px;">
                    <a href="{meet_link}" class="btn">Join Google Meet Room</a>
                </div>
            </div>
            
            <div class="footer">
                🔒 Secured transaction · Powered by Razorpay · Thank you for choosing JyotishaSutra AI
            </div>
        </div>
    </body>
    </html>
    """
    
    if customer_email and "@" in customer_email:
        _send_single_email(customer_email, f"Your Webinar Pass ({ticket_number}) - Vedic Astrology Masterclass", html_content)
    
    _send_single_email(admin_email, f"New Webinar Registration (INR {amount:.2f}) - {customer_name} ({ticket_number})", html_content)


def send_year2027_direct_link_email(
    to_email: str,
    user_name: str,
    direct_url: str,
    amount: float,
    order_id: str,
    payment_id: str,
):
    """Send direct permanent link for accessing & downloading the guest's Know Your Year 2027 report."""
    safe_email = (to_email or "").strip()
    if not safe_email or "@" not in safe_email or safe_email.lower().endswith("@razorpay.com"):
        return False, "No valid customer email provided."

    safe_name = (user_name or "Seeker").strip()
    subject = "Your 2027 Annual Horoscope Report & Direct Link — JyotishaSutra AI"
    html_content = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <title>Know Your Year 2027 Access</title>
        <style>
            body {{
                font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
                background-color: #FFFDF7;
                color: #0F172A;
                margin: 0;
                padding: 0;
            }}
            .container {{
                max-width: 580px;
                margin: 32px auto;
                background-color: #FFFFFF;
                border-radius: 24px;
                overflow: hidden;
                box-shadow: 0 8px 30px rgba(37, 99, 235, 0.1);
                border: 1px solid #D6E4F7;
            }}
            .header {{
                background: linear-gradient(135deg, #EFF6FF, #DBEAFE);
                padding: 32px 24px;
                text-align: center;
                border-bottom: 1px solid #D6E4F7;
            }}
            .header h1 {{
                margin: 0;
                font-size: 24px;
                color: #1D4ED8;
                font-weight: 800;
            }}
            .content {{
                padding: 32px 28px;
                line-height: 1.6;
            }}
            .btn {{
                display: inline-block;
                background-color: #2563EB;
                color: #FFFFFF !important;
                text-decoration: none;
                padding: 14px 28px;
                border-radius: 9999px;
                font-weight: 700;
                font-size: 14px;
                margin: 18px 0;
            }}
            .link-box {{
                background-color: #F8FAFC;
                border: 1px dashed #CBD5E1;
                border-radius: 12px;
                padding: 12px 14px;
                word-break: break-all;
                font-size: 12px;
                color: #1D4ED8;
            }}
            .invoice-table {{
                width: 100%;
                border-collapse: collapse;
                margin-top: 20px;
                font-size: 13px;
            }}
            .invoice-table td {{
                padding: 8px 0;
                border-bottom: 1px solid #F1F5F9;
            }}
            .invoice-table td.label {{
                color: #475569;
                font-weight: 600;
            }}
            .invoice-table td.value {{
                text-align: right;
                font-weight: 700;
                color: #0F172A;
            }}
            .footer {{
                background-color: #F8FAFC;
                padding: 18px 24px;
                text-align: center;
                font-size: 12px;
                color: #64748B;
                border-top: 1px solid #E2E8F0;
            }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <img src="https://jyotishasutra.com/logo-blue.png" alt="JyotishaSutra AI" style="width: 52px; height: 52px; border-radius: 12px; margin-bottom: 10px; object-fit: contain;">
                <h1>Know Your Year · 2027</h1>
                <p style="margin: 6px 0 0 0; color: #334155; font-size: 13px; font-weight: 600;">Direct Permanent Report Link (No Login Required)</p>
            </div>
            <div class="content">
                <h2 style="margin-top: 0; font-size: 19px;">Namaste {safe_name},</h2>
                <p>Thank you for unlocking your personalized <strong>2027 Vedic Forecast & 8-Page PDF</strong>. Save this email — you can click the button below anytime from any phone or computer to view your interactive Story Cards and download your PDF without signing in.</p>

                <div style="text-align: center;">
                    <a href="{direct_url}" class="btn">Open My 2027 Report & PDF &rarr;</a>
                </div>

                <p style="font-size: 12px; color: #475569; margin-bottom: 6px;">Or copy this direct link:</p>
                <div class="link-box">{direct_url}</div>

                <table class="invoice-table">
                    <tr>
                        <td class="label">Order ID</td>
                        <td class="value" style="font-family: monospace;">{order_id}</td>
                    </tr>
                    <tr>
                        <td class="label">Payment ID</td>
                        <td class="value" style="font-family: monospace;">{payment_id}</td>
                    </tr>
                    <tr>
                        <td class="label">Amount Paid</td>
                        <td class="value">INR {amount:.2f}</td>
                    </tr>
                </table>
            </div>
            <div class="footer">
                Secured by Razorpay · JyotishaSutra AI
            </div>
        </div>
    </body>
    </html>
    """
    return _send_single_email(safe_email, subject, html_content)


def send_login_otp_email(to_email: str, otp_code: str, purpose: str = "login") -> tuple[bool, str | None]:
    """Send a 6-digit email verification OTP for JyotishaSutra AI login or sign up."""
    safe_email = (to_email or "").strip()
    if not safe_email or "@" not in safe_email:
        return False, "Invalid recipient email address."

    if purpose == "signup":
        action_label = "verify your email and complete your JyotishaSutra AI sign up"
    elif purpose == "set_password":
        action_label = "verify your email & set your password"
    elif purpose == "reset_password":
        action_label = "verify your email and reset your password"
    else:
        action_label = "sign in to JyotishaSutra AI"
    subject = f"{otp_code} is your JyotishaSutra AI verification code"
    html_content = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <title>Email Verification OTP</title>
        <style>
            body {{
                font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
                background-color: #FFFDF7;
                color: #0F172A;
                margin: 0;
                padding: 0;
            }}
            .container {{
                max-width: 520px;
                margin: 32px auto;
                background-color: #FFFFFF;
                border-radius: 24px;
                overflow: hidden;
                box-shadow: 0 8px 30px rgba(37, 99, 235, 0.08);
                border: 1px solid #D6E4F7;
            }}
            .header {{
                background: linear-gradient(135deg, #EFF6FF, #DBEAFE);
                padding: 28px 24px;
                text-align: center;
                border-bottom: 1px solid #D6E4F7;
            }}
            .header h1 {{
                margin: 0;
                font-size: 22px;
                color: #1D4ED8;
                font-weight: 800;
            }}
            .content {{
                padding: 30px 26px;
                line-height: 1.6;
                text-align: center;
            }}
            .otp-box {{
                display: inline-block;
                margin: 18px 0;
                padding: 14px 28px;
                border-radius: 16px;
                background-color: #EFF6FF;
                border: 2px dashed #2563EB;
                font-family: 'Courier New', Courier, monospace;
                font-size: 30px;
                font-weight: 800;
                letter-spacing: 8px;
                color: #1D4ED8;
            }}
            .footer {{
                background-color: #F8FAFC;
                padding: 16px 24px;
                text-align: center;
                font-size: 12px;
                color: #64748B;
                border-top: 1px solid #E2E8F0;
            }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <img src="https://jyotishasutra.com/logo-blue.png" alt="JyotishaSutra AI" style="width: 48px; height: 48px; border-radius: 12px; margin-bottom: 10px; object-fit: contain;">
                <h1>JyotishaSutra AI Verification</h1>
            </div>
            <div class="content">
                <p style="margin-top: 0; font-size: 15px; color: #334155;">
                    Use the one-time verification code below to {action_label}:
                </p>
                <div class="otp-box">{otp_code}</div>
                <p style="font-size: 12px; color: #64748B; margin-bottom: 0;">
                    This code expires in <strong>10 minutes</strong>. Do not share it with anyone.
                </p>
            </div>
            <div class="footer">
                If you did not request this code, you can safely ignore this email.
            </div>
        </div>
    </body>
    </html>
    """
    return _send_single_email(safe_email, subject, html_content)



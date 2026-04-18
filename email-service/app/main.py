import uuid
import logging
from datetime import datetime, timedelta, timezone
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

import aiosmtplib
from fastapi import FastAPI, HTTPException, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text

from .config import settings
from .database import get_db

logger = logging.getLogger(__name__)
app = FastAPI(title="Email Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


# ── Helpers ───────────────────────────────────────────────────────────────────

def _verification_html(name: str, link: str) -> str:
    return f"""<!DOCTYPE html>
<html><body style="font-family:sans-serif;background:#f8f9fb;padding:40px 0">
<div style="max-width:480px;margin:0 auto;background:#fff;border-radius:16px;padding:40px;
            box-shadow:0 2px 12px rgba(0,0,0,.06)">
  <h2 style="margin:0 0 8px;color:#1a1d23">Добро пожаловать в GrowinAI!</h2>
  <p style="color:#6b7280;font-size:15px;line-height:1.6">
    Привет{', ' + name if name else ''}! Подтвердите ваш email, чтобы начать создавать курсы.
  </p>
  <a href="{link}"
     style="display:inline-block;margin:24px 0;padding:14px 32px;background:#6C7FD8;
            color:#fff;text-decoration:none;border-radius:12px;font-weight:600;font-size:15px">
    Подтвердить email
  </a>
  <p style="color:#9ca3af;font-size:13px">
    Если вы не регистрировались на GrowinAI, просто проигнорируйте это письмо.
  </p>
  <p style="color:#d1d5db;font-size:11px;margin-top:32px;border-top:1px solid #f3f4f6;padding-top:16px">
    Ссылка действительна {settings.verification_token_hours} часов.
  </p>
</div>
</body></html>"""


async def _send_email(to: str, subject: str, html: str):
    msg = MIMEMultipart("alternative")
    msg["From"] = f"{settings.mail_from_name} <{settings.mail_from}>"
    msg["To"] = to
    msg["Subject"] = subject
    msg.attach(MIMEText(html, "html"))

    try:
        await aiosmtplib.send(
            msg,
            hostname=settings.smtp_host,
            port=settings.smtp_port,
            username=settings.smtp_user or None,
            password=settings.smtp_password or None,
            use_tls=settings.smtp_use_tls,
        )
        logger.info(f"Email sent to {to}")
    except Exception as e:
        logger.error(f"Failed to send email to {to}: {e}")
        raise HTTPException(502, f"Email delivery failed: {e}")


# ── Endpoints ─────────────────────────────────────────────────────────────────

class SendVerificationRequest(BaseModel):
    user_id: str
    email: str
    name: str | None = None


@app.post("/api/email/send-verification")
async def send_verification(req: SendVerificationRequest, db: AsyncSession = Depends(get_db)):
    """Called by auth-service after registration to send verification email."""
    # Delete old tokens for this user
    await db.execute(
        text("DELETE FROM email_verification_tokens WHERE user_id = :uid"),
        {"uid": req.user_id},
    )

    token = str(uuid.uuid4())
    expires = datetime.now(timezone.utc) + timedelta(hours=settings.verification_token_hours)

    await db.execute(
        text("""INSERT INTO email_verification_tokens (user_id, token, expires_at)
                VALUES (:uid, :token, :exp)"""),
        {"uid": req.user_id, "token": token, "exp": expires},
    )
    await db.commit()

    link = f"{settings.frontend_url}/auth?verify={token}"
    html = _verification_html(req.name, link)
    await _send_email(req.email, "Подтвердите email — GrowinAI", html)

    return {"status": "sent"}


@app.get("/api/email/verify/{token}")
async def verify_email(token: str, db: AsyncSession = Depends(get_db)):
    """Verifies the token and marks the user's email as verified."""
    result = await db.execute(
        text("SELECT * FROM email_verification_tokens WHERE token = :t"),
        {"t": token},
    )
    row = result.fetchone()
    if not row:
        raise HTTPException(400, "Недействительная ссылка для подтверждения")

    if row.expires_at.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
        await db.execute(text("DELETE FROM email_verification_tokens WHERE id = :id"), {"id": row.id})
        await db.commit()
        raise HTTPException(400, "Срок действия ссылки истёк. Запросите повторную отправку.")

    # Mark user as verified
    await db.execute(
        text("UPDATE users SET email_verified = TRUE WHERE id = :uid"),
        {"uid": row.user_id},
    )
    # Clean up tokens
    await db.execute(
        text("DELETE FROM email_verification_tokens WHERE user_id = :uid"),
        {"uid": row.user_id},
    )
    await db.commit()

    return {"status": "verified", "user_id": str(row.user_id)}


class ResendRequest(BaseModel):
    email: str


@app.post("/api/email/resend-verification")
async def resend_verification(req: ResendRequest, db: AsyncSession = Depends(get_db)):
    """Resend verification email for an unverified user."""
    result = await db.execute(
        text("SELECT id, name, email_verified FROM users WHERE email = :e"),
        {"e": req.email},
    )
    user = result.fetchone()
    if not user:
        raise HTTPException(404, "Пользователь не найден")
    if user.email_verified:
        return {"status": "already_verified"}

    # Reuse send_verification logic
    return await send_verification(
        SendVerificationRequest(user_id=str(user.id), email=req.email, name=user.name),
        db,
    )


@app.get("/health")
async def health():
    return {"status": "UP", "service": "email-service"}

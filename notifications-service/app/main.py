import uuid
import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text
from typing import List, Optional

import redis.asyncio as aioredis

from .config import settings
from .database import get_db

logger = logging.getLogger(__name__)

# ── Redis pub/sub consumer ────────────────────────────────────────────────────

_redis: Optional[aioredis.Redis] = None
_pubsub_task: Optional[asyncio.Task] = None


async def _handle_notification_event(message: dict):
    """Process notification events from Redis pub/sub."""
    import json
    try:
        data = json.loads(message["data"])
        user_id = data["user_id"]
        title = data["title"]
        body = data.get("message", "")
        ntype = data.get("type", "info")

        from .database import AsyncSessionLocal
        async with AsyncSessionLocal() as db:
            await db.execute(
                text("""INSERT INTO notifications (user_id, type, title, message)
                        VALUES (:uid, :t, :title, :msg)"""),
                {"uid": user_id, "t": ntype, "title": title, "msg": body},
            )
            await db.commit()
        logger.info(f"Notification created for user {user_id}: {title}")
    except Exception as e:
        logger.error(f"Failed to handle notification event: {e}")


async def _pubsub_listener():
    """Background task: listen to Redis 'notifications' channel."""
    global _redis
    try:
        _redis = aioredis.from_url(settings.redis_url, decode_responses=True)
        pubsub = _redis.pubsub()
        await pubsub.subscribe("notifications")
        logger.info("Subscribed to Redis 'notifications' channel")
        async for message in pubsub.listen():
            if message["type"] == "message":
                await _handle_notification_event(message)
    except asyncio.CancelledError:
        logger.info("Pub/sub listener cancelled")
    except Exception as e:
        logger.error(f"Pub/sub listener error: {e}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _pubsub_task
    _pubsub_task = asyncio.create_task(_pubsub_listener())
    yield
    if _pubsub_task:
        _pubsub_task.cancel()
    if _redis:
        await _redis.close()


app = FastAPI(title="Notifications Service", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


def get_user_id(x_user_id: str = Header(...)) -> str:
    return x_user_id


# ── CRUD ──────────────────────────────────────────────────────────────────────

@app.get("/api/notifications")
async def list_notifications(limit: int = 50, db: AsyncSession = Depends(get_db),
                              user_id: str = Depends(get_user_id)):
    result = await db.execute(
        text("""SELECT id, type, title, message, read, created_at
                FROM notifications WHERE user_id = :uid
                ORDER BY created_at DESC LIMIT :lim"""),
        {"uid": user_id, "lim": limit},
    )
    return [
        {"id": str(r.id), "type": r.type, "title": r.title, "message": r.message,
         "read": r.read, "created_at": r.created_at}
        for r in result.fetchall()
    ]


@app.put("/api/notifications/{notif_id}/read")
async def mark_read(notif_id: str, db: AsyncSession = Depends(get_db),
                    user_id: str = Depends(get_user_id)):
    await db.execute(
        text("UPDATE notifications SET read = TRUE WHERE id = :id AND user_id = :uid"),
        {"id": notif_id, "uid": user_id},
    )
    await db.commit()
    return {"status": "ok"}


@app.put("/api/notifications/read-all")
async def mark_all_read(db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    await db.execute(
        text("UPDATE notifications SET read = TRUE WHERE user_id = :uid AND read = FALSE"),
        {"uid": user_id},
    )
    await db.commit()
    return {"status": "ok"}


@app.delete("/api/notifications/{notif_id}", status_code=204)
async def delete_notification(notif_id: str, db: AsyncSession = Depends(get_db),
                               user_id: str = Depends(get_user_id)):
    await db.execute(
        text("DELETE FROM notifications WHERE id = :id AND user_id = :uid"),
        {"id": notif_id, "uid": user_id},
    )
    await db.commit()


class CreateNotificationRequest(BaseModel):
    user_id: str
    type: str = "info"
    title: str
    message: str = ""


@app.post("/api/notifications", status_code=201)
async def create_notification(req: CreateNotificationRequest, db: AsyncSession = Depends(get_db)):
    """Internal endpoint: other services call this to create notifications."""
    nid = str(uuid.uuid4())
    await db.execute(
        text("""INSERT INTO notifications (id, user_id, type, title, message)
                VALUES (:id, :uid, :t, :title, :msg)"""),
        {"id": nid, "uid": req.user_id, "t": req.type, "title": req.title, "msg": req.message},
    )
    await db.commit()
    return {"id": nid}


@app.get("/health")
async def health():
    return {"status": "UP", "service": "notifications-service"}

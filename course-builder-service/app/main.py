import uuid
import asyncio
import logging
from fastapi import FastAPI, HTTPException, Depends, Header, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text
from typing import List, Optional
from datetime import datetime
import httpx
import json

from .config import settings
from .database import get_db
from .llm import generate_course

logger = logging.getLogger(__name__)
app = FastAPI(title="Course Builder Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


class CreateCourseRequest(BaseModel):
    topic: str
    source_ids: Optional[List[str]] = None
    top_k: int = 15
    direction_id: Optional[str] = None
    tone_id: str = "normal"


class CourseOut(BaseModel):
    id: str
    user_id: str
    title: str
    topic: str
    content: Optional[dict] = None
    status: str
    created_at: datetime


def get_user_id(x_user_id: str = Header(...)) -> str:
    return x_user_id


def get_user_role(x_user_role: str = Header(default="USER")) -> str:
    return x_user_role


def require_admin(role: str = Depends(get_user_role)):
    if role != "ADMIN":
        raise HTTPException(status_code=403, detail="Admin access required")


async def _build_course(course_id: str, topic: str, source_ids: Optional[List[str]],
                        top_k: int, db_url: str, tone_id: str):
    from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker
    engine = create_async_engine(db_url)
    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async with session_factory() as db:
        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                resp = await client.post(
                    f"{settings.retrieval_service_url}/api/search",
                    json={"query": topic, "source_ids": source_ids, "top_k": top_k},
                )
                resp.raise_for_status()
                chunks = [r["content"] for r in resp.json()["results"]]

            loop = asyncio.get_event_loop()
            course_data = await loop.run_in_executor(
                None, generate_course, topic, chunks, course_id, db_url, tone_id
            )

            await db.execute(
                text("UPDATE courses SET status='ready', content=:c, title=:t, updated_at=NOW() WHERE id=:id"),
                {"c": json.dumps(course_data), "t": course_data.get("title", topic), "id": course_id},
            )
        except Exception as e:
            logger.error(f"Course generation failed: {e}")
            await db.execute(
                text("UPDATE courses SET status='error', error_message=:e, updated_at=NOW() WHERE id=:id"),
                {"e": str(e), "id": course_id},
            )
        await db.commit()
    await engine.dispose()


# ── Directions & Tones (for users) ────────────────────────────────────────────

@app.get("/api/directions")
async def list_directions(db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    result = await db.execute(text("SELECT * FROM course_directions ORDER BY id"))
    return [{"id": r.id, "title": r.title, "description": r.description, "icon": r.icon}
            for r in result.fetchall()]


@app.get("/api/tones")
async def list_tones(db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    result = await db.execute(text("SELECT id, title, description FROM llm_tones ORDER BY temperature DESC"))
    return [{"id": r.id, "title": r.title, "description": r.description}
            for r in result.fetchall()]


# ── Courses ────────────────────────────────────────────────────────────────────

@app.post("/api/courses", response_model=CourseOut, status_code=202)
async def create_course(
    req: CreateCourseRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    user_id: str = Depends(get_user_id),
):
    course_id = str(uuid.uuid4())
    await db.execute(
        text("""
            INSERT INTO courses (id, user_id, title, topic, status)
            VALUES (:id, :uid, :title, :topic, 'generating')
        """),
        {"id": course_id, "uid": user_id, "title": req.topic, "topic": req.topic},
    )
    if req.source_ids:
        for sid in req.source_ids:
            await db.execute(
                text("INSERT INTO course_sources (course_id, source_id) VALUES (:cid, :sid) ON CONFLICT DO NOTHING"),
                {"cid": course_id, "sid": sid},
            )
    await db.commit()

    background_tasks.add_task(
        _build_course, course_id, req.topic, req.source_ids, req.top_k,
        settings.database_url, req.tone_id
    )

    result = await db.execute(text("SELECT * FROM courses WHERE id=:id"), {"id": course_id})
    row = result.fetchone()
    return CourseOut(id=str(row.id), user_id=str(row.user_id), title=row.title,
                     topic=row.topic, status=row.status, created_at=row.created_at)


@app.get("/api/courses", response_model=List[CourseOut])
async def list_courses(db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    result = await db.execute(
        text("SELECT * FROM courses WHERE user_id=:uid ORDER BY created_at DESC"),
        {"uid": user_id},
    )
    return [
        CourseOut(id=str(r.id), user_id=str(r.user_id), title=r.title, topic=r.topic,
                  content=r.content, status=r.status, created_at=r.created_at)
        for r in result.fetchall()
    ]


@app.get("/api/courses/{course_id}", response_model=CourseOut)
async def get_course(course_id: str, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    result = await db.execute(
        text("SELECT * FROM courses WHERE id=:id AND user_id=:uid"),
        {"id": course_id, "uid": user_id},
    )
    row = result.fetchone()
    if not row:
        raise HTTPException(404, "Course not found")
    return CourseOut(id=str(row.id), user_id=str(row.user_id), title=row.title,
                     topic=row.topic, content=row.content, status=row.status, created_at=row.created_at)


@app.delete("/api/courses/{course_id}", status_code=204)
async def delete_course(course_id: str, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    result = await db.execute(
        text("SELECT id FROM courses WHERE id=:id AND user_id=:uid"),
        {"id": course_id, "uid": user_id},
    )
    if not result.fetchone():
        raise HTTPException(404, "Course not found")
    await db.execute(text("DELETE FROM courses WHERE id=:id"), {"id": course_id})
    await db.commit()


# ── Admin: Prompts ─────────────────────────────────────────────────────────────

class PromptUpdate(BaseModel):
    system_prompt: str
    user_prompt_template: str


@app.get("/api/admin/prompts/{name}", dependencies=[Depends(require_admin)])
async def get_prompt(name: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(text("SELECT * FROM prompts WHERE name=:n"), {"n": name})
    row = result.fetchone()
    if not row:
        raise HTTPException(404, "Prompt not found")
    return {"name": row.name, "system_prompt": row.system_prompt,
            "user_prompt_template": row.user_prompt_template, "updated_at": row.updated_at}


@app.put("/api/admin/prompts/{name}", dependencies=[Depends(require_admin)])
async def update_prompt(name: str, body: PromptUpdate, db: AsyncSession = Depends(get_db)):
    await db.execute(
        text("""INSERT INTO prompts (name, system_prompt, user_prompt_template, updated_at)
                VALUES (:n, :sp, :up, NOW())
                ON CONFLICT (name) DO UPDATE
                SET system_prompt=EXCLUDED.system_prompt,
                    user_prompt_template=EXCLUDED.user_prompt_template,
                    updated_at=NOW()"""),
        {"n": name, "sp": body.system_prompt, "up": body.user_prompt_template},
    )
    await db.commit()
    return {"status": "ok"}


# ── Admin: LLM Logs ────────────────────────────────────────────────────────────

@app.get("/api/admin/llm-logs", dependencies=[Depends(require_admin)])
async def list_llm_logs(limit: int = 50, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        text("""SELECT l.id, l.course_id, c.title as course_title, l.model,
                       l.system_prompt, l.user_prompt, l.response,
                       l.tokens_prompt, l.tokens_completion, l.duration_ms, l.error, l.created_at
                FROM llm_logs l
                LEFT JOIN courses c ON c.id = l.course_id
                ORDER BY l.created_at DESC LIMIT :lim"""),
        {"lim": limit},
    )
    return [
        {
            "id": str(r.id), "course_id": str(r.course_id) if r.course_id else None,
            "course_title": r.course_title, "model": r.model,
            "system_prompt": r.system_prompt, "user_prompt": r.user_prompt,
            "response": r.response, "tokens_prompt": r.tokens_prompt,
            "tokens_completion": r.tokens_completion, "duration_ms": r.duration_ms,
            "error": r.error, "created_at": r.created_at,
        }
        for r in result.fetchall()
    ]


@app.get("/health")
async def health():
    return {"status": "UP", "service": "course-builder-service"}

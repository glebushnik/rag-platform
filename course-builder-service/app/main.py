import uuid
import asyncio
import logging
import time
import traceback
from fastapi import FastAPI, HTTPException, Depends, Header, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text
from typing import List, Optional
from datetime import datetime
import httpx
import json

from functools import partial

from .config import settings
from .database import get_db
from .llm import (
    step_classify, step_summarize, step_outline, generate_all_lessons,
    load_tone, mock_course,
)

# ── Logging config ───────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
    datefmt="%H:%M:%S",
)
logger = logging.getLogger("course-builder")

app = FastAPI(title="Course Builder Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


@app.on_event("startup")
async def _log_config():
    logger.info("=" * 60)
    logger.info("Course Builder Service starting")
    logger.info(f"  retrieval_service_url = {settings.retrieval_service_url}")
    logger.info(f"  yandex_api_base       = {settings.yandex_api_base}")
    logger.info(f"  yandex_llm_model      = {settings.yandex_llm_model}")
    logger.info(f"  yandex_api_key        = {'***' + settings.yandex_api_key[-4:] if settings.yandex_api_key else 'NOT SET'}")
    logger.info(f"  yandex_folder_id      = {settings.yandex_folder_id or 'NOT SET'}")
    logger.info(f"  database_url          = {settings.database_url.split('@')[1] if '@' in settings.database_url else '***'}")
    logger.info("=" * 60)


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
    generation_step: Optional[int] = None
    generation_step_name: Optional[str] = None
    created_at: datetime


class CommunityPublishRequest(BaseModel):
    course_id: str
    tags: Optional[List[str]] = None


def get_user_id(x_user_id: str = Header(...)) -> str:
    return x_user_id


def get_user_role(x_user_role: str = Header(default="USER")) -> str:
    return x_user_role


def get_user_email(x_user_email: str = Header(default="")) -> str:
    return x_user_email


def require_admin(role: str = Depends(get_user_role)):
    if role != "ADMIN":
        raise HTTPException(status_code=403, detail="Admin access required")


def ensure_uuid(value: str, detail: str) -> str:
    try:
        uuid.UUID(str(value))
    except ValueError:
        raise HTTPException(status_code=404, detail=detail)
    return value


def serialize_course_row(row) -> CourseOut:
    return CourseOut(
        id=str(row.id),
        user_id=str(row.user_id),
        title=row.title,
        topic=row.topic,
        content=row.content,
        status=row.status,
        generation_step=getattr(row, 'generation_step', None),
        generation_step_name=getattr(row, 'generation_step_name', None),
        created_at=row.created_at,
    )


def count_modules(content) -> int:
    if not content:
        return 0
    parsed = content if isinstance(content, dict) else json.loads(content)
    return len(parsed.get("modules", []))


def serialize_public_course_card(row, liked_ids: set[str]) -> dict:
    return {
        "id": str(row.pub_id),
        "course_id": str(row.course_id),
        "title": row.title,
        "topic": row.topic,
        "author_name": row.author_name,
        "author_id": str(row.author_id),
        "likes": row.likes,
        "views": row.views,
        "modules_count": count_modules(row.content),
        "tags": row.tags or [],
        "published_at": row.published_at,
        "is_liked": str(row.pub_id) in liked_ids,
    }


async def fetch_favorite_courses(db: AsyncSession, user_id: str) -> List[CourseOut]:
    result = await db.execute(
        text("""SELECT c.* FROM courses c
                JOIN course_favorites f ON f.course_id = c.id
                WHERE f.user_id = :uid ORDER BY f.created_at DESC"""),
        {"uid": user_id},
    )
    return [serialize_course_row(r) for r in result.fetchall()]


async def fetch_community_cards(
    db: AsyncSession,
    user_id: str,
    *,
    tag: Optional[str] = None,
    search: Optional[str] = None,
    sort: str = "recent",
    limit: int = 20,
    offset: int = 0,
) -> list[dict]:
    query = [
        """SELECT p.id as pub_id, p.course_id, p.user_id as author_id, p.author_name,
                  p.tags, p.likes, p.views, p.published_at, c.title, c.topic, c.content
           FROM published_courses p
           JOIN courses c ON c.id = p.course_id
           WHERE 1=1"""
    ]
    params: dict = {"lim": limit, "off": offset}

    if tag:
        query.append("AND :tag = ANY(p.tags)")
        params["tag"] = tag

    if search:
        query.append("""AND (
            c.title ILIKE :search OR
            c.topic ILIKE :search OR
            p.author_name ILIKE :search
        )""")
        params["search"] = f"%{search}%"

    if sort == "popular":
        order_by = "p.likes DESC, p.views DESC, p.published_at DESC"
    elif sort == "trending":
        order_by = "(p.likes * 3 + p.views) DESC, p.published_at DESC"
    else:
        order_by = "p.published_at DESC"

    query.append(f"ORDER BY {order_by} LIMIT :lim OFFSET :off")
    result = await db.execute(text("\n".join(query)), params)
    rows = result.fetchall()

    liked_res = await db.execute(
        text("SELECT published_course_id FROM course_likes WHERE user_id = :uid"),
        {"uid": user_id},
    )
    liked_ids = {str(r.published_course_id) for r in liked_res.fetchall()}
    return [serialize_public_course_card(row, liked_ids) for row in rows]


async def _retrieve_chunks(client: httpx.AsyncClient, query: str,
                           source_ids: Optional[List[str]], top_k: int) -> List[str]:
    """Семантический поиск чанков через retrieval-service."""
    url = f"{settings.retrieval_service_url}/api/search"
    payload = {"query": query, "source_ids": source_ids, "top_k": top_k}
    try:
        logger.debug(f"  Retrieval request: query={query[:80]!r} source_ids={source_ids} top_k={top_k}")
        resp = await client.post(url, json=payload)
        if resp.status_code != 200:
            logger.error(f"  Retrieval HTTP {resp.status_code}: {resp.text[:500]}")
            return []
        results = resp.json().get("results", [])
        total_chars = sum(len(r.get("content", "")) for r in results)
        logger.info(f"  Retrieval OK: {len(results)} chunks, {total_chars} chars for query={query[:60]!r}")
        return [r["content"] for r in results]
    except httpx.ConnectError as e:
        logger.error(f"  Retrieval CONNECT FAILED: {url} — {e}")
        return []
    except Exception as e:
        logger.error(f"  Retrieval ERROR for query={query[:60]!r}: {type(e).__name__}: {e}")
        return []


def _save_partial_content_sync(
    db_url: str,
    course_id: str,
    course_title: str,
    topic: str,
    parts: List[str],
    results: dict,
) -> None:
    """Сохраняет частично готовый курс в БД после каждого завершённого урока."""
    import psycopg2
    modules = []
    for i, part_title in enumerate(parts, 1):
        if i not in results:
            continue
        data = results[i]
        modules.append({
            "title": part_title,
            "sections": [{
                "title": part_title,
                "content": data.get("content", ""),
                "key_points": data.get("key_points", []),
                "quiz": data.get("quiz", []),
            }],
        })
    if not modules:
        return
    partial_data = {
        "title": course_title,
        "description": f"Курс по теме «{topic}»",
        "learning_objectives": [],
        "modules": modules,
        "conclusion": "",
        "_partial": True,
        "_total_parts": len(parts),
    }
    sync_url = db_url.replace("postgresql+asyncpg://", "postgresql://")
    conn = psycopg2.connect(sync_url)
    try:
        cur = conn.cursor()
        cur.execute(
            "UPDATE courses SET content=%s, updated_at=NOW() WHERE id=%s",
            (json.dumps(partial_data, ensure_ascii=False), course_id),
        )
        conn.commit()
        cur.close()
    finally:
        conn.close()


async def _update_step(db, course_id: str, step: int, step_name: str):
    """Update current generation step in DB for frontend progress display."""
    await db.execute(
        text("UPDATE courses SET generation_step=:step, generation_step_name=:name, updated_at=NOW() WHERE id=:id"),
        {"step": step, "name": step_name, "id": course_id},
    )
    await db.commit()


async def _build_course(course_id: str, topic: str, source_ids: Optional[List[str]],
                        top_k: int, db_url: str, tone_id: str,
                        direction_id: str = "general"):
    """
    Многошаговый пайплайн генерации курса (text-based, без JSON):
      1. Retrieval — поиск релевантных чанков по теме
      2. Summarize — суммаризация чанков в конспект
      3. Outline  — генерация заголовка + 10 частей (plain text)
      4. Per-part retrieval — поиск чанков для каждой части
      5. Lessons  — генерация Markdown-контента + Quiz (параллельно)
      6. Assembly — сборка финального курса
    """
    tag = course_id[:8]
    pipeline_start = time.time()

    logger.info("=" * 60)
    logger.info(f"[{tag}] PIPELINE START")
    logger.info(f"[{tag}]   topic        = {topic!r}")
    logger.info(f"[{tag}]   direction_id = {direction_id}")
    logger.info(f"[{tag}]   tone_id      = {tone_id}")
    logger.info(f"[{tag}]   source_ids   = {source_ids}")
    logger.info(f"[{tag}]   top_k        = {top_k}")

    from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker
    engine = create_async_engine(db_url)
    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async with session_factory() as db:
        try:
            loop = asyncio.get_event_loop()

            # ── Step 1: Начальный поиск по теме ──────────────────────────
            t0 = time.time()
            logger.info(f"[{tag}] ── Step 1/5: Initial retrieval ──")
            await _update_step(db, course_id, 1, "Поиск материалов")
            async with httpx.AsyncClient(timeout=60.0) as client:
                initial_chunks = await _retrieve_chunks(client, topic, source_ids, top_k)
            logger.info(f"[{tag}] Step 1 done: {len(initial_chunks)} chunks in {time.time()-t0:.1f}s")

            # ── Step 1.5: Классификация темы → контент-директива ─────
            t0 = time.time()
            logger.info(f"[{tag}] ── Step 1.5/5: Classify topic ──")
            await _update_step(db, course_id, 1, "Анализ темы")
            topic_context = await loop.run_in_executor(
                None,
                partial(step_classify, topic, direction_id,
                        db_url=db_url, course_id=course_id),
            )
            logger.info(f"[{tag}] Step 1.5 done: directive {len(topic_context)} chars in {time.time()-t0:.1f}s")

            # ── Step 2: Суммаризация материалов ──────────────────────
            t0 = time.time()
            total_chars = sum(len(c) for c in initial_chunks)
            logger.info(f"[{tag}] ── Step 2/5: Summarize ({len(initial_chunks)} chunks, {total_chars} chars) ──")
            await _update_step(db, course_id, 2, "Анализ материалов")
            summary = await loop.run_in_executor(
                None,
                partial(step_summarize, initial_chunks, topic, direction_id,
                        topic_context=topic_context, db_url=db_url, course_id=course_id),
            )
            logger.info(f"[{tag}] Step 2 done: summary {len(summary)} chars in {time.time()-t0:.1f}s")

            # ── Step 3: Генерация структуры курса (plain text) ───────
            t0 = time.time()
            logger.info(f"[{tag}] ── Step 3/5: Generate outline ──")
            await _update_step(db, course_id, 3, "Составление плана")
            course_title, parts = await loop.run_in_executor(
                None,
                partial(step_outline, summary, topic, direction_id,
                        topic_context=topic_context, db_url=db_url, course_id=course_id),
            )
            logger.info(f"[{tag}] Step 3 done: title={course_title!r}, {len(parts)} parts in {time.time()-t0:.1f}s")
            for i, p in enumerate(parts, 1):
                logger.info(f"[{tag}]   Part {i}: {p[:60]}")

            # ── Step 4: Поиск чанков для каждой части (параллельно) ──────
            t0 = time.time()
            logger.info(f"[{tag}] ── Step 4/5: Per-part retrieval ({len(parts)} queries, parallel) ──")
            await _update_step(db, course_id, 4, "Подбор материалов")

            part_chunks: dict[int, List[str]] = {}
            async with httpx.AsyncClient(timeout=60.0) as client:
                retrieval_results = await asyncio.gather(
                    *[_retrieve_chunks(client, part_title, source_ids, 8) for part_title in parts],
                    return_exceptions=True,
                )
            for i, result in enumerate(retrieval_results, 1):
                if isinstance(result, Exception):
                    logger.warning(f"[{tag}]   Part {i} retrieval failed: {result}")
                    part_chunks[i] = initial_chunks[:5]
                else:
                    part_chunks[i] = result if result else initial_chunks[:5]

            total_retrieved = sum(len(v) for v in part_chunks.values())
            logger.info(f"[{tag}] Step 4 done: {total_retrieved} chunks total in {time.time()-t0:.1f}s")

            # ── Step 5: Генерация уроков (параллельно) ────────────────
            t0 = time.time()
            logger.info(f"[{tag}] ── Step 5/5: Generate lessons ({len(parts)} parts, parallel) ──")
            await _update_step(db, course_id, 5, "Написание уроков")
            tone_temp, tone_suffix = await loop.run_in_executor(
                None, partial(load_tone, db_url, tone_id),
            )
            logger.info(f"[{tag}]   Tone: temperature={tone_temp}, suffix_len={len(tone_suffix)}")

            tasks = []
            for i, part_title in enumerate(parts, 1):
                tasks.append((
                    i,
                    part_title,
                    course_title,
                    topic,
                    part_chunks.get(i, initial_chunks[:5]),
                ))

            def _on_lesson_done(part_num: int, current_results: dict):
                _save_partial_content_sync(
                    db_url, course_id, course_title, topic, parts, current_results,
                )
                logger.info(f"[{tag}]   Partial saved: {len(current_results)}/{len(parts)} lessons")

            lesson_results = await loop.run_in_executor(
                None,
                partial(generate_all_lessons, tasks, direction_id,
                        temperature=tone_temp, tone_suffix=tone_suffix,
                        topic_context=topic_context,
                        db_url=db_url, course_id=course_id,
                        on_lesson_done=_on_lesson_done),
            )

            ok_count = sum(1 for v in lesson_results.values() if "Ошибка" not in v.get("content", ""))
            fail_count = len(lesson_results) - ok_count
            logger.info(f"[{tag}] Step 5 done: {ok_count} OK, {fail_count} failed in {time.time()-t0:.1f}s")

            # ── Assembly — сборка финального курса ────────────────────
            modules = []
            for i, part_title in enumerate(parts, 1):
                data = lesson_results.get(i, {"content": "", "key_points": [], "quiz": []})
                modules.append({
                    "title": part_title,
                    "sections": [{
                        "title": part_title,
                        "content": data.get("content", ""),
                        "key_points": data.get("key_points", []),
                        "quiz": data.get("quiz", []),
                    }],
                })

            course_data = {
                "title": course_title,
                "description": f"Курс по теме «{topic}»",
                "learning_objectives": [],
                "modules": modules,
                "conclusion": (
                    f"Вы завершили курс «{course_title}». "
                    f"Продолжайте практиковаться и углубляйте знания."
                ),
            }

            # ── Сохранение результата ────────────────────────────────────
            course_json = json.dumps(course_data, ensure_ascii=False)
            await db.execute(
                text("UPDATE courses SET status='ready', content=:c, title=:t, updated_at=NOW() WHERE id=:id"),
                {"c": course_json, "t": course_data.get("title", topic), "id": course_id},
            )

            total_time = time.time() - pipeline_start
            n_modules = len(course_data.get("modules", []))
            n_sections = sum(len(m.get("sections", [])) for m in course_data.get("modules", []))
            logger.info(f"[{tag}] PIPELINE COMPLETE: {n_modules} modules, {n_sections} sections, "
                        f"{len(course_json)} bytes JSON, {total_time:.1f}s total")
            logger.info("=" * 60)

        except Exception as e:
            total_time = time.time() - pipeline_start
            logger.error(f"[{tag}] PIPELINE FAILED after {total_time:.1f}s: {type(e).__name__}: {e}")
            logger.error(f"[{tag}] Traceback:\n{traceback.format_exc()}")
            await db.execute(
                text("UPDATE courses SET status='error', error_message=:e, updated_at=NOW() WHERE id=:id"),
                {"e": str(e)[:500], "id": course_id},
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
    logger.info(f"[{course_id[:8]}] CREATE COURSE: user={user_id[:8]}, topic={req.topic!r}, "
                f"direction={req.direction_id}, tone={req.tone_id}, "
                f"sources={len(req.source_ids) if req.source_ids else 0}")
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
        settings.database_url, req.tone_id, req.direction_id or "general",
    )

    result = await db.execute(text("SELECT * FROM courses WHERE id=:id"), {"id": course_id})
    row = result.fetchone()
    return serialize_course_row(row)


@app.get("/api/courses", response_model=List[CourseOut])
async def list_courses(db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    result = await db.execute(
        text("SELECT * FROM courses WHERE user_id=:uid ORDER BY created_at DESC"),
        {"uid": user_id},
    )
    return [serialize_course_row(r) for r in result.fetchall()]


@app.get("/api/courses/favorites")
async def list_favorites_alias(db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    return await fetch_favorite_courses(db, user_id)


@app.get("/api/courses/{course_id}", response_model=CourseOut)
async def get_course(course_id: str, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    ensure_uuid(course_id, "Course not found")
    # Try own course first, then published (community) courses
    result = await db.execute(
        text("SELECT * FROM courses WHERE id=:id AND user_id=:uid"),
        {"id": course_id, "uid": user_id},
    )
    row = result.fetchone()
    if not row:
        # Check if it's a published course visible to everyone
        result = await db.execute(
            text("""SELECT c.* FROM courses c
                    JOIN published_courses p ON p.course_id = c.id
                    WHERE c.id = :id"""),
            {"id": course_id},
        )
        row = result.fetchone()
    if not row:
        raise HTTPException(404, "Course not found")
    return serialize_course_row(row)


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


# ── Admin: LLM Providers ──────────────────────────────────────────────────────

class LLMProviderUpdate(BaseModel):
    api_key: Optional[str] = None
    api_base: Optional[str] = None
    folder_id: Optional[str] = None
    enabled: Optional[bool] = None


class LLMStepConfigUpdate(BaseModel):
    provider_id: str
    model: str


@app.get("/api/admin/llm-providers", dependencies=[Depends(require_admin)])
async def list_llm_providers(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        text("SELECT id, display_name, api_key, api_base, extra_config, enabled, updated_at FROM llm_providers ORDER BY id")
    )
    rows = result.fetchall()
    return [
        {
            "id": r.id,
            "display_name": r.display_name,
            "api_key_set": bool(r.api_key),
            "api_key_preview": ("***" + r.api_key[-4:]) if r.api_key else "",
            "api_base": r.api_base,
            "folder_id": (r.extra_config or {}).get("folder_id", ""),
            "enabled": r.enabled,
            "updated_at": r.updated_at,
        }
        for r in rows
    ]


@app.put("/api/admin/llm-providers/{provider_id}", dependencies=[Depends(require_admin)])
async def update_llm_provider(
    provider_id: str, body: LLMProviderUpdate, db: AsyncSession = Depends(get_db)
):
    updates = []
    params: dict = {"id": provider_id}
    if body.api_key is not None:
        updates.append("api_key = :api_key")
        params["api_key"] = body.api_key
    if body.api_base is not None:
        updates.append("api_base = :api_base")
        params["api_base"] = body.api_base
    if body.folder_id is not None:
        updates.append("extra_config = jsonb_set(COALESCE(extra_config, '{}'), '{folder_id}', to_jsonb(:folder_id::text))")
        params["folder_id"] = body.folder_id
    if body.enabled is not None:
        updates.append("enabled = :enabled")
        params["enabled"] = body.enabled
    if updates:
        updates.append("updated_at = NOW()")
        await db.execute(
            text(f"UPDATE llm_providers SET {', '.join(updates)} WHERE id = :id"),
            params,
        )
        await db.commit()
    return {"status": "ok"}


@app.get("/api/admin/llm-step-configs", dependencies=[Depends(require_admin)])
async def list_llm_step_configs(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        text("""
            SELECT s.step_name, s.provider_id, s.model, p.display_name AS provider_name, s.updated_at
            FROM llm_step_configs s
            JOIN llm_providers p ON p.id = s.provider_id
            ORDER BY s.step_name
        """)
    )
    return [
        {
            "step_name": r.step_name,
            "provider_id": r.provider_id,
            "model": r.model,
            "provider_name": r.provider_name,
            "updated_at": r.updated_at,
        }
        for r in result.fetchall()
    ]


@app.put("/api/admin/llm-step-configs/{step_name}", dependencies=[Depends(require_admin)])
async def update_llm_step_config(
    step_name: str, body: LLMStepConfigUpdate, db: AsyncSession = Depends(get_db)
):
    await db.execute(
        text("""
            INSERT INTO llm_step_configs (step_name, provider_id, model, updated_at)
            VALUES (:step, :provider, :model, NOW())
            ON CONFLICT (step_name) DO UPDATE
            SET provider_id = EXCLUDED.provider_id,
                model       = EXCLUDED.model,
                updated_at  = NOW()
        """),
        {"step": step_name, "provider": body.provider_id, "model": body.model},
    )
    await db.commit()
    return {"status": "ok"}


# ── Favorites ─────────────────────────────────────────────────────────────────

@app.post("/api/courses/{course_id}/favorite", status_code=200)
async def add_favorite(course_id: str, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    ensure_uuid(course_id, "Course not found")
    exists = await db.execute(
        text("SELECT 1 FROM course_favorites WHERE user_id = :uid AND course_id = :cid"),
        {"uid": user_id, "cid": course_id},
    )
    if exists.fetchone():
        await db.execute(
            text("DELETE FROM course_favorites WHERE user_id = :uid AND course_id = :cid"),
            {"uid": user_id, "cid": course_id},
        )
        is_favorite = False
    else:
        await db.execute(
            text("""INSERT INTO course_favorites (user_id, course_id)
                    VALUES (:uid, :cid) ON CONFLICT DO NOTHING"""),
            {"uid": user_id, "cid": course_id},
        )
        is_favorite = True
    await db.commit()
    return {"status": "ok", "is_favorite": is_favorite}


@app.delete("/api/courses/{course_id}/favorite", status_code=204)
async def remove_favorite(course_id: str, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    ensure_uuid(course_id, "Course not found")
    await db.execute(
        text("DELETE FROM course_favorites WHERE user_id = :uid AND course_id = :cid"),
        {"uid": user_id, "cid": course_id},
    )
    await db.commit()


@app.get("/api/favorites")
async def list_favorites(db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    return await fetch_favorite_courses(db, user_id)


# ── Progress ──────────────────────────────────────────────────────────────────

class ProgressUpdateRequest(BaseModel):
    section_key: str
    completed: bool = True


@app.put("/api/courses/{course_id}/progress")
async def update_progress(course_id: str, body: ProgressUpdateRequest,
                           db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    section_key = body.section_key
    if not section_key:
        raise HTTPException(400, "section_key is required")
    if body.completed:
        await db.execute(
            text("""INSERT INTO course_progress (user_id, course_id, section_key, completed, updated_at)
                    VALUES (:uid, :cid, :sk, TRUE, NOW())
                    ON CONFLICT (user_id, course_id, section_key)
                    DO UPDATE SET completed = TRUE, updated_at = NOW()"""),
            {"uid": user_id, "cid": course_id, "sk": section_key},
        )
    else:
        await db.execute(
            text("""DELETE FROM course_progress
                    WHERE user_id = :uid AND course_id = :cid AND section_key = :sk"""),
            {"uid": user_id, "cid": course_id, "sk": section_key},
        )
    await db.commit()
    return {"status": "ok"}


@app.delete("/api/courses/{course_id}/progress")
async def remove_progress(course_id: str, section_key: str, db: AsyncSession = Depends(get_db),
                           user_id: str = Depends(get_user_id)):
    await db.execute(
        text("""DELETE FROM course_progress
                WHERE user_id = :uid AND course_id = :cid AND section_key = :sk"""),
        {"uid": user_id, "cid": course_id, "sk": section_key},
    )
    await db.commit()
    return {"status": "ok"}


@app.get("/api/courses/{course_id}/progress")
async def get_progress(course_id: str, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    result = await db.execute(
        text("""SELECT section_key, completed, updated_at FROM course_progress
                WHERE user_id = :uid AND course_id = :cid"""),
        {"uid": user_id, "cid": course_id},
    )
    rows = result.fetchall()
    completed = [r.section_key for r in rows if r.completed]
    # Estimate total sections from course content
    course_res = await db.execute(
        text("SELECT content FROM courses WHERE id = :cid"), {"cid": course_id}
    )
    course_row = course_res.fetchone()
    total_sections = 0
    if course_row and course_row.content:
        content = course_row.content if isinstance(course_row.content, dict) else json.loads(course_row.content)
        for module in content.get("modules", []):
            total_sections += len(module.get("sections", []))
    total_sections = max(total_sections, len(completed))
    percent = round(len(completed) / total_sections * 100, 1) if total_sections > 0 else 0
    return {"completed_sections": completed, "total_sections": total_sections, "percent": percent}


# ── PDF Export ────────────────────────────────────────────────────────────────

@app.get("/api/courses/{course_id}/export/pdf")
async def export_pdf(course_id: str, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    result = await db.execute(
        text("SELECT * FROM courses WHERE id = :id AND user_id = :uid"),
        {"id": course_id, "uid": user_id},
    )
    row = result.fetchone()
    if not row:
        raise HTTPException(404, "Course not found")
    if row.status != "ready" or not row.content:
        raise HTTPException(400, "Course is not ready yet")

    content = row.content if isinstance(row.content, dict) else json.loads(row.content)

    import markdown as md_lib
    import io
    from weasyprint import HTML
    from fastapi.responses import StreamingResponse

    # ── Build HTML ──────────────────────────────────────────────────
    sections_html = ""
    for i, module in enumerate(content.get("modules", []), 1):
        sections_html += f'<h2>{i}. {module.get("title", "")}</h2>\n'
        if module.get("description"):
            sections_html += f'<p class="module-desc">{module["description"]}</p>\n'
        for j, section in enumerate(module.get("sections", []), 1):
            sections_html += f'<h3>{i}.{j} {section.get("title", "")}</h3>\n'
            raw = section.get("content", "")
            sections_html += f'<div class="topic-content">{md_lib.markdown(raw, extensions=["fenced_code", "tables"])}</div>\n'

            kps = section.get("key_points", [])
            if kps:
                items = "".join(f"<li>{kp}</li>" for kp in kps)
                sections_html += f'<div class="key-points"><h4>Ключевые тезисы</h4><ul>{items}</ul></div>\n'

            quiz = section.get("quiz", [])
            if quiz:
                qhtml = ""
                for qi, q in enumerate(quiz, 1):
                    qhtml += (
                        f'<div class="quiz-item">'
                        f'<p class="quiz-q"><strong>Вопрос {qi}:</strong> {q.get("question", "")}</p>'
                        f'<p class="quiz-a"><em>Ответ:</em> {q.get("answer", "")}</p>'
                        f'</div>\n'
                    )
                sections_html += f'<div class="quiz"><h4>Проверь себя</h4>{qhtml}</div>\n'

    title_escaped = content.get("title", row.title)
    html = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
@page {{
  size: A4;
  margin: 18mm 16mm;
}}

html, body {{
  font-family: "Roboto", sans-serif;
  font-size: 11pt;
  line-height: 1.45;
  color: #111;
}}

h1, h2, h3, h4, h5, h6 {{
  font-family: "Roboto", sans-serif;
  font-weight: 700;
  line-height: 1.2;
  margin-top: 1.1em;
  margin-bottom: 0.45em;
}}

h1 {{ font-size: 20pt; }}
h2 {{ font-size: 15pt; color: #374151; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px; margin-top: 28pt; }}
h3 {{ font-size: 12.5pt; color: #4b5563; margin-top: 18pt; }}
h4 {{ font-size: 10pt; color: #6b7280; text-transform: uppercase; letter-spacing: 0.05em; margin-top: 14pt; }}

p, li {{ margin-top: 0.15em; margin-bottom: 0.35em; }}
ul {{ padding-left: 1.2em; }}
strong {{ font-weight: 500; }}

.meta {{ font-size: 9pt; color: #9ca3af; margin-bottom: 24pt; }}

.topic-content {{ font-size: 10.5pt; color: #374151; }}
.topic-content pre {{ background: #f3f4f6; padding: 8px 12px; border-radius: 4px; font-size: 9pt; overflow-x: auto; }}
.topic-content code {{ font-size: 9pt; background: #f3f4f6; padding: 1px 4px; border-radius: 2px; }}

.key-points {{
  background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px;
  padding: 10px 14px; margin-top: 10px;
}}
.key-points ul {{ margin: 6px 0 0 0; padding-left: 18px; }}
.key-points li {{ font-size: 9.5pt; color: #4b5563; margin-bottom: 3px; }}

.quiz {{
  background: #eff6ff; border: 1px solid #dbeafe; border-radius: 6px;
  padding: 10px 14px; margin-top: 14px;
}}
.quiz-item {{ margin-bottom: 10px; }}
.quiz-q {{ font-size: 9.5pt; margin: 3px 0; }}
.quiz-a {{ font-size: 9.5pt; color: #4b5563; margin: 2px 0 0 14px; }}
</style></head><body>
<h1>{title_escaped}</h1>
<div class="meta">Тема: {row.topic}</div>
{sections_html}
</body></html>"""

    pdf_bytes = HTML(string=html).write_pdf()

    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="course-{course_id[:8]}.pdf"'},
    )


# ── Quiz ─────────────────────────────────────────────────────────────────────

class QuizSubmitRequest(BaseModel):
    answers: List[int]  # selected option index per question (0-based)
    time_spent_seconds: int = 0
    user_name: Optional[str] = None


def _extract_quiz_questions(content: dict) -> list[dict]:
    """Flatten MCQ questions from course content. Only returns questions with options."""
    questions = []
    for mi, module in enumerate(content.get("modules", [])):
        for section in module.get("sections", []):
            for q in section.get("quiz", []):
                if not isinstance(q, dict):
                    continue
                opts = q.get("options") or []
                if not opts:
                    continue
                questions.append({
                    "question": q.get("question", ""),
                    "options": opts,
                    "correct": q.get("correct", 0),
                    "explanation": q.get("explanation", ""),
                    "module_title": module.get("title", ""),
                    "module_index": mi,
                })
    return questions


@app.get("/api/courses/{course_id}/quiz")
async def get_quiz(
    course_id: str,
    db: AsyncSession = Depends(get_db),
    user_id: str = Depends(get_user_id),
):
    ensure_uuid(course_id, "Course not found")
    result = await db.execute(
        text("""SELECT c.* FROM courses c
                LEFT JOIN published_courses p ON p.course_id = c.id
                WHERE c.id = :id AND (c.user_id = :uid OR p.course_id IS NOT NULL)"""),
        {"id": course_id, "uid": user_id},
    )
    row = result.fetchone()
    if not row:
        raise HTTPException(404, "Course not found")
    if row.status != "ready":
        raise HTTPException(400, "Course is not ready yet")

    content = row.content if isinstance(row.content, dict) else json.loads(row.content or "{}")
    questions = _extract_quiz_questions(content)

    if not questions:
        raise HTTPException(
            422,
            "Этот курс был сгенерирован до введения тестов с вариантами ответов. "
            "Пересоздайте курс, чтобы получить полноценный тест."
        )

    return {
        "course_id": course_id,
        "course_title": row.title,
        "total_questions": len(questions),
        "time_limit_seconds": 900,
        "questions": questions,
    }


@app.post("/api/courses/{course_id}/quiz/submit")
async def submit_quiz(
    course_id: str,
    body: QuizSubmitRequest,
    db: AsyncSession = Depends(get_db),
    user_id: str = Depends(get_user_id),
    user_email: str = Depends(get_user_email),
):
    ensure_uuid(course_id, "Course not found")
    result = await db.execute(
        text("SELECT content, title FROM courses WHERE id = :id"), {"id": course_id}
    )
    row = result.fetchone()
    if not row or not row.content:
        raise HTTPException(404, "Course not found")

    content = row.content if isinstance(row.content, dict) else json.loads(row.content)
    questions = _extract_quiz_questions(content)

    if len(body.answers) != len(questions):
        raise HTTPException(400, f"Expected {len(questions)} answers, got {len(body.answers)}")

    score = sum(1 for i, q in enumerate(questions) if body.answers[i] == q["correct"])
    total = len(questions)

    user_name = body.user_name or (user_email.split("@")[0] if user_email else "Аноним")

    await db.execute(
        text("""INSERT INTO quiz_results (course_id, user_id, user_name, score, total, time_spent_seconds)
                VALUES (:cid, :uid, :name, :score, :total, :time)"""),
        {
            "cid": course_id, "uid": user_id, "name": user_name,
            "score": score, "total": total, "time": body.time_spent_seconds,
        },
    )
    await db.commit()

    rank_res = await db.execute(
        text("""SELECT COUNT(*) FROM quiz_results
                WHERE course_id = :cid AND score > :score"""),
        {"cid": course_id, "score": score},
    )
    rank = (rank_res.scalar() or 0) + 1

    correct_answers = [q["correct"] for q in questions]

    return {
        "score": score,
        "total": total,
        "percent": round(score / total * 100) if total > 0 else 0,
        "correct_answers": correct_answers,
        "rank": rank,
    }


@app.get("/api/courses/{course_id}/quiz/leaderboard")
async def get_leaderboard(
    course_id: str,
    limit: int = 20,
    db: AsyncSession = Depends(get_db),
    user_id: str = Depends(get_user_id),
):
    ensure_uuid(course_id, "Course not found")
    result = await db.execute(
        text("""SELECT user_name, score, total, time_spent_seconds, created_at
                FROM quiz_results
                WHERE course_id = :cid
                ORDER BY score DESC, time_spent_seconds ASC
                LIMIT :lim"""),
        {"cid": course_id, "lim": limit},
    )
    rows = result.fetchall()
    return [
        {
            "rank": i + 1,
            "user_name": r.user_name,
            "score": r.score,
            "total": r.total,
            "percent": round(r.score / r.total * 100) if r.total > 0 else 0,
            "time_spent_seconds": r.time_spent_seconds,
            "created_at": r.created_at,
        }
        for i, r in enumerate(rows)
    ]


# ── Community ─────────────────────────────────────────────────────────────────

class PublishRequest(BaseModel):
    tags: Optional[List[str]] = None


@app.post("/api/courses/{course_id}/publish", status_code=201)
async def publish_course(course_id: str, body: PublishRequest = PublishRequest(),
                          db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    ensure_uuid(course_id, "Course not found")
    # Check course exists and belongs to user
    result = await db.execute(
        text("SELECT * FROM courses WHERE id = :id AND user_id = :uid"),
        {"id": course_id, "uid": user_id},
    )
    course = result.fetchone()
    if not course:
        raise HTTPException(404, "Course not found")
    if course.status != "ready":
        raise HTTPException(400, "Only ready courses can be published")

    # Get author name
    user_res = await db.execute(text("SELECT name, email FROM users WHERE id = :uid"), {"uid": user_id})
    user_row = user_res.fetchone()
    author_name = user_row.name or user_row.email if user_row else "Anonymous"

    await db.execute(
        text("""INSERT INTO published_courses (course_id, user_id, author_name, tags)
                VALUES (:cid, :uid, :name, :tags)
                ON CONFLICT (course_id) DO UPDATE
                SET tags = EXCLUDED.tags, author_name = EXCLUDED.author_name"""),
        {"cid": course_id, "uid": user_id, "name": author_name, "tags": body.tags or []},
    )
    await db.commit()
    return {"status": "published"}


@app.delete("/api/courses/{course_id}/publish", status_code=204)
async def unpublish_course(course_id: str, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    ensure_uuid(course_id, "Course not found")
    await db.execute(
        text("DELETE FROM published_courses WHERE course_id = :cid AND user_id = :uid"),
        {"cid": course_id, "uid": user_id},
    )
    await db.commit()


@app.get("/api/community")
async def list_community_courses(
    tag: Optional[str] = None,
    limit: int = 20,
    offset: int = 0,
    db: AsyncSession = Depends(get_db),
    user_id: str = Depends(get_user_id),
):
    base = """SELECT p.id as pub_id, p.course_id, p.author_name, p.tags, p.likes, p.views, p.published_at,
                     c.title, c.topic, c.content
              FROM published_courses p
              JOIN courses c ON c.id = p.course_id"""
    params: dict = {"lim": limit, "off": offset}

    if tag:
        base += " WHERE :tag = ANY(p.tags)"
        params["tag"] = tag

    base += " ORDER BY p.published_at DESC LIMIT :lim OFFSET :off"
    result = await db.execute(text(base), params)
    rows = result.fetchall()

    # Check which ones user liked
    if rows:
        pub_ids = [str(r.pub_id) for r in rows]
        liked_res = await db.execute(
            text("SELECT published_course_id FROM course_likes WHERE user_id = :uid"),
            {"uid": user_id},
        )
        liked_ids = {str(r.published_course_id) for r in liked_res.fetchall()}
    else:
        liked_ids = set()

    return [
        {
            "id": str(r.pub_id), "course_id": str(r.course_id), "author_name": r.author_name,
            "tags": r.tags or [], "likes": r.likes, "views": r.views,
            "published_at": r.published_at, "title": r.title, "topic": r.topic,
            "content": r.content, "liked": str(r.pub_id) in liked_ids,
        }
        for r in rows
    ]


@app.get("/api/community/courses")
async def list_community_courses_alias(
    search: Optional[str] = None,
    tag: Optional[str] = None,
    sort: str = "recent",
    limit: int = 20,
    offset: int = 0,
    db: AsyncSession = Depends(get_db),
    user_id: str = Depends(get_user_id),
):
    return await fetch_community_cards(
        db,
        user_id,
        tag=tag,
        search=search,
        sort=sort,
        limit=limit,
        offset=offset,
    )


@app.post("/api/community/courses", status_code=201)
async def publish_course_alias(
    body: CommunityPublishRequest,
    db: AsyncSession = Depends(get_db),
    user_id: str = Depends(get_user_id),
):
    return await publish_course(body.course_id, PublishRequest(tags=body.tags), db, user_id)


@app.delete("/api/community/courses/{course_id}", status_code=204)
async def unpublish_course_alias(
    course_id: str,
    db: AsyncSession = Depends(get_db),
    user_id: str = Depends(get_user_id),
):
    await unpublish_course(course_id, db, user_id)


@app.post("/api/community/{pub_id}/like", status_code=201)
async def like_course(pub_id: str, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    ensure_uuid(pub_id, "Published course not found")
    await db.execute(
        text("""INSERT INTO course_likes (user_id, published_course_id)
                VALUES (:uid, :pid) ON CONFLICT DO NOTHING"""),
        {"uid": user_id, "pid": pub_id},
    )
    await db.execute(
        text("""UPDATE published_courses SET likes = (
                    SELECT COUNT(*) FROM course_likes WHERE published_course_id = :pid
                ) WHERE id = :pid"""),
        {"pid": pub_id},
    )
    await db.commit()
    return {"status": "liked"}


@app.post("/api/community/courses/{pub_id}/like", status_code=201)
async def like_course_alias(pub_id: str, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    return await like_course(pub_id, db, user_id)


@app.delete("/api/community/{pub_id}/like", status_code=204)
async def unlike_course(pub_id: str, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    ensure_uuid(pub_id, "Published course not found")
    await db.execute(
        text("DELETE FROM course_likes WHERE user_id = :uid AND published_course_id = :pid"),
        {"uid": user_id, "pid": pub_id},
    )
    await db.execute(
        text("""UPDATE published_courses SET likes = (
                    SELECT COUNT(*) FROM course_likes WHERE published_course_id = :pid
                ) WHERE id = :pid"""),
        {"pid": pub_id},
    )
    await db.commit()


@app.delete("/api/community/courses/{pub_id}/like", status_code=204)
async def unlike_course_alias(pub_id: str, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    await unlike_course(pub_id, db, user_id)


@app.get("/api/community/courses/{pub_id}")
async def get_community_course_alias(pub_id: str, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    return await get_community_course(pub_id, db, user_id)


@app.get("/api/community/{pub_id}")
async def get_community_course(pub_id: str, db: AsyncSession = Depends(get_db), user_id: str = Depends(get_user_id)):
    ensure_uuid(pub_id, "Published course not found")
    result = await db.execute(
        text("""SELECT p.*, c.title, c.topic, c.content
                FROM published_courses p JOIN courses c ON c.id = p.course_id
                WHERE p.id = :pid"""),
        {"pid": pub_id},
    )
    row = result.fetchone()
    if not row:
        raise HTTPException(404, "Published course not found")

    # Increment views
    await db.execute(
        text("UPDATE published_courses SET views = views + 1 WHERE id = :pid"),
        {"pid": pub_id},
    )
    await db.commit()

    liked_res = await db.execute(
        text("SELECT 1 FROM course_likes WHERE user_id = :uid AND published_course_id = :pid"),
        {"uid": user_id, "pid": pub_id},
    )
    return {
        "id": str(row.id), "course_id": str(row.course_id), "author_name": row.author_name,
        "tags": row.tags or [], "likes": row.likes, "views": row.views + 1,
        "published_at": row.published_at, "title": row.title, "topic": row.topic,
        "content": row.content, "liked": liked_res.fetchone() is not None,
    }


@app.get("/health")
async def health():
    return {"status": "UP", "service": "course-builder-service"}

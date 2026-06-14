"""
Многошаговый пайплайн генерации курсов.

Step 1 (summarize)  — сжатие чанков в конспект
Step 2 (outline)    — генерация 10 частей курса (plain text, без JSON)
Step 3 (lesson)     — генерация Markdown-контента + Quiz для каждой части (параллельно)

Поддерживаемые LLM-провайдеры:
  - yandex    : Yandex Cloud AI Studio (Responses API)
  - openrouter: OpenRouter (OpenAI-compatible Chat Completions API)

Конфигурация провайдера и модели для каждого шага хранится в БД (таблицы
llm_providers, llm_step_configs) и настраивается через /admin/llm-providers.
Если в БД нет активного провайдера — используются переменные окружения (Yandex).
"""
import dataclasses
import json
import logging
import re
import time
import traceback
from typing import List, Optional
from concurrent.futures import ThreadPoolExecutor, as_completed

from .config import settings
from .prompts import (
    DIRECTION_CONFIGS, DEFAULT_DIRECTION, PARTS_COUNT,
    CLASSIFY_SYSTEM, CLASSIFY_USER,
    SUMMARIZE_SYSTEM, SUMMARIZE_USER,
    OUTLINE_SYSTEM, OUTLINE_USER,
    LESSON_SYSTEM, LESSON_USER,
)

logger = logging.getLogger("course-builder.llm")

MAX_SECTION_WORKERS = 4
LLM_MAX_RETRIES = 5


# ── Provider config dataclass ─────────────────────────────────────────────────

@dataclasses.dataclass
class LLMProviderConfig:
    provider: str       # 'yandex' | 'openrouter'
    api_key: str
    api_base: str
    model: str
    folder_id: str = ""  # Yandex-specific


def _get_default_config() -> LLMProviderConfig:
    """Fallback: Yandex из переменных окружения."""
    return LLMProviderConfig(
        provider="yandex",
        api_key=settings.yandex_api_key,
        api_base=_normalize_yandex_base(settings.yandex_api_base),
        model=settings.yandex_llm_model,
        folder_id=settings.yandex_folder_id,
    )


def _load_step_config(db_url: Optional[str], step_key: str) -> Optional[LLMProviderConfig]:
    """
    Загружает конфигурацию провайдера+модели для конкретного шага из БД.
    Возвращает None, если записи нет или провайдер не включён / без ключа.
    """
    if not db_url:
        return None
    try:
        import psycopg2
        sync_url = db_url.replace("postgresql+asyncpg://", "postgresql://")
        conn = psycopg2.connect(sync_url)
        cur = conn.cursor()
        cur.execute(
            """
            SELECT p.id, p.api_key, p.api_base, p.extra_config, s.model
            FROM llm_step_configs s
            JOIN llm_providers p ON p.id = s.provider_id
            WHERE s.step_name = %s AND p.enabled = TRUE AND p.api_key <> ''
            """,
            (step_key,),
        )
        row = cur.fetchone()
        cur.close()
        conn.close()
        if row:
            provider_id, api_key, api_base, extra_config, model = row
            folder_id = ""
            if isinstance(extra_config, dict):
                folder_id = extra_config.get("folder_id", "")
            return LLMProviderConfig(
                provider=provider_id,
                api_key=api_key,
                api_base=api_base or "",
                model=model,
                folder_id=folder_id,
            )
        return None
    except Exception as e:
        logger.warning(f"_load_step_config({step_key}): {e}")
        return None


# ── Response parsers (shared between providers) ───────────────────────────────

def _normalize_yandex_base(raw_base: str) -> str:
    base = (raw_base or "").rstrip("/")
    if not base:
        return "https://ai.api.cloud.yandex.net/v1"
    if base.endswith("/foundationModels/v1"):
        return "https://ai.api.cloud.yandex.net/v1"
    return base


def _extract_response_text(data: dict) -> str:
    """Extract text from various LLM response formats."""
    output_text = data.get("output_text")
    if isinstance(output_text, str) and output_text.strip():
        return output_text.strip()

    parts: list[str] = []
    for item in data.get("output", []):
        for content in item.get("content", []):
            text = content.get("text")
            if isinstance(text, str) and text.strip():
                parts.append(text.strip())
    if parts:
        return "\n".join(parts).strip()

    choices = data.get("choices", [])
    if choices:
        message = choices[0].get("message", {})
        content = message.get("content")
        if isinstance(content, str) and content.strip():
            return content.strip()

    result = data.get("result", {})
    alternatives = result.get("alternatives", [])
    if alternatives:
        msg = alternatives[0].get("message", {})
        text = msg.get("text")
        if isinstance(text, str) and text.strip():
            return text.strip()

    raise ValueError(f"No text in LLM response: {json.dumps(data, ensure_ascii=False)[:500]}")


def _extract_usage(data: dict) -> tuple[Optional[int], Optional[int]]:
    usage = data.get("usage", {})
    prompt_tokens = (
        usage.get("input_tokens")
        or usage.get("prompt_tokens")
        or usage.get("inputTextTokens")
    )
    completion_tokens = (
        usage.get("output_tokens")
        or usage.get("completion_tokens")
        or usage.get("completionTokens")
    )
    return prompt_tokens, completion_tokens


# ── Yandex AI Studio call ─────────────────────────────────────────────────────

def _call_yandex(
    cfg: LLMProviderConfig,
    system_prompt: str,
    user_prompt: str,
    *,
    temperature: float,
    max_tokens: int,
    step_name: str,
) -> tuple[str, Optional[int], Optional[int]]:
    """Вызов Yandex AI Studio Responses API. Возвращает (text, prompt_tok, completion_tok)."""
    import requests as req_lib

    api_base = _normalize_yandex_base(cfg.api_base)
    folder_id = cfg.folder_id
    model_name = cfg.model
    model_uri = f"gpt://{folder_id}/{model_name}" if folder_id else model_name
    url = f"{api_base}/responses"
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Api-Key {cfg.api_key}",
        "Connection": "close",
    }
    if folder_id:
        headers["OpenAI-Project"] = folder_id
        headers["x-folder-id"] = folder_id

    logger.info(f"[{step_name}] Yandex call: url={url} model={model_uri}")

    current_max_tokens = max_tokens
    payload = {
        "model": model_uri,
        "instructions": system_prompt,
        "input": user_prompt,
        "temperature": temperature,
        "max_output_tokens": current_max_tokens,
    }

    response_text = None
    tokens_prompt = tokens_completion = None
    error = None

    for attempt in range(1, LLM_MAX_RETRIES + 1):
        attempt_start = time.time()
        try:
            session = req_lib.Session()
            resp = session.post(url, headers=headers, json=payload, timeout=300)
            session.close()
            logger.info(
                f"[{step_name}]   HTTP {resp.status_code} attempt {attempt}/{LLM_MAX_RETRIES} "
                f"({time.time()-attempt_start:.1f}s)"
            )

            if resp.status_code == 200:
                data = resp.json()
                status = data.get("status", "")
                if status == "incomplete":
                    reason = data.get("incomplete_details", {}).get("reason", "unknown")
                    logger.warning(f"[{step_name}]   incomplete response, reason={reason}")
                    try:
                        response_text = _extract_response_text(data)
                        tokens_prompt, tokens_completion = _extract_usage(data)
                        if response_text:
                            error = None
                            break
                    except ValueError:
                        pass
                    if attempt < LLM_MAX_RETRIES:
                        current_max_tokens += 2000
                        payload["max_output_tokens"] = current_max_tokens
                        time.sleep(2)
                        continue
                    error = f"Incomplete response with no output text (reason={reason})"
                    break

                response_text = _extract_response_text(data)
                tokens_prompt, tokens_completion = _extract_usage(data)
                logger.info(
                    f"[{step_name}]   OK: {tokens_prompt}+{tokens_completion} tokens, "
                    f"{len(response_text)} chars"
                )
                error = None
                break

            body_preview = resp.text[:1000]
            error = f"HTTP {resp.status_code}: {body_preview}"
            if (resp.status_code >= 500 or resp.status_code == 429) and attempt < LLM_MAX_RETRIES:
                delay = attempt * 2
                logger.warning(f"[{step_name}]   Retryable error, sleeping {delay}s")
                time.sleep(delay)
                continue
            break

        except req_lib.exceptions.RequestException as e:
            try:
                session.close()
            except Exception:
                pass
            error = f"{type(e).__name__}: {e}"
            if attempt < LLM_MAX_RETRIES:
                delay = min(attempt * 5, 30)
                logger.warning(f"[{step_name}]   Request failed: {error}, retrying in {delay}s")
                time.sleep(delay)
                continue
            break

    if error:
        raise RuntimeError(f"Yandex LLM error ({step_name}): {error}")
    return response_text, tokens_prompt, tokens_completion


# ── OpenRouter call (OpenAI-compatible Chat Completions) ──────────────────────

def _call_openrouter(
    cfg: LLMProviderConfig,
    system_prompt: str,
    user_prompt: str,
    *,
    temperature: float,
    max_tokens: int,
    step_name: str,
) -> tuple[str, Optional[int], Optional[int]]:
    """Вызов OpenRouter API (OpenAI chat completions). Возвращает (text, prompt_tok, completion_tok)."""
    import requests as req_lib

    api_base = (cfg.api_base or "https://openrouter.ai/api/v1").rstrip("/")
    url = f"{api_base}/chat/completions"
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {cfg.api_key}",
        "HTTP-Referer": "https://rag-platform.local",
        "X-Title": "RAG Course Builder",
    }
    payload = {
        "model": cfg.model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": temperature,
        "max_tokens": max_tokens,
    }

    logger.info(f"[{step_name}] OpenRouter call: url={url} model={cfg.model}")

    response_text = None
    tokens_prompt = tokens_completion = None
    error = None

    for attempt in range(1, LLM_MAX_RETRIES + 1):
        attempt_start = time.time()
        try:
            session = req_lib.Session()
            resp = session.post(url, headers=headers, json=payload, timeout=300)
            session.close()
            logger.info(
                f"[{step_name}]   HTTP {resp.status_code} attempt {attempt}/{LLM_MAX_RETRIES} "
                f"({time.time()-attempt_start:.1f}s)"
            )

            if resp.status_code == 200:
                data = resp.json()
                response_text = _extract_response_text(data)
                tokens_prompt, tokens_completion = _extract_usage(data)
                logger.info(
                    f"[{step_name}]   OK: {tokens_prompt}+{tokens_completion} tokens, "
                    f"{len(response_text)} chars"
                )
                error = None
                break

            body_preview = resp.text[:1000]
            error = f"HTTP {resp.status_code}: {body_preview}"
            if (resp.status_code >= 500 or resp.status_code == 429) and attempt < LLM_MAX_RETRIES:
                delay = attempt * 2
                logger.warning(f"[{step_name}]   Retryable error, sleeping {delay}s")
                time.sleep(delay)
                continue
            break

        except req_lib.exceptions.RequestException as e:
            try:
                session.close()
            except Exception:
                pass
            error = f"{type(e).__name__}: {e}"
            if attempt < LLM_MAX_RETRIES:
                delay = min(attempt * 5, 30)
                logger.warning(f"[{step_name}]   Request failed: {error}, retrying in {delay}s")
                time.sleep(delay)
                continue
            break

    if error:
        raise RuntimeError(f"OpenRouter LLM error ({step_name}): {error}")
    return response_text, tokens_prompt, tokens_completion


# ── Unified LLM dispatcher ────────────────────────────────────────────────────

def _call_llm(
    system_prompt: str,
    user_prompt: str,
    *,
    temperature: float = 0.7,
    max_tokens: int = 2000,
    db_url: Optional[str] = None,
    course_id: Optional[str] = None,
    step_name: str = "",
    step_key: Optional[str] = None,  # 'summarize' | 'outline' | 'lesson'
) -> str:
    """
    Единичный вызов LLM с автоматическим выбором провайдера.

    Порядок приоритетов:
      1. Активная конфигурация из БД для данного шага (step_key)
      2. Переменные окружения (Yandex)
    """
    # Determine provider config
    cfg: Optional[LLMProviderConfig] = None
    if step_key:
        cfg = _load_step_config(db_url, step_key)
    if cfg is None:
        if settings.yandex_api_key:
            cfg = _get_default_config()
        elif settings.openrouter_api_key:
            cfg = LLMProviderConfig(
                provider="openrouter",
                api_key=settings.openrouter_api_key,
                api_base=settings.openrouter_api_base,
                model="deepseek/deepseek-v4-pro",
            )
        else:
            raise RuntimeError("No LLM provider configured (set YANDEX_API_KEY or OPENROUTER_API_KEY)")

    logger.info(f"[{step_name}]   provider={cfg.provider} model={cfg.model}")

    start = time.time()
    response_text = None
    tokens_prompt = tokens_completion = None
    error_str = None
    model_label = cfg.model

    try:
        if cfg.provider == "openrouter":
            response_text, tokens_prompt, tokens_completion = _call_openrouter(
                cfg, system_prompt, user_prompt,
                temperature=temperature, max_tokens=max_tokens, step_name=step_name,
            )
        else:
            response_text, tokens_prompt, tokens_completion = _call_yandex(
                cfg, system_prompt, user_prompt,
                temperature=temperature, max_tokens=max_tokens, step_name=step_name,
            )
            # Use model URI for logging
            if cfg.folder_id:
                model_label = f"gpt://{cfg.folder_id}/{cfg.model}"
    except RuntimeError as e:
        error_str = str(e)
    except Exception as e:
        error_str = f"{type(e).__name__}: {e}"
        logger.error(f"[{step_name}]   Unexpected exception: {error_str}")
        logger.debug(traceback.format_exc())
    finally:
        duration_ms = int((time.time() - start) * 1000)
        if db_url:
            _save_log(
                db_url, course_id, model_label,
                system_prompt, user_prompt,
                response_text, tokens_prompt, tokens_completion, duration_ms, error_str,
            )

    if error_str:
        raise RuntimeError(f"LLM error ({step_name}): {error_str}")

    return response_text


# ── Text parsers (NO JSON — plain text / markdown) ──────────────────────────

def _parse_outline_text(text: str) -> tuple[str, list[str]]:
    """
    Parse outline response: extract course title and part titles from a numbered list.
    Expected format:
        НАЗВАНИЕ: Course Title
        1. Part one
        2. Part two
        ...
    """
    lines = text.strip().split("\n")

    title = ""
    parts: list[str] = []

    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue

        title_match = re.match(r'^НАЗВАНИЕ:\s*(.+)', stripped, re.IGNORECASE)
        if title_match:
            title = title_match.group(1).strip().strip('"«»')
            continue

        num_match = re.match(r'^\d+[\.\)]\s*(.+)', stripped)
        if num_match:
            part_name = num_match.group(1).strip().strip('"«»')
            if part_name:
                parts.append(part_name)

    if not title:
        for line in lines:
            stripped = line.strip()
            if stripped and not re.match(r'^\d+[\.\)]', stripped) and not re.match(r'^НАЗВАНИЕ:', stripped, re.IGNORECASE):
                title = stripped.strip('"«»')
                break

    if not title:
        title = "Учебный курс"

    parts = parts[:PARTS_COUNT]
    logger.info(f"  _parse_outline: title={title!r}, {len(parts)} parts")
    return title, parts


def _parse_lesson_text(text: str) -> dict:
    """
    Parse lesson response: extract content, key_points, and MCQ quiz from markdown.
    Quiz format: **В<N>:** question / A) ... B) ... C) ... D) ... / **Ответ:** X / **Пояснение:** ...
    """
    content = text.strip()
    key_points: list[str] = []
    quiz: list[dict] = []

    kp_match = re.search(r'###?\s*Ключевые тезисы', content)
    quiz_match = re.search(r'###?\s*Проверь себя', content)

    if kp_match:
        main_content = content[:kp_match.start()].strip()
    elif quiz_match:
        main_content = content[:quiz_match.start()].strip()
    else:
        main_content = content

    if kp_match:
        kp_end = quiz_match.start() if quiz_match else len(content)
        kp_section = content[kp_match.end():kp_end]
        for line in kp_section.strip().split("\n"):
            line = line.strip()
            bullet_match = re.match(r'^[-*•]\s*(.+)', line)
            if bullet_match:
                point = bullet_match.group(1).strip()
                if point:
                    key_points.append(point)

    if quiz_match:
        quiz_section = content[quiz_match.end():]

        # Split into question blocks by **В<N>:**
        blocks = re.split(r'\*\*В(\d+)[:\.\)]\*\*\s*', quiz_section)
        # blocks = ['prefix', '1', 'question block', '2', 'question block', ...]

        i = 1
        while i + 1 < len(blocks):
            block_text = blocks[i + 1].strip()
            lines = [ln.strip() for ln in block_text.split('\n')]

            question = ''
            options: list[str] = []
            correct = 0
            explanation = ''

            for line in lines:
                if not line:
                    continue
                # Option lines: A) ... B) ... C) ... D) ...
                opt_m = re.match(r'^([A-D])[.\)]\s+(.+)', line)
                if opt_m:
                    options.append(opt_m.group(2).strip())
                    continue
                # Answer: **Ответ:** A  (or without **)
                ans_m = re.match(r'^\*{0,2}Ответ[:\*]*\*{0,2}\s*:?\s*([A-D])', line)
                if ans_m:
                    correct = ord(ans_m.group(1)) - ord('A')
                    continue
                # Explanation: **Пояснение:** ...
                exp_m = re.match(r'^\*{0,2}Пояснение[:\*]*\*{0,2}\s*:?\s*(.+)', line)
                if exp_m:
                    explanation = exp_m.group(1).strip()
                    continue
                # First non-special line = question text
                if not question and not re.match(r'^\*{0,2}(Ответ|Пояснение)', line):
                    question = line

            if question and len(options) >= 2:
                quiz.append({
                    "question": question,
                    "options": options,
                    "correct": correct,
                    "explanation": explanation,
                })
            i += 2

    logger.info(f"  _parse_lesson: content={len(main_content)} chars, "
                f"key_points={len(key_points)}, quiz={len(quiz)}")

    return {
        "content": main_content,
        "key_points": key_points,
        "quiz": quiz,
    }


# ── Step 0: Классификация темы → контент-директива ───────────────────────────

def step_classify(
    topic: str,
    direction_id: str = "general",
    *,
    db_url: Optional[str] = None,
    course_id: Optional[str] = None,
) -> str:
    """
    Анализирует тему и формирует контент-директиву, которая инжектируется
    в системные промпты шагов 1–3, направляя стиль и содержание курса.
    """
    config = DIRECTION_CONFIGS.get(direction_id, DIRECTION_CONFIGS[DEFAULT_DIRECTION])

    logger.info(f"[step0:classify] topic={topic!r}, direction={direction_id}")

    user_prompt = CLASSIFY_USER.format(
        topic=topic,
        direction_name=config["name"],
    )

    result = _call_llm(
        CLASSIFY_SYSTEM, user_prompt,
        temperature=0.5,
        max_tokens=400,
        db_url=db_url,
        course_id=course_id,
        step_name="step0:classify",
        step_key="classify",
    )
    logger.info(f"[step0:classify] Directive generated: {len(result)} chars → {result[:120]!r}…")
    return result


# ── Step 1: Суммаризация ─────────────────────────────────────────────────────

def step_summarize(
    chunks: List[str],
    topic: str,
    direction_id: str = "general",
    *,
    topic_context: str = "",
    db_url: Optional[str] = None,
    course_id: Optional[str] = None,
) -> str:
    """Сжимает сырые чанки в структурированный конспект."""
    config = DIRECTION_CONFIGS.get(direction_id, DIRECTION_CONFIGS[DEFAULT_DIRECTION])
    used_chunks = chunks[:20]
    chunks_text = "\n\n---\n\n".join(used_chunks)
    total_chars = len(chunks_text)

    logger.info(f"[step1:summarize] direction={direction_id}, chunks={len(used_chunks)}, "
                f"total_input={total_chars} chars")

    if not chunks_text.strip():
        chunks_text = "(Материалы не предоставлены — используй общие знания по теме)"
        logger.warning("[step1:summarize] No chunks provided, LLM will use general knowledge")

    user_prompt = SUMMARIZE_USER.format(
        topic=topic,
        focus=config["summary_focus"],
        chunks=chunks_text,
    )

    system = SUMMARIZE_SYSTEM
    if topic_context:
        system += f"\n\n## Контекст темы (учитывай при анализе)\n{topic_context}"

    result = _call_llm(
        system, user_prompt,
        temperature=0.3,
        max_tokens=3000,
        db_url=db_url,
        course_id=course_id,
        step_name="step1:summarize",
        step_key="summarize",
    )
    logger.info(f"[step1:summarize] Summary generated: {len(result)} chars")
    return result


# ── Step 2: Генерация структуры (plain text) ────────────────────────────────

def step_outline(
    summary: str,
    topic: str,
    direction_id: str = "general",
    *,
    topic_context: str = "",
    db_url: Optional[str] = None,
    course_id: Optional[str] = None,
) -> tuple[str, list[str]]:
    """Генерирует заголовок курса + список из 10 частей (plain text, без JSON)."""
    config = DIRECTION_CONFIGS.get(direction_id, DIRECTION_CONFIGS[DEFAULT_DIRECTION])

    logger.info(f"[step2:outline] direction={config['name']}, target={PARTS_COUNT} parts")

    user_prompt = OUTLINE_USER.format(
        topic=topic,
        direction_name=config["name"],
        summary=summary,
        outline_guide=config["outline_guide"],
    )

    system = OUTLINE_SYSTEM
    if topic_context:
        system += f"\n\n## Контекст темы (строго соблюдай при составлении структуры)\n{topic_context}"

    response = _call_llm(
        system, user_prompt,
        temperature=0.4,
        max_tokens=1500,
        db_url=db_url,
        course_id=course_id,
        step_name="step2:outline",
        step_key="outline",
    )

    title, parts = _parse_outline_text(response)

    if len(parts) < 3:
        logger.warning(f"[step2:outline] Only {len(parts)} parts parsed, generating fallback titles")
        parts = [f"Часть {i}: {topic}" for i in range(1, PARTS_COUNT + 1)]

    logger.info(f"[step2:outline] Result: title={title!r}, {len(parts)} parts")
    for i, p in enumerate(parts, 1):
        logger.info(f"[step2:outline]   {i}. {p}")

    return title, parts


# ── Step 3: Генерация контента урока + Quiz ─────────────────────────────────

def step_lesson(
    part_title: str,
    part_number: int,
    course_title: str,
    topic: str,
    chunks: List[str],
    direction_id: str = "general",
    *,
    temperature: float = 0.7,
    tone_suffix: str = "",
    topic_context: str = "",
    db_url: Optional[str] = None,
    course_id: Optional[str] = None,
) -> dict:
    """Генерирует Markdown-контент + ключевые тезисы + 5 вопросов для одной части курса."""
    config = DIRECTION_CONFIGS.get(direction_id, DIRECTION_CONFIGS[DEFAULT_DIRECTION])
    used_chunks = chunks[:10]
    chunks_text = "\n\n---\n\n".join(used_chunks)

    step_label = f"step3:lesson:{part_number}:{part_title[:30]}"
    logger.info(f"[{step_label}] Generating: chunks={len(used_chunks)}, chars={len(chunks_text)}")

    if not chunks_text.strip():
        chunks_text = "(Релевантные материалы не найдены — напиши на основе общих знаний по теме)"
        logger.warning(f"[{step_label}] No chunks — LLM will use general knowledge")

    system = LESSON_SYSTEM
    if topic_context:
        system += f"\n\n## Контекст темы (строго следуй этим указаниям)\n{topic_context}"
    if tone_suffix:
        system += "\n" + tone_suffix

    user_prompt = LESSON_USER.format(
        course_title=course_title,
        part_number=part_number,
        part_title=part_title,
        topic=topic,
        chunks=chunks_text,
        section_style=config["section_style"],
        direction_name=config["name"],
        lesson_example=config.get("lesson_example", ""),
    )

    response = _call_llm(
        system, user_prompt,
        temperature=temperature,
        max_tokens=4000,
        db_url=db_url,
        course_id=course_id,
        step_name=step_label,
        step_key="lesson",
    )

    parsed = _parse_lesson_text(response)
    logger.info(f"[{step_label}] Done: {len(parsed['content'])} chars, "
                f"{len(parsed['key_points'])} key_points, {len(parsed['quiz'])} quiz")
    return parsed


# ── Параллельная генерация уроков ────────────────────────────────────────────

def generate_all_lessons(
    tasks: list,
    direction_id: str,
    *,
    temperature: float = 0.7,
    tone_suffix: str = "",
    topic_context: str = "",
    db_url: Optional[str] = None,
    course_id: Optional[str] = None,
    on_lesson_done=None,
) -> dict:
    """
    Генерирует контент для всех частей параллельно.

    Args:
        tasks: список кортежей (part_num, part_title, course_title, topic, chunks)
        on_lesson_done: опциональный callback(part_num, results_so_far) — вызывается
                        после каждого завершённого урока для сохранения частичного контента
    Returns:
        dict: {part_num: {"content": ..., "key_points": [...], "quiz": [...]}}
    """
    results: dict[int, dict] = {}
    start = time.time()

    logger.info(f"[generate_all_lessons] Starting {len(tasks)} parts "
                f"(max_workers={MAX_SECTION_WORKERS}, direction={direction_id})")
    for part_num, part_title, _, _, chunks in tasks:
        logger.info(f"  [part {part_num}] {part_title[:50]} ({len(chunks)} chunks)")

    with ThreadPoolExecutor(max_workers=MAX_SECTION_WORKERS) as pool:
        futures = {}
        for part_num, part_title, course_title, topic, chunks in tasks:
            future = pool.submit(
                step_lesson,
                part_title, part_num, course_title, topic, chunks, direction_id,
                temperature=temperature,
                tone_suffix=tone_suffix,
                topic_context=topic_context,
                db_url=db_url,
                course_id=course_id,
            )
            futures[future] = part_num

        for future in as_completed(futures):
            part_num = futures[future]
            try:
                results[part_num] = future.result()
                logger.info(f"  [part {part_num}] completed ({len(results)}/{len(tasks)})")
            except Exception as e:
                logger.error(f"  [part {part_num}] FAILED: {type(e).__name__}: {e}")
                logger.error(traceback.format_exc())
                results[part_num] = {
                    "content": f"Ошибка генерации раздела: {e}",
                    "key_points": [],
                    "quiz": [],
                }

            if on_lesson_done:
                try:
                    on_lesson_done(part_num, results)
                except Exception as cb_err:
                    logger.warning(f"  [part {part_num}] on_lesson_done error: {cb_err}")

    elapsed = time.time() - start
    ok = sum(1 for v in results.values() if "Ошибка" not in v.get("content", ""))
    logger.info(f"[generate_all_lessons] Done: {ok}/{len(tasks)} OK in {elapsed:.1f}s")
    return results


# ── Вспомогательные функции ──────────────────────────────────────────────────

def load_tone(db_url: str, tone_id: str) -> tuple[float, str]:
    """Загружает temperature и system_suffix тональности из БД."""
    temperature = 0.7
    suffix = ""
    logger.info(f"[load_tone] Loading tone_id={tone_id!r}")
    try:
        import psycopg2
        sync_url = db_url.replace("postgresql+asyncpg://", "postgresql://")
        conn = psycopg2.connect(sync_url)
        cur = conn.cursor()
        cur.execute("SELECT system_suffix, temperature FROM llm_tones WHERE id=%s", (tone_id,))
        row = cur.fetchone()
        if row:
            suffix = row[0] or ""
            temperature = float(row[1])
            logger.info(f"[load_tone] Found: temperature={temperature}, suffix={len(suffix)} chars")
        else:
            logger.warning(f"[load_tone] Tone {tone_id!r} not found in DB, using defaults")
        cur.close()
        conn.close()
    except Exception as e:
        logger.error(f"[load_tone] DB error: {type(e).__name__}: {e}")
    return temperature, suffix


def _save_log(db_url, course_id, model, system_prompt, user_prompt,
              response, tokens_prompt, tokens_completion, duration_ms, error):
    try:
        import psycopg2
        sync_url = db_url.replace("postgresql+asyncpg://", "postgresql://")
        conn = psycopg2.connect(sync_url)
        cur = conn.cursor()
        cur.execute(
            """INSERT INTO llm_logs
               (course_id, model, system_prompt, user_prompt, response,
                tokens_prompt, tokens_completion, duration_ms, error)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)""",
            (course_id, model, system_prompt, user_prompt, response,
             tokens_prompt, tokens_completion, duration_ms, error)
        )
        conn.commit()
        cur.close()
        conn.close()
    except Exception as e:
        logger.warning(f"Could not save LLM log: {e}")


def mock_course(topic: str) -> dict:
    """Заглушка курса при отсутствии API-ключа."""
    return {
        "title": f"Курс: {topic}",
        "description": f"Комплексный курс по теме «{topic}».",
        "learning_objectives": [
            f"Понять ключевые концепции {topic}",
            f"Применять знания {topic} на практике",
            "Проверить понимание через контрольные вопросы",
        ],
        "modules": [
            {
                "title": "Введение",
                "description": f"Обзор темы {topic}",
                "sections": [{
                    "title": "Начало работы",
                    "content": f"## Начало работы\n\nЭтот курс охватывает основы **{topic}**.\n\nВ ходе курса вы познакомитесь с ключевыми концепциями и научитесь применять их на практике.",
                    "key_points": ["Основные концепции", "Терминология", "Практическое применение"],
                    "quiz": [
                        {"question": f"Что такое {topic}?", "answer": f"{topic} — это область знаний, охватывающая ключевые концепции и практические навыки."},
                    ],
                }],
            }
        ],
        "conclusion": f"Вы завершили курс по теме «{topic}».",
    }

import json
import logging
import time
from typing import List, Optional
from .config import settings

logger = logging.getLogger(__name__)

DEFAULT_SYSTEM_PROMPT = "Ты — эксперт по разработке образовательных курсов. Всегда отвечай только валидным JSON."

DEFAULT_USER_PROMPT = """Ты — эксперт по разработке образовательных курсов. На основе предоставленных материалов создай подробный и структурированный учебный курс.

Тема курса: {topic}

Исходные материалы (релевантные фрагменты):
{context}

Создай курс в следующем JSON-формате:
{{
  "title": "Название курса",
  "description": "Краткое описание курса (2-3 предложения)",
  "learning_objectives": ["цель 1", "цель 2", "цель 3"],
  "modules": [
    {{
      "title": "Название модуля",
      "description": "Описание модуля",
      "sections": [
        {{
          "title": "Название раздела",
          "content": "Подробное содержание раздела (3-5 абзацев)",
          "key_points": ["ключевой тезис 1", "ключевой тезис 2"]
        }}
      ]
    }}
  ],
  "conclusion": "Заключение курса и дальнейшие шаги"
}}

Требования:
- Создай 3-5 модулей
- Каждый модуль должен содержать 2-4 раздела
- Контент должен быть образовательным, чётким и основанным на предоставленных материалах
- Верни ТОЛЬКО валидный JSON, без дополнительного текста"""


def _get_prompts_and_tone(db_url: str, tone_id: str) -> tuple[str, str, float]:
    """Load prompts and tone from DB, fallback to defaults."""
    system_prompt, user_prompt_tpl, temperature = DEFAULT_SYSTEM_PROMPT, DEFAULT_USER_PROMPT, 0.7
    try:
        import psycopg2
        sync_url = db_url.replace("postgresql+asyncpg://", "postgresql://")
        conn = psycopg2.connect(sync_url)
        cur = conn.cursor()
        cur.execute("SELECT system_prompt, user_prompt_template FROM prompts WHERE name='course'")
        row = cur.fetchone()
        if row:
            system_prompt, user_prompt_tpl = row[0], row[1]
        cur.execute("SELECT system_prompt_suffix, temperature FROM llm_tones WHERE id=%s", (tone_id,))
        tone = cur.fetchone()
        if tone:
            system_prompt += tone[0]
            temperature = float(tone[1])
        cur.close()
        conn.close()
    except Exception as e:
        logger.warning(f"Could not load prompts/tone from DB: {e}")
    return system_prompt, user_prompt_tpl, temperature


def _save_log(db_url: str, course_id: Optional[str], model: str, system_prompt: str,
              user_prompt: str, response: Optional[str], tokens_prompt: Optional[int],
              tokens_completion: Optional[int], duration_ms: int, error: Optional[str]):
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


def generate_course(topic: str, context_chunks: List[str],
                    course_id: Optional[str] = None, db_url: Optional[str] = None,
                    tone_id: str = "normal") -> dict:
    context = "\n\n---\n\n".join(context_chunks[:15])
    system_prompt, user_prompt_tpl, temperature = DEFAULT_SYSTEM_PROMPT, DEFAULT_USER_PROMPT, 0.7

    if db_url:
        system_prompt, user_prompt_tpl, temperature = _get_prompts_and_tone(db_url, tone_id)

    user_prompt = user_prompt_tpl.format(topic=topic, context=context)

    if not settings.yandex_api_key:
        logger.warning("YANDEX_API_KEY not set, using mock course")
        return _mock_course(topic)

    import requests as req_lib
    folder_id = settings.yandex_folder_id
    model_name = settings.yandex_llm_model
    model = f"gpt://{folder_id}/{model_name}" if folder_id else model_name
    url = f"{settings.yandex_api_base}/responses"
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Api-Key {settings.yandex_api_key}",
        "OpenAI-Project": folder_id,
    }

    logger.info(f"Calling LLM model={model} topic={topic!r} tone={tone_id} temperature={temperature}")
    start = time.time()
    error = None
    response_text = None
    tokens_prompt = tokens_completion = None

    try:
        resp = req_lib.post(url, headers=headers, json={
            "model": model,
            "instructions": system_prompt,
            "input": user_prompt,
            "temperature": temperature,
            "max_output_tokens": 4000,
        }, timeout=120)
        resp.raise_for_status()
        data = resp.json()
        response_text = data["output"][0]["content"][0]["text"].strip()
        usage = data.get("usage", {})
        tokens_prompt = usage.get("input_tokens")
        tokens_completion = usage.get("output_tokens")
        logger.info(f"LLM response received: {tokens_completion} completion tokens")
    except Exception as e:
        error = str(e)
        logger.error(f"LLM call failed: {e}")
    finally:
        duration_ms = int((time.time() - start) * 1000)
        if db_url:
            _save_log(db_url, course_id, model, system_prompt, user_prompt,
                      response_text, tokens_prompt, tokens_completion, duration_ms, error)

    if error:
        raise RuntimeError(f"LLM error: {error}")

    content = response_text
    if content.startswith("```"):
        content = content.split("```")[1]
        if content.startswith("json"):
            content = content[4:]
    return json.loads(content)


def _mock_course(topic: str) -> dict:
    return {
        "title": f"Курс: {topic}",
        "description": f"Комплексный курс по теме «{topic}».",
        "learning_objectives": [
            f"Понять ключевые концепции {topic}",
            f"Применять знания {topic} на практике",
        ],
        "modules": [
            {
                "title": "Введение",
                "description": f"Обзор темы {topic}",
                "sections": [{"title": "Начало работы",
                               "content": f"Этот курс охватывает основы {topic}.",
                               "key_points": ["Основные концепции", "Терминология"]}],
            }
        ],
        "conclusion": f"Вы завершили курс по теме «{topic}».",
    }

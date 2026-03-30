-- LLM call logs
CREATE TABLE IF NOT EXISTS llm_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
    model VARCHAR(100),
    system_prompt TEXT,
    user_prompt TEXT,
    response TEXT,
    tokens_prompt INTEGER,
    tokens_completion INTEGER,
    duration_ms INTEGER,
    error TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_llm_logs_course_id ON llm_logs(course_id);
CREATE INDEX IF NOT EXISTS idx_llm_logs_created_at ON llm_logs(created_at DESC);

-- Editable prompts
CREATE TABLE IF NOT EXISTS prompts (
    name VARCHAR(100) PRIMARY KEY,
    system_prompt TEXT NOT NULL,
    user_prompt_template TEXT NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO prompts (name, system_prompt, user_prompt_template) VALUES (
    'course',
    'Ты — эксперт по разработке образовательных курсов. Всегда отвечай только валидным JSON.',
    E'Ты — эксперт по разработке образовательных курсов. На основе предоставленных материалов создай подробный и структурированный учебный курс.\n\nТема курса: {topic}\n\nИсходные материалы (релевантные фрагменты):\n{context}\n\nСоздай курс в следующем JSON-формате:\n{{\n  "title": "Название курса",\n  "description": "Краткое описание курса (2-3 предложения)",\n  "learning_objectives": ["цель 1", "цель 2", "цель 3"],\n  "modules": [\n    {{\n      "title": "Название модуля",\n      "description": "Описание модуля",\n      "sections": [\n        {{\n          "title": "Название раздела",\n          "content": "Подробное содержание раздела (3-5 абзацев)",\n          "key_points": ["ключевой тезис 1", "ключевой тезис 2"]\n        }}\n      ]\n    }}\n  ],\n  "conclusion": "Заключение курса и дальнейшие шаги"\n}}\n\nТребования:\n- Создай 3-5 модулей\n- Каждый модуль должен содержать 2-4 раздела\n- Контент должен быть образовательным, чётким и основанным на предоставленных материалах\n- Верни ТОЛЬКО валидный JSON, без дополнительного текста'
) ON CONFLICT DO NOTHING;

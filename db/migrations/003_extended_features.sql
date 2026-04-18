-- ============================================================
-- Migration 003: Extended features
-- Adds: email verification, course favorites, progress,
--        community, notifications, tones, directions
-- ============================================================

-- 1. Email verification ---------------------------------------------------

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS email_verification_tokens (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token       VARCHAR(255) UNIQUE NOT NULL,
    expires_at  TIMESTAMPTZ NOT NULL,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_evt_token ON email_verification_tokens(token);
CREATE INDEX IF NOT EXISTS idx_evt_user  ON email_verification_tokens(user_id);


-- 2. LLM tones & course directions (referenced but missing) ---------------

CREATE TABLE IF NOT EXISTS llm_tones (
    id              VARCHAR(50) PRIMARY KEY,
    title           VARCHAR(100) NOT NULL,
    description     TEXT,
    system_suffix   TEXT DEFAULT '',
    temperature     FLOAT DEFAULT 0.7,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO llm_tones (id, title, description, temperature) VALUES
    ('normal',    'Нейтральный',    'Стандартный стиль изложения',                  0.7),
    ('formal',    'Академический',   'Формальный, научный стиль',                    0.4),
    ('friendly',  'Дружелюбный',     'Простой, неформальный стиль',                  0.9),
    ('concise',   'Лаконичный',      'Минимум воды, максимум сути',                  0.3)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS course_directions (
    id          VARCHAR(50) PRIMARY KEY,
    title       VARCHAR(100) NOT NULL,
    description TEXT,
    icon        VARCHAR(50),
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO course_directions (id, title, description, icon) VALUES
    ('general',     'Общий курс',           'Обзорный курс по теме',                     'BookOpen'),
    ('deep-dive',   'Глубокое погружение',   'Детальный разбор с примерами',               'Search'),
    ('practical',   'Практический',          'Упор на практику и упражнения',              'Wrench'),
    ('exam-prep',   'Подготовка к экзамену', 'Структурированная подготовка к аттестации',   'GraduationCap'),
    ('quick-start', 'Быстрый старт',        'Краткое введение для начинающих',             'Zap')
ON CONFLICT (id) DO NOTHING;


-- 3. Course favorites -----------------------------------------------------

CREATE TABLE IF NOT EXISTS course_favorites (
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id   UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, course_id)
);


-- 4. Course progress ------------------------------------------------------

CREATE TABLE IF NOT EXISTS course_progress (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id   UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    section_key VARCHAR(100) NOT NULL,
    completed   BOOLEAN DEFAULT TRUE,
    updated_at  TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (user_id, course_id, section_key)
);
CREATE INDEX IF NOT EXISTS idx_cp_user_course ON course_progress(user_id, course_id);


-- 5. Community (published courses & likes) --------------------------------

CREATE TABLE IF NOT EXISTS published_courses (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id       UUID UNIQUE NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    author_name     VARCHAR(255),
    tags            TEXT[] DEFAULT '{}',
    likes           INTEGER DEFAULT 0,
    views           INTEGER DEFAULT 0,
    published_at    TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pc_user ON published_courses(user_id);

CREATE TABLE IF NOT EXISTS course_likes (
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    published_course_id UUID NOT NULL REFERENCES published_courses(id) ON DELETE CASCADE,
    created_at          TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, published_course_id)
);


-- 6. Notifications --------------------------------------------------------

CREATE TABLE IF NOT EXISTS notifications (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type        VARCHAR(20) DEFAULT 'info',   -- info, success, warning, error
    title       VARCHAR(255) NOT NULL,
    message     TEXT,
    read        BOOLEAN DEFAULT FALSE,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, created_at DESC);

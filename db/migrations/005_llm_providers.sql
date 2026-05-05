-- LLM provider configurations (Yandex Cloud, OpenRouter, etc.)
CREATE TABLE IF NOT EXISTS llm_providers (
    id VARCHAR(50) PRIMARY KEY,
    display_name VARCHAR(100) NOT NULL,
    api_key TEXT DEFAULT '',
    api_base TEXT DEFAULT '',
    extra_config JSONB DEFAULT '{}',
    enabled BOOLEAN DEFAULT FALSE,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO llm_providers (id, display_name, api_base, enabled) VALUES
  ('yandex',      'Yandex Cloud AI Studio', 'https://ai.api.cloud.yandex.net/v1', FALSE),
  ('openrouter',  'OpenRouter',             'https://openrouter.ai/api/v1',        FALSE)
ON CONFLICT DO NOTHING;

-- Per-step LLM routing: which provider+model to use for each generation step
CREATE TABLE IF NOT EXISTS llm_step_configs (
    step_name  VARCHAR(50) PRIMARY KEY,
    provider_id VARCHAR(50) REFERENCES llm_providers(id) DEFAULT 'yandex',
    model      VARCHAR(200) NOT NULL DEFAULT '',
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Default: Yandex for all steps (overridden from admin panel)
INSERT INTO llm_step_configs (step_name, provider_id, model) VALUES
  ('summarize', 'yandex', 'deepseek-v32/latest'),
  ('outline',   'yandex', 'deepseek-v32/latest'),
  ('lesson',    'yandex', 'deepseek-v32/latest')
ON CONFLICT DO NOTHING;

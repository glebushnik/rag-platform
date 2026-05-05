-- Step 0: Topic classification — добавляем шаг классификации темы
INSERT INTO llm_step_configs (step_name, provider_id, model) VALUES
  ('classify', 'yandex', 'deepseek-v32/latest')
ON CONFLICT DO NOTHING;

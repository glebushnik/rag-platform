# Артефакты тестирования

Каталог содержит исполняемые и описательные материалы тестирования, на которые ссылаются документы по разделу тестирования ВКР:

- `unit/test_chunker.py` — unit-тесты pytest для модуля чанкинга и контрактов отдельных компонентов.
- `unit/test_source_parsers.py` — unit-тесты обработки источников: TXT, Word DOCX, PPTX, PDF и URL.
- `unit/test_embedding_contract.py` — регрессионные тесты записи embeddings в `pgvector` и повторной обработки chunks.
- `integration/test_project_contracts.py` — интеграционные и контрактные pytest-проверки Docker Compose, gateway, API endpoint-ов, миграций и полноты материалов тестирования.
- `ui/ui_manual_test_cases.md` — 40 ручных тест-кейсов интерфейса и удобства использования.
- `load/load_test_cases.md` — 40 нагрузочных тест-кейсов.
- `test_case_catalog.md` — общий каталог из 160 тест-кейсов по unit-тестированию, интеграционному/API-тестированию, тестированию интерфейса и удобства использования, нагрузочному тестированию.
- `api_health_check.py` — smoke-проверка health endpoint-ов запущенного Docker Compose-стека.
- `run_static_checks.sh` — общий скрипт проверки Docker Compose, Python-модулей, тестовых скриптов, pytest, сборки auth-service и frontend build.
- `load/growinai_load_test.js` — k6-сценарий нагрузки для авторизованных read-only операций.

Дополнительно в план тестирования включены существующие проектные скрипты `../e2e_test.sh` и `../test_yandex_llm.py`.

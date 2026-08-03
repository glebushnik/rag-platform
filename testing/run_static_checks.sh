#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

echo "== проверка docker compose config =="
JWT_SECRET="test-only-secret-with-at-least-32-characters" \
  docker compose config >/tmp/rag-platform-compose-config.yml
echo "OK"

echo "== синтаксическая проверка Python =="
python3 -m py_compile $(find gateway ingestion-service parser-ocr-service embedding-service retrieval-service course-builder-service email-service notifications-service shared -name '*.py' -not -path '*/__pycache__/*')
echo "OK"

echo "== синтаксис тестовых скриптов =="
bash -n e2e_test.sh
python3 -m py_compile test_yandex_llm.py
echo "OK"

echo "== unit- и интеграционные тесты =="
python3 -m pytest -q testing/unit testing/integration

echo "== сборка auth-service =="
(cd auth-service && mvn -q test)

echo "== сборка frontend =="
(cd frontend && npm run build)

# GrowinAI RAG Platform

GrowinAI — учебная микросервисная платформа, которая принимает пользовательские
материалы, извлекает из них текст, строит векторный индекс и генерирует на их
основе учебные курсы, тесты и PDF-экспорт.

Репозиторий предназначен для локальной разработки и демонстрации. Конфигурацию
Docker Compose нельзя публиковать в интернет без отдельного production-контура,
TLS, сетевой изоляции внутренних сервисов и управления секретами.

## Возможности

- регистрация, вход, профиль и JWT-аутентификация;
- загрузка PDF, DOCX, PPTX и TXT, а также импорт URL;
- OCR для PDF без текстового слоя;
- разбиение текста на фрагменты и построение embeddings;
- семантический поиск по pgvector;
- поэтапная генерация структуры и содержимого курса;
- тесты с вариантами ответов, рейтинг результатов и прогресс обучения;
- публикация курсов в сообществе, избранное и уведомления;
- административная настройка LLM-провайдеров и этапов генерации;
- экспорт курса в PDF.

## Архитектура

```text
Browser -> frontend (:3000) -> gateway (:8000)
                               |-> auth-service (:8080)
                               |-> ingestion-service (:8001) -> parser-ocr worker
                               |-> embedding-service (:8003)
                               |-> retrieval-service (:8004)
                               |-> course-builder-service (:8005)
                               |-> email-service (:8006)
                               `-> notifications-service (:8007)

PostgreSQL + pgvector <- сервисы -> Redis/Celery
```

| Компонент | Технологии | Назначение |
|---|---|---|
| `frontend` | React, TypeScript, Vite, Tailwind CSS | Пользовательский интерфейс |
| `gateway` | FastAPI, HTTPX, PyJWT | Маршрутизация и проверка access token |
| `auth-service` | Spring Boot, Spring Security, JPA | Пользователи, пароли и refresh token |
| `ingestion-service` | FastAPI, Celery | Приём и учёт источников |
| `parser-ocr-service` | Celery, PyMuPDF, Tesseract | Парсинг, OCR и чанкинг |
| `embedding-service` | FastAPI, sentence-transformers | Векторизация фрагментов |
| `retrieval-service` | FastAPI, pgvector | Семантический поиск |
| `course-builder-service` | FastAPI, LLM API, WeasyPrint | Генерация курсов, тесты и PDF |
| `email-service` | FastAPI, SMTP | Подтверждение email |
| `notifications-service` | FastAPI, Redis Pub/Sub | Уведомления |

Подробное описание Java-сервиса: [`auth-service/AUTH_SERVICE.md`](auth-service/AUTH_SERVICE.md).

## Быстрый запуск

Понадобятся Docker с Compose v2 и OpenSSL. Для локальных проверок вне Docker
также нужны Python 3.11+, Node.js 20 LTS или 22 LTS, Java 21 и Maven 3.9+.

1. Создайте локальную конфигурацию:

   ```bash
   cp .env.example .env
   openssl rand -hex 32
   ```

   Вставьте результат второй команды в `JWT_SECRET` внутри `.env`. Не используйте
   пример из репозитория как реальный секрет.

2. При необходимости заполните `YANDEX_API_KEY` и `YANDEX_FOLDER_ID`. Без
   настроенного LLM-провайдера инфраструктура запустится, но генерация курса не
   завершится.

3. Соберите и запустите стек:

   ```bash
   docker compose up --build -d
   python3 testing/api_health_check.py
   ```

4. Откройте:

   - приложение — <http://localhost:3000>;
   - gateway OpenAPI — <http://localhost:8000/docs>;
   - MailHog — <http://localhost:8025>.

Все опубликованные Compose-порты привязаны к `127.0.0.1`. Внутри Docker сервисы
обращаются друг к другу по именам из `docker-compose.yml`.

Остановка без удаления данных:

```bash
docker compose down
```

Команда `docker compose down -v` удалит PostgreSQL и загруженные файлы; запускайте
её только если данные действительно больше не нужны.

## Локальная разработка frontend

```bash
cd frontend
npm ci
npm run dev
```

Dev-сервер Vite и Compose-версия frontend используют порт 3000, поэтому их не
следует запускать одновременно. В Compose собранные файлы отдаёт Nginx.

## Проверки

Перед первым локальным запуском общего набора установите frontend-зависимости:

```bash
cd frontend && npm ci && cd ..
bash testing/run_static_checks.sh
```

Скрипт проверяет Docker Compose, синтаксис Python и shell, запускает pytest,
собирает `auth-service` через Maven и выполняет production build frontend.

Дополнительные проверки:

```bash
ruff check --select E4,E7,E9,F gateway ingestion-service parser-ocr-service embedding-service \
  retrieval-service course-builder-service email-service notifications-service \
  shared test_yandex_llm.py testing

cd frontend && npm audit --omit=dev
```

На 3 августа 2026 года `npm audit` сообщает об advisory
[GHSA-qwww-vcr4-c8h2](https://github.com/advisories/GHSA-qwww-vcr4-c8h2) в
`react-router`. Он относится только к экспериментальным RSC API, которые этот
SPA не использует; совместимой исправленной версии `react-router-dom` 7 пока нет.

Полный e2e-сценарий требует запущенного стека и рабочего LLM-провайдера:

```bash
./e2e_test.sh
```

Описание тестов и ручных сценариев находится в [`testing/README.md`](testing/README.md).

## Переменные окружения

| Переменная | Обязательна | Назначение |
|---|---:|---|
| `JWT_SECRET` | да | Общий HMAC-ключ для auth-service и gateway; минимум 32 случайных байта |
| `YANDEX_API_KEY` | для Yandex LLM | Ключ Yandex AI Studio |
| `YANDEX_FOLDER_ID` | для Yandex LLM | Идентификатор каталога Yandex Cloud |
| `YANDEX_LLM_MODEL` | нет | Модель генерации по умолчанию |
| `OPENROUTER_API_KEY` | для OpenRouter | Альтернативный ключ LLM-провайдера |
| `EMBEDDING_MODEL` | нет | Локальная модель sentence-transformers |

Не коммитьте `.env`: репозиторий отслеживает только безопасный шаблон
`.env.example`.

## Ограничения

- access token не имеет server-side blacklist и действует до истечения срока;
- logout принимает `userId` из query-параметра и пока не сверяет его с
  идентификатором аутентифицированного пользователя;
- новый вход инвалидирует предыдущий refresh token пользователя, поэтому
  одновременные сессии на нескольких устройствах не поддерживаются;
- отправка письма подтверждения не вызывается автоматически из регистрации —
  доступна повторная отправка через email-service;
- миграции из `db/migrations` автоматически применяются PostgreSQL только при
  создании нового volume;
- внутренние сервисы доверяют заголовкам идентичности от gateway, поэтому в
  production их нельзя публиковать напрямую.

## Структура репозитория

```text
db/migrations/           SQL-миграции PostgreSQL
shared/                  общие Python-схемы
testing/                 unit, integration, UI и load-материалы
<service>/Dockerfile     контейнер каждого сервиса
docker-compose.yml       локальная оркестрация
```

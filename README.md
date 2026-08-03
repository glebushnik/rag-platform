# GrowinAI RAG Platform

GrowinAI — микросервисная платформа для создания учебных курсов на основе
пользовательских материалов. Система принимает документы и веб-страницы,
извлекает и индексирует их содержимое, находит релевантный контекст с помощью
векторного поиска и передаёт его LLM для генерации структуры и уроков курса.

Проект объединяет полный RAG-конвейер: ingestion, OCR, chunking, embeddings,
semantic retrieval и генерацию учебного контента. Пользователь работает с
источниками и курсами через React-интерфейс, а взаимодействие с backend
проходит через единый API gateway.

## Функциональность

- регистрация, аутентификация по JWT и управление профилем;
- загрузка PDF, DOCX, PPTX и TXT;
- импорт и обработка содержимого веб-страниц;
- OCR для документов без доступного текстового слоя;
- разбиение текста на перекрывающиеся фрагменты;
- построение embeddings и хранение векторов в PostgreSQL с pgvector;
- семантический поиск по выбранным источникам;
- генерация структуры курса и содержимого отдельных уроков;
- настройка LLM-провайдеров, моделей, промптов и этапов генерации;
- тесты по материалам курса, прогресс обучения и таблица результатов;
- избранные курсы, публикация в сообществе и уведомления;
- экспорт курса в PDF.

## Архитектура

```text
Browser
   |
   v
frontend / Nginx :3000
   |
   v
gateway :8000
   |-- auth-service :8080
   |-- ingestion-service :8001
   |-- embedding-service :8003
   |-- retrieval-service :8004
   |-- course-builder-service :8005
   |-- email-service :8006
   `-- notifications-service :8007

ingestion-service
   |
   v
Redis / Celery --> parser-ocr-service --> embedding-service
                                             |
                                             v
                                  PostgreSQL + pgvector
```

Gateway проверяет access token, формирует заголовки идентичности пользователя и
маршрутизирует запросы во внутренние сервисы. Frontend обращается к относительному
пути `/api`: Vite проксирует его на gateway при локальной разработке, а Nginx —
при запуске через Docker Compose.

### Обработка источника

1. `ingestion-service` сохраняет метаданные источника и файл в общем volume.
2. Задача разбора отправляется в очередь Celery через Redis.
3. `parser-ocr-service` извлекает текст, при необходимости выполняет OCR и
   разбивает результат на фрагменты.
4. `embedding-service` вычисляет векторы фрагментов и сохраняет их в таблицу
   `chunks`.
5. После успешной индексации источник получает статус `ready`.

### Генерация курса

1. `course-builder-service` принимает тему, параметры курса и выбранные
   источники.
2. `retrieval-service` строит embedding запроса и выполняет поиск ближайших
   фрагментов по расстоянию pgvector.
3. Найденный контекст используется для классификации темы, составления плана и
   генерации уроков.
4. Результат сохраняется поэтапно, поэтому frontend может отображать прогресс
   генерации.

## Сервисы

| Компонент | Порт | Назначение |
|---|---:|---|
| `frontend` | 3000 | React SPA, собранный Vite и опубликованный через Nginx |
| `gateway` | 8000 | Единая точка входа, JWT-проверка и маршрутизация |
| `auth-service` | 8080 | Пользователи, BCrypt-пароли, access и refresh token |
| `ingestion-service` | 8001 | Загрузка файлов и URL, управление источниками |
| `parser-ocr-service` | — | Celery worker для парсинга, OCR и chunking |
| `embedding-service` | 8003 | Векторизация и сохранение фрагментов |
| `retrieval-service` | 8004 | Семантический поиск по pgvector |
| `course-builder-service` | 8005 | RAG-оркестрация, генерация курсов, тесты и PDF |
| `email-service` | 8006 | Отправка и подтверждение email |
| `notifications-service` | 8007 | Пользовательские уведомления |
| `PostgreSQL + pgvector` | 5432 | Основные данные и векторный индекс |
| `Redis` | 6379 | Celery broker/backend и Pub/Sub |
| `MailHog` | 8025 | Локальный просмотр отправленных писем |

Основной стек: React 18, TypeScript, Vite, FastAPI, Spring Boot 3, Java 21,
PostgreSQL 16, pgvector, Redis, Celery, sentence-transformers и Docker Compose.

## Запуск через Docker Compose

### Требования

- Docker Engine или Docker Desktop;
- Docker Compose v2;
- OpenSSL для генерации JWT-секрета.

### 1. Подготовка переменных окружения

```bash
cp .env.example .env
openssl rand -hex 32
```

Вставьте результат второй команды в `.env`:

```dotenv
JWT_SECRET=<случайная строка>
```

Для генерации курсов также укажите действующие `YANDEX_API_KEY` и
`YANDEX_FOLDER_ID` либо настройте другого LLM-провайдера в административном
разделе приложения.

### 2. Сборка и запуск

```bash
docker compose up --build -d
```

Первый запуск занимает больше времени, поскольку Docker собирает сервисы и
загружает модель embeddings.

### 3. Проверка состояния

```bash
docker compose ps
python3 testing/api_health_check.py
```

После запуска доступны:

- приложение: <http://localhost:3000>;
- OpenAPI gateway: <http://localhost:8000/docs>;
- MailHog: <http://localhost:8025>.

Все опубликованные порты привязаны к `127.0.0.1`. Внутри Compose сервисы
обращаются друг к другу по DNS-именам контейнеров.

## Управление контейнерами

Просмотр общих логов:

```bash
docker compose logs -f
```

Логи отдельного сервиса:

```bash
docker compose logs -f course-builder-service
```

Перезапуск сервиса:

```bash
docker compose restart gateway
```

Остановка стека с сохранением данных:

```bash
docker compose down
```

Удаление контейнеров вместе с PostgreSQL и загруженными файлами:

```bash
docker compose down -v
```

Последняя команда удаляет volumes `postgres_data` и `uploads_data`.

## Конфигурация

| Переменная | Обязательность | Назначение |
|---|---|---|
| `JWT_SECRET` | обязательна | Общий HMAC-ключ для auth-service и gateway |
| `YANDEX_API_KEY` | для Yandex LLM | API-ключ провайдера |
| `YANDEX_FOLDER_ID` | для Yandex LLM | Идентификатор каталога Yandex Cloud |
| `YANDEX_LLM_MODEL` | опциональна | Модель, используемая для генерации |
| `EMBEDDING_MODEL` | опциональна | Модель sentence-transformers для индексации и поиска |

Файл `.env` предназначен только для локальной конфигурации и исключён из Git.
Шаблон допустимых переменных находится в `.env.example`.

## Локальная разработка frontend

```bash
cd frontend
npm ci
npm run dev
```

Vite запускается на <http://localhost:3000> и проксирует запросы `/api` на
`http://localhost:8000`. Gateway и необходимые backend-сервисы при этом должны
быть доступны отдельно или запущены через Compose.

Production-сборка frontend:

```bash
cd frontend
npm run build
```

## Проверка проекта

Перед общим прогоном установите frontend-зависимости:

```bash
cd frontend
npm ci
cd ..
bash testing/run_static_checks.sh
```

Скрипт проверяет конфигурацию Docker Compose, синтаксис Python и shell, запускает
unit- и integration-тесты, Maven-тесты `auth-service` и production-сборку
frontend.

Для e2e-проверки необходимы запущенный стек и настроенный LLM-провайдер:

```bash
./e2e_test.sh
```

Описание тестовой структуры и ручных сценариев находится в
[`testing/README.md`](testing/README.md).

## Данные и миграции

- `postgres_data` хранит базу PostgreSQL;
- `uploads_data` хранит загруженные документы;
- SQL-миграции расположены в `db/migrations`;
- Compose подключает миграции к `docker-entrypoint-initdb.d`, поэтому они
  автоматически выполняются при создании нового PostgreSQL volume.

## Структура репозитория

```text
auth-service/                Spring Boot-сервис аутентификации
gateway/                     API gateway на FastAPI
ingestion-service/           приём и регистрация источников
parser-ocr-service/          Celery worker для парсинга и OCR
embedding-service/           построение embeddings
retrieval-service/           векторный поиск
course-builder-service/      генерация и управление курсами
email-service/               подтверждение email
notifications-service/       уведомления
frontend/                    React-приложение и Nginx-конфигурация
db/migrations/               схема и миграции PostgreSQL
shared/                      общие Python-схемы
testing/                     автоматизированные и ручные проверки
docker-compose.yml           локальная оркестрация сервисов
```

Подробное описание устройства и API Java-сервиса находится в
[`auth-service/AUTH_SERVICE.md`](auth-service/AUTH_SERVICE.md).

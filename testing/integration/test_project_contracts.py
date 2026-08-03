from pathlib import Path

import pytest


ROOT = Path(__file__).resolve().parents[2]


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


@pytest.mark.parametrize(
    "service",
    [
        "postgres:",
        "redis:",
        "auth-service:",
        "gateway:",
        "ingestion-service:",
        "parser-ocr-service:",
        "embedding-service:",
        "retrieval-service:",
        "course-builder-service:",
        "email-service:",
        "notifications-service:",
        "mailhog:",
        "frontend:",
    ],
)
def test_docker_compose_объявляет_основной_сервис(service):
    assert service in read("docker-compose.yml")


@pytest.mark.parametrize(
    "fragment",
    [
        "pgvector/pgvector:pg16",
        "redis:7-alpine",
        "condition: service_healthy",
        "uploads_data:",
        "postgres_data:",
        "JWT_SECRET",
        "DATABASE_URL",
        "CELERY_BROKER_URL",
        "RETRIEVAL_SERVICE_URL",
        "YANDEX_API_KEY",
    ],
)
def test_docker_compose_содержит_инфраструктурный_контракт(fragment):
    assert fragment in read("docker-compose.yml")


@pytest.mark.parametrize(
    ("prefix", "target"),
    [
        ("/api/auth", "auth_service_url"),
        ("/api/sources", "ingestion_service_url"),
        ("/api/ingest", "ingestion_service_url"),
        ("/api/embeddings", "embedding_service_url"),
        ("/api/search", "retrieval_service_url"),
        ("/api/courses", "course_builder_service_url"),
        ("/api/favorites", "course_builder_service_url"),
        ("/api/community", "course_builder_service_url"),
        ("/api/directions", "course_builder_service_url"),
        ("/api/tones", "course_builder_service_url"),
        ("/api/admin", "course_builder_service_url"),
        ("/api/email", "email_service_url"),
        ("/api/notifications", "notifications_service_url"),
    ],
)
def test_api_шлюз_покрывает_контракты_frontend_api(prefix, target):
    gateway = read("gateway/app/main.py")
    assert prefix in gateway
    assert target in gateway


@pytest.mark.parametrize(
    "fragment",
    [
        '("POST", "/api/auth/register")',
        '("POST", "/api/auth/login")',
        '("POST", "/api/auth/refresh")',
        '("GET", "/api/auth/health")',
        '("GET", "/api/email/verify/")',
        '("GET", "/health")',
        "Authorization required",
        "Invalid token",
        '"X-User-Id": payload.get("sub", "")',
        '"X-User-Email": payload.get("email", "")',
        '"X-User-Role": payload.get("role", "USER")',
        "httpx.ConnectError",
        "httpx.ReadTimeout",
    ],
)
def test_api_шлюз_содержит_контракт_авторизации_и_ошибок(fragment):
    assert fragment in read("gateway/app/main.py")


@pytest.mark.parametrize(
    ("path", "fragment"),
    [
        ("auth-service/src/main/java/com/ragplatform/auth/controller/AuthController.java", '@PostMapping("/register")'),
        ("auth-service/src/main/java/com/ragplatform/auth/controller/AuthController.java", '@PostMapping("/login")'),
        ("auth-service/src/main/java/com/ragplatform/auth/controller/AuthController.java", '@PostMapping("/refresh")'),
        ("auth-service/src/main/java/com/ragplatform/auth/controller/AuthController.java", '@PostMapping("/logout")'),
        ("auth-service/src/main/java/com/ragplatform/auth/controller/AuthController.java", '@GetMapping("/validate")'),
        ("auth-service/src/main/java/com/ragplatform/auth/controller/AuthController.java", '@GetMapping("/profile")'),
        ("auth-service/src/main/java/com/ragplatform/auth/controller/AuthController.java", '@PutMapping("/profile")'),
        ("auth-service/src/main/java/com/ragplatform/auth/controller/AuthController.java", '@PostMapping("/change-password")'),
        ("ingestion-service/app/main.py", '@app.post("/api/sources/upload"'),
        ("ingestion-service/app/main.py", '@app.post("/api/sources/url"'),
        ("ingestion-service/app/main.py", '@app.get("/api/sources"'),
        ("ingestion-service/app/main.py", '@app.delete("/api/sources/{source_id}"'),
        ("retrieval-service/app/main.py", '@app.post("/api/search"'),
        ("embedding-service/app/main.py", '@app.post("/api/embeddings/embed"'),
        ("course-builder-service/app/main.py", '@app.post("/api/courses"'),
        ("course-builder-service/app/main.py", '@app.get("/api/courses"'),
        ("course-builder-service/app/main.py", '@app.get("/api/courses/{course_id}"'),
        ("course-builder-service/app/main.py", '@app.delete("/api/courses/{course_id}"'),
        ("course-builder-service/app/main.py", '@app.get("/api/courses/{course_id}/export/pdf")'),
        ("course-builder-service/app/main.py", '@app.get("/api/courses/{course_id}/quiz")'),
        ("course-builder-service/app/main.py", '@app.post("/api/courses/{course_id}/quiz/submit")'),
        ("course-builder-service/app/main.py", '@app.get("/api/courses/{course_id}/quiz/leaderboard")'),
        ("course-builder-service/app/main.py", '@app.put("/api/courses/{course_id}/progress")'),
        ("course-builder-service/app/main.py", '@app.post("/api/courses/{course_id}/favorite"'),
        ("course-builder-service/app/main.py", '@app.post("/api/courses/{course_id}/publish"'),
        ("course-builder-service/app/main.py", '@app.get("/api/community")'),
        ("course-builder-service/app/main.py", '@app.post("/api/community/courses"'),
        ("course-builder-service/app/main.py", '@app.post("/api/community/courses/{pub_id}/like"'),
        ("course-builder-service/app/main.py", '@app.get("/api/admin/llm-providers"'),
        ("course-builder-service/app/main.py", '@app.put("/api/admin/llm-step-configs/{step_name}"'),
        ("notifications-service/app/main.py", '@app.get("/api/notifications")'),
        ("notifications-service/app/main.py", '@app.put("/api/notifications/{notif_id}/read")'),
        ("notifications-service/app/main.py", '@app.delete("/api/notifications/{notif_id}"'),
        ("email-service/app/main.py", '@app.post("/api/email/send-verification")'),
        ("email-service/app/main.py", '@app.get("/api/email/verify/{token}")'),
        ("email-service/app/main.py", '@app.post("/api/email/resend-verification")'),
    ],
)
def test_backend_endpoint_ы_покрывают_пользовательские_сценарии(path, fragment):
    assert fragment in read(path)


@pytest.mark.parametrize(
    "fragment",
    [
        "CREATE TABLE IF NOT EXISTS users",
        "CREATE TABLE IF NOT EXISTS refresh_tokens",
        "CREATE TABLE IF NOT EXISTS sources",
        "CREATE TABLE IF NOT EXISTS chunks",
        "CREATE TABLE IF NOT EXISTS courses",
        "CREATE TABLE IF NOT EXISTS course_sources",
        "CREATE TABLE IF NOT EXISTS email_verification_tokens",
        "CREATE TABLE IF NOT EXISTS course_favorites",
        "CREATE TABLE IF NOT EXISTS course_progress",
        "CREATE TABLE IF NOT EXISTS published_courses",
        "CREATE TABLE IF NOT EXISTS course_likes",
        "CREATE TABLE IF NOT EXISTS notifications",
        "CREATE TABLE IF NOT EXISTS quiz_results",
        "CREATE INDEX IF NOT EXISTS chunks_embedding_idx",
        "CREATE INDEX IF NOT EXISTS idx_sources_user_id",
        "CREATE INDEX IF NOT EXISTS idx_courses_user_id",
        "CREATE INDEX IF NOT EXISTS idx_quiz_results_leaderboard",
    ],
)
def test_миграции_базы_данных_покрывают_функциональные_требования(fragment):
    migrations = "\n".join(
        path.read_text(encoding="utf-8")
        for path in sorted((ROOT / "db" / "migrations").glob("*.sql"))
    )
    assert fragment in migrations


@pytest.mark.parametrize(
    ("path", "fragment"),
    [
        ("frontend/src/api/client.ts", "Authorization"),
        ("frontend/src/api/client.ts", "Bearer"),
        ("frontend/src/api/client.ts", "status === 401"),
        ("frontend/src/api/sources.ts", "/sources/upload"),
        ("frontend/src/api/sources.ts", "/sources/url"),
        ("frontend/src/api/courses.ts", "/courses"),
        ("frontend/src/api/courses.ts", "/courses/favorites"),
        ("frontend/src/api/courses.ts", "/progress"),
        ("frontend/src/api/courses.ts", "/export/pdf"),
        ("frontend/src/api/courses.ts", "/quiz"),
        ("frontend/src/api/courses.ts", "/quiz/submit"),
        ("frontend/src/api/courses.ts", "/quiz/leaderboard"),
        ("frontend/src/api/courses.ts", "/directions"),
        ("frontend/src/api/courses.ts", "/tones"),
        ("frontend/src/api/courses.ts", "/admin/llm-providers"),
        ("frontend/src/api/community.ts", "/community/courses"),
        ("frontend/src/api/community.ts", "/like"),
        ("frontend/src/api/notifications.ts", "/notifications"),
        ("frontend/src/api/profile.ts", "/auth/profile"),
        ("frontend/src/api/analytics.ts", "/analytics"),
    ],
)
def test_frontend_api_согласован_с_backend_маршрутами(path, fragment):
    assert fragment in read(path)


@pytest.mark.parametrize(
    "path",
    [
        "testing/unit/test_chunker.py",
        "testing/integration/test_project_contracts.py",
        "testing/api_health_check.py",
        "testing/load/growinai_load_test.js",
        "testing/load/load_test_cases.md",
        "testing/ui/ui_manual_test_cases.md",
        "testing/README.md",
    ],
)
def test_материалы_тестирования_содержат_обязательные_виды(path):
    assert (ROOT / path).exists()


@pytest.mark.parametrize(
    "fragment",
    [
        "http_req_failed",
        "p(95)<1000",
        "max<5000",
        "scenario_failures",
        "authenticated_iteration_duration",
        "target: 50",
        "BASE_URL",
        "TEST_EMAIL",
        "TEST_PASSWORD",
    ],
)
def test_нагрузочный_скрипт_содержит_пороги_и_входные_параметры(fragment):
    assert fragment in read("testing/load/growinai_load_test.js")


def test_диагностический_скрипт_не_выводит_фрагменты_api_ключа():
    script = read("test_yandex_llm.py")

    assert "API_KEY[:" not in script
    assert "API_KEY[-" not in script


def test_gateway_использует_поддерживаемую_jwt_библиотеку():
    requirements = read("gateway/requirements.txt")
    gateway = read("gateway/app/main.py")

    assert "PyJWT[crypto]==2.13.0" in requirements
    assert "python-jose" not in requirements
    assert "except jwt.PyJWTError" in gateway


@pytest.mark.parametrize(
    "path",
    [
        "ingestion-service/app/main.py",
        "embedding-service/app/main.py",
        "retrieval-service/app/main.py",
        "course-builder-service/app/main.py",
        "email-service/app/main.py",
        "notifications-service/app/main.py",
    ],
)
def test_внутренние_сервисы_не_разрешают_wildcard_cors(path):
    assert 'allow_origins=["*"]' not in read(path)


def test_docker_compose_публикует_порты_только_на_loopback():
    compose = read("docker-compose.yml")
    published_ports = [
        line.strip()[3:-1]
        for line in compose.splitlines()
        if line.strip().startswith('- "') and line.strip().endswith('"')
    ]

    assert published_ports
    assert all(port.startswith("127.0.0.1:") for port in published_ports)


def test_jwt_secret_не_имеет_значения_по_умолчанию():
    compose = read("docker-compose.yml")
    env_example = read(".env.example")
    gateway_config = read("gateway/app/config.py")
    auth_config = read("auth-service/src/main/resources/application.yml")

    assert "${JWT_SECRET:?" in compose
    assert "JWT_SECRET=\n" in env_example
    assert "jwt_secret: str =" not in gateway_config
    assert "secret: ${JWT_SECRET}" in auth_config
    assert "secret: ${JWT_SECRET:" not in auth_config


@pytest.mark.parametrize(
    "path",
    [
        "embedding-service/requirements.txt",
        "retrieval-service/requirements.txt",
    ],
)
def test_cpu_сервисы_не_устанавливают_cuda_сборку_torch(path):
    requirements = read(path)

    assert "--extra-index-url" not in requirements
    assert "torch-2.13.0%2Bcpu-cp311-cp311-manylinux_2_28_x86_64.whl" in requirements
    assert "torch-2.13.0%2Bcpu-cp311-cp311-manylinux_2_28_aarch64.whl" in requirements
    assert 'torch==2.13.0; sys_platform != "linux"' in requirements


def test_frontend_docker_context_не_включает_локальные_артефакты():
    dockerignore = read("frontend/.dockerignore")

    assert "node_modules" in dockerignore
    assert "dist" in dockerignore

from pathlib import Path
import importlib.util
import re

import pytest


ROOT = Path(__file__).resolve().parents[2]
CHUNKER_PATH = ROOT / "parser-ocr-service" / "app" / "chunker.py"

spec = importlib.util.spec_from_file_location("rag_chunker", CHUNKER_PATH)
chunker = importlib.util.module_from_spec(spec)
assert spec.loader is not None
spec.loader.exec_module(chunker)


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


@pytest.mark.parametrize(
    ("text", "chunk_size", "overlap", "expected"),
    [
        ("", 10, 2, []),
        ("   \n\t  ", 10, 2, []),
        ("one two three", 10, 2, ["one two three"]),
        ("one two three four", 2, 1, ["one two", "two three", "three four"]),
        ("alpha beta gamma delta", 2, 0, ["alpha beta", "gamma delta"]),
        ("1 2 3 4 5 6", 3, 1, ["1 2 3", "3 4 5", "5 6"]),
        ("1 2 3 4 5 6 7 8 9 10 11 12", 5, 2, [
            "1 2 3 4 5",
            "4 5 6 7 8",
            "7 8 9 10 11",
            "10 11 12",
        ]),
        ("  alpha   beta\n\n gamma   delta  ", 2, 1, [
            "alpha beta",
            "beta gamma",
            "gamma delta",
        ]),
        ("русский текст проверка чанкинга", 2, 1, [
            "русский текст",
            "текст проверка",
            "проверка чанкинга",
        ]),
        ("a b c d e f g h", 4, 3, [
            "a b c d",
            "b c d e",
            "c d e f",
            "d e f g",
            "e f g h",
        ]),
        ("a b c d e", 5, 4, ["a b c d e"]),
        ("line1\nline2\tline3", 2, 1, ["line1 line2", "line2 line3"]),
    ],
)
def test_чанкинг_разбивает_текст_по_ожидаемым_сценариям(text, chunk_size, overlap, expected):
    assert chunker.chunk_text(text, chunk_size=chunk_size, overlap=overlap) == expected


@pytest.mark.parametrize(
    "fragment",
    [
        '"application/pdf": "pdf"',
        '"application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx"',
        '"text/plain": "txt"',
        '"application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx"',
        '"pdf": "pdf"',
        '"docx": "docx"',
        '"txt": "txt"',
        '"pptx": "pptx"',
        "Unsupported file type",
        "File too large",
        "settings.max_file_size_mb",
        "enqueue_parse",
    ],
)
def test_загрузка_источников_содержит_правила_валидации(fragment):
    assert fragment in read("ingestion-service/app/main.py")


@pytest.mark.parametrize(
    "fragment",
    [
        'pdf = "pdf"',
        'docx = "docx"',
        'txt = "txt"',
        'pptx = "pptx"',
        'url = "url"',
        'pending = "pending"',
        'processing = "processing"',
        'ready = "ready"',
        'error = "error"',
        'generating = "generating"',
        "CourseContent",
        "CourseModule",
        "CourseSection",
        "ChunkResult",
        "TokenPayload",
    ],
)
def test_общие_схемы_содержат_доменные_типы(fragment):
    assert fragment in read("shared/schemas.py")


@pytest.mark.parametrize(
    "fragment",
    [
        "Query cannot be empty",
        "k = min(req.top_k, 50)",
        "source_id = ANY",
        "embedding <=> CAST(:vec AS vector)",
        "ORDER BY embedding <=> CAST(:vec AS vector)",
        "LIMIT :k",
        "embed_query(req.query)",
        "score=float(row.score)",
    ],
)
def test_семантический_поиск_содержит_правила_поиска(fragment):
    assert fragment in read("retrieval-service/app/main.py")


@pytest.mark.parametrize(
    "fragment",
    [
        "No chunks provided",
        "Embedding failed",
        "UPDATE sources SET status='error'",
        "INSERT INTO chunks",
        "token_count = len(chunk.split())",
        "UPDATE sources SET status='ready'",
        "embed_texts(req.chunks)",
        "vector_str",
    ],
)
def test_эмбеддинги_содержат_сценарии_успеха_и_ошибки(fragment):
    assert fragment in read("embedding-service/app/main.py")


@pytest.mark.parametrize(
    "fragment",
    [
        "generateAccessToken",
        "generateRefreshToken",
        'claim("email", user.getEmail())',
        'claim("role", user.getRole())',
        "passwordEncoder.encode",
        "passwordEncoder.matches",
        "deleteByUserId",
        "Refresh token expired",
        "Invalid credentials",
        "Current password is incorrect",
    ],
)
def test_аутентификация_содержит_правила_безопасности(fragment):
    auth_service = read("auth-service/src/main/java/com/ragplatform/auth/service/AuthService.java")
    jwt_service = read("auth-service/src/main/java/com/ragplatform/auth/service/JwtService.java")
    assert fragment in auth_service + jwt_service


@pytest.mark.parametrize(
    "path",
    [
        "gateway/app/main.py",
        "ingestion-service/app/main.py",
        "parser-ocr-service/app/chunker.py",
        "embedding-service/app/main.py",
        "retrieval-service/app/main.py",
        "course-builder-service/app/main.py",
        "email-service/app/main.py",
        "notifications-service/app/main.py",
    ],
)
def test_python_сервисы_не_содержат_маркеры_git_конфликта(path):
    content = read(path)
    assert not re.search(r"^(<<<<<<<|=======|>>>>>>>)", content, flags=re.MULTILINE)

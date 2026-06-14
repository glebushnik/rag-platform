from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


def test_embedding_insert_использует_cast_для_pgvector_bind_parameter():
    source = read("embedding-service/app/main.py")

    assert ":emb::vector" not in source
    assert "CAST(:emb AS vector)" in source


def test_embedding_перезаписывает_chunks_и_очищает_ошибку_при_успехе():
    source = read("embedding-service/app/main.py")

    assert "DELETE FROM chunks WHERE source_id=:source_id" in source
    assert "error_message=NULL" in source
    assert "UPDATE sources SET status='ready'" in source

import logging
import uuid
import httpx
from celery import Celery
from sqlalchemy import create_engine, text
from . import config
from .parsers import PARSER_MAP
from .chunker import chunk_text

logger = logging.getLogger(__name__)

celery_app = Celery(
    "parser_ocr",
    broker=config.CELERY_BROKER_URL,
    backend=config.CELERY_RESULT_BACKEND,
)
celery_app.conf.update(task_serializer="json", accept_content=["json"])

engine = create_engine(config.DATABASE_URL)


def _update_source_status(source_id: str, status: str, error: str = None):
    with engine.begin() as conn:
        if error:
            conn.execute(
                text("UPDATE sources SET status=:s, error_message=:e, updated_at=NOW() WHERE id=:id"),
                {"s": status, "e": error, "id": source_id},
            )
        else:
            conn.execute(
                text("UPDATE sources SET status=:s, error_message=NULL, updated_at=NOW() WHERE id=:id"),
                {"s": status, "id": source_id},
            )


@celery_app.task(name="parser_ocr.tasks.parse_document", bind=True, max_retries=3)
def parse_document(self, source_id: str, file_path: str, source_type: str):
    logger.info(f"Parsing source {source_id} type={source_type}")
    _update_source_status(source_id, "processing")

    try:
        parser = PARSER_MAP.get(source_type)
        if not parser:
            raise ValueError(f"Unsupported type: {source_type}")

        raw_text = parser(file_path)
        if not raw_text or not raw_text.strip():
            raise ValueError("Extracted text is empty")

        chunks = chunk_text(raw_text, config.CHUNK_SIZE, config.CHUNK_OVERLAP)
        logger.info(f"Source {source_id}: extracted {len(chunks)} chunks")

        # Notify embedding service
        with httpx.Client(timeout=120.0) as client:
            resp = client.post(
                f"{config.EMBEDDING_SERVICE_URL}/api/embeddings/embed",
                json={"source_id": source_id, "chunks": chunks},
            )
            resp.raise_for_status()

    except Exception as exc:
        logger.error(f"Failed to parse {source_id}: {exc}")
        _update_source_status(source_id, "error", str(exc))
        raise self.retry(exc=exc, countdown=30)

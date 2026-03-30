from celery import Celery
from .config import settings

celery_app = Celery("ingestion", broker=settings.celery_broker_url)
celery_app.conf.update(task_serializer="json", accept_content=["json"])


def enqueue_parse(source_id: str, file_path: str, source_type: str) -> None:
    celery_app.send_task(
        "parser_ocr.tasks.parse_document",
        args=[source_id, file_path, source_type],
        queue="parse_queue",
    )

import uuid
import logging
from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text
from typing import List

from .config import settings
from .database import get_db
from .embedder import embed_texts

logger = logging.getLogger(__name__)
app = FastAPI(title="Embedding Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


class EmbedRequest(BaseModel):
    source_id: str
    chunks: List[str]


class EmbedResponse(BaseModel):
    source_id: str
    chunks_count: int


async def _mark_source_error(db: AsyncSession, source_id: str, error: str) -> None:
    await db.execute(
        text("UPDATE sources SET status='error', error_message=:e, updated_at=NOW() WHERE id=:id"),
        {"e": error, "id": source_id},
    )
    await db.commit()


@app.post("/api/embeddings/embed", response_model=EmbedResponse)
async def embed(req: EmbedRequest, db: AsyncSession = Depends(get_db)):
    if not req.chunks:
        raise HTTPException(400, "No chunks provided")

    try:
        vectors = embed_texts(req.chunks)
        if len(vectors) != len(req.chunks):
            raise ValueError(
                f"Embedding count mismatch: expected {len(req.chunks)}, got {len(vectors)}"
            )
    except Exception as e:
        logger.error(f"Embedding failed: {e}")
        await _mark_source_error(db, req.source_id, str(e))
        raise HTTPException(500, "Embedding failed")

    try:
        await db.execute(
            text("DELETE FROM chunks WHERE source_id=:source_id"),
            {"source_id": req.source_id},
        )

        # Insert chunks with embeddings
        for idx, (chunk, vector) in enumerate(zip(req.chunks, vectors)):
            token_count = len(chunk.split())
            vector_str = "[" + ",".join(str(v) for v in vector) + "]"
            await db.execute(
                text("""
                    INSERT INTO chunks (id, source_id, content, chunk_index, token_count, embedding)
                    VALUES (:id, :source_id, :content, :idx, :tokens, CAST(:emb AS vector))
                """),
                {
                    "id": str(uuid.uuid4()),
                    "source_id": req.source_id,
                    "content": chunk,
                    "idx": idx,
                    "tokens": token_count,
                    "emb": vector_str,
                },
            )

        # Mark source as ready
        await db.execute(
            text("UPDATE sources SET status='ready', error_message=NULL, updated_at=NOW() WHERE id=:id"),
            {"id": req.source_id},
        )
        await db.commit()
    except Exception as e:
        logger.error(f"Embedding storage failed: {e}")
        await db.rollback()
        await _mark_source_error(db, req.source_id, str(e))
        raise HTTPException(500, "Embedding storage failed")

    logger.info(f"Stored {len(req.chunks)} chunks for source {req.source_id}")
    return EmbedResponse(source_id=req.source_id, chunks_count=len(req.chunks))


@app.get("/health")
async def health():
    return {"status": "UP", "service": "embedding-service"}

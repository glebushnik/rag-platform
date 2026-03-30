import uuid
from fastapi import FastAPI, HTTPException, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text
from typing import List, Optional

from .config import settings
from .database import get_db
from .embedder import embed_query

app = FastAPI(title="Retrieval Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


class SearchRequest(BaseModel):
    query: str
    source_ids: Optional[List[str]] = None
    top_k: int = 10


class ChunkResult(BaseModel):
    id: str
    source_id: str
    content: str
    chunk_index: int
    score: float


class SearchResponse(BaseModel):
    results: List[ChunkResult]
    query: str


@app.post("/api/search", response_model=SearchResponse)
async def search(req: SearchRequest, db: AsyncSession = Depends(get_db)):
    if not req.query.strip():
        raise HTTPException(400, "Query cannot be empty")

    vector = embed_query(req.query)
    vector_str = "[" + ",".join(str(v) for v in vector) + "]"
    k = min(req.top_k, 50)

    if req.source_ids:
        # Search within specific sources
        sql = text("""
            SELECT id, source_id, content, chunk_index,
                   1 - (embedding <=> CAST(:vec AS vector)) AS score
            FROM chunks
            WHERE source_id = ANY(CAST(:sids AS uuid[]))
              AND embedding IS NOT NULL
            ORDER BY embedding <=> CAST(:vec AS vector)
            LIMIT :k
        """)
        result = await db.execute(sql, {
            "vec": vector_str,
            "sids": req.source_ids,
            "k": k,
        })
    else:
        sql = text("""
            SELECT id, source_id, content, chunk_index,
                   1 - (embedding <=> CAST(:vec AS vector)) AS score
            FROM chunks
            WHERE embedding IS NOT NULL
            ORDER BY embedding <=> CAST(:vec AS vector)
            LIMIT :k
        """)
        result = await db.execute(sql, {"vec": vector_str, "k": k})

    rows = result.fetchall()
    results = [
        ChunkResult(
            id=str(row.id),
            source_id=str(row.source_id),
            content=row.content,
            chunk_index=row.chunk_index,
            score=float(row.score),
        )
        for row in rows
    ]
    return SearchResponse(results=results, query=req.query)


@app.get("/health")
async def health():
    return {"status": "UP", "service": "retrieval-service"}

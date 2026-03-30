import os
import uuid
import aiofiles
from fastapi import FastAPI, UploadFile, File, HTTPException, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List, Optional
from datetime import datetime

from .config import settings
from .database import get_db
from .models import Source
from .tasks import enqueue_parse

app = FastAPI(title="Ingestion Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

CONTENT_TYPE_MAP = {
    "application/pdf": "pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "text/plain": "txt",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
}
EXT_MAP = {"pdf": "pdf", "docx": "docx", "txt": "txt", "pptx": "pptx"}


class SourceOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    name: str
    type: str
    status: str
    file_size: Optional[int] = None
    error_message: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class UrlRequest(BaseModel):
    url: str
    name: Optional[str] = None


def current_user(x_user_id: str = Header(...)) -> str:
    return x_user_id


@app.post("/api/sources/upload", response_model=SourceOut, status_code=201)
async def upload(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    user_id: str = Depends(current_user),
):
    stype = CONTENT_TYPE_MAP.get(file.content_type or "")
    if not stype:
        ext = (file.filename or "").rsplit(".", 1)[-1].lower()
        stype = EXT_MAP.get(ext)
    if not stype:
        raise HTTPException(400, "Unsupported file type")

    data = await file.read()
    if len(data) > settings.max_file_size_mb * 1024 * 1024:
        raise HTTPException(413, "File too large")

    os.makedirs(settings.upload_dir, exist_ok=True)
    fid = str(uuid.uuid4())
    fpath = os.path.join(settings.upload_dir, f"{fid}_{file.filename}")
    async with aiofiles.open(fpath, "wb") as f:
        await f.write(data)

    src = Source(user_id=uuid.UUID(user_id), name=file.filename, type=stype,
                 file_path=fpath, file_size=len(data))
    db.add(src)
    await db.commit()
    await db.refresh(src)
    enqueue_parse(str(src.id), fpath, stype)
    return src


@app.post("/api/sources/url", response_model=SourceOut, status_code=201)
async def ingest_url(
    req: UrlRequest,
    db: AsyncSession = Depends(get_db),
    user_id: str = Depends(current_user),
):
    src = Source(user_id=uuid.UUID(user_id), name=req.name or req.url, type="url", url=req.url)
    db.add(src)
    await db.commit()
    await db.refresh(src)
    enqueue_parse(str(src.id), req.url, "url")
    return src


@app.get("/api/sources", response_model=List[SourceOut])
async def list_sources(db: AsyncSession = Depends(get_db), user_id: str = Depends(current_user)):
    result = await db.execute(
        select(Source).where(Source.user_id == uuid.UUID(user_id)).order_by(Source.created_at.desc())
    )
    return result.scalars().all()


@app.get("/api/sources/{source_id}", response_model=SourceOut)
async def get_source(source_id: str, db: AsyncSession = Depends(get_db), user_id: str = Depends(current_user)):
    r = await db.execute(select(Source).where(
        Source.id == uuid.UUID(source_id), Source.user_id == uuid.UUID(user_id)
    ))
    src = r.scalar_one_or_none()
    if not src:
        raise HTTPException(404, "Not found")
    return src


@app.delete("/api/sources/{source_id}", status_code=204)
async def delete_source(source_id: str, db: AsyncSession = Depends(get_db), user_id: str = Depends(current_user)):
    r = await db.execute(select(Source).where(
        Source.id == uuid.UUID(source_id), Source.user_id == uuid.UUID(user_id)
    ))
    src = r.scalar_one_or_none()
    if not src:
        raise HTTPException(404, "Not found")
    await db.delete(src)
    await db.commit()


@app.get("/health")
async def health():
    return {"status": "UP", "service": "ingestion-service"}

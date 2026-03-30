from pydantic import BaseModel, EmailStr
from uuid import UUID
from datetime import datetime
from typing import Optional, List
from enum import Enum


class SourceType(str, Enum):
    pdf = "pdf"
    docx = "docx"
    txt = "txt"
    pptx = "pptx"
    url = "url"


class SourceStatus(str, Enum):
    pending = "pending"
    processing = "processing"
    ready = "ready"
    error = "error"


class CourseStatus(str, Enum):
    generating = "generating"
    ready = "ready"
    error = "error"


class TokenPayload(BaseModel):
    sub: str
    email: str
    role: str
    exp: int


class SourceOut(BaseModel):
    id: UUID
    user_id: UUID
    name: str
    type: SourceType
    status: SourceStatus
    file_size: Optional[int] = None
    error_message: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class ChunkResult(BaseModel):
    id: UUID
    source_id: UUID
    content: str
    chunk_index: int
    score: Optional[float] = None


class CourseSection(BaseModel):
    title: str
    content: str
    key_points: List[str] = []


class CourseModule(BaseModel):
    title: str
    description: str
    sections: List[CourseSection] = []


class CourseContent(BaseModel):
    title: str
    description: str
    learning_objectives: List[str] = []
    modules: List[CourseModule] = []
    conclusion: str = ""


class CourseOut(BaseModel):
    id: UUID
    user_id: UUID
    title: str
    topic: str
    content: Optional[CourseContent] = None
    status: CourseStatus
    created_at: datetime

    class Config:
        from_attributes = True

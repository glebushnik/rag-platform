import uuid
from sqlalchemy import Column, String, BigInteger, Text, DateTime, func
from sqlalchemy.dialects.postgresql import UUID
from .database import Base


class Source(Base):
    __tablename__ = "sources"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), nullable=False)
    name = Column(String(500), nullable=False)
    type = Column(String(50), nullable=False)
    status = Column(String(50), default="pending")
    file_path = Column(Text)
    url = Column(Text)
    file_size = Column(BigInteger)
    error_message = Column(Text)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

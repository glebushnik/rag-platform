import logging
from typing import List
from .config import settings

logger = logging.getLogger(__name__)
_embeddings = None


def _get_embeddings():
    """Lazy-load LangChain HuggingFaceEmbeddings."""
    global _embeddings
    if _embeddings is None:
        from langchain_huggingface import HuggingFaceEmbeddings
        logger.info(f"Loading LangChain embeddings model: {settings.embedding_model}")
        _embeddings = HuggingFaceEmbeddings(
            model_name=settings.embedding_model,
            model_kwargs={"device": "cpu"},
            encode_kwargs={"normalize_embeddings": True},
        )
    return _embeddings


def embed_texts(texts: List[str]) -> List[List[float]]:
    """Embed document chunks via LangChain HuggingFaceEmbeddings."""
    embeddings = _get_embeddings()
    return embeddings.embed_documents(texts)

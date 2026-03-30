from typing import List
from .config import settings

_embeddings = None


def _get_embeddings():
    global _embeddings
    if _embeddings is None:
        from langchain_huggingface import HuggingFaceEmbeddings
        _embeddings = HuggingFaceEmbeddings(
            model_name=settings.embedding_model,
            model_kwargs={"device": "cpu"},
            encode_kwargs={"normalize_embeddings": True},
        )
    return _embeddings


def embed_query(text: str) -> List[float]:
    """Embed a search query via LangChain HuggingFaceEmbeddings."""
    return _get_embeddings().embed_query(text)

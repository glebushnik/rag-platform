import io
import logging
from typing import Optional

logger = logging.getLogger(__name__)


def parse_pdf(file_path: str) -> str:
    import fitz  # PyMuPDF
    text_parts = []
    doc = fitz.open(file_path)
    for page in doc:
        text = page.get_text()
        if text.strip():
            text_parts.append(text)
        else:
            # Try OCR on image-based page
            pix = page.get_pixmap(dpi=200)
            img_bytes = pix.tobytes("png")
            ocr_text = _ocr_image_bytes(img_bytes)
            if ocr_text:
                text_parts.append(ocr_text)
    doc.close()
    return "\n".join(text_parts)


def parse_docx(file_path: str) -> str:
    from docx import Document
    doc = Document(file_path)
    paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
    return "\n".join(paragraphs)


def parse_txt(file_path: str) -> str:
    with open(file_path, "r", encoding="utf-8", errors="replace") as f:
        return f.read()


def parse_pptx(file_path: str) -> str:
    from pptx import Presentation
    prs = Presentation(file_path)
    texts = []
    for slide in prs.slides:
        for shape in slide.shapes:
            if hasattr(shape, "text") and shape.text.strip():
                texts.append(shape.text.strip())
    return "\n".join(texts)


def parse_url(url: str) -> str:
    import requests
    from bs4 import BeautifulSoup
    resp = requests.get(url, timeout=30, headers={"User-Agent": "RAGPlatform/1.0"})
    resp.raise_for_status()
    soup = BeautifulSoup(resp.text, "html.parser")
    for tag in soup(["script", "style", "nav", "footer", "header"]):
        tag.decompose()
    return soup.get_text(separator="\n", strip=True)


def _ocr_image_bytes(image_bytes: bytes) -> Optional[str]:
    try:
        import pytesseract
        from PIL import Image
        img = Image.open(io.BytesIO(image_bytes))
        return pytesseract.image_to_string(img, lang="rus+eng")
    except Exception as e:
        logger.warning(f"OCR failed: {e}")
        return None


PARSER_MAP = {
    "pdf": parse_pdf,
    "docx": parse_docx,
    "txt": parse_txt,
    "pptx": parse_pptx,
    "url": parse_url,
}

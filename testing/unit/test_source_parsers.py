from pathlib import Path
import importlib.util
import sys
import types


ROOT = Path(__file__).resolve().parents[2]
PARSERS_PATH = ROOT / "parser-ocr-service" / "app" / "parsers.py"

spec = importlib.util.spec_from_file_location("rag_source_parsers", PARSERS_PATH)
parsers = importlib.util.module_from_spec(spec)
assert spec.loader is not None
spec.loader.exec_module(parsers)


def test_parser_map_поддерживает_все_типы_источников():
    assert set(parsers.PARSER_MAP) == {"pdf", "docx", "txt", "pptx", "url"}
    assert all(callable(parser) for parser in parsers.PARSER_MAP.values())


def test_parse_txt_читает_utf8_текст(tmp_path):
    source = tmp_path / "source.txt"
    source.write_text("Первая строка\nSecond line", encoding="utf-8")

    assert parsers.parse_txt(str(source)) == "Первая строка\nSecond line"


def test_parse_docx_извлекает_непустые_абзацы(tmp_path):
    from docx import Document

    source = tmp_path / "source.docx"
    doc = Document()
    doc.add_paragraph("Первый абзац Word")
    doc.add_paragraph("")
    doc.add_paragraph("Second Word paragraph")
    doc.save(source)

    assert parsers.parse_docx(str(source)) == "Первый абзац Word\nSecond Word paragraph"


def test_parse_pptx_извлекает_текстовые_блоки(tmp_path):
    from pptx import Presentation
    from pptx.util import Inches

    source = tmp_path / "source.pptx"
    prs = Presentation()
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    title = slide.shapes.add_textbox(Inches(1), Inches(1), Inches(6), Inches(1))
    title.text = "Заголовок презентации"
    body = slide.shapes.add_textbox(Inches(1), Inches(2), Inches(6), Inches(1))
    body.text = "Содержимое слайда"
    prs.save(source)

    parsed = parsers.parse_pptx(str(source))

    assert "Заголовок презентации" in parsed
    assert "Содержимое слайда" in parsed


def test_parse_pdf_извлекает_текст_и_делает_ocr_fallback(monkeypatch):
    class TextPage:
        def get_text(self):
            return "PDF text layer"

    class ImagePage:
        def get_text(self):
            return "   "

        def get_pixmap(self, dpi):
            assert dpi == 200
            return types.SimpleNamespace(tobytes=lambda fmt: b"image-bytes")

    class FakeDoc(list):
        closed = False

        def close(self):
            self.closed = True

    fake_doc = FakeDoc([TextPage(), ImagePage()])
    fake_fitz = types.SimpleNamespace(open=lambda file_path: fake_doc)

    monkeypatch.setitem(sys.modules, "fitz", fake_fitz)
    monkeypatch.setattr(parsers, "_ocr_image_bytes", lambda image_bytes: "OCR text layer")

    assert parsers.parse_pdf("/tmp/source.pdf") == "PDF text layer\nOCR text layer"
    assert fake_doc.closed is True


def test_parse_url_загружает_html_и_удаляет_служебные_теги(monkeypatch):
    calls = {"removed": []}

    class FakeResponse:
        text = "<html><body><main>Useful article</main></body></html>"

        def raise_for_status(self):
            calls["status_checked"] = True

    def fake_get(url, timeout, headers):
        calls["url"] = url
        calls["timeout"] = timeout
        calls["headers"] = headers
        return FakeResponse()

    class FakeTag:
        def __init__(self, name):
            self.name = name

        def decompose(self):
            calls["removed"].append(self.name)

    class FakeSoup:
        def __init__(self, html, parser_name):
            calls["html"] = html
            calls["parser_name"] = parser_name

        def __call__(self, names):
            calls["filtered_tags"] = names
            return [FakeTag(name) for name in names]

        def get_text(self, separator, strip):
            calls["separator"] = separator
            calls["strip"] = strip
            return "Useful article\nClean body"

    fake_requests = types.SimpleNamespace(get=fake_get)
    fake_bs4 = types.SimpleNamespace(BeautifulSoup=FakeSoup)

    monkeypatch.setitem(sys.modules, "requests", fake_requests)
    monkeypatch.setitem(sys.modules, "bs4", fake_bs4)

    parsed = parsers.parse_url("https://example.test/source")

    assert parsed == "Useful article\nClean body"
    assert calls["url"] == "https://example.test/source"
    assert calls["timeout"] == 30
    assert calls["headers"] == {"User-Agent": "RAGPlatform/1.0"}
    assert calls["status_checked"] is True
    assert calls["parser_name"] == "html.parser"
    assert calls["filtered_tags"] == ["script", "style", "nav", "footer", "header"]
    assert calls["removed"] == ["script", "style", "nav", "footer", "header"]
    assert calls["separator"] == "\n"
    assert calls["strip"] is True

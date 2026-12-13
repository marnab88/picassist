"""Splits pages into overlapping chunks that keep their page title and heading for context."""

from __future__ import annotations

import hashlib
from dataclasses import asdict, dataclass

from .extract import Page


@dataclass
class Chunk:
    id: str
    url: str
    title: str
    heading: str
    text: str
    words: int
    position: int
    embedding: list[float] | None = None

    def to_dict(self) -> dict:
        d = asdict(self)
        if d["embedding"] is None:
            d.pop("embedding")
        return d

    @property
    def search_text(self) -> str:
        """What retrieval looks at: title and heading add context to short chunks."""
        return f"{self.title}\n{self.heading}\n{self.text}"


def _words(text: str) -> list[str]:
    return text.split()


def chunk_page(page: Page, target_words: int = 350, max_words: int = 500, overlap_words: int = 40) -> list[Chunk]:
    chunks: list[Chunk] = []

    def emit(heading: str, paras: list[str]) -> None:
        text = "\n".join(paras).strip()
        if not text:
            return
        pos = len(chunks)
        cid = hashlib.sha1(f"{page.url}|{pos}|{text}".encode()).hexdigest()[:16]
        chunks.append(Chunk(id=cid, url=page.url, title=page.title, heading=heading, text=text, words=len(_words(text)), position=pos))

    if page.description and page.description not in page.text:
        emit("About this page", [page.description])

    for section in page.sections:
        heading = section.heading
        buf: list[str] = []
        count = 0
        for para in section.paragraphs:
            w = len(_words(para))
            if w > max_words:  # a very long paragraph: split it by words
                if buf:
                    emit(heading, buf)
                    buf, count = [], 0
                words = _words(para)
                step = max_words - overlap_words
                for i in range(0, len(words), step):
                    emit(heading, [" ".join(words[i : i + max_words])])
                continue
            if count + w > target_words and buf:
                emit(heading, buf)
                tail = " ".join(_words(" ".join(buf))[-overlap_words:]) if overlap_words else ""
                buf, count = ([tail] if tail else []), len(_words(tail))
            buf.append(para)
            count += w
        if buf:
            emit(heading, buf)
        elif section.level == 1 and not section.paragraphs and heading:
            emit(heading, [heading])
    return chunks

"""The knowledge-base file: crawled pages plus their chunks, saved as one JSON file."""

from __future__ import annotations

import json
import os
import tempfile
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone

from .chunk import Chunk

FORMAT_VERSION = 1


@dataclass
class PageRecord:
    url: str
    title: str
    description: str
    content_hash: str
    words: int
    fetched_at: str
    status: str  # added, updated, unchanged
    etag: str | None = None
    last_modified: str | None = None
    links: list[str] = field(default_factory=list)  # same-site links, so re-crawls can follow them without re-reading the page


@dataclass
class KnowledgeBase:
    site: str
    created_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat(timespec="seconds"))
    pages: list[PageRecord] = field(default_factory=list)
    chunks: list[Chunk] = field(default_factory=list)
    skipped: list[dict] = field(default_factory=list)
    embedding_model: str | None = None

    def save(self, path: str) -> None:
        data = {
            "format": FORMAT_VERSION,
            "site": self.site,
            "created_at": self.created_at,
            "embedding_model": self.embedding_model,
            "pages": [asdict(p) for p in self.pages],
            "chunks": [c.to_dict() for c in self.chunks],
            "skipped": self.skipped,
        }
        folder = os.path.dirname(os.path.abspath(path))
        fd, tmp = tempfile.mkstemp(dir=folder, suffix=".tmp")
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
        os.replace(tmp, path)  # never leaves a half-written file behind

    @classmethod
    def load(cls, path: str) -> "KnowledgeBase":
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        if data.get("format") != FORMAT_VERSION:
            raise ValueError(f"{path} is not a pia-crawler knowledge base (format {data.get('format')})")
        return cls(
            site=data["site"],
            created_at=data.get("created_at", ""),
            embedding_model=data.get("embedding_model"),
            pages=[PageRecord(**p) for p in data.get("pages", [])],
            chunks=[Chunk(**c) for c in data.get("chunks", [])],
            skipped=data.get("skipped", []),
        )

    def chunks_for(self, url: str) -> list[Chunk]:
        return [c for c in self.chunks if c.url == url]

    def stats(self) -> dict:
        return {
            "site": self.site,
            "created_at": self.created_at,
            "pages": len(self.pages),
            "chunks": len(self.chunks),
            "words": sum(c.words for c in self.chunks),
            "skipped": len(self.skipped),
            "embedding_model": self.embedding_model,
            "status": {s: sum(1 for p in self.pages if p.status == s) for s in ("added", "updated", "unchanged")},
        }

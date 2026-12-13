"""Local retrieval: BM25 keyword search, optional on-device embeddings, and hybrid ranking (no external API)."""

from __future__ import annotations

import math
import re
from collections import Counter
from dataclasses import dataclass

from .chunk import Chunk

STOPWORDS = set(
    "a an the is are am was were be been to of for in on at and or but if then so my me i you your it its this that these those with "
    "can do does did we our us they them their what how which who whom when where why will would could should there here have has had "
    "any some get give want need know just like more also from by as not no yes please about into out up down over than too very "
    "hai ka ki ke ko se me mai main kya ho".split()
)
TOKEN = re.compile(r"[^\W_]+", re.UNICODE)


def tokenize(text: str) -> list[str]:
    out = []
    for w in TOKEN.findall(text.lower()):
        if w in STOPWORDS or len(w) < 2:
            continue
        if w.isascii():
            if len(w) > 5 and w.endswith("ing"):
                w = w[:-3]
            elif len(w) > 4 and w.endswith("es"):
                w = w[:-2]
            elif len(w) > 3 and w.endswith("s") and not w.endswith("ss"):
                w = w[:-1]
            elif len(w) > 4 and w.endswith("ed"):
                w = w[:-2]
        out.append(w)
    return out


@dataclass
class Result:
    chunk: Chunk
    score: float
    bm25: float = 0.0
    vector: float = 0.0

    def to_dict(self) -> dict:
        c = self.chunk
        return {
            "id": c.id, "url": c.url, "title": c.title, "heading": c.heading, "text": c.text,
            "score": round(self.score, 4), "bm25": round(self.bm25, 4), "vector": round(self.vector, 4),
        }


class BM25:
    def __init__(self, docs: list[list[str]], k1: float = 1.5, b: float = 0.75):
        self.k1, self.b = k1, b
        self.docs = [Counter(d) for d in docs]
        self.lengths = [len(d) for d in docs]
        self.avg = (sum(self.lengths) / len(self.lengths)) if self.lengths else 0.0
        df: Counter = Counter()
        for d in self.docs:
            df.update(d.keys())
        n = len(docs)
        self.idf = {t: math.log(1 + (n - f + 0.5) / (f + 0.5)) for t, f in df.items()}

    def scores(self, query: list[str]) -> list[float]:
        out = []
        for d, length in zip(self.docs, self.lengths):
            s = 0.0
            for t in query:
                tf = d.get(t)
                if not tf:
                    continue
                s += self.idf.get(t, 0) * tf * (self.k1 + 1) / (tf + self.k1 * (1 - self.b + self.b * length / (self.avg or 1)))
            out.append(s)
        return out


class Searcher:
    """Searches a list of chunks. Uses embeddings too when the chunks have them and an embedder is given."""

    def __init__(self, chunks: list[Chunk], embedder=None):
        self.chunks = chunks
        self.bm25 = BM25([tokenize(c.search_text) for c in chunks])
        self.embedder = embedder if embedder and all(c.embedding for c in chunks) and chunks else None

    def search(self, query: str, k: int = 5, min_score: float = 0.0) -> list[Result]:
        if not self.chunks or not query.strip():
            return []
        kw = self.bm25.scores(tokenize(query))
        if not self.embedder:
            ranked = sorted(range(len(kw)), key=lambda i: kw[i], reverse=True)
            return [Result(self.chunks[i], kw[i], bm25=kw[i]) for i in ranked[:k] if kw[i] > min_score]
        qv = self.embedder.embed([query])[0]
        vec = [_cos(qv, c.embedding or []) for c in self.chunks]
        # Reciprocal rank fusion of the keyword and the vector rankings
        rank_kw = {i: r for r, i in enumerate(sorted(range(len(kw)), key=lambda i: kw[i], reverse=True))}
        rank_vec = {i: r for r, i in enumerate(sorted(range(len(vec)), key=lambda i: vec[i], reverse=True))}
        fused = {i: (1 / (60 + rank_kw[i]) if kw[i] > 0 else 0) + 1 / (60 + rank_vec[i]) for i in range(len(self.chunks))}
        ranked = sorted(fused, key=lambda i: fused[i], reverse=True)
        return [Result(self.chunks[i], fused[i], bm25=kw[i], vector=vec[i]) for i in ranked[:k] if vec[i] > min_score or kw[i] > 0]


def _cos(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    return dot / (na * nb) if na and nb else 0.0

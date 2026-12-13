"""Optional on-device embeddings with sentence-transformers. Runs on your own server; no OpenAI calls.

Install with:  pip install "pia-crawler[embed]"
The default model is multilingual (English, Hindi, Hinglish and more) and small (about 120 MB, 384 dimensions).
"""

from __future__ import annotations

DEFAULT_MODEL = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"


class LocalEmbedder:
    def __init__(self, model_name: str = DEFAULT_MODEL, device: str | None = None):
        try:
            from sentence_transformers import SentenceTransformer  # type: ignore
        except ImportError as e:  # pragma: no cover - depends on optional extra
            raise RuntimeError('Local embeddings need the "embed" extra: pip install "pia-crawler[embed]"') from e
        self.model_name = model_name
        self.model = SentenceTransformer(model_name, device=device)
        self.dimensions = int(self.model.get_sentence_embedding_dimension() or 0)

    def embed(self, texts: list[str], batch_size: int = 32) -> list[list[float]]:
        vectors = self.model.encode(texts, batch_size=batch_size, normalize_embeddings=True, show_progress_bar=False)
        return [[round(float(x), 6) for x in v] for v in vectors]


def available() -> bool:
    try:
        import sentence_transformers  # noqa: F401  # type: ignore
    except ImportError:
        return False
    return True

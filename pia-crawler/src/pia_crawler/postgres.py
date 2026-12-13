"""Writes a knowledge base into PostgreSQL + pgvector (optional extra: pip install "pia-crawler[postgres]")."""

from __future__ import annotations

from importlib import resources

from .kb import KnowledgeBase


def schema_sql() -> str:
    return resources.files("pia_crawler").joinpath("schema.sql").read_text(encoding="utf-8")


def export(kb: KnowledgeBase, dsn: str, bot_id: int, create_schema: bool = True) -> dict:
    """Replaces the bot's crawled pages and chunks with the ones in `kb`. Manual KB articles and FAQs are not touched."""
    try:
        import psycopg  # type: ignore
    except ImportError as e:  # pragma: no cover - depends on optional extra
        raise RuntimeError('Postgres export needs the "postgres" extra: pip install "pia-crawler[postgres]"') from e

    with psycopg.connect(dsn) as conn:
        with conn.cursor() as cur:
            if create_schema:
                cur.execute(schema_sql())
            cur.execute("DELETE FROM kb_sources WHERE bot_id = %s AND type = 'crawl'", (bot_id,))
            source_ids: dict[str, int] = {}
            for p in kb.pages:
                cur.execute(
                    "INSERT INTO kb_sources (bot_id, type, title, url, content_hash, priority) VALUES (%s, 'crawl', %s, %s, %s, 3) RETURNING id",
                    (bot_id, p.title, p.url, p.content_hash),
                )
                source_ids[p.url] = cur.fetchone()[0]
            n = 0
            for c in kb.chunks:
                sid = source_ids.get(c.url)
                if sid is None:
                    continue
                vec = "[" + ",".join(str(x) for x in c.embedding) + "]" if c.embedding else None
                cur.execute(
                    "INSERT INTO kb_chunks (source_id, bot_id, chunk_key, heading, content, tokens, embedding) VALUES (%s, %s, %s, %s, %s, %s, %s::vector)",
                    (sid, bot_id, c.id, c.heading, c.text, c.words, vec),
                )
                n += 1
        conn.commit()
    return {"sources": len(source_ids), "chunks": n}

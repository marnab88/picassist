-- Tables for Pia's knowledge base in PostgreSQL (matches the Pia web chat plan).
-- Needs the pgvector extension. Change vector(384) if you use an embedding model with other dimensions.

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS kb_sources (
    id            BIGSERIAL PRIMARY KEY,
    bot_id        BIGINT      NOT NULL,
    type          VARCHAR(20) NOT NULL DEFAULT 'crawl',      -- article, faq, file, crawl
    title         TEXT,
    url           TEXT,
    content_hash  CHAR(64),
    priority      SMALLINT    NOT NULL DEFAULT 3,            -- 1 = KB/FAQ (wins), 3 = crawled page
    status        VARCHAR(20) NOT NULL DEFAULT 'active',
    last_synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (bot_id, type, url)
);

CREATE TABLE IF NOT EXISTS kb_chunks (
    id            BIGSERIAL PRIMARY KEY,
    source_id     BIGINT  NOT NULL REFERENCES kb_sources(id) ON DELETE CASCADE,
    bot_id        BIGINT  NOT NULL,
    chunk_key     VARCHAR(32) NOT NULL,
    heading       TEXT,
    content       TEXT    NOT NULL,
    tokens        INTEGER NOT NULL DEFAULT 0,
    embedding     vector(384),
    tsv           tsvector GENERATED ALWAYS AS (to_tsvector('simple', coalesce(heading, '') || ' ' || content)) STORED,
    UNIQUE (bot_id, chunk_key)
);

CREATE INDEX IF NOT EXISTS kb_chunks_bot_idx ON kb_chunks (bot_id);
CREATE INDEX IF NOT EXISTS kb_chunks_tsv_idx ON kb_chunks USING GIN (tsv);
CREATE INDEX IF NOT EXISTS kb_chunks_embedding_idx ON kb_chunks USING hnsw (embedding vector_cosine_ops);

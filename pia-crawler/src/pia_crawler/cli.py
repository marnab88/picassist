"""Command line:  pia-crawler crawl | search | serve | stats | export-postgres | schema"""

from __future__ import annotations

import argparse
import json
import logging
import os
import sys

from . import __version__
from .crawl import CrawlOptions, crawl_site
from .kb import KnowledgeBase
from .search import Searcher


def _embedder(args):
    if not getattr(args, "embed", False):
        return None
    from .embed import DEFAULT_MODEL, LocalEmbedder

    return LocalEmbedder(args.model or DEFAULT_MODEL)


def cmd_crawl(args) -> int:
    previous = None
    if args.previous and os.path.exists(args.previous):
        previous = KnowledgeBase.load(args.previous)
    elif args.update and os.path.exists(args.out):
        previous = KnowledgeBase.load(args.out)
    opts = CrawlOptions(
        max_pages=args.max_pages, max_depth=args.max_depth, delay=args.delay,
        include=args.include or [], exclude=args.exclude or [], use_sitemap=not args.no_sitemap,
        render_js=args.render, min_words=args.min_words, chunk_words=args.chunk_words,
    )
    embedder = _embedder(args)
    if previous and embedder and previous.embedding_model and previous.embedding_model != embedder.model_name:
        previous = None  # different model: embeddings cannot be reused

    def progress(status: str, url: str) -> None:
        if not args.quiet:
            print(f"  {status:<9} {url}", flush=True)

    kb = crawl_site(args.url, opts, previous=previous, embedder=embedder, progress=progress)
    kb.save(args.out)
    s = kb.stats()
    print(f"\nSaved {args.out}: {s['pages']} pages, {s['chunks']} chunks, {s['words']} words "
          f"(added {s['status']['added']}, updated {s['status']['updated']}, unchanged {s['status']['unchanged']}, skipped {s['skipped']})")
    return 0 if kb.pages else 1


def cmd_search(args) -> int:
    kb = KnowledgeBase.load(args.kb)
    results = Searcher(kb.chunks, embedder=_embedder(args)).search(args.query, k=args.k)
    if args.json:
        print(json.dumps([r.to_dict() for r in results], ensure_ascii=False, indent=2))
        return 0
    if not results:
        print("No matches.")
        return 1
    for i, r in enumerate(results, 1):
        c = r.chunk
        snippet = c.text.replace("\n", " ")
        print(f"{i}. [{r.score:.3f}] {c.title} > {c.heading}\n   {c.url}\n   {snippet[:220]}{'…' if len(snippet) > 220 else ''}\n")
    return 0


def cmd_serve(args) -> int:
    from .server import serve

    serve(args.kb, host=args.host, port=args.port, embedder=_embedder(args), api_key=args.api_key or os.environ.get("PIA_SEARCH_KEY"))
    return 0


def cmd_stats(args) -> int:
    print(json.dumps(KnowledgeBase.load(args.kb).stats(), indent=2))
    return 0


def cmd_export_postgres(args) -> int:
    from .postgres import export

    dsn = args.dsn or os.environ.get("DATABASE_URL")
    if not dsn:
        print("Give --dsn or set DATABASE_URL", file=sys.stderr)
        return 2
    result = export(KnowledgeBase.load(args.kb), dsn, args.bot_id, create_schema=not args.no_schema)
    print(f"Exported {result['sources']} pages and {result['chunks']} chunks for bot {args.bot_id}")
    return 0


def cmd_schema(_args) -> int:
    from .postgres import schema_sql

    print(schema_sql())
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="pia-crawler", description="Crawl a website into a local knowledge base for Pia, and search it without any AI API.")
    p.add_argument("--version", action="version", version=f"pia-crawler {__version__}")
    p.add_argument("-v", "--verbose", action="store_true", help="show debug logs")
    sub = p.add_subparsers(dest="command", required=True)

    c = sub.add_parser("crawl", help="crawl a website and save kb.json")
    c.add_argument("url")
    c.add_argument("-o", "--out", default="kb.json")
    c.add_argument("--max-pages", type=int, default=200)
    c.add_argument("--max-depth", type=int, default=6)
    c.add_argument("--delay", type=float, default=1.0, help="seconds between requests (robots.txt crawl-delay wins if larger)")
    c.add_argument("--include", action="append", metavar="REGEX", help="only keep URLs matching this (repeatable)")
    c.add_argument("--exclude", action="append", metavar="REGEX", help="skip URLs matching this, e.g. /blog/ (repeatable)")
    c.add_argument("--no-sitemap", action="store_true", help="do not read sitemap.xml")
    c.add_argument("--render", action="store_true", help="render JavaScript-only pages with Playwright (extra: render)")
    c.add_argument("--min-words", type=int, default=20)
    c.add_argument("--chunk-words", type=int, default=350)
    c.add_argument("--previous", help="earlier kb.json: unchanged pages are reused, not re-processed")
    c.add_argument("--update", action="store_true", help="reuse --out as the previous crawl if it exists")
    c.add_argument("--embed", action="store_true", help="add local embeddings (extra: embed)")
    c.add_argument("--model", help="sentence-transformers model name")
    c.add_argument("-q", "--quiet", action="store_true")
    c.set_defaults(func=cmd_crawl)

    s = sub.add_parser("search", help="search a kb.json")
    s.add_argument("kb")
    s.add_argument("query")
    s.add_argument("-k", type=int, default=5)
    s.add_argument("--json", action="store_true")
    s.add_argument("--embed", action="store_true", help="hybrid search with local embeddings")
    s.add_argument("--model")
    s.set_defaults(func=cmd_search)

    v = sub.add_parser("serve", help="run a small HTTP search API over a kb.json")
    v.add_argument("kb")
    v.add_argument("--host", default="127.0.0.1")
    v.add_argument("--port", type=int, default=8077)
    v.add_argument("--api-key", help="require this X-Api-Key header (or set PIA_SEARCH_KEY)")
    v.add_argument("--embed", action="store_true")
    v.add_argument("--model")
    v.set_defaults(func=cmd_serve)

    st = sub.add_parser("stats", help="summary of a kb.json")
    st.add_argument("kb")
    st.set_defaults(func=cmd_stats)

    e = sub.add_parser("export-postgres", help="write a kb.json into PostgreSQL + pgvector (extra: postgres)")
    e.add_argument("kb")
    e.add_argument("--bot-id", type=int, required=True)
    e.add_argument("--dsn", help="postgresql://user:pass@host:5432/db (or set DATABASE_URL)")
    e.add_argument("--no-schema", action="store_true", help="do not create the tables")
    e.set_defaults(func=cmd_export_postgres)

    sc = sub.add_parser("schema", help="print the PostgreSQL schema")
    sc.set_defaults(func=cmd_schema)
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    logging.basicConfig(level=logging.DEBUG if args.verbose else logging.WARNING, format="%(message)s")
    try:
        return args.func(args)
    except (ValueError, RuntimeError, FileNotFoundError) as e:
        print(f"Error: {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())

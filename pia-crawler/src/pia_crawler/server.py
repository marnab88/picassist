"""A tiny search API over a knowledge-base file, using only the standard library.

    pia-crawler serve kb.json --port 8077
    GET /search?q=how+much+does+it+cost&k=5   ->  {"query": ..., "results": [...]}
    GET /health                               ->  {"ok": true, "pages": .., "chunks": ..}

Laravel or Next.js can call this instead of an external AI search API.
"""

from __future__ import annotations

import json
import logging
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

from .kb import KnowledgeBase
from .search import Searcher

log = logging.getLogger("pia_crawler")


def make_handler(kb: KnowledgeBase, searcher: Searcher, api_key: str | None = None, cors: str = "*"):
    class Handler(BaseHTTPRequestHandler):
        server_version = "PiaCrawler/0.1"

        def _send(self, code: int, body: dict) -> None:
            data = json.dumps(body, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Access-Control-Allow-Origin", cors)
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self) -> None:  # noqa: N802
            parts = urlsplit(self.path)
            if api_key and self.headers.get("X-Api-Key") != api_key:
                return self._send(401, {"error": "missing or wrong X-Api-Key"})
            if parts.path == "/health":
                return self._send(200, {"ok": True, "site": kb.site, "pages": len(kb.pages), "chunks": len(kb.chunks), "hybrid": bool(searcher.embedder)})
            if parts.path == "/search":
                qs = parse_qs(parts.query)
                q = (qs.get("q") or [""])[0][:500]
                try:
                    k = max(1, min(20, int((qs.get("k") or ["5"])[0])))
                except ValueError:
                    k = 5
                if not q.strip():
                    return self._send(400, {"error": "add ?q=your question"})
                return self._send(200, {"query": q, "results": [r.to_dict() for r in searcher.search(q, k=k)]})
            return self._send(404, {"error": "not found", "routes": ["/health", "/search?q="]})

        def log_message(self, fmt: str, *args) -> None:
            log.info("%s %s", self.address_string(), fmt % args)

    return Handler


def serve(kb_path: str, host: str = "127.0.0.1", port: int = 8077, embedder=None, api_key: str | None = None) -> None:
    kb = KnowledgeBase.load(kb_path)
    searcher = Searcher(kb.chunks, embedder=embedder)
    httpd = ThreadingHTTPServer((host, port), make_handler(kb, searcher, api_key))
    print(f"Pia search API on http://{host}:{port}  ({len(kb.chunks)} chunks from {kb.site})")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()

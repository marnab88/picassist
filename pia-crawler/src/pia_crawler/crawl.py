"""Crawls one website: sitemap and links, same site only, polite, with incremental re-crawls."""

from __future__ import annotations

import hashlib
import logging
import re
import xml.etree.ElementTree as ET
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Callable
from urllib.parse import urlsplit, urlunsplit

from .chunk import chunk_page
from .extract import extract
from .fetch import DEFAULT_USER_AGENT, Fetcher, render_with_browser
from .kb import KnowledgeBase, PageRecord
from .urls import normalize, same_site

log = logging.getLogger("pia_crawler")


@dataclass
class CrawlOptions:
    max_pages: int = 200
    max_depth: int = 6
    delay: float = 1.0
    include: list[str] = field(default_factory=list)  # regexes; when given, only matching URLs are kept
    exclude: list[str] = field(default_factory=list)  # regexes of URLs to skip, e.g. r"/blog/" or r"/cart"
    use_sitemap: bool = True
    render_js: bool = False  # use Playwright when a page has almost no text
    min_words: int = 20  # pages with fewer words are skipped
    user_agent: str = DEFAULT_USER_AGENT
    chunk_words: int = 350
    max_sitemap_urls: int = 5000


def _sitemap_urls(fetcher: Fetcher, start: str, limit: int) -> list[str]:
    parts = urlsplit(start)
    root = urlunsplit((parts.scheme, parts.netloc, "", "", ""))
    queue = deque(fetcher.sitemaps(start) or [root + "/sitemap.xml"])
    seen_maps: set[str] = set()
    found: list[str] = []
    while queue and len(seen_maps) < 20 and len(found) < limit:
        sm = queue.popleft()
        if sm in seen_maps:
            continue
        seen_maps.add(sm)
        res = fetcher.get(sm)
        if not res.ok or not res.text.strip().startswith("<"):
            continue
        try:
            tree = ET.fromstring(res.text.encode("utf-8", "replace"))
        except ET.ParseError:
            continue
        tag = tree.tag.split("}")[-1]
        locs = [el.text.strip() for el in tree.iter() if el.tag.split("}")[-1] == "loc" and el.text]
        if tag == "sitemapindex":
            queue.extend(locs)
        else:
            found.extend(locs)
    return found[:limit]


def crawl_site(
    start_url: str,
    options: CrawlOptions | None = None,
    previous: KnowledgeBase | None = None,
    embedder=None,
    progress: Callable[[str, str], None] | None = None,
) -> KnowledgeBase:
    """Crawls `start_url` and returns a KnowledgeBase. Pass `previous` to reuse unchanged pages (and their embeddings)."""
    opt = options or CrawlOptions()
    start = normalize(start_url)
    if not start:
        raise ValueError(f"Not a valid http(s) URL: {start_url}")
    fetcher = Fetcher(user_agent=opt.user_agent, delay=opt.delay)
    include = [re.compile(p) for p in opt.include]
    exclude = [re.compile(p) for p in opt.exclude]
    old_pages = {p.url: p for p in previous.pages} if previous else {}
    say = progress or (lambda status, url: log.info("%-9s %s", status, url))

    def wanted(url: str) -> bool:
        if not same_site(url, start):
            return False
        if include and not any(r.search(url) for r in include):
            return False
        return not any(r.search(url) for r in exclude)

    kb = KnowledgeBase(site=start, embedding_model=getattr(embedder, "model_name", None))
    queue: deque[tuple[str, int]] = deque([(start, 0)])
    queued = {start}
    if opt.use_sitemap:
        for u in _sitemap_urls(fetcher, start, opt.max_sitemap_urls):
            n = normalize(u)
            if n and n not in queued and wanted(n):
                queued.add(n)
                queue.append((n, 1))
    done_hashes: set[str] = set()
    fetched = 0

    while queue and len(kb.pages) < opt.max_pages:
        url, depth = queue.popleft()
        old = old_pages.get(url)
        res = fetcher.get(url, etag=old.etag if old else None, last_modified=old.last_modified if old else None)
        fetched += 1
        if res.status == 304 and old and previous:
            if depth < opt.max_depth:
                for n in old.links:
                    if n not in queued and wanted(n):
                        queued.add(n)
                        queue.append((n, depth + 1))
            kb.pages.append(PageRecord(**{**old.__dict__, "status": "unchanged"}))
            kb.chunks.extend(previous.chunks_for(url))
            done_hashes.add(old.content_hash)
            say("unchanged", url)
            continue
        if not res.ok:
            kb.skipped.append({"url": url, "reason": res.error or f"HTTP {res.status}"})
            say("skipped", f"{url} ({res.error or res.status})")
            continue
        final = normalize(res.url) or url
        if final != url and not wanted(final):
            kb.skipped.append({"url": url, "reason": f"redirects off-site to {final}"})
            continue
        if not res.is_html:
            kb.skipped.append({"url": url, "reason": f"not HTML ({res.content_type or 'unknown'})"})
            continue
        page = extract(res.text, final)
        if opt.render_js and page.word_count < opt.min_words:
            rendered = render_with_browser(final)
            if rendered:
                page = extract(rendered, final)

        # follow links before deciding whether to keep the page itself
        links: list[str] = []
        for href in page.links:
            n = normalize(href, final)
            if n and wanted(n) and n not in links:
                links.append(n)
        if depth < opt.max_depth:
            for n in links:
                if n not in queued:
                    queued.add(n)
                    queue.append((n, depth + 1))

        if page.noindex:
            kb.skipped.append({"url": final, "reason": "noindex"})
            say("skipped", f"{final} (noindex)")
            continue
        canonical = normalize(page.canonical, final) if page.canonical else None
        if canonical and canonical != final and same_site(canonical, start) and canonical in queued:
            kb.skipped.append({"url": final, "reason": f"canonical is {canonical}"})
            continue
        if page.word_count < opt.min_words:
            kb.skipped.append({"url": final, "reason": f"too little text ({page.word_count} words)"})
            continue
        content_hash = hashlib.sha256(page.text.encode("utf-8")).hexdigest()
        if content_hash in done_hashes:
            kb.skipped.append({"url": final, "reason": "duplicate content"})
            continue
        done_hashes.add(content_hash)

        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        if old and previous and old.content_hash == content_hash:
            status, chunks = "unchanged", previous.chunks_for(url)
        else:
            status = "updated" if old else "added"
            chunks = chunk_page(page, target_words=opt.chunk_words)
            if embedder and chunks:
                for c, v in zip(chunks, embedder.embed([c.search_text for c in chunks])):
                    c.embedding = v
        kb.pages.append(PageRecord(url=final, title=page.title, description=page.description, content_hash=content_hash,
                                   words=page.word_count, fetched_at=now, status=status, etag=res.etag, last_modified=res.last_modified, links=links))
        kb.chunks.extend(chunks)
        say(status, final)

    log.info("Crawled %s: %d pages kept, %d skipped, %d chunks (%d requests)", start, len(kb.pages), len(kb.skipped), len(kb.chunks), fetched)
    return kb

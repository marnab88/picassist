"""Polite HTTP fetching: robots.txt, crawl delay, retries, size limits and conditional requests."""

from __future__ import annotations

import gzip
import re
import socket
import time
import urllib.error
import urllib.request
import urllib.robotparser
import zlib
from dataclasses import dataclass, field
from urllib.parse import urlsplit, urlunsplit

DEFAULT_USER_AGENT = "PiaCrawler/0.1 (+https://picassist.in/bot)"
MAX_BYTES = 3 * 1024 * 1024


@dataclass
class Response:
    url: str
    status: int
    content_type: str = ""
    text: str = ""
    etag: str | None = None
    last_modified: str | None = None
    error: str | None = None
    headers: dict = field(default_factory=dict)

    @property
    def ok(self) -> bool:
        return self.status == 200 and not self.error

    @property
    def is_html(self) -> bool:
        return "html" in self.content_type or (not self.content_type and "<html" in self.text[:2000].lower())


def _decode(raw: bytes, content_type: str) -> str:
    m = re.search(r"charset=([\w-]+)", content_type or "", re.I)
    if not m:
        m = re.search(rb"<meta[^>]+charset=[\"']?([\w-]+)", raw[:4096], re.I)
        charset = m.group(1).decode("ascii", "ignore") if m else "utf-8"
    else:
        charset = m.group(1)
    try:
        return raw.decode(charset, errors="replace")
    except LookupError:
        return raw.decode("utf-8", errors="replace")


class Fetcher:
    """Fetches pages one at a time, honouring robots.txt and a minimum delay per host."""

    def __init__(self, user_agent: str = DEFAULT_USER_AGENT, delay: float = 1.0, timeout: float = 15.0, retries: int = 2):
        self.user_agent = user_agent
        self.delay = delay
        self.timeout = timeout
        self.retries = retries
        self._robots: dict[str, urllib.robotparser.RobotFileParser | None] = {}
        self._last: dict[str, float] = {}

    # robots.txt ----------------------------------------------------------
    def _robots_for(self, url: str) -> urllib.robotparser.RobotFileParser | None:
        parts = urlsplit(url)
        key = f"{parts.scheme}://{parts.netloc}"
        if key not in self._robots:
            rp = urllib.robotparser.RobotFileParser()
            res = self.get(urlunsplit((parts.scheme, parts.netloc, "/robots.txt", "", "")), check_robots=False)
            if res.status == 200 and res.text:
                rp.parse(res.text.splitlines())
                self._robots[key] = rp
            elif res.status in (401, 403):
                rp.parse(["User-agent: *", "Disallow: /"])
                self._robots[key] = rp
            else:
                self._robots[key] = None  # no robots.txt: everything allowed
        return self._robots[key]

    def allowed(self, url: str) -> bool:
        rp = self._robots_for(url)
        return True if rp is None else rp.can_fetch(self.user_agent, url)

    def sitemaps(self, url: str) -> list[str]:
        rp = self._robots_for(url)
        found = list(rp.site_maps() or []) if rp else []
        return found

    def crawl_delay(self, url: str) -> float:
        rp = self._robots_for(url)
        d = rp.crawl_delay(self.user_agent) if rp else None
        return max(self.delay, float(d)) if d else self.delay

    # fetching ------------------------------------------------------------
    def _wait(self, url: str) -> None:
        host = urlsplit(url).netloc
        gap = self.crawl_delay(url) if host in self._last else 0
        elapsed = time.monotonic() - self._last.get(host, 0)
        if gap and elapsed < gap:
            time.sleep(gap - elapsed)
        self._last[host] = time.monotonic()

    def get(self, url: str, etag: str | None = None, last_modified: str | None = None, check_robots: bool = True) -> Response:
        if check_robots:
            if not self.allowed(url):
                return Response(url, 0, error="blocked by robots.txt")
            self._wait(url)
        headers = {"User-Agent": self.user_agent, "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5", "Accept-Encoding": "gzip, deflate"}
        if etag:
            headers["If-None-Match"] = etag
        if last_modified:
            headers["If-Modified-Since"] = last_modified
        last_error = ""
        for attempt in range(self.retries + 1):
            try:
                req = urllib.request.Request(url, headers=headers)
                with urllib.request.urlopen(req, timeout=self.timeout) as r:
                    raw = r.read(MAX_BYTES + 1)
                    enc = (r.headers.get("Content-Encoding") or "").lower()
                    if enc == "gzip":
                        raw = gzip.decompress(raw)
                    elif enc == "deflate":
                        raw = zlib.decompress(raw)
                    ctype = r.headers.get("Content-Type", "")
                    return Response(
                        url=r.geturl(), status=r.status, content_type=ctype.lower(),
                        text=_decode(raw[:MAX_BYTES], ctype),
                        etag=r.headers.get("ETag"), last_modified=r.headers.get("Last-Modified"),
                        headers=dict(r.headers),
                    )
            except urllib.error.HTTPError as e:
                if e.code == 304:
                    return Response(url, 304, etag=etag, last_modified=last_modified)
                if e.code < 500 or attempt == self.retries:
                    return Response(url, e.code, error=f"HTTP {e.code}")
                last_error = f"HTTP {e.code}"
            except (urllib.error.URLError, socket.timeout, TimeoutError, ConnectionError, OSError) as e:
                last_error = str(getattr(e, "reason", e))
            time.sleep(1.5 * (attempt + 1))
        return Response(url, 0, error=last_error or "fetch failed")


def render_with_browser(url: str, timeout_ms: int = 20000) -> str | None:
    """Renders a JavaScript-heavy page with Playwright (optional extra: pip install pia-crawler[render])."""
    try:
        from playwright.sync_api import sync_playwright  # type: ignore
    except ImportError:
        return None
    with sync_playwright() as p:
        browser = p.chromium.launch()
        try:
            page = browser.new_page(user_agent=DEFAULT_USER_AGENT)
            page.goto(url, timeout=timeout_ms, wait_until="networkidle")
            return page.content()
        finally:
            browser.close()

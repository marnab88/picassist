"""Turns an HTML page into clean sections of text, dropping menus, footers, cookie banners and scripts."""

from __future__ import annotations

import html
import re
from dataclasses import dataclass, field
from html.parser import HTMLParser

SKIP_TAGS = {"script", "style", "noscript", "svg", "nav", "footer", "aside", "form", "iframe", "template", "button", "select", "canvas", "object", "dialog"}
BLOCK_TAGS = {"p", "li", "td", "th", "div", "section", "article", "main", "br", "tr", "blockquote", "pre", "dd", "dt", "figcaption", "caption", "summary", "details", "ul", "ol", "table", "hr", "label", "address"}
HEADINGS = {"h1": 1, "h2": 2, "h3": 3, "h4": 4, "h5": 5, "h6": 6}
VOID = {"br", "hr", "img", "input", "meta", "link", "area", "base", "col", "embed", "source", "track", "wbr"}
NOISE = re.compile(r"(^|[\s_-])(cookie|consent|gdpr|banner|navbar|nav|menu|breadcrumbs?|footer|sidebar|share|social|newsletter|popup|modal|subscribe|skip-link|sr-only|visually-hidden)([\s_-]|$)", re.I)


@dataclass
class Section:
    heading: str
    level: int
    paragraphs: list[str] = field(default_factory=list)


@dataclass
class Page:
    url: str
    title: str = ""
    description: str = ""
    lang: str = ""
    canonical: str | None = None
    noindex: bool = False
    sections: list[Section] = field(default_factory=list)
    links: list[str] = field(default_factory=list)

    @property
    def text(self) -> str:
        out = []
        for s in self.sections:
            if s.heading:
                out.append(s.heading)
            out.extend(s.paragraphs)
        return "\n".join(out)

    @property
    def word_count(self) -> int:
        return len(self.text.split())


class _Parser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.title = ""
        self.description = ""
        self.lang = ""
        self.canonical: str | None = None
        self.noindex = False
        self.links: list[str] = []
        self.blocks: list[tuple[str, int, bool, str]] = []  # (kind 'h'|'p', level, in_main, text)
        self._buf: list[str] = []
        self._skip: list[tuple[str, int]] = []  # (tag, nesting) of the element being skipped
        self._in_title = False
        self._heading: int | None = None
        self._main = 0

    # helpers
    def _flush(self) -> None:
        text = re.sub(r"\s+", " ", "".join(self._buf)).strip()
        self._buf = []
        if not text:
            return
        if self._heading:
            self.blocks.append(("h", self._heading, self._main > 0, text))
        else:
            self.blocks.append(("p", 0, self._main > 0, text))

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        a = {k: (v or "") for k, v in attrs}
        if tag == "html" and a.get("lang"):
            self.lang = a["lang"]
        if tag == "meta":
            name = (a.get("name") or a.get("property") or "").lower()
            if name in ("description", "og:description") and not self.description:
                self.description = a.get("content", "").strip()
            if name == "robots" and "noindex" in a.get("content", "").lower():
                self.noindex = True
            return
        if tag == "link" and "canonical" in a.get("rel", "").lower():
            self.canonical = a.get("href")
            return
        if tag == "a" and a.get("href") and "nofollow" not in a.get("rel", "").lower():
            self.links.append(a["href"])
        if self._skip:
            if tag == self._skip[-1][0] and tag not in VOID:
                self._skip[-1] = (tag, self._skip[-1][1] + 1)
            return
        if tag == "title":
            self._in_title = True
            return
        marker = f"{a.get('class', '')} {a.get('id', '')} {a.get('role', '')}"
        hidden = a.get("aria-hidden") == "true" or "hidden" in a or "display:none" in a.get("style", "").replace(" ", "")
        if tag in SKIP_TAGS or (tag not in ("main", "article", "body", "html") and (NOISE.search(marker) or hidden or a.get("role") in ("navigation", "banner", "contentinfo", "dialog"))):
            if tag not in VOID:
                self._flush()
                self._skip.append((tag, 1))
            return
        if tag in ("main", "article") or a.get("role") == "main":
            self._main += 1
        if tag in HEADINGS:
            self._flush()
            self._heading = HEADINGS[tag]
        elif tag in BLOCK_TAGS:
            self._flush()
        if tag == "img" and a.get("alt") and len(a["alt"]) > 20:
            self._buf.append(" " + a["alt"] + " ")

    def handle_endtag(self, tag: str) -> None:
        if self._skip:
            name, depth = self._skip[-1]
            if tag == name:
                if depth <= 1:
                    self._skip.pop()
                else:
                    self._skip[-1] = (name, depth - 1)
            return
        if tag == "title":
            self._in_title = False
            return
        if tag in HEADINGS:
            self._flush()
            self._heading = None
        elif tag in BLOCK_TAGS:
            self._flush()
        if tag in ("main", "article") and self._main:
            self._main -= 1

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self.title += data
            return
        if self._skip:
            return
        self._buf.append(data)

    def close(self) -> None:
        super().close()
        self._flush()


def extract(html_text: str, url: str) -> Page:
    p = _Parser()
    try:
        p.feed(html_text)
        p.close()
    except Exception:  # malformed HTML: keep what was parsed
        p._flush()
    blocks = p.blocks
    if any(b[2] for b in blocks):  # page has <main>/<article>: keep only that content
        blocks = [b for b in blocks if b[2]]
    page = Page(
        url=url,
        title=html.unescape(re.sub(r"\s+", " ", p.title)).strip(),
        description=p.description,
        lang=p.lang,
        canonical=p.canonical,
        noindex=p.noindex,
        links=p.links,
    )
    current = Section(heading="", level=0)
    seen: set[str] = set()
    for kind, level, _, text in blocks:
        if kind == "h" and level <= 3:
            if current.heading or current.paragraphs:
                page.sections.append(current)
            current = Section(heading=text, level=level)
            continue
        if len(text) < 3 or text.lower() in seen:
            continue
        seen.add(text.lower())
        current.paragraphs.append(text)
    if current.heading or current.paragraphs:
        page.sections.append(current)
    page.sections = [s for s in page.sections if s.paragraphs or s.level == 1]
    return page

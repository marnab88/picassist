"""URL helpers: normalisation, same-site checks and file-type filtering."""

from __future__ import annotations

import re
from urllib.parse import parse_qsl, urlencode, urljoin, urlsplit, urlunsplit

TRACKING_PARAMS = re.compile(r"^(utm_\w+|gclid|fbclid|msclkid|mc_cid|mc_eid|ref|ref_src|_ga|_gl)$", re.I)

SKIP_EXTENSIONS = {
    "pdf", "jpg", "jpeg", "png", "gif", "webp", "svg", "ico", "bmp", "tif", "tiff", "avif",
    "zip", "rar", "7z", "gz", "tar", "dmg", "exe", "apk", "msi",
    "mp3", "mp4", "mov", "avi", "webm", "wav", "ogg", "m4a",
    "css", "js", "mjs", "map", "json", "xml", "rss", "atom", "txt",
    "woff", "woff2", "ttf", "otf", "eot",
    "doc", "docx", "xls", "xlsx", "ppt", "pptx", "csv",
}


def normalize(url: str, base: str | None = None) -> str | None:
    """Absolute, canonical form of a link, or None if it is not a crawlable http(s) page."""
    if not url:
        return None
    url = url.strip()
    if url.startswith(("mailto:", "tel:", "javascript:", "data:", "whatsapp:", "sms:")):
        return None
    if base:
        url = urljoin(base, url)
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.netloc:
        return None
    host = parts.netloc.lower()
    if host.endswith(":80") and parts.scheme == "http":
        host = host[:-3]
    if host.endswith(":443") and parts.scheme == "https":
        host = host[:-4]
    path = re.sub(r"/{2,}", "/", parts.path or "/")
    if len(path) > 1 and path.endswith("/"):
        path = path[:-1]
    ext = path.rsplit(".", 1)[-1].lower() if "." in path.rsplit("/", 1)[-1] else ""
    if ext in SKIP_EXTENSIONS:
        return None
    query = urlencode(sorted((k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True) if not TRACKING_PARAMS.match(k)))
    return urlunsplit((parts.scheme.lower(), host, path, query, ""))


def site_key(url: str) -> str:
    """Host without a leading www., used to decide whether a link stays on the same website."""
    host = urlsplit(url).netloc.lower().split(":")[0]
    return host[4:] if host.startswith("www.") else host


def same_site(url: str, root: str) -> bool:
    return site_key(url) == site_key(root)

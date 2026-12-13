import json
import threading
import time
import urllib.request
from http.server import ThreadingHTTPServer

from pia_crawler import CrawlOptions, KnowledgeBase, Searcher, crawl_site, extract
from pia_crawler.cli import main
from pia_crawler.server import make_handler
from pia_crawler.urls import normalize

FAST = CrawlOptions(delay=0)


def paths(kb, base):
    return sorted(p.url.replace(base, "") or "/" for p in kb.pages)


def test_crawls_linked_and_sitemap_pages_but_respects_robots(site):
    base, _ = site
    kb = crawl_site(base, FAST)
    assert paths(kb, base) == ["/", "/blog/post", "/faq", "/features", "/pricing"]
    reasons = {s["url"].replace(base, ""): s["reason"] for s in kb.skipped}
    assert "robots" in reasons["/private/secret"]
    assert "too little text" in reasons["/thin"]
    assert reasons["/hidden"] == "noindex"
    assert not any("external.example.com" in p.url for p in kb.pages)


def test_tracking_parameters_are_removed():
    assert normalize("https://Example.com/blog/post/?utm_source=x&id=2#top") == "https://example.com/blog/post?id=2"
    assert normalize("/brochure.pdf", "https://example.com/") is None
    assert normalize("mailto:a@b.com") is None


def test_menus_footers_banners_and_scripts_are_dropped(site):
    base, _ = site
    text = "\n".join(c.text for c in crawl_site(base, FAST).chunks)
    for noise in ("NAVTEXT", "FOOTERTEXT", "COOKIETEXT", "SCRIPTTEXT", "SECRETTEXT"):
        assert noise not in text
    assert "Starter plan costs 1,299" in text


def test_chunks_keep_title_and_heading(site):
    base, _ = site
    kb = crawl_site(base, FAST)
    starter = [c for c in kb.chunks if "Starter plan costs" in c.text][0]
    assert starter.title == "Pricing" and starter.heading == "Starter plan"
    assert starter.url == base + "/pricing"


def test_search_finds_the_right_page(site):
    base, _ = site
    s = Searcher(crawl_site(base, FAST).chunks)
    assert s.search("how much does the starter plan cost")[0].chunk.url == base + "/pricing"
    assert s.search("can I keep my whatsapp business app")[0].chunk.url == base + "/faq"
    assert s.search("reminders before visit")[0].chunk.url == base + "/features"
    assert s.search("कीमत")[0].chunk.url == base + "/pricing"  # Hindi
    assert s.search("zzqx unrelated words") == []


def test_recrawl_reuses_unchanged_pages_and_detects_changes(site, tmp_path):
    base, root = site
    first = crawl_site(base, FAST)
    second = crawl_site(base, FAST, previous=first)
    assert {p.status for p in second.pages} == {"unchanged"}
    assert [c.id for c in second.chunks_for(base + "/pricing")] == [c.id for c in first.chunks_for(base + "/pricing")]
    time.sleep(1.1)  # file modification time has one-second resolution in Last-Modified
    f = root / "features" / "index.html"
    f.write_text(f.read_text().replace("Google reviews", "Google reviews and UPI payments"), encoding="utf-8")
    third = crawl_site(base, FAST, previous=second)
    status = {p.url.replace(base, ""): p.status for p in third.pages}
    assert status["/features"] == "updated" and status["/pricing"] == "unchanged"


def test_save_and_load_round_trip(site, tmp_path):
    base, _ = site
    kb = crawl_site(base, FAST)
    out = tmp_path / "kb.json"
    kb.save(str(out))
    again = KnowledgeBase.load(str(out))
    assert again.stats()["chunks"] == len(kb.chunks) and again.site == kb.site


def test_search_api(site):
    base, _ = site
    kb = crawl_site(base, FAST)
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(kb, Searcher(kb.chunks), api_key="k1"))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    api = f"http://127.0.0.1:{httpd.server_address[1]}"
    try:
        req = urllib.request.Request(api + "/search?q=growth+plan+price&k=2", headers={"X-Api-Key": "k1"})
        data = json.load(urllib.request.urlopen(req))
        assert data["results"][0]["url"] == base + "/pricing" and len(data["results"]) <= 2
        try:
            urllib.request.urlopen(api + "/health")
            raise AssertionError("expected 401 without key")
        except urllib.error.HTTPError as e:
            assert e.code == 401
    finally:
        httpd.shutdown()
        httpd.server_close()


def test_cli_crawl_and_search(site, tmp_path, capsys):
    base, _ = site
    out = tmp_path / "kb.json"
    assert main(["crawl", base, "-o", str(out), "--delay", "0", "-q"]) == 0
    assert "5 pages" in capsys.readouterr().out
    assert main(["search", str(out), "starter plan price", "--json"]) == 0
    results = json.loads(capsys.readouterr().out)
    assert results[0]["url"] == base + "/pricing"
    assert main(["crawl", base, "-o", str(out), "--delay", "0", "-q", "--update"]) == 0
    assert "unchanged 5" in capsys.readouterr().out


def test_extract_handles_nested_noise_and_main():
    html = """<html><body><div class="sidebar"><div><p>SIDE</p></div></div>
    <article><h1>Title</h1><h2>Part</h2><p>Real content here.</p><div aria-hidden="true">HIDDEN</div></article>
    <p>OUTSIDE main content</p></body></html>"""
    p = extract(html, "https://x.test/")
    text = p.text
    assert "Real content here." in text and "SIDE" not in text and "HIDDEN" not in text and "OUTSIDE" not in text
    assert [s.heading for s in p.sections] == ["Title", "Part"]

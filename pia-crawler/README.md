# pia-crawler

Crawl a business website and turn it into a **local, searchable knowledge base** for the Pia chatbot.
Crawling, cleaning, chunking and search all run on your own machine. **No OpenAI (or any paid API) is needed**, so building and searching the knowledge base costs nothing per question.

- Polite crawler: respects `robots.txt` and its crawl delay, reads `sitemap.xml`, stays on the same website, skips files, `noindex` pages and duplicates.
- Clean text: drops menus, footers, cookie banners, scripts and hidden elements; keeps `<main>`/`<article>` content when a page has it.
- Chunks of about 350 words, each with its page title, heading and URL.
- Search: BM25 keyword search out of the box (works in English, Hindi and other scripts). Optional on-device embeddings with sentence-transformers for hybrid search.
- Re-crawls are incremental: unchanged pages (HTTP 304 or same content) are reused, including their embeddings.
- Outputs one `kb.json` file, a small HTTP search API, and an export to PostgreSQL + pgvector for the Laravel backend.

The core uses only the Python standard library (Python 3.10+).

## Install

```bash
cd pia-crawler
pip install .                    # core: crawl + keyword search
pip install ".[embed]"           # + local embeddings (sentence-transformers, about 120 MB model download once)
pip install ".[postgres]"        # + export to PostgreSQL
pip install ".[render]"          # + Playwright for JavaScript-only websites (then: playwright install chromium)
```

## Use it

```bash
# 1. Crawl a website into kb.json
pia-crawler crawl https://picassist.in -o picassist.json --max-pages 200

# 2. Search it (no AI needed)
pia-crawler search picassist.json "how much does the growth plan cost"

# 3. Re-crawl later: only changed pages are processed again
pia-crawler crawl https://picassist.in -o picassist.json --update

# 4. Serve a search API for Pia
pia-crawler serve picassist.json --host 0.0.0.0 --port 8077 --api-key CHANGE_ME
#    GET /search?q=how+much+does+it+cost&k=3   (header X-Api-Key: CHANGE_ME)
#    GET /health
```

Useful crawl options:

| Option | What it does |
| --- | --- |
| `--max-pages 200` | Stop after this many pages kept |
| `--exclude /blog/` | Skip URLs matching a regex (repeatable) |
| `--include /services/` | Only keep URLs matching a regex (repeatable) |
| `--delay 1.0` | Seconds between requests (robots.txt crawl-delay wins if larger) |
| `--embed` | Add local embeddings for hybrid search (needs the `embed` extra) |
| `--render` | Render JavaScript-only pages with Playwright (needs the `render` extra) |
| `--no-sitemap` | Only follow links, ignore sitemap.xml |

### From Python

```python
from pia_crawler import crawl_site, CrawlOptions, Searcher, KnowledgeBase

kb = crawl_site("https://smilelinedental.in", CrawlOptions(max_pages=100, exclude=[r"/blog/"]))
kb.save("smileline.json")

for r in Searcher(kb.chunks).search("teeth cleaning price", k=3):
    print(round(r.score, 2), r.chunk.url, r.chunk.heading, r.chunk.text[:80])
```

Hybrid search with local embeddings:

```python
from pia_crawler.embed import LocalEmbedder
emb = LocalEmbedder()                          # multilingual MiniLM, runs on CPU
kb = crawl_site("https://picassist.in", embedder=emb)
results = Searcher(kb.chunks, embedder=emb).search("kitna kharcha aayega")
```

## Connect it to Pia on picassist.in

1. Run the search API on any small server (or a free tier that runs Python): `pia-crawler serve picassist.json --host 0.0.0.0 --port 8077 --api-key CHANGE_ME`
2. In Vercel, add the environment variables `PIA_SEARCH_URL=https://your-server:8077` and `PIA_SEARCH_KEY=CHANGE_ME`, then redeploy.
3. Pia then uses the crawled pages whenever her built-in knowledge base does not cover a question. If `ANTHROPIC_API_KEY` is also set, the crawled pages are added to the AI's context.

`GET https://picassist.vercel.app/api/pia` shows `"crawledSearch": true` once it is connected.

## Selling Pia to other businesses (Phase 2)

Each customer's website becomes its own knowledge base:

```bash
pia-crawler crawl https://customer-site.com -o customer-42.json --update
pia-crawler export-postgres customer-42.json --bot-id 42 --dsn postgresql://picassist:secret@localhost:5432/picassist
```

The export writes to the `kb_sources` and `kb_chunks` tables (`pia-crawler schema` prints them), replacing only that bot's crawled pages, so manual KB articles and FAQs stay. Laravel can schedule the re-crawl weekly and search with Postgres full-text plus pgvector.

## kb.json format

```json
{
  "format": 1, "site": "https://picassist.in", "created_at": "...", "embedding_model": null,
  "pages":  [{ "url": "...", "title": "...", "content_hash": "...", "words": 412, "status": "added", "links": ["..."] }],
  "chunks": [{ "id": "a1b2...", "url": "...", "title": "Pricing", "heading": "Growth plan", "text": "...", "words": 87, "position": 2 }],
  "skipped": [{ "url": ".../private", "reason": "blocked by robots.txt" }]
}
```

## Tests

```bash
pip install ".[dev]"
pytest
```

The tests crawl a small local website (menus, footer, cookie banner, robots.txt, sitemap, redirects, noindex, a Hindi page) and check extraction, search, incremental re-crawls and the search API.

"""pia-crawler: crawl a business website into a local knowledge base for the Pia chatbot.

Everything runs on your own machine: crawling, cleaning, chunking and search (BM25, plus optional
on-device embeddings). No OpenAI or other paid API is needed to build or search the knowledge base.

    from pia_crawler import crawl_site, CrawlOptions, Searcher
    kb = crawl_site("https://picassist.in", CrawlOptions(max_pages=100))
    kb.save("kb.json")
    for r in Searcher(kb.chunks).search("how much does it cost"):
        print(r.score, r.chunk.url, r.chunk.text[:80])
"""

__version__ = "0.1.0"

from .chunk import Chunk, chunk_page
from .crawl import CrawlOptions, crawl_site
from .extract import Page, extract
from .kb import KnowledgeBase
from .search import Searcher, tokenize

__all__ = ["Chunk", "chunk_page", "CrawlOptions", "crawl_site", "Page", "extract", "KnowledgeBase", "Searcher", "tokenize", "__version__"]

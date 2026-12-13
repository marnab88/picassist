import functools
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

LONG = "PicAssist puts an AI receptionist on your WhatsApp number. It answers customer questions, books appointments, sends reminders and collects payments for local businesses every day."


def page(title, body, head=""):
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{title}</title>
<meta name="description" content="{title} page of the test site">{head}</head>
<body>
<header><a href="/">Logo</a><nav class="main-nav"><a href="/">Home</a><a href="/pricing">Pricing</a><a href="/features">Features</a><span>NAVTEXT menu words</span></nav></header>
<div class="cookie-banner">COOKIETEXT We use cookies to improve your experience. Accept all cookies?</div>
<main>{body}</main>
<footer><p>FOOTERTEXT Copyright 2026 test company. All rights reserved.</p><a href="/private/secret">secret</a></footer>
<script>var SCRIPTTEXT = "should not appear";</script>
</body></html>"""


@pytest.fixture()
def site(tmp_path: Path):
    root = tmp_path / "www"
    root.mkdir()
    handler = functools.partial(_QuietHandler, directory=str(root))
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    base = f"http://127.0.0.1:{httpd.server_address[1]}"
    files = {
        "index.html": page("PicAssist Home", f"""<h1>PicAssist</h1><p>{LONG}</p>
            <h2>How it works</h2><p>Connect your number with Facebook login. Teach Pia your services and prices or paste your website. Go live and share your QR code with customers in about thirty minutes.</p>
            <a href="/blog/post?utm_source=newsletter&amp;utm_medium=email#top">Blog</a>
            <a href="/thin">Thin</a> <a href="/hidden">Hidden</a>
            <a href="https://external.example.com/page">External</a> <a href="mailto:info@picassist.in">Mail</a>
            <a href="/brochure.pdf">PDF</a>"""),
        "pricing/index.html": page("Pricing", """<h1>Pricing</h1>
            <h2>Starter plan</h2><p>The Starter plan costs 1,299 rupees per month and includes 600 AI replies, two team members, bookings, reminders and Google reviews for a small business.</p>
            <h2>Growth plan</h2><p>The Growth plan costs 3,499 rupees per month with 2,500 AI replies, unlimited team members, website learning and UPI payment links.</p>
            <p>कीमत ₹3,499 प्रति माह है और इसमें असीमित टीम सदस्य शामिल हैं।</p>"""),
        "features/index.html": page("Features", """<h1>Features</h1><ul>
            <li>Answers customer questions from your own prices and FAQs, never made up.</li>
            <li>Books appointments in real free slots without double-booking.</li>
            <li>Sends reminders a day before and two hours before each visit.</li>
            <li>Asks happy customers for Google reviews after every visit.</li></ul>"""),
        "faq/index.html": page("FAQ", """<h1>Frequently asked questions</h1><h2>Can I keep my WhatsApp Business app?</h2>
            <p>Yes. You can keep using the WhatsApp Business app on your phone while Pia replies on the same number to every customer.</p>"""),
        "blog/post/index.html": page("Blog post", f"<h1>Why clinics need a WhatsApp receptionist</h1><p>{LONG} Clinics lose patients when messages wait until morning.</p>"),
        "thin/index.html": page("Thin", "<h1>Hi</h1><p>Too short.</p>"),
        "hidden/index.html": page("Hidden", f"<h1>Hidden</h1><p>{LONG}</p>", head='<meta name="robots" content="noindex">'),
        "private/secret/index.html": page("Secret", f"<h1>Secret</h1><p>SECRETTEXT {LONG}</p>"),
        "robots.txt": f"User-agent: *\nDisallow: /private\nSitemap: {base}/sitemap.xml\n",
        "sitemap.xml": f"""<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
            <url><loc>{base}/features</loc></url><url><loc>{base}/faq</loc></url></urlset>""",
    }
    for name, content in files.items():
        f = root / name
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(content, encoding="utf-8")
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    yield base, root
    httpd.shutdown()
    httpd.server_close()


class _QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

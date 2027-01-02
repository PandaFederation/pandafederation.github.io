#!/usr/bin/env python3
"""Generate /faq/ — the compiled F.A.Q. and directory page for pandafederation.com.

Runs as a sibling build module from scripts/build.py (before chrome.py, so the
generated page gets the shared nav, footer, CSP and site-search widget, and
before agents.py, so the sitemap and Markdown mirrors include it).

Sources (public site files only, no network):
  - every public HTML page that the site search indexes (same discovery and
    noindex / private / draft rules as scripts/site_guide.py)
  - the FAQ sections already published on those pages (details/summary and
    h3 question lists under a "Frequently asked questions" / "FAQ" heading)
  - the same document list the site search uses (scripts/site_guide.build_docs)
    for the directory of pages, free tools, MCP servers, Apify Actors, apps and
    Agensi skills, including list rates shown on the Apify cards.

The FAQ page itself is never a source (no recursive self-inclusion), and
scripts/site_guide.py keeps /faq/ out of knowledge.json so search results are
not filled with duplicate copies of every answer.

Pure Python standard library. Deterministic output: the page is rewritten only
when its content changes.
"""
from __future__ import annotations

import html
import importlib.util
import os
import re
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse

SITE = "https://pandafederation.com"
FAQ_REL = "faq/index.html"
FAQ_URL = "/faq/"
SHELL_REL = "tools/index.html"

ALLOWED_TAGS = {"a", "strong", "b", "em", "i", "code", "br", "ul", "ol", "li", "p", "sup", "sub"}
VOID = {"br"}
DROP_WITH_CONTENT = {"script", "style", "svg", "noscript", "template", "button", "select",
                     "option", "textarea", "input", "canvas", "iframe", "form", "img", "progress"}
BLOCK = {"p", "li", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre", "td", "th", "dt", "dd",
         "div", "section", "article", "ul", "ol", "table", "tr", "details", "summary", "figcaption",
         "main", "header", "footer", "dl"}
FAQ_HEADING_RE = re.compile(r"^\s*(frequently asked questions|faq|faqs)\s*$", re.I)
INTERNAL_HOSTS = {"pandafederation.com", "www.pandafederation.com"}


def _root() -> str:
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _load_site_guide(root: str):
    path = os.path.join(root, "scripts", "site_guide.py")
    spec = importlib.util.spec_from_file_location("site_guide_for_faq", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)  # type: ignore[union-attr]
    return mod


def page_url_for(rel: str) -> str:
    if rel == "index.html":
        return "/"
    if rel.endswith("/index.html"):
        return "/" + rel[: -len("index.html")]
    return "/" + rel


# ------------------------------------------------------------ sanitizer
class _Sanitizer(HTMLParser):
    """Rebuild a small, safe subset of inline/list HTML with root-relative links."""

    def __init__(self, base_url: str) -> None:
        super().__init__(convert_charrefs=True)
        self.base = base_url
        self.out: list[str] = []
        self.stack: list[str] = []
        self.drop = 0

    def _href(self, href: str) -> str | None:
        href = (href or "").strip()
        if not href:
            return None
        low = href.lower()
        if low.startswith(("javascript:", "data:", "vbscript:")):
            return None
        if href.startswith("#"):
            return None if self.base == FAQ_URL else self.base + href
        absolute = urljoin(SITE + self.base, href)
        p = urlparse(absolute)
        if p.scheme not in ("http", "https", "mailto"):
            return None
        if p.scheme in ("http", "https") and (p.hostname or "").lower() in INTERNAL_HOSTS:
            path = p.path or "/"
            if path.startswith("/faq/") or path == "/faq":
                return None
            return path + (("?" + p.query) if p.query else "") + (("#" + p.fragment) if p.fragment else "")
        return absolute

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        if self.drop:
            if tag not in VOID and tag not in ("img", "input", "br"):
                self.drop += 1
            return
        if tag in DROP_WITH_CONTENT:
            if tag not in ("img", "input", "br"):
                self.drop = 1
            return
        if tag not in ALLOWED_TAGS:
            return
        if tag == "br":
            self.out.append(" ")
            return
        if tag == "a":
            href = self._href(dict(attrs).get("href") or "")
            if href is None:
                self.stack.append("a-skip")
                return
            ext = href.startswith(("http://", "https://"))
            self.out.append(f'<a href="{html.escape(href, quote=True)}"' + (' rel="noopener"' if ext else "") + ">")
            self.stack.append("a")
            return
        self.out.append(f"<{tag}>")
        self.stack.append(tag)

    def handle_startendtag(self, tag, attrs):
        if tag.lower() == "br" and not self.drop:
            self.out.append(" ")

    def handle_endtag(self, tag):
        tag = tag.lower()
        if self.drop:
            self.drop -= 1
            return
        if tag in VOID or tag not in ALLOWED_TAGS:
            return
        if tag in self.stack or (tag == "a" and "a-skip" in self.stack):
            while self.stack:
                top = self.stack.pop()
                if top == "a-skip":
                    if tag == "a":
                        break
                    continue
                self.out.append(f"</{top}>")
                if top == tag:
                    break

    def handle_data(self, data):
        if not self.drop:
            self.out.append(html.escape(data, quote=False))

    def result(self) -> str:
        while self.stack:
            top = self.stack.pop()
            if top != "a-skip":
                self.out.append(f"</{top}>")
        s = "".join(self.out)
        s = re.sub(r"\s+", " ", s).strip()
        s = re.sub(r"<(p|li)>\s*</\1>", "", s)
        return s


def sanitize(fragment: str, base_url: str) -> str:
    s = _Sanitizer(base_url)
    s.feed(fragment)
    s.close()
    return s.result()


def text_of(fragment: str) -> str:
    t = re.sub(r"<[^>]+>", " ", fragment)
    return re.sub(r"\s+", " ", html.unescape(t)).strip()


# ------------------------------------------------------------ page model
class _Model(HTMLParser):
    """Collect an ordered list of blocks from <main>: headings, paragraphs,
    lists, and details/summary pairs, keeping inner HTML for answers."""

    def __init__(self, raw: str) -> None:
        super().__init__(convert_charrefs=False)
        self.raw = raw
        self.line_starts = [0]
        for m in re.finditer(r"\n", raw):
            self.line_starts.append(m.end())
        self.main_depth = 0
        self.drop = 0
        self.blocks: list[dict] = []
        self.cur: dict | None = None
        self.details: list[dict] = []
        self.capture: list[dict] = []  # stack of open capture targets
        self.ids: set[str] = set()
        self.in_faq_section = 0
        self.section_stack: list[bool] = []
        self.container_ends: dict[int, int] = {}
        self.cstack: list[tuple[str, int]] = []
        self.container = -1

    def _pos(self) -> int:
        ln, col = self.getpos()
        return self.line_starts[ln - 1] + col

    def _flush(self) -> None:
        if self.cur is not None:
            self.cur["end"] = self._pos()
            if self.cur["html"].strip():
                self.blocks.append(self.cur)
        self.cur = None

    def handle_starttag(self, tag, attrs_list):
        tag = tag.lower()
        attrs = {k.lower(): v for k, v in attrs_list}
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        if tag == "main" and self.main_depth == 0:
            self.main_depth = 1
            return
        if self.main_depth == 0:
            return
        if tag not in VOID and tag not in ("img", "input", "br", "hr", "meta", "link"):
            self.main_depth += 1
        if self.drop:
            if tag in DROP_WITH_CONTENT and tag not in ("img", "input"):
                self.drop += 1
            return
        if tag in DROP_WITH_CONTENT:
            if tag not in ("img", "input"):
                self.drop = 1
            return
        if tag == "section":
            is_faq = "faq" in (attrs.get("class") or "").split()
            self.section_stack.append(is_faq)
            if is_faq:
                self.in_faq_section += 1
        if tag == "details":
            self._flush()
            d = {"type": "details", "summary": "", "html": "", "in_faq": self.in_faq_section > 0,
                 "private": _private(attrs)}
            self.details.append(d)
            self.capture.append({"kind": "details", "d": d, "depth": 1, "in_summary": False})
            return
        if self.capture:
            top = self.capture[-1]
            if tag == "summary" and top["kind"] == "details":
                top["in_summary"] = True
            return
        if tag in ("h1", "h2", "h3", "h4", "p", "li", "blockquote", "pre", "dt", "dd"):
            self._flush()
            self.cur = {"type": tag, "html": "", "in_faq": self.in_faq_section > 0, "private": _private(attrs),
                        "start": self._pos(), "container": self.container}
        if tag in ("article", "section", "div", "main") or (tag == "main"):
            self.cstack.append((tag, self._pos()))
            self.container = self._pos()
        elif tag == "br" and self.cur is not None:
            self.cur["html"] += " "

    def handle_startendtag(self, tag, attrs):
        if tag.lower() == "br" and self.cur is not None and not self.drop:
            self.cur["html"] += " "

    def handle_endtag(self, tag):
        tag = tag.lower()
        if self.main_depth == 0:
            return
        if tag == "main" and self.main_depth == 1:
            self._flush()
            self.main_depth = 0
            return
        if tag not in VOID and tag not in ("img", "input", "br", "hr", "meta", "link"):
            self.main_depth -= 1
        if self.drop:
            if tag in DROP_WITH_CONTENT:
                self.drop -= 1
            return
        if self.capture:
            top = self.capture[-1]
            if tag == "summary":
                top["in_summary"] = False
                return
            if tag == "details":
                self.capture.pop()
                return
            return
        if tag in ("h1", "h2", "h3", "h4", "p", "li", "blockquote", "pre", "dt", "dd"):
            self._flush()
        if tag == "section" and self.section_stack:
            if self.section_stack.pop():
                self.in_faq_section -= 1
        if tag in ("article", "section", "div") and self.cstack:
            for k in range(len(self.cstack) - 1, -1, -1):
                if self.cstack[k][0] == tag:
                    _, cstart = self.cstack.pop(k)
                    self.container_ends[cstart] = self._pos()
                    break
            self.container = self.cstack[-1][1] if self.cstack else -1

    def _append_raw(self, s: str) -> None:
        if self.drop:
            return
        if self.capture:
            top = self.capture[-1]
            d = top["d"]
            if top["in_summary"]:
                d["summary"] += s
            else:
                d["html"] += s
            return
        if self.cur is not None:
            self.cur["html"] += s

    def handle_data(self, data):
        self._append_raw(html.escape(data, quote=False))

    def handle_entityref(self, name):
        self._append_raw(f"&{name};")

    def handle_charref(self, name):
        self._append_raw(f"&#{name};")

    def handle_starttag_raw_passthrough(self):
        pass


def _private(attrs: dict) -> bool:
    if "hidden" in attrs:
        return True
    for k in ("data-private", "data-noindex", "data-draft"):
        if k in attrs:
            return True
    style = (attrs.get("style") or "").replace(" ", "").lower()
    return "display:none" in style


class _Model2(_Model):
    """Adds raw start-tag capture so inline markup inside answers is kept."""

    def handle_starttag(self, tag, attrs_list):
        t = tag.lower()
        was_capturing = (bool(self.capture) and not (t == "details")) or (not self.capture and self.cur is not None and t not in BLOCK)
        before_drop = self.drop
        super().handle_starttag(tag, attrs_list)
        if was_capturing and not before_drop and t not in DROP_WITH_CONTENT:
            self._append_raw(self.get_starttag_text() or "")
        elif was_capturing and t in DROP_WITH_CONTENT:
            pass

    def handle_endtag(self, tag):
        t = tag.lower()
        capturing = bool(self.capture) and not (t == "details" and len(self.capture) == 1 and self.capture[-1]["kind"] == "details")
        inline_in_block = (not self.capture) and self.cur is not None and t not in BLOCK and self.main_depth > 0
        in_summary = bool(self.capture) and self.capture[-1].get("in_summary")
        super().handle_endtag(tag)
        if inline_in_block and not self.drop and t not in DROP_WITH_CONTENT and self.cur is not None:
            self.cur["html"] += f"</{t}>"
        if capturing and not self.drop and t not in DROP_WITH_CONTENT and t != "summary" and not in_summary:
            if self.capture:
                self._append_raw(f"</{t}>")


def parse_page(raw: str) -> _Model2:
    m = _Model2(raw)
    m.feed(raw)
    m.close()
    m._flush()
    return m


def extract_faqs(raw: str, url: str) -> list[dict]:
    """Return [{q, a_html}] published FAQ entries on one page."""
    model = parse_page(raw)
    out: list[dict] = []
    for d in model.details:
        if d.get("private"):
            continue
        q = text_of(d["summary"])
        if not q or q.lower() in ("mcp client config", "example api request"):
            continue
        if not (d["in_faq"] or q.endswith("?")):
            continue
        a = sanitize(d["html"], url)
        if text_of(a):
            out.append({"q": q, "a": a})
    # h3 question lists under an FAQ heading
    blocks = model.blocks
    i = 0
    while i < len(blocks):
        b = blocks[i]
        if b["type"] in ("h2", "h3") and FAQ_HEADING_RE.match(text_of(b["html"])):
            level = b["type"]
            j = i + 1
            q = None
            ans: list[str] = []
            limit = model.container_ends.get(b.get("container"), len(model.raw))
            while j < len(blocks):
                nb = blocks[j]
                if nb.get("start", 0) > limit:
                    break
                if nb["type"] in ("h1", "h2") and not (level == "h3" and nb["type"] == "h3"):
                    break
                if nb["type"] == "h3":
                    if q and ans:
                        out.append({"q": q, "a": sanitize(" ".join(ans), url)})
                    q = text_of(nb["html"]) if not nb.get("private") else None
                    ans = []
                elif q and nb["type"] in ("p", "li", "blockquote", "pre") and not nb.get("private"):
                    ans.append(f"<p>{nb['html']}</p>" if nb["type"] != "li" else f"<li>{nb['html']}</li>")
                j += 1
            if q and ans:
                joined = " ".join(ans)
                if "<li>" in joined:
                    joined = "<ul>" + joined + "</ul>"
                out.append({"q": q, "a": sanitize(joined, url)})
            i = j
            continue
        i += 1
    # de-duplicate within a page
    seen = set()
    uniq = []
    for f in out:
        key = f["q"].lower()
        if key in seen or not text_of(f["a"]):
            continue
        seen.add(key)
        uniq.append(f)
    return uniq


def section_html(raw: str, url: str, start_re: str, stop_tags=("h2",)) -> str:
    """Sanitized HTML of the blocks after the first block matching start_re, until the next h2."""
    model = parse_page(raw)
    blocks = model.blocks
    for i, b in enumerate(blocks):
        if re.search(start_re, text_of(b["html"]), re.I) and (b["type"] in ("h1", "h2", "h3", "p", "blockquote") ):
            parts = []
            for nb in blocks[i + 1:]:
                if nb["type"] in stop_tags or nb["type"] == "h1":
                    break
                if nb.get("private"):
                    continue
                if nb["type"] == "li":
                    parts.append(f"<li>{nb['html']}</li>")
                elif nb["type"] in ("p", "blockquote", "h3"):
                    parts.append(f"<p>{nb['html']}</p>")
            joined = "".join(parts)
            joined = re.sub(r"((?:<li>.*?</li>)+)", r"<ul>\1</ul>", joined, flags=re.S)
            return sanitize(joined, url)
    return ""


def first_paragraph(raw: str, url: str, start_re: str) -> str:
    model = parse_page(raw)
    for b in model.blocks:
        if b["type"] == "p" and re.search(start_re, text_of(b["html"]), re.I) and not b.get("private"):
            return sanitize(f"<p>{b['html']}</p>", url)
    return ""


# ------------------------------------------------------------ cards
class _Cards(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.cards: list[dict] = []
        self.cur: dict | None = None
        self.depth = 0
        self.in_h = False
        self.in_pill = False
        self.in_price = False
        self.in_p = False

    def handle_starttag(self, tag, attrs_list):
        a = {k.lower(): v for k, v in attrs_list}
        cls = (a.get("class") or "").split()
        if self.cur is None:
            if tag == "article" and "card" in cls:
                self.cur = {"id": a.get("id") or "", "title": "", "pill": "", "desc": "", "price": "", "links": []}
                self.depth = 1
            return
        if tag == "article":
            self.depth += 1
        if tag in ("h2", "h3") and not self.cur["title"]:
            self.in_h = True
        elif tag == "span" and "pill" in cls:
            self.in_pill = True
        elif tag == "p" and "price" in cls:
            self.in_price = True
        elif tag == "p" and not self.cur["desc"]:
            self.in_p = True
        elif tag == "a" and a.get("href"):
            self.cur["links"].append((a.get("href"), ""))
            self._link = True

    def handle_endtag(self, tag):
        if self.cur is None:
            return
        if tag in ("h2", "h3"):
            self.in_h = False
        elif tag == "span":
            self.in_pill = False
        elif tag == "p":
            self.in_price = False
            self.in_p = False
        if tag == "article":
            self.depth -= 1
            if self.depth == 0:
                self.cards.append(self.cur)
                self.cur = None

    def handle_data(self, data):
        if self.cur is None:
            return
        if self.in_h:
            self.cur["title"] += data
        elif self.in_pill:
            self.cur["pill"] += data
        elif self.in_price:
            self.cur["price"] += data
        elif self.in_p:
            self.cur["desc"] += data


def read_cards(path: str) -> list[dict]:
    if not os.path.exists(path):
        return []
    p = _Cards()
    raw = open(path, encoding="utf-8").read()
    # Keep the listing's own description and links as the directory entry.
    raw = re.sub(r'<!-- demo-video:[A-Za-z0-9_-]{11} -->.*?<!-- /demo-video -->', "", raw, flags=re.S)
    p.feed(raw)
    p.close()
    for c in p.cards:
        for k in ("title", "pill", "desc", "price"):
            c[k] = re.sub(r"\s+", " ", c[k]).strip()
    return p.cards


# ------------------------------------------------------------ build page
def slugify(s: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
    return s[:70] or "item"


def public_pages(root: str, sg) -> list[tuple[str, str, str]]:
    """[(rel, url, raw)] for public pages, using the site-search visibility rules."""
    out = []
    for rel in sg.discover_public_html(root):
        if rel == FAQ_REL or rel.startswith("faq/"):
            continue
        raw = open(os.path.join(root, rel), encoding="utf-8", errors="replace").read()
        p = sg._PageParser()
        p.feed(raw)
        p.close()
        if p.noindex or p.private_page or not p.has_main:
            continue
        url = sg._canonical_path(p.canonical, page_url_for(rel))
        if not sg.sanitize_url(url, allow_external=False):
            continue
        out.append((rel, url, raw))
    return out


def _read(root: str, rel: str) -> str:
    p = os.path.join(root, rel)
    return open(p, encoding="utf-8").read() if os.path.exists(p) else ""


def build_faq_html(root: str, actors: list[dict] | None = None) -> tuple[str, dict]:
    sg = _load_site_guide(root)
    pages = public_pages(root, sg)
    by_url = {u: (rel, raw) for rel, u, raw in pages}
    docs = sg.build_docs(root, live_actors=actors)
    public_urls = {u for _, u, _ in pages}

    # Catalog docs must point at a page that is still public (listedOn) or be external.
    def doc_public(d: dict) -> bool:
        base = str(d.get("url") or "").split("#", 1)[0]
        if d.get("external"):
            listed = d.get("listedOn")
            return (listed in public_urls) if listed else True
        return base in public_urls and base != FAQ_URL

    docs = [d for d in docs if doc_public(d) and not str(d.get("url", "")).startswith(FAQ_URL)]

    # ---------- published FAQs
    faq_groups: list[tuple[str, str, list[dict]]] = []
    seen_q: set[str] = set()
    for rel, url, raw in pages:
        items = []
        for f in extract_faqs(raw, url):
            key = re.sub(r"\W+", " ", f["q"].lower()).strip()
            if key in seen_q:
                continue
            seen_q.add(key)
            items.append(f)
        if items:
            title = next((d["title"] for d in docs if d["url"] == url), None) or url
            faq_groups.append((url, title, items))

    # ---------- common questions compiled from the site's own pages
    common: list[tuple[str, str, str, str]] = []  # (id, question, answer html, source url)

    def add_common(cid, q, answer, src):
        if answer and text_of(answer):
            common.append((cid, q, answer, src))

    if "/about.html" in by_url:
        raw = by_url["/about.html"][1]
        a = first_paragraph(raw, "/about.html", r"^Panda Federation is")
        b = section_html(raw, "/about.html", r"^What we build$")
        add_common("what-is-panda-federation", "What is Panda Federation?", a + b, "/about.html")
    if "/tools/" in by_url:
        raw = by_url["/tools/"][1]
        a = first_paragraph(raw, "/tools/", r"free tools")
        b = first_paragraph(raw, "/tools/", r"What these are")
        add_common("what-is-free", "Which tools are free?", a + b, "/tools/")
    if "/pricing.html" in by_url:
        pricing_ans = (
            '<p><strong>Free tools &amp; installs:</strong> all <a href="/tools/">free browser tools</a>, the '
            '<a href="/data-broker-removal/">data broker removal guide</a>, the '
            '<a href="/quiet-file-team/">Quiet File Team</a> Bash core, and '
            '<a href="/quiet-file-team-mcp/">Quiet File Team MCP</a> are 100% free with no signup or API key. '
            'Installing any Panda Federation <a href="/mcp.html">MCP server</a> from PyPI is also free.</p>'
            '<p><strong>Pay-per-event Apify Actors:</strong> our <a href="/apify.html">Apify Actors</a> — and the '
            'public-data MCP servers that call them using your own <code>APIFY_TOKEN</code> — bill to your Apify '
            'account at pay-per-event list rates (plus Apify&#x27;s small Actor-start event). Paid Apify plans pay '
            'lower tiered rates. See the <a href="/pricing.html">Pricing page</a> for current list rates; the '
            'Apify Store page is authoritative.</p>'
            '<p><strong>Optional paid kits &amp; services:</strong> optional pre-configured Quiet File Team setup '
            'kits are $29 one-time on Apify or Agensi. Paid <a href="/agensi.html">Agensi skills</a> and '
            '<a href="/services.html">Fiverr or Upwork packages</a> show their prices on those listings.</p>'
        )
        add_common("pricing", "How much do Panda Federation tools cost?", pricing_ans, "/pricing.html")
    if "/mcp.html" in by_url:
        raw = by_url["/mcp.html"][1]
        mcp_faq = [f for f in extract_faqs(raw, "/mcp.html")]
        inst = section_html(raw, "/mcp.html", r"^MCP servers$") if not mcp_faq else ""
        ans = "".join(f"<p><strong>{html.escape(f['q'])}</strong></p>{f['a']}" for f in mcp_faq) + inst
        add_common("install-mcp", "How do I install a Panda Federation MCP server, and is it free?", ans, "/mcp.html")
    if "/contact.html" in by_url:
        raw = by_url["/contact.html"][1]
        a = first_paragraph(raw, "/contact.html", r"Email is the fastest way")
        email_p = first_paragraph(raw, "/contact.html", r"^Email:")
        b = first_paragraph(raw, "/contact.html", r"^We reply by email")
        add_common("support", "How do I contact support?", a + email_p + b, "/contact.html")
    if "/refunds.html" in by_url:
        raw = by_url["/refunds.html"][1]
        a = first_paragraph(raw, "/refunds.html", r"^Who issued the charge")
        b = section_html(raw, "/refunds.html", r"^Who issued the charge")
        add_common("refunds", "How do refunds work?", a + b, "/refunds.html")
    if "/payments-and-taxes/" in by_url:
        add_common(
            "payments-and-taxes",
            "How are sales tax, VAT, and GST handled when I pay?",
            '<p>pandafederation.com does not take payments. See <a href="/payments-and-taxes/">Payments and taxes</a> '
            'for how each checkout handles sales tax, VAT, and GST.</p>',
            "/payments-and-taxes/",
        )
    if "/privacy.html" in by_url:
        raw = by_url["/privacy.html"][1]
        a = first_paragraph(raw, "/privacy.html", r"^Panda Federation is a small workshop")
        b = ""
        for blk in parse_page(raw).blocks:
            if blk["type"] in ("p", "li") and re.search(r"site search box (?:are|is) masked", text_of(blk["html"]), re.I):
                b = sanitize(f"<p>{blk['html']}</p>", "/privacy.html")
                break
        add_common("privacy", "What information does Panda Federation collect?", a + b, "/privacy.html")

    # ---------- directory
    page_docs = [d for d in docs if "#" not in d["url"] and not d.get("external")]
    groups: list[tuple[str, str, list[dict]]] = []

    def pick(pred):
        return [d for d in page_docs if pred(d)]

    free_tools = pick(lambda d: d["url"].startswith("/tools/") and d["url"] != "/tools/")
    qft = pick(lambda d: d["url"].startswith("/quiet-file-team"))
    guides = pick(lambda d: d["url"].startswith("/data-broker-removal"))
    updates = pick(lambda d: d["url"].startswith(("/digest", "/whats-new")))
    used = {d["url"] for d in free_tools + qft + guides + updates}
    site_pages = [d for d in page_docs if d["url"] not in used]
    site_pages.append({
        "title": "F.A.Q. & Site Directory",
        "url": FAQ_URL,
        "kind": "F.A.Q.",
        "desc": "This page — compiled F.A.Q. and directory of every public Panda Federation page, tool, and listing.",
        "passages": [],
    })
    site_pages.sort(key=lambda d: (d["url"] != "/", d["title"].lower()))
    mcp = [d for d in docs if d.get("kind") == "MCP server"]
    apify = [d for d in docs if d.get("kind") == "Apify Actor"]
    apps = [d for d in docs if d.get("kind") == "App or repo"]
    skills = [d for d in docs if d.get("kind") == "Agensi skill"]

    apify_cards = {c["title"]: c for c in read_cards(os.path.join(root, "apify.html"))}
    skill_cards = {c["title"]: c for c in read_cards(os.path.join(root, "agensi.html"))}

    stats = {
        "pages": len(page_docs), "free_tools": len(free_tools), "mcp": len(mcp), "apify": len(apify),
        "apps": len(apps), "skills": len(skills),
        "published_faqs": sum(len(g[2]) for g in faq_groups), "common": len(common),
    }

    e = lambda s: html.escape(s or "", quote=True)

    def link(url: str, label: str) -> str:
        ext = url.startswith(("http://", "https://"))
        return f'<a href="{e(url)}"' + (' rel="noopener"' if ext else "") + f">{e(label)}</a>"

    def tidy_title(s: str) -> str:
        return re.sub(r"([^0-9]):([A-Za-z])", r"\1: \2", re.sub(r"\s+:", ":", s or ""))

    def page_title(url: str) -> str:
        for d in page_docs:
            if d["url"] == url:
                return d["title"]
        return url

    toc: list[tuple[str, str]] = [("common-questions", "Common questions")]
    body: list[str] = []

    body.append('<section id="common-questions" class="faq-block" aria-labelledby="common-questions-h">')
    body.append('<h2 id="common-questions-h">Common questions</h2>')
    body.append('<p class="note">Short answers quoted from the Panda Federation pages linked under each answer. If a detail changes, the linked page is authoritative.</p>')
    for cid, q, ans, src in common:
        body.append(f'<details class="faq-item" id="q-{cid}"><summary>{e(q)}</summary><div class="faq-answer">{ans}'
                    f'<p class="faq-source">Source: {link(src, page_title(src))}</p></div></details>')
    body.append("</section>")

    if faq_groups:
        toc.append(("published-faqs", "Questions answered on each page"))
        body.append('<section id="published-faqs" class="faq-block" aria-labelledby="published-faqs-h">')
        body.append('<h2 id="published-faqs-h">Questions answered on each page</h2>')
        body.append('<p class="note">Every question-and-answer already published in a FAQ section on a public Panda Federation page, grouped by page.</p>')
        for url, title, items in faq_groups:
            gid = "faq-" + slugify(url.strip("/") or "home")
            body.append(f'<h3 id="{gid}">{link(url, title)}</h3>')
            for f in items:
                body.append(f'<details class="faq-item"><summary>{e(f["q"])}</summary><div class="faq-answer">{f["a"]}'
                            f'<p class="faq-source">Source: {link(url, title)}</p></div></details>')
        body.append("</section>")

    toc.append(("directory", "Directory of pages, tools, and listings"))

    def dir_section(sid: str, heading: str, items: list[dict], render, intro: str = "") -> None:
        if not items:
            return
        toc.append((sid, f"{heading} ({len(items)})"))
        body.append(f'<section id="{sid}" class="faq-block faq-dir" aria-labelledby="{sid}-h">')
        body.append(f'<h2 id="{sid}-h">{e(heading)}<span class="faq-count"> ({len(items)})</span></h2>')
        if intro:
            body.append(f'<p class="note">{intro}</p>')
        body.append('<ul class="faq-list">')
        for d in items:
            body.append(render(d))
        body.append("</ul></section>")

    def render_page(d: dict) -> str:
        desc = d.get("desc") or ""
        return (f'<li><h3>{link(d["url"], tidy_title(d["title"]))}</h3>'
                + (f"<p>{e(desc)}</p>" if desc else "")
                + f'<p class="faq-meta">{e(d.get("kind") or "Site page")} · <code>{e(d["url"])}</code></p></li>')

    def render_mcp(d: dict) -> str:
        ps = [p for p in d.get("passages") or [] if p not in ("Install", "MCP client config", "Ask your agent")]
        desc = next((p for p in ps if not p.startswith(("uvx", "{", "“"))), d.get("desc") or "")
        install = next((p for p in ps if p.startswith("uvx")), "")
        return (f'<li><h3>{link(d["url"], tidy_title(d["title"]))}</h3>'
                + (f"<p>{e(desc)}</p>" if desc else "")
                + (f'<p class="faq-meta">Install: <code>{e(install)}</code></p>' if install else "")
                + "</li>")

    def render_apify(d: dict) -> str:
        card = apify_cards.get(d["title"]) or {}
        ps = d.get("passages") or []
        desc = card.get("desc") or next((p for p in ps if not p.startswith("List rate")), d.get("desc") or "")
        price = card.get("price") or next((p for p in ps if p.startswith("List rate")), "")
        price = re.sub(r"^List rate:s*", "", price).strip()
        return (f'<li><h3>{link(d["url"], tidy_title(d["title"]))}</h3>'
                + (f"<p>{e(desc)}</p>" if desc else "")
                + (f'<p class="price">{e(price)}</p>' if price else "")
                + "</li>")

    def render_app(d: dict) -> str:
        desc = next((p for p in d.get("passages") or [] if p), d.get("desc") or "")
        return f'<li><h3>{link(d["url"], tidy_title(d["title"]))}</h3>' + (f"<p>{e(desc)}</p>" if desc else "") + "</li>"

    def render_skill(d: dict) -> str:
        card = skill_cards.get(d["title"]) or {}
        pill = card.get("pill") or ""
        ps = [p for p in (d.get("passages") or []) if not p.startswith("An Agensi skill from Panda Federation")]
        desc = card.get("desc") or d.get("desc") or (ps[0] if ps else "")
        if desc.startswith("An Agensi skill from Panda Federation"):
            desc = ""
        ext = next((h for h, _ in card.get("links", []) if "agensi.io/" in h), "")
        ext = sg.sanitize_url(ext, allow_external=True) if ext else None
        title_html = link(ext, tidy_title(d["title"])) if ext else link(d["url"], tidy_title(d["title"]))
        return (f'<li><h3>{title_html}</h3>'
                + (f"<p>{e(desc)}</p>" if desc else "")
                + (f'<p class="faq-meta">{e(pill)}</p>' if pill else "")
                + "</li>")

    body.append('<section id="directory" class="faq-block" aria-labelledby="directory-h">')
    body.append('<h2 id="directory-h">Directory of pages, tools, and listings</h2>')
    body.append('<p class="note">Every public page and catalog listing the site search knows about, rebuilt with the site. Pages marked private, draft, or noindex are left out.</p>')
    body.append("</section>")
    dir_section("free-tools", "Free browser tools", free_tools, render_page)
    dir_section("quiet-file-team", "Quiet File Team", qft, render_page)
    dir_section(
        "mcp-servers",
        "MCP servers",
        mcp,
        render_mcp,
        intro=(
            f'The {len(mcp)} public-data MCP servers below plus {link("/quiet-file-team-mcp/", "Quiet File Team MCP")} '
            f'(listed under Quiet File Team above) make all {len(mcp) + 1} MCP servers shown on {link("/mcp.html", "MCP Servers")}.'
        ),
    )
    dir_section(
        "apify-actors",
        "Apify Actors",
        apify,
        render_apify,
        intro=(
            f'All {len(apify)} Apify Actors below are also listed on {link("/apify.html", "Apify Tools")} and the Apify Store. '
            'Rates shown are Apify free-tier pay-per-event list rates; the Store page is authoritative.'
        ),
    )
    dir_section("apps", "Apps and repos", apps, render_app)
    dir_section(
        "agensi-skills",
        "Agensi skills",
        skills,
        render_skill,
        intro=f'All {len(skills)} Agensi skills below are also listed on {link("/agensi.html", "Agent skills")}.',
    )
    dir_section("guides", "Free guides", guides, render_page)
    dir_section("site-pages", "Site pages", site_pages, render_page)
    dir_section("updates", "Updates and digests", updates, render_page)

    body.append('<section id="still-stuck" class="faq-block" aria-labelledby="still-stuck-h">')
    body.append('<h2 id="still-stuck-h">Still can&#x27;t find it?</h2>')
    body.append('<p>Use the free site search button at the bottom right of any page, or see '
                f'{link("/contact.html", "Contact support")}, {link("/pricing.html", "Pricing")}, and {link("/refunds.html", "Refunds")}.</p>')
    body.append("</section>")

    # ---------- shell
    shell = _read(root, SHELL_REL) or _read(root, "refunds.html")
    start = shell.find("<main")
    end = shell.find("</main>")
    if start < 0 or end < 0:
        raise SystemExit("faq: shell page has no <main>")
    head = shell[:start]
    tail = shell[end + len("</main>"):]

    title = "F.A.Q. &amp; Site Directory · Panda Federation"
    desc = "Compiled F.A.Q. and directory of public Panda Federation pages, free tools, MCP servers, Apify Actors, apps, and skills."
    head = re.sub(r"<title>.*?</title>", f"<title>{title}</title>", head, count=1, flags=re.S)
    head = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{e(desc)}">', head, count=1)
    head = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{SITE}{FAQ_URL}">', head, count=1)
    for prop in ("og:title", "twitter:title"):
        head = re.sub(rf'(<meta (?:property|name)="{prop}" content=")[^"]*(">)', lambda m: m.group(1) + title + m.group(2), head)
    for prop in ("og:description", "twitter:description"):
        head = re.sub(rf'(<meta (?:property|name)="{prop}" content=")[^"]*(">)', lambda m: m.group(1) + e(desc) + m.group(2), head)
    head = re.sub(r'(<meta property="og:url" content=")[^"]*(">)', lambda m: m.group(1) + SITE + FAQ_URL + m.group(2), head)
    head = re.sub(r'(<meta property="og:image:alt" content=")[^"]*(">)', lambda m: m.group(1) + "F.A.Q. &amp; Site Directory · Panda Federation" + m.group(2), head)
    # Drop page-specific JSON-LD and styles from the shell; agents.py adds JSON-LD.
    head = re.sub(r'<script type="application/ld\+json">.*?<\/script>\s*', "", head, flags=re.S)
    head = re.sub(r'<link rel="stylesheet" href="style\.css">\s*', "", head)
    head = re.sub(r"\n?<!-- faq-style -->.*?<!-- /faq-style -->\n?", "\n", head, flags=re.S)
    style = """<!-- faq-style -->
<style>
.faq-page { max-width: 980px; }
.faq-page h1 { margin-bottom: 8px; }
.faq-lead { font-size: 1.05rem; }
.faq-try { display: flex; flex-wrap: wrap; gap: 10px; margin: 14px 0 6px; }
.faq-toc { border: 1px solid var(--border, #263042); border-radius: 12px; padding: 14px 18px; margin: 22px 0 8px; }
.faq-toc h2 { font-size: 1.05rem; margin: 0 0 8px; }
.faq-toc ol { margin: 0; padding-left: 22px; columns: 2; column-gap: 28px; }
.faq-toc li { margin: 3px 0; break-inside: avoid; }
html { scroll-behavior: auto; }
.faq-block { margin-top: 30px; scroll-margin-top: 124px; }
.faq-block h2 { scroll-margin-top: 124px; }
.faq-block h3 { scroll-margin-top: 124px; margin-top: 22px; }
.faq-count { display: inline; font-weight: 400; opacity: .7; font-size: .85em; }
.faq-list { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
.faq-list li { border: 1px solid var(--border, #263042); border-radius: 10px; padding: 12px 14px; background: var(--surface, rgba(255,255,255,0.02)); min-width: 0; overflow-wrap: anywhere; }
.faq-list h3 { margin: 0 0 6px; font-size: 1rem; }
.faq-list p { margin: 4px 0; }
.faq-meta, .faq-source { font-size: .85rem; opacity: .75; }
.faq-page [id], .faq-item { scroll-margin-top: 124px; }
.faq-answer > p:first-child { margin-top: 10px; }
.faq-top { font-size: .85rem; }
@media (max-width: 960px) { .faq-page [id], .faq-block, .faq-block h2, .faq-block h3, .faq-item { scroll-margin-top: 96px; } }
@media (max-width: 640px) { .faq-toc ol { columns: 1; } }
</style>
<!-- /faq-style -->
"""
    head = head.replace("</head>", style + "</head>", 1)

    toc_html = ['<nav class="faq-toc" aria-labelledby="faq-toc-h"><h2 id="faq-toc-h">On this page</h2><ol>']
    for sid, label in toc:
        toc_html.append(f'<li><a href="#{sid}">{e(label)}</a></li>')
    toc_html.append("</ol></nav>")

    intro = f"""<main id="main" class="wrap faq-page">
  <p class="kicker">F.A.Q. · Compiled from public Panda Federation pages</p>
  <h1>Panda Federation F.A.Q. and site directory</h1>
  <p class="faq-lead"><strong>What this page is:</strong> one place that gathers the questions and answers already published across pandafederation.com, plus a directory of every public page, free browser tool, MCP server, Apify Actor, app, and Agensi skill, each linking to its original page. It rebuilds automatically whenever the site builds, so new, changed, or removed public pages show up here too.</p>
  <p class="faq-lead"><strong>What this page is not:</strong> it is not a chatbot and does not write new answers. It only repeats public information from this site. The original page linked with each answer or listing stays authoritative, including live prices on the Apify Store.</p>
  <div class="faq-try">
    <a class="btn" href="#common-questions">Jump to common questions</a>
    <a class="btn" href="/tools/">Try a free browser tool</a>
    <a class="btn" href="/pricing.html">See pricing</a>
  </div>
  <p class="note">Pricing in brief: the free browser tools and MCP server installs are free. Apify Actors are pay-per-event at the list rates shown in the directory below and on the <a href="/pricing.html">pricing page</a>; the Apify Store page is authoritative. Paid Agensi skills and Fiverr or Upwork packages show their prices on those listings.</p>
  <p class="note">Where to start: the <a href="/">Panda Federation homepage</a> introduces all tools; try the <a href="/mcp/remote/">free keyless remote MCP server</a>, search <a href="/tools/us-eu-public-tenders/">US and EU government tenders</a>, browse <a href="/apify.html">public-data Apify Actors</a>, or coordinate local bots with <a href="/quiet-file-team/">Quiet File Team</a>.</p>
  {''.join(toc_html)}
  {''.join(body)}
  <p class="faq-top"><a href="#main">Back to top</a></p>
</main>"""
    return head + intro + tail, stats


def run(get=None, read=None, write=None, warn=None, values=None, actors=None) -> list[str]:
    root = _root()
    try:
        out, stats = build_faq_html(root, actors=actors)
    except Exception as ex:  # noqa: BLE001
        msg = f"faq: generation failed, keeping existing /faq/ page: {ex}"
        if isinstance(warn, list):
            warn.append(msg)
        else:
            print("WARN:", msg)
        return []
    dest = os.path.join(root, FAQ_REL)
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    old = open(dest, encoding="utf-8").read() if os.path.exists(dest) else None
    if old == out:
        return []
    with open(dest, "w", encoding="utf-8") as f:
        f.write(out)
    print("faq:", ", ".join(f"{k}={v}" for k, v in stats.items()))
    return [FAQ_REL]


if __name__ == "__main__":
    run()

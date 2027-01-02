#!/usr/bin/env python3
"""Automatic, zero-dependency site-search index builder and validator for pandafederation.com.

Pure Python standard library (no pip packages required) so it runs identically on
GitHub Actions, local machines, and CI with zero third-party supply-chain risk.

Can be run:
  1. As a sibling build module from scripts/build.py via run(get, read, write, warn, values, actors)
  2. Standalone via CLI:
     python3 site_guide.py --site /path/to/site --out-dir /path/to/site/site-guide
"""
from __future__ import annotations

import argparse
import datetime
import glob
import hashlib
import json
import os
import re
import sys
import tempfile
from html.parser import HTMLParser
from urllib.parse import quote, urljoin, urlparse

SITE = "https://pandafederation.com"
SCHEMA_VERSION = 2
MAX_INDEX_BYTES = 2 * 1024 * 1024  # 2 MB hard cap
WIDGET_ASSETS = ("site-guide.js", "site-guide.css")
BASELINE_REL_PATH = os.path.join("scripts", "site_guide_baseline.json")
SHA256_HEX_RE = re.compile(r"^[0-9a-f]{64}$")

BLOCK_TAGS = frozenset(
    "p li h1 h2 h3 h4 h5 h6 blockquote pre td th dt dd div section article ul ol table tr "
    "details summary figcaption main header footer form label fieldset legend dl".split()
)
DROP_TAGS = frozenset(
    "script style svg noscript template button select option textarea input canvas iframe progress img".split()
)
VOID_TAGS = frozenset(
    "area base br col embed hr img input link meta param source track wbr".split()
)

EXCLUDE_FILES = frozenset({"404.html"})
EXCLUDE_DIRS = frozenset({
    ".git", ".github", ".well-known", "node_modules", "scripts",
    "site-guide", "faq", "drafts", "private", "tmp", "backup-before-mon133",
})
CORE_REQUIRED_PAGES = frozenset({
    "/", "/pricing.html", "/refunds.html", "/contact.html",
    "/tools/", "/mcp.html", "/apify.html",
})

ALLOWED_EXTERNAL_HOSTS = frozenset({
    "apify.com",
    "www.apify.com",
    "github.com",
    "www.github.com",
    "agensi.io",
    "www.agensi.io",
    "pypi.org",
    "pandafederation.com",
    "www.pandafederation.com",
    "pandadad0214.github.io",
    "registry.modelcontextprotocol.io",
})

UI_EXACT = frozenset({
    "make", "model year", "sort", "—", "-", "clear", "decode vin", "reset filters", "load more",
    "example vins:", "try it:", "try a live example:", "all makes", "all model years", "newest first",
    "most units affected", "campaign #", "all recalls", "any advisory", "status", "results",
    "single lookup", "batch bibliography (up to 25)", "check citation", "copy shareable link",
    "export csv", "export json", "full snapshot (json)", "all", "research", "funding", "leads",
    "web & safety", "apps", "all actors", "menu", "search", "name", "email", "topic", "message",
    "send message", "choose a topic", "order or run id (optional)", "cited title", "verdict", "why",
    "domain", "grade", "score", "dmarc policy", "spf ends with", "mail provider", "posted",
    "notice type", "title", "agency", "set-aside", "snapshot date", "campaigns (filtered / total)",
    "potential units affected", "do not drive / park outside", "do not drive", "park outside",
})
UI_PREFIX = (
    "loading ", "open free", "open the", "open citation", "open vin", "open recall", "open grants",
    "open tender", "open email", "open federal", "open h-1b", "more free panda federation tools",
    "browse all apify tools",
)
LINK_ONLY_RE = re.compile(r"^(open|browse|get|see|view)\b", re.I)
AGENSI_VERIFIED_DESCS: dict[str, str] = {
    "rfp-compliance-matrix-incumbent-intel-federal-proposals": (
        "Shreds federal RFP Sections C, L, and M into a cited compliance matrix and pulls incumbent contract intel from public federal data."
    ),
    "medical-writing-pack-evidence-tables-ref-checks-kols": (
        "Build live PubMed evidence tables, verify references for retractions, and find top medical experts using real data."
    ),
    "panda-federation-mcp-4-focused-public-data-servers": (
        "Four focused MCP servers (research, public-funding, leads, web-security), not one mega-server."
    ),
}

BADGE_LABELS_RE = re.compile(
    r"^(GitHub|DevHunt|Agensi( \(\w+\))?|Apify Store|AlternativeTo|PyPI( [\d.]+)?|MCP Registry|Glama|"
    r"MCP Repository|cursor\.directory|Docs|Product page|Free Bash core|MCP product page|"
    r"Live demo \(login required\)|Related Actor|Free tool|Research MCP repo|MCP|App|Free|"
    r"Free skill|Official Registry)"
    r"( (GitHub|DevHunt|Agensi( \(\w+\))?|Apify Store|AlternativeTo|PyPI( [\d.]+)?|MCP Registry|Glama|"
    r"MCP Repository|cursor\.directory|Docs|Product page|Free Bash core|MCP product page|"
    r"Live demo \(login required\)|Related Actor|Free tool|Research MCP repo|MCP|App|Free|"
    r"Free skill|Official Registry))*$"
)
HTML_TAG_RE = re.compile(r"<\/?[a-z][^>]*>", re.I)
DANGEROUS_TEXT_RE = re.compile(r"<\s*(script|iframe|object|embed|svg)\b|\bon(error|load|click|mouseover)\s*=", re.I)
CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")

SECRET_PATTERNS = (
    re.compile(r"\bghp_[A-Za-z0-9]{20,}\b"),
    re.compile(r"\bgithub_pat_[A-Za-z0-9_]{20,}\b"),
    re.compile(r"\bsk_(live|test)_[A-Za-z0-9]{16,}\b"),
    re.compile(r"\bapify_api_[A-Za-z0-9]{16,}\b"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b"),
)


def sanitize_url(url: str, *, allow_external: bool = True) -> str | None:
    """Strictly validate and normalize an index URL. Returns None if unsafe."""
    if not isinstance(url, str):
        return None
    u = url.strip()
    if not u or len(u) > 512:
        return None
    if CONTROL_CHARS_RE.search(u) or "\\" in u or any(ch in u for ch in ("\r", "\n", "\t", " ")):
        return None
    low = u.lower()
    if low.startswith(("javascript:", "data:", "vbscript:", "file:", "blob:", "about:")):
        return None
    if u.startswith("/"):
        # Block protocol-relative URLs like //evil.com/
        if u.startswith("//"):
            return None
        return u
    if not allow_external:
        return None
    p = urlparse(u)
    if p.scheme != "https" or not p.netloc or p.username or p.password:
        return None
    host = (p.hostname or "").lower()
    if host not in ALLOWED_EXTERNAL_HOSTS:
        return None
    return u


def _clean_text(s: str) -> str:
    s = CONTROL_CHARS_RE.sub("", s)
    s = re.sub(r"([A-Za-z0-9])(https?://)", r"\1 \2", s)
    s = re.sub(r"\bat the Actor rates above\b", "at the Apify Actor list rates", s)
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"\s+([,.;:?!])", r"\1", s)
    return s


def clean_passages(lines: list[str]) -> list[str]:
    res: list[str] = []
    seen: set[str] = set()
    for raw in lines:
        t = _clean_text(raw)
        if not t:
            continue
        low = t.lower().strip(" .:")
        if low in UI_EXACT:
            continue
        if any(low.startswith(p) for p in UI_PREFIX):
            continue
        if len(t) < 3 or re.fullmatch(r"[\W\d_]+", t):
            continue
        if len(t) <= 45 and LINK_ONLY_RE.match(t) and "." not in t:
            continue
        if t.startswith("Embed or link:") or HTML_TAG_RE.search(t):
            continue
        if len(t) < 90 and BADGE_LABELS_RE.fullmatch(t):
            continue
        if re.match(r"^(Steps Pitfalls Opt-out links|Free MIT Bash|Free Verified .* No sign-up|Free Browser Tool ·)", t, re.I):
            continue
        if t in seen:
            continue
        seen.add(t)
        res.append(t)
    return res


def _has_class(attrs: dict[str, str | None], name: str) -> bool:
    cls = attrs.get("class") or ""
    return name in cls.split()


def _is_hidden_or_private(attrs: dict[str, str | None]) -> bool:
    if "hidden" in attrs:
        return True
    if (attrs.get("aria-hidden") or "").lower() == "true":
        return True
    if (attrs.get("role") or "").lower() in ("status", "tablist"):
        return True
    for k in ("data-private", "data-noindex", "data-draft"):
        if k in attrs and (attrs.get(k) or "true").lower() not in ("false", "0", "no"):
            return True
    return False


class _PageParser(HTMLParser):
    """Stdlib HTML parser that extracts page metadata, main/hero passages, and catalog cards."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.title_parts: list[str] = []
        self.h1_parts: list[str] = []
        self.description: str = ""
        self.canonical: str = ""
        self.noindex: bool = False
        self.private_page: bool = False
        self.has_main: bool = False
        self.hero_lines: list[str] = []
        self.main_lines: list[str] = []
        self.cards: list[dict] = []

        self._in_title = False
        self._in_h1 = False
        self._got_h1 = False
        self._drop_depth = 0
        self._hero_depth = 0
        self._main_depth = 0
        self._hero_buf: list[str] = []
        self._main_buf: list[str] = []

        # Card tracking inside <main>
        self._card: dict | None = None
        self._card_depth = 0
        self._card_buf: list[str] = []
        self._card_heading_depth = 0
        self._card_heading_buf: list[str] = []
        self._card_link: dict | None = None
        self._card_link_depth = 0

    def _flush(self, buf: list[str], out: list[str]) -> None:
        if not buf:
            return
        t = _clean_text(" ".join(buf))
        if t:
            out.append(t)
        buf.clear()

    def handle_comment(self, data: str) -> None:
        low = data.strip().lower()
        if low in ("site-guide:noindex", "site-guide:private", "site-guide:draft"):
            self.noindex = True

    def handle_starttag(self, tag: str, attrs_list: list[tuple[str, str | None]]) -> None:
        tag = tag.lower()
        attrs = {k.lower(): v for k, v in attrs_list}
        is_void = tag in VOID_TAGS

        if tag in ("html", "body"):
            if _is_hidden_or_private(attrs):
                self.private_page = True

        if tag == "meta":
            name = (attrs.get("name") or "").lower()
            content = (attrs.get("content") or "").strip()
            if name == "robots" and "noindex" in content.lower():
                self.noindex = True
            elif name == "description" and not self.description:
                self.description = content
            return

        if tag == "link":
            rel = (attrs.get("rel") or "").lower().split()
            if "canonical" in rel and attrs.get("href") and not self.canonical:
                self.canonical = attrs["href"] or ""
            return

        if tag == "br":
            if self._drop_depth == 0:
                if self._hero_depth > 0:
                    self._hero_buf.append(" ")
                if self._main_depth > 0:
                    self._main_buf.append(" ")
                if self._card is not None:
                    self._card_buf.append(" ")
            return

        # If inside a card link, mark if it contains an <img>
        if self._card_link is not None and tag == "img":
            self._card_link["has_img"] = True

        if self._drop_depth > 0:
            if not is_void:
                self._drop_depth += 1
            return

        # Directory and search summaries should describe the tool itself,
        # not the embedded video's title or caption.
        if tag == "figure" and _has_class(attrs, "demo-video"):
            self._drop_depth = 1
            return

        if tag in DROP_TAGS or _is_hidden_or_private(attrs):
            if not is_void:
                self._drop_depth = 1
            return

        if tag == "title":
            self._in_title = True
        if tag == "h1" and not self._got_h1:
            self._in_h1 = True

        if tag == "section" and _has_class(attrs, "hero") and self._hero_depth == 0:
            self._hero_depth = 1
        elif self._hero_depth > 0 and not is_void:
            self._hero_depth += 1
            if tag in BLOCK_TAGS:
                self._flush(self._hero_buf, self.hero_lines)

        if tag == "main" and self._main_depth == 0:
            self.has_main = True
            self._main_depth = 1
        elif self._main_depth > 0 and not is_void:
            self._main_depth += 1
            if tag in BLOCK_TAGS:
                self._flush(self._main_buf, self.main_lines)

        # Card tracking inside <main>
        if self._main_depth > 0:
            if self._card is None and tag == "article" and _has_class(attrs, "card"):
                self._card = {"id": (attrs.get("id") or "").strip(), "title": "", "links": [], "lines": []}
                self._card_depth = 1
                self._card_buf = []
            elif self._card is not None:
                if not is_void:
                    self._card_depth += 1
                if tag in BLOCK_TAGS:
                    self._flush(self._card_buf, self._card["lines"])
                if not self._card["title"] and tag in ("h3", "h2") and self._card_heading_depth == 0:
                    self._card_heading_depth = 1
                    self._card_heading_buf = []
                elif self._card_heading_depth > 0 and not is_void:
                    self._card_heading_depth += 1

                if tag == "a" and self._card_link is None:
                    self._card_link = {"text": [], "href": attrs.get("href") or "", "has_img": False}
                    self._card_link_depth = 1
                elif self._card_link is not None and not is_void:
                    self._card_link_depth += 1

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()
        if tag in VOID_TAGS:
            return

        if self._drop_depth > 0:
            self._drop_depth -= 1
            return

        if tag == "title":
            self._in_title = False
        if tag == "h1" and self._in_h1:
            self._in_h1 = False
            self._got_h1 = True

        if self._card is not None:
            if self._card_link is not None:
                self._card_link_depth -= 1
                if self._card_link_depth <= 0:
                    if not self._card_link["has_img"]:
                        self._card["links"].append(
                            (_clean_text(" ".join(self._card_link["text"])), self._card_link["href"])
                        )
                    self._card_link = None
                    self._card_link_depth = 0
            if self._card_heading_depth > 0:
                self._card_heading_depth -= 1
                if self._card_heading_depth <= 0:
                    self._card["title"] = _clean_text(" ".join(self._card_heading_buf))
                    self._card_heading_buf = []
            if tag in BLOCK_TAGS:
                self._flush(self._card_buf, self._card["lines"])
            self._card_depth -= 1
            if self._card_depth <= 0:
                self._flush(self._card_buf, self._card["lines"])
                self.cards.append(self._card)
                self._card = None
                self._card_depth = 0

        if self._hero_depth > 0:
            if tag in BLOCK_TAGS:
                self._flush(self._hero_buf, self.hero_lines)
            self._hero_depth -= 1
            if self._hero_depth == 0:
                self._flush(self._hero_buf, self.hero_lines)

        if self._main_depth > 0:
            if tag in BLOCK_TAGS:
                self._flush(self._main_buf, self.main_lines)
            self._main_depth -= 1
            if self._main_depth == 0:
                self._flush(self._main_buf, self.main_lines)

    def handle_data(self, data: str) -> None:
        if self._drop_depth > 0:
            return
        if self._in_title:
            self.title_parts.append(data)
        if self._in_h1:
            self.h1_parts.append(data)
        if self._hero_depth > 0:
            self._hero_buf.append(data)
        if self._main_depth > 0:
            self._main_buf.append(data)
        if self._card is not None:
            self._card_buf.append(data)
            if self._card_heading_depth > 0:
                self._card_heading_buf.append(data)
            if self._card_link is not None:
                self._card_link["text"].append(data)


def _page_path(site: str, f: str) -> str:
    rel = os.path.relpath(f, site).replace(os.sep, "/")
    if rel == "index.html":
        return "/"
    if rel.endswith("/index.html"):
        return "/" + rel[: -len("index.html")]
    return "/" + rel


def _canonical_path(canonical_href: str, fallback: str) -> str:
    if canonical_href:
        p = urlparse(canonical_href)
        if (p.hostname or "").lower() in ("pandafederation.com", "www.pandafederation.com"):
            cand = p.path or "/"
            if sanitize_url(cand, allow_external=False):
                return cand
    return fallback


def _kind_for(path: str) -> str:
    if path.startswith("/tools/") and path != "/tools/":
        return "Free browser tool"
    if path in ("/tools/", "/data-broker-removal/"):
        return "Free tools" if path == "/tools/" else "Free guide"
    if path.startswith("/quiet-file-team"):
        return "Quiet File Team"
    if path.startswith("/digest"):
        return "Digest"
    if path.startswith("/whats-new"):
        return "Updates"
    return "Site page"


def _frag(title: str) -> str:
    return "#:~:text=" + quote(title.strip(), safe="")


def _is_excluded_rel(rel: str) -> bool:
    parts = rel.split("/")
    base = parts[-1]
    if base in EXCLUDE_FILES:
        return True
    if any(part.startswith(".") or part in EXCLUDE_DIRS or part.startswith("backup") for part in parts[:-1]):
        return True
    if base.startswith(".") or base.endswith((".bak", ".tmp")):
        return True
    if re.fullmatch(r"(naver|google)[0-9a-f]+\.html", base, re.I):
        return True
    if rel in ("privacy/index.html", "tools/federal-grants/index.html", "tools/vin-decoder/index.html", "mcp/index.html"):
        return True
    return False


def discover_public_html(site: str) -> list[str]:
    """Return sorted relative paths of candidate public HTML files in site.

    Matches chrome.py by scanning **/*.html so both directory index pages and
    nested standalone HTML pages (e.g. /tools/new-tool.html) are discovered.
    """
    found: set[str] = set()
    for f in glob.glob(os.path.join(site, "**", "*.html"), recursive=True):
        if not os.path.isfile(f):
            continue
        rel = os.path.relpath(f, site).replace(os.sep, "/")
        if not _is_excluded_rel(rel):
            found.add(rel)
    return sorted(found)


def build_docs(site: str, live_actors: list[dict] | None = None) -> list[dict]:
    """Build sanitized search documents from site HTML + structured catalogs."""
    docs: list[dict] = []
    parsed_pages: dict[str, _PageParser] = {}

    for rel in discover_public_html(site):
        full = os.path.join(site, rel)
        try:
            raw = open(full, encoding="utf-8", errors="replace").read()
        except OSError:
            continue
        parser = _PageParser()
        parser.feed(raw)
        parser.close()

        if parser.noindex or parser.private_page or not parser.has_main:
            continue

        path = _canonical_path(parser.canonical, _page_path(site, full))
        safe_path = sanitize_url(path, allow_external=False)
        if not safe_path or safe_path in parsed_pages:
            continue

        passages = clean_passages(parser.hero_lines + parser.main_lines)
        h1 = _clean_text(" ".join(parser.h1_parts))
        title_tag = _clean_text(" ".join(parser.title_parts))
        short = re.sub(r"\s*·\s*Panda Federation$", "", title_tag).strip()
        title = short or h1 or safe_path
        if safe_path == "/":
            title = "Panda Federation home"

        parsed_pages[safe_path] = parser
        docs.append({
            "title": title,
            "url": safe_path,
            "kind": _kind_for(safe_path),
            "desc": _clean_text(parser.description),
            "passages": passages,
        })

    # Extract individual product cards from catalog pages
    indexed_actor_slugs: set[str] = set()
    indexed_titles_lower: set[str] = set()

    def add_products(page: str, label: str, link_mode: str) -> None:
        parser = parsed_pages.get(page)
        if not parser:
            return
        for card in parser.cards:
            title = card.get("title", "").strip()
            if not title:
                continue
            links = card.get("links") or []
            url: str | None = None
            external = False

            # Agensi skills are listings on /agensi.html. A card's related internal link
            # (e.g. "Free tool" -> /tools/..., or a future "Product page") points at a
            # different item, so using it as the skill URL made the URL de-duplication
            # below drop the skill whenever that page was already indexed.
            for lt, href in links:
                if link_mode != "agensi" and lt.lower().startswith("product page") and not href.startswith(("http://", "https://", "//")):
                    cand = sanitize_url(urljoin(page, href), allow_external=False)
                    if cand:
                        url = cand
                        break
            if not url and link_mode == "store":
                for lt, href in links:
                    if "apify.com/" in href:
                        cand = sanitize_url(href, allow_external=True)
                        if cand:
                            url, external = cand, True
                            m = re.search(r"apify\.com/[^/]+/([a-z0-9-]+)", cand, re.I)
                            if m:
                                indexed_actor_slugs.add(m.group(1).lower())
                            break
            if not url:
                cid = (card.get("id") or "").strip()
                if cid and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{1,80}", cid):
                    url = sanitize_url(page + "#" + cid, allow_external=False)
                else:
                    url = sanitize_url(page + _frag(title), allow_external=False)
            if not url:
                continue

            ps = [p for p in clean_passages(card.get("lines") or []) if p != title]
            ps = [
                p for p in ps
                if p.lower() not in ("mcp", "free", "app", "free skill", "official registry")
                and not p.lower().startswith("pypi ")
            ]
            enriched_desc = ""
            if link_mode == "agensi" and not ps:
                # Pull real descriptions from the card's own linked site page or Apify Actor card.
                for _lt, href in links:
                    if not href or "agensi.io/" in href:
                        continue
                    if "apify.com/" in href:
                        cand_url = sanitize_url(href, allow_external=True)
                        if cand_url:
                            for d_existing in docs:
                                if d_existing.get("url") == cand_url:
                                    cand_p = next(
                                        (p for p in (d_existing.get("passages") or []) if not p.startswith("List rate")),
                                        d_existing.get("desc") or "",
                                    )
                                    if cand_p:
                                        enriched_desc = cand_p
                                        break
                    elif not href.startswith(("http://", "https://", "//")):
                        cand_path = sanitize_url(urljoin(page, href), allow_external=False)
                        if cand_path and cand_path in parsed_pages:
                            cand_d = _clean_text(parsed_pages[cand_path].description)
                            if cand_d:
                                enriched_desc = cand_d
                    if enriched_desc:
                        break
                if not enriched_desc:
                    for _lt, href in links:
                        if "agensi.io/skills/" in href:
                            slug_key = href.rstrip("/").rsplit("/", 1)[-1].lower()
                            if slug_key in AGENSI_VERIFIED_DESCS:
                                enriched_desc = AGENSI_VERIFIED_DESCS[slug_key]
                                break
                if enriched_desc:
                    ps = [enriched_desc]

            if not ps:
                where = {
                    "/agensi.html": "Agent skills",
                    "/apify.html": "Apify Tools",
                    "/apps.html": "Apps & Repos",
                    "/mcp.html": "MCP Servers",
                }.get(page, "catalog")
                kindword = {"Agensi skill": "An Agensi skill", "Apify Actor": "An Apify Actor"}.get(label, "A listing")
                ps = [f"{kindword} from Panda Federation, listed on the {where} page."]

            doc = {
                "title": title,
                "url": url,
                "kind": label,
                "desc": enriched_desc or (ps[0] if (link_mode == "agensi" and ps and not ps[0].startswith("An Agensi skill from Panda Federation")) else ""),
                "passages": ps[:8],
                "listedOn": page,
            }
            if external:
                doc["external"] = True
            docs.append(doc)
            indexed_titles_lower.add(title.lower())

    add_products("/apify.html", "Apify Actor", "store")
    add_products("/mcp.html", "MCP server", "page")
    add_products("/apps.html", "App or repo", "page")
    add_products("/agensi.html", "Agensi skill", "agensi")

    # Reconcile with live Apify Actors list (when provided by build.py) so newly published
    # Actors are indexed immediately even before a manual card is written.
    if live_actors:
        for actor in live_actors:
            slug = (actor.get("name") or "").strip()
            if not slug or slug.lower() in indexed_actor_slugs:
                continue
            owner = (actor.get("username") or "pandadad0214").strip()
            url = sanitize_url(f"https://apify.com/{owner}/{slug}", allow_external=True)
            if not url:
                continue
            title = _clean_text(actor.get("title") or slug.replace("-", " ").title())
            desc = _clean_text(actor.get("description") or f"Apify Actor from Panda Federation ({slug}).")
            docs.append({
                "title": title,
                "url": url,
                "kind": "Apify Actor",
                "desc": desc,
                "passages": clean_passages([desc]) or [f"Apify Actor from Panda Federation, listed on Apify Store."],
                "external": True,
                "listedOn": "/apify.html",
            })
            indexed_actor_slugs.add(slug.lower())
            indexed_titles_lower.add(title.lower())

    # Reconcile with webmcp-catalog.json so newly added MCP servers or apps are not missed
    catalog_path = os.path.join(site, "webmcp-catalog.json")
    if os.path.exists(catalog_path):
        try:
            catalog = json.loads(open(catalog_path, encoding="utf-8").read())
        except (OSError, ValueError):
            catalog = {}
        for srv in catalog.get("servers") or []:
            name = _clean_text(srv.get("name") or "")
            if not name or name.lower() in indexed_titles_lower:
                continue
            desc = _clean_text(srv.get("description") or "")
            url = sanitize_url("/mcp.html" + _frag(name), allow_external=False)
            if url:
                docs.append({
                    "title": name,
                    "url": url,
                    "kind": "MCP server",
                    "desc": desc,
                    "passages": clean_passages([desc]) or [f"MCP server from Panda Federation, listed on MCP Servers."],
                    "listedOn": "/mcp.html",
                })
                indexed_titles_lower.add(name.lower())
        for app in catalog.get("apps") or []:
            name = _clean_text(app.get("name") or "")
            if not name or name.lower() in indexed_titles_lower:
                continue
            desc = _clean_text(app.get("description") or "")
            url = sanitize_url("/apps.html" + _frag(name), allow_external=False)
            if url:
                docs.append({
                    "title": name,
                    "url": url,
                    "kind": "App or repo",
                    "desc": desc,
                    "passages": clean_passages([desc]) or [f"App or repository from Panda Federation, listed on Apps & Repos."],
                    "listedOn": "/apps.html",
                })
                indexed_titles_lower.add(name.lower())

    # Index a single lightweight F.A.Q. & Site Directory entry (without scraping
    # every compiled answer, so search results are never flooded with duplicates).
    faq_file = os.path.join(site, "faq", "index.html")
    if os.path.isfile(faq_file):
        try:
            faq_raw = open(faq_file, encoding="utf-8", errors="replace").read()
            faq_p = _PageParser()
            faq_p.feed(faq_raw)
            faq_p.close()
            if not faq_p.noindex and not faq_p.private_page and faq_p.has_main:
                docs.append({
                    "title": "F.A.Q. & Site Directory",
                    "url": "/faq/",
                    "kind": "F.A.Q.",
                    "desc": (
                        "Compiled F.A.Q. (frequently asked questions) and complete site directory of public "
                        "Panda Federation pages, free browser tools, MCP servers, Apify Actors, apps, and Agensi skills."
                    ),
                    "passages": [
                        "Frequently asked questions (FAQ / F.A.Q.) and site directory for Panda Federation: "
                        "answers on pricing, free tools, MCP server installation, refunds, privacy, and contacting support, "
                        "plus a directory of every public page, tool, Actor, app, and skill.",
                    ],
                })
        except OSError:
            pass

    # De-duplicate by URL (keep first)
    seen: set[str] = set()
    uniq: list[dict] = []
    for d in docs:
        key = d["url"]
        if key in seen:
            continue
        seen.add(key)
        if not d.get("external"):
            d.pop("external", None)
        uniq.append(d)
    return uniq


def content_sha256(docs: list[dict]) -> str:
    raw = json.dumps(docs, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def file_sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def count_site_pages(docs: list[dict]) -> int:
    return sum(1 for d in docs if "#" not in d.get("url", "") and not d.get("external"))


def validate_index(
    data: dict,
    *,
    prev_data: dict | None = None,
    min_pages: int = 20,
    min_docs: int = 50,
    require_core: bool = True,
    allow_shrink: bool = False,
) -> list[str]:
    """Validate an index object for schema, completeness, sudden-drop, and security invariants."""
    errors: list[str] = []
    if not isinstance(data, dict):
        return ["Index root is not a JSON object"]
    if data.get("site") != SITE:
        errors.append(f"Unexpected site field: {data.get('site')!r}")
    docs = data.get("docs")
    if not isinstance(docs, list) or not docs:
        return errors + ["Index docs list is missing or empty"]

    raw_bytes = len(json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
    if raw_bytes > MAX_INDEX_BYTES:
        errors.append(f"Index size {raw_bytes} exceeds max {MAX_INDEX_BYTES} bytes")

    expected_hash = content_sha256(docs)
    if data.get("contentSha256") and data.get("contentSha256") != expected_hash:
        errors.append("contentSha256 mismatch (index tampered or corrupt)")

    urls: set[str] = set()
    for i, d in enumerate(docs):
        if not isinstance(d, dict):
            errors.append(f"doc[{i}] is not an object")
            continue
        url = d.get("url")
        safe = sanitize_url(url, allow_external=True)
        if not safe or safe != url:
            errors.append(f"doc[{i}] has unsafe or invalid URL: {url!r}")
        else:
            if url in urls:
                errors.append(f"doc[{i}] duplicate URL: {url!r}")
            urls.add(url)
        title = d.get("title")
        if not isinstance(title, str) or not title.strip():
            errors.append(f"doc[{i}] missing title")
        passages = d.get("passages")
        if not isinstance(passages, list):
            errors.append(f"doc[{i}] passages must be a list")
            passages = []

        # Security scan across text fields
        texts = [str(title or ""), str(d.get("desc") or "")] + [str(p) for p in passages]
        for txt in texts:
            if DANGEROUS_TEXT_RE.search(txt):
                errors.append(f"doc[{i}] ({url}) contains dangerous HTML/script pattern")
                break
            for pat in SECRET_PATTERNS:
                if pat.search(txt):
                    errors.append(f"doc[{i}] ({url}) matches credential/secret pattern")
                    break

    page_count = count_site_pages(docs)
    if page_count < min_pages:
        errors.append(f"Site page count {page_count} is below minimum {min_pages}")
    if len(docs) < min_docs:
        errors.append(f"Total doc count {len(docs)} is below minimum {min_docs}")

    if require_core:
        missing_core = sorted(CORE_REQUIRED_PAGES - urls)
        if missing_core:
            errors.append(f"Missing required core pages: {', '.join(missing_core)}")

    if prev_data and not allow_shrink and isinstance(prev_data.get("docs"), list):
        prev_n = len(prev_data["docs"])
        if prev_n >= 20 and len(docs) < int(prev_n * 0.65):
            errors.append(
                f"Sudden drop guard: docs shrank from {prev_n} to {len(docs)} (>35% drop); "
                "pass --allow-shrink if intentional"
            )

    return errors


def _atomic_write_bytes(path: str, raw: bytes, mode: int = 0o644) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".tmp-", dir=os.path.dirname(os.path.abspath(path)))
    try:
        with os.fdopen(fd, "wb") as fh:
            fh.write(raw)
            fh.flush()
            os.fsync(fh.fileno())
        os.chmod(tmp, mode)
        os.replace(tmp, path)
    except Exception:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def _atomic_write_text(path: str, text: str, mode: int = 0o644) -> None:
    _atomic_write_bytes(path, text.encode("utf-8"), mode=mode)


def default_baseline_path(site: str) -> str:
    return os.path.join(site, BASELINE_REL_PATH)


def load_widget_baseline(baseline_path: str) -> tuple[dict[str, dict] | None, list[str]]:
    """Load and validate the separately pinned trusted widget hash baseline."""
    if not os.path.exists(baseline_path):
        return None, [
            f"Missing trusted widget baseline: {baseline_path} "
            "(run 'python3 scripts/site_guide.py --site . --approve-widget-baseline' after reviewing widget assets)"
        ]
    try:
        raw = json.loads(open(baseline_path, encoding="utf-8").read())
    except (OSError, ValueError) as e:
        return None, [f"Invalid widget baseline JSON ({baseline_path}): {e}"]

    if not isinstance(raw, dict) or not isinstance(raw.get("assets"), dict):
        return None, [f"Widget baseline {baseline_path} missing required 'assets' object"]

    assets: dict[str, dict] = {}
    errors: list[str] = []
    for fname in WIDGET_ASSETS:
        entry = raw["assets"].get(fname)
        if not isinstance(entry, dict):
            errors.append(f"Widget baseline missing entry for {fname}")
            continue
        sha = entry.get("sha256")
        if not isinstance(sha, str) or not SHA256_HEX_RE.fullmatch(sha):
            errors.append(f"Widget baseline has invalid sha256 for {fname}")
            continue
        assets[fname] = {
            "sha256": sha,
            "bytes": entry.get("bytes") if isinstance(entry.get("bytes"), int) else None,
        }
    if errors:
        return None, errors
    return assets, []


def verify_widget_assets(out_dir: str, baseline_path: str) -> tuple[dict[str, dict], list[str]]:
    """Verify site-guide.js and site-guide.css strictly against the pinned baseline.

    Never silently accepts unexpected widget changes.
    """
    baseline, errors = load_widget_baseline(baseline_path)
    if errors or baseline is None:
        return {}, errors

    verified: dict[str, dict] = {}
    for fname in WIDGET_ASSETS:
        fpath = os.path.join(out_dir, fname)
        expected = baseline[fname]["sha256"]
        if not os.path.exists(fpath):
            errors.append(f"Missing widget asset site-guide/{fname}")
            continue
        actual = file_sha256(fpath)
        actual_bytes = os.path.getsize(fpath)
        if actual != expected:
            errors.append(
                f"Widget asset site-guide/{fname} does not match pinned baseline "
                f"(expected {expected[:12]}, got {actual[:12]}). "
                "If this change is intentional, review it and run --approve-widget-baseline."
            )
            continue
        verified[fname] = {"sha256": expected, "bytes": actual_bytes}
    return verified, errors


def approve_widget_baseline(site: str, out_dir: str, baseline_path: str | None = None) -> dict:
    """Explicit manual approval flow: pin current reviewed site-guide.js/css hashes."""
    bpath = baseline_path or default_baseline_path(site)
    assets: dict[str, dict] = {}
    for fname in WIDGET_ASSETS:
        fpath = os.path.join(out_dir, fname)
        if not os.path.exists(fpath):
            raise FileNotFoundError(f"Cannot approve baseline: missing {fpath}")
        assets[fname] = {
            "sha256": file_sha256(fpath),
            "bytes": os.path.getsize(fpath),
        }
    baseline = {
        "schemaVersion": 1,
        "note": "Pinned trusted widget hashes. Update only via explicit manual approval: python3 scripts/site_guide.py --site . --approve-widget-baseline",
        "assets": assets,
    }
    _atomic_write_text(bpath, json.dumps(baseline, indent=2, ensure_ascii=False) + "\n")
    return baseline


def write_manifest(
    out_dir: str,
    data: dict,
    *,
    widget_meta: dict[str, dict] | None = None,
) -> dict:
    """Write SHA-256 manifest for site-guide/ using verified widget hashes."""
    files_meta: dict[str, dict] = {}
    for fname in ("knowledge.json", "knowledge.backup.json"):
        fpath = os.path.join(out_dir, fname)
        if os.path.exists(fpath):
            files_meta[fname] = {
                "sha256": file_sha256(fpath),
                "bytes": os.path.getsize(fpath),
            }
    for fname in WIDGET_ASSETS:
        if widget_meta and fname in widget_meta:
            files_meta[fname] = {
                "sha256": widget_meta[fname]["sha256"],
                "bytes": widget_meta[fname]["bytes"],
            }
        else:
            fpath = os.path.join(out_dir, fname)
            if os.path.exists(fpath):
                files_meta[fname] = {
                    "sha256": file_sha256(fpath),
                    "bytes": os.path.getsize(fpath),
                }
    manifest = {
        "version": SCHEMA_VERSION,
        "site": SITE,
        "generated": data.get("generated", ""),
        "docCount": len(data.get("docs") or []),
        "pageCount": count_site_pages(data.get("docs") or []),
        "contentSha256": data.get("contentSha256", ""),
        "files": files_meta,
    }
    _atomic_write_text(
        os.path.join(out_dir, "manifest.json"),
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n",
    )
    return manifest


def current_public_urls(site: str) -> set[str]:
    """Return the set of canonical URLs for all currently public HTML pages on disk."""
    urls: set[str] = set()
    for rel in discover_public_html(site):
        full = os.path.join(site, rel)
        try:
            raw = open(full, encoding="utf-8", errors="replace").read()
        except OSError:
            continue
        parser = _PageParser()
        parser.feed(raw)
        parser.close()
        if parser.noindex or parser.private_page or not parser.has_main:
            continue
        path = _canonical_path(parser.canonical, _page_path(site, full))
        safe = sanitize_url(path, allow_external=False)
        if safe:
            urls.add(safe)
    return urls


def _scrub_preserved_indexes(site: str, out_dir: str, *, baseline_path: str) -> bool:
    """Ensure a rejected update never leaves deleted or newly private pages in LKG/backup.

    Removes any non-external doc whose base URL is no longer a public page on disk
    from both knowledge.json and knowledge.backup.json, and updates manifest.json
    index hashes WITHOUT ever blessing tampered widget assets.
    """
    public_urls = current_public_urls(site)
    any_scrubbed = False
    primary_after: dict | None = None

    for fname in ("knowledge.json", "knowledge.backup.json"):
        fpath = os.path.join(out_dir, fname)
        if not os.path.exists(fpath):
            continue
        try:
            obj = json.loads(open(fpath, encoding="utf-8").read())
        except (OSError, ValueError):
            continue
        if not isinstance(obj, dict) or not isinstance(obj.get("docs"), list):
            continue
        old_docs = obj["docs"]
        new_docs = [
            d for d in old_docs
            if isinstance(d, dict) and (
                d.get("external")
                or str(d.get("url") or "").split("#", 1)[0] in public_urls
            )
        ]
        if len(new_docs) != len(old_docs):
            obj["docs"] = new_docs
            obj["contentSha256"] = content_sha256(new_docs)
            _atomic_write_text(fpath, json.dumps(obj, ensure_ascii=False, separators=(",", ":")))
            any_scrubbed = True
        if fname == "knowledge.json":
            primary_after = obj

    if any_scrubbed and primary_after is not None:
        # Preserve pinned baseline widget hashes (never bless untrusted on-disk JS/CSS)
        pinned, b_errs = load_widget_baseline(baseline_path)
        widget_meta: dict[str, dict] = {}
        manifest_path = os.path.join(out_dir, "manifest.json")
        existing_manifest_files: dict = {}
        if os.path.exists(manifest_path):
            try:
                em = json.loads(open(manifest_path, encoding="utf-8").read())
                if isinstance(em, dict) and isinstance(em.get("files"), dict):
                    existing_manifest_files = em["files"]
            except (OSError, ValueError):
                pass
        for fname in WIDGET_ASSETS:
            if pinned and not b_errs and fname in pinned:
                b_bytes = pinned[fname].get("bytes")
                if b_bytes is None and isinstance(existing_manifest_files.get(fname), dict):
                    b_bytes = existing_manifest_files[fname].get("bytes")
                widget_meta[fname] = {"sha256": pinned[fname]["sha256"], "bytes": b_bytes or 0}
            elif isinstance(existing_manifest_files.get(fname), dict):
                widget_meta[fname] = existing_manifest_files[fname]
        write_manifest(out_dir, primary_after, widget_meta=widget_meta)

    return any_scrubbed


def build_and_publish(
    site: str,
    out_dir: str,
    *,
    live_actors: list[dict] | None = None,
    min_pages: int = 20,
    min_docs: int = 50,
    require_core: bool = True,
    allow_shrink: bool = False,
    baseline_path: str | None = None,
    require_baseline: bool = True,
) -> tuple[bool, list[str], dict]:
    """Build, validate, and atomically publish knowledge.json + backup + manifest.

    Verifies site-guide.js and site-guide.css against the separately pinned baseline
    before writing manifest.json so a tampered widget is never silently blessed.
    If validation fails, preserves existing Last-Known-Good docs while scrubbing any
    deleted or newly private pages from both knowledge.json and knowledge.backup.json.
    """
    os.makedirs(out_dir, exist_ok=True)
    primary_path = os.path.join(out_dir, "knowledge.json")
    backup_path = os.path.join(out_dir, "knowledge.backup.json")
    bpath = baseline_path or default_baseline_path(site)

    prev_data = None
    if os.path.exists(primary_path):
        try:
            cand = json.loads(open(primary_path, encoding="utf-8").read())
            # Only treat previous index as LKG if it passes basic security/schema checks
            if not validate_index(cand, min_pages=1, min_docs=1, require_core=False, allow_shrink=True):
                prev_data = cand
        except (OSError, ValueError):
            prev_data = None

    widget_meta: dict[str, dict] | None = None
    widget_errors: list[str] = []
    if require_baseline:
        widget_meta, widget_errors = verify_widget_assets(out_dir, bpath)

    docs = build_docs(site, live_actors=live_actors)
    data = {
        "version": SCHEMA_VERSION,
        "generated": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "site": SITE,
        "contentSha256": content_sha256(docs),
        "docs": docs,
    }

    index_errors = validate_index(
        data,
        prev_data=prev_data,
        min_pages=min_pages,
        min_docs=min_docs,
        require_core=require_core,
        allow_shrink=allow_shrink,
    )
    errors = widget_errors + index_errors
    if errors:
        _scrub_preserved_indexes(site, out_dir, baseline_path=bpath)
        return False, errors, data

    # Preserve stable generated timestamp if docs content did not change (avoids noisy git commits)
    if prev_data and prev_data.get("contentSha256") == data["contentSha256"]:
        data["generated"] = prev_data.get("generated", data["generated"])

    serialized = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    # Write primary and verified backup atomically with 0644 permissions
    _atomic_write_text(primary_path, serialized)
    _atomic_write_text(backup_path, serialized)
    write_manifest(out_dir, data, widget_meta=widget_meta)
    return True, [], data


def run(get=None, read=None, write=None, warn=None, values=None, actors=None) -> list[str]:
    """Entry point called by scripts/build.py."""
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_dir = os.path.join(root, "site-guide")
    before = {}
    for fname in ("knowledge.json", "knowledge.backup.json", "manifest.json"):
        p = os.path.join(out_dir, fname)
        before[fname] = file_sha256(p) if os.path.exists(p) else None

    ok, errors, _ = build_and_publish(root, out_dir, live_actors=actors)
    if not ok:
        msg = "site_guide validation failed (preserved scrubbed LKG index): " + "; ".join(errors)
        if isinstance(warn, list):
            warn.append(msg)
        else:
            print("WARN:", msg, file=sys.stderr)

    changed: list[str] = []
    for fname in ("knowledge.json", "knowledge.backup.json", "manifest.json"):
        p = os.path.join(out_dir, fname)
        after = file_sha256(p) if os.path.exists(p) else None
        if after != before[fname]:
            changed.append(f"site-guide/{fname}")
    return changed


def main() -> int:
    ap = argparse.ArgumentParser(description="Build and validate the Panda Federation site-search index.")
    ap.add_argument("--site", default="/workspace/pandafederation.github.io")
    ap.add_argument("--out-dir", default=None)
    ap.add_argument("--baseline", default=None, help="Path to pinned widget baseline JSON (default: <site>/scripts/site_guide_baseline.json)")
    ap.add_argument("--approve-widget-baseline", action="store_true", help="Explicitly pin current site-guide.js/css hashes into the trusted baseline")
    ap.add_argument("--min-pages", type=int, default=20)
    ap.add_argument("--min-docs", type=int, default=50)
    ap.add_argument("--no-core-check", action="store_true")
    ap.add_argument("--allow-shrink", action="store_true")
    a = ap.parse_args()

    out_dir = a.out_dir or os.path.join(a.site, "site-guide")
    bpath = a.baseline or default_baseline_path(a.site)

    if a.approve_widget_baseline:
        old_baseline, _ = load_widget_baseline(bpath)
        new_baseline = approve_widget_baseline(a.site, out_dir, bpath)
        print(f"Updated trusted widget baseline: {bpath}")
        for fname in WIDGET_ASSETS:
            old_sha = (old_baseline or {}).get(fname, {}).get("sha256", "<none>")
            new_sha = new_baseline["assets"][fname]["sha256"]
            print(f"  {fname}: {old_sha[:12]} -> {new_sha[:12]} ({new_baseline['assets'][fname]['bytes']} bytes)")
        print("Review the widget diff carefully, then commit site-guide/ and scripts/site_guide_baseline.json together.")
        return 0

    ok, errors, data = build_and_publish(
        a.site,
        out_dir,
        min_pages=a.min_pages,
        min_docs=a.min_docs,
        require_core=not a.no_core_check,
        allow_shrink=a.allow_shrink,
        baseline_path=bpath,
    )
    if not ok:
        print("VALIDATION FAILED — preserved scrubbed LKG knowledge.json:", file=sys.stderr)
        for e in errors:
            print("  -", e, file=sys.stderr)
        return 1

    docs = data["docs"]
    pages = count_site_pages(docs)
    kpath = os.path.join(out_dir, "knowledge.json")
    print(f"wrote {kpath}: {len(docs)} entries ({pages} site pages), {os.path.getsize(kpath)} bytes, sha256={data['contentSha256'][:12]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Compare the compiled F.A.Q. (/faq/) and the site-search index DIRECTLY against the
source pages, not only against each other.

Why: the F.A.Q. directory is built from site-guide/knowledge.json. A parity check
between the F.A.Q. and that index passes even when both are missing the same
listing. On Dec 27, 2026 the Agensi skill "International Public Tenders Explorer
(UK, AU, CA)" was missing from both because its card links its free tool page
(/tools/intl-public-tenders/) and the index de-duplicated by URL.

Checks (pure standard library, no network):
  1. Every <article class="card"> on agensi.html, apify.html, mcp.html and
     apps.html appears in the F.A.Q. directory and in knowledge.json. Cards whose
     own product page is a public page (Quiet File Team, Quiet File Team MCP) are
     represented by that page, which must be listed.
  2. Every public HTML page (same visibility rules as the site search: not
     noindex, private, draft, 404, or without <main>; /faq/ excluded) is listed in
     the F.A.Q. directory and indexed.
  3. Every sitemap.xml HTML URL is listed in the F.A.Q. directory.
  4. Every question published in an FAQ section or FAQPage JSON-LD on a public
     page appears in the F.A.Q.
  5. Future-listing simulation in a temporary copy: new Agensi skill cards that
     link a free tool ("Free tool" and "Product page" labels), a new Apify card,
     a new MCP card, a new app card and a new tool page must all appear in both
     the F.A.Q. and the search index after a rebuild; a noindex page must not.

Usage: python3 scripts/check_faq_sources.py [--site DIR] [--no-simulate]
Exit status 0 = all checks passed.
"""
from __future__ import annotations

import argparse
import html
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from html.parser import HTMLParser

passed = 0
failed: list[str] = []


def check(name: str, cond: bool, detail: str = "") -> None:
    global passed
    if cond:
        passed += 1
        print(f"[PASS] {name}" + (f" — {detail}" if detail else ""))
    else:
        failed.append(name)
        print(f"[FAIL] {name}" + (f" — {detail}" if detail else ""))


def norm(s: str) -> str:
    s = html.unescape(re.sub(r"<[^>]+>", " ", s or ""))
    return re.sub(r"\s+", " ", s).strip()


def squash(s: str) -> str:
    return re.sub(r"\s+", "", norm(s)).lower()


class Cards(HTMLParser):
    """Collect catalog cards: id, title, links [(href, label)]."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.cards: list[dict] = []
        self.cur: dict | None = None
        self.depth = 0
        self.in_h3 = False
        self.link: dict | None = None

    def handle_starttag(self, tag, attrs_list):
        a = {k: (v or "") for k, v in attrs_list}
        if self.cur is None:
            if tag == "article" and "card" in a.get("class", "").split():
                self.cur = {"id": a.get("id", ""), "title": "", "links": []}
                self.depth = 1
            return
        if tag == "article":
            self.depth += 1
        if tag == "h3":
            self.in_h3 = True
        if tag == "a":
            self.link = {"href": a.get("href", ""), "label": ""}
            self.cur["links"].append(self.link)

    def handle_endtag(self, tag):
        if self.cur is None:
            return
        if tag == "h3":
            self.in_h3 = False
        if tag == "a":
            self.link = None
        if tag == "article":
            self.depth -= 1
            if self.depth == 0:
                self.cur["title"] = norm(self.cur["title"])
                for l in self.cur["links"]:
                    l["label"] = norm(l["label"])
                self.cards.append(self.cur)
                self.cur = None

    def handle_data(self, data):
        if self.cur is None:
            return
        if self.in_h3:
            self.cur["title"] += data
        if self.link is not None:
            self.link["label"] += data


def read_cards(path: str) -> list[dict]:
    if not os.path.exists(path):
        return []
    p = Cards()
    p.feed(open(path, encoding="utf-8").read())
    p.close()
    return p.cards


def faq_sections(faq_html: str) -> dict[str, str]:
    main = faq_html[faq_html.find("<main"):faq_html.find("</main>")]
    out = {}
    for m in re.finditer(r'<section id="([^"]+)"[^>]*>(.*?)</section>', main, re.S):
        out[m.group(1)] = m.group(2)
    return out


def section_titles(sec_html: str) -> list[str]:
    return [norm(h) for h in re.findall(r"<h3[^>]*>(.*?)</h3>", sec_html, re.S)]


def section_links(sec_html: str) -> set[str]:
    return set(re.findall(r'href="([^"]+)"', sec_html))


def load_site_guide(site: str):
    spec = importlib.util.spec_from_file_location("sg_check", os.path.join(site, "scripts", "site_guide.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def page_url(rel: str) -> str:
    if rel == "index.html":
        return "/"
    if rel.endswith("/index.html"):
        return "/" + rel[: -len("index.html")]
    return "/" + rel


def public_pages(site: str) -> dict[str, str]:
    sg = load_site_guide(site)
    out = {}
    for rel in sg.discover_public_html(site):
        if rel == "faq/index.html" or rel.startswith("faq/") or rel == "404.html":
            continue
        raw = open(os.path.join(site, rel), encoding="utf-8", errors="replace").read()
        p = sg._PageParser()
        p.feed(raw)
        p.close()
        if p.noindex or p.private_page or not p.has_main:
            continue
        if "site-guide:draft" in raw:
            continue
        out[page_url(rel)] = raw
    return out


def internal_path(href: str, page: str) -> str | None:
    if href.startswith(("http://", "https://", "//", "#", "mailto:")):
        return None
    base = href.split("#")[0].split("?")[0]
    if not base.startswith("/"):
        base = "/" + os.path.normpath(os.path.join(os.path.dirname(page.lstrip("/")), base)).replace(os.sep, "/")
        if href.endswith("/") and not base.endswith("/"):
            base += "/"
    if base.endswith("/index.html"):
        base = base[: -len("index.html")]
    elif base.endswith(".html") is False and not base.endswith("/") and "." not in base.rsplit("/", 1)[-1]:
        base += "/"
    return base


CATALOGS = [
    ("agensi.html", "Agensi skill", "agensi-skills"),
    ("apify.html", "Apify Actor", "apify-actors"),
    ("mcp.html", "MCP server", "mcp-servers"),
    ("apps.html", "App or repo", "apps"),
]


def audit(site: str, label: str = "") -> None:
    tag = f"{label}: " if label else ""
    faq_path = os.path.join(site, "faq", "index.html")
    check(tag + "F.A.Q. page exists", os.path.exists(faq_path))
    if not os.path.exists(faq_path):
        return
    faq = open(faq_path, encoding="utf-8").read()
    secs = faq_sections(faq)
    k = json.load(open(os.path.join(site, "site-guide", "knowledge.json"), encoding="utf-8"))
    docs = k["docs"]
    pages = public_pages(site)

    dir_ids = ("free-tools", "quiet-file-team", "guides", "site-pages", "updates")
    dir_page_links: set[str] = set()
    for sid in dir_ids:
        dir_page_links |= {h.split("#")[0] for h in section_links(secs.get(sid, "")) if h.startswith("/")}
    index_page_urls = {d["url"] for d in docs if "#" not in d["url"] and not d.get("external")}

    for page, kind, sid in CATALOGS:
        cards = read_cards(os.path.join(site, page))
        faq_titles = {squash(t) for t in section_titles(secs.get(sid, ""))}
        faq_links = section_links(secs.get(sid, ""))
        kind_docs = [d for d in docs if d.get("kind") == kind]
        idx_titles = {squash(d["title"]) for d in kind_docs}
        miss_faq, miss_idx = [], []
        for c in cards:
            title = c["title"]
            if not title:
                continue
            ext = [l["href"] for l in c["links"] if l["href"].startswith("http")]
            in_faq = squash(title) in faq_titles or any(h in faq_links for h in ext if "agensi.io/skills/" in h or "apify.com/" in h)
            in_idx = squash(title) in idx_titles
            if not (in_faq and in_idx):
                # Card represented by its own public product page?
                own = None
                for l in c["links"]:
                    if l["label"].lower().startswith("product page"):
                        own = internal_path(l["href"], "/" + page)
                if own and own in pages and own in dir_page_links and own in index_page_urls:
                    continue
                if not in_faq:
                    miss_faq.append(title)
                if not in_idx:
                    miss_idx.append(title)
        check(tag + f"{page}: all {len(cards)} source cards are in the F.A.Q. directory", not miss_faq,
              f"missing {miss_faq}" if miss_faq else f"{len(cards)} cards")
        check(tag + f"{page}: all {len(cards)} source cards are in the search index", not miss_idx,
              f"missing {miss_idx}" if miss_idx else f"{len(cards)} cards")

    miss_faq = sorted(u for u in pages if u not in dir_page_links)
    miss_idx = sorted(u for u in pages if u not in index_page_urls)
    check(tag + f"All {len(pages)} public source pages are in the F.A.Q. directory", not miss_faq, str(miss_faq))
    check(tag + f"All {len(pages)} public source pages are in the search index", not miss_idx, str(miss_idx))

    sm = os.path.join(site, "sitemap.xml")
    if os.path.exists(sm):
        locs = re.findall(r"<loc>https://pandafederation\.com([^<]*)</loc>", open(sm, encoding="utf-8").read())
        html_locs = [l for l in locs if not re.search(r"\.(md|txt|json|xml)$", l)]
        # Only sitemap URLs that are public source pages count (a noindex page left in the sitemap is not a F.A.Q. omission).
        miss = sorted(l for l in html_locs if l != "/faq/" and l in pages and l not in dir_page_links)
        check(tag + f"All {len(html_locs)} sitemap pages are in the F.A.Q. directory (except /faq/ itself)", not miss, str(miss))

    faq_text = squash(faq[faq.find("<main"):faq.find("</main>")])
    missing_q = []
    total_q = 0
    for url, raw in sorted(pages.items()):
        qs = set()
        for q in re.findall(r'"@type":\s*"Question",\s*"name":\s*"((?:[^"\\]|\\.)*)"', raw):
            try:
                qs.add(json.loads('"' + q + '"'))
            except ValueError:
                qs.add(q)
        for m in re.finditer(r'<(section|div)[^>]*class="[^"]*\bfaq\b[^"]*"[^>]*>(.*?)</\1>', raw, re.S):
            for s in re.findall(r"<summary[^>]*>(.*?)</summary>", m.group(2), re.S):
                qs.add(norm(s))
        for q in qs:
            if norm(q).lower() in ("mcp client config", "example api request"):
                continue
            total_q += 1
            if squash(q) not in faq_text:
                missing_q.append(f"{url}: {q}")
    check(tag + f"All {total_q} published FAQ questions from source pages are on the F.A.Q.", not missing_q, str(missing_q[:5]))


def insert_before_grid_end(path: str, card: str) -> None:
    s = open(path, encoding="utf-8").read()
    i = s.rfind("</article>")
    assert i > 0, path
    j = i + len("</article>")
    s = s[:j] + card + s[j:]
    open(path, "w", encoding="utf-8").write(s)


def simulate(site: str) -> None:
    tmp = tempfile.mkdtemp(prefix="faq-sources-")
    try:
        dst = os.path.join(tmp, "site")
        shutil.copytree(site, dst, ignore=shutil.ignore_patterns(".git", "__pycache__"))
        insert_before_grid_end(os.path.join(dst, "agensi.html"),
            '<article class="card" id="card-faq-src-skill-free-tool"><div class="meta"><span class="pill muted">Free skill</span></div>'
            '<h3>FAQ Source Test Skill With Free Tool</h3><div class="links">'
            '<a href="https://www.agensi.io/skills/faq-source-test-skill-free-tool" rel="noopener">Agensi</a> '
            '<a href="/tools/vin-recall-lookup/">Free tool</a></div></article>'
            '<article class="card" id="card-faq-src-skill-product-page"><div class="meta"><span class="pill muted">Free skill</span></div>'
            '<h3>FAQ Source Test Skill With Product Page</h3><div class="links">'
            '<a href="https://www.agensi.io/skills/faq-source-test-skill-product-page" rel="noopener">Agensi</a> '
            '<a href="/tools/hts-tariff-lookup/">Product page</a></div></article>')
        insert_before_grid_end(os.path.join(dst, "apify.html"),
            '<article class="card" id="card-faq-src-actor"><h3>FAQ Source Test Actor</h3><div class="links">'
            '<a href="https://apify.com/pandadad0214/faq-source-test-actor" rel="noopener">Apify Store</a></div></article>')
        insert_before_grid_end(os.path.join(dst, "mcp.html"),
            '<article class="card" id="card-faq-src-mcp"><h3>FAQ Source Test MCP Server</h3><p>Test server.</p></article>')
        insert_before_grid_end(os.path.join(dst, "apps.html"),
            '<article class="card" id="card-faq-src-app"><h3>FAQ Source Test App</h3><p>Test app.</p></article>')
        src_tool = os.path.join(dst, "tools", "vin-recall-lookup", "index.html")
        tool = open(src_tool, encoding="utf-8").read()
        new_dir = os.path.join(dst, "tools", "faq-source-test-tool")
        os.makedirs(new_dir)
        t = re.sub(r'<link rel="canonical" href="[^"]*">', '<link rel="canonical" href="https://pandafederation.com/tools/faq-source-test-tool/">', tool)
        t = re.sub(r"<title>.*?</title>", "<title>FAQ Source Test Tool · Panda Federation</title>", t, count=1, flags=re.S)
        open(os.path.join(new_dir, "index.html"), "w", encoding="utf-8").write(t)
        hid = os.path.join(dst, "tools", "faq-source-test-hidden")
        os.makedirs(hid)
        open(os.path.join(hid, "index.html"), "w", encoding="utf-8").write(
            t.replace("</head>", '<meta name="robots" content="noindex">\n</head>', 1)
             .replace("faq-source-test-tool", "faq-source-test-hidden")
             .replace("FAQ Source Test Tool", "FAQ Source Test Hidden Page"))
        r = subprocess.run([sys.executable, "scripts/build.py"], cwd=dst, capture_output=True, text=True)
        check("Simulation: rebuild succeeds", r.returncode == 0, (r.stderr or r.stdout)[-300:] if r.returncode else "")
        faq = open(os.path.join(dst, "faq", "index.html"), encoding="utf-8").read()
        docs = json.load(open(os.path.join(dst, "site-guide", "knowledge.json"), encoding="utf-8"))["docs"]
        titles = {d["title"] for d in docs}
        urls = {d["url"] for d in docs}
        for name in ["FAQ Source Test Skill With Free Tool", "FAQ Source Test Skill With Product Page",
                     "FAQ Source Test Actor", "FAQ Source Test MCP Server", "FAQ Source Test App"]:
            check(f"Simulation: '{name}' added to F.A.Q.", name in faq)
            check(f"Simulation: '{name}' added to search index", name in titles)
        skill = [d for d in docs if d["title"] == "FAQ Source Test Skill With Free Tool"]
        check("Simulation: new skill keeps its own Agensi card URL", bool(skill) and skill[0]["url"].startswith("/agensi.html#"),
              skill[0]["url"] if skill else "absent")
        check("Simulation: new tool page added to F.A.Q.", 'href="/tools/faq-source-test-tool/"' in faq)
        check("Simulation: new tool page added to search index", "/tools/faq-source-test-tool/" in urls)
        check("Simulation: noindex page stays out of F.A.Q.", "faq-source-test-hidden" not in faq)
        check("Simulation: noindex page stays out of search index", not any("faq-source-test-hidden" in u for u in urls))
        audit(dst, "Simulation")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--site", default=os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    ap.add_argument("--no-simulate", action="store_true")
    a = ap.parse_args()
    audit(os.path.abspath(a.site))
    if not a.no_simulate:
        simulate(os.path.abspath(a.site))
    print(f"\n{passed} passed, {len(failed)} failed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())

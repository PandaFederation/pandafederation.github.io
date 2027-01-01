#!/usr/bin/env python3
"""Automated SEO, structured-data, and link-hygiene gate for pandafederation.com.

Fails non-zero if any regression reintroduces Ahrefs Site Audit errors or warnings:
  - Meta description outside 115-158 chars on any public HTML page
  - SoftwareApplication with codeRepository missing SoftwareSourceCode @type
  - Offer with invalid isAccessibleForFree property
  - Missing BreadcrumbList on any non-home page
  - Missing <time datetime="..."> on article/guide/digest pages
  - HTML <title> missing or longer than 65 characters (SERP truncation; standards doc section 6)
  - robots.txt differs from the search/answer allow and AI-training opt-out policy
  - Indexable page missing from llms.txt or missing the WebMCP script
  - Duplicate FAQPage JSON-LD
  - Known redirecting URLs (agensi.io/skills/, tinylaunch.com/, launchnest badge redirect,
    privacy.microsoft.com/privacystatement, alternativeto.net/static/badges/)
"""
from __future__ import annotations

import glob
import html as htmllib
import json
import os
import re
import sys

MAX_TITLE_CHARS = 65

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

BAD_SUBSTRINGS = [
    "https://agensi.io/skills/",
    "https://tinylaunch.com/tinylaunch_badge_live_now.svg",
    'href="https://tinylaunch.com/"',
    'href="https://tinylaunch.com"',
    "https://tinylaunch.com/tinylaunch_badge",
    "pandadad0214-panda-federation-tools-ta5xv3?s=readme",
    "https://trustedmcp.io/l/",
    "https://launchnest.io/badge/quiet-file-team.svg?variant=listed",
    "https://privacy.microsoft.com/privacystatement",
    "https://alternativeto.net/static/badges/badge-compact-color.svg",
]

ARTICLE_PAGES = {
    "data-broker-removal/index.html",
    "quiet-file-team/index.html",
    "quiet-file-team-mcp/index.html",
    "digest/index.html",
    "digest/001-2026-11-12/index.html",
    "guides/citation-verification-methodology/index.html",
    "guides/us-federal-grant-data-sources/index.html",
    "guides/email-security-spf-dkim-dmarc-checklist/index.html",
}


def walk(obj):
    if isinstance(obj, dict):
        yield obj
        for v in obj.values():
            yield from walk(v)
    elif isinstance(obj, list):
        for x in obj:
            yield from walk(x)


def types(node: dict) -> set[str]:
    t = node.get("@type")
    if isinstance(t, list):
        return {str(x) for x in t}
    return {str(t)} if t else set()


def main() -> int:
    errors: list[str] = []
    pages = sorted(
        f for f in glob.glob("**/*.html", recursive=True)
        if not f.startswith((".git", "node_modules"))
        and not re.fullmatch(r"naver[0-9a-f]+\.html", os.path.basename(f))
        and f != "404.html"
        and f != "privacy/index.html"
    )

    # Preserve inbound links to alternate URLs with static redirect stubs.
    link_redirects = {
        "tools/federal-grants/index.html": "/tools/us-federal-grants/",
        "tools/vin-decoder/index.html": "/tools/vin-recall-lookup/",
        "mcp/index.html": "/mcp.html",
    }
    pages = [p for p in pages if p not in link_redirects]
    sitemap_text = open("sitemap.xml", encoding="utf-8").read()
    for alias, target in link_redirects.items():
        if not os.path.exists(alias):
            errors.append(f"{alias}: missing redirect")
            continue
        stub = open(alias, encoding="utf-8").read()
        if f'<meta http-equiv="refresh" content="0; url={target}">' not in stub:
            errors.append(f"{alias}: missing refresh to {target}")
        if f'<link rel="canonical" href="https://pandafederation.com{target}">' not in stub:
            errors.append(f"{alias}: missing canonical to {target}")
        alias_url = "https://pandafederation.com/" + alias[:-len("index.html")]
        if f"<loc>{alias_url}</loc>" in sitemap_text:
            errors.append(f"{alias}: redirect URL must not be in sitemap.xml")

    # The /privacy/ alias must keep redirecting to the canonical privacy page.
    redirect = "privacy/index.html"
    if not os.path.exists(redirect):
        errors.append(f"{redirect}: missing privacy redirect")
    else:
        r = open(redirect, encoding="utf-8").read()
        if '<meta http-equiv="refresh" content="0; url=/privacy.html">' not in r:
            errors.append(f"{redirect}: missing refresh to /privacy.html")
        if '<link rel="canonical" href="https://pandafederation.com/privacy.html">' not in r:
            errors.append(f"{redirect}: missing canonical link to /privacy.html")
        if "https://pandafederation.com/privacy/" in open("sitemap.xml", encoding="utf-8").read():
            errors.append(f"{redirect}: redirect URL must not be in sitemap.xml")
    for p in pages:
        s = open(p, encoding="utf-8").read()
        tm = re.search(r"<title[^>]*>(.*?)</title>", s, re.S | re.I)
        if not tm:
            errors.append(f"{p}: missing <title>")
        else:
            title = " ".join(htmllib.unescape(tm.group(1)).split())
            if len(title) > MAX_TITLE_CHARS:
                errors.append(f"{p}: <title> length {len(title)} over {MAX_TITLE_CHARS}: {title!r}")
        m = re.search(r'<meta\s+name="description"\s+content="([^"]*)"', s)
        if not m:
            errors.append(f"{p}: missing meta description")
        else:
            desc = htmllib.unescape(m.group(1))
            if not (115 <= len(desc) <= 158):
                errors.append(f"{p}: meta description length {len(desc)} outside 115-158")

        for bad in BAD_SUBSTRINGS:
            if bad in s:
                errors.append(f"{p}: contains redirecting/broken URL {bad}")

        blocks = re.findall(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', s, re.S)
        if not blocks:
            errors.append(f"{p}: missing JSON-LD")
        all_types: set[str] = set()
        for b in blocks:
            data = json.loads(b)
            for node in walk(data):
                nt = types(node)
                all_types |= nt
                if "SoftwareApplication" in nt and "codeRepository" in node and "SoftwareSourceCode" not in nt:
                    errors.append(f"{p}: SoftwareApplication {node.get('name')!r} has codeRepository without SoftwareSourceCode")
                if "Offer" in nt and "isAccessibleForFree" in node:
                    errors.append(f"{p}: Offer has invalid isAccessibleForFree property")
        if p != "index.html" and "BreadcrumbList" not in all_types:
            errors.append(f"{p}: missing BreadcrumbList JSON-LD")
        if p in ARTICLE_PAGES:
            if not re.search(r'<time[^>]+datetime="\d{4}-\d{2}-\d{2}"', s):
                errors.append(f"{p}: missing <time datetime> tag")
            if not (all_types & {"TechArticle", "Article", "BlogPosting", "Blog"}):
                errors.append(f"{p}: missing Article/TechArticle/BlogPosting JSON-LD")

    # Open Graph completeness on every page (404 included).
    og_pages = sorted(set(pages) | ({"404.html"} if os.path.exists("404.html") else set()))
    for p in og_pages:
        s = open(p, encoding="utf-8").read()
        for t in ("og:title", "og:description", "og:type", "og:url", "og:image", "og:site_name",
                  "og:image:width", "og:image:height", "og:image:alt",
                  "twitter:card", "twitter:title", "twitter:description", "twitter:image"):
            if f'"{t}"' not in s:
                errors.append(f"{p}: missing {t}")
        if p in ARTICLE_PAGES:
            for t in ("article:published_time", "article:modified_time"):
                if f'"{t}"' not in s:
                    errors.append(f"{p}: missing {t}")
            if 'og:type" content="article"' not in s:
                errors.append(f"{p}: og:type is not article")
            blocks = re.findall(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)<\/script>', s, re.S)
            tt: set[str] = set()
            for b in blocks:
                for node in walk(json.loads(b)):
                    tt |= types(node)
            if p != "digest/index.html" and "Article" not in tt:
                errors.append(f"{p}: article page lacks @type Article")

    # Sitemap coverage and internal in-links for every sitemap URL.
    from urllib.parse import urljoin
    sm = set(re.findall(r"<loc>([^<]+)</loc>", open("sitemap.xml", encoding="utf-8").read()))
    site = "https://pandafederation.com/"
    for p in pages:
        u = site + (p[:-len("index.html")] if p.endswith("index.html") else p)
        if u not in sm:
            errors.append(f"{p}: indexable page missing from sitemap.xml")
    inbound: dict[str, set[str]] = {}
    for src in og_pages:
        s = open(src, encoding="utf-8").read()
        for tag in re.findall(r"<(?:a|link)\b[^>]*>", s):
            m = re.search(r'href="([^"]+)"', tag)
            if not m or "nofollow" in tag:
                continue
            u = urljoin(site + src, htmllib.unescape(m.group(1))).split("#")[0]
            inbound.setdefault(u, set()).add(src)
    for u in sorted(sm):
        n = len(inbound.get(u, set()) - {u})
        if n < 2:
            errors.append(f"{u}: only {n} internal page(s) link to it (need >= 2)")

    # Robots policy: search and answer crawlers stay allowed; training crawlers opt out.
    import urllib.robotparser
    robots_text = open("robots.txt", encoding="utf-8").read()
    rp = urllib.robotparser.RobotFileParser()
    rp.parse(robots_text.splitlines())
    for bot in ("Googlebot", "Bingbot", "OAI-SearchBot", "ChatGPT-User", "PerplexityBot",
                "Claude-SearchBot", "Claude-User", "Applebot"):
        if not rp.can_fetch(bot, site):
            errors.append(f"robots.txt: {bot} must be allowed")
    for bot in ("GPTBot", "ClaudeBot", "Google-Extended", "Applebot-Extended", "CCBot", "meta-externalagent"):
        if rp.can_fetch(bot, site):
            errors.append(f"robots.txt: training crawler {bot} must be disallowed")
    if not re.search(r"(?im)^User-agent:\s*__usage_ai-training\s*$\s*^Disallow:\s*/\s*$", robots_text):
        errors.append("robots.txt: __usage_ai-training must be disallowed")

    llms_text = open("llms.txt", encoding="utf-8").read()
    for p in pages:
        s = open(p, encoding="utf-8").read()
        u = site + (p[:-len("index.html")] if p.endswith("index.html") else p)
        if u not in llms_text:
            errors.append(f"{p}: indexable page missing from llms.txt")
        if not re.search(r'<script\b[^>]*\bsrc=["\'][^"\']*panda-webmcp\.js[^"\']*["\']', s):
            errors.append(f"{p}: missing read-only WebMCP script")
        seen_pages = {}
        for b in re.findall(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)<\/script>', s, re.S):
            data = json.loads(b)
            top = data.get("@graph", [data]) if isinstance(data, dict) else data
            for node in top:
                if isinstance(node, dict) and node.get("@type") == "FAQPage":
                    seen_pages["FAQPage"] = seen_pages.get("FAQPage", 0) + 1
        if seen_pages.get("FAQPage", 0) > 1:
            errors.append(f"{p}: duplicate FAQPage JSON-LD")

    if errors:
        for e in errors:
            print("SEO ERROR:", e)
        print(f"SEO check failed ({len(errors)} error(s))")
        return 1
    print(f"SEO check passed ({len(pages)} pages verified)")
    return 0


if __name__ == "__main__":
    sys.exit(main())

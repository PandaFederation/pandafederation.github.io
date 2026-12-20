#!/usr/bin/env python3
"""Automated SEO, structured-data, and link-hygiene gate for pandafederation.com.

Fails non-zero if any regression reintroduces Ahrefs Site Audit errors or warnings:
  - Meta description outside 115-158 chars on any public HTML page
  - SoftwareApplication with codeRepository missing SoftwareSourceCode @type
  - Offer with invalid isAccessibleForFree property
  - Missing BreadcrumbList on any non-home page
  - Missing <time datetime="..."> on article/guide/digest pages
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

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

BAD_SUBSTRINGS = [
    "https://agensi.io/skills/",
    "https://tinylaunch.com/tinylaunch_badge_live_now.svg",
    'href="https://tinylaunch.com/"',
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
    )
    for p in pages:
        s = open(p, encoding="utf-8").read()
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

    if errors:
        for e in errors:
            print("SEO ERROR:", e)
        print(f"SEO check failed ({len(errors)} error(s))")
        return 1
    print(f"SEO check passed ({len(pages)} pages verified)")
    return 0


if __name__ == "__main__":
    sys.exit(main())

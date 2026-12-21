"""Weekly digest: digest/issues/NNNN-YYYY-MM-DD.md -> digest/<slug>/index.html.

Each issue starts with a front-matter block:
---
number: 1
date: 2026-11-16
title: This week in public-data agents
document_title: "Digest #1: Short document title"   # optional; HTML <title> only
status: draft        # only "published" issues are rendered and linked
---
Body is simple Markdown: "## " headings, paragraphs, "- " bullets, [text](url) links.
`title` is the visible H1 and the label used in listings, the feed, JSON-LD, and llms.txt.
Optional `document_title` (also accepted as `document-title`) sets only the HTML
<title>, og:title, and twitter:title. Quote the value when it contains "#", as
unquoted "#" starts a comment. Do not include " · Panda Federation"; the page
template appends that suffix. If it is omitted, the document title is
"Digest #{number}: {title}".
Drafts are never rendered, so a draft can sit in a branch or a local folder safely.
"""
import glob
import html
import os
import re

SITE = "https://pandafederation.com"



def _updated(meta):
    """' · Updated <date>' when the issue page changed after its publish date."""
    import subprocess
    f = f"digest/{meta['slug']}/index.html"
    try:
        iso = subprocess.run(["git", "log", "-1", "--format=%cI", "--", f, f"digest/issues"],
                             capture_output=True, text=True, check=True).stdout.strip()
    except Exception:  # noqa: BLE001
        return ""
    if not iso:
        return ""
    from datetime import datetime, timedelta, timezone
    d = datetime.fromisoformat(iso).astimezone(timezone(timedelta(hours=-7))).date().isoformat()
    return f' · Updated <time datetime="{d}">{d}</time>' if d > meta["date"] else ""

def _load_page(path):
    ns = {"__file__": path}
    with open(path, encoding="utf-8") as f:
        exec(compile(f.read(), path, "exec"), ns)  # noqa: S102
    return ns["shell"]


def parse(text):
    m = re.match(r"---\n(.*?)\n---\n(.*)", text, re.S)
    if not m:
        return None, text
    meta = {}
    for line in m.group(1).splitlines():
        if ":" not in line:
            continue
        k, v = line.split(":", 1)
        v = v.strip()
        if len(v) >= 2 and v[0] in ("'", '"'):
            q = v[0]
            end = v.find(q, 1)
            if end != -1:
                meta[k.strip()] = v[1:end]
                continue
        meta[k.strip()] = v.split("#", 1)[0].strip()
    return meta, m.group(2)

def document_title(meta):
    """HTML document title. The page template appends ' · Panda Federation'."""
    for key in ("document_title", "document-title"):
        val = (meta.get(key) or "").strip()
        if val:
            return val
    return f"Digest #{meta['number']}: {meta.get('title', '')}"


def inline(s):
    s = html.escape(s)
    s = re.sub(r"\[([^\]]+)\]\((https?://[^)\s]+)\)", r'<a href="\2" rel="noopener">\1</a>', s)
    s = re.sub(r"\[([^\]]+)\]\(([A-Za-z0-9_./#-]+)\)", r'<a href="\2">\1</a>', s)  # site-relative links
    s = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
    return s


def md(body):
    out, para, items = [], [], []

    def flush():
        if para:
            out.append("<p>" + inline(" ".join(para)) + "</p>")
            para.clear()
        if items:
            out.append("<ul>" + "".join(f"<li>{inline(i)}</li>" for i in items) + "</ul>")
            items.clear()

    for line in body.splitlines():
        if line.startswith("## "):
            flush(); out.append(f"<h2>{inline(line[3:])}</h2>")
        elif line.startswith("- "):
            if para:
                flush()
            items.append(line[2:])
        elif not line.strip():
            flush()
        else:
            para.append(line.strip())
    flush()
    return "\n".join(out)


def run(get, read, write, warn, values, actors):
    shell = _load_page(os.path.join(os.path.dirname(os.path.abspath(__file__)), "page.py"))
    published = []
    for p in sorted(glob.glob("digest/issues/*.md")):
        meta, body = parse(read(p))
        if not meta or meta.get("status") != "published":
            continue
        slug = f"{int(meta['number']):03d}-{meta['date']}"
        published.append((meta, slug))
        page = shell(read, title=document_title(meta),
                     description=f"Panda Federation weekly digest #{meta['number']} ({meta['date']}): curated MCP server, Apify Actor, and public-data updates for AI agents with our take.",
                     canonical=f"{SITE}/digest/{slug}/", prefix="../../", current="whats-new/",
                     body=f'<article class="prose"><p class="kicker">Digest #{html.escape(meta["number"])} · <time datetime="{meta["date"]}">{meta["date"]}</time>{_updated(dict(meta, slug=slug))}</p>'
                          f'<h1>{html.escape(meta.get("title", ""))}</h1>{md(body)}'
                          f'<p class="note"><a href="../">All issues</a> · <a href="../../whats-new/">What\'s New</a></p></article>')
        write(f"digest/{slug}/index.html", page)
    published.sort(key=lambda x: x[0]["date"], reverse=True)
    if published:
        lis = "".join(f'<li><time datetime="{m["date"]}">{m["date"]}</time> <a href="{s}/">#{html.escape(m["number"])}: {html.escape(m.get("title", ""))}</a></li>' for m, s in published)
        listing = f'<ul class="changelog">{lis}</ul>'
    else:
        listing = '<p class="note">The first issue is in review. Until then, everything we ship shows up on <a href="../whats-new/">What\'s New</a> and in the <a href="../feed.xml">Atom feed</a>.</p>'
    body = f"""<header class="page-head">
    <p class="kicker">Weekly digest</p>
    <h1>This week in public-data agents.</h1>
    <p>A short weekly read: three to six dated items on MCP, Apify and official public-data sources, each with our own take and a link to the source, plus what we shipped.</p>
  </header>
  {listing}"""
    page = shell(read, title="Weekly digest", description="Panda Federation weekly digest: dated updates on MCP servers, Apify Actors, and public-data sources for AI agents, with our own take and links.",
                 canonical=f"{SITE}/digest/", prefix="../", body=body, current="whats-new/")
    return ["digest/index.html"] if write("digest/index.html", page) else []

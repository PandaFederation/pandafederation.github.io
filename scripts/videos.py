"""Render reusable, click-to-load YouTube demo videos from data/demo-videos.jsonl.

Add a verified public video with one command:
    python3 scripts/videos.py add VIDEO_ID agensi.html card-example
    python3 scripts/videos.py add VIDEO_ID tools/example/index.html
Or append one JSON line to data/demo-videos.jsonl. Optional anchors:
    "before": "<exact HTML>" or "after": "<exact HTML>"
Then run python3 scripts/build.py.
"""
from __future__ import annotations

import argparse
import glob
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from html.parser import HTMLParser
from zoneinfo import ZoneInfo

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import csp  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = "data/demo-videos.jsonl"
CHANNEL = "UCFUODPPHsepLUnBZTxptUJA"
ID_RE = re.compile(r"[A-Za-z0-9_-]{11}")
BLOCK_RE = re.compile(r'<!-- demo-video:[A-Za-z0-9_-]{11} -->.*?<!-- /demo-video -->', re.S)
LD_BLOCK_RE = re.compile(r'\n?<!-- demo-video-ld -->.*?<!-- /demo-video-ld -->', re.S)
ASSETS_RE = re.compile(r'\n?<!-- demo-video-assets -->.*?<!-- /demo-video-assets -->', re.S)
UA = "PandaFederation-SiteBuild/1.0 (+https://pandafederation.com)"


def _read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def _write(p, s):
    if os.path.exists(p) and _read(p) == s:
        return False
    with open(p, "w", encoding="utf-8") as f:
        f.write(s)
    return True


def load(read=_read):
    if not os.path.exists(DATA):
        return []
    rows = []
    for n, line in enumerate(read(DATA).splitlines(), 1):
        if not line.strip():
            continue
        try:
            v = json.loads(line)
        except json.JSONDecodeError as e:
            raise SystemExit(f"{DATA}:{n}: invalid JSON ({e})")
        for key in ("id", "page", "title", "description", "uploadDate"):
            if not isinstance(v.get(key), str) or not v[key].strip():
                raise SystemExit(f"{DATA}:{n}: missing {key}")
        if not ID_RE.fullmatch(v["id"]):
            raise SystemExit(f"{DATA}:{n}: invalid YouTube ID")
        if v.get("visibility") != "public":
            raise SystemExit(f"{DATA}:{n}: only verified public videos may be embedded")
        rows.append(v)
    return rows


def urls(vid):
    return {
        "watch": f"https://www.youtube.com/watch?v={vid}",
        "embed": f"https://www.youtube-nocookie.com/embed/{vid}",
        "thumb": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg",
    }


def page_url(page):
    return "https://pandafederation.com/" + (page[:-len("index.html")] if page.endswith("index.html") else page)


def schema(v):
    u = urls(v["id"])
    out = {
        "@context": "https://schema.org",
        "@type": "VideoObject",
        "@id": page_url(v["page"]) + "#demo-video-" + v["id"],
        "name": v["title"],
        "description": v["description"],
        "thumbnailUrl": [u["thumb"]],
        "uploadDate": v["uploadDate"],
        "embedUrl": u["embed"],
        "contentUrl": u["watch"],
        "url": u["watch"],
    }
    return out


def render_video(v, copy=1):
    """Reusable HTML component for one demo video."""
    e = lambda s: html.escape(str(s), quote=True)
    vid = v["id"]
    u = urls(vid)
    dt = datetime.fromisoformat(v["uploadDate"].replace("Z", "+00:00"))
    local = dt.astimezone(ZoneInfo("America/Phoenix"))
    shown = f"{local.strftime('%B')} {local.day}, {local.year}"
    title = e(v["title"])
    key = vid if copy == 1 else f"{vid}-copy-{copy}"
    return (
        f'<!-- demo-video:{vid} -->'
        f'<figure class="demo-video" id="demo-video-{key}" aria-labelledby="demo-video-title-{key}">'
        f'<div class="demo-video-player"><button type="button" class="demo-video-play" '
        f'data-video-id="{vid}" data-video-title="{title}" aria-label="Play demo video: {title}">'
        f'<img src="{u["thumb"]}" alt="" width="480" height="360" loading="lazy" decoding="async">'
        f'<span class="demo-video-icon" aria-hidden="true"></span></button></div>'
        f'<figcaption class="demo-video-caption">'
        f'<p class="demo-video-title" id="demo-video-title-{key}">{title}</p>'
        f'<p class="demo-video-description">{e(v["description"])}</p>'
        f'<p class="demo-video-meta">Uploaded <time datetime="{e(v["uploadDate"])}">{shown}</time>'
        f' · <a href="{u["watch"]}" rel="noopener">Watch on YouTube</a></p>'
        f'</figcaption></figure>'
        f'<!-- /demo-video -->'
    )


ASSETS = (
    '<!-- demo-video-assets --><link rel="stylesheet" href="/css/demo-video.css">\n'
    '<script src="/js/demo-video.js" defer></script><!-- /demo-video-assets -->'
)


def strip(s):
    s = BLOCK_RE.sub("", s)
    s = LD_BLOCK_RE.sub("", s)
    return ASSETS_RE.sub("", s)


def position(s, v):
    """Find an insertion point after the page's description and try-it block."""
    page = v["page"]

    def unique(text, after=False, start=0, end=None):
        end = len(s) if end is None else end
        region = s[start:end]
        count = region.count(text)
        if count != 1:
            raise SystemExit(f"{page}: expected one anchor for video {v['id']}, found {count}: {text!r}")
        i = start + region.index(text)
        return i + len(text) if after else i

    if v.get("card"):
        m = re.search(r'<article\b[^>]*\bid="' + re.escape(v["card"]) + r'"[^>]*>', s)
        if not m:
            raise SystemExit(f"{page}: card not found for video {v['id']}: {v['card']}")
        end = s.index("</article>", m.end())
        links = list(re.finditer(r'<div class="links">.*?</div>', s[m.end():end], re.S))
        return m.end() + links[0].end() if links else end

    if v.get("before"):
        return unique(v["before"])
    if v.get("after"):
        return unique(v["after"], after=True)

    main = re.search(r"<main\b[^>]*>", s)
    if not main:
        raise SystemExit(f"{page}: no <main>; specify before, after or card")
    body = s[main.end():]
    # Default for tool pages: after the introductory what-it-is / try-it paragraph.
    for m in re.finditer(r'<p\b[^>]*class="note"[^>]*>.*?</p>', body, re.S):
        if re.search(r"What (?:it is|these are|this is)|Try it", m.group(0), re.I):
            first_h2 = body.find("<h2")
            if first_h2 < 0 or m.start() < first_h2:
                return main.end() + m.end()
            break
    h1 = body.find("</h1>")
    header = re.search(r'<header class="page-head">.*?</header>', body, re.S)
    if header and (h1 < 0 or header.start() <= h1):
        return main.end() + header.end()
    lead = re.search(r'<p\b[^>]*class="lead"[^>]*>.*?</p>', body, re.S)
    if lead:
        return main.end() + lead.end()
    raise SystemExit(f"{page}: no default position for video {v['id']}; specify before, after or card")


def render_page(s, videos):
    had = BLOCK_RE.search(s) or LD_BLOCK_RE.search(s) or ASSETS_RE.search(s)
    s = strip(s)
    if not videos:
        return csp.apply(s) if had else s
    placements = []
    for v in videos:
        placements.append((v, 1))
        for n, card in enumerate(v.get("also_cards") or [], 2):
            if not v.get("card"):
                raise SystemExit(f"{DATA}: also_cards requires card for video {v['id']}")
            placements.append((dict(v, card=card), n))
    for v, copy in placements:
        # Multiple videos share an insertion point in manifest order.
        i = position(s, v)
        if not v.get("card"):
            # Inserting before an anchor keeps each new video immediately before
            # that anchor, which preserves manifest order. After an anchor, move
            # past videos already rendered there.
            if not v.get("before"):
                while True:
                    m = BLOCK_RE.match(s, i)
                    if not m:
                        break
                    i = m.end()
        else:
            # Card insertion is after the first links div, which stays before
            # previously inserted videos.
            while True:
                m = BLOCK_RE.match(s, i)
                if not m:
                    break
                i = m.end()
        s = s[:i] + render_video(v, copy) + s[i:]

    blocks = []
    for v in videos:
        encoded = json.dumps(schema(v), indent=2, ensure_ascii=False).replace("<", "\\u003c")
        blocks.append('<script type="application/ld+json">\n' + encoded + '\n</script>')
    ld = "<!-- demo-video-ld -->" + "\n".join(blocks) + "<!-- /demo-video-ld -->"
    s = s.replace("</head>", ld + "\n" + ASSETS + "\n</head>", 1)
    return csp.apply(s)


def run(get=None, read=_read, write=_write, warn=None, values=None, actors=None):
    os.chdir(ROOT)
    grouped = {}
    for v in load(read):
        if not os.path.isfile(v["page"]):
            raise SystemExit(f"{DATA}: page not found: {v['page']}")
        entries = grouped.setdefault(v["page"], [])
        if any(x["id"] == v["id"] for x in entries):
            raise SystemExit(f"{DATA}: duplicate video {v['id']} on {v['page']}")
        entries.append(v)
    changed = []
    for p in sorted(glob.glob("**/*.html", recursive=True)):
        if p.startswith((".git", "node_modules", ".catalog-source")):
            continue
        s = read(p)
        if p not in grouped and "<!-- demo-video" not in s:
            continue
        if 'http-equiv="refresh"' in s:
            if p in grouped:
                raise SystemExit(f"{DATA}: {p} is a redirect; use the canonical page")
            continue
        out = render_page(s, grouped.get(p, []))
        if write(p, out):
            changed.append(p)
    return changed


def check_videos(root=ROOT):
    """Validate every VideoObject against the visible component and its manifest."""
    os.chdir(root)
    errors = []

    class Parser(HTMLParser):
        def __init__(self):
            super().__init__(convert_charrefs=True)
            self.figures = []
            self.cur = None
            self.capture = None
            self.depth = 0
            self.iframes = []
            self.yt_scripts = []
            self.csp = []

        def handle_starttag(self, tag, attrs):
            a = dict(attrs)
            cls = (a.get("class") or "").split()
            if tag == "figure" and "demo-video" in cls:
                self.cur = {"id": a.get("id"), "title": "", "description": "", "date": None,
                            "links": [], "images": [], "buttons": [], "hidden": "hidden" in a}
                self.figures.append(self.cur)
            if tag == "iframe":
                src = a.get("src") or ""
                if re.search(r"youtube|youtu\.be|ytimg", src, re.I):
                    self.iframes.append(src)
            if tag == "script" and re.search(r"youtube|youtu\.be|ytimg", a.get("src") or "", re.I):
                self.yt_scripts.append(a.get("src"))
            if tag == "link" and re.search(r"youtube|ytimg", a.get("href") or "", re.I):
                self.yt_scripts.append(a.get("href"))
            if tag == "meta" and (a.get("http-equiv") or "").lower() == "content-security-policy":
                self.csp.append(a.get("content") or "")
            if self.cur is not None:
                if tag == "button":
                    self.cur["buttons"].append(a)
                elif tag == "img":
                    self.cur["images"].append(a)
                elif tag == "a":
                    self.cur["links"].append(a.get("href"))
                elif tag == "time":
                    self.cur["date"] = a.get("datetime")
                elif tag == "p" and "demo-video-title" in cls:
                    self.capture = "title"
                elif tag == "p" and "demo-video-description" in cls:
                    self.capture = "description"
                style = (a.get("style") or "").replace(" ", "").lower()
                if "hidden" in a or (a.get("aria-hidden") == "true" and tag != "span") or "display:none" in style:
                    self.cur["hidden"] = True

        def handle_endtag(self, tag):
            if tag == "p":
                self.capture = None
            if tag == "figure":
                self.cur = None

        def handle_data(self, data):
            if self.cur is not None and self.capture:
                self.cur[self.capture] += data

    def nodes(obj):
        if isinstance(obj, dict):
            yield obj
            for x in obj.values():
                yield from nodes(x)
        elif isinstance(obj, list):
            for x in obj:
                yield from nodes(x)

    def norm(x):
        return " ".join(str(x or "").split())

    manifest = {}
    try:
        rows = load()
    except SystemExit as e:
        return [str(e)]
    for v in rows:
        manifest.setdefault(v["page"], []).append(v)

    paths = sorted(set(glob.glob("**/*.html", recursive=True)) | set(manifest))
    for p in paths:
        if p.startswith((".git", "node_modules", ".catalog-source")):
            continue
        if not os.path.isfile(p):
            errors.append(f"{p}: page listed in {DATA} does not exist")
            continue
        s = _read(p)
        if "VideoObject" not in s and "demo-video" not in s and p not in manifest and not re.search(
            r"<(?:iframe|script|link)[^>]+(?:youtube|ytimg)", s, re.I
        ):
            continue
        parser = Parser()
        parser.feed(s)
        videos = []
        for raw in re.findall(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', s, re.S):
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                continue  # reported by the main JSON-LD checker
            for n in nodes(data):
                t = n.get("@type")
                if t == "VideoObject" or isinstance(t, list) and "VideoObject" in t:
                    videos.append(n)
        for _ in parser.iframes:
            errors.append(f"{p}: YouTube iframe is present before the visitor clicks play")
        for src in parser.yt_scripts:
            errors.append(f"{p}: YouTube resource loads before the visitor clicks play: {src}")

        seen = set()
        for n in videos:
            name = n.get("name")
            label = f"{p}: VideoObject {name!r}"
            missing = [k for k in ("name", "description", "thumbnailUrl", "uploadDate", "embedUrl") if not n.get(k)]
            if not (n.get("contentUrl") or n.get("url")):
                missing.append("contentUrl/url")
            if missing:
                errors.append(f"{label} is missing {', '.join(missing)}")
                continue
            m = re.fullmatch(r"https://www\.youtube-nocookie\.com/embed/([A-Za-z0-9_-]{11})", str(n["embedUrl"]))
            if not m:
                errors.append(f"{label} has an invalid embedUrl")
                continue
            vid = m.group(1)
            u = urls(vid)
            if vid in seen:
                errors.append(f"{label} is duplicated")
            seen.add(vid)
            try:
                dt = datetime.fromisoformat(str(n["uploadDate"]).replace("Z", "+00:00"))
                if dt.tzinfo is None:
                    raise ValueError("timezone missing")
                if dt > datetime.now(timezone.utc):
                    raise ValueError("date is in the future")
            except ValueError as ex:
                errors.append(f"{label} has invalid uploadDate ({ex})")
            if n["thumbnailUrl"] not in (u["thumb"], [u["thumb"]]):
                errors.append(f"{label} thumbnailUrl does not match the YouTube thumbnail")
            for k in ("contentUrl", "url"):
                if k in n and n[k] != u["watch"]:
                    errors.append(f"{label} {k} does not match the YouTube watch URL")
            matches = [f for f in parser.figures if f["id"] == f"demo-video-{vid}"]
            expected_entry = next((v for v in manifest.get(p, []) if v["id"] == vid), {})
            for copy_number in range(2, len(expected_entry.get("also_cards") or []) + 2):
                extra = [f for f in parser.figures if f["id"] == f"demo-video-{vid}-copy-{copy_number}"]
                if len(extra) != 1:
                    errors.append(f"{label} is missing additional copy {copy_number}")
                matches.extend(extra)
            if len([f for f in parser.figures if f["id"] == f"demo-video-{vid}"]) != 1:
                errors.append(f"{label} has no single matching visible video component")
                continue
            for f in matches:
                if norm(f["title"]) != norm(n["name"]):
                    errors.append(f"{label} name differs from the visible title")
                if norm(f["description"]) != norm(n["description"]):
                    errors.append(f"{label} description differs from the visible description")
                if f["date"] != n["uploadDate"]:
                    errors.append(f"{label} uploadDate differs from the visible date")
                if f["hidden"]:
                    errors.append(f"{label} contains hidden video text")
                if u["watch"] not in f["links"]:
                    errors.append(f"{label} has no visible watch link")
                if len(f["images"]) != 1 or f["images"][0].get("src") != u["thumb"] or f["images"][0].get("loading") != "lazy":
                    errors.append(f"{label} needs one lazy-loaded visible thumbnail")
                buttons = f["buttons"]
                if len(buttons) != 1:
                    errors.append(f"{label} needs one play button")
                else:
                    b = buttons[0]
                    if b.get("type") != "button" or norm(n["name"]) not in norm(b.get("aria-label")) or b.get("data-video-id") != vid:
                        errors.append(f"{label} play button is missing an accessible label or matching video ID")


        for f in parser.figures:
            key = str(f["id"] or "").removeprefix("demo-video-")
            vid = key
            extra = re.fullmatch(r"([A-Za-z0-9_-]{11})-copy-([0-9]+)", key)
            if extra:
                candidate, number = extra.group(1), int(extra.group(2))
                entry = next((v for v in manifest.get(p, []) if v["id"] == candidate), None)
                if entry and 2 <= number <= len(entry.get("also_cards") or []) + 1:
                    vid = candidate
            if vid not in seen:
                errors.append(f"{p}: visible video {vid} has no VideoObject JSON-LD")

        expected = manifest.get(p, [])
        actual = {str(n.get("embedUrl")): n for n in videos}
        for v in expected:
            n = actual.get(urls(v["id"])["embed"])
            if n is None:
                errors.append(f"{p}: video {v['id']} from {DATA} is missing")
            else:
                for k, value in schema(v).items():
                    if n.get(k) != value:
                        errors.append(f"{p}: video {v['id']} {k} differs from {DATA}")
        expected_ids = {v["id"] for v in expected}
        for vid in seen - expected_ids:
            errors.append(f"{p}: video {vid} is not listed in {DATA}")

        if parser.figures:
            if '<script src="/js/demo-video.js" defer></script>' not in s or 'href="/css/demo-video.css"' not in s:
                errors.append(f"{p}: missing demo video script or stylesheet")
            if not parser.csp or not any(
                part.strip() == "frame-src https://www.youtube-nocookie.com"
                for policy in parser.csp for part in policy.split(";")
            ):
                errors.append(f"{p}: Content-Security-Policy does not allow the YouTube privacy-enhanced player")
    return errors


def _fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en-US,en;q=0.9"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8")
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or attempt == 2:
                raise
            try:
                delay = min(60, max(1, float(e.headers.get("Retry-After", 2 ** attempt))))
            except ValueError:
                delay = 2 ** attempt
        except urllib.error.URLError:
            if attempt == 2:
                raise
            delay = 2 ** attempt
        time.sleep(delay)


def fetch_metadata(vid):
    if not ID_RE.fullmatch(vid):
        raise SystemExit(f"Invalid YouTube video ID: {vid}")
    watch = urls(vid)["watch"]
    oe = json.loads(_fetch("https://www.youtube.com/oembed?" + urllib.parse.urlencode({"url": watch, "format": "json"})))
    page = _fetch(watch + "&hl=en")
    player = None
    m = re.search(r"ytInitialPlayerResponse\s*=\s*", page)
    if m:
        player, _ = json.JSONDecoder().raw_decode(page[m.end():])
    if not player:
        raise SystemExit(f"{vid}: YouTube did not return video metadata; nothing added")
    vd = player.get("videoDetails") or {}
    mf = (player.get("microformat") or {}).get("playerMicroformatRenderer") or {}
    if (player.get("playabilityStatus") or {}).get("status") != "OK":
        raise SystemExit(f"{vid}: YouTube could not confirm the video is playable; nothing added")
    if vd.get("videoId") != vid or vd.get("channelId") != CHANNEL:
        raise SystemExit(f"{vid}: not a Panda Federation HQ video; nothing added")
    if vd.get("isPrivate") is not False or mf.get("isUnlisted") is not False:
        raise SystemExit(f"{vid}: not confirmed public (private, unlisted or unknown); nothing added")
    if (player.get("playabilityStatus") or {}).get("playableInEmbed") is False:
        raise SystemExit(f"{vid}: embedding is disabled; nothing added")
    if not oe.get("title") or oe.get("title") != vd.get("title"):
        raise SystemExit(f"{vid}: YouTube titles disagree; nothing added")
    if not mf.get("uploadDate") or not vd.get("shortDescription"):
        raise SystemExit(f"{vid}: missing upload date or description; nothing added")
    return {
        "id": vid,
        "title": oe["title"],
        "description": vd["shortDescription"],
        "uploadDate": mf["uploadDate"],
        "visibility": "public",
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    add = sub.add_parser("add", help="verify a public YouTube video and add it to a page")
    add.add_argument("id")
    add.add_argument("page")
    add.add_argument("card", nargs="?")
    add.add_argument("--also-card", action="append", default=[], help="additional card on the same page that shows this video")
    group = add.add_mutually_exclusive_group()
    group.add_argument("--before")
    group.add_argument("--after")
    sub.add_parser("render", help="render the current manifest without the full site build")
    args = ap.parse_args()
    os.chdir(ROOT)
    if args.cmd == "add":
        if not os.path.isfile(args.page):
            raise SystemExit(f"Page not found: {args.page}")
        rows = load()
        if any(v["id"] == args.id and v["page"] == args.page for v in rows):
            raise SystemExit(f"{args.id} is already on {args.page}")
        v = fetch_metadata(args.id)
        v["page"] = args.page
        for k in ("card", "before", "after"):
            if getattr(args, k):
                v[k] = getattr(args, k)
        if args.also_card:
            if not args.card:
                raise SystemExit("--also-card requires a primary card")
            v["also_cards"] = args.also_card
        current = _read(args.page)
        existing = [x for x in rows if x["page"] == args.page]
        render_page(current, existing + [v])
        with open(DATA, "a", encoding="utf-8") as f:
            f.write(json.dumps(v, ensure_ascii=False) + "\n")
        print(f"Added {v['title']} to {v['page']}. Run python3 scripts/build.py.")
    else:
        changed = run()
        print("changed:", ", ".join(changed) or "nothing")


if __name__ == "__main__":
    main()

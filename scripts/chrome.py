"""Site chrome: one nav, one footer link row, the analytics beacon, the
Microsoft Clarity tag and the Ahrefs Web Analytics tag,
applied to every HTML page so they never drift apart."""
import glob
import hashlib
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import csp  # noqa: E402

SITE = "https://pandafederation.com"
NAV = [
    ("/", "Home"),
    ("mcp.html", "MCP Servers"),
    ("apify.html", "Apify Tools"),
    ("apps.html", "Apps &amp; Repos"),
    ("services.html", "Services"),
    ("data-broker-removal/", "Data Broker Removal"),
    ("agensi.html", "Agensi Skills"),
    ("digest/", "Weekly Digest"),
    ("whats-new/", "What&#39;s New"),
    ("faq/", "F.A.Q."),
    ("about.html", "About"),
]
SECTION = {
    "index.html": "/", "mcp.html": "mcp.html", "quiet-file-team-mcp/index.html": "mcp.html",
    "mcp/panda-research-tools/index.html": "mcp.html",
    "mcp/panda-public-funding-tools/index.html": "mcp.html",
    "mcp/panda-leads-tools/index.html": "mcp.html",
    "mcp/panda-web-security-tools/index.html": "mcp.html",
    "mcp/remote/index.html": "mcp.html",
    "guides/citation-verification-methodology/index.html": "apify.html",
    "guides/us-federal-grant-data-sources/index.html": "apify.html",
    "guides/email-security-spf-dkim-dmarc-checklist/index.html": "apify.html",
    "apify/reference-checker/index.html": "apify.html",
    "apify/pubmed-evidence-table/index.html": "apify.html",
    "apify/grants-finder/index.html": "apify.html",
    "apify/npi-provider-lists/index.html": "apify.html",
    "apify/email-domain-security-checker/index.html": "apify.html",
    "apify.html": "apify.html", "tools/hts-tariff-lookup/index.html": "apify.html",
    "tools/dataset-merge-dedupe/index.html": "apify.html",
    "tools/hidden-ai-scanner/index.html": "apify.html",
    "tools/intl-public-tenders/index.html": "apify.html",
    "tools/us-product-recalls/index.html": "apify.html", "tools/us-federal-grants/index.html": "apify.html", "tools/vin-recall-lookup/index.html": "apify.html", "tools/h1b-visa-sponsors/index.html": "apify.html", "apps.html": "apps.html", "quiet-file-team/index.html": "apps.html",
    "services.html": "services.html", "agensi.html": "services.html",
    "data-broker-removal/index.html": "data-broker-removal/", "whats-new/index.html": "whats-new/",
    "faq/index.html": "faq/",
    "about.html": "about.html",
}
FOOT_LINKS = [
    ("https://github.com/pandadad0214", "GitHub"),
    ("https://x.com/PandaFedHQ", "Follow on X: @PandaFedHQ"),
    ("https://www.linkedin.com/company/pandafederation/", "LinkedIn"),
    ("https://apify.com/pandadad0214", "Apify Store"),
    ("https://shop.pandafederation.com/", "Shop"),
    ("whats-new/", "What&#39;s New"),
    ("feed.xml", "Atom feed"),
    ("llms.txt", "llms.txt"),
    ("pricing.html", "Pricing"),
    ("books.html", "Books"),
    ("about.html", "About"),
    ("contact.html", "Contact"),
    ("refunds.html", "Refunds"),
    ("payments-and-taxes/", "Payments and taxes"),
    ("faq/", "F.A.Q."),
    ("privacy.html", "Privacy"),
    ("terms.html", "Terms"),
    ("llms-full.txt", "llms-full.txt"),
    ("quiet-file-team/llms.txt", "Quiet File Team llms.txt"),
    ("quiet-file-team-mcp/llms.txt", "Quiet File Team MCP llms.txt"),
    ("data-broker-removal/llms.txt", "Data broker removal llms.txt"),
    ("data-broker-removal/guide.md", "Data broker guide (Markdown)"),
]
# Parent-company hub (PandaFedHQ). This is the only place the hub URL is set.
# It points at pandafedhq.com; change HUB_URL here and rebuild, and every footer follows.
HUB_URL = "https://pandafedhq.com/"
HUB_FOOTER = (
    '\n<!-- hub-footer -->\n'
    f'    <p class="foot-hub"><a href="{HUB_URL}">Part of Panda Federation</a></p>\n'
    '    <!-- /hub-footer -->'
)

BUSINESS_FOOTER = (
    '\n<!-- business-footer -->\n'
    '    <div class="foot-business">\n'
    '    <p class="foot-copy">© 2026–2027 Sean Hornick · Operated by Panda Federation LLC since January 1, 2027 · '
    '<a href="mailto:support@pandafederation.com">support@pandafederation.com</a></p>\n'
    '    <address>Panda Federation LLC, 4539 N 22nd St, Ste N, Phoenix, AZ 85016 · '
    'Phone: <a href="tel:+16028987459">(602) 898-7459</a> · '
    '<a href="https://www.pandafedhq.com/contact/">Business contact</a></address>\n'
    '    </div>\n'
    '    <!-- /business-footer -->'
)

BEACON_TOKEN = "4c08ba2f90764497865713996270e0e5"  # Cloudflare Web Analytics site token (public, cookie-free); empty = off
OATH = ("Email <a href=\"mailto:support@pandafederation.com\">support@pandafederation.com</a>.")
SKIP = ("node_modules/", ".git/")

CLARITY_ID = "zr58ipl6uu"  # Microsoft Clarity project (anonymous usage analytics)
CLARITY = """<script type="text/javascript">
    (function(c,l,a,r,i,t,y){
        c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
        t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
        y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
    })(window, document, "clarity", "script", "zr58ipl6uu");
</script>"""

AHREFS_KEY = "2PdusYbgwQJCtCe3k2KI1Q"  # Ahrefs Web Analytics data key (public, cookieless)
AHREFS = f'<script src="https://analytics.ahrefs.com/analytics.js" data-key="{AHREFS_KEY}" async></script>'


ARTICLE_META_PAGES = {
    "data-broker-removal/index.html", "quiet-file-team/index.html",
    "quiet-file-team-mcp/index.html", "digest/index.html",
    "digest/001-2026-11-12/index.html",
}
ARTICLE_TYPES = {"Article", "TechArticle", "BlogPosting", "Blog"}



def site_guide_version(root="."):
    h = hashlib.sha256()
    found = False
    for name in ("site-guide.js", "site-guide.css"):
        fp = os.path.join(root, "site-guide", name)
        if os.path.isfile(fp):
            with open(fp, "rb") as f:
                h.update(f.read())
            found = True
    return h.hexdigest()[:8] if found else ""


def site_guide_tag(root="."):
    v = site_guide_version(root)
    qs = f"?v={v}" if v else ""
    return f'<!-- site-guide --><script defer src="/site-guide/site-guide.js{qs}"></script><!-- /site-guide -->'


def _article_dates(html_src):
    """(published, modified) from Article-type JSON-LD; Blog uses its newest post."""
    import json
    pub = mod = None
    newest = None
    for b in re.findall(r'<script type="application/ld\+json">(.*?)</script>', html_src, re.S):
        try:
            d = json.loads(b)
        except ValueError:
            continue
        stack = [d]
        while stack:
            n = stack.pop()
            if isinstance(n, list):
                stack.extend(n); continue
            if not isinstance(n, dict):
                continue
            t = n.get("@type")
            ts = set(t) if isinstance(t, list) else {t}
            if ts & ARTICLE_TYPES:
                pub = pub or n.get("datePublished")
                mod = mod or n.get("dateModified")
            for bp in n.get("blogPost", []) or []:
                if isinstance(bp, dict) and bp.get("datePublished"):
                    newest = max(newest or "", bp.get("dateModified") or bp["datePublished"])
            stack.extend(v for v in n.values() if isinstance(v, (dict, list)))
    if not pub and newest:
        pub = newest
    if not mod and newest:
        mod = newest
    return pub, mod or pub


def finish_head(p, s2):
    """Idempotent: complete OG image tags and add article:* times on article pages."""
    # Complete Open Graph image tags (width, height, alt, type) on every page.
    # Square product logos make poor 1.91:1 social cards, so those pages use
    # the site card instead.
    if "quiet-file-team-mcp-logo.png" in s2:
        s2 = s2.replace('<meta property="og:image" content="https://pandafederation.com/assets/quiet-file-team-mcp-logo.png">',
                        '<meta property="og:image" content="https://pandafederation.com/assets/og.png">')
        s2 = s2.replace('<meta name="twitter:image" content="https://pandafederation.com/assets/quiet-file-team-mcp-logo.png">',
                        '<meta name="twitter:image" content="https://pandafederation.com/assets/og.png">')
    og_img = re.search(r'<meta property="og:image" content="([^"]+)">', s2)
    if og_img and "og:image:width" not in s2:
        src = og_img.group(1)
        alt_m = re.search(r'<meta property="og:title" content="([^"]*)"', s2)
        alt = alt_m.group(1) if alt_m else "Panda Federation"
        extra = (f'\n<meta property="og:image:type" content="image/png">'
                 f'\n<meta property="og:image:width" content="1200">'
                 f'\n<meta property="og:image:height" content="630">'
                 f'\n<meta property="og:image:alt" content="{alt}">'
                 f'\n<meta property="og:locale" content="en_US">')
        s2 = s2[:og_img.end()] + extra + s2[og_img.end():]
    # Article pages: og:type=article plus machine-readable published/modified
    # times taken from the page's own Article/BlogPosting JSON-LD.
    if p in ARTICLE_META_PAGES:
        s2 = re.sub(r'<meta property="og:type" content="[^"]*">', '<meta property="og:type" content="article">', s2, count=1)
        pub, mod = _article_dates(s2)
        s2 = re.sub(r'\n?<meta property="article:(?:published|modified)_time"[^>]*>', "", s2)
        if pub and mod:
            tag = f'<meta property="og:type" content="article">'
            i = s2.index(tag) + len(tag)
            s2 = (s2[:i] + f'\n<meta property="article:published_time" content="{pub}">'
                  f'\n<meta property="article:modified_time" content="{mod}">' + s2[i:])
    return s2


def _prefix(path):
    # 404.html is served at any missing path (for example /a/b/c), so its links
    # must be root-absolute or the nested 404 page loses its CSS and nav.
    if path == "404.html":
        return "/"
    depth = path.count("/")
    return "../" * depth


def _href(pre, href):
    """Root-absolute and external hrefs are already complete; others are page-relative."""
    if href.startswith(("http://", "https://", "/", "mailto:", "#")):
        return href
    return pre + href


def _section(path):
    if path.startswith("digest/"):
        return "whats-new/"
    return SECTION.get(path)



def _card_slug(title: str) -> str:
    txt = re.sub(r"<[^>]+>", "", title)
    txt = txt.replace("&amp;", "and").replace("&quot;", "").replace("&#39;", "")
    slug = re.sub(r"[^a-z0-9]+", "-", txt.lower()).strip("-")
    return "card-" + (slug[:56].rstrip("-") or "item")


def _ensure_card_ids(html: str) -> str:
    used: set[str] = set(re.findall(r'\bid="([^"]+)"', html))
    def repl(m: re.Match) -> str:
        open_tag, body = m.group(1), m.group(2)
        if re.search(r'\bid\s*=', open_tag, re.I):
            return m.group(0)
        hm = re.search(r"<h[23][^>]*>(.*?)</h[23]>", body, re.S | re.I)
        if not hm:
            return m.group(0)
        base = _card_slug(hm.group(1))
        cid = base
        n = 2
        while cid in used:
            cid = f"{base}-{n}"
            n += 1
        used.add(cid)
        return open_tag[:-1] + f' id="{cid}">' + body
    return re.sub(
        r'(<article\b[^>]*\bclass="[^"]*\bcard\b[^"]*"[^>]*>)(.*?</article>)',
        repl,
        html,
        flags=re.S | re.I,
    )

def ensure_webmcp(p, s):
    """Give every public page the read-only WebMCP script and the site's
    existing Chrome origin-trial tag (both copied from the same origin)."""
    if "</body>" in s:
        has = re.search(r'<script\b[^>]*\bsrc=["\'][^"\']*panda-webmcp\.js[^"\']*["\']', s)
        if not has:
            tag = ('<script src="/js/panda-webmcp.js" defer data-webmcp-catalog="/webmcp-catalog.json" '
                   'data-webmcp-scope="site"></script>\n')
            s = s.replace("</body>", tag + "</body>", 1)
    if p != "index.html" and 'http-equiv="origin-trial"' not in s and "</head>" in s and os.path.exists("index.html"):
        with open("index.html", encoding="utf-8") as f:
            home = f.read()
        m = re.search(r'(?:<!-- Chrome WebMCP origin-trial token[^\n]*-->\n)?<meta http-equiv="origin-trial" content="[^"]+">', home)
        if m:
            anchor = re.search(r'<meta name="viewport"[^>]*>\n', s)
            if anchor and anchor.start() < s.index("</head>"):
                s = s[:anchor.end()] + m.group(0) + "\n" + s[anchor.end():]
            else:
                s = s.replace("</head>", m.group(0) + "\n</head>", 1)
    return s


def run(get, read, write, warn, values, actors):
    changed = []
    pages = sorted(p for p in glob.glob("**/*.html", recursive=True) if not p.startswith(SKIP))
    for p in pages:
        # Keep the privacy alias a simple redirect without added analytics.
        if p == "privacy/index.html" or 'http-equiv="refresh"' in read(p):
            continue
        # Naver ownership-proof files are not pages; do not wrap or rewrite them.
        if re.fullmatch(r"naver[0-9a-f]+\.html", os.path.basename(p)):
            continue
        s = read(p)
        pre = _prefix(p)
        cur = _section(p)
        links = "".join(
            f'<a href="{_href(pre, href)}"{" aria-current=\"page\"" if href == cur else ""}>{label}</a>' for href, label in NAV
        )
        s2 = re.sub(r'<nav class="tabs" aria-label="Primary">.*?</nav>',
                    lambda m: f'<nav class="tabs" aria-label="Primary">{links}</nav>', s, count=1, flags=re.S)
        foot = " ·\n      ".join(
            f'<a href="{_href(pre, h)}">{t}</a>' for h, t in FOOT_LINKS
        )
        s2 = re.sub(r'(<div class="foot-inner">\s*<div>.*?</div>\s*<div>)(.*?)(</div>)',
                    lambda m: m.group(1) + "\n      " + foot + "\n    " + m.group(3), s2, count=1, flags=re.S)
        # Some product and guide pages use a shorter footer. Give those pages a
        # visible Payments and taxes link as well.
        def _fallback_footer(m):
            footer = m.group(0)
            # Ignore machine-copy links: only a visible footer link counts.
            visible = re.sub(r"<!-- machine-copies -->.*?<!-- /machine-copies -->", "", footer, flags=re.S)
            if re.search(r'<a href="[^"]*payments-and-taxes/?"', visible):
                return footer
            extra = '<div class="foot-payments"><a href="/payments-and-taxes/">Payments and taxes</a></div>' + "\n  "
            return footer[:-len("</footer>")] + extra + "</footer>"

        s2 = re.sub(r"<footer(?:\s[^>]*)?>.*?</footer>", _fallback_footer, s2, count=1, flags=re.S)
        # Machine-readable copies row: every Markdown mirror and WebMCP catalog
        # gets a dofollow link from every page, so none is an orphan or has a
        # single incoming link.
        copies = sorted(
            m for m in glob.glob("**/*.md", recursive=True)
            if not m.startswith(SKIP) and not m.startswith("digest/issues/")
            and os.path.basename(m) != "README.md"
        ) + sorted(j for j in glob.glob("**/webmcp-catalog.json", recursive=True) if not j.startswith(SKIP)) + ([".well-known/webmcp.json"] if os.path.exists(".well-known/webmcp.json") else []) + [j for j in ("data-broker-removal/optout-sites.json",) if os.path.exists(j)]
        if p == "quiet-file-team/index.html":
            copies_html = (
                '\n<!-- machine-copies -->\n    <div class="machine-copies"><span>For AI agents:</span> '
                '<a href="llms.txt">llms.txt</a> · <a href="index.md">index.md</a> · '
                '<a href="webmcp-catalog.json">webmcp-catalog.json</a> · '
                f'<a href="{pre}llms.txt">Site llms.txt</a>'
                "</div>\n    <!-- /machine-copies -->"
            )
        else:
            copies_html = (
                '\n<!-- machine-copies -->\n    <div class="machine-copies"><span>Markdown &amp; agent copies:</span> '
                + " · ".join(f'<a href="{pre}{c}">{c}</a>' for c in copies)
                + "</div>\n    <!-- /machine-copies -->"
            )
        s2 = re.sub(r"(?:[ \t]*\n)*[ \t]*<!-- machine-copies -->.*?<!-- /machine-copies -->", "", s2, flags=re.S)
        s2 = re.sub(r'(</footer>)', lambda m: copies_html + "\n  " + m.group(1), s2, count=1, flags=re.S)
        s2 = re.sub(r"(?:[ \t]*\n)*[ \t]*<!-- business-footer -->.*?<!-- /business-footer -->", "", s2, flags=re.S)
        s2 = re.sub(r"[ \t]*<p class=\"foot-copy\">.*?</p>[ \t]*\n?", "", s2, flags=re.S)
        s2 = re.sub(r'(</footer>)', lambda m: BUSINESS_FOOTER + "\n  " + m.group(1), s2, count=1, flags=re.S)
        # Small parent-company link, last thing in every footer. Rebuilt from
        # HUB_URL each time so one edit changes it on every page.
        s2 = re.sub(r"(?:[ \t]*\n)*[ \t]*<!-- hub-footer -->.*?<!-- /hub-footer -->", "", s2, flags=re.S)
        if HUB_URL:
            s2 = re.sub(r'(</footer>)', lambda m: HUB_FOOTER + "\n  " + m.group(1), s2, count=1, flags=re.S)
        s2 = re.sub(r'(<div class="oath">)(.*?)(</div>)',
                    lambda m: m.group(1) + OATH + m.group(3), s2, count=1, flags=re.S)
        # Version the shared stylesheet so a CSS change is not hidden by the cache.
        css_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "css", "site.css")
        if os.path.isfile(css_path):
            with open(css_path, "rb") as fh:
                css_version = hashlib.sha256(fh.read()).hexdigest()[:8]
            s2 = re.sub(r'(<link rel="stylesheet" href="(?:\.\./)*/?(?:css/site\.css))(?:\?v=[0-9a-f]+)?(">)',
                        lambda m: m.group(1) + "?v=" + css_version + m.group(2), s2)
        s2 = re.sub(r'(<a class="brand" href=")[^"]*(")', r"\1/\2", s2, count=1)
        s2 = re.sub(r'(<a class="btn" href=")(?:\.\./)*index\.html(")>Back home</a>', r"\1/\2>Back home</a>", s2)
        s2 = re.sub(r"\n?<!-- cf-beacon -->.*?<!-- /cf-beacon -->", "", s2, flags=re.S)
        if BEACON_TOKEN and "</body>" in s2:
            beacon = ('<!-- cf-beacon --><script defer src="https://static.cloudflareinsights.com/beacon.min.js" '
                      f"data-cf-beacon='{{\"token\": \"{BEACON_TOKEN}\"}}'></script><!-- /cf-beacon -->")
            s2 = s2.replace("</body>", beacon + "\n</body>", 1)
        if p in ("mcp.html", "apps.html", "agensi.html", "apify.html", "services.html", "tools/index.html"):
            s2 = _ensure_card_ids(s2)
        s2 = re.sub(r"\n?<!-- site-guide -->.*?<!-- /site-guide -->", "", s2, flags=re.S)
        is_noindex = bool(re.search(r'<meta\s+name=["\']robots["\'][^>]*noindex', s2, re.I))
        if not p.startswith("site-guide/") and (p == "404.html" or not is_noindex) and "</body>" in s2:
            guide_tag = site_guide_tag()
            s2 = s2.replace("</body>", guide_tag + "\n</body>", 1)
        # llms.txt v2 discovery links. Markdown mirrors are written by agents.py.
        # A directory llms.txt (for example /quiet-file-team/llms.txt) covers that path.
        md_name = "index.md" if os.path.basename(p) == "index.html" else (
            os.path.basename(p)[:-5] + ".md" if p.endswith(".html") else os.path.basename(p) + ".md"
        )
        page_dir = os.path.dirname(p)
        if page_dir and os.path.exists(os.path.join(page_dir, "llms.txt")):
            llms_href = "llms.txt"
        else:
            llms_href = f"{pre}llms.txt"
        # 404.html has no Markdown mirror (agents.py skips it), so it gets no
        # text/markdown alternate; that link would itself be a 404.
        md_link = "" if p == "404.html" else f'<link rel="alternate" type="text/markdown" href="{md_name}">\n'
        disc = (
            f'<link rel="alternate" type="text/plain" href="{llms_href}" title="llms.txt">\n'
            f'<link rel="describedby" href="{llms_href}">\n'
            + md_link +
            f'<link rel="ai-catalog" href="{pre}.well-known/ai-catalog.json" type="application/ai-catalog+json">\n'
            f'<link rel="ard" href="{pre}.well-known/ard.json" type="application/json">'
        )
        s2 = re.sub(r"\n?<!-- agent-discovery -->.*?<!-- /agent-discovery -->", "", s2, flags=re.S)
        s2 = re.sub(
            r'\n?<link rel="alternate" type="text/plain" href="(?:\.*/)?llms\.txt"[^>]*>',
            "",
            s2,
        )
        if "</head>" in s2:
            s2 = s2.replace(
                "</head>",
                "<!-- agent-discovery -->\n" + disc + "\n<!-- /agent-discovery -->\n</head>",
                1,
            )
        # Microsoft Clarity: add once, right after the viewport meta (or after
        # charset, or right after <head>), so pages generated or added later get it.
        if CLARITY_ID not in s2 and "</head>" in s2:
            m = (re.search(r'<meta name="viewport"[^>]*>\n', s2)
                 or re.search(r'<meta charset[^>]*>\n', s2)
                 or re.search(r'<head[^>]*>\n', s2))
            if m and m.start() < s2.index("</head>"):
                s2 = s2[:m.end()] + CLARITY + "\n" + s2[m.end():]
        # Ahrefs Web Analytics: add once inside <head>, right after the Clarity
        # snippet (or after the viewport meta), so later pages get it too.
        if "analytics.ahrefs.com/analytics.js" not in s2 and "</head>" in s2:
            head_end = s2.index("</head>")
            m_end = None
            c = s2.find(CLARITY)
            if c != -1 and c < head_end:
                nl = s2.find("\n", c + len(CLARITY))
                m_end = nl + 1 if nl != -1 and nl < head_end else c + len(CLARITY)
            else:
                m = (re.search(r'<meta name="viewport"[^>]*>\n', s2)
                     or re.search(r'<meta charset[^>]*>\n', s2)
                     or re.search(r'<head[^>]*>\n', s2))
                if m and m.start() < head_end:
                    m_end = m.end()
            if m_end is not None:
                s2 = s2[:m_end] + AHREFS + "\n" + s2[m_end:]
        s2 = ensure_webmcp(p, s2)
        # Content-Security-Policy meta (hashes of this page's inline scripts).
        s2 = csp.apply(s2)
        if write(p, s2):
            changed.append(p)

    # sitemap.xml is written by scripts/agents.py (last build step)
    return changed

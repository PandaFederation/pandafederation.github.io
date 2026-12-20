"""Site chrome: one nav, one footer link row, the analytics beacon, the
Microsoft Clarity tag and the Ahrefs Web Analytics tag,
applied to every HTML page so they never drift apart."""
import glob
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
    ("about.html", "About"),
]
SECTION = {
    "index.html": "/", "mcp.html": "mcp.html", "quiet-file-team-mcp/index.html": "mcp.html",
    "apify.html": "apify.html", "apps.html": "apps.html", "quiet-file-team/index.html": "apps.html",
    "services.html": "services.html", "agensi.html": "services.html",
    "data-broker-removal/index.html": "data-broker-removal/", "whats-new/index.html": "whats-new/",
    "about.html": "about.html",
}
FOOT_LINKS = [
    ("https://github.com/pandadad0214", "GitHub"),
    ("https://x.com/PandaFedHQ", "Follow on X: @PandaFedHQ"),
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
    ("privacy.html", "Privacy"),
    ("terms.html", "Terms"),
]
BEACON_TOKEN = "4c08ba2f90764497865713996270e0e5"  # Cloudflare Web Analytics site token (public, cookie-free); empty = off
OATH = ("Email <a href=\"mailto:support@pandafederation.com\">support@pandafederation.com</a>. We do not publish a phone number or a street address.")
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


def run(get, read, write, warn, values, actors):
    changed = []
    pages = sorted(p for p in glob.glob("**/*.html", recursive=True) if not p.startswith(SKIP))
    for p in pages:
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
        s2 = re.sub(r'(<div class="oath">)(.*?)(</div>)',
                    lambda m: m.group(1) + OATH + m.group(3), s2, count=1, flags=re.S)
        s2 = re.sub(r'(<a class="brand" href=")[^"]*(")', r"\1/\2", s2, count=1)
        s2 = re.sub(r'(<a class="btn" href=")(?:\.\./)*index\.html(")>Back home</a>', r"\1/\2>Back home</a>", s2)
        s2 = re.sub(r"\n?<!-- cf-beacon -->.*?<!-- /cf-beacon -->", "", s2, flags=re.S)
        if BEACON_TOKEN and "</body>" in s2:
            beacon = ('<!-- cf-beacon --><script defer src="https://static.cloudflareinsights.com/beacon.min.js" '
                      f"data-cf-beacon='{{\"token\": \"{BEACON_TOKEN}\"}}'></script><!-- /cf-beacon -->")
            s2 = s2.replace("</body>", beacon + "\n</body>", 1)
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
        # Content-Security-Policy meta (hashes of this page's inline scripts).
        s2 = csp.apply(s2)
        if write(p, s2):
            changed.append(p)

    # sitemap.xml is written by scripts/agents.py (last build step)
    return changed

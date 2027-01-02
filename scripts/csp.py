"""Content-Security-Policy meta tag for every page.

GitHub Pages cannot send response headers, so the policy ships as a <meta> tag
right after <meta charset>. Inline scripts are allowed only by their SHA-256
hash, computed from the page itself at build time, so editing an inline script
(for example the Clarity snippet) updates the policy on the next build instead
of silently breaking it. frame-ancestors cannot be set from a meta tag.
"""
import base64
import hashlib
import re

SOURCES = [
    ("default-src", "'self'"),
    ("script-src", "'self' {hashes} https://static.cloudflareinsights.com https://www.clarity.ms "
                   "https://*.clarity.ms https://cdn.jsdelivr.net "
                   "https://analytics.ahrefs.com"),
    ("style-src", "'self' 'unsafe-inline' https://fonts.googleapis.com"),
    ("font-src", "'self' https://fonts.gstatic.com"),
    ("img-src", "'self' data: https:"),
    ("connect-src", "'self' https://forms.pandafederation.com https://mcp.pandafederation.com https://cloudflareinsights.com "
                    "https://*.cloudflareinsights.com https://*.clarity.ms https://c.bing.com "
                    "https://analytics.ahrefs.com https://dns.google https://cloudflare-dns.com https://api.crossref.org https://api.openalex.org https://eutils.ncbi.nlm.nih.gov https://www.federalregister.gov"),
    ("frame-src", "'none'"),
    ("object-src", "'none'"),
    ("base-uri", "'self'"),
    ("form-action", "'self' https://forms.pandafederation.com"),
    ("upgrade-insecure-requests", ""),
]
# Official registries verified to allow browser (CORS) requests. Only the RDAP tool page needs them.
RDAP_HOSTS = [
    "ccrdap.twnic.tw",
    "pubapi.registry.google",
    "rdap.blog.fury.ca",
    "rdap.ca.fury.ca",
    "rdap.cctld.au",
    "rdap.centralnic.com",
    "rdap.dns.pl",
    "rdap.fi",
    "rdap.gmoregistry.net",
    "rdap.hostmaster.ua",
    "rdap.identitydigital.services",
    "rdap.isnic.is",
    "rdap.nic.biz",
    "rdap.nic.club",
    "rdap.nic.design",
    "rdap.nic.fr",
    "rdap.nic.gov",
    "rdap.nic.health",
    "rdap.nic.law",
    "rdap.nic.ms",
    "rdap.nic.or.kr",
    "rdap.nic.tv",
    "rdap.nic.wiki",
    "rdap.nixiregistry.in",
    "rdap.nominet.uk",
    "rdap.norid.no",
    "rdap.pandi.id",
    "rdap.publicinterestregistry.org",
    "rdap.radix.host",
    "rdap.registro.br",
    "rdap.registry.click",
    "rdap.registry.cloud",
    "rdap.ryce-rsp.com",
    "rdap.sgnic.sg",
    "rdap.sidn.nl",
    "rdap.thains.co.th",
    "rdap.uniregistry.net",
    "rdap.verisign.com",
    "rdap.zdnsgtld.com",
    "tld-rdap.verisign.com",
]
RDAP_CANONICAL = '<link rel="canonical" href="https://pandafederation.com/tools/domain-whois-lookup/">'

BLOCK_RE = re.compile(r"<!-- csp -->.*?<!-- /csp -->\n?", re.S)
INLINE_RE = re.compile(r"<script(?![^>]*\bsrc=)(?![^>]*application/ld\+json)[^>]*>(.*?)<\/script>", re.S)


def policy(page: str) -> str:
    bodies = INLINE_RE.findall(BLOCK_RE.sub("", page))
    hashes = " ".join(sorted({"'sha256-" + base64.b64encode(hashlib.sha256(b.encode("utf-8")).digest()).decode() + "'"
                              for b in bodies if b.strip()}))
    parts = []
    for name, val in SOURCES:
        # Only pages with a demo video may load the privacy-enhanced YouTube player.
        if name == "frame-src" and '<!-- demo-video:' in page:
            val = "https://www.youtube-nocookie.com"
        if name == "connect-src" and RDAP_CANONICAL in page:
            val += " https://data.iana.org " + " ".join("https://" + h for h in RDAP_HOSTS)
        val = re.sub(r"\s+", " ", val.replace("{hashes}", hashes)).strip()
        parts.append(f"{name} {val}".strip())
    # NPI lookup queries the National Library of Medicine only from its own page.
    npi_canonical = '<link rel="canonical" href="https://pandafederation.com/tools/npi-lookup/">'
    if npi_canonical in page:
        parts = [part + " https://clinicaltables.nlm.nih.gov" if part.startswith("connect-src ") else part for part in parts]
    return "; ".join(parts)


def apply(page: str) -> str:
    """Insert or refresh the CSP + referrer-policy block after <meta charset>."""
    page = BLOCK_RE.sub("", page)
    m = re.search(r'<meta charset[^>]*>\n', page)
    if not m or "</head>" not in page or m.start() > page.index("</head>"):
        return page
    block = ('<!-- csp --><meta http-equiv="Content-Security-Policy" content="' + policy(page) + '">\n'
             '<meta name="referrer" content="strict-origin-when-cross-origin"><!-- /csp -->\n')
    return page[:m.end()] + block + page[m.end():]

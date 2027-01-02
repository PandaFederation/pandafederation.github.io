"""Agent-facing files, generated so they cannot drift from the site:

- llms.txt: counts, MCP servers (install, PyPI, Registry), every public Apify
  Actor (live from the Apify Store), apps, planned modules, updates (What's New,
  Atom feed, digest), About and Agensi.
- pricing.md and visible list-rate lines on apify.html cards: the same Apify
  Store API rates as the SoftwareApplication offers in JSON-LD and llms.txt.
- Markdown mirrors of each public HTML page, llms-full.txt, and
  .well-known/ai-catalog.json.
- JSON-LD on every page we own (Organization/WebSite, AboutPage, ItemLists,
  Blog/BlogPosting, SoftwareApplication offers), plus PyPI/Registry facts on
  the Quiet File Team MCP page.
- PyPI and Registry fields in the WebMCP catalogs.
- sitemap.xml (runs last, so new digest issues are included on the same build).

Machine-readable text must match what people see. Do not put a rate in
JSON-LD, llms.txt, or pricing.md unless the matching visible page shows it.
"""
import glob
import html as H
import json
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import csp  # noqa: E402
import re
from datetime import date, datetime, timedelta, timezone
from html.parser import HTMLParser
from urllib.parse import urljoin

SITE = "https://pandafederation.com"
OWNER = "pandadad0214"
REG = "https://registry.modelcontextprotocol.io/v0/servers?search=io.github.%s/" % OWNER
FAMILY = [("research", "Research"), ("funding", "Public funding"), ("leads", "Leads"),
          ("security", "Web and email security"), ("apps", "Apps and kits")]
SAME_AS = [
    "https://github.com/PandaFederation", "https://github.com/pandadad0214", "https://pypi.org/user/pandadad0214/", "https://x.com/PandaFedHQ", "https://www.linkedin.com/company/pandafederation/", "https://apify.com/pandadad0214",
    "https://www.agensi.io/creators/panda-federation", "https://dev.to/pandadad0214",
    "https://www.producthunt.com/products/panda-federation-tools", "https://www.fiverr.com/pandafederation",
    "https://www.upwork.com/freelancers/~010efd521970a9d3e1",
    "https://peerlist.io/pandadad0214/project/panda-federation-tools",
    "https://www.saashub.com/panda-federation-tools",
    "https://submitaitools.org/pandadad0214-github-io-panda-federation-tools/",
]
LD_RE = re.compile(r'\n?[ \t]*<script type="application/ld\+json">.*?</script>', re.S)
SKIP = ("node_modules/", ".git/")
# pages whose JSON-LD is hand-written for that product; only facts get patched
OWN_LD = ("data-broker-removal/index.html", "quiet-file-team/index.html", "quiet-file-team-mcp/index.html", "tools/hts-tariff-lookup/index.html", "tools/dataset-merge-dedupe/index.html", "tools/hidden-ai-scanner/index.html", "tools/intl-public-tenders/index.html", "tools/us-product-recalls/index.html", "tools/us-federal-grants/index.html", "tools/vin-recall-lookup/index.html", "tools/h1b-visa-sponsors/index.html", "guides/index.html", "tools/email-security-checker/index.html", "tools/citation-checker/index.html", "tools/federal-register/index.html", "tools/us-eu-public-tenders/index.html", "tools/domain-whois-lookup/index.html", "tools/npi-lookup/index.html", "mcp/panda-research-tools/index.html", "mcp/panda-public-funding-tools/index.html", "mcp/panda-leads-tools/index.html", "mcp/panda-web-security-tools/index.html", "apify/reference-checker/index.html", "apify/pubmed-evidence-table/index.html", "apify/grants-finder/index.html", "apify/npi-provider-lists/index.html", "apify/email-domain-security-checker/index.html", "mcp/remote/index.html", "guides/citation-verification-methodology/index.html", "guides/us-federal-grant-data-sources/index.html", "guides/email-security-spf-dkim-dmarc-checklist/index.html")


def _text(s):
    return re.sub(r"\s+", " ", H.unescape(re.sub(r"<[^>]+>", "", s))).strip()


def _meta_desc(read, p):
    m = re.search(r'<meta name="description" content="([^"]*)"', read(p))
    return H.unescape(m.group(1)) if m else ""


def _issues(read):
    out = []
    for p in sorted(glob.glob("digest/issues/*.md")):
        m = re.match(r"---\n(.*?)\n---\n(.*)", read(p), re.S)
        if not m:
            continue
        meta = {k.strip(): v.split("#", 1)[0].strip() for k, v in (l.split(":", 1) for l in m.group(1).splitlines() if ":" in l)}
        if meta.get("status") != "published":
            continue
        meta["slug"] = f"{int(meta['number']):03d}-{meta['date']}"
        meta["lede"] = next((l.strip() for l in m.group(2).splitlines() if l.strip() and not l.startswith("#")), "")
        # dateModified: the later of the issue date and the last real change to
        # the issue's Markdown source or its generated page (Arizona date).
        mods = [meta["date"]]
        for f in (p, f"digest/{meta['slug']}/index.html"):
            if os.path.exists(f):
                d = (_git_lastmods([f"{SITE}/{f}"]) or {}).get(f"{SITE}/{f}")
                if d:
                    mods.append(d)
        meta["modified"] = max(mods)
        out.append(meta)
    return sorted(out, key=lambda x: x["date"], reverse=True)


def _usd(x):
    return ("%.6f" % x).rstrip("0").rstrip(".")


def pricing(a):
    """Live Apify Store pricing for one Actor -> (offer JSON-LD, short text) or (None, None).

    Rates come from currentPricingInfo in the Apify Store API on every build.
    For tiered events the list rate is the Apify free-plan tier; paid Apify plans pay less.
    """
    pi = a.get("currentPricingInfo") or {}
    model = pi.get("pricingModel")
    store = f"https://apify.com/{OWNER}/{a['name']}"
    if model == "FREE":
        return ({"@type": "Offer", "url": store, "price": "0", "priceCurrency": "USD"}, "free")
    if model != "PAY_PER_EVENT":
        return None, None
    specs, text, main = [], [], None
    events = (pi.get("pricingPerEvent") or {}).get("actorChargeEvents") or {}
    for key, ev in events.items():
        tiers = ev.get("eventTieredPricingUsd") or {}
        price = ev.get("eventPriceUsd")
        low = None
        if price is None and tiers:
            price = (tiers.get("FREE") or {}).get("tieredEventPriceUsd")
            vals = [t.get("tieredEventPriceUsd") for t in tiers.values() if t.get("tieredEventPriceUsd") is not None]
            low = min(vals) if vals else None
        if price is None:
            continue
        title = ev.get("eventTitle") or key
        spec = {"@type": "UnitPriceSpecification", "price": _usd(price), "priceCurrency": "USD",
                "unitText": title, "referenceQuantity": {"@type": "QuantitativeValue", "value": 1, "unitText": title}}
        if low is not None and low < price:
            spec["description"] = f"Apify free-plan rate; paid Apify plans pay down to {_usd(low)} USD"
        specs.append(spec)
        if key != "apify-actor-start":
            text.append(f"{_usd(price)} USD per {title.lower()}" + (f" (down to {_usd(low)} on paid Apify plans)" if low is not None and low < price else ""))
            main = main or price
    if not specs:
        return None, None
    offer = {"@type": "Offer", "url": store, "priceCurrency": "USD", "price": _usd(main if main is not None else float(specs[0]["price"])),
             "priceSpecification": specs,
             "description": "Pay per event on Apify. Rates are read from the Apify Store API when this site builds; the Store page is authoritative."}
    return offer, "; ".join(text)


def _ld(obj):
    return '<script type="application/ld+json">\n' + json.dumps(obj, indent=2, ensure_ascii=False) + "\n</script>"


def run(get, read, write, warn, values, actors):
    changed = []
    cat = json.loads(read("webmcp-catalog.json"))
    fam = {a["id"]: a.get("family") for a in cat.get("actors", [])}

    # ---------- catalogs: PyPI + Registry facts from live lookups
    def patch_servers(servers):
        for s in servers:
            v = values.get(f"pypi:{s['id']}")
            if v:
                s["pypi"] = f"https://pypi.org/project/{s['id']}/"
                s["pypi_version"] = v
            if values.get(f"registry:{s['id']}"):
                s["registry"] = REG + s["id"]
    for p in ["webmcp-catalog.json"] + sorted(glob.glob("*/webmcp-catalog.json")):
        c = cat if p == "webmcp-catalog.json" else json.loads(read(p))
        before = json.dumps(c, sort_keys=True)
        patch_servers(c.get("servers", []))
        if p == "webmcp-catalog.json":
            c["site"]["description"] = _meta_desc(read, "index.html")
        if json.dumps(c, sort_keys=True) == before:
            continue  # keep the file's own formatting when nothing changed
        if write(p, json.dumps(c, indent=2, ensure_ascii=False) + "\n"):
            changed.append(p)

    inv = json.loads(read("inventory.json"))
    inv.setdefault("brand", {})["tagline"] = _meta_desc(read, "index.html")
    if write("inventory.json", json.dumps(inv, indent=2, ensure_ascii=False) + "\n"):
        changed.append("inventory.json")

    servers = cat.get("servers", [])
    headline = _text(re.search(r"<h1[^>]*>(.*?)</h1>", read("index.html"), re.S).group(1))
    site_desc = _meta_desc(read, "index.html")
    about_art = re.search(r'<article class="prose">(.*?)</article>', read("about.html"), re.S)
    about_lede = _text(re.search(r"<p>(.*?)</p>", about_art.group(1), re.S).group(1)) if about_art else ""
    issues = _issues(read)
    models = {a["name"]: (a.get("currentPricingInfo") or {}).get("pricingModel") for a in actors}
    n_free = sum(1 for m in models.values() if m == "FREE")
    n_ppe = sum(1 for m in models.values() if m == "PAY_PER_EVENT")

    # ---------- llms.txt
    L = [f"# Panda Federation", "", f"> {headline} {site_desc} Official site: {SITE}/", ""]
    L += [f"At a glance: {values['apify_actors']} public Apify Actors, {values['mcp_servers']} MCP servers "
          f"({values['tools:total']} tools across the four focused domain servers), {values['apps']} apps and repos, "
          f"{values['agensi_skills']} Agensi skills. These numbers are rebuilt from the Apify Store, PyPI, the MCP Registry "
          f"and GitHub on every site build.", ""]
    L += ["This site includes read-only WebMCP tools (list_servers, list_tools, "
          "search_tools, get_install_command, get_links, list_actors, list_apps, list_editions) "
          "when a browser exposes the WebMCP API (window.toolManager or document.modelContext). Catalog: "
          f"{SITE}/webmcp-catalog.json", ""]
    L += ["## MCP servers", ""]
    for s in servers:
        bits = [f"- {s['name']} ({s.get('tool_count')} tools): `{s['install']['uvx']}`"]
        bits.append(f" — {s['description']}")
        links = [s.get("repo")]
        if s.get("homepage") and s["homepage"] != s.get("repo"):
            links.append(s["homepage"])
        if s.get("pypi"):
            links.append(f"PyPI {s.get('pypi_version')}: {s['pypi']}")
        if values.get(f"registry:{s['id']}"):
            links.append(f"Official MCP Registry: io.github.{OWNER}/{s['id']}")
        need = s["install"].get("requires") or []
        bits.append(" Needs " + ", ".join(f"`{x}`" for x in need) + "." if need else " No token needed.")
        L.append("".join(bits) + " " + " · ".join(x for x in links if x))
    L += ["", f"Install and client-config snippets for every server: {SITE}/mcp.html", ""]

    L += ["## Apify Actors", "",
          f"{len(actors)} public Actors, read live from the Apify Store. {n_ppe} are pay-per-event and {n_free} is free. "
          "Per-event rates below are read from the Apify Store API each time this site builds (list rate = Apify free plan; "
          "paid Apify plans pay less). Every run also has Apify's small Actor-start event. The Store page is authoritative. "
          f"Sources are official or public. On every pay-per-event Actor except the free Hidden AI Instructions Scanner, blank input runs a free demo of up to 5 rows (fewer where one sample is the natural unit), marked demo: true, with no per-result charge; the small Apify Actor-start fee can still apply. Cards with descriptions: {SITE}/apify.html", ""]
    by = {}
    for a in actors:
        f = fam.get(a["name"])
        if f is None:
            warn.append(f"llms.txt: Actor {a['name']} has no family in webmcp-catalog.json")
        by.setdefault(f, []).append(a)
    for key, label in FAMILY + [(None, "Other")]:
        if not by.get(key):
            continue
        L.append(f"### {label}")
        for a in sorted(by[key], key=lambda x: x["title"].lower()):
            _, rate = pricing(a)
            if rate is None:
                warn.append(f"llms.txt: no live pricing for {a['name']}")
            L.append(f"- {a['title']}: https://apify.com/{OWNER}/{a['name']}" + (f" — {rate}" if rate else ""))
        L.append("")

    L += ["## Local-first apps and repos", ""]
    for a in cat.get("apps", []):
        url = a.get("homepage") or a.get("repo")
        L.append(f"- {a['name']}: {a['description']} {url}" + (f" (repo: {a['repo']})" if a.get("homepage") and a.get("repo") else ""))
    planned = cat.get("planned_modules", [])
    if planned:
        L.append("- Planned, not shipped yet: " + ", ".join(f"{p['id'].replace('_', ' ')} ({p['repo']})" for p in planned)
                 + ". Placeholder repos with no code.")
    L += ["", f"More: {SITE}/apps.html. Quiet File Team plain-text notes: {SITE}/quiet-file-team/llms.txt and "
          f"{SITE}/quiet-file-team-mcp/llms.txt", ""]

    L += ["## Free tools & guides", "",
          f"- Free US HTS Tariff & Duty Rate Lookup (official USITC Revision 24 data, 324 high-demand codes, no ads): {SITE}/tools/hts-tariff-lookup/ — "
          f"open JSON snapshot: {SITE}/tools/hts-tariff-lookup/hts-data.json",
          f"- Free In-Browser CSV & JSON Dataset Merge, Dedupe & Clean (100% client-side, zero uploads): {SITE}/tools/dataset-merge-dedupe/",
          f"- Free Hidden AI Prompt-Injection & Invisible Text Scanner (100% client-side Unicode, bidi, HTML/CSS & injection checker): {SITE}/tools/hidden-ai-scanner/",
          f"- Free International Public Tenders Explorer (305 official UK, Australia & Canada notices, no ads): {SITE}/tools/intl-public-tenders/ — "
          f"open JSON snapshot: {SITE}/tools/intl-public-tenders/tenders-data.json",
          f"- Free US Product Recall Lookup (275 official openFDA Food/Drug/Device & CPSC recalls, no ads): {SITE}/tools/us-product-recalls/ — "
          f"open JSON snapshot: {SITE}/tools/us-product-recalls/recalls-data.json",
          f"- Free US Federal Grants & SBIR/STTR Deadline Tracker ({805} open official Grants.gov opportunities, no ads): {SITE}/tools/us-federal-grants/ — "
          f"open JSON snapshot: {SITE}/tools/us-federal-grants/grants-data.json",
          f"- Free VIN Decoder & NHTSA Safety Recall Lookup (client-side ISO 3779 VIN decoder & check digit + {1125} official NHTSA vehicle safety recall campaigns, no ads): {SITE}/tools/vin-recall-lookup/ — "
          f"open JSON snapshot: {SITE}/tools/vin-recall-lookup/recalls-data.json",
          f"- Free H-1B LCA Visa Sponsor & Wage Explorer (top {1500} employers by certified LCA cases in the official DOL OFLC FY2026 Q4 disclosure file, no ads): {SITE}/tools/h1b-visa-sponsors/ — "
          f"open JSON snapshot: {SITE}/tools/h1b-visa-sponsors/h1b-data.json",
          f"- Free SPF, DKIM & DMARC Email Security Checker (live browser DNS-over-HTTPS audit with recursive SPF lookup counter, A+–F score, DNS fix generator & offline linter, no ads): {SITE}/tools/email-security-checker/",
          f"- Free Academic Citation & Retraction Checker (live DOI, PMID, title & batch bibliography checks against Crossref, OpenAlex & PubMed, with APA & BibTeX, no ads): {SITE}/tools/citation-checker/",
          f"- Free Federal Register Tracker (official US final rules, proposed rules, upcoming effective dates, executive orders and public comment deadlines, with live archive search and CSV, JSON & calendar exports, no ads): {SITE}/tools/federal-register/",
          f"- Free US & EU Government Tenders Search (official SAM.gov federal contract opportunities and EU TED public tenders, with set-aside, NAICS, CPV and deadline filters and CSV, JSON & calendar exports, no ads): {SITE}/tools/us-eu-public-tenders/ — open JSON snapshot: {SITE}/tools/us-eu-public-tenders/us-eu-tenders-data.json",
          f"- Free Domain WHOIS & RDAP Lookup (live official RDAP lookup of registrar, registration and expiration dates, transfer locks and nameservers, with CSV, JSON & calendar exports, no ads): {SITE}/tools/domain-whois-lookup/ — IANA directory: {SITE}/tools/domain-whois-lookup/domain-whois-data.json",
          f"- Free NPI Lookup (search US doctors, dentists, clinics, and hospitals by NPI number, name, specialty, or location, check up to 50 NPIs, and export CSV or JSON, no ads): {SITE}/tools/npi-lookup/ — CMS provider sample: {SITE}/tools/npi-lookup/npi-data.json",
          f"- Free data broker removal guide + US state law map (not legal advice): {SITE}/data-broker-removal/ — "
          f"plain-text notes and JSON: {SITE}/data-broker-removal/llms.txt", ""]

    L += ["## Updates", "",
          f"- What's New (changelog from our releases, Registry listings, new Actors and site launches): {SITE}/whats-new/",
          f"- Atom feed: {SITE}/feed.xml",
          f"- Weekly digest (MCP, Apify and public-data news with our take): {SITE}/digest/"]
    if issues:
        i = issues[0]
        L.append(f"- Latest digest: #{i['number']} ({i['date']}), {i.get('title', '')}: {SITE}/digest/{i['slug']}/")
    L.append("")

    shop_line = _shop_line(get, warn)
    L += ["## About", "", f"{about_lede} {SITE}/about.html", "",
          "Free and paid editions of the same tool always name each other and say how to switch. "
          f"Apify list rates are on each tool card and on {SITE}/pricing.md. The Store page is authoritative. "
          "Fiverr, Upwork and Agensi package prices stay on those listings.", ""]
    L += ["## Contact and how to buy", "",
          "Business email for Panda Federation LLC: hello@pandafedhq.com. Tool help, orders, and refunds: support@pandafederation.com. "
          f"There is also a contact form at {SITE}/contact.html#form that emails the same address. "
          "We reply within 1 business day. Panda Federation LLC's public business address is 4539 N 22nd St, Ste N, Phoenix, AZ 85016, and its phone number is (602) 898-7459. "
          f"Contact: {SITE}/contact.html. Refunds: {SITE}/refunds.html. "
          f"Privacy: {SITE}/privacy.html. Terms: {SITE}/terms.html. "
          "GitHub, X, and LinkedIn are public channels.",
          "",
          f"- Payments and taxes (how sales tax, VAT, and GST are handled at each checkout): {SITE}/payments-and-taxes/ (markdown: {SITE}/payments-and-taxes/index.md)",
          "",
          "This site does not take card payments itself. Done-for-you reports and monthly plans ""linked from some tool pages are sold through Stripe Payment Links. Apify Actors and the Quiet File Team setup kit "
          "on the Apify Store are billed by Apify; Apify's terms apply. MCP server installs from "
          "PyPI are free; when a server calls our Actors, usage bills to your own Apify account. "
          "The Quiet File Team Setup Kit is also sold as a paid Agensi skill. Fiverr, Upwork and "
          "Agensi services are billed on those platforms. Hardware, when in stock, is sold at "
          f"{SHOP} (the catalog may be empty).", ""]
    L += ["## Done-for-you reports and monthly plans", "",
          "Optional paid services sold through Stripe Payment Links linked from the tool pages. Prices are in USD; sales tax is added at checkout where it applies. Reports are delivered within 2 business days; the first digest of a monthly plan arrives within 7 days. Support: support@pandafederation.com.",
          "",
          f"- Citation Check Report (done for you): each reference marked verified, mismatch, retracted, not found, or incomplete, with corrected APA and BibTeX citations and a short summary. $19 for up to 200 references: {SITE}/go/citation-checker-report ; $39 for up to 500 references: {SITE}/go/citation-checker-report-500 . Tool page: {SITE}/tools/citation-checker/",
          f"- Recall Watch (monthly): weekly list of new FDA and CPSC recalls matching your brands, firms, or product keywords, plus a monthly Excel summary. $9 per month, cancel anytime: {SITE}/go/product-recalls-monthly . Tool page: {SITE}/tools/us-product-recalls/",
          f"- VIN Fleet Report (done for you): Excel report with decoded NHTSA specs, check-digit validity, recall campaigns by make, model, and year, and complaint counts. $15 for up to 250 VINs: {SITE}/go/vin-recall-lookup-report ; $29 for up to 1,000 VINs: {SITE}/go/vin-recall-lookup-report-1000 . Tool page: {SITE}/tools/vin-recall-lookup/",
          f"- Federal Register Digest (monthly): weekly new rules, proposed rules, and comment deadlines for your agencies or keywords, plus a monthly Excel file. $9 per month, cancel anytime: {SITE}/go/federal-register-monthly . Tool page: {SITE}/tools/federal-register/",
          f"- Grant Match Report (done for you): sorted Excel report of open federal grants and SBIR/STTR topics that fit your organization, with deadlines, award ranges, and eligibility notes. Research only. $29: {SITE}/go/federal-grants-report . Tool page: {SITE}/tools/us-federal-grants/",
          ""]
    L += ["## Services and skills", "",
          f"- Services: {SITE}/services.html",
          f"- {values['agensi_skills']} Agensi skills, each linked to its related Apify Actor: {SITE}/agensi.html", ""]
    L += ["## Other entry points", "",
          f"- Apify Store: https://apify.com/{OWNER}",
          f"- Official MCP Registry: https://registry.modelcontextprotocol.io/v0/servers?search=io.github.{OWNER}",
          f"- GitHub: https://github.com/{OWNER}",
          "- X: https://x.com/PandaFedHQ  (Follow on X: @PandaFedHQ)",
          "- LinkedIn: https://www.linkedin.com/company/pandafederation/",
          "- Product Hunt: https://www.producthunt.com/products/panda-federation-tools",
          "- SaaSHub: https://www.saashub.com/panda-federation-tools",
          "- Submit AI Tools: https://submitaitools.org/pandadad0214-github-io-panda-federation-tools/",
          f"- Pricing (same list rates as the Apify cards): {SITE}/pricing.html (markdown: {SITE}/pricing.md)",
          f"- Full page markdown: {SITE}/llms-full.txt",
          f"- AI catalog: {SITE}/.well-known/ai-catalog.json",
          f"- ARD manifest (Agentic Resource Discovery): {SITE}/.well-known/ard.json",
          f"- WebMCP manifest: {SITE}/.well-known/webmcp.json",
          f"- Inventory: {SITE}/inventory.json",
          f"- Sitemap: {SITE}/sitemap.xml",
          f"- Full plain-text catalog: {SITE}/llms-full.txt",
          f"- {shop_line}", ""]
    if write("llms.txt", "\n".join(L)):
        changed.append("llms.txt")

    apify_html = read("apify.html")
    apify2, price_lines = inject_apify_prices(apify_html, actors, warn)
    if write("apify.html", apify2):
        changed.append("apify.html")
    pricing_md = build_pricing_md(actors, fam, servers, values, shop_line, price_lines)
    if write("pricing.md", pricing_md):
        changed.append("pricing.md")
    import importlib.util as _ilu
    _spec = _ilu.spec_from_file_location("pf_page", os.path.join(os.path.dirname(os.path.abspath(__file__)), "page.py"))
    _pg = _ilu.module_from_spec(_spec)
    _spec.loader.exec_module(_pg)
    write_pricing_html = _pg.write_pricing_html
    if write_pricing_html(read, write):
        changed.append("pricing.html")

    # ---------- JSON-LD
    org = {"@type": "Organization", "@id": f"{SITE}/#org", "name": "Panda Federation", "url": f"{SITE}/",
           "logo": f"{SITE}/assets/logo.png", "description": site_desc, "sameAs": SAME_AS,
           "legalName": "Panda Federation LLC", "foundingDate": "2027-01-01",
           "telephone": "+1-602-898-7459",
           "address": {"@type": "PostalAddress", "streetAddress": "4539 N 22nd St, Ste N",
                       "addressLocality": "Phoenix", "addressRegion": "AZ",
                       "postalCode": "85016", "addressCountry": "US"},
           "email": "support@pandafederation.com",
           "contactPoint": {"@type": "ContactPoint", "contactType": "customer support",
                            "email": "support@pandafederation.com",
                            "url": f"{SITE}/contact.html", "availableLanguage": "English"}}
    ctx = "https://schema.org"

    def _card_bodies(page):
        return re.findall(r'<article class="card"[^>]*>(.*?)</article>', read(page), re.S)

    def _abs_url(href, page=""):
        if not href:
            return None
        if href.startswith("http://") or href.startswith("https://"):
            return href
        if href.startswith("/"):
            return SITE + href
        base = f"{SITE}/" + (page.rsplit("/", 1)[0] + "/" if "/" in page else "")
        return base + href

    def _plain(frag):
        return re.sub(r"\s+", " ", H.unescape(re.sub(r"<[^>]+>", " ", frag or ""))).strip()

    def _is_tool_url(u):
        low = (u or "").lower()
        return any(h in low for h in (
            "apify.com", "github.com", "pypi.org", "agensi.io",
            "npmjs.com", "modelcontextprotocol.io", "gitlab.com",
        ))

    def page_ld(p):
        url = f"{SITE}/" + (p[:-len("index.html")] if p.endswith("index.html") else p)
        desc = _meta_desc(read, p)
        if p == "index.html":
            website = {"@type": "WebSite", "@id": f"{SITE}/#site", "name": "Panda Federation",
                       "url": f"{SITE}/", "description": f"{headline} {site_desc}", "publisher": {"@id": f"{SITE}/#org"}}
            items = []
            for n, body in enumerate(_card_bodies("index.html"), 1):
                heading = re.search(r"<h[23][^>]*>(.*?)</h[23]>", body, re.S)
                lede = re.search(r"<p>(.*?)</p>", body, re.S)
                hrefs = re.findall(r'href="([^"]+)"', body)
                item_url = _abs_url(hrefs[0], "index.html") if hrefs else None
                if not heading or not item_url:
                    continue
                entry = {"@type": "WebPage", "name": _plain(heading.group(1)), "url": item_url}
                if lede:
                    entry["description"] = _plain(lede.group(1))
                items.append({"@type": "ListItem", "position": n, "item": entry})
            if items:
                website["mainEntity"] = {"@type": "ItemList", "name": "Catalogs and guides on this site",
                                         "numberOfItems": len(items), "itemListElement": items}
            return {"@context": ctx, "@graph": [org, website]}
        if p == "about.html":
            return {"@context": ctx, "@graph": [org, {"@type": "AboutPage", "url": url, "name": "About Panda Federation",
                    "description": about_lede, "about": {"@id": f"{SITE}/#org"}}]}
        if p == "apify.html":
            items = []
            for n, a in enumerate(sorted(actors, key=lambda x: x["title"].lower()), 1):
                app = {"@type": "SoftwareApplication", "name": a["title"], "url": f"https://apify.com/{OWNER}/{a['name']}",
                       "applicationCategory": "DeveloperApplication", "operatingSystem": "Apify platform (cloud)",
                       "description": a.get("description", ""), "publisher": {"@id": f"{SITE}/#org"}}
                offer, _ = pricing(a)
                if (a.get("currentPricingInfo") or {}).get("pricingModel") == "FREE":
                    app["isAccessibleForFree"] = True
                if offer:
                    app["offers"] = offer
                items.append({"@type": "ListItem", "position": n, "item": app})
            return {"@context": ctx, "@graph": [org, {"@type": "CollectionPage", "url": url, "name": "Apify Tools",
                    "description": desc, "mainEntity": {"@type": "ItemList", "numberOfItems": len(items), "itemListElement": items}}]}
        if p == "mcp.html":
            items = []
            for n, s in enumerate(servers, 1):
                item_url = s.get("homepage") or s.get("repo")
                app = {"@type": ["SoftwareApplication", "SoftwareSourceCode"] if s.get("repo") else "SoftwareApplication",
                       "name": s["name"], "applicationCategory": "DeveloperApplication",
                       "description": s["description"], "url": item_url,
                       "isAccessibleForFree": True,
                       "offers": {"@type": "Offer", "url": item_url, "price": "0", "priceCurrency": "USD"},
                       "publisher": {"@id": f"{SITE}/#org"}}
                if s.get("repo"):
                    app["codeRepository"] = s["repo"]
                if s.get("pypi_version"):
                    app["softwareVersion"] = s["pypi_version"]
                    app["downloadUrl"] = s["pypi"]
                items.append({"@type": "ListItem", "position": n, "item": app})
            return {"@context": ctx, "@graph": [org, {"@type": "CollectionPage", "url": url, "name": "MCP Servers",
                    "description": desc, "mainEntity": {"@type": "ItemList", "numberOfItems": len(items), "itemListElement": items}}]}
        if p == "apps.html":
            items = []
            for n, a in enumerate(cat.get("apps", []), 1):
                item_url = a.get("homepage") or a.get("repo")
                item_url = _abs_url(item_url, "apps.html") if item_url else None
                app = {"@type": ["SoftwareApplication", "SoftwareSourceCode"] if a.get("repo") else "SoftwareApplication",
                       "name": a["name"],
                       "applicationCategory": "DeveloperApplication",
                       "description": a.get("description") or "",
                       "url": item_url, "isAccessibleForFree": True,
                       "offers": {"@type": "Offer", "url": item_url, "price": "0", "priceCurrency": "USD"},
                       "publisher": {"@id": f"{SITE}/#org"}}
                if a.get("repo"):
                    app["codeRepository"] = a["repo"]
                items.append({"@type": "ListItem", "position": n, "item": app})
            return {"@context": ctx, "@graph": [org, {"@type": "CollectionPage", "url": url, "name": "Apps & Repos",
                    "description": desc, "mainEntity": {"@type": "ItemList", "numberOfItems": len(items), "itemListElement": items}}]}
        if p == "agensi.html":
            items = []
            for n, body in enumerate(_card_bodies("agensi.html"), 1):
                heading = re.search(r"<h3[^>]*>(.*?)</h3>", body, re.S)
                hrefs = re.findall(r'href="([^"]+)"', body)
                item_url = next((h for h in hrefs if "agensi.io/" in h), hrefs[0] if hrefs else None)
                if not heading or not item_url:
                    warn.append(f"agensi.html card {n}: missing name or url")
                    continue
                app = {"@type": "SoftwareApplication", "name": _plain(heading.group(1)),
                       "url": item_url, "applicationCategory": "DeveloperApplication",
                       "publisher": {"@id": f"{SITE}/#org"}}
                if re.search(r"Free skill", body):
                    app["isAccessibleForFree"] = True
                    app["offers"] = {"@type": "Offer", "url": item_url, "price": "0", "priceCurrency": "USD"}
                items.append({"@type": "ListItem", "position": n, "item": app})
            expected = int(values["agensi_skills"])
            if len(items) != expected:
                warn.append(f"agensi.html JSON-LD listed {len(items)} skills, page has {expected}")
            return {"@context": ctx, "@graph": [org, {"@type": "CollectionPage", "url": url, "name": "Agensi skills",
                    "description": desc, "mainEntity": {"@type": "ItemList", "numberOfItems": len(items), "itemListElement": items}}]}
        if p == "whats-new/index.html":
            return {"@context": ctx, "@graph": [org, {"@type": "CollectionPage", "url": url, "name": "What's New",
                    "description": desc, "isPartOf": {"@id": f"{SITE}/#site"}}]}
        if p == "digest/index.html":
            return {"@context": ctx, "@graph": [org, {"@type": "Blog", "url": url, "name": "Panda Federation weekly digest",
                    "description": desc, "publisher": {"@id": f"{SITE}/#org"},
                    "datePublished": min((i["date"] for i in issues), default=None) or "2026-11-12",
                    "dateModified": max((i.get("modified", i["date"]) for i in issues), default=None) or "2026-11-12",
                    "blogPost": [{"@type": ["Article", "BlogPosting"], "headline": f"Digest #{i['number']}: {i.get('title', '')}",
                                  "datePublished": i["date"], "dateModified": i.get("modified", i["date"]), "url": f"{SITE}/digest/{i['slug']}/"} for i in issues]}]}
        m = re.match(r"digest/(\d{3}-\d{4}-\d{2}-\d{2})/index\.html$", p)
        if m:
            i = next((x for x in issues if x["slug"] == m.group(1)), None)
            if i:
                return {"@context": ctx, "@graph": [org, {"@type": ["Article", "BlogPosting"], "url": url,
                        "headline": f"Digest #{i['number']}: {i.get('title', '')}", "description": i["lede"],
                        "image": f"{SITE}/assets/og.png",
                        "datePublished": i["date"], "dateModified": i.get("modified", i["date"]),
                        "author": {"@id": f"{SITE}/#org"}, "publisher": {"@id": f"{SITE}/#org"},
                        "isPartOf": {"@type": "Blog", "url": f"{SITE}/digest/"}}]}
        POLICY_PAGES = {
            "contact.html": ("ContactPage", "Contact"),
            "refunds.html": ("WebPage", "Refunds"),
            "payments-and-taxes/index.html": ("WebPage", "Payments and taxes"),
            "privacy.html": ("WebPage", "Privacy"),
            "terms.html": ("WebPage", "Terms"),
            "pricing.html": ("WebPage", "Pricing"),
            "faq/index.html": ("FAQPage", "Panda Federation F.A.Q. and site directory"),
        }
        if p in POLICY_PAGES:
            typ, name = POLICY_PAGES[p]
            node = {
                "@type": typ, "url": url, "name": name, "description": desc,
                "isPartOf": {"@id": f"{SITE}/#site"}, "about": {"@id": f"{SITE}/#org"},
            }
            if p == "privacy.html":
                updated = re.search(r'<time datetime="(\d{4}-\d{2}-\d{2})"', read(p))
                if updated:
                    node["dateModified"] = updated.group(1)
            return {"@context": ctx, "@graph": [org, node]}
        # Automatic catalog fallback: any page with visible article.card
        # elements (books, services, and any future catalog) gets an ItemList
        # built from those cards. Do not invent urls or prices.
        cards = _card_bodies(p)
        if cards:
            h1 = re.search(r"<h1[^>]*>(.*?)</h1>", read(p), re.S)
            name = _plain(h1.group(1)) if h1 else p
            items = []
            for n, body in enumerate(cards, 1):
                heading = re.search(r"<h[23][^>]*>(.*?)</h[23]>", body, re.S)
                if not heading:
                    warn.append(f"{p} card {n}: missing heading")
                    continue
                lede = re.search(r"<p>(.*?)</p>", body, re.S)
                hrefs = re.findall(r'href="([^"]+)"', body)
                item_url = _abs_url(hrefs[0], p) if hrefs else None
                typ = "SoftwareApplication" if item_url and _is_tool_url(item_url) else (
                    "WebPage" if item_url else "Thing"
                )
                entry = {"@type": typ, "name": _plain(heading.group(1))}
                if item_url:
                    entry["url"] = item_url
                if typ == "SoftwareApplication":
                    entry["applicationCategory"] = "DeveloperApplication"
                    entry["publisher"] = {"@id": f"{SITE}/#org"}
                if lede:
                    entry["description"] = _plain(lede.group(1))
                items.append({"@type": "ListItem", "position": n, "item": entry})
            if items:
                return {"@context": ctx, "@graph": [org, {
                    "@type": "CollectionPage", "url": url, "name": name,
                    "description": desc,
                    "mainEntity": {
                        "@type": "ItemList", "name": name,
                        "numberOfItems": len(items), "itemListElement": items,
                    },
                }]}
        return {"@context": ctx, **org}

    pages = sorted(
        p for p in glob.glob("**/*.html", recursive=True)
        if not p.startswith(SKIP) and not re.fullmatch(r"naver[0-9a-f]+\.html", os.path.basename(p))
    )
    for p in pages:
        s = read(p)
        if 'http-equiv="refresh"' in s or "</head>" not in s:
            continue
        def _breadcrumb(path, html_src):
            if path == "index.html":
                return None
            url = f"{SITE}/" + (path[:-len("index.html")] if path.endswith("index.html") else path)
            title_m = re.search(r"<title>(.*?)</title>", html_src, re.S)
            label = _plain(title_m.group(1)).split("·")[0].strip() if title_m else path
            crumbs = [{"@type": "ListItem", "position": 1, "name": "Home", "item": f"{SITE}/"}]
            if re.match(r"digest/\d{3}-", path):
                crumbs.append({"@type": "ListItem", "position": 2, "name": "Weekly Digest", "item": f"{SITE}/digest/"})
                crumbs.append({"@type": "ListItem", "position": 3, "name": label, "item": url})
            else:
                crumbs.append({"@type": "ListItem", "position": 2, "name": label, "item": url})
            return {"@type": "BreadcrumbList", "itemListElement": crumbs}

        def _faq_node(path, html_src):
            faq_sec = re.search(r'<section[^>]*class="[^"]*faq[^"]*"[^>]*>(.*?)</section>', html_src, re.S)
            if not faq_sec:
                return None
            qa = []
            for m_item in re.finditer(r'<details[^>]*>\s*<summary>(.*?)</summary>(.*?)</details>', faq_sec.group(1), re.S):
                q_txt = _plain(m_item.group(1))
                a_txt = _plain(m_item.group(2))
                if q_txt and a_txt:
                    qa.append({"@type": "Question", "name": q_txt, "acceptedAnswer": {"@type": "Answer", "text": a_txt}})
            if not qa:
                return None
            url = f"{SITE}/" + (path[:-len("index.html")] if path.endswith("index.html") else path)
            return {"@type": "FAQPage", "url": url, "mainEntity": qa}

        if p in OWN_LD:
            # Hand-written JSON-LD stays as written; only link its author and
            # publisher to the sitewide Organization node (same name and url).
            def _node_types(node):
                t = node.get("@type")
                if isinstance(t, list):
                    return set(t)
                return {t} if t else set()

            def _link_org(node):
                for key in ("author", "publisher"):
                    v = node.get(key)
                    if isinstance(v, dict) and v.get("@type") == "Organization" and v.get("url") == f"{SITE}/":
                        v["@id"] = f"{SITE}/#org"
                if "SoftwareApplication" in _node_types(node) and "publisher" not in node:
                    node["publisher"] = {"@id": f"{SITE}/#org"}

            def fix(m):
                d = json.loads(m.group(1))

                def _business_details(node):
                    if isinstance(node, dict):
                        if node.get("@type") == "Organization" and node.get("name") == "Panda Federation" and node.get("url") == f"{SITE}/":
                            for key in ("legalName", "foundingDate", "telephone", "address"):
                                node[key] = json.loads(json.dumps(org[key]))
                        for value in list(node.values()):
                            _business_details(value)
                    elif isinstance(node, list):
                        for value in node:
                            _business_details(value)

                _business_details(d)
                nodes = d.get("@graph", [d])
                for node in nodes:
                    _link_org(node)
                if p == "quiet-file-team-mcp/index.html":
                    q = next((x for x in servers if x["id"] == "quiet-file-team-mcp"), {})
                    target = next((n for n in nodes if "SoftwareApplication" in _node_types(n)), d)
                    if q.get("pypi_version"):
                        target["softwareVersion"] = q["pypi_version"]
                        target["downloadUrl"] = q["pypi"]
                    target["sameAs"] = [u for u in (q.get("pypi"), q.get("registry")) if u]
                if "@graph" in d:
                    bc = _breadcrumb(p, s)
                    if bc and not any("BreadcrumbList" in _node_types(n) for n in d["@graph"]):
                        d["@graph"].append(bc)
                    faq = _faq_node(p, s)
                    if faq and not any("FAQPage" in _node_types(n) for n in d["@graph"]):
                        d["@graph"].append(faq)
                ind = 1 if re.match(r'\{\n "', m.group(1)) else 2  # keep the page's own indent
                return '<script type="application/ld+json">\n' + json.dumps(d, indent=ind, ensure_ascii=False) + "\n</script>"
            s2 = re.sub(r'<script type="application/ld\+json">\s*(.*?)\s*</script>', fix, s, count=1, flags=re.S)
        else:
            ld_obj = page_ld(p)
            if isinstance(ld_obj, dict) and "@graph" in ld_obj:
                bc = _breadcrumb(p, s)
                if bc:
                    ld_obj["@graph"].append(bc)
                faq = _faq_node(p, s)
                existing = next((n for n in ld_obj["@graph"] if n.get("@type") == "FAQPage"), None)
                if faq and existing is not None:
                    existing.setdefault("mainEntity", faq["mainEntity"])
                elif faq:
                    ld_obj["@graph"].append(faq)
            s2 = LD_RE.sub("", s)
            s2 = s2.replace("</head>", _ld(ld_obj) + "\n</head>", 1)
        if write(p, s2):
            changed.append(p)

    # ---------- canonical check: one non-www canonical per indexable page, matching its own URL
    for p in pages:
        h = read(p)
        if p == "404.html" or 'http-equiv="refresh"' in h:
            continue
        want = f"{SITE}/" + (p[:-len("index.html")] if p.endswith("index.html") else p)
        got = re.findall(r'<link rel="canonical" href="([^"]*)"', h)
        if got != [want]:
            warn.append(f"canonical on {p}: {got} (expected {want})")

    # Every indexable page is listed in llms.txt. Pages without a curated
    # entry are appended automatically from their own title and description.
    llms = read("llms.txt")
    extra = []
    for p in pages:
        h = read(p)
        if p == "404.html" or 'http-equiv="refresh"' in h:
            continue
        if re.search(r'<meta\s+name=["\']robots["\'][^>]*noindex', h, re.I):
            continue
        u = f"{SITE}/" + (p[:-len("index.html")] if p.endswith("index.html") else p)
        if u not in llms:
            tm = re.search(r"<title[^>]*>(.*?)</title>", h, re.S | re.I)
            label = _text(tm.group(1)) if tm else u
            desc = _meta_desc(read, p)
            mirror = _md_path(p)
            extra.append(f"- [{label}]({u}): {desc} (markdown: {SITE}/{mirror})")
    if extra:
        llms = llms.rstrip() + "\n\n## More pages\n\n" + "\n".join(extra) + "\n"
        if write("llms.txt", llms):
            changed.append("llms.txt")

    mirror_dates = _git_lastmods(sorted({
        f"{SITE}/" + (p[:-len("index.html")] if p.endswith("index.html") else p)
        for p in pages if p != "404.html" and 'http-equiv="refresh"' not in read(p)
    }))
    md_changed = write_markdown_mirrors(read, write, warn, pages, dates=mirror_dates)
    remote = remote_mcp_data(get, read, warn) if (
        values.get(f"registry:{REMOTE_MCP_ID}")
        or not any(k.startswith("registry:") for k in values)) else None
    catalog_json = build_ai_catalog(values, servers, remote)
    if write(".well-known/ai-catalog.json", json.dumps(catalog_json, indent=2, ensure_ascii=False) + "\n"):
        md_changed.append(".well-known/ai-catalog.json")
    if write(".well-known/ard.json", json.dumps(build_ard_manifest(catalog_json, servers), indent=2,
                                                 ensure_ascii=False) + "\n"):
        md_changed.append(".well-known/ard.json")

    # ---------- sitemap (last step, so it sees pages built by earlier modules)
    urls = []
    for p in pages:
        if p == "404.html" or 'http-equiv="refresh"' in read(p):
            continue
        urls.append(f"{SITE}/" + (p[:-len("index.html")] if p.endswith("index.html") else p))
    # Keep sitemap.xml HTML-only for clean search indexing.
    # Machine-readable files (llms.txt, llms-full.txt, feed.xml, pricing.md,
    # webmcp-catalog.json, .well-known/*, and *.md mirrors) remain live and
    # discoverable via robots.txt, HTML <link> tags, and llms.txt.
    urls = sorted(set(urls), key=lambda u: (u.count("/"), u))
    lastmods = mirror_dates if set(urls) <= set(mirror_dates) or not mirror_dates else _git_lastmods(urls)
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    sm += [f"  <url><loc>{u}</loc><lastmod>{lastmods[u]}</lastmod></url>" if lastmods.get(u)
           else f"  <url><loc>{u}</loc></url>" for u in urls]
    sm.append("</urlset>\n")
    if write("sitemap.xml", "\n".join(sm)):
        changed.append("sitemap.xml")
    changed += md_changed

    # ---------- final head pass (after pricing.html is regenerated above):
    # complete Open Graph image tags and article published/modified meta.
    import chrome
    for p in pages:
        s = read(p)
        s2 = chrome.finish_head(p, s)
        if p == "404.html" or 'http-equiv="refresh"' not in s2:
            s2 = chrome.ensure_webmcp(p, s2)
        s2 = csp.apply(s2)
        if write(p, s2):
            changed.append(p)
    return changed


SHOP = "https://shop.pandafederation.com/"
CARD_RE = re.compile(r'(<article class="card"[^>]*>)(.*?)(</article>)', re.S)


def _shop_line(get, warn):
    """Honest shop inventory sentence from the public product feed."""
    try:
        data = get("https://shop.pandafederation.com/feeds/products.json")
        n = len(data.get("items") or [])
    except Exception as e:  # noqa: BLE001
        warn.append(f"shop feed lookup failed: {e}")
        return (
            f"Panda Federation Shop (cables, racks, and lab gear): {SHOP} — "
            "see that site for current inventory and item prices."
        )
    if n == 0:
        return (
            f"Panda Federation Shop (cables, racks, and lab gear): {SHOP} — "
            "no products listed in the shop feed when this site built. "
            "Item prices, when listed, appear on that site."
        )
    return (
        f"Panda Federation Shop (cables, racks, and lab gear): {SHOP} — "
        f"{n} item{'s' if n != 1 else ''} in the shop feed when this site built. "
        "Item prices appear on that site."
    )


def _rate_sentence(rate):
    if rate == "free":
        return "Free on the Apify Store."
    return f"List rate: {rate}. The Apify Store page is authoritative."


def inject_apify_prices(html, actors, warn):
    """Add a visible list-rate line to each Actor card, matching JSON-LD/llms.txt."""
    rates = {a["name"]: pricing(a)[1] for a in actors}
    price_lines = {}

    def one(m):
        body = m.group(2)
        slugs = re.findall(rf"apify\.com/{OWNER}/([a-z0-9-]+)", body)
        slug = slugs[0] if slugs else None
        if not slug:
            return m.group(0)
        rate = rates.get(slug)
        if rate is None:
            warn.append(f"apify card {slug}: no live pricing")
            text = "Live price is on the Apify Store listing."
        else:
            text = _rate_sentence(rate)
        price_lines[slug] = text
        body = re.sub(r'\n?<p class="price" data-gen="apify-price:[^"]+">.*?</p>', "", body)
        body2, n = re.subn(
            r"(<h3>.*?</h3>\s*<p>.*?</p>)",
            rf'\1\n<p class="price" data-gen="apify-price:{slug}">{H.escape(text)}</p>',
            body,
            count=1,
            flags=re.S,
        )
        if n != 1:
            warn.append(f"apify card {slug}: could not insert price line")
            return m.group(0)
        return m.group(1) + body2 + m.group(3)

    return CARD_RE.sub(one, html), price_lines


def build_pricing_md(actors, fam, servers, values, shop_line, price_lines):
    today = _az_today()
    lines = [
        "# Pricing — Panda Federation tools",
        "",
        "> Apify list rates rebuilt from the Apify Store API when this site builds "
        f"({today}). The same sentences appear on the Apify tool cards at "
        f"{SITE}/apify.html. The Store page is authoritative. For tiered events, "
        "the list rate is the Apify free-plan tier; paid Apify plans pay less. "
        "Every run also has Apify's small Actor-start event.",
        "",
        "## Apify Actors",
        "",
    ]
    by = {}
    for a in actors:
        by.setdefault(fam.get(a["name"]), []).append(a)
    for key, label in FAMILY + [(None, "Other")]:
        if not by.get(key):
            continue
        lines.append(f"### {label}")
        lines.append("")
        for a in sorted(by[key], key=lambda x: x["title"].lower()):
            _, rate = pricing(a)
            sentence = price_lines.get(a["name"]) or (_rate_sentence(rate) if rate else "Live price is on the Apify Store listing.")
            lines.append(f"- [{a['title']}](https://apify.com/{OWNER}/{a['name']}): {sentence}")
        lines.append("")
    lines += [
        "## MCP servers",
        "",
        "Installing a Panda Federation MCP server from PyPI is free. The four focused "
        "domain servers call our Apify Actors, so they need your own `APIFY_TOKEN`; "
        "runs bill to your Apify account at the Actor rates above. Quiet File Team MCP "
        "is free, offline, and needs no token.",
        "",
    ]
    for s in servers:
        need = s.get("install", {}).get("requires") or []
        extra = " Needs " + ", ".join(f"`{x}`" for x in need) + "." if need else " No token needed."
        lines.append(f"- {s['name']}: install with `{s['install']['uvx']}`.{extra} {s.get('homepage') or s.get('repo')}")
    lines += [
        "",
        "## Other listings",
        "",
        "Fiverr, Upwork and Agensi package prices stay on those listings. This file does not repeat them.",
        f"- Services: {SITE}/services.html",
        f"- Agensi skills: {SITE}/agensi.html",
        "",
        "## Hardware shop",
        "",
        shop_line,
        "",
    ]
    return "\n".join(lines)


def _md_path(page):
    if os.path.basename(page) == "index.html":
        return os.path.join(os.path.dirname(page), "index.md") if os.path.dirname(page) else "index.md"
    if page.endswith(".html"):
        return page[:-5] + ".md"
    return page + ".md"


class _MD(HTMLParser):
    """Best-effort HTML-to-Markdown of visible page content only."""

    SKIP = {"script", "style", "nav", "footer", "noscript", "form"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out = []
        self.skip = 0
        self.href = None
        self.li = 0
        self.heading = None

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self.skip += 1
            return
        if self.skip:
            return
        attrs = dict(attrs)
        if tag in ("h1", "h2", "h3", "h4"):
            self.heading = "#" * int(tag[1])
            self.out.append(f"\n\n{self.heading} ")
        elif tag == "p":
            self.out.append("\n\n")
        elif tag == "br":
            self.out.append("  \n")
        elif tag == "li":
            self.out.append("\n- ")
            self.li += 1
        elif tag == "a":
            self.href = attrs.get("href")
            self.out.append("[")
        elif tag == "code":
            self.out.append("`")
        elif tag in ("strong", "b"):
            self.out.append("**")
        elif tag in ("em", "i"):
            self.out.append("*")
        elif tag == "pre":
            self.out.append("\n\n```\n")
        elif tag == "table":
            self.out.append("\n\n")
        elif tag == "caption":
            self.out.append("\n")
        elif tag == "tr":
            self.table_cells = 0
            self.out.append("\n- ")
        elif tag in ("td", "th"):
            if getattr(self, "table_cells", 0):
                self.out.append(" | ")
            self.table_cells = getattr(self, "table_cells", 0) + 1
        elif tag in ("summary", "legend", "dt", "dd"):
            self.out.append("\n")

    def handle_endtag(self, tag):
        if tag in self.SKIP:
            self.skip = max(0, self.skip - 1)
            return
        if self.skip:
            return
        if tag in ("h1", "h2", "h3", "h4"):
            self.heading = None
            self.out.append("\n")
        elif tag == "a":
            href = self.href or ""
            self.out.append(f"]({href})" if href else "]")
            self.href = None
        elif tag == "code":
            self.out.append("`")
        elif tag in ("strong", "b"):
            self.out.append("**")
        elif tag in ("em", "i"):
            self.out.append("*")
        elif tag == "pre":
            self.out.append("\n```\n")
        elif tag == "table":
            self.out.append("\n")
        elif tag in ("ul", "ol", "p"):
            self.out.append("\n")

    def handle_data(self, data):
        if self.skip:
            return
        text = re.sub(r"[ \t]+", " ", data)
        if not text.strip() and "\n" in text:
            return
        self.out.append(text)


def html_to_markdown(raw, url, title):
    s = re.sub(r"<script\b.*?</script>", "", raw, flags=re.S | re.I)
    s = re.sub(r"<style\b.*?</style>", "", s, flags=re.S | re.I)
    body_m = re.search(r"<body\b[^>]*>(.*?)</body>", s, re.S | re.I)
    body = body_m.group(1) if body_m else s
    # Keep the hero (it sits outside <main> on the homepage) and the main column.
    body = re.sub(r"<header\b.*?</header>", "", body, flags=re.S | re.I)
    body = re.sub(r"<footer\b.*?</footer>", "", body, flags=re.S | re.I)
    body = re.sub(r"<canvas\b.*?</canvas>", "", body, flags=re.S | re.I)
    body = re.sub(r'<a class="skip".*?</a>', "", body, flags=re.S | re.I)
    parser = _MD()
    try:
        parser.feed(body)
        parser.close()
    except Exception:  # noqa: BLE001
        text = _text(body)
        return f"# {title}\n\nSource: {url}\n\n{text}\n"
    md = "".join(parser.out)
    md = re.sub(r"\n{3,}", "\n\n", md).strip()
    return f"# {title}\n\nSource: {url}\n\n{md}\n"


_MD_LINK = re.compile(r'\]\(([^)\s]+)((?:\s+"[^"]*")?)\)')


def absolutize_md_links(md, page_url):
    """Resolve relative Markdown link targets against the page they came from.

    llms-full.txt lives at the site root, so relative links copied from inner
    pages (for example ../tools/ or grants-data.json) would otherwise point at
    root-level paths that do not exist.
    """
    def repl(m):
        href = m.group(1)
        if href.startswith("#") or re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*:", href):
            return m.group(0)
        return "](" + urljoin(page_url, href) + m.group(2) + ")"
    return _MD_LINK.sub(repl, md)


def write_markdown_mirrors(read, write, warn, pages, dates=None):
    changed = []
    parts = ["# Panda Federation — full page markdown", "",
             "Plain-text versions of the public pages, generated from the same HTML people see. "
             f"Index: {SITE}/llms.txt. Pricing: {SITE}/pricing.md.", ""]
    for p in pages:
        if p == "404.html" or "http-equiv=\"refresh\"" in read(p):
            continue
        raw = read(p)
        title_m = re.search(r"<title[^>]*>(.*?)</title>", raw, re.S | re.I)
        title = _text(title_m.group(1)) if title_m else p
        url = f"{SITE}/" + (p[:-len("index.html")] if p.endswith("index.html") else p)
        md = html_to_markdown(raw, url, title)
        dest = _md_path(p)
        if write(dest, md):
            changed.append(dest)
        full_md = absolutize_md_links(md, url)
        modified = dates.get(url) if dates else None
        if modified:
            source_line = f"Source: {url}\n"
            if source_line in full_md:
                full_md = full_md.replace(source_line, source_line + f"Last modified: {modified}\n", 1)
        parts.append(full_md)
        parts.append("\n---\n")
    if write("llms-full.txt", "\n".join(parts).rstrip() + "\n"):
        changed.append("llms-full.txt")
    return changed


def _url_to_file(u):
    path = u[len(SITE) + 1:] if u.startswith(SITE + "/") else u
    if path == "" or path.endswith("/"):
        path += "index.html"
    return path


AZ = timezone(timedelta(hours=-7))  # America/Phoenix, no daylight saving

# Build stamps that change every day even when the page content did not.
# A change that only touches these dates is not a real edit for lastmod.
_STAMP_RES = (
    re.compile(r"(when this site builds \()\d{4}-\d{2}-\d{2}(\))"),
    re.compile(r"(Rebuilt )\d{4}-\d{2}-\d{2}( \(Arizona time\))"),
)


def _az_today() -> str:
    return datetime.now(AZ).date().isoformat()


def _strip_stamps(text: str) -> str:
    for rx in _STAMP_RES:
        text = rx.sub(r"\1DATE\2", text)
    return text


def _az_date(iso: str) -> str:
    return datetime.fromisoformat(iso).astimezone(AZ).date().isoformat()


def _real_change_date(path: str) -> str | None:
    """Arizona date of the newest commit that changed this file beyond the
    daily build stamps. None if it cannot be determined."""
    import subprocess
    log = subprocess.run(["git", "log", "--format=%H %cI", "--", path],
                         capture_output=True, text=True).stdout.split("\n")
    entries = [line.split(" ", 1) for line in log if line.strip()]
    if not entries:
        return None
    for i, (sha, iso) in enumerate(entries):
        new = subprocess.run(["git", "show", f"{sha}:{path}"], capture_output=True).stdout
        if i + 1 < len(entries):
            old_sha = entries[i + 1][0]
            prev = subprocess.run(["git", "show", f"{old_sha}:{path}"], capture_output=True)
            old = prev.stdout if prev.returncode == 0 else b""
        else:
            old = b""  # file created in this commit
        if _strip_stamps(new.decode("utf-8", "replace")) != _strip_stamps(old.decode("utf-8", "replace")):
            return _az_date(iso)
    # Only stamp changes in history: fall back to the oldest commit's date.
    return _az_date(entries[-1][1])


def _git_lastmods(urls):
    """lastmod for each sitemap URL, as an Arizona (UTC-7) date.

    - Unchanged file: date of the last commit that changed its content,
      ignoring daily "rebuilt on" build stamps.
    - File changed in this build (uncommitted) beyond those stamps: today in Arizona.
    - File changed in this build only by a stamp: same as unchanged.
    Returns {} when git history is unavailable, so no lastmod is guessed."""
    import subprocess
    try:
        dirty = subprocess.run(["git", "status", "--porcelain", "--untracked-files=all"],
                               capture_output=True, text=True, check=True).stdout
        shallow = subprocess.run(["git", "rev-parse", "--is-shallow-repository"],
                                 capture_output=True, text=True, check=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return {}
    if shallow == "true":
        return {}
    changed = {line[3:].strip().strip('"') for line in dirty.splitlines() if len(line) > 3}
    today = _az_today()
    out = {}
    for u in urls:
        f = _url_to_file(u)
        if not os.path.exists(f):
            continue
        if f in changed:
            head = subprocess.run(["git", "show", f"HEAD:{f}"], capture_output=True)
            if head.returncode != 0:
                out[u] = today  # new file
                continue
            with open(f, encoding="utf-8", errors="replace") as fh:
                now = fh.read()
            if _strip_stamps(now) != _strip_stamps(head.stdout.decode("utf-8", "replace")):
                out[u] = today
                continue
        d = _real_change_date(f)
        if d:
            out[u] = d
    return out


REMOTE_MCP_ID = "panda-public-mcp"
REMOTE_MCP_ENDPOINT = "https://mcp.pandafederation.com/mcp"

# Last verified snapshot, used only when the live server and previous catalog
# are both unavailable. Normal builds read the live server.
REMOTE_MCP_FALLBACK = {
    "version": "0.2.8",
    "tools": [
        {
            "name": "check_citation",
            "description": "Verify an academic DOI or paper title against official Crossref and OpenAlex APIs to detect AI-hallucinated, miscited, or retracted references."
        },
        {
            "name": "search_federal_grants",
            "description": "Search open US federal grant opportunities from the official Grants.gov API."
        },
        {
            "name": "search_federal_register",
            "description": "Search official US Federal Register rules, proposed rules, and agency notices (FederalRegister.gov API)."
        },
        {
            "name": "search_academic_papers",
            "description": "Search peer-reviewed academic papers and open-access research via the official Crossref API, returning DOIs, authors, publication year, citation counts, and retraction flags."
        },
        {
            "name": "audit_email_security",
            "description": "Audit a domain's SPF, DMARC, MX, and common DKIM DNS records using Cloudflare DNS-over-HTTPS, returning an A-F grade and plain-English fixes."
        },
        {
            "name": "scan_hidden_ai_instructions",
            "description": "Scan pasted HTML or plain text for hidden AI prompt-injection tricks: zero-width characters, Unicode tag characters, CSS-hidden text, HTML comments, and override phrases."
        },
        {
            "name": "search_us_product_recalls",
            "description": "Search official US CPSC consumer product recalls (saferproducts.gov) by keyword."
        },
        {
            "name": "decode_vin_recalls",
            "description": "Decode a 17-character US VIN using official NHTSA vPIC API and fetch open safety recalls from NHTSA Recalls API."
        },
        {
            "name": "search_usgs_earthquakes",
            "description": "Query recent earthquakes from the official USGS Earthquake Hazards GeoJSON API with stable event IDs, updated timestamps, coordinates, depth, and automatic/reviewed status for agent monitoring and deduplication."
        }
    ]
}


def remote_mcp_data(get, read, warn):
    """Version and tool list of the hosted server, read live; keep the last good copy on failure."""
    import time
    import urllib.error
    import urllib.request

    try:
        health1 = get("https://mcp.pandafederation.com/health")
        meta = get("https://mcp.pandafederation.com/metadata.json")
        body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}}).encode()
        for attempt in range(3):
            req = urllib.request.Request(REMOTE_MCP_ENDPOINT, data=body, headers={
                "User-Agent": "pandafederation-site-build",
                "Content-Type": "application/json",
                "Accept": "application/json, text/event-stream",
            })
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    raw = r.read().decode("utf-8")
                break
            except urllib.error.HTTPError as e:
                if e.code not in (500, 502, 503, 504) or attempt == 2:
                    raise
            except urllib.error.URLError:
                if attempt == 2:
                    raise
            time.sleep(2 ** attempt)
        if raw.lstrip().startswith(("event:", "data:")):
            raw = next(line[5:].strip() for line in raw.splitlines() if line.startswith("data:"))
        result = json.loads(raw)["result"]
        health2 = get("https://mcp.pandafederation.com/health")
        version = health1["server"]["version"]
        tools = [{"name": t["name"], "description": t["description"]} for t in result["tools"]]
        if (not health1.get("ok") or not health2.get("ok") or not version
                or health2["server"]["version"] != version or meta.get("version") != version):
            raise ValueError("live version responses disagree or server is unhealthy")
        if (not tools or result.get("nextCursor") or len(tools) != meta.get("tool_count")
                or len({t["name"] for t in tools}) != len(tools)
                or any(not t["name"] or not t["description"] for t in tools)):
            raise ValueError("live tool list is incomplete")
        if (meta.get("endpoint") != REMOTE_MCP_ENDPOINT or meta.get("transport") != "streamable-http"
                or meta.get("auth") != "none"):
            raise ValueError("live endpoint, transport or authentication changed")
        return {"version": version, "tools": tools}
    except Exception as e:  # noqa: BLE001
        warn.append(f"remote MCP catalog lookup failed ({type(e).__name__}: {e}); keeping last known data")
    try:
        previous = json.loads(read(".well-known/ai-catalog.json"))
        for e in previous.get("entries", []):
            if e.get("identifier") == f"urn:air:pandafederation.com:mcp:{REMOTE_MCP_ID}":
                old_tools = e["extensions"]["com.pandafederation.artifact"]["tools"]
                if e.get("version") and old_tools:
                    return {"version": e["version"], "tools": old_tools}
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return REMOTE_MCP_FALLBACK


def build_ai_catalog(values, servers, remote=None):
    # AI Catalog (https://ai-catalog.io/spec/, v0.9 release candidate) fields: specVersion, host
    # and entries. Each entry (local stdio servers and the hosted remote server)
    # points to the server's record on the Official MCP Registry.
    # The older top-level fields stay for existing readers (spec: unrecognized
    # members are allowed and must be ignored).
    entries = []
    for s in servers:
        if not values.get(f"registry:{s['id']}"):
            continue
        entries.append({
            "identifier": f"urn:air:pandafederation.com:mcp:{s['id']}",
            "displayName": s["name"],
            "type": "application/json",
            "url": f"https://registry.modelcontextprotocol.io/v0/servers/io.github.{OWNER}%2F{s['id']}/versions/latest",
            "description": s["description"],
            "tags": ["mcp", "local", "stdio"],
            "publisher": {"identifier": "pandafederation.com", "displayName": "Panda Federation",
                          "identityType": "dns"},
            "extensions": {"com.pandafederation.artifact": {
                "format": "Official MCP Registry server entry (server.json inside)",
                "install": s["install"]["uvx"],
                "homepage": s.get("homepage") or s.get("repo"),
            }},
        })
    if remote is not None and not any(
            e["identifier"] == f"urn:air:pandafederation.com:mcp:{REMOTE_MCP_ID}" for e in entries):
        entries.append({
            "identifier": f"urn:air:pandafederation.com:mcp:{REMOTE_MCP_ID}",
            "displayName": "Panda Federation Public Remote MCP",
            "type": "application/json",
            "url": f"https://registry.modelcontextprotocol.io/v0/servers/io.github.{OWNER}%2F{REMOTE_MCP_ID}/versions/latest",
            "description": (f"Free, public, read-only remote MCP server with {len(remote['tools'])} public-data tools: "
                            "citation checks, academic papers, federal grants, Federal Register, email DNS security, "
                            "hidden AI instructions, product recalls, VIN recalls, and USGS earthquakes. "
                            "Streamable HTTP, no auth."),
            "version": remote["version"],
            "tags": ["mcp", "remote", "streamable-http"],
            "publisher": {"identifier": "pandafederation.com", "displayName": "Panda Federation",
                          "identityType": "dns"},
            "extensions": {"com.pandafederation.artifact": {
                "format": "Official MCP Registry server entry (server.json inside)",
                "install": f"claude mcp add --transport http panda-public-mcp {REMOTE_MCP_ENDPOINT}",
                "homepage": f"{SITE}/mcp/remote/",
                "endpoint": REMOTE_MCP_ENDPOINT,
                "transport": "streamable-http",
                "auth": "none",
                "repository": f"https://github.com/{OWNER}/panda-public-mcp",
                "tools": remote["tools"],
            }},
        })
    return {
        # AI Catalog v0.9 is the current release candidate; the spec says
        # implementations use "0.9" until the final v1.0 is published.
        "specVersion": "0.9",
        "host": {"displayName": "Panda Federation", "identifier": "pandafederation.com",
                 "documentationUrl": f"{SITE}/llms.txt"},
        "entries": entries,
        "name": "Panda Federation",
        "description": "Official public-data tools for AI agents: MCP servers, Apify Actors, and local kits.",
        "url": f"{SITE}/",
        "llms_txt": f"{SITE}/llms.txt",
        "llms_full": f"{SITE}/llms-full.txt",
        "pricing": f"{SITE}/pricing.md",
        "sitemap": f"{SITE}/sitemap.xml",
        "webmcp": f"{SITE}/.well-known/webmcp.json",
        "catalog": f"{SITE}/webmcp-catalog.json",
        "shop": SHOP,
        "resources": [
            {"type": "llms.txt", "url": f"{SITE}/llms.txt"},
            {"type": "llms-full.txt", "url": f"{SITE}/llms-full.txt"},
            {"type": "pricing", "url": f"{SITE}/pricing.md"},
            {"type": "sitemap", "url": f"{SITE}/sitemap.xml"},
            {"type": "webmcp", "url": f"{SITE}/.well-known/webmcp.json"},
            {"type": "webmcp-catalog", "url": f"{SITE}/webmcp-catalog.json"},
            {"type": "mcp-registry-search",
             "url": f"https://registry.modelcontextprotocol.io/v0/servers?search=io.github.{OWNER}"},
            {"type": "shop", "url": SHOP, "note": "Hardware shop; inventory is on that site."},
            {"type": "contact", "url": f"{SITE}/contact.html", "email": "support@pandafederation.com"},
            {"type": "refunds", "url": f"{SITE}/refunds.html"},
            {"type": "privacy", "url": f"{SITE}/privacy.html"},
            {"type": "terms", "url": f"{SITE}/terms.html"},
        ] + [
            {"type": "mcp-server", "name": s["name"], "install": s["install"]["uvx"],
             "url": s.get("homepage") or s.get("repo")}
            for s in servers
        ] + ([
            {"type": "mcp-server", "name": "Panda Federation Public Remote MCP",
             "endpoint": REMOTE_MCP_ENDPOINT, "transport": "streamable-http", "auth": "none",
             "url": f"{SITE}/mcp/remote/"}
        ] if remote is not None and not any(s["id"] == REMOTE_MCP_ID for s in servers) else []),
    }


# Sample questions for ARD search indexes (2-5 per entry, in plain user
# wording). Each one must be something the server's listed tools really do.
ARD_QUERIES = {
    "panda-research-tools": [
        "check whether these references and DOIs are real and not retracted",
        "find peer-reviewed papers on a topic with citation counts",
        "build a PubMed evidence table for a clinical question",
        "format these DOIs as APA citations",
    ],
    "panda-public-funding-tools": [
        "find open federal grants for a small nonprofit",
        "list open SAM.gov bids for my NAICS code",
        "which federal contracts in my industry are ending soon",
        "get annual SEC financials for a US-listed company",
    ],
    "panda-leads-tools": [
        "list new LLCs formed in Florida this week",
        "build a list of healthcare providers from the NPI registry",
        "find trucking companies from FMCSA data",
        "find local businesses of a type in a city",
    ],
    "panda-web-security-tools": [
        "check SPF, DKIM and DMARC for my domains",
        "find broken links on my website",
        "scan a web page for hidden instructions aimed at AI agents",
        "alert me to new Hacker News mentions of my brand",
    ],
    "panda-federation-tools": [
        "install one MCP server with public-data tools for grants, leads, research and web security",
        "find an MCP server for official US public data",
    ],
    "panda-public-mcp": [
        "check a citation or search official US public data without an API key",
        "connect to a free hosted MCP server for grants, recalls and earthquakes",
    ],
    "quiet-file-team-mcp": [
        "explain how several local AI bots can share one computer through files",
        "generate a safe team config for local AI bots",
        "check a Quiet File Team folder layout against the expected layout",
    ],
}


def build_ard_manifest(catalog_json, servers):
    # Agentic Resource Discovery manifest (https://agenticresourcediscovery.org/spec/),
    # published at /.well-known/ard.json. Same entries as the AI Catalog (only
    # servers the Official MCP Registry lists), plus representativeQueries and
    # capabilities (the tool names each server really exposes).
    by_id = {s["id"]: s for s in servers}
    entries = []
    for e in catalog_json.get("entries", []):
        sid = e["identifier"].split(":")[-1]
        s = by_id.get(sid, {})
        ard = {k: e[k] for k in ("identifier", "displayName", "type", "url", "description", "tags") if k in e}
        if sid == REMOTE_MCP_ID:
            art = e["extensions"]["com.pandafederation.artifact"]
            ard["capabilities"] = [t["name"] for t in art["tools"]]
            if ARD_QUERIES.get(sid):
                ard["representativeQueries"] = ARD_QUERIES[sid]
            ard["version"] = e["version"]
            ard["metadata"] = {"publisher": "pandafederation.com", "install": art["install"],
                               "homepage": art["homepage"], "endpoint": art["endpoint"],
                               "transport": art["transport"], "auth": art["auth"]}
            entries.append(ard)
            continue
        caps = [t["name"] for t in s.get("tools", []) if t.get("name")]
        if caps:
            ard["capabilities"] = caps
        if ARD_QUERIES.get(sid):
            ard["representativeQueries"] = ARD_QUERIES[sid]
        if s.get("pypi_version"):
            ard["version"] = s["pypi_version"]
        ard["metadata"] = {
            "publisher": "pandafederation.com",
            "install": (s.get("install") or {}).get("uvx"),
            "homepage": s.get("homepage") or s.get("repo"),
        }
        entries.append(ard)
    return {
        "specVersion": catalog_json.get("specVersion", "0.9"),
        "host": {"displayName": "Panda Federation", "identifier": "pandafederation.com",
                 "documentationUrl": f"{SITE}/llms.txt"},
        "entries": entries,
    }

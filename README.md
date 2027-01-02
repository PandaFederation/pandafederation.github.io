# Panda Federation — official website

This repository is the official public catalog for [Panda Federation](https://pandafederation.com/).

It is a static site hosted on GitHub Pages at the root of the `PandaFederation/pandafederation.github.io` org repo, with custom domain `pandafederation.com` (CNAME file in repo; GitHub Pages custom domain).

## What is on the site

- **Home** — 3D Federation emblem (three.js, with a still-image fallback), plus paths into every catalog tab
- **MCP Servers** — the four focused domain servers, the umbrella package, and Quiet File Team MCP, with verified GitHub, PyPI, Glama, Official MCP Registry, and directory links
- **Apify Tools** — every public Store Actor, with Agensi skills and free/paid edition switch notes where they apply
- **Apps & Repos** — Steel Panda, Watchdog Panda, Manual Remake, Quiet File Team (product page: https://pandafederation.com/quiet-file-team/), Hidden AI Instructions Watch, H.Q., and related modules
- **Services** — public Fiverr gigs, Upwork profile, live Agensi skills, dev.to writing, Product Hunt, X, and LinkedIn
- **What's New** — changelog generated from our releases, with an Atom feed at `/feed.xml`, plus the weekly digest
- **About** — workshop background, plus email contact at support@pandafederation.com
- **Contact, Refunds, Payments and taxes, Privacy, Terms** — support email and policy pages
- **Books** (footer link) — Spiral Saga titles that are in progress; no store links until a book is actually published

Inventory used to build the pages (verified URLs only) lives in this repo as `inventory.json`.

## Generated content

`scripts/build.py` rebuilds the parts of the site that come from live public data, and the
`Rebuild generated site data` workflow runs it on every push to `main` and daily (6:17 AM Arizona time):

- `<span data-gen="...">` markers: Apify Actor count (Apify Store API), focused-server tool counts
  (`panda-federation-tools` `domains.py` on GitHub), PyPI versions, app / skill / server counts
- `whats-new/index.html` and `feed.xml` (Atom): GitHub releases, Official MCP Registry listings,
  new public Apify Actors, and `data/changelog-site.json`
- `digest/`: weekly digest issues from `digest/issues/*.md`; only `status: published` issues are rendered
- `index.html` sample tables from `data/samples.json` (rows from real Actor test runs)
- nav, footer links, the Cloudflare Web Analytics beacon and `sitemap.xml` on every page (`scripts/chrome.py`)
- `scripts/agents.py` (last build step) writes `llms.txt`, `pricing.md`, `llms-full.txt`, Markdown mirrors of each public page, `.well-known/ai-catalog.json`, the JSON-LD on every page (including visible-matching Apify list rates on tool cards), PyPI/Registry fields in the WebMCP catalogs, and `sitemap.xml`. Edit the generator or its sources (`webmcp-catalog.json`, page copy, digest issues), not those outputs. Machine-readable rates must match the visible card text.

**Catalog schema is automatic.** Every catalog page, and any new page that uses `article.card`, gets SoftwareApplication and/or ItemList JSON-LD from the same visible cards (tool-like links become SoftwareApplication; other cards become WebPage or a name-only item — no invented urls or prices). Hand-written JSON-LD on product landings (`quiet-file-team`, `data-broker-removal`) is left in place and only patched with live facts such as the PyPI version. `scripts/check_jsonld.py` runs at the end of `scripts/build.py` and as a step in the Rebuild generated site data workflow (CI and the daily 6:17 AM Arizona build). The check fails the build if JSON-LD does not parse, a required field is missing, a JSON-LD price differs from the visible card, or a catalog page has no schema.

**Agensi skill count is counted from this repo, not pulled live from Agensi.** `agensi_skills` is the number of `Free skill` / `Paid skill` badges on the skill cards in `agensi.html` (`count_cards` in `scripts/build.py`). The build then copies that number into the `data-gen="agensi_skills"` markers and into `llms.txt`, `llms-full.txt`, `services.md` and `index.md`. It never calls Agensi. So when a skill is published or removed on Agensi, add or remove its card in `agensi.html` (keep the `Free skill` / `Paid skill` badge), then push. The next build updates every count on its own. To check by hand: compare the cards on `agensi.html` with the skill links on https://www.agensi.io/creators/panda-federation. On Dec 24, 2026 both showed 39 skills (34 free, 5 paid).

Run locally with `python3 scripts/build.py`. Warnings (for example a public Actor without a card on
`apify.html`) are printed as `WARN:` lines in the workflow log. A failed JSON-LD check exits non-zero and is not committed.

## Weekly free-tool data refresh

Run every `scripts/refresh_*_data.py` script weekly to refresh the official public-data snapshots used by the free tool pages, for example:

```bash
for script in scripts/refresh_*_data.py; do python3 "$script" || echo "Refresh failed: $script"; done
python3 scripts/build.py
```

If a source fails, the refresh scripts keep the existing snapshot. Review any reported failures before committing.

## Local preview

Serve the repo root with any static file server, for example:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080/`. The 3D hero needs a web server (not a `file://` page) so the logo texture can load.

**Listed on:** [![Approved on SaaSHub](https://cdn-b.saashub.com/img/badges/approved-color.png?v=1)](https://www.saashub.com/panda-federation-tools?utm_source=badge&utm_campaign=badge&utm_content=panda-federation-tools&badge_variant=color&badge_kind=approved) [![Listed on Submit AI Tools](https://submitaitools.org/static_submitaitools/images/submitaitools.png)](https://submitaitools.org/pandadad0214-github-io-panda-federation-tools/)

## Demo videos

Demo videos are listed one per line in `data/demo-videos.jsonl`.
`scripts/videos.py` renders the click-to-load player and VideoObject JSON-LD.
To add another video after confirming it is public:

```bash
python3 scripts/videos.py add VIDEO_ID apify.html card-existing-id
python3 scripts/build.py
```

The command fetches the title, description and upload date from YouTube and
rejects videos that are not confirmed public. For a dedicated page, omit the
card ID; use `--before` or `--after` to choose an exact insertion point.
For a video that covers several listing cards, repeat --also-card CARD_ID.
The page gets one VideoObject for that video.

## License

MIT. Logo, crest, and headquarters stills are Panda Federation brand assets.

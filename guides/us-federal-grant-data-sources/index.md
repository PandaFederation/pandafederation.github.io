# US Federal Grant Data Sources Compared · Panda Federation

Source: https://pandafederation.com/guides/us-federal-grant-data-sources/

## Quick summary: why one portal is never enough

**What it is:** A plain-English reference comparing the six primary official public-funding APIs so nonprofits, grant writers, researchers, and GovCon teams know which source answers which question. **Try free right now:** [US Federal Grants & SBIR/STTR Tracker](../../tools/us-federal-grants/) · [Federal Register Explorer](../../tools/federal-register/) · [International Public Tenders (UK/AU/CA)](../../tools/intl-public-tenders/).

## Official public funding sources side by side
**Grants.gov (`api.grants.gov/v1/api/search2`)** — Covers open and forecasted US federal discretionary grant opportunities across 26+ agencies. Free, keyless REST API; updated daily. Does *not* include past award recipients or procurement contracts.**USAspending.gov API** — Covers historical federal contract and grant awards, obligating agencies, recipient organizations, and award ceilings. Best for spotting expiring contracts (recompetes) and seeing which nonprofits or firms an agency already funds.**SAM.gov Contract Opportunities** — Official US federal procurement solicitations, RFPs, sources-sought notices, and awards over $25,000. Requires a free SAM.gov API key for automated pulls.**FederalRegister.gov API (`federalregister.gov/api/v1`)** — Official daily journal of proposed rules, final rules, funding notices, and open public-comment deadlines. Free, keyless JSON API; often reveals upcoming grant priorities weeks before a NOFO posts on Grants.gov.**SBIR.gov & NIH RePORTER / NSF Awards** — Essential for R&D small businesses and universities: SBIR/STTR solicitation topics plus exact past NIH and NSF principal investigators and grant abstracts.**International OCDS Portals (UK Find a Tender, UK Contracts Finder, Australia AusTender, Canada CanadaBuys, EU TED)** — Official open procurement feeds outside the US, normalized to the Open Contracting Data Standard (OCDS) with zero API keys required.

## Free browser tools, keyless Remote MCP, and bulk automation

**Free in your browser (no signup):** [US Federal Grants Tracker](../../tools/us-federal-grants/), [Federal Register Search](../../tools/federal-register/), and [International Public Tenders Explorer](../../tools/intl-public-tenders/).

**Inside Claude, Cursor, or VS Code (free, keyless):** Use our [Public Remote MCP Server](../../mcp/remote/) (`search_federal_grants` and `search_federal_register`).

**Scheduled alerts & Excel/CSV exports (12 tools):** Use [Panda Public Funding Tools MCP](../../mcp/panda-public-funding-tools/) or [Federal Grant Finder on Apify](../../apify/grants-finder/) ([transparent per-result pricing](../../pricing.html)).

Looking beyond grants? Search [US and EU government tenders](/tools/us-eu-public-tenders/) from SAM.gov and TED, browse [public-data Apify Actors](/apify.html) for bulk exports, or return to [Panda Federation](/) for the full catalog.

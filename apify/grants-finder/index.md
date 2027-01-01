# Federal Grant Finder Apify Actor · Panda Federation

Source: https://pandafederation.com/apify/grants-finder/

**Free demo:** blank input runs a free demo of up to 5 rows, marked `demo: true`, with no per-result charge. The small Apify Actor-start fee can still apply. Blank input that arrives with the untouched default keywords and no other filters also counts as the demo.

## What it is & what it is not

**What it is:** A pay-per-event Apify Actor for grant writers, nonprofits, schools, cities, and small businesses. It pulls open US federal opportunities from Grants.gov alongside historical NIH and NSF awards into one structured spreadsheet.

**What it is not:** Not a grant-writing agency and not a pricey annual grant portal subscription. Every record comes from official federal APIs and bills only per grant returned.

**Transparent pricing:** $0.003 USD per grant found on Apify's free plan (down to $0.0021 on paid Apify plans), plus Apify's small Actor-start event. No monthly subscription. The [Apify Store page](https://apify.com/pandadad0214/grants-finder) is authoritative; see all list rates on [Pricing](../../pricing.html).
[Run on Apify Store](https://apify.com/pandadad0214/grants-finder)[Try Free Browser US Federal Grants Tracker (no account)](../../tools/us-federal-grants/)[Use via Panda Public Funding Tools MCP Server](../../mcp/panda-public-funding-tools/)

## Official data sources

- Grants.gov official federal opportunities feed
- NIH RePORTER public award data
- NSF Awards public API

## Inputs & outputs

### Inputs

- Keywords, agency codes, applicant eligibility (nonprofit, small business, municipality, higher ed)
- Open/forecasted status and deadline filters

### Outputs

- Excel, CSV, and JSON dataset with one row per grant
- Deadline, award ceiling/floor, CFDA/assistance listing, eligibility summary, and official Grants.gov URL

## Run from an AI agent (MCP)

This Actor is exposed as a native tool inside [Panda Public Funding Tools MCP Server](../../mcp/panda-public-funding-tools/). Install once with:

```
uvx panda-public-funding-tools
```
[Open Apify Store listing](https://apify.com/pandadad0214/grants-finder)[Free Browser US Federal Grants Tracker](../../tools/us-federal-grants/)[Free Federal Register Tracker](../../tools/federal-register/)[Panda Public Funding Tools MCP](../../mcp/panda-public-funding-tools/)[All Apify Tools](../../apify.html)[Pricing](../../pricing.html)[F.A.Q.](../../faq/)

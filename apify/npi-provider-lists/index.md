# NPI Registry Scraper Apify Actor · Panda Federation

Source: https://pandafederation.com/apify/npi-provider-lists/

**Free demo:** blank input runs a free demo of up to 5 rows, marked `demo: true`, with no per-result charge. The small Apify Actor-start fee can still apply.

## What it is & what it is not

**What it is:** A pay-per-event Apify Actor that queries the official CMS NPPES NPI Registry and paginates around the 1,200-result API cap to deliver clean, deduplicated Excel and CSV lists of US healthcare providers and organizations.

**What it is not:** Not a private patient database and not a cold-email list broker. It only returns official public provider registry records published by CMS.

**Transparent pricing:** $0.0015 USD per unique provider returned on Apify's free plan (down to $0.00105 on paid Apify plans), plus Apify's small Actor-start event. Searches with zero results cost nothing. The [Apify Store page](https://apify.com/pandadad0214/npi-provider-lists) is authoritative; see all list rates on [Pricing](../../pricing.html).
[Run on Apify Store](https://apify.com/pandadad0214/npi-provider-lists)[Use via Panda Leads Tools MCP Server](../../mcp/panda-leads-tools/)

## Official data sources

- CMS NPPES NPI Registry official public API

## Inputs & outputs

### Inputs

- Specialty / taxonomy description or code
- State, city, ZIP code, provider name, or NPI number
- Individual (Type 1) or Organization (Type 2) filter

### Outputs

- Deduplicated Excel, CSV, and JSON dataset
- NPI number, provider/organization name, primary taxonomy, state license, practice address, and official phone

## Run from an AI agent (MCP)

This Actor is exposed as a native tool inside [Panda Leads Tools MCP Server](../../mcp/panda-leads-tools/). Install once with:

```
uvx panda-leads-tools
```
[Open Apify Store listing](https://apify.com/pandadad0214/npi-provider-lists)[Panda Leads Tools MCP](../../mcp/panda-leads-tools/)[Free CSV/JSON Dataset Merge & Dedupe](../../tools/dataset-merge-dedupe/)[Free H-1B Visa Sponsor Explorer](../../tools/h1b-visa-sponsors/)[All Apify Tools](../../apify.html)[Pricing](../../pricing.html)[F.A.Q.](../../faq/)

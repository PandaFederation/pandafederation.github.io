# PubMed Evidence Table Apify Actor · Panda Federation

Source: https://pandafederation.com/apify/pubmed-evidence-table/

**Free demo:** blank input runs a free demo of up to 5 rows, marked `demo: true`, with no per-result charge. The small Apify Actor-start fee can still apply. Blank input that arrives with the untouched default example queries and no other filters also counts as the demo.

## What it is & what it is not

**What it is:** A pay-per-event Apify Actor built for systematic reviews, scoping reviews, and medical writers. It queries NCBI PubMed directly and outputs one structured row per study alongside PRISMA counts and Rayyan, Covidence, and EndNote import files.

**What it is not:** Not a clinical diagnosis tool and not a subscription database. It structures official PubMed bibliographic records so human reviewers can screen studies faster.

**Transparent pricing:** $0.004 USD per article found on Apify's free plan (down to $0.0028 on paid Apify plans), plus Apify's small Actor-start event. No monthly subscription. The [Apify Store page](https://apify.com/pandadad0214/pubmed-evidence-table) is authoritative; see all list rates on [Pricing](../../pricing.html).
[Run on Apify Store](https://apify.com/pandadad0214/pubmed-evidence-table)[Try Free Browser Citation & PubMed Checker (no account)](../../tools/citation-checker/)[Use via Panda Research Tools MCP Server](../../mcp/panda-research-tools/)

## Official data sources

- NCBI PubMed E-utilities (official NIH biomedical literature database)
- Crossref / PubMed retraction metadata

## Inputs & outputs

### Inputs

- PubMed search query or MeSH terms
- Date range, publication type filters, and maximum article count

### Outputs

- Screening-ready Excel and CSV evidence table (study design, sample size, population, retraction status)
- PRISMA screening counts summary
- Rayyan, Covidence, and EndNote (RIS) compatible import files

## Run from an AI agent (MCP)

This Actor is exposed as a native tool inside [Panda Research Tools MCP Server](../../mcp/panda-research-tools/). Install once with:

```
uvx panda-research-tools
```
[Open Apify Store listing](https://apify.com/pandadad0214/pubmed-evidence-table)[Free Browser Citation Checker](../../tools/citation-checker/)[Panda Research Tools MCP](../../mcp/panda-research-tools/)[Reference Checker Actor](../reference-checker/)[All Apify Tools](../../apify.html)[Pricing](../../pricing.html)[F.A.Q.](../../faq/)

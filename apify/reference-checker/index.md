# Reference Checker Apify Actor · Panda Federation

Source: https://pandafederation.com/apify/reference-checker/

**Free demo:** blank input runs a free demo of up to 5 sample references, marked `demo: true`, with no per-reference charge. The small Apify Actor-start fee can still apply.

## What it is & what it is not

**What it is:** A pay-per-event Apify Actor for bulk bibliography auditing. Paste raw references, DOIs, or titles and receive one verified row per reference with OK/CHECK/FIX status, matched DOI, retraction flags, discrepancy details, and ready-to-paste APA, MLA, or BibTeX.

**What it is not:** Not an LLM guesser and not a recurring subscription. Every check queries official bibliographic APIs (Crossref, OpenAlex, and PubMed) directly and bills only per reference checked.

**Transparent pricing:** $0.01 USD per reference checked on Apify's free plan (down to $0.007 on paid Apify plans), plus Apify's small Actor-start event. No monthly subscription. The [Apify Store page](https://apify.com/pandadad0214/reference-checker) is authoritative; see all list rates on [Pricing](../../pricing.html).
[Run on Apify Store](https://apify.com/pandadad0214/reference-checker)[Try Free Browser Citation Checker (no account needed)](../../tools/citation-checker/)[Use via Panda Research Tools MCP Server](../../mcp/panda-research-tools/)

## Official data sources

- Crossref REST API (official DOI registration metadata)
- OpenAlex API (open scholarly catalog and citation graph)
- NCBI PubMed E-utilities (biomedical abstracts and retraction notices)

## Inputs & outputs

### Inputs

- Plain-text bibliography, list of DOIs, PMIDs, or paper titles
- Target output citation format (APA, MLA, Chicago, or BibTeX)

### Outputs

- Structured dataset (Excel, CSV, JSON) with one row per reference
- Status flag (OK, CHECK, or FIX), verified DOI, retraction status, and discrepancy notes
- Clean formatted reference ready to paste

## Run from an AI agent (MCP)

This Actor is exposed as a native tool inside [Panda Research Tools MCP Server](../../mcp/panda-research-tools/). Install once with:

```
uvx panda-research-tools
```
[Open Apify Store listing](https://apify.com/pandadad0214/reference-checker)[Free Browser Citation Checker](../../tools/citation-checker/)[Panda Research Tools MCP](../../mcp/panda-research-tools/)[PubMed Evidence Table Actor](../pubmed-evidence-table/)[All Apify Tools](../../apify.html)[Pricing](../../pricing.html)[F.A.Q.](../../faq/)

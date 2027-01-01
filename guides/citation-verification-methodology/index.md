# Academic Citation Verification Methodology · Panda Federation

Source: https://pandafederation.com/guides/citation-verification-methodology/

## Quick summary: what this guide covers

**What it is:** A reproducible, $0 verification protocol for checking academic bibliographies against authoritative metadata registries (Crossref, OpenAlex, and NCBI PubMed). **Try it free right now:** [Free Browser Citation & Retraction Checker](../../tools/citation-checker/) (no signup) or via our free keyless [Remote MCP Server](../../mcp/remote/) (`check_citation`).

**Why LLM self-checking fails:** Asking a language model whether a citation is real relies on parametric memory, not live registry resolution. Models routinely confirm plausible-looking DOIs whose prefix belongs to a real publisher (such as `10.1038/` or `10.1016/`) while the suffix resolves to a completely different paper or HTTP 404.

## Official free bibliographic APIs compared
**Crossref REST API (`api.crossref.org/works`)** — Authoritative DOI registration agency for most scholarly journals. Best for exact DOI resolution, official title/author/year metadata, and publisher `update-to` retraction notices. Free, no API key required (polite pool uses a `mailto` parameter).**OpenAlex API (`api.openalex.org/works`)** — Open index of 250M+ scholarly works with citation counts, open-access PDF links, and a dedicated boolean `is_retracted` flag. Best for fuzzy title search when a draft omits DOIs or mis-transcribes them.**NCBI PubMed E-utilities (`eutils.ncbi.nlm.nih.gov`)** — Official US National Library of Medicine index for biomedical and clinical literature. Best for PMID verification, MeSH terms, and clinical publication types (RCT, meta-analysis, retracted publication).

## The 4-step deterministic check (OK / CHECK / FIX)

- **Resolve the DOI first:** Query Crossref directly by normalized DOI. If it returns HTTP 404, the DOI is either fabricated or mistyped — never assume the paper exists until step 2 confirms it.
- **Cross-check title, first author, and year:** A common AI hallucination attaches a real DOI from a real journal to a completely different title. Compare normalized title overlap, publication year (±1 year tolerance for online-first vs. print), and lead author surname.
- **Fall back to title search when DOI is absent or broken:** Query OpenAlex and Crossref by title. If a real paper matches the title, flag as `FIX` with the true DOI and metadata; if no close match exists across registries, flag as likely hallucinated.
- **Check retraction status explicitly:** Inspect Crossref `update-to` records, OpenAlex `is_retracted`, and PubMed publication types so retracted studies are never cited as valid evidence.

## Free vs. bulk citation verification tools

**Single draft or up to ~25 references (free, in browser):** Use our [Free Citation & Retraction Checker](../../tools/citation-checker/) — runs directly in your browser against Crossref, OpenAlex, and PubMed with zero signup.

**Inside Claude, Cursor, or VS Code (free, keyless):** Connect to our [Public Remote MCP Server](../../mcp/remote/) (`https://mcp.pandafederation.com/mcp`) and call `check_citation` or `search_academic_papers`.

**Large bibliographies (100+ references, Excel/BibTeX export):** Use [Fake Citation Checker on Apify](../../apify/reference-checker/) or our local [Panda Research Tools MCP Server](../../mcp/panda-research-tools/) (MIT-licensed Python package, pay-per-result on your own Apify account — see [transparent pricing](../../pricing.html)).

Explore the full catalog on the [Panda Federation homepage](/), browse all [public-data Apify Actors](/apify.html), or use [Quiet File Team](/quiet-file-team/) to coordinate several research agents on one Linux machine.

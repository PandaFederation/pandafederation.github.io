# Panda Research Tools MCP Server · Panda Federation

Source: https://pandafederation.com/mcp/panda-research-tools/

## What it is & what it is not

**What it is:** A focused, MIT-licensed local Python MCP server (installed via uvx) that connects Claude, Cursor, Windsurf, or any stdio MCP client to 10 scholarly research and document tools backed by Crossref, OpenAlex, PubMed, and the Wayback Machine.

**What it is not:** Not a hosted SaaS, not an LLM wrapper, and not a paid subscription. It runs locally over stdio and calls Panda Federation's public Apify Actors using your own APIFY_TOKEN.

**Pricing:** Installing the MCP server from PyPI is free (MIT license). Tool calls bill per event to your own Apify account at the live list rates on the Apify Store (for example, $0.01 per reference checked on Reference Checker, or $0.004 per article on PubMed Evidence Table; paid Apify plans pay less). See full live rates on /pricing.html. [View live pricing](../../pricing.html).
[Try Free Browser Citation Checker (no token needed)](../../tools/citation-checker/)[Reference Checker Apify Guide](../../apify/reference-checker/)[PubMed Evidence Table Apify Guide](../../apify/pubmed-evidence-table/)

## Fast install & client config

Requires Python 3.11+, [uv](https://docs.astral.sh/uv/), and your own `APIFY_TOKEN` from [Apify](https://apify.com/).

```
uvx panda-research-tools
```

Add to Claude Desktop, Cursor, or any stdio MCP client:

```
{"mcpServers":{"panda-research-tools":{"command":"uvx","args":["panda-research-tools"],"env":{"APIFY_TOKEN":"YOUR_APIFY_TOKEN"}}}}
```

Example prompts to ask your agent

- “Check these 12 references for fake, AI-hallucinated, miscited, or retracted papers and tell me which DOIs need fixing.”
- “Find recent PubMed clinical studies on intermittent fasting and build a screening-ready evidence table.”
- “Search OpenAlex for top-cited papers on retrieval-augmented generation with open-access PDF links and BibTeX.”

## All 10 included tools
**reference_checker**Verify DOIs, titles, and bibliographies against Crossref, OpenAlex, and PubMed for hallucinated, miscited, or retracted papers. [Apify Store](https://apify.com/pandadad0214/reference-checker)**citation_formatter**Convert DOIs, ISBNs, PMIDs, arXiv IDs, or raw citations into APA, MLA, Chicago, Harvard, IEEE, Vancouver, BibTeX, or RIS. [Apify Store](https://apify.com/pandadad0214/citation-formatter)**literature_search**Search scholarly papers across OpenAlex with citation counts, free PDF links, retraction flags, and BibTeX export. [Apify Store](https://apify.com/pandadad0214/literature-search)**pubmed_evidence_table**Build screening-ready systematic review evidence tables from PubMed with study design, sample size, PRISMA counts, and Rayyan/Covidence export. [Apify Store](https://apify.com/pandadad0214/pubmed-evidence-table)**researcher_expert_finder**Find subject-matter experts, principal investigators, and key opinion leaders by research topic and publication history. [Apify Store](https://apify.com/pandadad0214/researcher-expert-finder)**pdf_table_extractor**Extract structured tables from research and government PDFs into Excel and CSV with OCR support. [Apify Store](https://apify.com/pandadad0214/pdf-table-extractor)**wayback_snapshot_finder**Look up archived Wayback Machine snapshots and historical captures for cited URLs. [Apify Store](https://apify.com/pandadad0214/wayback-snapshot-finder)**topic_trends_tracker**Track publication volume and emerging research trends over time for a topic. [Apify Store](https://apify.com/pandadad0214/topic-trends-tracker)**bulk_file_image_downloader**Download batches of public documents, PDFs, or images cleanly into structured outputs. [GitHub source](https://github.com/pandadad0214/bulk-file-image-downloader)**manual_remake**Rebuild messy or scanned product manuals into clean, searchable PDFs. [Apify Store](https://apify.com/pandadad0214/manual-remake)

## Registry, source & related pages
[GitHub repo](https://github.com/pandadad0214/panda-research-tools)[PyPI package](https://pypi.org/project/panda-research-tools/)[Official MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.pandadad0214/panda-research-tools)[Glama](https://glama.ai/mcp/servers/pandadad0214/panda-research-tools)[MCP Repository](https://mcprepository.com/pandadad0214/panda-research-tools)[Free Citation & Retraction Checker](../../tools/citation-checker/)[Reference Checker Actor Guide](../../apify/reference-checker/)[PubMed Evidence Table Actor Guide](../../apify/pubmed-evidence-table/)[All MCP Servers](../../mcp.html)[Pricing](../../pricing.html)[F.A.Q.](../../faq/)

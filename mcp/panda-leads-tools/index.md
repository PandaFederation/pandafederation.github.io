# Panda Leads Tools MCP Server · Panda Federation

Source: https://pandafederation.com/mcp/panda-leads-tools/

## What it is & what it is not

**What it is:** A focused, MIT-licensed local Python MCP server (installed via uvx) connecting AI agents to 16 public business, provider, nonprofit, and dataset-cleanup tools sourced from official registries (NPPES, FMCSA, IRS, DOL OFLC, state corporate filings, and OpenStreetMap).

**What it is not:** Not a private data broker, not a hosted CRM, and not a paid subscription. It only reads public and official business records via your own Apify account (APIFY_TOKEN).

**Pricing:** Installing the MCP server from PyPI is free (MIT license). Tool calls bill per event to your own Apify account at the live list rates on the Apify Store (for example, $0.0015 per provider on NPI Provider Lists; paid Apify plans pay less). Two companion tools also run free in your browser with no token. [View live pricing](../../pricing.html).
[Try Free H-1B Visa Sponsor Explorer (no token)](../../tools/h1b-visa-sponsors/)[Try Free CSV/JSON Merge & Dedupe (no token)](../../tools/dataset-merge-dedupe/)[NPI Provider Lists Apify Guide](../../apify/npi-provider-lists/)

## Fast install & client config

Requires Python 3.11+, [uv](https://docs.astral.sh/uv/), and your own `APIFY_TOKEN` from [Apify](https://apify.com/).

```
uvx panda-leads-tools
```

Add to Claude Desktop, Cursor, or any stdio MCP client:

```
{"mcpServers":{"panda-leads-tools":{"command":"uvx","args":["panda-leads-tools"],"env":{"APIFY_TOKEN":"YOUR_APIFY_TOKEN"}}}}
```

Example prompts to ask your agent

- “Build a deduplicated list of physical therapy clinics in Maricopa County, Arizona from the NPPES NPI Registry.”
- “Find new LLCs registered in Florida and Texas this week and enrich their public website contact details.”
- “List IRS 501(c)(3) nonprofits in Ohio focused on STEM education with public revenue figures.”

## All 16 included tools
**npi_provider_lists**Pull US doctors, clinics, and healthcare providers from the official NPPES NPI Registry by taxonomy, state, city, or ZIP. [Apify Store](https://apify.com/pandadad0214/npi-provider-lists)**podcast_leads_finder**Find podcasts, host contacts, and guest booking leads by niche and topic. [Apify Store](https://apify.com/pandadad0214/podcast-leads-finder)**local_business_leads**Find local businesses by category and area using OpenStreetMap public data. [Apify Store](https://apify.com/pandadad0214/local-business-leads)**company_hiring_signals**Detect active job openings and hiring intent signals across target companies. [Apify Store](https://apify.com/pandadad0214/company-hiring-signals)**company_website_enricher**Extract public contact emails, social links, and tech stacks from company websites. [Apify Store](https://apify.com/pandadad0214/company-website-enricher)**company_team_finder**Identify leadership, team pages, and decision-makers from public company websites. [Apify Store](https://apify.com/pandadad0214/company-team-finder)**trucking_company_leads**Query official FMCSA carrier and trucking company records by state, fleet size, and authority. [Apify Store](https://apify.com/pandadad0214/trucking-company-leads)**nonprofit_leads_irs**Search IRS 990 and exempt organization records for US nonprofits by NTEE code and state. [Apify Store](https://apify.com/pandadad0214/nonprofit-leads-irs)**building_permit_leads**Collect public municipal building permit filings for contractor and trade prospecting. [Apify Store](https://apify.com/pandadad0214/building-permit-leads)**florida_new_business_leads**Track newly registered Florida LLCs and corporations from official Sunbiz filings. [Apify Store](https://apify.com/pandadad0214/florida-new-business-leads)**texas_new_business_leads**Track newly formed Texas businesses from official state records. [Apify Store](https://apify.com/pandadad0214/texas-new-business-leads)**new_york_new_business_leads**Track newly registered New York businesses from official Department of State data. [Apify Store](https://apify.com/pandadad0214/new-york-new-business-leads)**colorado_new_business_leads**Track newly formed Colorado businesses from Secretary of State open data. [Apify Store](https://apify.com/pandadad0214/colorado-new-business-leads)**h1b_lca_sponsor_leads**Search US Department of Labor H-1B LCA visa sponsor filings by employer, job title, and wage. [Apify Store](https://apify.com/pandadad0214/h1b-lca-sponsor-leads)**france_company_leads**Query official French SIRENE public company registry records. [Apify Store](https://apify.com/pandadad0214/france-company-leads)**dataset_merge_dedupe**Merge, normalize, and deduplicate CSV and JSON lead lists cleanly. [Apify Store](https://apify.com/pandadad0214/dataset-merge-dedupe)

## Registry, source & related pages
[GitHub repo](https://github.com/pandadad0214/panda-leads-tools)[PyPI package](https://pypi.org/project/panda-leads-tools/)[Official MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.pandadad0214/panda-leads-tools)[Glama](https://glama.ai/mcp/servers/pandadad0214/panda-leads-tools)[MCP Repository](https://mcprepository.com/pandadad0214/panda-leads-tools)[Free H-1B Visa Sponsor Explorer](../../tools/h1b-visa-sponsors/)[Free CSV/JSON Dataset Merge & Dedupe](../../tools/dataset-merge-dedupe/)[NPI Provider Lists Actor Guide](../../apify/npi-provider-lists/)[All MCP Servers](../../mcp.html)[Pricing](../../pricing.html)[F.A.Q.](../../faq/)

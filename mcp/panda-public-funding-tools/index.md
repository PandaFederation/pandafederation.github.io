# Panda Public Funding Tools MCP Server · Panda Federation

Source: https://pandafederation.com/mcp/panda-public-funding-tools/

## What it is & what it is not

**What it is:** A focused, MIT-licensed local Python MCP server (installed via uvx) giving AI agents direct access to 12 official US and international public-funding, procurement, regulatory, and product-safety tools.

**What it is not:** Not a hosted SaaS, not legal or compliance advice, and not a paid subscription. It runs locally over stdio and calls Panda Federation's public Apify Actors using your own APIFY_TOKEN.

**Pricing:** Installing the MCP server from PyPI is free (MIT license). Tool calls bill per event to your own Apify account at the live list rates on the Apify Store (for example, $0.003 per grant found on Grants Finder; paid Apify plans pay less). Six companion tools also run free in your browser with no token. [View live pricing](../../pricing.html).
[Try Free US Federal Grants Tracker (no token)](../../tools/us-federal-grants/)[Try Free Federal Register Tracker (no token)](../../tools/federal-register/)[Grants Finder Apify Guide](../../apify/grants-finder/)

## Fast install & client config

Requires Python 3.11+, [uv](https://docs.astral.sh/uv/), and your own `APIFY_TOKEN` from [Apify](https://apify.com/).

```
uvx panda-public-funding-tools
```

Add to Claude Desktop, Cursor, or any stdio MCP client:

```
{"mcpServers":{"panda-public-funding-tools":{"command":"uvx","args":["panda-public-funding-tools"],"env":{"APIFY_TOKEN":"YOUR_APIFY_TOKEN"}}}}
```

Example prompts to ask your agent

- “Find open federal grants on Grants.gov for a 501(c)(3) youth education nonprofit with deadlines in the next 60 days.”
- “List open SAM.gov solicitations for NAICS 541511 and summarize upcoming federal contract recompetes.”
- “Pull annual SEC financials for a US-listed company and check recent Federal Register rules affecting its sector.”

## All 12 included tools
**grants_finder**Search open Grants.gov opportunities plus NIH and NSF funded awards with deadlines, award ceilings, and eligibility. [Apify Store](https://apify.com/pandadad0214/grants-finder)**federal_contract_finder**Query USAspending.gov for federal contract awards, agencies, recipients, and upcoming recompete opportunities. [Apify Store](https://apify.com/pandadad0214/federal-contract-finder)**sam_gov_opportunities**Find open federal contracting solicitations and notices from SAM.gov by NAICS code, keyword, or agency. [Apify Store](https://apify.com/pandadad0214/sam-gov-opportunities)**sbir_sttr_topic_radar**Track open SBIR and STTR small-business R&D grant topics across US federal agencies. [Apify Store](https://apify.com/pandadad0214/sbir-sttr-topic-radar)**sec_financials_excel**Extract official SEC EDGAR company financials and XBRL statements into clean Excel tables. [Apify Store](https://apify.com/pandadad0214/sec-financials-excel)**clinical_trial_leads**Search ClinicalTrials.gov studies by condition, phase, sponsor, and recruiting status. [Apify Store](https://apify.com/pandadad0214/clinical-trial-leads)**federal_register_monitor**Monitor official US Federal Register final rules, proposed rules, executive orders, and public comment deadlines. [Apify Store](https://apify.com/pandadad0214/federal-register-monitor)**product_recall_monitor**Check official FDA and CPSC US product recalls by brand, category, or hazard. [Apify Store](https://apify.com/pandadad0214/product-recall-monitor)**vin_decoder_recalls**Decode vehicle VINs and check open NHTSA safety recalls from official federal data. [Apify Store](https://apify.com/pandadad0214/vin-decoder-recalls)**eu_ted_tenders**Search European Union Tenders Electronic Daily (TED) public procurement notices. [Apify Store](https://apify.com/pandadad0214/eu-ted-tenders)**international_public_tenders**Search public procurement tenders across the UK, Australia, and Canada. [Apify Store](https://apify.com/pandadad0214/international-public-tenders)**hts_tariff_lookup**Look up USITC Harmonized Tariff Schedule (HTS) duty rates and trade classifications. [Apify Store](https://apify.com/pandadad0214/hts-tariff-lookup)

## Registry, source & related pages
[GitHub repo](https://github.com/pandadad0214/panda-public-funding-tools)[PyPI package](https://pypi.org/project/panda-public-funding-tools/)[Official MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.pandadad0214/panda-public-funding-tools)[Glama](https://glama.ai/mcp/servers/pandadad0214/panda-public-funding-tools)[MCP Repository](https://mcprepository.com/pandadad0214/panda-public-funding-tools)[Free US Federal Grants Tracker](../../tools/us-federal-grants/)[Free Federal Register Tracker](../../tools/federal-register/)[Free US HTS Tariff Lookup](../../tools/hts-tariff-lookup/)[Free International Tenders Explorer](../../tools/intl-public-tenders/)[Free US Product Recalls Lookup](../../tools/us-product-recalls/)[Free VIN & Recall Lookup](../../tools/vin-recall-lookup/)[Grants Finder Actor Guide](../../apify/grants-finder/)[All MCP Servers](../../mcp.html)[F.A.Q.](../../faq/)

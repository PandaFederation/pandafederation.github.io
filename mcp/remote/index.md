# Panda Federation Public Remote MCP Server (Free, Keyless) · Panda Federation

Source: https://pandafederation.com/mcp/remote/

## What it is — and what it is not

**What it is:** A free, public, read-only Streamable HTTP Model Context Protocol (MCP) endpoint hosted on Cloudflare Workers at `https://mcp.pandafederation.com/mcp`. It wraps 8 official, unauthenticated public-data APIs (Crossref, OpenAlex, Grants.gov, FederalRegister.gov, Cloudflare DNS-over-HTTPS, CPSC, NHTSA) plus a pure-JavaScript hidden AI instruction scanner.

**What it is not:** Not a paid SaaS, not an OAuth-gated proxy, and not a wrapper around private paid accounts. It does not require an Apify token or signup. For bulk Excel/CSV exports across all 48 tools, use our [four focused local MCP servers](../../mcp.html) or [Apify Actors](../../apify.html).

**Pricing:** **$0 free** (MIT-licensed open source, no API key, no credit card).
[Live endpoint health check](https://mcp.pandafederation.com/health)[Try the 11 free browser tools](../../tools/)[GitHub source (MIT)](https://github.com/pandadad0214/panda-public-mcp)

Directory listing: [Panda Federation Public MCP on Glama ](https://glama.ai/mcp/connectors/com.pandafederation.mcp/panda-federation-public-mcp)

## Fast setup (paste one URL)

Add this to your `mcp.json` in Cursor, VS Code, or any Streamable HTTP MCP client:

```
`{
 "mcpServers": {
 "panda-public-mcp": {
 "url": "https://mcp.pandafederation.com/mcp"
 }
 }
}`
```

Or with Claude Code CLI:

```
`claude mcp add --transport http panda-public-mcp https://mcp.pandafederation.com/mcp`
```

## Included tools (8 free, keyless tools)
**check_citation** — Verify a DOI or paper title against official Crossref and OpenAlex APIs to flag hallucinated, miscited, or retracted references. [Browser tool](../../tools/citation-checker/) · [Methodology guide](../../guides/citation-verification-methodology/)**search_academic_papers** — Search peer-reviewed literature via the official Crossref API with DOIs, authors, citation counts, and retraction flags. [Browser tool](../../tools/citation-checker/)**search_federal_grants** — Search open and forecasted US federal grant opportunities from the official Grants.gov API. [Browser tool](../../tools/us-federal-grants/) · [Grant sources guide](../../guides/us-federal-grant-data-sources/)**search_federal_register** — Search US federal rules, proposed rules, and agency notices from FederalRegister.gov. [Browser tool](../../tools/federal-register/)**audit_email_security** — Audit any domain's SPF, DMARC, MX, and common DKIM selectors via Cloudflare DNS-over-HTTPS with an A–F grade and plain-English fixes. [Browser tool](../../tools/email-security-checker/) · [Audit checklist](../../guides/email-security-spf-dkim-dmarc-checklist/)**scan_hidden_ai_instructions** — Pure-JS scanner for zero-width characters, Unicode tag characters, CSS-hidden text, HTML comments, and prompt-injection override phrases. [Browser tool](../../tools/hidden-ai-scanner/)**search_us_product_recalls** — Search official US CPSC consumer product recalls (saferproducts.gov) by keyword. [Browser tool](../../tools/us-product-recalls/)**decode_vin_recalls** — Decode a 17-character US VIN via NHTSA vPIC and fetch open safety recall campaigns from NHTSA Recalls API. [Browser tool](../../tools/vin-recall-lookup/)

## Related Panda Federation pages
[All MCP Servers (48 local + 8 remote + QFT)](../../mcp.html)[Panda Research Tools MCP](../panda-research-tools/)[Panda Public Funding Tools MCP](../panda-public-funding-tools/)[Panda Web Security Tools MCP](../panda-web-security-tools/)[Transparent Pricing](../../pricing.html)[F.A.Q.](../../faq/)

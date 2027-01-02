# MCP Servers · Panda Federation

Source: https://pandafederation.com/mcp.html

New · Zero Install · Zero API Key

## Free Keyless Remote MCP Server (Streamable HTTP)

Connect Claude, Cursor, or VS Code directly to `https://mcp.pandafederation.com/mcp` for 9 free official-API public-data tools — zero signup, zero Apify token, $0 forever.
[Remote MCP setup & tool list](mcp/remote/)[Source on GitHub (MIT)](https://github.com/pandadad0214/panda-public-mcp)

Panda Federation demo: 4 Focused Public-Data MCP Servers

Real runs of Panda Federation tools, no audio. More at pandafederation.com

Uploaded January 1, 2027 · [Watch on YouTube](https://www.youtube.com/watch?v=Ik0bE-4P_5w)

## All servers
MCPFreePyPI 0.2.3Official Registry

### Panda Research Tools

MCP server: 10 research-integrity tools — fake/retracted citation checks, OpenAlex, PubMed, experts.

Install

```
uvx panda-research-tools
```

MCP client config

```
{"mcpServers":{"panda-research-tools":{"command":"uvx","args":["panda-research-tools"],"env":{"APIFY_TOKEN":"YOUR_APIFY_TOKEN"}}}}
```

Ask your agent

- “Check these 12 references for fake, miscited or retracted papers and tell me which to replace.”
- “Find recent PubMed studies on intermittent fasting and build an evidence table I can open in Excel.”
[Full guide & tool list](mcp/panda-research-tools/) [Free Citation Checker](tools/citation-checker/) [GitHub](https://github.com/pandadad0214/panda-research-tools) [PyPI 0.2.3](https://pypi.org/project/panda-research-tools/) [MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.pandadad0214/panda-research-tools) [Glama](https://glama.ai/mcp/servers/pandadad0214/panda-research-tools) [MCP Repository](https://mcprepository.com/pandadad0214/panda-research-tools)

[](https://trustedmcp.io/servers/panda-research-tools?utm_source=readme-badge&utm_medium=badge) [](https://m8ven.ai/mcp/pandadad0214/panda-research-tools?s=readme) [](https://glama.ai/mcp/servers/pandadad0214/panda-research-tools)
MCPFreePyPI 0.2.3Official Registry

### Panda Public Funding Tools

MCP server: 12 public funding tools — grants, contracts, SBIR/STTR, SEC financials, recalls.

Install

```
uvx panda-public-funding-tools
```

MCP client config

```
{"mcpServers":{"panda-public-funding-tools":{"command":"uvx","args":["panda-public-funding-tools"],"env":{"APIFY_TOKEN":"YOUR_APIFY_TOKEN"}}}}
```

Ask your agent

- “Find open SAM.gov bids for NAICS 541511 with a small-business set-aside.”
- “List open Grants.gov opportunities about rural broadband and their close dates.”
[Full guide & tool list](mcp/panda-public-funding-tools/) [Free Grants Tracker](tools/us-federal-grants/) [GitHub](https://github.com/pandadad0214/panda-public-funding-tools) [PyPI 0.2.3](https://pypi.org/project/panda-public-funding-tools/) [MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.pandadad0214/panda-public-funding-tools) [Glama](https://glama.ai/mcp/servers/pandadad0214/panda-public-funding-tools) [MCP Repository](https://mcprepository.com/pandadad0214/panda-public-funding-tools) [cursor.directory](https://cursor.directory/plugins/panda-public-funding-tools)

[](https://m8ven.ai/mcp/pandadad0214/panda-public-funding-tools?s=readme) [](https://glama.ai/mcp/servers/pandadad0214/panda-public-funding-tools)
MCPFreePyPI 0.2.3Official Registry

### Panda Leads Tools

MCP server: 16 public lead tools — local businesses, NPI, hiring signals, new businesses, permits.

Install

```
uvx panda-leads-tools
```

MCP client config

```
{"mcpServers":{"panda-leads-tools":{"command":"uvx","args":["panda-leads-tools"],"env":{"APIFY_TOKEN":"YOUR_APIFY_TOKEN"}}}}
```

Ask your agent

- “Find cardiologists in Phoenix, Arizona from the official NPI Registry.”
- “Pull new Florida LLC and corporation filings from the last few days.”
[Full guide & tool list](mcp/panda-leads-tools/) [Free H-1B Explorer](tools/h1b-visa-sponsors/) [GitHub](https://github.com/pandadad0214/panda-leads-tools) [PyPI 0.2.3](https://pypi.org/project/panda-leads-tools/) [MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.pandadad0214/panda-leads-tools) [Glama](https://glama.ai/mcp/servers/pandadad0214/panda-leads-tools) [MCP Repository](https://mcprepository.com/pandadad0214/panda-leads-tools)

[](https://m8ven.ai/mcp/pandadad0214/panda-leads-tools?s=readme) [](https://glama.ai/mcp/servers/pandadad0214/panda-leads-tools)
MCPFreePyPI 0.2.3Official Registry

### Panda Web Security Tools

MCP server: 10 site and email safety tools — SPF/DKIM/DMARC, AI/SEO audit, prompt-injection scan.

Install

```
uvx panda-web-security-tools
```

MCP client config

```
{"mcpServers":{"panda-web-security-tools":{"command":"uvx","args":["panda-web-security-tools"],"env":{"APIFY_TOKEN":"YOUR_APIFY_TOKEN"}}}}
```

Ask your agent

- “Check SPF, DKIM and DMARC for these 10 domains and list the fixes.”
- “Which of these domains expire in the next 90 days, and who is the registrar?”
[Full guide & tool list](mcp/panda-web-security-tools/) [Free Email Security Checker](tools/email-security-checker/) [GitHub](https://github.com/pandadad0214/panda-web-security-tools) [PyPI 0.2.3](https://pypi.org/project/panda-web-security-tools/) [MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.pandadad0214/panda-web-security-tools) [Glama](https://glama.ai/mcp/servers/pandadad0214/panda-web-security-tools) [MCP Repository](https://mcprepository.com/pandadad0214/panda-web-security-tools)

[](https://glama.ai/mcp/servers/pandadad0214/panda-web-security-tools) [](https://m8ven.ai/mcp/pandadad0214/panda-web-security-tools?s=readme)
MCPFreePyPI 1.9.6Official Registry

### Panda Federation Tools (umbrella)

Give Claude, Cursor or any MCP client 48 public-data tools on Apify: research, federal funding, leads, web security.

Install

```
uvx panda-federation-tools
```

MCP client config

```
{"mcpServers":{"panda-federation-tools":{"command":"uvx","args":["panda-federation-tools"],"env":{"APIFY_TOKEN":"YOUR_APIFY_TOKEN"}}}}
```

Ask your agent

- “Which Panda tool should I use to find federal contract recompetes?”
- “Search the full tool list for anything about product recalls.”
[GitHub](https://github.com/pandadad0214/panda-federation-tools) [PyPI 1.9.6](https://pypi.org/project/panda-federation-tools/) [MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.pandadad0214/panda-federation-tools) [Glama](https://glama.ai/mcp/servers/pandadad0214/panda-federation-tools) [MCP Repository](https://mcprepository.com/pandadad0214/panda-federation-tools)

All six servers, including this umbrella package, are on the Official MCP Registry.

[](https://launchmcp.co/mcp/servers/pandadad0214/panda-federation-tools?utm_source=badge&utm_medium=referral) [](https://m8ven.ai/mcp/pandadad0214/panda-federation-tools?s=readme) [](https://glama.ai/mcp/servers/pandadad0214/panda-federation-tools) [](https://www.producthunt.com/products/panda-federation-tools/launches/panda-federation-tools?embed=true&utm_source=badge-featured&utm_medium=badge&utm_campaign=badge-panda-federation-tools) [](https://www.tinylaunch.com/)
MCPFreePyPI 0.1.3Official Registry

### Quiet File Team MCP

Six free offline MCP tools that explain, configure and check a Quiet File Team (bots sharing files).

Install

```
uvx quiet-file-team-mcp
```

MCP client config

```
{"mcpServers":{"quiet-file-team":{"command":"uvx","args":["quiet-file-team-mcp"]}}}
```

Ask your agent

- “Draft a team.conf for three bots named lead, builder and helper in America/Phoenix.”
- “Explain how the NO WORK early exit works before I set up my routines.”
[Product page](quiet-file-team-mcp/) [Free Bash core](quiet-file-team/) [GitHub](https://github.com/pandadad0214/quiet-file-team-mcp) [PyPI](https://pypi.org/project/quiet-file-team-mcp/) [MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.pandadad0214/quiet-file-team-mcp) [Glama](https://glama.ai/mcp/servers/pandadad0214/quiet-file-team-mcp) [MCP Repository](https://mcprepository.com/pandadad0214/quiet-file-team-mcp) [DevHunt](https://devhunt.org/tool/quiet-file-team-mcp)

[](https://glama.ai/mcp/servers/pandadad0214/quiet-file-team-mcp)

## Frequently asked questions

Are Panda Federation MCP servers free to install?

Yes. All six Python MCP servers are MIT-licensed, published on PyPI and the Official MCP Registry, and free to install with a single uvx command in Cursor, Claude Desktop, or Windsurf.

Do I need an API key to run these MCP servers?

Quiet File Team MCP runs 100% offline with zero API keys. The four public-data domain servers and the umbrella server connect to your Apify account token to run pay-per-event public-data Actors on demand.

Should I install a focused domain server or the umbrella server?

Pick a focused server (Research, Public Funding, Leads, or Web Security) to keep your AI client's tool list small and token usage low. Use the umbrella panda-federation-tools server if you want every tool in one config entry.

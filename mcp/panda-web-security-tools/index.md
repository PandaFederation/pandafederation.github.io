# Panda Web Security Tools MCP Server · Panda Federation

Source: https://pandafederation.com/mcp/panda-web-security-tools/

## What it is & what it is not

**What it is:** A focused, MIT-licensed local Python MCP server (installed via uvx) giving AI agents 10 website, email-authentication, prompt-injection safety, and change-monitoring tools.

**What it is not:** Not a hosted security appliance, not a penetration-testing suite, and not a paid subscription. It runs locally over stdio and calls Panda Federation's public Apify Actors using your own APIFY_TOKEN.

**Pricing:** Installing the MCP server from PyPI is free (MIT license). Tool calls bill per event to your own Apify account at the live list rates on the Apify Store (for example, $0.002 per domain on Email Domain Security Checker; paid Apify plans pay less). Two companion tools also run free in your browser with no token. [View live pricing](../../pricing.html).
[Try Free SPF/DKIM/DMARC Checker (no token)](../../tools/email-security-checker/)[Try Free Hidden AI Prompt-Injection Scanner (no token)](../../tools/hidden-ai-scanner/)[Email Domain Security Checker Apify Guide](../../apify/email-domain-security-checker/)

## Fast install & client config

Requires Python 3.11+, [uv](https://docs.astral.sh/uv/), and your own `APIFY_TOKEN` from [Apify](https://apify.com/).

```
uvx panda-web-security-tools
```

Add to Claude Desktop, Cursor, or any stdio MCP client:

```
{"mcpServers":{"panda-web-security-tools":{"command":"uvx","args":["panda-web-security-tools"],"env":{"APIFY_TOKEN":"YOUR_APIFY_TOKEN"}}}}
```

Example prompts to ask your agent

- “Audit SPF, DKIM, DMARC, BIMI, and MTA-STS for these 20 customer domains and flag any spoofing risks.”
- “Scan this web page for hidden prompt-injection text or invisible instructions aimed at AI agents.”
- “Run an AI Search & SEO audit checking robots.txt, llms.txt, structured data, and broken links on my site.”

## All 10 included tools
**email_domain_security_checker**Audit SPF, DKIM, DMARC, MX provider, BIMI, and MTA-STS across bulk domains with A–F grades and plain-English fixes. [Apify Store](https://apify.com/pandadad0214/email-domain-security-checker)**ai_search_seo_audit**Audit AI crawler access, llms.txt, schema markup, and technical SEO readiness for any public URL. [Apify Store](https://apify.com/pandadad0214/ai-search-seo-audit)**hidden_ai_instructions_scanner**Detect hidden prompt-injection payloads, zero-width characters, and invisible instructions in web pages or pasted text. [Apify Store](https://apify.com/pandadad0214/hidden-ai-instructions-scanner)**bulk_domain_whois_expiry**Check domain registration, registrar, and upcoming expiry dates in bulk. [Apify Store](https://apify.com/pandadad0214/bulk-domain-whois-expiry)**broken_link_checker**Crawl pages to find 404s, broken internal/external links, and redirect chains. [Apify Store](https://apify.com/pandadad0214/broken-link-checker)**website_change_monitor**Detect visual or text changes on monitored web pages between scheduled runs. [Apify Store](https://apify.com/pandadad0214/website-change-monitor)**rss_feed_monitor**Poll RSS and Atom feeds and return structured updates. [Apify Store](https://apify.com/pandadad0214/rss-feed-monitor)**hacker_news_mention_monitor**Monitor Hacker News stories and comments for brand, product, or keyword mentions. [Apify Store](https://apify.com/pandadad0214/hacker-news-mention-monitor)**google_news_monitor**Track Google News articles matching your keywords or company names. [Apify Store](https://apify.com/pandadad0214/google-news-monitor)**only_new_digest_alerts**Deduplicate recurring monitor outputs so you only see genuinely new items. [Apify Store](https://apify.com/pandadad0214/only-new-digest-alerts)

## Registry, source & related pages
[GitHub repo](https://github.com/pandadad0214/panda-web-security-tools)[PyPI package](https://pypi.org/project/panda-web-security-tools/)[Official MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.pandadad0214/panda-web-security-tools)[Glama](https://glama.ai/mcp/servers/pandadad0214/panda-web-security-tools)[MCP Repository](https://mcprepository.com/pandadad0214/panda-web-security-tools)[Free SPF, DKIM & DMARC Checker](../../tools/email-security-checker/)[Free Hidden AI Instructions Scanner](../../tools/hidden-ai-scanner/)[Email Domain Security Checker Actor Guide](../../apify/email-domain-security-checker/)[All MCP Servers](../../mcp.html)[Pricing](../../pricing.html)[F.A.Q.](../../faq/)

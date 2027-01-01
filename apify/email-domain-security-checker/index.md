# SPF, DKIM & DMARC Bulk Checker Apify Actor · Panda Federation

Source: https://pandafederation.com/apify/email-domain-security-checker/

**Free demo:** blank input runs a free demo of up to 5 rows, marked `demo: true`, with no per-result charge. The small Apify Actor-start fee can still apply.

## What it is & what it is not

**What it is:** A pay-per-event Apify Actor for agencies, IT teams, and deliverability consultants auditing dozens or thousands of domains at once. Returns A–F security grades, spoofing risk, mail provider detection, allowed senders, and copy-paste DNS remediation.

**What it is not:** Not an email sender or invasive security scanner. It performs read-only public DNS lookups and bills only per resolvable domain checked.

**Transparent pricing:** $0.002 USD per domain checked on Apify's free plan (down to $0.0014 on paid Apify plans), plus Apify's small Actor-start event. Unresolvable domains are listed free. The [Apify Store page](https://apify.com/pandadad0214/email-domain-security-checker) is authoritative; see all list rates on [Pricing](../../pricing.html).
[Run on Apify Store](https://apify.com/pandadad0214/email-domain-security-checker)[Try Free Browser SPF, DKIM & DMARC Checker (no account)](../../tools/email-security-checker/)[Use via Panda Web Security Tools MCP Server](../../mcp/panda-web-security-tools/)

## Official data sources

- Live public DNS TXT, MX, and HTTPS policy records (SPF, DKIM selectors, DMARC, BIMI, MTA-STS)

## Inputs & outputs

### Inputs

- List of domains or email addresses (single or bulk batch)
- Optional custom DKIM selectors

### Outputs

- Excel, CSV, and JSON report with one row per domain
- A–F security grade, spoofing risk level, detected mail provider, allowed SPF senders, and plain-English DNS fix instructions

## Run from an AI agent (MCP)

This Actor is exposed as a native tool inside [Panda Web Security Tools MCP Server](../../mcp/panda-web-security-tools/). Install once with:

```
uvx panda-web-security-tools
```
[Open Apify Store listing](https://apify.com/pandadad0214/email-domain-security-checker)[Free Browser Email Security Checker](../../tools/email-security-checker/)[Free Hidden AI Instructions Scanner](../../tools/hidden-ai-scanner/)[Panda Web Security Tools MCP](../../mcp/panda-web-security-tools/)[All Apify Tools](../../apify.html)[Pricing](../../pricing.html)[F.A.Q.](../../faq/)

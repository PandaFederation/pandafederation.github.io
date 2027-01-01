# SPF, DKIM, and DMARC Audit Checklist (2026) · Panda Federation

Source: https://pandafederation.com/guides/email-security-spf-dkim-dmarc-checklist/

## Run a free check before reading

**Try it free in 5 seconds:** [Free SPF, DKIM & DMARC Checker](../../tools/email-security-checker/) (runs in your browser via DNS-over-HTTPS, no signup) or call `audit_email_security` on our free keyless [Public Remote MCP Server](../../mcp/remote/).

## 1. SPF (RFC 7208) — Allowed sending servers

- **Exactly one `v=spf1` TXT record** on the root domain. Two SPF records cause a permanent error (`permerror`) and fail authentication.
- **Stay at or under 10 DNS lookups:** Each `include:`, `a`, `mx`, `ptr`, and `redirect=` counts toward the strict 10-lookup cap. Exceeding 10 causes silent SPF failures for legitimate mail.
- **End with `~all` or `-all`:** Never use `+all` (allows anyone on the internet to spoof your domain) or `?all` (neutral).

## 2. DKIM (RFC 6376) — Cryptographic signing

- **Publish a selector TXT/CNAME record** at `<selector>._domainkey.<domain>` for every mail provider that sends as your domain (Google Workspace, Microsoft 365, transactional ESPs, CRM).
- **Use 2048-bit RSA or Ed25519 keys** where supported; rotate keys periodically and remove retired third-party selectors.
- **Verify alignment:** The `d=` signing domain should match your organizational `From:` domain so DMARC alignment passes.

## 3. DMARC (RFC 7489) — Policy & reporting

- **Publish `_dmarc.<domain>` TXT record:** Start at `v=DMARC1; p=none; rua=mailto:dmarc@yourdomain.com` to collect aggregate XML reports without blocking legitimate mail.
- **Move to enforcement:** Once all legitimate senders pass aligned SPF or DKIM, upgrade to `p=quarantine` and then `p=reject` so spoofed mail is blocked.
- **Check parked/non-sending domains:** Set `v=spf1 -all` and `v=DMARC1; p=reject; sp=reject;` so attackers cannot spoof unused domains.

## Single-domain vs. bulk domain audits

**Single domain (free, instant):** [Free Browser SPF, DKIM & DMARC Checker](../../tools/email-security-checker/) or [Public Remote MCP Server](../../mcp/remote/) (`audit_email_security`).

**Bulk audits (50–10,000 domains in Excel/CSV, plus BIMI & MTA-STS):** [Bulk Email Domain Security Checker on Apify](../../apify/email-domain-security-checker/) or [Panda Web Security Tools MCP Server](../../mcp/panda-web-security-tools/) ([transparent pricing](../../pricing.html)).

See more public-data tools on the [Panda Federation homepage](/) and in the [Apify Actor catalog](/apify.html). If several agents run these audits on one Linux machine, [Quiet File Team](/quiet-file-team/) can coordinate their handoffs.

# Free SPF, DKIM & DMARC Checker (Live DNS) · Panda Federation

Source: https://pandafederation.com/tools/email-security-checker/

Free Email Security Tool · Live DNS-over-HTTPS + Offline Linter

# Free SPF, DKIM & DMARC Checker

Audit any domain's live **SPF** (with recursive RFC 7208 lookup counting), **DMARC**, **DKIM** selectors, **MX** mail provider, **MTA-STS**, and **TLS-RPT** records right in your browser — or lint raw TXT records completely offline.

**What this tool is (and is not):** a 100% free, no-signup browser DNS checker and offline record linter that queries public DNS-over-HTTPS directly from your browser. It does **not** send test emails, access mailboxes, store your domain queries on our servers, or run bulk audits of hundreds of domains. For bulk CSV/Excel audits, API runs, or AI-agent MCP workflows, see the [Apify Actor & GitHub MCP server](#bulk-api) below.
Live Domain Check (DNS)Offline Record Linter (Zero Network)Try a live sample:pandafederation.comgithub.comstripe.comcloudflare.com

Paste any raw `v=spf1`, `v=DMARC1;`, or `v=DKIM1;` TXT record to validate syntax, tags, qualifiers, and key strength 100% offline with zero network calls.
Raw SPF, DMARC, or DKIM TXT recordLint Record OfflineBroken SPF (+all & ptr)Weak DMARC (p=none, pct=50)Revoked DKIM (empty p=)

## Need bulk domain audits (100s–10,000s of domains), Excel/CSV, or MCP access?

This free browser tool checks one domain at a time. For bulk prospect lists, client portfolios, scheduled deliverability monitoring, BIMI checks, and Excel/CSV exports, use Panda Federation's public **SPF, DKIM & DMARC Checker** Apify Actor or our open-source **Panda Web Security Tools** MCP server. Transparent pay-per-event pricing on Apify: **$0.002 per domain checked** on the free Apify plan (down to $0.0014 on paid Apify plans) + $0.00005 Actor start; unresolvable domains are free.
[Run Bulk Checker on Apify Store](https://apify.com/pandadad0214/email-domain-security-checker)[MCP Server on GitHub](https://github.com/pandadad0214/panda-web-security-tools)[Browse all Apify Tools](../../apify.html)

```
curl -X POST "https://api.apify.com/v2/acts/pandadad0214~email-domain-security-checker/run-sync-get-dataset-items?token=YOUR_APIFY_TOKEN" -H "Content-Type: application/json" -d '{"domains": ["pandafederation.com", "github.com", "stripe.com"]}'
```

## Email Authentication Quick Reference

The audit report includes an overall verdict. If SPF or DMARC does not prevent spoofing, the score is capped at 74 (B-). If DNS lookups fail, the audit is marked incomplete and the score is capped at 89 (A-).

- Standard | DNS Host | Key Setting / Rule | What It Does
- **SPF** (RFC 7208) | `@` (root domain TXT) | `-all` (hardfail) / `~all` (softfail) · Max **10 DNS lookups** | Lists authorized sending IPs & providers. Multiple SPF records or >10 recursive lookups cause a `permerror`; `+all` lets anyone spoof you.
- **DMARC** (RFC 7489) | `_dmarc.domain.com` | `p=none` → `p=quarantine` → `p=reject` + `rua=mailto:` | Tells receiving servers how to handle mail that fails SPF & DKIM alignment, and where to send daily XML aggregate reports.
- **DKIM** (RFC 6376) | `selector._domainkey.domain.com` | 2048-bit RSA or Ed25519 public key (`p=`) | Cryptographically signs outgoing emails so receivers can verify the message was not forged or altered in transit. Empty `p=` revokes a key.
- **MTA-STS & TLS-RPT** | `_mta-sts` & `_smtp._tls` | `v=STSv1` / `v=TLSRPTv1` | Enforces encrypted TLS delivery between mail servers and reports TLS negotiation failures.

## Frequently Asked Questions

### What does the RFC 7208 10-DNS-lookup limit mean for SPF?

RFC 7208 §4.6.4 limits SPF evaluation to at most 10 DNS-querying mechanisms (`include`, `a`, `mx`, `ptr`, `exists`, and `redirect=`) across the entire recursive include tree. Exceeding 10 lookups causes an SPF `permerror`, which makes SPF fail even for legitimate mail. Mechanisms `ip4`, `ip6`, `all`, and `exp` do not count toward the 10-lookup limit.

### Why did my domain pass SPF and DMARC but show no DKIM selector?

DNS does not allow enumerating all DKIM selectors on a domain. This tool probes 14 common selectors (`google`, `selector1`, `selector2`, `default`, `k1`, `s1`, `s2`, `dkim`, `mail`, `mandrill`, `resend`, `pm`, `fm1`, `zoho`) in parallel. If your provider uses a custom selector name, enter it in the optional custom selector input above (you can find it in the `s=` tag of a `DKIM-Signature` email header).

### Should my DMARC policy be `p=none`, `p=quarantine`, or `p=reject`?

Start with `p=none` plus a `rua=mailto:` reporting address for 1–2 weeks to verify every legitimate sender passes SPF or DKIM alignment. Once reports are clean, upgrade to `p=quarantine` (sends spoofed mail to spam) and finally `p=reject` (strictest spoofing protection).

### Does this tool store my domain queries or send test emails?

No. Live lookups run directly from your browser to public DNS-over-HTTPS resolvers (`dns.google` with `cloudflare-dns.com` fallback), and the Offline Record Linter runs 100% locally with zero network requests. Panda Federation never receives or logs your domain queries and never sends emails.

**More free Panda Federation tools:** [All free tools](../) · [H-1B LCA Sponsor Explorer](../h1b-visa-sponsors/) · [VIN Decoder & NHTSA Recall Lookup](../vin-recall-lookup/) · [US Federal Grants Tracker](../us-federal-grants/) · [US Product Recall Lookup](../us-product-recalls/) · [US HTS Tariff Lookup](../hts-tariff-lookup/) · [International Public Tenders](../intl-public-tenders/) · [CSV & JSON Merge/Dedupe](../dataset-merge-dedupe/) · [Hidden AI Injection Scanner](../hidden-ai-scanner/)

Built by Panda Federation · Live DNS via DNS-over-HTTPS (Google Public DNS & Cloudflare 1.1.1.1) · Updated December 25, 2026.

Want to check who registered a domain or when it expires? Use the free [Domain WHOIS & RDAP Lookup](../domain-whois-lookup/).

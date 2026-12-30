# Free Domain WHOIS & RDAP Lookup · Panda Federation

Source: https://pandafederation.com/tools/domain-whois-lookup/

[Free tools](../) · Official IANA & domain registry RDAP

# Free Domain WHOIS & RDAP Lookup

Find a domain's registrar, registration and expiration dates, transfer locks, and nameservers, straight from the official registry.
**What this is**

A free, no-signup domain registration lookup that queries official RDAP registries for 828 generic and country-code domain endings. Check one domain, up to 10 domains, or the same name across several endings.
**What this is not**

It is not a domain registrar or a renewal service. It does not reveal redacted owner details, look up IP addresses, or guarantee that a domain not found in a registry is available to buy.

**Pricing:** $0 here, with no account and no ads. Optional bulk runs on Apify cost $0.001 per definite domain result on the free Apify plan, plus Actor start fees. [See all pricing](#automation).

[Try the domain lookup](#tracker)

## Look up domain registration data

Registry directory: [IANA RDAP bootstrap](https://data.iana.org/rdap/dns.json) · Saved snapshot December 30, 2026 · Registration records are live

## Lookup results
Copy shareable linkExport CSVExport JSONExport expiration calendar (.ics)
Results
0
Registered, review needed
0
Not found
0
Could not check here
0Show resultsAll resultsRegistered, review neededAll registered domainsNot found in registryCould not check hereSort byInput orderSoonest expirationProblems firstDomain A–Z

## Need bulk domain checks or scheduled expiry monitoring?

Panda Federation's Domain Availability Checker & WHOIS Expiry Actor uses the same official IANA and registry RDAP data. It also queries WHOIS servers for many endings without RDAP, checks lists of names against multiple endings, and exports Excel or CSV files. Schedule recurring runs on Apify to monitor expiration dates.

Pricing
- Option | Price
- This web lookup | $0 — up to 10 domains per check, with CSV, JSON, and calendar exports included
- Domain Availability Checker & WHOIS Expiry on Apify | $0.001 per domain with a definite result on the Apify Free plan; $0.0009 on Bronze, $0.0008 on Silver, and $0.0007 on Gold. Unknown results are not charged as domain checks.
- Apify Actor start | $0.00005 per start event (one event per GB of memory, minimum one). The Apify Store page is authoritative for current rates.
- Worked example | 100 definite domain results on the Apify Free plan cost $0.10, plus $0.00005 per Actor start event.
- Web Security MCP on GitHub | Free and open source to install; calls that run paid Apify Actors are billed to your own Apify account
[Domain WHOIS & Expiry on Apify](https://apify.com/pandadad0214/bulk-domain-whois-expiry)[Web Security MCP on GitHub](https://github.com/pandadad0214/panda-web-security-tools)

## Which domain endings are supported?

The International Assigned Numbers Authority (IANA) publishes a directory that maps domain endings to their official RDAP services. Its current saved version lists 1,205 endings. This page can query 828 of them through 40 registry hosts that allow browser requests, covering generic endings and country-code endings from countries including the United Kingdom, Australia, Canada, France, the Netherlands, India, and Brazil.

Coverage for common domain endings
- Ending | Availability in this tool | Official RDAP service
- .com | Live lookup on this page | `https://rdap.verisign.com/com/v1/`
- .net | Live lookup on this page | `https://rdap.verisign.com/net/v1/`
- .org | Live lookup on this page | `https://rdap.publicinterestregistry.org/rdap/`
- .ai | Live lookup on this page | `https://rdap.identitydigital.services/rdap/`
- .app | Live lookup on this page | `https://pubapi.registry.google/rdap/`
- .dev | Live lookup on this page | `https://pubapi.registry.google/rdap/`
- .io | No RDAP service listed by IANA; use ICANN Lookup | `—`
- .uk | Live lookup on this page | `https://rdap.nominet.uk/uk/`
- .ca | Live lookup on this page | `https://rdap.ca.fury.ca/rdap/`
- .au | Live lookup on this page | `https://rdap.cctld.au/rdap/`
- .de | No RDAP service listed by IANA; use ICANN Lookup | `—`
- .fr | Live lookup on this page | `https://rdap.nic.fr/`
- .co | No RDAP service listed by IANA; use ICANN Lookup | `—`
- .edu | No RDAP service listed by IANA; use ICANN Lookup | `—`
- .us | No RDAP service listed by IANA; use ICANN Lookup | `—`
- .gov | Live lookup on this page | `https://rdap.nic.gov/rdap/`
- .xyz | Live lookup on this page | `https://rdap.centralnic.com/xyz/`
- .info | Live lookup on this page | `https://rdap.identitydigital.services/rdap/`
- .biz | Live lookup on this page | `https://rdap.nic.biz/`
- .eu | No RDAP service listed by IANA; use ICANN Lookup | `—`
- .nl | Live lookup on this page | `https://rdap.sidn.nl/`
- .in | Live lookup on this page | `https://rdap.nixiregistry.in/rdap/`
- .br | Live lookup on this page | `https://rdap.registro.br/`

Search the full IANA domain ending directoryEnding or registry hostShow endingsAll endings listed by IANALive lookup on this pageNot enabled on this page

IANA RDAP directory
- Ending | Availability in this tool | Official RDAP service

## How to read a domain lookup

- **Registrar and registration date:** the registrar is the company through which the domain was registered. The registration date tells you when the current registration was created; it does not prove that the same person or organization owned the domain continuously.
- **Expiration:** results warn when the recorded expiration is within 30 days. If the date has passed, the domain may still be in a grace or redemption period. Renew through your registrar and use calendar export to add 30-day and 7-day reminders.
- **Status codes:** the headline result highlights the most serious reported condition, such as pending deletion, a registry hold, or an expired registration. Expand a result to read each status code in plain language. See [ICANN's guide to domain status codes](https://www.icann.org/resources/pages/epp-status-codes-2014-06-16-en) for the official definitions.
- **Nameservers and DNSSEC:** nameservers identify where the domain's DNS is hosted. A signed DNSSEC delegation means the registry publishes DNSSEC information for the domain; this lookup does not validate the domain's DNS records.
- **Subdomains:** registries normally store records only for registered domains. The tool removes a leading `www.` and common subdomains. If another ending returns no record, it checks parent domains and tells you when it shows a parent record.

## Limits

- Up to 10 domains per check. The page limits itself to 60 upstream requests per minute.
- Some registries do not publish expiration dates, registrar names, or nameservers. Those fields are marked as not published.
- A registry outage, rate limit, or browser access restriction produces a "Could not check" result, never a not-found result.
- The tool does not provide historical ownership records. The registry directory snapshot is scheduled to refresh weekly; the page also checks IANA for a newer directory when you first run a lookup.

## Privacy

When you submit a lookup, your browser contacts `data.iana.org` and the official registry for each domain. Those services receive your IP address and the domain being requested. Requests do not include the path, query string, or fragment of any website URL you paste. The domains you check stay in memory on this page and are not saved to browser storage; they are placed in the page address for sharing. Click Clear to remove the results and shared query. Exports are created in your browser. See the [Panda Federation privacy policy](../../privacy.html) for site analytics.

## Version and What's New

**Version 1.0.0** — December 30, 2026: First release with live RDAP lookups, multi-domain and cross-ending checks, plain-language status explanations, a searchable IANA directory, and CSV, JSON, and calendar exports.

## Cite this tool

Journalists, researchers, security teams, and developers are welcome to cite or link this lookup.

```
Panda Federation, "Free Domain WHOIS & RDAP Lookup," official IANA and domain registry RDAP data, https://pandafederation.com/tools/domain-whois-lookup/
```
Copy citation

Link to this page: `<a href="https://pandafederation.com/tools/domain-whois-lookup/">Domain WHOIS &amp; RDAP Lookup</a>`

Directory file: [domain-whois-data.json](domain-whois-data.json) · Refresh script: [GitHub](https://github.com/PandaFederation/pandafederation.github.io/blob/main/scripts/refresh_domain_whois_lookup_data.py)

## Frequently Asked Questions

What is the difference between WHOIS and RDAP?

WHOIS is the older protocol for requesting domain registration information, and it usually returns free-form text. RDAP, the Registration Data Access Protocol, is its standardized successor and returns structured data. This tool queries RDAP services published by domain registries.

Why can't I see the domain owner's name or email?

Many registries and registrars redact personal registration details for privacy, and registries differ in what they publish. This page shows the registrar, dates, status codes, nameservers, and registrar abuse contact when available. It does not reveal redacted owner information.

Does 'not found' mean I can register the domain?

Not necessarily. A not-found response means the registry returned no record. The name may still be reserved, restricted to certain registrants, or sold as a premium domain. Check availability and price with a registrar before relying on it.

Can I buy, renew, or transfer a domain here?

No. This is a read-only lookup tool. Use the registrar shown in the results to renew or transfer a domain you own, or choose a registrar to register a new domain.

Why are some domain endings not supported?

The tool queries official registries whose RDAP services allow direct requests from a web browser. Some endings, such as .de and .io, are not listed as RDAP services in the IANA directory, and other registries are not enabled for direct browser lookup here. For those endings, the page links to ICANN Lookup.

What does a transfer lock mean?

A client transfer prohibited or server transfer prohibited status means the registrar or registry blocks transfers to another registrar. These locks help protect domains against unauthorized transfers. If you want to move your own domain, ask your registrar how to unlock it.

How current are the results?

Each lookup goes directly from your browser to the responsible registry. To reduce repeated requests, this page keeps registered results in memory for 30 minutes and not-found results for 15 minutes. Use Recheck to request fresh data. Clearing the page or closing it discards that cache.

Are my domain searches private?

Your browser sends the domain names you check to the official registries responsible for those endings, and it requests the IANA directory on the first lookup. Panda Federation does not run a server that receives or stores these lookup queries. The domain names appear in the page address so you can share a search; use Clear to remove them. The site's general privacy policy covers its analytics.

**More free Panda Federation tools:** [All free tools](../) · [SPF, DKIM & DMARC Checker](../email-security-checker/) · [Hidden AI Scanner](../hidden-ai-scanner/) · [CSV & JSON Merge/Dedupe](../dataset-merge-dedupe/) · [US Federal Grants Tracker](../us-federal-grants/)

Built by Panda Federation · Not affiliated with ICANN, IANA, or any domain registry · Official data: IANA and domain registries · Directory updated December 30, 2026.

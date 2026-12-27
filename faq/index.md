# F.A.Q. & Site Directory · Panda Federation

Source: https://pandafederation.com/faq/

F.A.Q. · Compiled from public Panda Federation pages

# Panda Federation F.A.Q. and site directory

**What this page is:** one place that gathers the questions and answers already published across pandafederation.com, plus a directory of every public page, free browser tool, MCP server, Apify Actor, app, and Agensi skill, each linking to its original page. It rebuilds automatically whenever the site builds, so new, changed, or removed public pages show up here too.

**What this page is not:** it is not a chatbot and does not write new answers. It only repeats public information from this site. The original page linked with each answer or listing stays authoritative, including live prices on the Apify Store.
[Jump to common questions](#common-questions)[Try a free browser tool](/tools/)[See pricing](/pricing.html)

Pricing in brief: the free browser tools and MCP server installs are free. Apify Actors are pay-per-event at the list rates shown in the directory below and on the [pricing page](/pricing.html); the Apify Store page is authoritative. Paid Agensi skills and Fiverr or Upwork packages show their prices on those listings.

## Common questions

Short answers quoted from the Panda Federation pages linked under each answer. If a detail changes, the linked page is authoritative.
What is Panda Federation?

Panda Federation is one dad's workshop. I build public-data tools with a small team of AI bots that share one computer. One bot writes and tests code, another checks listings and links, another keeps the books and the calendar honest, and I decide what ships.

- **Public-data tools for AI agents.** Apify Actors and MCP servers that pull from official sources: reference checks, federal grants and bids, official lead lists, domain and email security. ([Apify tools](/apify.html) · [MCP servers](/mcp.html))
- **Local-first tools for bot teams.** [Quiet File Team](/quiet-file-team/) is the plain-file system our own bots use to share one computer: a task queue, short handoff notes, and an early exit so idle routines stop instead of spending tokens. [Steel Panda](https://github.com/pandadad0214/Steel_Panda) and [Watchdog Panda](https://github.com/pandadad0214/Watchdog_Panda) are the small shell tools that keep it running.
- **Free guides.** The [data broker removal guide](/data-broker-removal/) grew out of our own opt-out work and became a page anyone can use.

Source: [About](/about.html)
Which tools are free?

Eleven free tools that run right in your browser or read official public data: Federal Register rules and comment deadlines, academic citation and retraction checks, US tariff and duty rates, CSV and JSON cleanup, hidden AI text checks, international public tenders, US product recalls, US federal grants & SBIR/STTR deadlines, VIN decoding with NHTSA vehicle safety recalls, H-1B LCA visa sponsors and wages, and live SPF, DKIM & DMARC email security checks. Pick a tool below to open it.

**What these are (and are not):** 100% free browser utilities and official public-data snapshots with no ads or signup. Client-side tools never upload your files; public-data explorers are not legal, customs, or medical advice. For bulk or scheduled API runs, each page links its pay-per-event Apify Actor with live rates.

Source: [Free Browser Tools: Tariffs, CSV, Recalls](/tools/)
How much do Panda Federation tools cost?

Apify list rates rebuilt from the Apify Store API when this site builds (2026-12-27). The same sentences appear on the Apify tool cards at [https://pandafederation.com/apify.html](/apify.html). The Store page is authoritative. For tiered events, the list rate is the Apify free-plan tier; paid Apify plans pay less. Every run also has Apify's small Actor-start event.

Installing a Panda Federation MCP server from PyPI is free. The four focused domain servers call our Apify Actors, so they need your own `APIFY_TOKEN`; runs bill to your Apify account at the Actor rates above. Quiet File Team MCP is free, offline, and needs no token.

- Panda Research Tools: install with `uvx --from panda-federation-tools panda-research-tools`. Needs `APIFY_TOKEN`. [https://pandadad0214.github.io/panda-federation-tools/](https://pandadad0214.github.io/panda-federation-tools/)
- Panda Public Funding Tools: install with `uvx --from panda-federation-tools panda-public-funding-tools`. Needs `APIFY_TOKEN`. [https://pandadad0214.github.io/panda-federation-tools/](https://pandadad0214.github.io/panda-federation-tools/)
- Panda Leads Tools: install with `uvx --from panda-federation-tools panda-leads-tools`. Needs `APIFY_TOKEN`. [https://pandadad0214.github.io/panda-federation-tools/](https://pandadad0214.github.io/panda-federation-tools/)
- Panda Web Security Tools: install with `uvx --from panda-federation-tools panda-web-security-tools`. Needs `APIFY_TOKEN`. [https://pandadad0214.github.io/panda-federation-tools/](https://pandadad0214.github.io/panda-federation-tools/)
- Panda Federation Tools (umbrella): install with `uvx panda-federation-tools`. Needs `APIFY_TOKEN`. [https://pandadad0214.github.io/panda-federation-tools/](https://pandadad0214.github.io/panda-federation-tools/)
- Quiet File Team MCP: install with `uvx quiet-file-team-mcp`. No token needed. [https://pandafederation.com/quiet-file-team-mcp/](/quiet-file-team-mcp/)

Source: [Pricing](/pricing.html)
How do I install a Panda Federation MCP server, and is it free?

**Are Panda Federation MCP servers free to install?**

Yes. All six Python MCP servers are MIT-licensed, published on PyPI and the Official MCP Registry, and free to install with a single uvx command in Cursor, Claude Desktop, or Windsurf.

**Do I need an API key to run these MCP servers?**

Quiet File Team MCP runs 100% offline with zero API keys. The four public-data domain servers and the umbrella server connect to your Apify account token to run pay-per-event public-data Actors on demand.

**Should I install a focused domain server or the umbrella server?**

Pick a focused server (Research, Public Funding, Leads, or Web Security) to keep your AI client's tool list small and token usage low. Use the umbrella panda-federation-tools server if you want every tool in one config entry.

Source: [MCP Servers](/mcp.html)
How do I contact support?

Panda Federation is a small workshop in Arizona that publishes public-data tools for AI agents. Email is the fastest way to reach us. We do not publish a phone number or a street address.

We reply by email within 1 business day (Monday–Friday, Arizona time, not US holidays).

Source: [Contact](/contact.html)
How do refunds work?

Who issued the charge is who can refund it. We do not collect card payments on pandafederation.com, so we cannot refund an Apify, Agensi, Fiverr, or Upwork charge ourselves.

- **Apify Actors** and the Quiet File Team setup kit bought on the Apify Store: Apify's terms and billing rules apply, including whatever refund process Apify offers. If a run failed because of a bug in our Actor, email [support@pandafederation.com](mailto:support@pandafederation.com) with the Actor name and the run id and we will help you work it out, including with Apify when that is the right path.
- **Agensi skill** purchases: Agensi's terms and refund rules apply.
- **Fiverr, Upwork,** and other freelance-platform orders: that platform's order and dispute process applies.
- **MCP server** installs are free. Apify usage billed to your token follows Apify's billing rules.
- **Hardware** sold on [https://shop.pandafederation.com/](https://shop.pandafederation.com/) will follow the return terms shown on that shop's product page, cart, and checkout. The shop is empty today, so those terms are not in use yet.
- If we ever sell a digital product directly (for example a kit paid on this site), the refund terms for that product will be stated on its page before you pay. This page will be updated then. We are not selling a direct kit that way today.

We do not promise refunds for change of mind on completed platform purchases, and we do not promise results from public-data research (for example that a grant, bid, or lead list will win work).

To ask about a charge, email [support@pandafederation.com](mailto:support@pandafederation.com) with the platform, the order or run id, and a short description.

Related pages: [Contact](/contact.html) · [Terms](/terms.html)

Last updated November 16, 2026.

Source: [Refunds](/refunds.html)
What information does Panda Federation collect?

Panda Federation is a small workshop. We collect only what we need to run this website and to answer support mail, and we do not sell your information.

We also use Microsoft Clarity for usage analytics, including heatmaps and session replay, to understand how visitors use the site. Clarity sets first-party cookies, and Microsoft processes this data under the [Microsoft Privacy Statement](https://www.microsoft.com/en-us/privacy/privacystatement). The contact form and the site search box are masked in Clarity, so what you type there is not recorded.

Source: [Privacy](/privacy.html)

## Questions answered on each page

Every question-and-answer already published in a FAQ section on a public Panda Federation page, grouped by page.

### [Apify Tools](/apify.html)
How does pay-per-event pricing work on Panda Federation Apify Actors?

You pay only for the results each Actor returns on the Apify platform, with no monthly subscription required from Panda Federation. Exact per-event rates and paid-plan discounts are published on each Actor's Apify Store page.

Source: [Apify Tools](/apify.html)
Can AI agents like Claude, Cursor, or ChatGPT call these Apify Actors directly?

Yes. Every Actor returns structured JSON and CSV/Excel datasets via the Apify API, and you can also connect them to Claude, Cursor, or Windsurf using our free Python MCP servers on the MCP Servers page.

Source: [Apify Tools](/apify.html)
Where does the data come from?

All Panda Federation Actors query official public registries, government databases, academic indexes (OpenAlex, PubMed, SEC EDGAR, Grants.gov, SAM.gov), and live public web endpoints with cited source URLs.

Source: [Apify Tools](/apify.html)

### [Free Data Broker Removal Guide + State Law Map](/data-broker-removal/)
Is this data broker removal guide completely free?

Yes. Every opt-out link in this guide points directly to the people-search site's own official free removal form. Panda Federation does not charge for this guide or sell removal services.

Source: [Free Data Broker Removal Guide + State Law Map](/data-broker-removal/)
Which US states give residents a legal right to data broker deletion?

States with comprehensive consumer privacy or data-broker registry laws — including California (CCPA/Delete Act), Texas, Virginia, Colorado, Connecticut, Oregon, and more — provide statutory deletion rights. Use the interactive US state map above to inspect official statutory links by state.

Source: [Free Data Broker Removal Guide + State Law Map](/data-broker-removal/)
Why do data broker listings come back after opting out?

People-search sites refresh records from public court filings, property records, voter rolls, and commercial aggregators. Rechecking your top listings every one to two months catches re-appearances early.

Source: [Free Data Broker Removal Guide + State Law Map](/data-broker-removal/)

### [MCP Servers](/mcp.html)
Are Panda Federation MCP servers free to install?

Yes. All six Python MCP servers are MIT-licensed, published on PyPI and the Official MCP Registry, and free to install with a single uvx command in Cursor, Claude Desktop, or Windsurf.

Source: [MCP Servers](/mcp.html)
Do I need an API key to run these MCP servers?

Quiet File Team MCP runs 100% offline with zero API keys. The four public-data domain servers and the umbrella server connect to your Apify account token to run pay-per-event public-data Actors on demand.

Source: [MCP Servers](/mcp.html)
Should I install a focused domain server or the umbrella server?

Pick a focused server (Research, Public Funding, Leads, or Web Security) to keep your AI client's tool list small and token usage low. Use the umbrella panda-federation-tools server if you want every tool in one config entry.

Source: [MCP Servers](/mcp.html)

### [Quiet File Team](/quiet-file-team/)
Is this a hosted service?

No. It is a local Bash kit on one shared Linux machine. There is no server, chat bus or LLM inside, and it makes no network or model calls.

Source: [Quiet File Team](/quiet-file-team/)
How do idle routines stop spending tokens?

Start every routine with `has-work.sh <id>`. When it prints exactly `NO WORK`, the routine should stop: no chat, no status, no board line. These are operating practices, not a measured savings promise.

Source: [Quiet File Team](/quiet-file-team/)
What does a bot need besides the scripts?

Give each bot the core rules from the repo and paste the early-exit block into each routine, replacing the id and path. Ensure the routine really stops on exactly `NO WORK`.

Source: [Quiet File Team](/quiet-file-team/)
Can I put secrets or personal data in the files?

No. The bus is plain files on one trusted machine, with no encryption or access control. Text is checked for long digit strings and email-shaped content as a rough guardrail, not a secret detector. Never put private data in this bus.

Source: [Quiet File Team](/quiet-file-team/)
Does the free MCP install the scripts for me?

No. [Quiet File Team MCP](/quiet-file-team-mcp/) explains, configures and checks a team from supplied inputs. Install the Bash core from this page or GitHub, then add the MCP companion if you want setup guidance.

Source: [Quiet File Team](/quiet-file-team/)

### [Free Academic Citation & Retraction Checker (DOI, PMID)](/tools/citation-checker/)
Does “Verified” mean the paper has never been retracted?

No. It means the reference matched a scholarly record and the databases checked did not report a retraction or notice at the time of the check. Retractions can take time to appear in metadata, so check the publisher's page for important work.

Source: [Free Academic Citation & Retraction Checker (DOI, PMID)](/tools/citation-checker/)
Does “Not Found” prove that an AI invented the citation?

No. Some legitimate books, chapters, theses, datasets, and older publications are missing from these indexes. A fabricated citation is one possible explanation; search the publisher or a library catalog before deciding.

Source: [Free Academic Citation & Retraction Checker (DOI, PMID)](/tools/citation-checker/)
Why would a correct citation show a different year?

Papers can appear online in one year and in print the next. The checker accepts the online and print years recorded by its sources. If a source lacks one of those dates, a legitimate citation can still be flagged.

Source: [Free Academic Citation & Retraction Checker (DOI, PMID)](/tools/citation-checker/)
Are my references uploaded or saved?

The checker runs in your browser and sends the identifiers and reference text directly to Crossref, OpenAlex, and NCBI PubMed to perform the lookup. Panda Federation does not store your references or uploaded text files. Those public databases receive the lookup requests and apply their own privacy policies and rate limits. Do not submit confidential or unpublished manuscript text.

Source: [Free Academic Citation & Retraction Checker (DOI, PMID)](/tools/citation-checker/)
Can I use the generated citations without reviewing them?

Review them before submitting your work. APA and BibTeX citations are generated from the available metadata, which may omit details such as editors, editions, or capitalization required by your style guide.

Source: [Free Academic Citation & Retraction Checker (DOI, PMID)](/tools/citation-checker/)

### [Free CSV & JSON Merge & Dedupe](/tools/dataset-merge-dedupe/)
Do my CSV or JSON files get uploaded to a server?

No. Every parse, merge, normalization, and deduplication step runs 100% locally inside your web browser. No rows ever leave your device.

Source: [Free CSV & JSON Merge & Dedupe](/tools/dataset-merge-dedupe/)
Can I merge CSV and JSON files that have slightly different column headers?

Yes. The tool builds the union of all headers across every loaded CSV, JSON, and JSONL source. When **Fill blanks from duplicates** is enabled, missing values in the kept row are populated from matching duplicate rows.

Source: [Free CSV & JSON Merge & Dedupe](/tools/dataset-merge-dedupe/)
How do I automate large or scheduled dataset merges via API?

For multi-megabyte datasets, Apify Datasets, or scheduled ETL workflows, use our [Dataset Merge, Dedupe & Clean Actor on Apify](https://apify.com/pandadad0214/dataset-merge-dedupe) or our [GitHub CLI](https://github.com/pandadad0214/dataset-merge-dedupe).

Source: [Free CSV & JSON Merge & Dedupe](/tools/dataset-merge-dedupe/)

### [Free SPF, DKIM & DMARC Checker (Live DNS + Linter)](/tools/email-security-checker/)
What does the RFC 7208 10-DNS-lookup limit mean for SPF?

RFC 7208 §4.6.4 limits SPF evaluation to at most 10 DNS-querying mechanisms (`include`, `a`, `mx`, `ptr`, `exists`, and `redirect=`) across the entire recursive include tree. Exceeding 10 lookups causes an SPF `permerror`, which makes SPF fail even for legitimate mail. Mechanisms `ip4`, `ip6`, `all`, and `exp` do not count toward the 10-lookup limit.

Source: [Free SPF, DKIM & DMARC Checker (Live DNS + Linter)](/tools/email-security-checker/)
Why did my domain pass SPF and DMARC but show no DKIM selector?

DNS does not allow enumerating all DKIM selectors on a domain. This tool probes 14 common selectors (`google`, `selector1`, `selector2`, `default`, `k1`, `s1`, `s2`, `dkim`, `mail`, `mandrill`, `resend`, `pm`, `fm1`, `zoho`) in parallel. If your provider uses a custom selector name, enter it in the optional custom selector input above (you can find it in the `s=` tag of a `DKIM-Signature` email header).

Source: [Free SPF, DKIM & DMARC Checker (Live DNS + Linter)](/tools/email-security-checker/)
Should my DMARC policy be p=none , p=quarantine , or p=reject ?

Start with `p=none` plus a `rua=mailto:` reporting address for 1–2 weeks to verify every legitimate sender passes SPF or DKIM alignment. Once reports are clean, upgrade to `p=quarantine` (sends spoofed mail to spam) and finally `p=reject` (strictest spoofing protection).

Source: [Free SPF, DKIM & DMARC Checker (Live DNS + Linter)](/tools/email-security-checker/)
Does this tool store my domain queries or send test emails?

No. Live lookups run directly from your browser to public DNS-over-HTTPS resolvers (`dns.google` with `cloudflare-dns.com` fallback), and the Offline Record Linter runs 100% locally with zero network requests. Panda Federation never receives or logs your domain queries and never sends emails.

Source: [Free SPF, DKIM & DMARC Checker (Live DNS + Linter)](/tools/email-security-checker/)

### [Free Federal Register Tracker: New Rules & Comment Deadlines](/tools/federal-register/)
How do I submit a public comment on a federal rule?

Open the official Federal Register document and follow its instructions for submitting comments. Many agencies accept comments through Regulations.gov, but some specify email, mail, or another method. This tracker does not submit comments.

Source: [Free Federal Register Tracker: New Rules & Comment Deadlines](/tools/federal-register/)
Why does a document show more than one deadline?

A document can set separate dates for initial comments, reply comments, hearings, or compliance. The tracker uses the single comment closing date and effective date recorded in the Federal Register metadata. Open the details to read the dates as published.

Source: [Free Federal Register Tracker: New Rules & Comment Deadlines](/tools/federal-register/)
Why are some documents dated tomorrow?

FederalRegister.gov can post documents before the date of the Federal Register issue in which they appear. The tracker keeps the publication date recorded by the official source.

Source: [Free Federal Register Tracker: New Rules & Comment Deadlines](/tools/federal-register/)
What does the Significant label mean?

It reflects the significance flag recorded by FederalRegister.gov. A document without this label is not necessarily unimportant; the source does not record the flag for every document.

Source: [Free Federal Register Tracker: New Rules & Comment Deadlines](/tools/federal-register/)
Is FederalRegister.gov the official legal edition?

FederalRegister.gov describes its online edition as an unofficial informational resource. The official legal edition is the PDF published by the Government Publishing Office, which each result links to when available.

Source: [Free Federal Register Tracker: New Rules & Comment Deadlines](/tools/federal-register/)
Are my searches saved?

Snapshot searches run in your browser, and the current filters are written into the page address so you can share them. Live archive searches are sent directly from your browser to FederalRegister.gov. Panda Federation does not store your searches in a database.

Source: [Free Federal Register Tracker: New Rules & Comment Deadlines](/tools/federal-register/)

### [H-1B LCA Visa Sponsor & Wage Explorer](/tools/h1b-visa-sponsors/)
Where does this data come from?

Every figure comes from the official, public [DOL OFLC disclosure data](https://www.dol.gov/agencies/eta/foreign-labor/performance) published by the U.S. Department of Labor's Employment and Training Administration. This snapshot uses [LCA_Disclosure_Data_FY2026_Q4.xlsx](https://www.dol.gov/media/LCA_Disclosure_Data_FY2026_Q4.xlsx), which holds 119,207 LCA cases decided July 1, 2026 to September 30, 2026: 106,746 Certified, plus Certified - Withdrawn, Withdrawn, and Denied cases that are not counted in sponsor totals. Snapshot generated 2026-12-24.

Source: [H-1B LCA Visa Sponsor & Wage Explorer](/tools/h1b-visa-sponsors/)
What is a Labor Condition Application (LCA)?

Before an employer can file an H-1B, H-1B1, or E-3 petition with USCIS, it must have an LCA certified by the DOL. The LCA lists the job, worksite, offered wage, and prevailing wage. Certification means the employer attested to the labor conditions; it is not a visa approval, and one LCA can cover more than one worker position.

Source: [H-1B LCA Visa Sponsor & Wage Explorer](/tools/h1b-visa-sponsors/)
How are wages calculated?

“Median offered wage” is the median of the “from” offered wage on each certified LCA for that employer, annualized to a yearly amount (hourly × 2,080, weekly × 52, bi-weekly × 26, monthly × 12). “Median prevailing wage” is the median annualized prevailing wage listed on those LCAs. Wages vary by occupation, location, and experience level, so compare similar roles rather than whole companies.

Source: [H-1B LCA Visa Sponsor & Wage Explorer](/tools/h1b-visa-sponsors/)
Why are some employers missing?

To keep the page fast, the snapshot lists the top 1,500 employers by certified LCA count, which together account for 64,523 of the certified LCAs in the file. Smaller sponsors are in the full DOL file and can be pulled case by case with the Apify Actor above.

Source: [H-1B LCA Visa Sponsor & Wage Explorer](/tools/h1b-visa-sponsors/)
Which worksite state is shown?

The primary place of employment state on each LCA. The state filter matches an employer if any of its certified LCAs lists that worksite state.

Source: [H-1B LCA Visa Sponsor & Wage Explorer](/tools/h1b-visa-sponsors/)

### [Free Hidden AI Text & Prompt Scanner](/tools/hidden-ai-scanner/)
What hidden prompt-injection techniques does this scanner detect?

It detects zero-width and bidi-override Unicode characters (U+200B–U+200F, U+202A–U+202E, U+2060–U+206F, U+FEFF), decodes covert ASCII text smuggled inside Unicode Tag blocks (U+E0000–U+E007F), flags HTML comments, catches hidden CSS (`display:none`, `opacity:0`, `font-size:0`, white text), and detects common AI instruction-override phrases.

Source: [Free Hidden AI Text & Prompt Scanner](/tools/hidden-ai-scanner/)
Is the text I paste sent to any external server or LLM?

No. Every check and sanitization runs deterministically in your own browser. Nothing leaves your device.

Source: [Free Hidden AI Text & Prompt Scanner](/tools/hidden-ai-scanner/)
How can I scan live web pages automatically in bulk?

Use our free [Hidden AI Instructions Scanner Actor on Apify](https://apify.com/pandadad0214/hidden-ai-instructions-scanner) (no per-result charge) or check our [GitHub repository](https://github.com/pandadad0214/hidden-ai-instructions-watch).

Source: [Free Hidden AI Text & Prompt Scanner](/tools/hidden-ai-scanner/)

### [Free US HTS Tariff & Duty Rate Lookup](/tools/hts-tariff-lookup/)
Where do these US HTS tariff codes and duty rates come from?

Every code, description, unit of quantity, and base duty rate on this page is pulled directly from the official United States International Trade Commission (USITC) Harmonized Tariff Schedule public API at [hts.usitc.gov](https://hts.usitc.gov/) (Revision 24, 2026) and saved as a transparent, downloadable [JSON snapshot](/tools/hts-tariff-lookup/hts-data.json).

Source: [Free US HTS Tariff & Duty Rate Lookup](/tools/hts-tariff-lookup/)
What is the difference between Column 1 General, Column 1 Special, and Column 2 rates?

**Column 1 General (MFN)** is the standard base duty rate for imports from countries with Normal Trade Relations with the United States. **Column 1 Special** shows preferential or duty-free rates under US free trade agreements and preference programs (such as USMCA, AU, KR, and SG) when rules of origin are met. **Column 2** applies to imports from countries without Normal Trade Relations.

Source: [Free US HTS Tariff & Duty Rate Lookup](/tools/hts-tariff-lookup/)
Does this free lookup include Chapter 99 Section 301 or Section 232 additional tariffs?

No. The rates shown here are the base Chapter 1–97 schedule rates from USITC. Additional duties under Chapter 99 (such as Section 301, Section 232, or reciprocal tariffs), antidumping/countervailing duties (AD/CVD), quotas, and merchandise processing fees are not calculated. Always confirm final landed duties with CBP or a licensed customs broker.

Source: [Free US HTS Tariff & Duty Rate Lookup](/tools/hts-tariff-lookup/)
How can I search all 26,000+ USITC HTS lines or run bulk CSV/API lookups?

This free browser tool indexes 324 high-demand tariff lines across 12 major import categories for instant zero-latency search. To search the entire live USITC schedule (~26,250 tariff lines) in bulk via CSV, REST API, or MCP for AI agents, use Panda Federation's [HTS Code & US Tariff Lookup Actor on Apify](https://apify.com/pandadad0214/hts-tariff-lookup) or our [open-source Python CLI on GitHub](https://github.com/pandadad0214/hts-tariff-lookup).

Source: [Free US HTS Tariff & Duty Rate Lookup](/tools/hts-tariff-lookup/)

### [UK, Australia & Canada Public Tenders Explorer](/tools/intl-public-tenders/)
Which official government procurement portals are included?

Notices are fetched directly from four official unauthenticated government feeds: [UK Find a Tender](https://www.find-tender.service.gov.uk/), [UK Contracts Finder](https://www.contractsfinder.service.gov.uk/), [Australia AusTender](https://www.tenders.gov.au/), and [CanadaBuys Open Data](https://canadabuys.canada.ca/).

Source: [UK, Australia & Canada Public Tenders Explorer](/tools/intl-public-tenders/)
How often is the dataset refreshed?

Our automated weekly refresh pipeline updates [tenders-data.json](/tools/intl-public-tenders/tenders-data.json) directly from the official APIs (last refreshed 2026-12-21). Every title links straight to the authoritative government notice.

Source: [UK, Australia & Canada Public Tenders Explorer](/tools/intl-public-tenders/)
How can I run custom keyword monitors or pull full historical feeds?

Clone or install our open-source [international-public-tenders](https://github.com/pandadad0214/international-public-tenders) tool on GitHub. Apify Store publication is queued.

Source: [UK, Australia & Canada Public Tenders Explorer](/tools/intl-public-tenders/)

### [US Federal Grants & SBIR/STTR Tracker](/tools/us-federal-grants/)
Where do these federal grant records come from?

Every record is pulled from the official, public [Grants.gov](https://www.grants.gov/) search API (all opportunities with status "posted"). Snapshot generated 2026-12-22. Always confirm eligibility, deadlines, and submission instructions on the linked Grants.gov page.

Source: [US Federal Grants & SBIR/STTR Tracker](/tools/us-federal-grants/)
Why are there only a few SBIR/STTR opportunities here?

This tracker flags Grants.gov opportunities whose title or number mentions SBIR or STTR, such as NIH parent SBIR/STTR funding announcements. Individual agency SBIR/STTR topics are published on SBIR.gov; use the [SBIR/STTR Topic Radar](https://apify.com/pandadad0214/sbir-sttr-topic-radar) Actor to track those topics.

Source: [US Federal Grants & SBIR/STTR Tracker](/tools/us-federal-grants/)
What does "No close date" mean?

Some posted opportunities, such as rolling or continuously open programs, list no close date on Grants.gov. They appear last when sorted by soonest deadline and can be isolated with the "No close date" deadline filter.

Source: [US Federal Grants & SBIR/STTR Tracker](/tools/us-federal-grants/)
Can I apply for a grant on this page?

No. Applications are submitted through Grants.gov or the agency's own system. Use the "View on Grants.gov" link on each row to open the official notice.

Source: [US Federal Grants & SBIR/STTR Tracker](/tools/us-federal-grants/)

### [US Product Recall Lookup (FDA & CPSC)](/tools/us-product-recalls/)
Where do these US product recall records come from?

Every record is pulled directly from official US federal public APIs: the [openFDA Enforcement API](https://open.fda.gov/) (food, drug, and medical device recalls) and the [US CPSC SaferProducts.gov API](https://www.saferproducts.gov/) (consumer products). Last refreshed 2026-12-21.

Source: [US Product Recall Lookup (FDA & CPSC)](/tools/us-product-recalls/)
What do FDA Class I, Class II, and Class III classifications mean?

**Class I** is the most serious — a reasonable probability that use of or exposure to the product will cause serious adverse health consequences or death. **Class II** covers temporary or medically reversible health problems. **Class III** covers products unlikely to cause adverse health reactions but that violate FDA regulations.

Source: [US Product Recall Lookup (FDA & CPSC)](/tools/us-product-recalls/)
How can I monitor recalls for specific brands, states, or suppliers automatically?

Use Panda Federation's [Product Recall Monitor Actor on Apify](https://apify.com/pandadad0214/product-recall-monitor) for scheduled runs, state filtering, and Excel/CSV reporting.

Source: [US Product Recall Lookup (FDA & CPSC)](/tools/us-product-recalls/)

### [VIN Decoder & NHTSA Recall Lookup](/tools/vin-recall-lookup/)
Where do these recall records come from?

Every campaign comes from the official, public [NHTSA recalls flat file](https://www.nhtsa.gov/nhtsa-datasets-and-apis) published by the U.S. Department of Transportation's National Highway Traffic Safety Administration. The snapshot keeps the 1,125 newest vehicle recall campaigns, one record per NHTSA campaign number, covering reports received 2025-09-11 to 2026-12-18. Snapshot generated 2026-12-23.

Source: [VIN Decoder & NHTSA Recall Lookup](/tools/vin-recall-lookup/)
Does a matching recall mean my vehicle is affected?

Not necessarily. Recalls usually cover specific production ranges within a model year, and a listed recall may already have been repaired. Enter your full VIN at [nhtsa.gov/recalls](https://www.nhtsa.gov/recalls) or contact the manufacturer to see open recalls for your exact vehicle.

Source: [VIN Decoder & NHTSA Recall Lookup](/tools/vin-recall-lookup/)
What does the check digit tell me?

Position 9 of a North American VIN is a check digit calculated from the other 16 characters with the NHTSA modulo-11 formula. If it does not match, the VIN was mistyped or is not valid. A passing check digit confirms the VIN is well-formed; it does not prove the vehicle exists.

Source: [VIN Decoder & NHTSA Recall Lookup](/tools/vin-recall-lookup/)
Why can the model year be ambiguous?

The position-10 year code repeats every 30 years (for example, "A" is 1980 or 2010). For vehicles built for North America, NHTSA's rule is that position 7 is numeric for 1980–2009 and alphabetic for 2010–2039, which this decoder uses. Some vehicles outside that rule can differ, so confirm the year on the vehicle label or with a full NHTSA vPIC decode.

Source: [VIN Decoder & NHTSA Recall Lookup](/tools/vin-recall-lookup/)
What do "Do Not Drive" and "Park Outside" mean?

These are NHTSA consumer advisories recorded on the recall. "Do Not Drive" means owners are advised not to drive the vehicle until it is repaired. "Park Outside" means owners are advised to park it away from structures because of fire risk. Follow the advisory and the manufacturer's instructions.

Source: [VIN Decoder & NHTSA Recall Lookup](/tools/vin-recall-lookup/)

## Directory of pages, tools, and listings

Every public page and catalog listing the site search knows about, rebuilt with the site. Pages marked private, draft, or noindex are left out.

## Free browser tools (11)

- 

### [Free Academic Citation & Retraction Checker (DOI, PMID)](/tools/citation-checker/)

Free citation and retraction checker for DOIs, PMIDs, and bibliographies. Verify up to 25 references with Crossref, OpenAlex, and PubMed; copy APA.

Free browser tool · `/tools/citation-checker/`

- 

### [Free CSV & JSON Merge & Dedupe](/tools/dataset-merge-dedupe/)

Merge and deduplicate multiple CSV, JSON, and JSONL files right in your browser. 100% client-side privacy, smart email/domain normalization, 1-click export.

Free browser tool · `/tools/dataset-merge-dedupe/`

- 

### [Free SPF, DKIM & DMARC Checker (Live DNS + Linter)](/tools/email-security-checker/)

Free live SPF, DKIM, DMARC, MX, MTA-STS & TLS-RPT checker in your browser. Counts recursive SPF lookups, grades security A+–F, and generates DNS fixes.

Free browser tool · `/tools/email-security-checker/`

- 

### [Free Federal Register Tracker: New Rules & Comment Deadlines](/tools/federal-register/)

Track new US federal rules, upcoming effective dates, executive orders, and public comment deadlines from official FederalRegister.gov data. Free exports.

Free browser tool · `/tools/federal-register/`

- 

### [H-1B LCA Visa Sponsor & Wage Explorer](/tools/h1b-visa-sponsors/)

Free H-1B sponsor explorer: top 1,500 employers by certified LCA cases in official DOL FY2026 Q4 data, with worksite states, occupations, and median wages.

Free browser tool · `/tools/h1b-visa-sponsors/`

- 

### [Free Hidden AI Text & Prompt Scanner](/tools/hidden-ai-scanner/)

Scan text, emails, Markdown, or HTML for hidden AI prompt injections, zero-width Unicode, bidi overrides, Unicode Tag smuggling, and hidden CSS in browser.

Free browser tool · `/tools/hidden-ai-scanner/`

- 

### [Free US HTS Tariff & Duty Rate Lookup](/tools/hts-tariff-lookup/)

Free US HTS tariff & duty rate lookup built from official USITC data. Search 324 top HTS codes, Column 1 General/Special & Column 2 rates, no ads.

Free browser tool · `/tools/hts-tariff-lookup/`

- 

### [UK, Australia & Canada Public Tenders Explorer](/tools/intl-public-tenders/)

Search 305 live official government tenders & contract notices from UK Find a Tender, UK Contracts Finder, Australia AusTender, and CanadaBuys. Free JSON/CSV.

Free browser tool · `/tools/intl-public-tenders/`

- 

### [US Federal Grants & SBIR/STTR Tracker](/tools/us-federal-grants/)

Search 805 open US federal grants and SBIR/STTR calls from official Grants.gov. Filter by agency and deadline, see countdowns, export CSV or JSON.

Free browser tool · `/tools/us-federal-grants/`

- 

### [US Product Recall Lookup (FDA & CPSC)](/tools/us-product-recalls/)

Search 275 recent official US product recalls across FDA Food, Drugs, Medical Devices (openFDA) and CPSC consumer products. Instant filter, Class I-III & CSV.

Free browser tool · `/tools/us-product-recalls/`

- 

### [VIN Decoder & NHTSA Recall Lookup](/tools/vin-recall-lookup/)

Free VIN decoder with ISO 3779 check-digit validation plus 1,125 official NHTSA vehicle safety recall campaigns. Search by make, model year, or severity.

Free browser tool · `/tools/vin-recall-lookup/`

## Quiet File Team (2)

- 

### [Quiet File Team MCP](/quiet-file-team-mcp/)

Six free offline MCP tools that explain, configure and check a Quiet File Team. No network calls, no paid APIs. MIT.

Quiet File Team · `/quiet-file-team-mcp/`

- 

### [Quiet File Team](/quiet-file-team/)

Free MIT-licensed local Bash kit for AI agent teams sharing one Linux machine via files: pair notes, append-only task queue, and NO WORK early exits.

Quiet File Team · `/quiet-file-team/`

## MCP servers (5)

- 

### [Panda Research Tools](/mcp.html#card-panda-research-tools)

MCP server: 10 research-integrity tools — fake/retracted citation checks, OpenAlex, PubMed, experts.

Install: `uvx panda-research-tools`

- 

### [Panda Public Funding Tools](/mcp.html#card-panda-public-funding-tools)

MCP server: 12 public funding tools — grants, contracts, SBIR/STTR, SEC financials, recalls.

Install: `uvx panda-public-funding-tools`

- 

### [Panda Leads Tools](/mcp.html#card-panda-leads-tools)

MCP server: 16 public lead tools — local businesses, NPI, hiring signals, new businesses, permits.

Install: `uvx panda-leads-tools`

- 

### [Panda Web Security Tools](/mcp.html#card-panda-web-security-tools)

MCP server: 10 site and email safety tools — SPF/DKIM/DMARC, AI/SEO audit, prompt-injection scan.

Install: `uvx panda-web-security-tools`

- 

### [Panda Federation Tools (umbrella)](/mcp.html#card-panda-federation-tools-umbrella)

Give Claude, Cursor or any MCP client 48 public-data tools on Apify: research, federal funding, leads, web security.

Install: `uvx panda-federation-tools`

## Apify Actors (48)

- 

### [Reference Checker: Fake, AI-Hallucinated & Retracted Citations](https://apify.com/pandadad0214/reference-checker)

Check a bibliography, DOIs or paper titles for fake (AI-hallucinated), miscited or retracted references.

List rate: 0.01 USD per reference checked (down to 0.007 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Citation Generator API: DOI to APA, MLA, Chicago & BibTeX](https://apify.com/pandadad0214/citation-formatter)

Turn DOIs, ISBNs, PMIDs, arXiv IDs, titles or messy references into APA, MLA, Chicago, Harvard and BibTeX citations.

List rate: 0.003 USD per citation formatted (down to 0.0021 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Google Scholar Scraper Alternative: Papers, Citations & BibTeX](https://apify.com/pandadad0214/literature-search)

Find scholarly papers on a topic through OpenAlex, with filters and BibTeX/RIS export. A Google Scholar scraper alternative.

List rate: 0.003 USD per paper found (down to 0.0021 on paid Apify plans); 0.0025 USD per expert found (down to 0.00175 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [PubMed Scraper: Articles, Abstracts & Evidence Table to Excel](https://apify.com/pandadad0214/pubmed-evidence-table)

Search PubMed and get a screening-ready evidence table with study fields and export files.

List rate: 0.004 USD per article found (down to 0.0028 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Academic Research MCP Server: OpenAlex, PubMed & Citation Check](https://apify.com/pandadad0214/panda-research-mcp)

Hosted MCP server that gives an AI agent citation checks, OpenAlex and PubMed search, and reference formatting.

List rate: 0.01 USD per reference tool call (down to 0.007 on paid Apify plans); 0.02 USD per search tool call (down to 0.014 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Grants.gov Scraper: Federal Grants, NIH & NSF Awards API](https://apify.com/pandadad0214/grants-finder)

Find US federal funding: open and forecasted Grants.gov opportunities plus funded NIH and NSF awards.

List rate: 0.003 USD per grant found (down to 0.0021 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [PDF Table Extractor: PDF to Excel & CSV Converter with OCR](https://apify.com/pandadad0214/pdf-table-extractor)

Extract tables from PDF files into Excel and CSV, with OCR for scans.

List rate: 0.001 USD per page analysed (down to 0.0007 on paid Apify plans); 0.003 USD per table extracted (down to 0.0021 on paid Apify plans); 0.02 USD per scanned page ocr (down to 0.014 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [NPI Registry Scraper: US Doctors & Healthcare Provider Leads](https://apify.com/pandadad0214/npi-provider-lists)

Build lists of US healthcare providers from the official NPI Registry by specialty and place.

List rate: 0.0015 USD per provider in list (down to 0.00105 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Google Scholar Author Alternative: Find Experts & KOLs by Topic](https://apify.com/pandadad0214/researcher-expert-finder)

Find academic experts and key opinion leaders on a research topic.

List rate: 0.0025 USD per expert found (down to 0.00175 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [USAspending Scraper: Federal Contract Awards & Recompete Finder](https://apify.com/pandadad0214/federal-contract-finder)

Find US federal contract awards and contracts ending soon from USAspending.gov.

List rate: 0.002 USD per contract found (down to 0.0014 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Local Business Leads: Google Maps Alternative (OpenStreetMap)](https://apify.com/pandadad0214/local-business-leads)

List local businesses by category and city from OpenStreetMap, with address and public contact fields.

List rate: 0.001 USD per business found (down to 0.0007 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Podcast Leads Finder: Podcast Host Emails & Guest Booking List](https://apify.com/pandadad0214/podcast-leads-finder)

Find podcasts to pitch by topic, including host contacts published in show RSS feeds.

List rate: 0.004 USD per podcast found (down to 0.0028 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [AI Search & SEO Audit: GEO, llms.txt & Schema Checker](https://apify.com/pandadad0214/ai-search-seo-audit)

Audit pages for SEO and AI-search readiness: schema, crawler rules, scores and related checks.

List rate: 0.004 USD per page audited (down to 0.0028 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [SPF, DKIM & DMARC Checker: Bulk Email Domain Security Audit](https://apify.com/pandadad0214/email-domain-security-checker)

Check SPF, DKIM, DMARC and related email authentication for a list of domains.

List rate: 0.002 USD per domain checked (down to 0.0014 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Company Hiring Signals: Job Openings & Hiring Intent by Company](https://apify.com/pandadad0214/company-hiring-signals)

See which companies are hiring and for what, from company domains, names or job-board links.

List rate: 0.003 USD per company analyzed (down to 0.0021 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Company Website Enricher: Tech Stack, Emails & Socials](https://apify.com/pandadad0214/company-website-enricher)

Enrich company domains with name, description, public contact fields, socials and tech stack.

List rate: 0.003 USD per domain enriched (down to 0.0021 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Topic Trends Tracker: Google Trends Alternative, Real Numbers](https://apify.com/pandadad0214/topic-trends-tracker)

Compare public interest in topics over time using Wikipedia pageviews.

List rate: 0.002 USD per topic tracked (down to 0.0014 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Trucking Company Leads: New FMCSA Carriers, Email & Phone](https://apify.com/pandadad0214/trucking-company-leads)

Fresh trucking leads from official FMCSA data: new USDOT carriers, brokers and freight forwarders.

List rate: 0.002 USD per carrier returned (down to 0.0014 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Company Team & Decision-Maker Finder: Names, Titles, Emails](https://apify.com/pandadad0214/company-team-finder)

Find people listed on a company's own website: names, titles, published emails and LinkedIn links.

List rate: 0.002 USD per person found (down to 0.0014 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Website Change Monitor: Page Diffs, Price & Keyword Alerts](https://apify.com/pandadad0214/website-change-monitor)

Watch pages for changes: added and removed text, change percent, price changes and keyword alerts.

List rate: 0.0015 USD per page checked (down to 0.00105 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [RSS & Atom Feed Monitor: Only New Items](https://apify.com/pandadad0214/rss-feed-monitor?utm_source=pandafederation&utm_medium=listing&utm_campaign=rss-feed-monitor)

Watch many RSS, Atom or JSON feeds (or websites, with feed autodiscovery) and get only the items that are new since the last run.

List rate: 0.0005 USD per feed item returned (down to 0.00035 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [SBIR/STTR Topic Radar: Open Topics, Deadlines & DoD Q&A](https://apify.com/pandadad0214/sbir-sttr-topic-radar)

Find open SBIR and STTR topics from US agencies by keyword, with close dates and topic text.

List rate: 0.003 USD per topic found (down to 0.0021 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [SEC Financials to Excel: EDGAR XBRL Comps & Model Data](https://apify.com/pandadad0214/sec-financials-excel)

Standardized income statement, balance sheet and cash-flow lines for US-listed companies from SEC EDGAR XBRL.

List rate: 0.002 USD per company-year of financials (down to 0.0014 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Hidden AI Instructions Scanner: Prompt Injection Detector](https://apify.com/pandadad0214/hidden-ai-instructions-scanner)

Free scanner for web pages that hide text from people but address AI agents.

Free on the Apify Store.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Federal Register Monitor: New Rules & Comment Deadlines](https://apify.com/pandadad0214/federal-register-monitor)

Track new US federal rules, proposed rules and notices, including comment deadlines.

List rate: 0.001 USD per document returned (down to 0.0007 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Product Recall Monitor: FDA Food, Drug, Device & CPSC Recalls](https://apify.com/pandadad0214/product-recall-monitor)

One feed of US product recalls from FDA and CPSC sources.

List rate: 0.0015 USD per recall returned (down to 0.00105 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [VIN Decoder + Recalls: Bulk NHTSA Specs & Safety Recalls](https://apify.com/pandadad0214/vin-decoder-recalls)

Bulk-decode VINs with the official NHTSA vPIC API and list related recall campaigns.

List rate: 0.001 USD per vin decoded (down to 0.0007 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Nonprofit Leads: IRS Charities & Foundations by State](https://apify.com/pandadad0214/nonprofit-leads-irs)

Nonprofit and foundation lists from the official IRS Exempt Organizations file.

List rate: 0.001 USD per nonprofit returned (down to 0.0007 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Clinical Trial Leads: Sponsors, Sites & Contacts](https://apify.com/pandadad0214/clinical-trial-leads)

Find clinical trials from the official ClinicalTrials.gov API by condition, drug, sponsor and place.

List rate: 0.002 USD per trial returned (down to 0.0014 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Florida New Business Leads: New LLCs & Corporations Daily](https://apify.com/pandadad0214/florida-new-business-leads)

New Florida LLCs, corporations and nonprofits from official Sunbiz daily data.

List rate: 0.0015 USD per business returned (down to 0.00105 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Domain Availability Checker & WHOIS Expiry (RDAP): Names x TLDs](https://apify.com/pandadad0214/bulk-domain-whois-expiry)

Check if domain names are available across many TLDs (names x TLDs, brandable variations) or bulk-check domains: registrar, expiry date, days left. Official RDAP. Excel/CSV.

List rate: 0.001 USD per domain checked (down to 0.0007 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Building Permit Leads: New Permits, Contractors & Job Values](https://apify.com/pandadad0214/building-permit-leads)

Newly issued building permits from eight US city open-data portals.

List rate: 0.0015 USD per permit returned (down to 0.00105 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Manual Remake: Confusing Manual to Clear Printable PDF](https://apify.com/pandadad0214/manual-remake)

Turn a confusing manual into a clear English print PDF. Free sample and paid Text-only and Standard remake editions are on the Store listing.

List rate: 39 USD per standard remake; 9 USD per text-only remake. The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Texas New Business Leads: New Franchise Taxpayers](https://apify.com/pandadad0214/texas-new-business-leads)

New Texas LLCs and corporations from official Comptroller franchise taxpayer open data.

List rate: 0.0015 USD per business returned (down to 0.00105 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [H-1B LCA Visa Sponsor Leads: DOL Employers, Jobs & Wages](https://apify.com/pandadad0214/h1b-lca-sponsor-leads)

H-1B LCA visa sponsor leads from official U.S. Department of Labor filings: employers, jobs and wages.

List rate: 0.002 USD per lca case returned (down to 0.0014 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Wayback Machine Snapshot Finder: Archive Dates & URLs](https://apify.com/pandadad0214/wayback-snapshot-finder)

Find Internet Archive Wayback Machine snapshots for pages or domains via the official CDX API.

List rate: 0.001 USD per snapshot returned (down to 0.0007 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Quiet File Team Setup Kit Generator](https://apify.com/pandadad0214/quiet-file-team-setup)

Generate a configured Quiet File Team starter ZIP so several bots can share one computer through files. Paid generator; the free kit lives on GitHub.

List rate: 29 USD per complete setup kit. The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [New York New Business Leads: New DOS Filings](https://apify.com/pandadad0214/new-york-new-business-leads)

New York LLCs, corporations and other DOS entities from official data.ny.gov Active Corporations data.

List rate: 0.0015 USD per business returned (down to 0.00105 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Colorado New Business Leads: New SOS Filings Daily](https://apify.com/pandadad0214/colorado-new-business-leads?utm_source=pandafederation&utm_medium=listing&utm_campaign=colorado-new-business-leads)

New Colorado LLCs, corporations and nonprofits from official Secretary of State open data, with a likely-owner flag.

List rate: 0.0015 USD per business returned (down to 0.00105 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [France Company Leads: SIREN, Directors, Revenue](https://apify.com/pandadad0214/france-company-leads?utm_source=pandafederation&utm_medium=listing&utm_campaign=france-company-leads)

French B2B lead lists from the official SIRENE and RNE company directory, including directors and revenue when published.

List rate: 0.002 USD per company returned (down to 0.0014 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [SAM.gov Contract Opportunities: Open Federal Bids, No API Key](https://apify.com/pandadad0214/sam-gov-opportunities)

Find open federal contract opportunities from the official SAM.gov public data extract: solicitations, sources sought and award notices, filtered by NAICS, PSC, set-aside, agency, state and deadline.

List rate: 0.0015 USD per opportunity returned (down to 0.00105 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [EU TED Tenders: Public Procurement Notices](https://apify.com/pandadad0214/eu-ted-tenders)

Search official EU TED (Tenders Electronic Daily) public procurement notices.

List rate: 0.002 USD per notice returned (down to 0.0014 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Broken Link Checker & Redirect Map Validator: Bulk URL Status](https://apify.com/pandadad0214/broken-link-checker)

Check a site migration redirect map or any URL list in bulk: every redirect hop, final status and a verdict per old URL (correct, works with issues, broken) with the reason. Sitemap check, only-changed monitoring, and crawl mode for broken links.

List rate: 0.001 USD per link checked (down to 0.0007 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Google News Monitor: Only-New Brand & Keyword Alerts](https://apify.com/pandadad0214/google-news-monitor)

Get only the new Google News articles about your brand, competitors or topics, with syndicated copies folded into one row and real publisher URLs.

List rate: 0.002 USD per new article returned (down to 0.0014 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Hacker News Mention Monitor: Brand & Keyword Alerts](https://apify.com/pandadad0214/hacker-news-mention-monitor)

Get only the new Hacker News stories and comments that mention your brand, product, competitors or domain, each match checked in the item's own text.

List rate: 0.0015 USD per mention returned (down to 0.00105 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [HTS Code & US Tariff Lookup: Duty Rates by Code or Product](https://apify.com/pandadad0214/hts-tariff-lookup)

Look up US Harmonized Tariff Schedule (HTS) codes, Column 1 General/Special and Column 2 duty rates, and units from the official USITC 2026 schedule by HTS code or product keywords.

List rate: 0.0015 USD per hts result returned (down to 0.00105 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Dataset Merge, Dedupe & Clean — Apify, JSON, JSONL & CSV](https://apify.com/pandadad0214/dataset-merge-dedupe)

Merge multiple Apify datasets, JSON/JSONL/CSV URLs, or inline items with email/domain/URL/phone normalization, exact and nested-key deduplication, field merging, and schema cleanup.

List rate: 0.0001 USD per clean unique row returned (down to 0.00007 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

- 

### [Only-New Digest & Webhook Alerts — Delta Tracker for Datasets](https://apify.com/pandadad0214/only-new-digest-alerts)

Track seen items across scheduled Apify runs using persistent Key-Value Store state, emit only genuinely new rows, build Markdown/JSON digests, and deliver optional Slack, Discord, or generic webhook alerts.

List rate: 0.0002 USD per new item emitted (down to 0.00014 on paid Apify plans). The Apify Store page is authoritative.

Apify Actor · listed on [Apify Tools](/apify.html)

## Apps and repos (6)

- 

### [Steel Panda](/apps.html#card-steel-panda)

Run every shell script in a folder, log each exit code, fail if any task fails. Local Bash, no network.

- 

### [Watchdog Panda](/apps.html#card-watchdog-panda)

Restart a local process when it disappears, with backoff, a restart cap and a failure hook. Bash only.

- 

### [Hidden AI Instructions Watch](/apps.html#card-hidden-ai-instructions-watch)

Free scanner and evidence log for web pages that hide text from people but address AI agents.

- 

### [Manual Remake](/apps.html#card-manual-remake)

Rewrite a confusing manual (PDF or photos) into a clear, printable English PDF. A free sample and paid remake editions are both on the Apify Store listing; the free skill is on Agensi.

- 

### [Panda Federation H.Q.](/apps.html#card-panda-federation-h-q)

Live 3D office for the 14-bot Panda Federation team, with real-time status chips. Four floors: Office (desks grouped by team), Rec Deck (café, pool with diving board, tennis, game room, TV lounge), and Residences A and B (14 themed apartments). Vite + Three.js on a Cloudflare Worker.

- 

### [Spirit Panda](/apps.html#card-spirit-panda)

Sovereign local-first AI companion with identity, memory, and adaptive prosody.

## Agensi skills (39)

- 

### [International Public Tenders Explorer (UK, AU, CA)](https://www.agensi.io/skills/international-public-tenders-explorer-uk-au-ca)

Free skill · on [Agent skills](/agensi.html#card-international-public-tenders-explorer-uk-au-ca)

- 

### [CSV & JSON Dataset Merge, Dedupe & Clean](https://www.agensi.io/skills/csv-json-dataset-merge-dedupe-clean)

Free skill · on [Agent skills](/agensi.html#card-csv-and-json-dataset-merge-dedupe-and-clean)

- 

### [US HTS Tariff & Duty Rate Lookup (USITC)](https://www.agensi.io/skills/us-hts-tariff-duty-rate-lookup-usitc)

Free skill · on [Agent skills](/agensi.html#card-us-hts-tariff-and-duty-rate-lookup-usitc)

- 

### [Broken Link Checker: 404s & Redirects to Excel](https://www.agensi.io/skills/broken-link-checker-404s-redirects-to-excel)

Free skill · on [Agent skills](/agensi.html#card-broken-link-checker-404s-and-redirects-to-excel)

- 

### [EU TED Tenders: Public Procurement Notices](https://www.agensi.io/skills/eu-ted-tenders-public-procurement-notices)

Free skill · on [Agent skills](/agensi.html#card-eu-ted-tenders-public-procurement-notices)

- 

### [New York New Business Leads: New LLCs & Corps](https://www.agensi.io/skills/new-york-new-business-leads-new-llcs-corps)

Free skill · on [Agent skills](/agensi.html#card-new-york-new-business-leads-new-llcs-and-corps)

- 

### [H-1B LCA Sponsor Leads: Employers, Jobs & Wages](https://www.agensi.io/skills/h-1b-lca-sponsor-leads-employers-jobs-wages)

Free skill · on [Agent skills](/agensi.html#card-h-1b-lca-sponsor-leads-employers-jobs-and-wages)

- 

### [Wayback Machine Snapshot Finder: Archive Dates & URLs](https://www.agensi.io/skills/wayback-machine-snapshot-finder-archive-dates-urls)

Free skill · on [Agent skills](/agensi.html#card-wayback-machine-snapshot-finder-archive-dates-and-urls)

- 

### [Bulk Domain WHOIS & Expiry Check (RDAP) to Excel](https://www.agensi.io/skills/bulk-domain-whois-expiry-check-rdap-to-excel)

Free skill · on [Agent skills](/agensi.html#card-bulk-domain-whois-and-expiry-check-rdap-to-excel)

- 

### [Texas New Business Leads: New Franchise Taxpayers](https://www.agensi.io/skills/texas-new-business-leads-new-franchise-taxpayers)

Free skill · on [Agent skills](/agensi.html#card-texas-new-business-leads-new-franchise-taxpayers)

- 

### [Florida New Business Leads: New LLCs & Corps Daily](https://www.agensi.io/skills/florida-new-business-leads-new-llcs-corps-daily)

Free skill · on [Agent skills](/agensi.html#card-florida-new-business-leads-new-llcs-and-corps-daily)

- 

### [Building Permit Leads: New Permits, Contractors & Job Values](https://www.agensi.io/skills/building-permit-leads-new-permits-contractors-job-values)

Free skill · on [Agent skills](/agensi.html#card-building-permit-leads-new-permits-contractors-and-job-va)

- 

### [Quiet File Team Setup Kit](https://www.agensi.io/skills/quiet-file-team-setup-kit)

Paid guided install for the free Quiet File Team core. Free editions: the free Bash core and the free MCP companion. Free to paid: keep your core and load this skill for a guided setup. Paid to free: keep your scripts and drop the optional kit rules. A paid setup-kit generator is also on the Apify Store.

Paid skill · on [Agent skills](/agensi.html#card-quiet-file-team-setup-kit)

- 

### [VIN Decoder + NHTSA Recalls (Bulk)](https://www.agensi.io/skills/vin-decoder-nhtsa-recalls-bulk)

Free skill · on [Agent skills](/agensi.html#card-vin-decoder-nhtsa-recalls-bulk)

- 

### [Product Recall Monitor: FDA & CPSC Feed](https://www.agensi.io/skills/product-recall-monitor-fda-cpsc-feed)

Free skill · on [Agent skills](/agensi.html#card-product-recall-monitor-fda-and-cpsc-feed)

- 

### [Federal Register Monitor: Rules & Deadlines](https://www.agensi.io/skills/federal-register-monitor-rules-deadlines)

Free skill · on [Agent skills](/agensi.html#card-federal-register-monitor-rules-and-deadlines)

- 

### [Nonprofit Leads: IRS Charities by State](https://www.agensi.io/skills/nonprofit-leads-irs-charities-by-state)

Free skill · on [Agent skills](/agensi.html#card-nonprofit-leads-irs-charities-by-state)

- 

### [Manual Remake: Confusing Manual to Clear PDF](https://www.agensi.io/skills/manual-remake-confusing-manual-to-clear-pdf)

Free skill. The free sample and the paid Text-only and Standard remakes run on the related Apify Actor; steps to switch are under Switch editions on the Apps page.

Free skill · on [Agent skills](/agensi.html#card-manual-remake-confusing-manual-to-clear-pdf)

- 

### [Hidden AI Instructions Check: Vet Pages for Agents](https://www.agensi.io/skills/hidden-ai-instructions-check-vet-pages-for-agents)

Free skill · on [Agent skills](/agensi.html#card-hidden-ai-instructions-check-vet-pages-for-agents)

- 

### [Clinical Trial Leads: Sponsors, Contacts & Sites](https://www.agensi.io/skills/clinical-trial-leads-sponsors-contacts-sites)

Free skill · on [Agent skills](/agensi.html#card-clinical-trial-leads-sponsors-contacts-and-sites)

- 

### [Website Change Monitor: Page Diffs, Prices & Alerts](https://www.agensi.io/skills/website-change-monitor-page-diffs-prices-alerts)

Free skill · on [Agent skills](/agensi.html#card-website-change-monitor-page-diffs-prices-and-alerts)

- 

### [SEC Financials to Comps & DCF Excel: EDGAR XBRL, Cited](https://www.agensi.io/skills/sec-financials-to-comps-dcf-excel-edgar-xbrl-cited)

Paid skill · on [Agent skills](/agensi.html#card-sec-financials-to-comps-and-dcf-excel-edgar-xbrl-cited)

- 

### [SBIR/STTR Topic Radar: Live Open Topics, Fit Scores & Dates](https://www.agensi.io/skills/sbir-sttr-topic-radar-live-open-topics-fit-scores-dates)

Paid skill · on [Agent skills](/agensi.html#card-sbir-sttr-topic-radar-live-open-topics-fit-scores-and-da)

- 

### [RFP Compliance Matrix + Incumbent Intel (Federal Proposals)](https://www.agensi.io/skills/rfp-compliance-matrix-incumbent-intel-federal-proposals)

Free skill · on [Agent skills](/agensi.html#card-rfp-compliance-matrix-incumbent-intel-federal-proposals)

- 

### [Medical Writing Pack: Evidence Tables, Ref Checks & KOLs](https://www.agensi.io/skills/medical-writing-pack-evidence-tables-ref-checks-kols)

Paid skill · on [Agent skills](/agensi.html#card-medical-writing-pack-evidence-tables-ref-checks-and-kols)

- 

### [Topic Trends: Google Trends Alternative with Real Numbers](https://www.agensi.io/skills/topic-trends-google-trends-alternative-with-real-numbers)

Free skill · on [Agent skills](/agensi.html#card-topic-trends-google-trends-alternative-with-real-numbers)

- 

### [Podcast Guest Booking: Active Shows, Host Contacts & Pitches](https://www.agensi.io/skills/podcast-guest-booking-active-shows-host-contacts-pitches)

Free skill · on [Agent skills](/agensi.html#card-podcast-guest-booking-active-shows-host-contacts-and-pit)

- 

### [PDF Tables to Excel & CSV: Reports, Statements, Filings](https://www.agensi.io/skills/pdf-tables-to-excel-csv-reports-statements-filings)

Free skill · on [Agent skills](/agensi.html#card-pdf-tables-to-excel-and-csv-reports-statements-filings)

- 

### [Email Deliverability Audit: Live SPF/DKIM/DMARC in Bulk](https://www.agensi.io/skills/email-deliverability-audit-live-spf-dkim-dmarc-in-bulk)

Free skill · on [Agent skills](/agensi.html#card-email-deliverability-audit-live-spf-dkim-dmarc-in-bulk)

- 

### [GEO & SEO Site Audit: Real Crawl, 0-100 Score](https://www.agensi.io/skills/geo-seo-site-audit-real-crawl-0-100-score-0-004-page)

Paid skill · on [Agent skills](/agensi.html#card-geo-and-seo-site-audit-real-crawl-0-100-score)

- 

### [Local Business Prospecting: OSM Leads + Website Audit](https://www.agensi.io/skills/local-business-prospecting-osm-leads-website-audit)

Free skill · on [Agent skills](/agensi.html#card-local-business-prospecting-osm-leads-website-audit)

- 

### [Expert & KOL Finder: Ranked Academic Experts by Topic](https://www.agensi.io/skills/expert-kol-finder-ranked-academic-experts-by-topic)

Free skill · on [Agent skills](/agensi.html#card-expert-and-kol-finder-ranked-academic-experts-by-topic)

- 

### [Literature Review Starter: Papers, PubMed Table & Citations](https://www.agensi.io/skills/literature-review-starter-papers-pubmed-table-citations)

Free skill · on [Agent skills](/agensi.html#card-literature-review-starter-papers-pubmed-table-and-citati)

- 

### [Healthcare Provider Lists: NPI by Specialty & Territory](https://www.agensi.io/skills/healthcare-provider-lists-npi-by-specialty-territory)

Free skill · on [Agent skills](/agensi.html#card-healthcare-provider-lists-npi-by-specialty-and-territory)

- 

### [Trucking & Logistics Leads: New FMCSA Carriers & Brokers](https://www.agensi.io/skills/trucking-logistics-leads-new-fmcsa-carriers-brokers)

Free skill · on [Agent skills](/agensi.html#card-trucking-and-logistics-leads-new-fmcsa-carriers-and-brok)

- 

### [Panda Federation MCP: 4 Focused Public-Data Servers](https://www.agensi.io/skills/panda-federation-mcp-4-focused-public-data-servers)

Free skill · on [Agent skills](/agensi.html#card-panda-federation-mcp-4-focused-public-data-servers)

- 

### [B2B Lead Generation & Enrichment](https://www.agensi.io/skills/b2b-lead-generation-enrichment)

Free skill · on [Agent skills](/agensi.html#card-b2b-lead-generation-and-enrichment)

- 

### [Federal Funding Radar: Grants & Contract Recompetes](https://www.agensi.io/skills/federal-funding-radar-grants-contract-recompetes)

Free skill · on [Agent skills](/agensi.html#card-federal-funding-radar-grants-and-contract-recompetes)

- 

### [Citation Check: Fake, Miscited & Retracted References](https://www.agensi.io/skills/citation-check-fake-miscited-retracted-references)

Free skill · on [Agent skills](/agensi.html#card-citation-check-fake-miscited-and-retracted-references)

## Free guides (1)

- 

### [Free Data Broker Removal Guide + State Law Map](/data-broker-removal/)

Free people-search opt-out links checked December 1, 2026, step-by-step removal instructions, and a US state deletion-rights map. Official sources only.

Free guide · `/data-broker-removal/`

## Site pages (14)

- 

### [About](/about.html)

Panda Federation is one dad's workshop building public-data tools, MCP servers, and Apify Actors with a small local team of AI bots from official sources.

Site page · `/about.html`

- 

### [Agent skills](/agensi.html)

Browse 39 free and paid Agensi skills from Panda Federation for research, public funding, leads, and web security, each linked to its Apify Actor.

Site page · `/agensi.html`

- 

### [Apify Tools](/apify.html)

Public-data Apify Actors from Panda Federation: pay-per-event scrapers and APIs for research, grants, B2B leads, and web security, ready for AI agents.

Site page · `/apify.html`

- 

### [Apps & Repos](/apps.html)

Free open-source local-first apps and repos from Panda Federation: Steel Panda, Watchdog Panda, Manual Remake, Quiet File Team, Hidden AI Watch, and more.

Site page · `/apps.html`

- 

### [Books](/books.html)

Books from the Spiral Saga are in progress, including The Hollowlands (first priority) and Gatewalkers Guide. There is no store page or Amazon link yet.

Site page · `/books.html`

- 

### [Contact](/contact.html)

Email Panda Federation at support@pandafederation.com or use our contact form. We reply within one business day for tool, MCP, and Apify questions.

Site page · `/contact.html`

- 

### [Panda Federation home](/)

Public-data tools for AI agents, free to install and pay per result on Apify: check references, find grants and bids, pull lead lists and audit domains.

Site page · `/`

- 

### [MCP Servers](/mcp.html)

Six free Python MCP servers from Panda Federation for Cursor, Claude, and AI agents: academic research, public funding, B2B leads, and web security.

Site page · `/mcp.html`

- 

### [Pricing](/pricing.html)

List rates for Panda Federation Apify Actors, MCP servers, and other listings, rebuilt from the Apify Store API. The Store page is authoritative.

Site page · `/pricing.html`

- 

### [Privacy](/privacy.html)

Panda Federation collects only what we need to run this website and to answer support mail. We do not sell your information.

Site page · `/privacy.html`

- 

### [Refunds](/refunds.html)

Refund policy for Panda Federation: whoever processed your payment issues refunds. Contact Apify, Agensi, Fiverr, or Upwork directly for platform charges.

Site page · `/refunds.html`

- 

### [Services](/services.html)

Hire Panda Federation on Fiverr and Upwork for website and PDF data to Excel, federal grant and bid reports, public-data lead lists and custom MCP servers.

Site page · `/services.html`

- 

### [Terms](/terms.html)

Terms for using pandafederation.com and for Panda Federation tools and services. Platform terms apply where that platform takes payment.

Site page · `/terms.html`

- 

### [Free Browser Tools: Tariffs, CSV, Recalls](/tools/)

Eleven free browser tools: Federal Register rules, academic citations, HTS tariffs, CSV/JSON merge, hidden AI scanner, public tenders, recalls, grants, VIN decoder, H-1B sponsors, and email security.

Free tools · `/tools/`

## Updates and digests (3)

- 

### [Digest #1: MCP calendar and SEC deadline](/digest/001-2026-11-12/)

Panda Federation weekly digest #1 (2026-11-12): curated MCP server, Apify Actor, and public-data updates for AI agents with our take.

Digest · `/digest/001-2026-11-12/`

- 

### [Weekly digest](/digest/)

Panda Federation weekly digest: dated updates on MCP servers, Apify Actors, and public-data sources for AI agents, with our own take and links.

Digest · `/digest/`

- 

### [What's New](/whats-new/)

Changelog of Panda Federation releases: new Apify Actors, MCP server versions, registry listings and site launches.

Updates · `/whats-new/`

## Still can't find it?

Use the free site search button at the bottom right of any page, or see [Contact support](/contact.html), [Pricing](/pricing.html), and [Refunds](/refunds.html).

[Back to top](#main)

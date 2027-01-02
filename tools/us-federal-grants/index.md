# Free US Federal Grants & SBIR/STTR Tracker · Panda Federation

Source: https://pandafederation.com/tools/us-federal-grants/

Free Public-Data Tracker · Official Grants.gov

# US Federal Grants & SBIR/STTR Deadline Tracker

Search **805** currently open US federal grant opportunities from official [Grants.gov](https://www.grants.gov/), including SBIR/STTR programs — filter by agency, deadline window, or keyword, watch deadline countdowns, and export CSV/JSON.

**What it is:** a free, read-only browser search and deadline tracker over the latest official Grants.gov snapshot of open (posted) opportunities. **What it is not:** not a grant-writing service, not an application portal, and not a substitute for checking Grants.gov before you submit. **Try it fast:** type `SBIR` or `rural health` below, or tap a quick filter. **Pricing:** $0 here, no account; bulk, API, and scheduled monitoring via [Grants Finder](https://apify.com/pandadad0214/grants-finder) ($0.003 per grant found) and [SBIR/STTR Topic Radar](https://apify.com/pandadad0214/sbir-sttr-topic-radar) ($0.003 per topic found) are pay-per-event on the Apify Store.

**Paid option: bulk grant searches and deadline monitoring with Grants Finder on Apify**

This tracker is a free snapshot of open Grants.gov opportunities. For keyword and agency searches on demand, past awards, Excel/CSV exports, and scheduled deadline monitoring, the Grants Finder Actor on Apify charges **$0.003 per grant found** on the free Apify plan; searches with no results cost nothing. Each start also costs $0.00005 (the Apify Actor-start fee, one per GB of memory, minimum one). A blank demo run on Apify returns up to 5 sample rows with no per-result charge; the start fee still applies.

[Open the paid Grants Finder on Apify](https://pandafederation.com/go/federal-grants-paid) Opens the Apify Store listing, where Apify shows the current price and bills usage. This page stays free.

**Done-for-you: Grant Match Report**

Tell us your organization type and focus, and we return a sorted Excel report of open federal grants and SBIR/STTR topics that fit, with deadlines, award ranges, and eligibility notes. Research only: no proposal writing and no funding guarantee. **$29**, one-time. Delivered within 2 business days.

[Done-for-you Grant Match Report: $29](https://pandafederation.com/go/federal-grants-report) Opens a Stripe checkout page. Sales tax is added where it applies. Questions: [support@pandafederation.com](mailto:support@pandafederation.com). Checkout for the done-for-you reports and monthly plans is currently processed through the Superdad's Store Stripe account, and the card statement descriptor is AGENSI.IO. It will move to Panda Federation LLC's own Stripe account soon. Refund and support requests go to [support@pandafederation.com](mailto:support@pandafederation.com).
All OpenSBIR / STTR OnlyClosing ≤ 30 DaysClosing ≤ 60 DaysNIHNSFDOEDODAgency
 All agenciesDeadline
 All open≤ 14 days≤ 30 days≤ 60 days≤ 90 daysNo close dateSort
 Soonest deadlineLatest postedAgency A–ZTitle A–Z SBIR/STTR onlyOpen grants (filtered / total)—Closing within 30 days—SBIR/STTR open—Federal agencies—Loading grants...Copy shareable linkExport CSVExport JSON[Full snapshot (JSON)](grants-data.json)

- Deadline | Opportunity | Agency | Posted | Assistance Listings (CFDA) | Official link
- Loading official Grants.gov opportunities...
PreviousNextLoad more

## Need bulk grant searches, API access, or scheduled deadline monitoring?

This page is a free snapshot. For keyword and agency queries on demand, Excel/CSV exports, and scheduled runs, use Panda Federation's pay-per-event Apify Actors: **Grants Finder** (federal grants and awards) and **SBIR/STTR Topic Radar** (open SBIR/STTR topics, deadlines, and DoD Q&A). Pay-per-event on the Apify Store; the free Apify tier covers small runs.
[Grants Finder on Apify](https://apify.com/pandadad0214/grants-finder)[SBIR/STTR Topic Radar on Apify](https://apify.com/pandadad0214/sbir-sttr-topic-radar)[Public Funding MCP on GitHub](https://github.com/pandadad0214/panda-public-funding-tools)[Browse all Apify Tools](../../apify.html)

```
curl -X POST "https://api.apify.com/v2/acts/pandadad0214~grants-finder/run-sync-get-dataset-items?token=YOUR_APIFY_TOKEN" \
 -H "Content-Type: application/json" \
 -d '{"keywords": "SBIR", "sources": ["grants_gov"], "maxResultsPerSource": 25}'
```

## What's new for Federal Grants & SBIR/STTR in 2027 (verified Jan 1, 2027)

- **SBIR & STTR reauthorized through September 30, 2031:** On April 13, 2026, the *Small Business Innovation and Economic Security Act* (P.L. 119-83) was signed into law, reauthorizing the Small Business Innovation Research (SBIR) and Small Business Technology Transfer (STTR) programs and related pilots through September 30, 2031, ending a six-month lapse in statutory authority ([Congressional Research Service Insight IN12705](https://www.congress.gov/crs-product/IN12705)).
- **11 federal agencies operate SBIR programs:** Agencies with $100 million or more in extramural R&D budgets set aside 3.2% for SBIR (USDA, DOC, DoD, ED, DOE, HHS, DHS, DOT, EPA, NASA, and NSF). Agency-specific FY 2027 solicitation topics are posted on [SBIR.gov](https://www.sbir.gov/) and tracked by our [SBIR/STTR Topic Radar](https://apify.com/pandadad0214/sbir-sttr-topic-radar) Actor.
- **Refreshed Grants.gov snapshot:** This free tracker was refreshed January 1, 2027 from the official [Grants.gov](https://www.grants.gov/) Search API (`oppStatuses=posted`): **790 open federal grant opportunities across 98 agencies** (including 7 SBIR/STTR announcements). Also see our [US Federal Grant Data Sources guide](../../guides/us-federal-grant-data-sources/) and [Federal Funding Engine API page](../../apify/grants-finder/).

## Cite this dataset

Journalists, blogs, and university research or sponsored-programs offices are welcome to cite or link this snapshot. Suggested citation:

```
Panda Federation, "US Federal Grants & SBIR/STTR Deadline Tracker," official Grants.gov open opportunities snapshot (updated 2026-12-22), https://pandafederation.com/tools/us-federal-grants/
```
Copy citation

Embed or link: `<a href="https://pandafederation.com/tools/us-federal-grants/">US Federal Grants & SBIR/STTR Deadline Tracker</a>` · Data file: [grants-data.json](grants-data.json)

## Frequently Asked Questions

### Where do these federal grant records come from?

Every record is pulled from the official, public [Grants.gov](https://www.grants.gov/) search API (all opportunities with status "posted"). Snapshot generated 2027-01-01. Always confirm eligibility, deadlines, and submission instructions on the linked Grants.gov page.

### Are SBIR and STTR reauthorized for 2027?

Yes. On April 13, 2026, the *Small Business Innovation and Economic Security Act* (P.L. 119-83) was signed into law, reauthorizing SBIR, STTR, and related pilot programs through September 30, 2031 after a six-month lapse in authority ([CRS Insight IN12705](https://www.congress.gov/crs-product/IN12705)).

### Why are there only a few SBIR/STTR opportunities here?

This tracker flags Grants.gov opportunities whose title or number mentions SBIR or STTR, such as NIH parent SBIR/STTR funding announcements. Individual agency SBIR/STTR topics are published on SBIR.gov; use the [SBIR/STTR Topic Radar](https://apify.com/pandadad0214/sbir-sttr-topic-radar) Actor to track those topics.

### What does "No close date" mean?

Some posted opportunities, such as rolling or continuously open programs, list no close date on Grants.gov. They appear last when sorted by soonest deadline and can be isolated with the "No close date" deadline filter.

### Can I apply for a grant on this page?

No. Applications are submitted through Grants.gov or the agency's own system. Use the "View on Grants.gov" link on each row to open the official notice.

**More free Panda Federation tools:** [All free tools](../) · [H-1B Visa Sponsor Lookup](../h1b-visa-sponsors/) · [All Guides](../../guides/) · [US HTS Tariff Lookup](../hts-tariff-lookup/) · [CSV & JSON Merge/Dedupe](../dataset-merge-dedupe/) · [Hidden AI Injection Scanner](../hidden-ai-scanner/) · [International Public Tenders](../intl-public-tenders/) · [US Product Recall Lookup](../us-product-recalls/)

Built by Panda Federation · Official US federal data: Grants.gov Search API (api.grants.gov) · Updated January 1, 2027.

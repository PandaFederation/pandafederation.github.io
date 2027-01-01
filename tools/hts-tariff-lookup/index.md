# Free US HTS Tariff Code & Duty Rate Lookup · Panda Federation

Source: https://pandafederation.com/tools/hts-tariff-lookup/

Free public-data tool · Official USITC HTS · No ads, no sign-up

# Free US HTS Tariff Code & Duty Rate Lookup

Instant, ad-free browser lookup for official US Harmonized Tariff Schedule (HTS) codes, Column 1 General (MFN) duty rates, Column 1 Special (FTA) rates, Column 2 rates, and units of quantity — built directly from the official [USITC Harmonized Tariff Schedule](https://hts.usitc.gov/).

Loading official USITC HTS Revision 24 (2026) snapshot…

**What it is not:** not a licensed customs broker or binding CBP ruling, and this free browser snapshot covers 324 top codes rather than all 17,000+ USITC lines or live Section 301/reciprocal surcharges. **Pricing:** 100% free here (no signup); for full-schedule API lookups, the [Apify Actor](https://apify.com/pandadad0214/hts-tariff-lookup) is $0.0015/result (+ $0.00005 start).
Search by HTS code or product keywordResetCopy search linkTry:8471.30 (laptops)lithium battery6109.10 (cotton t-shirts)solar cellscoffeedrones (8806)steel Duty-free (General = Free) onlyLoading official USITC records…[Download JSON snapshot](hts-data.json) ·
 [Official USITC HTS](https://hts.usitc.gov/)

- HTS Code | Official Description & Hierarchy | General (MFN) | Special (FTAs) | Column 2 | Unit
- Loading official USITC tariff data…

**No matching HTS lines in this 324-code curated snapshot.**

Need to search all ~26,250 live USITC tariff lines, including niche chapters or Chapter 99 notes? Try our [full HTS Code & US Tariff Lookup Actor on Apify](https://apify.com/pandadad0214/hts-tariff-lookup) or search [hts.usitc.gov](https://hts.usitc.gov/) directly.
**Official reference disclaimer:** All HTS numbers, descriptions, units, and base duty rates come directly from the official USITC Harmonized Tariff Schedule (`hts.usitc.gov`). This free tool is for reference only and is not legal, customs, or classification advice. Rates shown are Column 1 General (MFN), Column 1 Special, and Column 2 base schedule rates; additional Chapter 99 tariffs (such as Section 301 or Section 232 measures), antidumping/countervailing duties (AD/CVD), quotas, and fees are not calculated. Confirm final classifications and duties with CBP or a licensed customs broker.
 

Bulk CSV · REST API · MCP for AI agents

## How to automate bulk HTS lookups

Looking up hundreds of SKUs, enriching a supplier catalog, or letting an AI agent verify US tariff rates? Our full-schedule tool queries the live USITC export (~26,250+ tariff lines) with up to 100 codes or keywords per run, Chapter 99 flags, and CBP CROSS ruling links.
[Run bulk lookups on Apify](https://apify.com/pandadad0214/hts-tariff-lookup)[Open-source Python CLI (GitHub)](https://github.com/pandadad0214/hts-tariff-lookup)

```
`curl -X POST "https://api.apify.com/v2/acts/pandadad0214~hts-tariff-lookup/run-sync-get-dataset-items?token=$APIFY_TOKEN" \
 -H "Content-Type: application/json" \
 -d '{"queries": ["8471.30", "lithium ion battery", "6109.10"], "maxResultsPerQuery": 5}'`
```

Cite or link this free tool

## Citation & open JSON snapshot

Journalists, e-commerce guides, importers, and developers are welcome to link directly to this free tool, deep-link any search (`?q=8471.30`), or read the static JSON snapshot directly.

**Markdown link** Copy

```
[Free US HTS Tariff & Duty Rate Lookup (Official USITC Data)](https://pandafederation.com/tools/hts-tariff-lookup/)
```

**HTML link** Copy

```
<a href="https://pandafederation.com/tools/hts-tariff-lookup/">Free US HTS Tariff &amp; Duty Rate Lookup (Official USITC Data)</a>
```

**Static JSON snapshot URL** Copy

```
https://pandafederation.com/tools/hts-tariff-lookup/hts-data.json
```

## Frequently asked questions

### Where do these US HTS tariff codes and duty rates come from?

Every code, description, unit of quantity, and base duty rate on this page is pulled directly from the official United States International Trade Commission (USITC) Harmonized Tariff Schedule public API at [hts.usitc.gov](https://hts.usitc.gov/) (Revision 24, 2026) and saved as a transparent, downloadable [JSON snapshot](hts-data.json).

### What is the difference between Column 1 General, Column 1 Special, and Column 2 rates?

**Column 1 General (MFN)** is the standard base duty rate for imports from countries with Normal Trade Relations with the United States. **Column 1 Special** shows preferential or duty-free rates under US free trade agreements and preference programs (such as USMCA, AU, KR, and SG) when rules of origin are met. **Column 2** applies to imports from countries without Normal Trade Relations.

### Does this free lookup include Chapter 99 Section 301 or Section 232 additional tariffs?

No. The rates shown here are the base Chapter 1–97 schedule rates from USITC. Additional duties under Chapter 99 (such as Section 301, Section 232, or reciprocal tariffs), antidumping/countervailing duties (AD/CVD), quotas, and merchandise processing fees are not calculated. Always confirm final landed duties with CBP or a licensed customs broker.

### How can I search all 26,000+ USITC HTS lines or run bulk CSV/API lookups?

This free browser tool indexes 324 high-demand tariff lines across 12 major import categories for instant zero-latency search. To search the entire live USITC schedule (~26,250 tariff lines) in bulk via CSV, REST API, or MCP for AI agents, use Panda Federation's [HTS Code & US Tariff Lookup Actor on Apify](https://apify.com/pandadad0214/hts-tariff-lookup) or our [open-source Python CLI on GitHub](https://github.com/pandadad0214/hts-tariff-lookup).

**More free Panda Federation tools:** [All free tools](../) · [CSV & JSON Merge/Dedupe](../dataset-merge-dedupe/) · [Hidden AI Injection Scanner](../hidden-ai-scanner/) · [International Public Tenders](../intl-public-tenders/) · [US Product Recall Lookup](../us-product-recalls/) · [US Federal Grants & SBIR/STTR Tracker](../us-federal-grants/)

Built by Panda Federation · Source: USITC Harmonized Tariff Schedule (hts.usitc.gov) · Updated December 21, 2026.

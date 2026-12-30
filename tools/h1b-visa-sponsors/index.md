# H-1B LCA Visa Sponsor & Wage Explorer · Panda Federation

Source: https://pandafederation.com/tools/h1b-visa-sponsors/

Free H-1B Sponsor Explorer · Official DOL OFLC LCA Data

# Free H-1B LCA Visa Sponsor & Wage Explorer

Search the **1,500** employers with the most certified Labor Condition Applications (LCAs) in the official U.S. Department of Labor FY2026 Q4 disclosure file, and compare certified case counts, worker positions, worksite states, top occupations, visa classes, prevailing wage levels, and median annualized offered and prevailing wages.

**What it is:** a free, searchable snapshot of official U.S. Department of Labor (DOL) Office of Foreign Labor Certification LCA Programs disclosure data (H-1B, H-1B1 Chile/Singapore, and E-3 Australian), aggregated per employer and filtered in your browser. **What it is not:** not immigration or legal advice, not USCIS H-1B petition approvals or lottery results, not a list of current job openings, and not a complete list of every sponsor — it covers the top 1,500 of 23,195 employers with certified LCAs in this file. An LCA is the DOL step before a visa petition; a certified LCA does not mean a visa was issued. **Try it fast:** tap a preset below, such as “Software developers in Texas”. **Pricing:** $0 here, no account; full case-level bulk runs via [H-1B LCA Visa Sponsor Leads](https://apify.com/pandadad0214/h1b-lca-sponsor-leads) are $0.002 per LCA case returned on the Apify Store.

## Explore H-1B LCA sponsors
Try a preset:Top sponsors overallSoftware developers in TexasCalifornia sponsors, median wage $150k+Registered nursesAmazonWorksite state
 All statesVisa class
 All LCA classesH-1BH-1B1 (Chile/Singapore)E-3 (Australian)Median offered wage at least
 Any wage$80,000$100,000$120,000$150,000$180,000$200,000Minimum certified LCAs
 Any25+50+100+500+Sort
 Most certified LCAsMost worker positionsHighest median offered wageEmployer name (A–Z)Reset filtersSponsors (filtered / listed)—Certified LCAs (filtered sponsors)—Median offered wage (filtered)—Certified LCAs in file106,746Loading DOL LCA snapshot...Copy shareable linkExport CSVExport JSON[Full snapshot (JSON)](h1b-data.json)

- # | Employer (HQ) | Certified LCAs | Worker positions | Median offered wage | Median prevailing wage | Top worksite states | Top occupations (SOC titles)
- Loading official DOL LCA sponsor snapshot...
Load more

## Top occupations and worksite states in this file

Certified LCA cases across *all* employers in the FY2026 Q4 file, by SOC occupation and by primary worksite state. Tap an occupation or state to filter the sponsor table.

- SOC code | Occupation | Certified LCAs | Median offered wage
- Loading...

## Need every LCA case, every employer, or scheduled sponsor lists?

This page shows employer-level totals for the top 1,500 sponsors in the latest quarterly file. For case-level detail (case number, status, job title, SOC, worksite city and county, wage range, prevailing wage level, decision dates) across all employers, or for filters this page does not offer, use Panda Federation's **H-1B LCA Visa Sponsor Leads** Apify Actor. It reads the official DOL OFLC disclosure Excel files and returns LCA cases plus a free Employers rollup sheet, with Excel and CSV output. Pay-per-event on the Apify Store: **$0.002 per LCA case returned** on the free Apify plan (down to $0.0014 on paid Apify plans), plus a small Actor Start fee; empty results are free.
[H-1B LCA Visa Sponsor Leads on Apify](https://apify.com/pandadad0214/h1b-lca-sponsor-leads)[Panda Federation Tools on GitHub](https://github.com/pandadad0214/panda-federation-tools)[Browse all Apify Tools](../../apify.html)

```
curl -X POST "https://api.apify.com/v2/acts/pandadad0214~h1b-lca-sponsor-leads/run-sync-get-dataset-items?token=YOUR_APIFY_TOKEN" -H "Content-Type: application/json" -d '{"states": ["TX"], "titleContains": "software", "maxResults": 5}'
```

## Cite this dataset

Journalists, researchers, recruiters, and compensation analysts are welcome to cite or link this snapshot. Suggested citation:

```
Panda Federation, "Free H-1B LCA Visa Sponsor & Wage Explorer," official DOL OFLC LCA Programs disclosure snapshot, FY2026 Q4 (updated 2026-12-24), https://pandafederation.com/tools/h1b-visa-sponsors/
```
Copy citation

Embed or link: `<a href="https://pandafederation.com/tools/h1b-visa-sponsors/">Free H-1B LCA Visa Sponsor & Wage Explorer</a>` · Data file: [h1b-data.json](h1b-data.json)

## Frequently Asked Questions

### Where does this data come from?

Every figure comes from the official, public [DOL OFLC disclosure data](https://www.dol.gov/agencies/eta/foreign-labor/performance) published by the U.S. Department of Labor's Employment and Training Administration. This snapshot uses [LCA_Disclosure_Data_FY2026_Q4.xlsx](https://www.dol.gov/media/LCA_Disclosure_Data_FY2026_Q4.xlsx), which holds 119,207 LCA cases decided July 1, 2026 to September 30, 2026: 106,746 Certified, plus Certified - Withdrawn, Withdrawn, and Denied cases that are not counted in sponsor totals. Snapshot generated 2026-12-24.

### What is a Labor Condition Application (LCA)?

Before an employer can file an H-1B, H-1B1, or E-3 petition with USCIS, it must have an LCA certified by the DOL. The LCA lists the job, worksite, offered wage, and prevailing wage. Certification means the employer attested to the labor conditions; it is not a visa approval, and one LCA can cover more than one worker position.

### How are wages calculated?

“Median offered wage” is the median of the “from” offered wage on each certified LCA for that employer, annualized to a yearly amount (hourly × 2,080, weekly × 52, bi-weekly × 26, monthly × 12). “Median prevailing wage” is the median annualized prevailing wage listed on those LCAs. Wages vary by occupation, location, and experience level, so compare similar roles rather than whole companies.

### Why are some employers missing?

To keep the page fast, the snapshot lists the top 1,500 employers by certified LCA count, which together account for 64,523 of the certified LCAs in the file. Smaller sponsors are in the full DOL file and can be pulled case by case with the Apify Actor above.

### Which worksite state is shown?

The primary place of employment state on each LCA. The state filter matches an employer if any of its certified LCAs lists that worksite state.

**More free Panda Federation tools:** [All free tools](../) · [VIN Decoder & NHTSA Recall Lookup](../vin-recall-lookup/) · [US Federal Grants Tracker](../us-federal-grants/) · [US Product Recall Lookup](../us-product-recalls/) · [US HTS Tariff Lookup](../hts-tariff-lookup/) · [International Public Tenders](../intl-public-tenders/) · [CSV & JSON Merge/Dedupe](../dataset-merge-dedupe/) · [Hidden AI Injection Scanner](../hidden-ai-scanner/)

Built by Panda Federation · Official US federal data: DOL OFLC LCA Programs disclosure data (dol.gov) · Updated December 24, 2026.

# Free NPI Lookup: Doctors & Healthcare Providers

Source: https://pandafederation.com/tools/npi-lookup/

[Free tools](../) · Official CMS NPI data

# Free NPI Lookup for Doctors & Healthcare Providers

Find a US healthcare provider's National Provider Identifier (NPI), specialty, and practice address, or check whether an NPI you already have matches an active record.
**What this is**

A free, no-signup search of official CMS NPI data for individual providers and health care organizations across the United States. Look up one provider, check a list of up to 50 NPIs, or browse a downloadable saved sample.
**What this is not**

It is not CMS, a license verification service, or a medical directory with reviews. It does not show insurance acceptance, and it cannot register a new NPI or change an existing one.

**Pricing:** $0 here, with no account and no ads. Optional bulk runs on Apify cost $0.0015 per provider on the free Apify plan, plus Actor start fees. [See all pricing](#automation).

[Try the NPI lookup](#tracker)

## Search healthcare providers
Live searchBatch NPI checkSaved snapshot

Search the nationwide NPI data published by the National Library of Medicine.
Try an example:Dentists in PhoenixMayo ClinicCheck a list of NPIsBrowse saved providers

## Lookup results
Download CSVDownload JSONCopy search linkRecheckFilter loaded resultsSort loaded resultsOriginal orderName A–ZMost recently updated Show only entries without a live active record

 
Show more providers

## Need larger provider lists or scheduled exports?

Panda Federation's NPI Provider Lists Actor uses the same official CMS NPPES data. It builds larger lists by specialty, state, city, or ZIP code, removes duplicates, and exports Excel or CSV files. Schedule recurring runs to find newly registered providers.

Pricing
- Option | Price
- This web lookup | $0 — provider searches, checks of up to 50 NPIs, and CSV, JSON, and contact exports included
- NPI Provider Lists on Apify | $0.0015 per provider on the Apify Free plan; $0.00135 on Bronze, $0.0012 on Silver, and $0.00105 on Gold and higher. Searches that find nothing have no per-provider charge.
- Apify Actor start | $0.00005 per start event (one event per GB of memory, minimum one). The Apify Store page is authoritative for current rates.
- Worked example | 1,000 providers on the Apify Free plan cost $1.50, plus $0.00005 per Actor start event.
- Apify blank-input demo | A blank input runs a free demo of up to 5 rows, marked as demo data, with no per-provider charge. The Actor start fee can still apply.
- Leads MCP on GitHub | Free and open source to install; calls that run paid Apify Actors are billed to your own Apify account
[NPI Provider Lists on Apify](https://apify.com/pandadad0214/npi-provider-lists)[Leads MCP on GitHub](https://github.com/pandadad0214/panda-leads-tools)[Actor details](../../apify/npi-provider-lists/)

## Where the NPI data comes from

The Centers for Medicare & Medicaid Services (CMS) assigns NPIs through the National Plan and Provider Enumeration System (NPPES). Live search and batch checks on this page query the US National Library of Medicine (NLM), part of NIH, which republishes CMS NPI records and excludes deactivated ones. The live service is used because it allows direct requests from web browsers; the CMS API does not.

The downloadable saved snapshot was fetched directly from the CMS NPPES API on January 1, 2027. It contains **2,999** provider records: 1,470 individuals and 1,529 organizations, across 51 jurisdictions (the 50 states and the District of Columbia). For each jurisdiction, the refresh script collects up to 15 providers in each of four searches: individual Family Medicine providers, individual dentists, organizations listed as general acute care hospitals, and organizations listed as pharmacies. Only providers with a practice location in that jurisdiction are kept.

The saved snapshot is a limited sample, not a count of all providers and not a statistical sample. Some providers list more than one specialty, and each saved record is counted once under the first search that returned it. Use Live search for every specialty and for US territories. If the live service fails, this page looks in the saved snapshot and labels any matching saved records.

Saved snapshot counts by state

Provider records in the saved snapshot
- State | Family Medicine | Dentist | Hospital | Pharmacy | Total
- AL | 15 | 15 | 15 | 15 | 60
- AK | 15 | 15 | 15 | 15 | 60
- AZ | 15 | 15 | 15 | 15 | 60
- AR | 14 | 15 | 15 | 15 | 59
- CA | 15 | 15 | 15 | 15 | 60
- CO | 14 | 15 | 15 | 15 | 59
- CT | 15 | 15 | 15 | 15 | 60
- DE | 15 | 15 | 15 | 15 | 60
- DC | 15 | 15 | 15 | 15 | 60
- FL | 14 | 15 | 15 | 15 | 59
- GA | 15 | 15 | 15 | 15 | 60
- HI | 14 | 15 | 15 | 15 | 59
- ID | 15 | 15 | 15 | 15 | 60
- IL | 15 | 14 | 15 | 15 | 59
- IN | 15 | 15 | 15 | 14 | 59
- IA | 15 | 15 | 15 | 15 | 60
- KS | 15 | 15 | 15 | 15 | 60
- KY | 14 | 15 | 15 | 15 | 59
- LA | 15 | 13 | 15 | 15 | 58
- ME | 13 | 15 | 15 | 15 | 58
- MD | 15 | 15 | 15 | 15 | 60
- MA | 14 | 15 | 15 | 15 | 59
- MI | 15 | 14 | 15 | 15 | 59
- MN | 15 | 15 | 15 | 15 | 60
- MS | 15 | 15 | 15 | 15 | 60
- MO | 14 | 15 | 15 | 15 | 59
- MT | 14 | 15 | 15 | 15 | 59
- NE | 14 | 14 | 15 | 15 | 58
- NV | 14 | 14 | 15 | 15 | 58
- NH | 14 | 14 | 15 | 15 | 58
- NJ | 14 | 14 | 15 | 15 | 58
- NM | 15 | 15 | 15 | 15 | 60
- NY | 12 | 15 | 15 | 15 | 57
- NC | 13 | 15 | 15 | 15 | 58
- ND | 14 | 15 | 15 | 15 | 59
- OH | 13 | 13 | 15 | 15 | 56
- OK | 15 | 15 | 15 | 15 | 60
- OR | 15 | 12 | 15 | 15 | 57
- PA | 12 | 14 | 15 | 15 | 56
- RI | 14 | 15 | 15 | 15 | 59
- SC | 13 | 13 | 15 | 15 | 56
- SD | 15 | 15 | 15 | 15 | 60
- TN | 13 | 14 | 15 | 15 | 57
- TX | 13 | 15 | 15 | 15 | 58
- UT | 15 | 15 | 15 | 15 | 60
- VT | 14 | 15 | 15 | 15 | 59
- VA | 14 | 14 | 15 | 15 | 58
- WA | 14 | 15 | 15 | 15 | 59
- WV | 14 | 14 | 15 | 15 | 58
- WI | 13 | 14 | 15 | 15 | 57
- WY | 13 | 15 | 15 | 15 | 58

[Download the saved snapshot (JSON)](npi-data.json)

## How to read an NPI record

- **NPI check digit:** an NPI has 10 digits. The last digit is a check digit calculated with the Luhn algorithm, using the health care prefix 80840 defined by CMS. A typo usually makes this check fail, but a valid check digit does not prove that CMS issued the number.
- **Specialty and taxonomy code:** providers report one or more Health Care Provider Taxonomy codes maintained by the National Uniform Claim Committee. The primary taxonomy is the provider's main classification. Search accepts common terms such as "cardiologist" as well as taxonomy names and taxonomy codes. A specialty search also matches secondary taxonomies.
- **Practice location:** location filters use the main practice address in live searches. A provider may also work at additional locations, which you can review on the official CMS record.
- **Reported licenses:** license numbers are the ones the provider reported to NPPES. Verify them with the relevant state licensing board.
- **Last updated:** this is the date of the provider's record in the source data. An older date does not by itself mean the provider is inactive.

Official sources: [CMS NPI Registry](https://npiregistry.cms.hhs.gov/) · [CMS NPPES API documentation](https://npiregistry.cms.hhs.gov/api-page) · [NLM individual NPI data](https://clinicaltables.nlm.nih.gov/apidoc/npi_idv/v3/doc.html) · [NLM organization NPI data](https://clinicaltables.nlm.nih.gov/apidoc/npi_org/v3/doc.html)

## Limits

- Coverage is limited to providers registered for US NPIs. Confirm important details in the official CMS registry.
- Live searches load up to 20 individuals and 20 organizations per page. The service can return up to 7,500 results for each provider type in one search and may report broad result counts as 10,000. Add filters to narrow the search.
- Batch checks accept up to 50 unique entries. The page limits itself to 60 requests per minute to the NLM service.
- Downloads include the loaded results that match your filter. Load more results first if you need to export them.
- A service outage or rate limit produces an incomplete or could-not-check result, never a definite not-found result.

## Privacy

When you run a live search, your browser sends the search terms and filters to `clinicaltables.nlm.nih.gov`. A batch check sends the NPI numbers that pass the format check. NLM receives your IP address and the request URL and states that it logs web requests. Do not send patient information or protected health information. Searching the saved snapshot downloads the same public file for everyone and filters it in your browser. Searches are kept in memory and are not saved to browser storage. A link includes search terms only if you choose Copy search link. Exports are created in your browser. See the [Panda Federation privacy policy](../../privacy.html) for site analytics.

## Version and What's New

**Version 1.0.0** — January 1, 2027: First release with live provider search, batch NPI checks, a searchable nationwide snapshot, and CSV, JSON, and contact exports.

## Cite this tool

Journalists, researchers, educators, and developers are welcome to cite or link this lookup.

```
Panda Federation, "Free NPI Lookup," CMS NPPES data and National Library of Medicine Clinical Tables, https://pandafederation.com/tools/npi-lookup/
```
Copy citation

Link to this page: `<a href="https://pandafederation.com/tools/npi-lookup/">Free NPI Lookup</a>`

## Frequently Asked Questions

How do I find a doctor's NPI number?

Enter the doctor's last name, or first and last name, and optionally choose the state where the doctor practices. You can also search by hospital or clinic name, specialty, city, or practice ZIP code.

What is the difference between Type 1 and Type 2 NPIs?

Type 1 NPIs identify individual health care providers, such as physicians, dentists, and nurses. Type 2 NPIs identify health care organizations, such as hospitals, clinics, and pharmacies. An individual keeps the same NPI when changing jobs or locations.

Why does a correctly formatted NPI return no active record?

A valid check digit only shows that the number passes a mathematical check. The NLM service excludes deactivated records. A newly issued NPI may also take time to appear, or the number may never have been issued. Check the official CMS NPPES registry if the result is unexpected.

Does an active NPI mean a provider is licensed or takes my insurance?

No. CMS states that issuing an NPI does not ensure or validate that a provider is licensed or credentialed. Contact the state licensing board to verify a license, and contact the provider or insurer to check insurance acceptance and whether the provider is accepting patients.

How do I get, correct, or replace my own NPI?

Apply for an NPI or update your provider information through the official CMS NPPES system. This tool is read-only and cannot create, edit, or deactivate an NPI.

How current are these results?

Live searches query the National Library of Medicine's copy of CMS NPI data. This page keeps successful exact NPI checks in memory for 6 hours, search results for 30 minutes, and empty results for 15 minutes. Use Recheck to request fresh data. The separate saved snapshot is scheduled to refresh weekly from CMS NPPES.

Are my searches private?

Live search terms, including valid NPI numbers in a batch list, are sent from your browser to the National Library of Medicine. Searches within the saved snapshot stay in your browser. Uploaded files are read locally. Panda Federation does not save your searches to a database. Do not enter patient information.

**More free Panda Federation tools:** [All free tools](../) · [US Product Recall Lookup](../us-product-recalls/) · [US Federal Grants Tracker](../us-federal-grants/) · [CSV & JSON Merge/Dedupe](../dataset-merge-dedupe/) · [Domain WHOIS & RDAP Lookup](../domain-whois-lookup/)

Built by Panda Federation · Not affiliated with or endorsed by CMS, NLM, or NIH · Official data: CMS and NLM · Snapshot updated January 1, 2027.

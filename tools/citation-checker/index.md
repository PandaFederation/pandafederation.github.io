# Free Academic Citation & Retraction Checker · Panda Federation

Source: https://pandafederation.com/tools/citation-checker/

[Free tools](../) · Academic research · Live scholarly metadata

# Free Academic Citation & Retraction Checker

Check a DOI, PMID, paper title, or an entire AI-drafted bibliography for mismatched details and retractions, then copy clean APA or BibTeX citations.
**What this is**

A free, no-signup browser tool that checks up to 25 references against Crossref, OpenAlex, and PubMed. Nothing you enter is stored on Panda Federation's servers.
**What this is not**

It is not proof that a paper is accurate, peer-reviewed, or safe to rely on, and it cannot prove that a missing reference was fabricated. It does not read the full text or replace a manual check with the publisher.
Single lookupBatch bibliography (up to 25)Try a live example:Landmark paper DOIRetracted paper DOIPMID lookupMixed bibliography (3 lines)

**Paid option: bulk reference checks with the Reference Checker on Apify**

This browser tool is free for up to 25 references per check. For larger bibliographies, API workflows, or scheduled checks, the Reference Checker Actor on Apify charges **$0.01 per reference checked** on the free Apify plan (down to $0.007 on paid Apify plans). Each start also costs $0.00005 (the Apify Actor-start fee, one per GB of memory, minimum one). A blank demo run on Apify returns up to 5 sample rows with no per-result charge; the start fee still applies.

[Open the paid Reference Checker on Apify](https://pandafederation.com/go/citation-checker-paid) Opens the Apify Store listing, where Apify shows the current price and bills usage. This page stays free.

**Done-for-you: Citation Check Report**

Send us your reference list and we check it for you. Each reference comes back marked verified, mismatch, retracted, not found, or incomplete, with a corrected APA and BibTeX citation and a short summary of problems. **$19 for up to 200 references** or **$39 for up to 500 references**, one-time. At checkout, add a link to your bibliography file or a note that you will paste or email the references. Delivered within 2 business days.

[Done-for-you report: $19 (up to 200 references)](https://pandafederation.com/go/citation-checker-report) [Done-for-you report: $39 (up to 500 references)](https://pandafederation.com/go/citation-checker-report-500) Opens a Stripe checkout page. Sales tax is added where it applies. Questions: [support@pandafederation.com](mailto:support@pandafederation.com). Checkout for the done-for-you reports and monthly plans is currently processed through the Superdad's Store Stripe account, and the card statement descriptor is AGENSI.IO. It will move to Panda Federation LLC's own Stripe account soon. Refund and support requests go to [support@pandafederation.com](mailto:support@pandafederation.com).

## Results
Export CSVExport JSONCopy all BibTeXAll 0Verified 0Retracted / Notice 0Partial / Mismatch 0Not Found 0Incomplete Check 0Lookup Error 0

Exports and “Copy all BibTeX” include only the results shown by the current filter.

## Need to check larger bibliographies or automate reference checks?

This browser tool is free for up to 25 references per check. For larger batches, API workflows, or AI agents, use Panda Federation's separate research tools. Apify Actors are paid pay-per-event services; the prices below are for the free Apify plan, with lower per-item rates on paid plans.

- [Reference Checker on Apify](https://apify.com/pandadad0214/reference-checker) — checks existence, mismatches, retractions, and open access. **$0.01 per reference checked** (down to $0.007 on paid plans).
- [Citation Formatter on Apify](https://apify.com/pandadad0214/citation-formatter) — formats references as APA, MLA, Chicago, BibTeX, RIS, and more. **$0.003 per reference formatted** (down to $0.0021); unresolved references and duplicates are free.
- [Academic Research MCP on Apify](https://apify.com/pandadad0214/panda-research-mcp) — **$0.01 per successful reference-check or formatting call** (up to 10 references) and **$0.02 per successful literature search call** (up to 20 papers).
- [PubMed Evidence Table on Apify](https://apify.com/pandadad0214/pubmed-evidence-table) — builds systematic-review tables with retraction screening. **$0.004 per article returned** (down to $0.0028).

Each Apify Actor also charges $0.00005 per start event (one event per GB of memory, minimum one). See the linked Store pages for current pricing.
[Run bulk Reference Checker](https://apify.com/pandadad0214/reference-checker)[Research MCP on GitHub (free, MIT)](https://github.com/pandadad0214/panda-research-tools)[Browse all Apify Tools](../../apify.html)

The open-source GitHub MCP server is free to install and run yourself. Calls that use paid Apify Actors are billed to your own Apify account.

## How to read the results

- Status | Meaning | What to do
- Verified | The DOI or PMID resolved, or the title closely matched a publication. Any authors and year detected in a full reference agree with the record. | Read the paper to confirm it supports your claim.
- Retracted / Notice | A retracted paper is shown as **Retracted — Do Not Cite**, even if the citation also has a mismatch. At least one source reports a retraction, correction, expression of concern, or other publication update. The result links to the notice when available. | Open the linked notice before citing the work.
- Incomplete Check — Retry | The publication was found, but at least one database could not be checked. The result is not marked Verified until the missing check succeeds. | Check again later.
- Partial / Mismatch | A publication was found, but the title, first author, year, or identifier differs from what you entered. This is a common sign of an incorrect or AI-generated reference. | Compare your input with the recorded details and correct the reference.
- Not Found / Possible Hallucination | No sufficiently close record was found in the databases checked. | Check spelling and try the DOI. Older books, theses, and non-English works may not be indexed.

## Supported input formats

- **DOI:** `10.1038/nature14539`, `doi:10.1038/nature14539`, or `https://doi.org/10.1038/nature14539`.
- **PMID:** `PMID: 26017442`, a bare PubMed number, or a PubMed article URL.
- **arXiv:** `arXiv:1706.03762` or an arXiv abstract URL.
- **Title:** enter the paper title by itself. A title-only search cannot verify authors or publication year.
- **Full reference:** APA, Harvard, Vancouver, and quoted-title styles such as IEEE. Include the DOI or PMID at the end when you have one.

Crossref supplies publisher metadata and links to corrections and retractions, including Retraction Watch records. OpenAlex supplies its retraction flag, citation counts, and open-access links. PubMed supplies biomedical publication types and linked notices. If one database is unavailable, the tool shows the remaining data and marks the check as incomplete.

## Frequently Asked Questions

Does “Verified” mean the paper has never been retracted?

No. It means the reference matched a scholarly record and the databases checked did not report a retraction or notice at the time of the check. Retractions can take time to appear in metadata, so check the publisher's page for important work.

Does “Not Found” prove that an AI invented the citation?

No. Some legitimate books, chapters, theses, datasets, and older publications are missing from these indexes. A fabricated citation is one possible explanation; search the publisher or a library catalog before deciding.

Why would a correct citation show a different year?

Papers can appear online in one year and in print the next. The checker accepts the online and print years recorded by its sources. If a source lacks one of those dates, a legitimate citation can still be flagged.

Are my references uploaded or saved?

The checker runs in your browser and sends the identifiers and reference text directly to Crossref, OpenAlex, and NCBI PubMed to perform the lookup. Panda Federation does not store your references or uploaded text files. Those public databases receive the lookup requests and apply their own privacy policies and rate limits. Do not submit confidential or unpublished manuscript text.

Can I use the generated citations without reviewing them?

Review them before submitting your work. APA and BibTeX citations are generated from the available metadata, which may omit details such as editors, editions, or capitalization required by your style guide.

**More free Panda Federation tools:** [All free tools](../) · [SPF, DKIM & DMARC Checker](../email-security-checker/) · [H-1B LCA Sponsor Explorer](../h1b-visa-sponsors/) · [VIN Decoder & NHTSA Recall Lookup](../vin-recall-lookup/) · [US Federal Grants Tracker](../us-federal-grants/) · [US Product Recall Lookup](../us-product-recalls/) · [US HTS Tariff Lookup](../hts-tariff-lookup/) · [International Public Tenders](../intl-public-tenders/) · [CSV & JSON Merge/Dedupe](../dataset-merge-dedupe/) · [Hidden AI Injection Scanner](../hidden-ai-scanner/)

Built by Panda Federation · Live metadata from Crossref, OpenAlex, and NCBI PubMed · Updated December 26, 2026.

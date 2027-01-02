# VIN Decoder & NHTSA Recall Lookup · Panda Federation

Source: https://pandafederation.com/tools/vin-recall-lookup/

Free VIN Decoder · Official NHTSA Recall Data

# Free VIN Decoder & NHTSA Safety Recall Lookup

Decode any 17-character vehicle identification number (VIN) in your browser — country, manufacturer (WMI), model year, assembly plant code, serial number, and the official NHTSA modulo-11 check digit — then search **1,125** recent official NHTSA vehicle safety recall campaigns by make, model year, keyword, or Do Not Drive / Park Outside advisory.

**What it is:** a free, client-side ISO 3779 17-character VIN decoder and check-digit validator, paired with a searchable snapshot of official NHTSA vehicle safety recall campaigns from the NHTSA recalls flat file. **What it is not:** not a VIN-specific check of whether *your* car's recall repair was completed, not a Carfax or title history, and not legal or mechanic advice — for open-recall and repair-completion status on one specific VIN, check [nhtsa.gov/recalls](https://www.nhtsa.gov/recalls). **Try it fast:** paste a VIN below or tap an example VIN. **Pricing:** $0 here, no account, and your VIN never leaves your browser; bulk VIN decoding via [VIN Decoder + Recalls](https://apify.com/pandadad0214/vin-decoder-recalls) is $0.001 per VIN decoded on the Apify Store.

**Paid option: bulk VIN decoding with VIN Decoder + Recalls on Apify**

This page decodes one VIN at a time for free. To decode lists of up to 10,000 VINs per run with official NHTSA vPIC specs, recall campaigns, and complaint counts, and export Excel/CSV, the VIN Decoder + Recalls Actor on Apify charges **$0.001 per VIN decoded** on the free Apify plan. Each start also costs $0.00005 (the Apify Actor-start fee, one per GB of memory, minimum one). A blank demo run on Apify returns up to 5 sample rows with no per-result charge; the start fee still applies.

[Open the paid VIN Decoder + Recalls on Apify](https://pandafederation.com/go/vin-recall-lookup-paid) Opens the Apify Store listing, where Apify shows the current price and bills usage. This page stays free.

**Done-for-you: VIN Fleet Report**

Send us your VIN list and we return an Excel report with decoded NHTSA specs, check-digit validity, recall campaigns for each make, model, and year, and complaint counts. It reports recalls by model, not whether a specific vehicle's recall repair was completed. **$15 for up to 250 VINs** or **$29 for up to 1,000 VINs**, one-time. At checkout, add a link to your VIN list file. Delivered within 2 business days.

[Done-for-you VIN fleet report: $15 (up to 250 VINs)](https://pandafederation.com/go/vin-recall-lookup-report) [Done-for-you VIN fleet report: $29 (up to 1,000 VINs)](https://pandafederation.com/go/vin-recall-lookup-report-1000) Opens a Stripe checkout page. Sales tax is added where it applies. Questions: [support@pandafederation.com](mailto:support@pandafederation.com). Checkout for the done-for-you reports and monthly plans is currently processed through the Superdad's Store Stripe account, and the card statement descriptor is AGENSI.IO. It will move to Panda Federation LLC's own Stripe account soon. Refund and support requests go to [support@pandafederation.com](mailto:support@pandafederation.com).

## 1. Decode a VIN
Example VINs:Honda Accord 2003Tesla Model 3 2019Ford F-150 2013Toyota Camry 2012

Decoding runs entirely in your browser. Nothing you type is uploaded or stored.
****

Positions 1–3 WMI · 4–8 vehicle attributes · 9 check digit · 10 model year · 11 plant · 12–17 serial.
Filter recalls for this Make & Year[Check this VIN on NHTSA.gov](https://www.nhtsa.gov/recalls)

## 2. Official NHTSA Safety Recall Explorer
Make
 All makesModel year
 All model yearsSort
 Newest firstMost units affectedCampaign #All recallsDo Not DrivePark OutsideAny advisoryReset filtersCampaigns (filtered / total)—Potential units affected—Do Not Drive / Park Outside—Snapshot date2026-12-23Loading NHTSA recall snapshot...Copy shareable linkExport CSVExport JSON[Full snapshot (JSON)](recalls-data.json)

Loading official NHTSA recall campaigns...
Load more

## Need to decode hundreds or thousands of VINs with full NHTSA specs and recalls?

This page decodes one VIN at a time in your browser and shows a snapshot of recent campaigns. For bulk lists, use Panda Federation's **VIN Decoder + Recalls** Apify Actor: it decodes up to 10,000 VINs per run with the official NHTSA vPIC API (year, make, model, trim, body, engine, fuel, drivetrain, GVWR, plant, safety features) and adds NHTSA recall campaigns and complaint counts for each make/model/year, with Excel and CSV output. Pay-per-event on the Apify Store: **$0.001 per VIN decoded** on the free Apify plan (down to $0.0007 on paid Apify plans), plus a small Actor Start fee; VINs that cannot be decoded are skipped for free.
[VIN Decoder + Recalls on Apify](https://apify.com/pandadad0214/vin-decoder-recalls)[Panda Federation Tools on GitHub](https://github.com/pandadad0214/panda-federation-tools)[Browse all Apify Tools](../../apify.html)

```
curl -X POST "https://api.apify.com/v2/acts/pandadad0214~vin-decoder-recalls/run-sync-get-dataset-items?token=YOUR_APIFY_TOKEN" \
 -H "Content-Type: application/json" \
 -d '{"vins": ["1HGCM82633A004352", "5YJ3E1EA2KF317000"], "includeRecalls": true, "maxResults": 2}'
```

## Cite this dataset

Journalists, blogs, repair shops, and researchers are welcome to cite or link this snapshot. Suggested citation:

```
Panda Federation, "Free VIN Decoder & NHTSA Safety Recall Lookup," official NHTSA vehicle safety recalls snapshot (updated 2026-12-23), https://pandafederation.com/tools/vin-recall-lookup/
```
Copy citation

Embed or link: `<a href="https://pandafederation.com/tools/vin-recall-lookup/">Free VIN Decoder & NHTSA Safety Recall Lookup</a>` · Data file: [recalls-data.json](recalls-data.json)

## Frequently Asked Questions

### Where do these recall records come from?

Every campaign comes from the official, public [NHTSA recalls flat file](https://www.nhtsa.gov/nhtsa-datasets-and-apis) published by the U.S. Department of Transportation's National Highway Traffic Safety Administration. The snapshot keeps the 1,125 newest vehicle recall campaigns, one record per NHTSA campaign number, covering reports received 2025-09-11 to 2026-12-18. Snapshot generated 2026-12-23.

### Does a matching recall mean my vehicle is affected?

Not necessarily. Recalls usually cover specific production ranges within a model year, and a listed recall may already have been repaired. Enter your full VIN at [nhtsa.gov/recalls](https://www.nhtsa.gov/recalls) or contact the manufacturer to see open recalls for your exact vehicle.

### What does the check digit tell me?

Position 9 of a North American VIN is a check digit calculated from the other 16 characters with the NHTSA modulo-11 formula. If it does not match, the VIN was mistyped or is not valid. A passing check digit confirms the VIN is well-formed; it does not prove the vehicle exists.

### Why can the model year be ambiguous?

The position-10 year code repeats every 30 years (for example, "A" is 1980 or 2010). For vehicles built for North America, NHTSA's rule is that position 7 is numeric for 1980–2009 and alphabetic for 2010–2039, which this decoder uses. Some vehicles outside that rule can differ, so confirm the year on the vehicle label or with a full NHTSA vPIC decode.

### What do "Do Not Drive" and "Park Outside" mean?

These are NHTSA consumer advisories recorded on the recall. "Do Not Drive" means owners are advised not to drive the vehicle until it is repaired. "Park Outside" means owners are advised to park it away from structures because of fire risk. Follow the advisory and the manufacturer's instructions.

**More free Panda Federation tools:** [All free tools](../) · [US Product Recall Lookup](../us-product-recalls/) · [US HTS Tariff Lookup](../hts-tariff-lookup/) · [CSV & JSON Merge/Dedupe](../dataset-merge-dedupe/) · [Hidden AI Injection Scanner](../hidden-ai-scanner/) · [International Public Tenders](../intl-public-tenders/) · [US Federal Grants Tracker](../us-federal-grants/)

Built by Panda Federation · Official US federal data: NHTSA recalls flat file (static.nhtsa.gov) · Updated December 23, 2026.

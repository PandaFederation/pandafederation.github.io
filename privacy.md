# Privacy · Panda Federation

Source: https://pandafederation.com/privacy.html

# Privacy

Panda Federation is a small workshop. This page explains what personal data we handle on our website, in our tools and skills, and for paid products. We do not sell your personal data.

Effective and last updated: January 1, 2027.

## Website

You can browse pandafederation.com and use its free tools without creating an account. We do not have accounts, a shopping cart, or checkout on this site.

### Email and the contact form

- If you email [support@pandafederation.com](mailto:support@pandafederation.com), we receive your email address, the message, and any order or run details you include, so we can reply. Cloudflare forwards support mail to our support inboxes, including Google Gmail and the inbox of the assistant that helps us with support.
- If you use the [contact form](contact.html#form), we receive your name, your email address, the topic you pick, the optional order or run id, and your message. The form is run by a small Cloudflare Worker: it stores the message in a Cloudflare D1 database and emails it to support@pandafederation.com through Resend, our email delivery service. We use it only to reply to you. To limit abuse, the Worker also keeps a one-way hash of your IP address with the message, and short-lived rate-limit counters keyed by one-way hashes of your IP address and email address. We do not send an automatic copy of the form to you, and we do not add you to any mailing list.

### Hosting, analytics and cookies

- This website is hosted on GitHub Pages, and Cloudflare runs our DNS, delivers the site and its redirects, and runs the contact form. They may keep basic technical logs (such as IP address and browser type) to operate and secure the site.
- The pages load Cloudflare Web Analytics and Ahrefs Web Analytics, which help us see how many people visit and which pages they use.
- Some tool pages have a paid-option button that goes through a link on our own site (`/go/`). A small Cloudflare Worker counts those clicks as daily totals per button, so we can see whether the paid option is useful. It sets no cookies and does not store IP addresses, browser details, or anything that identifies you.
- We also use Microsoft Clarity for usage analytics, including heatmaps and session replay, to understand how visitors use the site. Clarity records pages visited, clicks, scrolling and mouse movement, along with device and browser details. It sets first-party cookies and may set Microsoft third-party cookies; Microsoft documents that one of those, MUID, is also used for advertising, site analytics and other operations. Microsoft processes this data under the [Microsoft Privacy Statement](https://www.microsoft.com/en-us/privacy/privacystatement). The contact form and the site search box are masked in Clarity, so what you type there is not recorded.
- The website uses your browser's local storage for two features: the site search caches its search index, and the US and EU public tenders page saves the notices you choose to save. This saved information stays in your browser, and you can remove it by clearing your browser's site data.
- The pages load the Inter font from Google Fonts, and on wide screens the home page loads the three.js library from jsDelivr for the 3D emblem. Some pages also load directory badge images from other websites. Those services receive your IP address and browser details when your browser fetches the files.
- Pages with a demo video load a thumbnail image from YouTube's image server when the thumbnail comes into view. The video player itself loads from YouTube's privacy-enhanced domain (youtube-nocookie.com) only if you choose to play the video. YouTube (Google) receives your IP address and browser details when either loads, and may store or read cookies when the player loads. See the [Google Privacy Policy](https://policies.google.com/privacy).

### Browser tools and site search

- Some browser tools work inside your browser with data served by this site. The browser VIN decoder, the CSV and JSON dataset tool, and the browser text scanner process what you enter in your browser without sending it to a lookup service. Site search also runs in your browser against a search index downloaded from this site.
- Other browser tools send your lookup directly from your browser to an outside service. That service receives your lookup and your IP address:

- Citation checker: Crossref, OpenAlex and NCBI PubMed (DOIs, paper titles and related citation details).
- Email security checker: Cloudflare DNS and Google Public DNS (the domain name; if you enter an email address, only the part after @ is used).
- Federal Register: the Federal Register (your search terms).
- Domain WHOIS lookup: IANA and public domain-registry RDAP servers (the domain name).
- NPI lookup: National Library of Medicine Clinical Tables (NPI numbers, provider or organization names, specialties, and practice locations). Searches of the saved NPI snapshot run in your browser.

- The US HTS tariff lookup on this website searches tariff data from the US International Trade Commission (USITC) that we download to this site in advance, so your search on that page is not sent to USITC.
- Please don't enter personal or confidential information into these tools.

## Remote MCP server and ChatGPT plugin

The free remote MCP server at mcp.pandafederation.com, also offered as the Panda Federation Public Data plugin for ChatGPT, is a read-only set of nine public-data tools. It needs no account, sign-in, or API key. The tools do not create, change or delete anything in the public sources they read.

- **What we receive:** the name of the tool and the input you or your AI assistant send to that tool, such as a DOI, paper title, search terms, VIN, domain name, location coordinates, or text to scan, plus your IP address and the technical details of the connection. When you use an AI assistant, that IP address may belong to the assistant's service.
- **What we don't receive:** we don't ask for your name, email address, payment details or sign-in. The server receives only the tool calls sent to it, not the rest of your conversation with your AI assistant.
- **Where it is stored:** the server runs on Cloudflare Workers. It has no database or permanent storage and keeps no user accounts, profiles or search history. Successful results are cached only temporarily, as described below.
- **Rate limits:** to limit each client to 60 requests per minute, the server uses your IP address (an IPv6 address is grouped into its /64 network) as a counter key. The Cloudflare cache counter is set to expire after 120 seconds from its last update; other counters are temporary Cloudflare rate-limit and server-memory counters.
- **Logging:** the server's code does not write logs of your inputs or results, and we have not enabled Workers observability, log forwarding or analytics for this server. Cloudflare may still keep basic technical logs (such as IP address) to operate and secure the service.

If you use the server through ChatGPT or another AI assistant, that assistant's own privacy policy covers your conversation and any record it keeps of the tool call and its result.

## How tool inputs are used

We use tool inputs only to perform the lookup, return the result and limit abuse. Unless a valid cached result already exists, the remote MCP server sends the relevant input to the public source below. These requests come from our server: they identify Panda Federation (Crossref and OpenAlex also receive our own support email address so the sources can contact us), use our own OpenAlex API key for OpenAlex, and do not include your IP address.

- Remote MCP tool | Who receives the input | Tool result cache
- Check a citation | Crossref and OpenAlex: DOI or paper title | 1,800 seconds (30 minutes)
- Search academic papers | Crossref and, depending on the request or if Crossref is unavailable, OpenAlex: search terms | 1,800 seconds (30 minutes)
- Search federal grants | Grants.gov: search terms and filters | 1,800 seconds (30 minutes)
- Search the Federal Register | Federal Register: search terms and filters | 1,800 seconds (30 minutes)
- Search US product recalls | US Consumer Product Safety Commission (CPSC): search keyword | 1,800 seconds (30 minutes)
- Decode a VIN and find recalls | NHTSA: the full VIN goes to NHTSA's decoder; the resulting make, model and year go to NHTSA's recall service | 21,600 seconds (6 hours)
- Check a domain's email security | Cloudflare DNS: the domain name and related DNS record names | 900 seconds (15 minutes)
- Search earthquakes | US Geological Survey (USGS): time, magnitude and location filters | 300 seconds (5 minutes)
- Scan text for hidden AI instructions | No outside service. The server checks the text itself and returns the result | Not cached (0 seconds)

The tool result cache is in Cloudflare's cache. Its key contains the tool name and the input, and the cached result can repeat that input. Anyone who sends exactly the same input may receive the same cached result; the cache does not let others see who made the earlier request. Failed or incomplete results are not stored in the result cache.

Separately, successful responses to direct (GET) requests made to public sources may also be cached in Cloudflare's cache, keyed by the request URL: 86,400 seconds (24 hours) for a single Crossref or OpenAlex record and for NHTSA VIN decoding; 21,600 seconds (6 hours) for NHTSA recalls; 1,800 seconds (30 minutes) for Crossref and OpenAlex searches and for the Federal Register and CPSC; 900 seconds (15 minutes) for Cloudflare DNS; and 300 seconds (5 minutes) for USGS. Grants.gov searches are sent as POST requests and are cached only as tool results.

The other tools described on this page also send inputs to outside sources:

- **Apify Actors:** each Actor sends what it needs to the source named on its listing. Examples include Crossref and OpenAlex for papers, NHTSA for VINs and recalls, and USITC for tariff data. The tariff Actor downloads the USITC tariff schedule itself; if you ask for customs rulings, it sends your search term to US Customs and Border Protection. Auditing, link-checking and monitoring Actors request the web pages you specify, and those websites receive the request. Lead-generation Actors may return public information about businesses or people, such as professional names or business contact details.
- **Agensi skills:** your AI assistant follows the skill's instructions and may send your input to Apify, to a public data source, to the websites you provide, or to an optional Agensi tool.

Each outside source handles incoming requests under its own policies. Please don't send personal or confidential information to these tools; they are built for public data.

## Apify Actors

Our Actors run on the Apify platform. Apify manages your Apify account and billing. When you start a run, the Actor receives the input you provide, which can include search terms, identifiers, web addresses, files or links to files, and webhook addresses.

- Apify stores the run's input, results and other output files in the storage of the Apify account that ran it. Actors also write run logs to Apify, which may include progress and error details and, depending on the Actor, some of the input.
- Some Actors, such as website change monitors, keep named Apify storage so they can compare one run with another. That storage remains until it is deleted in Apify.
- If you provide a webhook, for example for Slack or Discord, the Actor sends its results to that address.
- Apify gives us overall usage statistics for our Actors, such as the number of runs. Apify controls how long run data is kept under its own policies. See the [Apify privacy policy](https://docs.apify.com/legal/privacy-policy).

## Agensi skills

Our Agensi skills are instructions that Agensi delivers to your AI assistant. The assistant and the services it calls process the content of your task under their own policies.

- We don't run a separate server that collects what you do with a skill. If the skill calls one of our Actors or our remote MCP server, the sections above apply to that call.
- According to Agensi, creators can see a user's display name (or, for some purchases, a masked email address) when the user first uses or buys a skill or starts a purchase, along with reviews and feedback from the user's agent. Agensi says creators do not see what users search for or their individual tool use. See [Agensi's explanation of privacy when using skills](https://www.agensi.io/docs/privacy).
- Some skills offer Agensi's optional web reader for pages that build their content with JavaScript. If your agent uses it, the page address goes through Agensi to the provider of that reader, and any charge comes from your Agensi balance. The B2B Lead Generation & Enrichment skill also has an optional Agensi company-lookup tool attached.

## Paid products

- We do not collect or store card or bank details on pandafederation.com. Paid Apify Actor runs are billed by Apify. Paid Agensi skills are billed by Agensi, which uses Stripe for card payments.
- For purchases on Apify, Agensi, Fiverr, Upwork, or the [hardware shop](https://shop.pandafederation.com/), that platform's privacy policy covers the account and payment information you give them.
- If you order a service from us on Fiverr or Upwork, we receive the messages and files you send through that platform and use them to do the work, deliver it and provide support.
- If you contact us about an order, we receive whatever order details you choose to send.

## Selling data and advertising

We do not sell or rent your personal data, and we do not show advertisements on pandafederation.com. The remote MCP server contains no analytics or advertising code. We do not use advertising pixels of our own on the website; the website does use the analytics services above, and Microsoft's handling of Clarity data is described in its privacy statement.

## Third parties

These services help us operate, or receive data when you use a particular feature. Some are service providers working for us; others, such as app marketplaces and public data sources, decide for themselves how to handle the data they receive.

- **GitHub:** hosts this website.
- **Cloudflare:** DNS, website delivery and security, the contact form and its database, support email forwarding, the remote MCP server and its cache, and web analytics.
- **Resend and Google Gmail,** together with our support assistant's email service: delivery and storage of support email.
- **Microsoft Clarity, Cloudflare Web Analytics and Ahrefs:** website analytics.
- **YouTube (Google):** demo video thumbnails and, after you click play, embedded video players.
- **Google Fonts, jsDelivr and directory badge hosts:** fonts, a script library and badge images loaded by your browser.
- **Apify and Agensi:** distribution and running of Actors and skills, and billing.
- **Stripe:** card payments for Agensi purchases, through Agensi.
- **Fiverr and Upwork:** freelance orders and payments.
- **Public data sources and websites:** Crossref, OpenAlex, NCBI PubMed, Grants.gov, the Federal Register, CPSC, NHTSA, USGS, USITC, DNS resolvers, domain registries and other sources named above.

We may also share information if the law requires it, or to prevent fraud or abuse.

## Retention

- **Contact form:** a daily job deletes messages, including the IP address hash stored with them, from the contact database after 365 days. The same job deletes rate-limit counters after their window is more than one day old and any lock has ended. Copies sent by email remain in our support inboxes.
- **Support email:** we keep support conversations to answer you and to handle follow-up questions, and we delete them on request unless we need to keep a record for bookkeeping or legal reasons. We don't apply an automatic deletion period to email.
- **Remote MCP server:** cached results expire after the times listed above (at most 24 hours each); a new result cache can be created from an earlier cached source response. Rate-limit counters are temporary.
- **Website analytics:** Microsoft says Clarity keeps session playback data for 30 days, and keeps labeled or favorited sessions, click data and heatmaps for 9 months. Cloudflare and Ahrefs keep analytics data under their own policies.
- **Platforms and hosting:** Apify, Agensi, GitHub, Cloudflare and other platforms keep their own logs, storage and transaction records under their own policies.

## Your choices, deletion requests and questions

You can ask what information we have about you, or ask us to correct or delete it, through our [contact page](contact.html) or by writing [support@pandafederation.com](mailto:support@pandafederation.com). Use the same page for any privacy question. We may ask for information to confirm that the request is yours. We may need to keep some records (for example, a support thread about a paid order) for bookkeeping or legal reasons.

Because the remote MCP server has no accounts and does not tie lookups to a named user, we generally cannot find a particular person's remote MCP requests. Those cached entries expire on their own. You can delete your Apify run data in your Apify account. For data held by Apify, Agensi, Fiverr, Upwork or your AI assistant, you can also contact that service directly.

You can block or delete cookies, including analytics cookies, in your browser settings, or use a content blocker. The website's main content works without these cookies.

## Children

Our website and tools are not directed at children under 13, and we do not knowingly collect their personal information. If you believe a child under 13 has sent us personal information, contact us through our [contact page](contact.html) and we will delete it.

## Changes to this policy

If this policy changes in a meaningful way, we will update this page and the date.

Related pages: [Contact](contact.html) · [Terms](terms.html)

Last updated January 1, 2027.

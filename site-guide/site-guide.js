/*!
 * Panda Federation free site search ("site guide").
 * Local build for review. Not deployed.
 * Keyword search over a static index of public pandafederation.com pages.
 * Not generative AI: it finds and quotes existing pages. Questions stay in the browser;
 * the only request is for this site's own knowledge.json (skipped when the data is embedded).
 */
(function () {
  "use strict";

  var scriptEl = typeof document !== "undefined" ? document.currentScript : null;
  var baseUrl = scriptEl && scriptEl.src ? scriptEl.src.replace(/[?#].*$/, "").replace(/[^/]*$/, "") : null;

  var STARTERS = [
    "How much does it cost?",
    "Which tools are free?",
    "How do refunds work?",
    "How do I contact support?",
    "How do I install the MCP servers?",
    "Citation checker"
  ];

  var STOP = new Set(("a an the and or of to in on for is are was were be been am do does did how what where when why who whom which " +
    "much can could would should will shall may might i me my we our us you your it its this that these those with from into at by as " +
    "if then than so there here any some all please tell show find get want need have has had just also very really thing things " +
    "something someone use using used panda federation site website page pages").split(" "));

  // Concept groups: any trigger expands the query with the group's search terms.
  var CONCEPTS = [
    { name: "pricing", triggers: ["cost", "costs", "price", "prices", "pricing", "priced", "fee", "fees", "charge", "charges", "charged",
        "billing", "billed", "bill", "expensive", "rate", "rates", "pay", "payment", "payments", "subscription", "how much", "per result", "usd"],
      terms: ["pricing", "price", "rate", "cost"], pages: { "/pricing.html": 14 } },
    { name: "free", triggers: ["free", "no cost", "without paying", "gratis", "no charge", "zero cost", "$0"],
      terms: ["free"], pages: { "/tools/": 8, "/pricing.html": 3 } },
    { name: "refund", triggers: ["refund", "refunds", "refunded", "money back", "money-back", "reimburse", "reimbursement", "chargeback",
        "return policy", "cancel", "cancellation", "dispute"],
      terms: ["refund", "refunds"], pages: { "/refunds.html": 16 } },
    { name: "support", triggers: ["support", "contact", "help", "email", "e-mail", "reach", "customer service", "talk to", "question",
        "questions", "human", "reply", "respond", "response time"],
      terms: ["contact", "support", "email"], pages: { "/contact.html": 14 } },
    { name: "install", triggers: ["install", "installs", "installing", "installation", "setup", "set up", "configure", "configuration",
        "uvx", "add to claude", "claude desktop", "cursor", "get started", "getting started"],
      terms: ["install", "uvx"], pages: { "/mcp.html": 8 } },
    { name: "privacy", triggers: ["privacy", "personal data", "cookies", "cookie", "my data", "delete my", "gdpr", "stored"],
      terms: ["privacy"], pages: { "/privacy.html": 10 } },
    { name: "terms", triggers: ["terms", "terms of use", "license", "licence", "legal"],
      terms: ["terms"], pages: { "/terms.html": 8 } }
  ];

  // Topic synonyms: a query word also looks for these related words (lower weight).
  var SYNONYMS = {
    tariff: ["hts", "duty"], tariffs: ["hts", "duty"], duty: ["hts", "tariff"], duties: ["hts", "tariff"], customs: ["hts", "tariff"], hts: ["tariff", "duty"],
    citation: ["reference", "citations"], citations: ["reference", "citation"], reference: ["citation"], references: ["citation", "reference"],
    retraction: ["retracted"], retracted: ["retraction"], doi: ["citation", "reference"], bibliography: ["citation", "reference"],
    recall: ["recalls"], recalls: ["recall"], vin: ["vehicle", "nhtsa"], vehicle: ["vin", "nhtsa"], car: ["vin", "vehicle"],
    grant: ["grants"], grants: ["grant", "sbir"], funding: ["grants", "sbir"], sbir: ["grants"],
    tender: ["tenders", "procurement"], tenders: ["tender", "procurement"], procurement: ["tenders", "contracts"], bids: ["contracts", "sam.gov", "tenders"],
    regulation: ["federal register", "rules"], regulations: ["federal register", "rules"], "federal register": ["rules"], rulemaking: ["federal register"],
    csv: ["dataset", "merge"], dedupe: ["deduplicate", "merge"], duplicate: ["dedupe"], duplicates: ["dedupe"], merge: ["dedupe", "csv"], spreadsheet: ["csv"],
    spf: ["dmarc", "dkim", "email"], dmarc: ["spf", "dkim"], dkim: ["spf", "dmarc"], deliverability: ["spf", "dmarc"],
    injection: ["prompt", "hidden"], "prompt injection": ["hidden", "scanner"], invisible: ["hidden", "zero-width"],
    visa: ["h-1b", "lca"], h1b: ["h-1b"], "h-1b": ["h1b", "visa", "lca"], sponsor: ["sponsors"], sponsors: ["sponsor"],
    broker: ["data broker", "opt-out"], "opt out": ["opt-out", "data broker"], optout: ["opt-out"],
    mcp: ["mcp server", "uvx"], claude: ["mcp"], agent: ["mcp"], agents: ["mcp"],
    actor: ["apify"], actors: ["apify"], scraper: ["apify", "actor"], api: ["apify"],
    buy: ["pricing", "billing"], purchase: ["pricing", "billing"], order: ["contact", "refunds"],
    invoice: ["billing", "pricing"], receipt: ["billing"],
    company: ["about"], who: ["about"],
    book: ["books", "spiral saga"], books: ["spiral saga"],
    kit: ["quiet file team"], quiet: ["quiet file team"]
  };

  function normalize(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[‘’ʼ]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/h[\s-]?1[\s-]?b/g, "h-1b")
      .replace(/e-?mail/g, "email")
      .replace(/opt[\s-]?out/g, "opt-out");
  }

  function stem(w) {
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + "y";
    if (w.length > 4 && /(ses|xes|ches|shes)$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }

  function words(s) {
    return normalize(s).match(/\$?\d+(?:\.\d+)?|[a-z0-9]+(?:[-.][a-z0-9]+)*/g) || [];
  }

  function transposed(a, b) {
    if (a.length !== b.length || a === b) return false;
    var diff = [];
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) diff.push(i);
    return diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]];
  }

  function editDistance1(a, b) {
    if (a === b) return true;
    var la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    var i = 0, j = 0, edits = 0;
    while (i < la && j < lb) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++edits > 1) return false;
      if (la > lb) i++; else if (lb > la) j++; else { i++; j++; }
    }
    return edits + (la - i) + (lb - j) <= 1;
  }

  function analyze(query) {
    var q = normalize(query).slice(0, 200);
    var raw = words(q);
    var concepts = [];
    CONCEPTS.forEach(function (c) {
      var hit = c.triggers.some(function (t) {
        if (t.indexOf(" ") >= 0 || /[^a-z0-9]/.test(t)) return q.indexOf(t) >= 0;
        return raw.indexOf(t) >= 0 || raw.map(stem).indexOf(stem(t)) >= 0;
      });
      if (hit) concepts.push(c);
    });
    var terms = [];
    raw.forEach(function (w) {
      if (STOP.has(w) || w.length < 2) return;
      terms.push(w);
    });
    // "how much" is a pricing phrase even though both words are otherwise weak.
    var phraseSyn = [];
    Object.keys(SYNONYMS).forEach(function (k) {
      if (k.indexOf(" ") >= 0 || k.indexOf("-") >= 0) { if (q.indexOf(k) >= 0) phraseSyn = phraseSyn.concat(SYNONYMS[k]); }
    });
    return { q: q, raw: raw, terms: terms, concepts: concepts, phraseSyn: phraseSyn };
  }

  function prepare(docs) {
    return docs.map(function (d) {
      var title = normalize(d.title);
      var body = normalize((d.desc || "") + " " + d.passages.join(" "));
      var urlWords = normalize(d.url.replace(/#:~:text=.*$/, "").replace(/[^a-z0-9]+/g, " "));
      return {
        doc: d,
        title: title,
        titleWords: words(title).map(stem),
        body: body,
        bodyWords: words(body).map(stem),
        urlWords: urlWords,
        base: d.url.replace(/#:~:text=.*$/, "")
      };
    });
  }

  function countWord(list, w) {
    var n = 0;
    for (var i = 0; i < list.length; i++) if (list[i] === w) n++;
    return n;
  }

  function termScore(p, term, weight) {
    var st = stem(term);
    var s = 0, matched = false;
    if (p.titleWords.indexOf(st) >= 0) { s += 9; matched = true; }
    else if (term.length >= 4 && p.titleWords.some(function (t) { return t.indexOf(st) === 0; })) { s += 5; matched = true; }
    if (p.urlWords.split(" ").indexOf(st) >= 0) { s += 4; matched = true; }
    var n = countWord(p.bodyWords, st);
    if (!n && term.length >= 5) {
      // prefix match for longer words (e.g. "retract" -> "retracted")
      for (var i = 0; i < p.bodyWords.length; i++) if (p.bodyWords[i].length > st.length && p.bodyWords[i].indexOf(st) === 0) { n++; if (n > 3) break; }
    }
    if (n) { s += Math.min(n, 5) * 1.2; matched = true; }
    if (!matched && st.length >= 5) {
      // one-edit typo tolerance against title words
      if (p.titleWords.some(function (t) { return t.length >= 5 && (editDistance1(t, st) || transposed(t, st)); })) { s += 5; matched = true; }
    }
    return { s: s * weight, matched: matched };
  }

  function search(index, query, limit) {
    limit = limit || 6;
    var a = analyze(query);
    if (!a.raw.length) return { state: "empty", hits: [], analysis: a };
    if (!a.terms.length && !a.concepts.length) {
      var rawTerms = a.raw.filter(function (w) { return w.length >= 3 && !STOP.has(w); });
      if (!rawTerms.length) return { state: "none", hits: [], analysis: a };
      a.terms = rawTerms;
    }

    var expanded = [];
    a.terms.forEach(function (t) {
      expanded.push([t, 1]);
      var syn = (Object.prototype.hasOwnProperty.call(SYNONYMS, t) ? SYNONYMS[t] : (Object.prototype.hasOwnProperty.call(SYNONYMS, stem(t)) ? SYNONYMS[stem(t)] : []));
      syn.forEach(function (x) { expanded.push([x, 0.45]); });
    });
    a.phraseSyn.forEach(function (x) { expanded.push([x, 0.45]); });
    a.concepts.forEach(function (c) { c.terms.forEach(function (t) { expanded.push([t, a.terms.length ? 0.5 : 1]); }); });

    var phrase = a.terms.join(" ");
    var wantsNew = /what.?s new|whats new|changelog|recent updates|latest updates/.test(a.q);
    var scored = index.map(function (p) {
      var s = 0, matchedTerms = 0;
      a.terms.forEach(function (t) {
        var r = termScore(p, t, 1);
        s += r.s;
        if (r.matched) matchedTerms++;
      });
      expanded.forEach(function (pair) { if (pair[1] < 1) s += termScore(p, pair[0], pair[1]).s; });
      if (phrase.length >= 4 && a.terms.length > 1 && p.title.indexOf(phrase) >= 0) s += 8;
      var coverage = a.terms.length ? matchedTerms / a.terms.length : 0;
      a.concepts.forEach(function (c) {
        var boost = Object.prototype.hasOwnProperty.call(c.pages, p.doc.url) ? c.pages[p.doc.url] : 0;
        if (boost) s += boost * (a.terms.length && coverage < 0.5 && !a.concepts.length ? 0.5 : 1);
      });
      if (wantsNew && p.doc.url === "/whats-new/") s += 30;
      if (generalPricing(a) && p.doc.url === "/") s += 26;
      // Prefer the page itself over a product card when scores tie.
      if (p.doc.url.indexOf("#:~:text=") < 0 && !p.doc.external) s += 0.3;
      return { p: p, s: s, matchedTerms: matchedTerms, coverage: coverage };
    });

    var contentTerms = a.terms.filter(function (t) {
      return !a.concepts.some(function (c) { return c.triggers.indexOf(t) >= 0 || c.terms.indexOf(t) >= 0; });
    });
    scored = scored.filter(function (x) {
      if (x.s < 2.5) return false;
      if (a.terms.length && x.matchedTerms === 0 && !a.concepts.length) return false;
      // If the query has topical words, require at least one of them to match somewhere,
      // unless a concept page is being boosted and all topical words are generic.
      if (contentTerms.length && a.concepts.length) {
        var any = contentTerms.some(function (t) { return termScore(x.p, t, 1).matched; });
        var boosted = a.concepts.some(function (c) { return Object.prototype.hasOwnProperty.call(c.pages, x.p.doc.url); });
        if (!any && !boosted) return false;
        if (!any && boosted && contentTerms.some(function (t) { return t.length >= 6 && !/^(please|really)$/.test(t); }) && contentTerms.length >= 2) return false;
      } else if (contentTerms.length && !a.concepts.length) {
        var m = contentTerms.filter(function (t) { return termScore(x.p, t, 1).matched; }).length;
        if (m === 0) return false;
        var titleHit = contentTerms.some(function (t) { var st = stem(t); return x.p.titleWords.indexOf(st) >= 0; });
        if (contentTerms.length >= 3 && m / contentTerms.length < 0.34 && !titleHit) return false;
      }
      return true;
    }).sort(function (x, y) { return y.s - x.s; });

    var hits = [], perBase = Object.create(null);
    for (var i = 0; i < scored.length && hits.length < limit; i++) {
      var x = scored[i];
      if (hits.length && x.s < scored[0].s * 0.28) break;
      var b = x.p.base + (x.p.doc.external ? x.p.doc.url : "");
      perBase[b] = (perBase[b] || 0) + 1;
      if (perBase[b] > 1) continue;
      hits.push({ doc: x.p.doc, score: Math.round(x.s * 10) / 10, excerpt: excerpt(x.p.doc, a, expanded) });
    }
    return { state: hits.length ? "hits" : "none", hits: hits, analysis: a };
  }

  // A pricing question with no product named ("How much does it cost?", "pricing").
  function generalPricing(a) {
    if (!a.concepts.some(function (c) { return c.name === "pricing"; })) return false;
    return !a.terms.some(function (t) {
      return !GENERIC_Q.has(t) && !a.concepts.some(function (c) { return c.triggers.indexOf(t) >= 0 || c.terms.indexOf(t) >= 0; });
    });
  }

  function conceptOnly(a, name) {
    if (!a.concepts.some(function (c) { return c.name === name; })) return false;
    return !a.terms.some(function (t) {
      return !GENERIC_Q.has(t) && !a.concepts.some(function (c) { return c.triggers.indexOf(t) >= 0 || c.terms.indexOf(t) >= 0; });
    });
  }

  var GENERIC_Q = new Set(["work", "works", "working", "long", "soon", "quickly", "fast", "until", "time"]);

  // Visitor-facing passages to quote first for general questions about a page.
  var PREFERRED = [
    { concept: "pricing", url: "/", re: /^What this is \(and is not\)/ },
    { concept: "pricing", url: "/pricing.html", re: /^Installing a Panda Federation MCP server from PyPI is free/ },
    { concept: "pricing", url: "/apify.html", re: /^What these are not/ },
    { concept: "refund", url: "/refunds.html", re: /^Who issued the charge is who can refund it/ },
    { concept: "support", url: "/contact.html", re: /^Panda Federation is a small workshop in Arizona/, join: [/^Email:\s*\S+@/, /^We reply by email within/] },
    { concept: "privacy", url: "/privacy.html", re: /^Panda Federation is a small workshop\. We collect only/ },
    { concept: "terms", url: "/terms.html", re: /^These terms cover use of/ }
  ];

  function excerptNeedles(a, expanded) {
    var out = [];
    a.terms.forEach(function (t) { out.push(stem(t)); });
    a.concepts.forEach(function (c) { c.terms.forEach(function (t) { out.push(t); }); });
    expanded.forEach(function (pair) { if (out.indexOf(pair[0]) < 0) out.push(pair[0]); });
    return out.filter(function (t) { return t.length >= 3; });
  }

  function excerpt(doc, a, expanded) {
    var needles = excerptNeedles(a, expanded);
    var best = null, bestScore = -1;
    for (var pi = 0; pi < PREFERRED.length; pi++) {
      var pref = PREFERRED[pi];
      if (doc.url !== pref.url || !conceptOnly(a, pref.concept)) continue;
      for (var pj = 0; pj < doc.passages.length; pj++) {
        if (pref.re.test(doc.passages[pj])) {
          var text = doc.passages[pj];
          (pref.join || []).forEach(function (jr) {
            var extra = doc.passages.filter(function (q) { return jr.test(q); })[0];
            if (extra) text += (/[.!?]$/.test(text) ? " " : ". ") + extra;
          });
          return trimPassage(text, needles, 320);
        }
      }
    }
    doc.passages.forEach(function (psg, idx) {
      if (psg.length < 45 || psg === doc.title || /^(Free tools|Free browser tool|Free public-data tool|Free Verified)\b/.test(psg) || /^Built by Panda Federation/.test(psg)) return;
      if (/^(curl |{"mcpServers")/.test(psg)) return;
      // Citation boilerplate ("Panda Federation, "...", (accessed ...)"), not a description.
      if (/^Panda Federation, ["\u201c]/.test(psg) || /\(accessed [A-Z][a-z]+ \d/.test(psg)) return;
      var ws = words(psg).map(stem);
      var sc = 0, distinct = 0;
      needles.forEach(function (n, ni) {
        var c = countWord(ws, stem(n));
        if (!c && n.length >= 5) c = ws.filter(function (w) { return w.indexOf(n) === 0; }).length ? 1 : 0;
        if (c) { distinct++; sc += (ni < a.terms.length ? 3 : 1.5) + Math.min(c, 3) * 0.3; }
      });
      // Prefer the page's opening summary unless a later passage matches clearly more query terms.
      if (idx <= 6 && psg.length >= 70) sc += 5.0 - idx * 0.25;
      if (/^what (this|it) is/i.test(psg)) sc += 0.6;
      // Technical build notes and bare price lines are poor answers to general questions.
      if (/rebuilt from the Apify Store API when this site builds/.test(psg)) sc -= 4;
      if (/^[^:]{0,140}: List rate:/.test(psg) && !a.terms.some(function (t) { return t.length >= 5 && normalize(psg).indexOf(t) >= 0 && !/^(price|pricing|costs?)$/.test(t); })) sc -= 2;
      if (/for reference only and is not/.test(psg) && !/reference only/.test(a.q)) sc -= 3;
      if (/welcome to link directly/.test(psg)) sc -= 3;
      if (/^\[[^\]]+\]\(https?:/.test(psg)) return;
      sc += distinct * 0.5;
      if (!best || sc > best.sc) best = { psg: psg, sc: sc };
    });
    if (!best) {
      var fallback = doc.passages.filter(function (p) { return p.length >= 25; })[0] || doc.desc || doc.passages[0] || "";
      best = { psg: fallback };
    }
    return trimPassage(best.psg, needles, 240);
  }

  function trimPassage(text, needles, max) {
    text = text.replace(/\s+/g, " ").trim();
    if (text.length <= max) return text;
    var lower = text.toLowerCase();
    var at = -1;
    for (var i = 0; i < needles.length; i++) {
      var k = lower.indexOf(needles[i]);
      if (k >= 0 && (at < 0 || k < at)) at = k;
    }
    var start = 0;
    if (at > max * 0.6) {
      start = at - Math.floor(max * 0.35);
      var sp = text.indexOf(" ", start);
      start = sp >= 0 ? sp + 1 : start;
      // prefer starting at a sentence boundary if one is close
      var sent = text.lastIndexOf(". ", at);
      if (sent >= 0 && at - sent < max * 0.6) start = sent + 2;
    }
    var end = Math.min(text.length, start + max);
    if (end < text.length) {
      var cut = text.lastIndexOf(" ", end);
      if (cut > start + max * 0.5) end = cut;
    }
    var out = text.slice(start, end).replace(/[\s,;:]+$/, "");
    return (start > 0 ? "… " : "") + out + (end < text.length ? " …" : "");
  }

  function highlightTerms(a) {
    var set = Object.create(null);
    a.terms.forEach(function (t) { set[stem(t)] = 1; });
    a.concepts.forEach(function (c) { c.terms.forEach(function (t) { words(t).forEach(function (w) { set[stem(w)] = 1; }); }); });
    return set;
  }

  function appendHighlighted(el, text, set) {
    var re = /[A-Za-z0-9][A-Za-z0-9'-]*/g, last = 0, m;
    while ((m = re.exec(text))) {
      var w = m[0];
      var key = stem(normalize(w).replace(/'s$/, ""));
      if (set[key] || set[normalize(w)]) {
        if (m.index > last) el.appendChild(document.createTextNode(text.slice(last, m.index)));
        var mark = document.createElement("mark");
        mark.textContent = w;
        el.appendChild(mark);
        last = m.index + w.length;
      }
    }
    if (last < text.length) el.appendChild(document.createTextNode(text.slice(last)));
  }

  var ALLOWED_HOSTS = Object.create(null);
  [
    "apify.com", "www.apify.com",
    "github.com", "www.github.com",
    "agensi.io", "www.agensi.io",
    "pypi.org",
    "pandafederation.com", "www.pandafederation.com",
    "pandadad0214.github.io",
    "registry.modelcontextprotocol.io"
  ].forEach(function (h) { ALLOWED_HOSTS[h] = true; });

  var DANGEROUS_TEXT_RE = /<\s*(script|iframe|object|embed|svg)\b|\bon(error|load|click|mouseover)\s*=/i;
  var CACHE_KEY = "pf_site_guide_cache_v1";
  var CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

  function safeUrl(raw) {
    if (typeof raw !== "string") return null;
    var u = raw.trim();
    if (!u || u.length > 512) return null;
    if (/[\x00-\x1f\x7f\\\s]/.test(u)) return null;
    var low = u.toLowerCase();
    if (/^(javascript|data|vbscript|file|blob|about):/.test(low)) return null;
    if (u.charAt(0) === "/") {
      // Block protocol-relative URLs like //evil.com
      if (u.charAt(1) === "/") return null;
      return u;
    }
    try {
      var parsed = new URL(u);
      if (parsed.protocol !== "https:") return null;
      if (parsed.username || parsed.password) return null;
      var host = parsed.hostname.toLowerCase();
      if (!ALLOWED_HOSTS[host]) return null;
      return parsed.href;
    } catch (e) {
      return null;
    }
  }

  function validateIndexData(data) {
    if (!data || typeof data !== "object") return null;
    if (data.site !== "https://pandafederation.com") return null;
    if (!Array.isArray(data.docs) || data.docs.length === 0) return null;
    var cleanDocs = [];
    var rejected = 0;
    for (var i = 0; i < data.docs.length; i++) {
      var d = data.docs[i];
      if (!d || typeof d !== "object") { rejected++; continue; }
      var url = safeUrl(d.url);
      if (!url) { rejected++; continue; }
      var title = typeof d.title === "string" ? d.title.trim() : "";
      if (!title || DANGEROUS_TEXT_RE.test(title)) { rejected++; continue; }
      var desc = typeof d.desc === "string" ? d.desc.trim() : "";
      if (DANGEROUS_TEXT_RE.test(desc)) { rejected++; continue; }
      var rawPassages = Array.isArray(d.passages) ? d.passages : [];
      var passages = [];
      var badPassage = false;
      for (var j = 0; j < rawPassages.length; j++) {
        var p = typeof rawPassages[j] === "string" ? rawPassages[j] : "";
        if (!p) continue;
        if (DANGEROUS_TEXT_RE.test(p)) { badPassage = true; break; }
        passages.push(p);
      }
      if (badPassage) { rejected++; continue; }
      cleanDocs.push({
        title: title,
        url: url,
        kind: typeof d.kind === "string" ? d.kind : "Site page",
        desc: desc,
        passages: passages,
        external: Boolean(d.external) && url.charAt(0) !== "/",
        listedOn: typeof d.listedOn === "string" ? (safeUrl(d.listedOn) || "") : ""
      });
    }
    // If more than 10% of entries were rejected as invalid/unsafe, refuse the whole payload
    // so a tampered index or compromised backup is never trusted.
    if (!cleanDocs.length || rejected > Math.max(2, Math.floor(data.docs.length * 0.1))) return null;
    return {
      version: data.version || 1,
      generated: typeof data.generated === "string" ? data.generated : "",
      site: data.site,
      contentSha256: typeof data.contentSha256 === "string" ? data.contentSha256 : "",
      docs: cleanDocs
    };
  }

  // Root-relative links work on every nested page; the downloadable preview uses absolute links.
  function siteHref(u) {
    var safe = safeUrl(u);
    if (!safe) return "/contact.html";
    if (safe.charAt(0) !== "/") return safe;
    if (location.protocol === "file:" || window.PANDA_SITE_GUIDE_PREVIEW) return "https://pandafederation.com" + safe;
    return safe;
  }

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }

  function displayUrl(doc) {
    if (doc.external) {
      try { var u = new URL(doc.url); return u.hostname.replace(/^www\./, "") + u.pathname; } catch (e) { return doc.url; }
    }
    return "pandafederation.com" + doc.url.replace(/#:~:text=.*$/, "") + (doc.url.indexOf("#:~:text=") >= 0 ? " (section)" : "");
  }

  var uid = 0;
  function mount(data, loadError, source) {
    if (document.getElementById("pf-guide")) return;
    var docs = data && Array.isArray(data.docs) ? data.docs : [];
    var index = prepare(docs);
    var id = "pf-guide-" + (++uid);

    var root = el("div", { id: "pf-guide" });
    var panel = el("section", { id: id + "-panel", "class": "pf-guide-panel", role: "dialog", "aria-modal": "false", "aria-labelledby": id + "-title", hidden: "" });
    var head = el("div", { "class": "pf-guide-head" });
    var titleWrap = el("div");
    titleWrap.appendChild(el("h2", { id: id + "-title" }, "Free site search"));
    titleWrap.appendChild(el("p", { "class": "pf-guide-badge" }, "Keyword search, not generative AI"));
    var close = el("button", { type: "button", "class": "pf-guide-close", "aria-label": "Close site search" }, "×");
    head.appendChild(titleWrap); head.appendChild(close);
    panel.appendChild(head);
    panel.appendChild(el("p", { "class": "pf-guide-note" }, "Finds matching pages on pandafederation.com and quotes them. It does not write new answers. Your question stays in this browser."));
    if (source === "backup" || source === "cache") {
      panel.appendChild(el("p", { "class": "pf-guide-cache-note" }, source === "backup" ? "Using verified backup index." : "Using verified cached index from a recent visit."));
    }

    var form = el("form", { "class": "pf-guide-form", role: "search" });
    var label = el("label", { "for": id + "-q" }, "Search the site");
    var row = el("div", { "class": "pf-guide-row" });
    var input = el("input", { id: id + "-q", name: "q", type: "search", autocomplete: "off", spellcheck: "false", maxlength: "200",
      placeholder: "e.g. pricing, refunds, citation checker", "aria-controls": id + "-results" });
    var submit = el("button", { type: "submit", "class": "pf-guide-submit" }, "Search");
    row.appendChild(input); row.appendChild(submit);
    form.appendChild(label); form.appendChild(row);
    panel.appendChild(form);

    var starters = el("div", { "class": "pf-guide-starters", role: "group", "aria-label": "Example searches" });
    STARTERS.forEach(function (q) {
      var b = el("button", { type: "button" }, q);
      b.addEventListener("click", function () { input.value = q; run(q); input.focus(); });
      starters.appendChild(b);
    });
    panel.appendChild(starters);

    var results = el("div", { id: id + "-results", "class": "pf-guide-results", role: "region", "aria-live": "polite", "aria-label": "Search results" });
    panel.appendChild(results);

    var foot = el("p", { "class": "pf-guide-foot" });
    foot.appendChild(document.createTextNode("Can't find it? "));
    foot.appendChild(el("a", { href: siteHref("/contact.html") }, "Contact support"));
    foot.appendChild(document.createTextNode(" · "));
    foot.appendChild(el("a", { href: siteHref("/pricing.html") }, "Pricing"));
    foot.appendChild(document.createTextNode(" · "));
    foot.appendChild(el("a", { href: siteHref("/refunds.html") }, "Refunds"));
    panel.appendChild(foot);

    var open = el("button", { type: "button", id: "pf-guide-open", "aria-expanded": "false", "aria-controls": id + "-panel" });
    open.appendChild(el("span", { "aria-hidden": "true", "class": "pf-guide-icon" }, "⌕"));
    open.appendChild(el("span", null, "Free site search"));

    root.appendChild(panel);
    root.appendChild(open);
    document.body.appendChild(root);

    function contactFallback(container, lead) {
      container.appendChild(el("p", null, lead));
      var p = el("p");
      p.appendChild(document.createTextNode("You can "));
      p.appendChild(el("a", { href: siteHref("/contact.html") }, "contact support"));
      p.appendChild(document.createTextNode(", or browse "));
      p.appendChild(el("a", { href: siteHref("/tools/") }, "the free tools"));
      p.appendChild(document.createTextNode(" and "));
      p.appendChild(el("a", { href: siteHref("/pricing.html") }, "pricing"));
      p.appendChild(document.createTextNode("."));
      container.appendChild(p);
    }

    function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

    function run(q) {
      var searched = !!(String(q || "").trim()) && !(loadError || !docs.length);
      if (searched) starters.setAttribute("data-compact", ""); else starters.removeAttribute("data-compact");
      clear(results);
      if (loadError || !docs.length) {
        contactFallback(results, "The search index could not be loaded right now.");
        return;
      }
      var res = search(index, q);
      if (res.state === "empty") {
        results.appendChild(el("p", null, "Type a question or a tool name, or pick an example above."));
        return;
      }
      if (res.state === "none") {
        contactFallback(results, "No matching page was found for “" + String(q).trim().slice(0, 80) + "”. Try a tool name or a topic such as pricing, refunds, or MCP install.");
        return;
      }
      var summary = el("p", { "class": "pf-guide-count" }, res.hits.length + (res.hits.length === 1 ? " matching page" : " matching pages"));
      results.appendChild(summary);
      var list = el("ol", { "class": "pf-guide-list" });
      var hset = highlightTerms(res.analysis);
      res.hits.forEach(function (h) {
        var li = el("li");
        var art = el("article");
        var meta = el("p", { "class": "pf-guide-kind" }, h.doc.kind + (h.doc.external ? " · opens " + displayUrl(h.doc).split("/")[0] : ""));
        var h3 = el("h3");
        var a = el("a", { href: siteHref(h.doc.url) });
        if (h.doc.external) { a.setAttribute("rel", "noopener noreferrer"); }
        appendHighlighted(a, h.doc.title, hset);
        h3.appendChild(a);
        var p = el("p", { "class": "pf-guide-excerpt" });
        appendHighlighted(p, h.excerpt, hset);
        var url = el("p", { "class": "pf-guide-url" }, displayUrl(h.doc));
        art.appendChild(meta); art.appendChild(h3); art.appendChild(p); art.appendChild(url);
        li.appendChild(art);
        list.appendChild(li);
      });
      results.appendChild(list);
    }

    function setOpen(show) {
      panel.hidden = !show;
      // The launcher sits under the panel's bottom-right corner, so hide it while the panel is open.
      open.hidden = show;
      if (show) root.setAttribute("data-open", ""); else root.removeAttribute("data-open");
      open.setAttribute("aria-expanded", String(show));
      if (show) {
        if (loadError || !docs.length) run("");
        input.focus();
      } else {
        open.focus();
      }
    }

    open.addEventListener("click", function () { setOpen(panel.hidden); });
    close.addEventListener("click", function () { setOpen(false); });
    form.addEventListener("submit", function (e) { e.preventDefault(); run(input.value); try { input.setSelectionRange(0, 0); input.scrollLeft = 0; } catch (err) {} });
    var timer = null;
    input.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () { if (input.value.trim()) run(input.value); else { clear(results); starters.removeAttribute("data-compact"); } }, 180);
    });
    root.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !panel.hidden) { e.stopPropagation(); setOpen(false); }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !panel.hidden) setOpen(false);
    });

    window.PandaSiteGuide = window.PandaSiteGuide || {};
    window.PandaSiteGuide.search = function (q, limit) { return search(index, q, limit); };
    window.PandaSiteGuide.docs = docs;
    window.PandaSiteGuide.open = function () { setOpen(true); };
    window.PandaSiteGuide.source = source || (loadError ? "unavailable" : "primary");
  }

  function ensureStyles() {
    if (!baseUrl || document.querySelector('link[data-pf-guide-css]')) return;
    var link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = baseUrl + "site-guide.css";
    link.setAttribute("data-pf-guide-css", "");
    document.head.appendChild(link);
  }

  function fetchJson(url, timeoutMs, cacheMode) {
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, timeoutMs || 6000) : null;
    var opts = { credentials: "same-origin", cache: cacheMode || "default" };
    if (ctrl) opts.signal = ctrl.signal;
    return fetch(url, opts)
      .then(function (r) {
        if (timer) clearTimeout(timer);
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      }, function (err) {
        if (timer) clearTimeout(timer);
        throw err;
      });
  }

  function delay(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function saveCache(validData) {
    try {
      if (typeof localStorage === "undefined") return;
      localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data: validData }));
    } catch (e) { /* private mode or quota full */ }
  }

  function loadCache() {
    try {
      if (typeof localStorage === "undefined") return null;
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.savedAt !== "number" || (Date.now() - parsed.savedAt) > CACHE_TTL_MS) {
        localStorage.removeItem(CACHE_KEY);
        return null;
      }
      var valid = validateIndexData(parsed.data);
      if (!valid) {
        localStorage.removeItem(CACHE_KEY);
        return null;
      }
      return valid;
    } catch (e) {
      return null;
    }
  }

  function fetchValidated(url, cacheMode) {
    return fetchJson(url, 6000, cacheMode).then(function (d) {
      var valid = validateIndexData(d);
      if (!valid) throw new Error("Invalid index payload");
      return valid;
    });
  }

  function start() {
    if (window.PANDA_SITE_GUIDE_DATA) {
      var embedded = validateIndexData(window.PANDA_SITE_GUIDE_DATA);
      if (embedded) { mount(embedded, false, "embedded"); return; }
      mount({ docs: [] }, true, "unavailable");
      return;
    }
    ensureStyles();
    var primaryUrl = (baseUrl || "/") + "knowledge.json";
    var backupUrl = (baseUrl || "/") + "knowledge.backup.json";

    // Tier 1: primary knowledge.json (with one retry using no-cache)
    fetchValidated(primaryUrl, "default")
      .catch(function () { return delay(250).then(function () { return fetchValidated(primaryUrl, "no-cache"); }); })
      .then(function (valid) {
        saveCache(valid);
        mount(valid, false, "primary");
      })
      .catch(function () {
        // Tier 2: verified knowledge.backup.json
        return fetchValidated(backupUrl, "no-cache")
          .then(function (valid) {
            saveCache(valid);
            mount(valid, false, "backup");
          })
          .catch(function () {
            // Tier 3: verified localStorage cache from a previous good visit
            var cached = loadCache();
            if (cached) {
              mount(cached, false, "cache");
            } else {
              // Tier 4: clean contact fallback (never throws, never breaks host page)
              mount({ docs: [] }, true, "unavailable");
            }
          });
      });
  }

  if (typeof document === "undefined") { /* node tests */ }
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();

  if (typeof module !== "undefined" && module.exports) module.exports = { search: search, prepare: prepare, analyze: analyze, safeUrl: safeUrl, validateIndexData: validateIndexData };
})();

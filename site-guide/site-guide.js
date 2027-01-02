/*!
 * Panda Federation free site search ("site guide").
 * Keyword search over a static index of public pandafederation.com pages.
 * Not generative AI: it finds and quotes existing pages. Questions stay in the browser;
 * the only request is for this site's own knowledge.json (skipped when the data is embedded).
 */
(function () {
  "use strict";

  var scriptEl = typeof document !== "undefined" ? document.currentScript : null;
  var baseUrl = scriptEl && scriptEl.src ? scriptEl.src.replace(/[?#].*$/, "").replace(/[^/]*$/, "") : null;
  var assetQuery = scriptEl && scriptEl.src && scriptEl.src.indexOf("?") >= 0 ? scriptEl.src.slice(scriptEl.src.indexOf("?")).replace(/#.*$/, "") : "";

  var STARTERS = [
    "How much does it cost?",
    "Which tools are free?",
    "F.A.Q.",
    "How do refunds work?",
    "How do I contact support?",
    "How do I install the MCP servers?",
    "Citation checker"
  ];

  var STOP = new Set(("a an the and or of to in on for is are was were be been am do does did how what where when why who whom which " +
    "much can could would should will shall may might i me my we our us you your it its this that these those with from into at by as " +
    "if then than so there here any some all please tell show find get want need have has had just also very really thing things " +
    "something someone use using used panda federation site website page pages " +
    "de del la el los las un una unos unas en y o para por con al mi su que como cual cuales es son hay tiene tienen").split(" "));

  // Generic/ambiguous words that should not produce confident results on their own
  // when paired with an uncovered topic (e.g. "book a flight", "order a pizza").
  var GENERIC_WORDS = new Set(("book books order orders buy buying purchase play plan send make build read write watch track list " +
    "code file files data test call link post chat mail form note time date name type line item home news shop work works view " +
    "save copy edit move open run check search lookup tool tools guide info free help best good try").split(" "));

  // Concept groups: any trigger expands the query with the group's search terms.
  var CONCEPTS = [
    { name: "pricing", triggers: ["cost", "costs", "price", "prices", "pricing", "priced", "fee", "fees", "charge", "charges", "charged",
        "billing", "billed", "bill", "expensive", "rate", "rates", "pay", "payment", "payments", "subscription", "how much", "per result", "usd",
        "precio", "precios", "costo", "costos", "cuanto", "cuanto cuesta", "tarifa", "tarifas", "pagar",
        "factura", "facturas", "facturacion", "cobro", "cobros", "suscripcion", "guia de precios"],
      terms: ["pricing", "price", "rate", "cost"], pages: { "/pricing.html": 28 } },
    { name: "free", triggers: ["free", "no cost", "without paying", "gratis", "gratuito", "gratuita", "gratuitas", "gratuitos", "sin costo", "sin pagar", "no charge", "zero cost", "$0", "herramientas gratis", "herramientas gratuitas"],
      terms: ["free"], pages: { "/tools/": 10, "/pricing.html": 3 } },
    { name: "refund", triggers: ["refund", "refunds", "refunded", "money back", "money-back", "reimburse", "reimbursement", "chargeback",
        "return policy", "refund policy", "politica de devoluciones", "politica de reembolso", "cancel", "cancellation", "dispute", "reembolso", "reembolsos", "reembolsar", "devolucion", "devoluciones", "devolver", "cancelar"],
      terms: ["refund", "refunds"], pages: { "/refunds.html": 16 } },
    { name: "support", triggers: ["support", "contact", "help", "email", "e-mail", "reach", "customer service", "talk to", "question",
        "questions", "human", "reply", "respond", "response time", "contacto", "soporte", "ayuda", "correo", "asistencia", "atencion"],
      terms: ["contact", "support", "email"], pages: { "/contact.html": 16, "/faq/": 20 } },
    { name: "faq", triggers: ["faq", "faqs", "f.a.q.", "f.a.q", "frequently asked", "frequently asked questions", "common questions",
        "site directory", "directory", "preguntas frecuentes", "preguntas", "directorio", "documentacion", "busqueda", "buscar"],
      terms: ["faq", "directory", "frequently"], pages: { "/faq/": 32 } },
    { name: "install", triggers: ["install", "installs", "installing", "installation", "setup", "set up", "configure", "configuration",
        "uvx", "add to claude", "claude desktop", "cursor", "get started", "getting started", "instalar", "instalacion", "configurar"],
      terms: ["install", "uvx"], pages: { "/mcp.html": 10 } },
    { name: "privacy", triggers: ["privacy", "personal data", "cookies", "cookie", "my data", "delete my", "gdpr", "stored", "privacidad", "datos personales", "politica", "politicas", "politica de privacidad"],
      terms: ["privacy"], pages: { "/privacy.html": 18, "/refunds.html": 6, "/terms.html": 6 } },
    { name: "terms", triggers: ["terms", "terms of use", "license", "licence", "legal", "terminos", "condiciones", "licencia"],
      terms: ["terms"], pages: { "/terms.html": 10 } }
  ];

  // Topic synonyms: a query word also looks for these related words (lower weight).
  var SYNONYMS = {
    tariff: ["hts", "duty"], tariffs: ["hts", "duty"], duty: ["hts", "tariff"], duties: ["hts", "tariff"], customs: ["hts", "tariff"], hts: ["tariff", "duty"],
    citation: ["reference", "citations"], citations: ["reference", "citation"], reference: ["citation"], references: ["citation", "reference"],
    retraction: ["retracted"], retracted: ["retraction"], doi: ["citation", "reference"], bibliography: ["citation", "reference"],
    recall: ["recalls"], recalls: ["recall"], vin: ["vehicle", "nhtsa"], vehicle: ["vin", "nhtsa"], car: ["vin", "vehicle"],
    grant: ["grants"], grants: ["grant", "sbir"], funding: ["grants", "sbir"], sbir: ["grants"],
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
    kit: ["quiet file team"], quiet: ["quiet file team"], qft: ["quiet", "file", "team"],
    faq: ["f.a.q", "directory", "frequently"], faqs: ["faq", "directory"],
    citacion: ["citation", "reference"], citas: ["citation", "reference"],
    arancel: ["hts", "tariff"], aranceles: ["hts", "tariff"],
    becas: ["grants"], subvenciones: ["grants"], retiros: ["recalls"],
    licitaciones: ["tenders"], herramientas: ["tools", "tool"], herramienta: ["tools", "tool"], libros: ["books"],
    policy: ["refunds", "privacy"], politica: ["policy", "refunds", "privacy"], politicas: ["policy", "refunds", "privacy"],
    gratuito: ["free"], gratuita: ["free"], gratuitas: ["free"], gratuitos: ["free"],
    servidor: ["server", "mcp"], servidores: ["server", "mcp"],
    seguridad: ["security", "spf", "dmarc"], correo: ["email", "contact"],
    vehiculo: ["vin", "vehicle", "recall"], auto: ["vin", "vehicle", "recall"], coche: ["vin", "vehicle", "recall"],
    datos: ["data", "privacy"], privacidad: ["privacy"],
    reembolso: ["refund", "refunds"], reembolsos: ["refund", "refunds"],
    devolucion: ["refund", "refunds"], devoluciones: ["refund", "refunds"],
    contacto: ["contact", "support"], ayuda: ["faq", "contact"],
    precio: ["pricing", "price"], precios: ["pricing", "price"],
    cuanto: ["pricing", "price", "cost"],
    factura: ["billing", "pricing"], facturas: ["billing", "pricing"], facturacion: ["billing", "pricing"],
    suscripcion: ["subscription", "pricing"], cobro: ["billing", "pricing"], cobros: ["billing", "pricing"],
    documentacion: ["guide", "guides", "faq", "mcp"], guia: ["guide", "guides"], guias: ["guide", "guides"],
    busqueda: ["search", "tools", "faq"], buscar: ["search", "tools", "faq"],
    soporte: ["support", "contact"], asistencia: ["support", "contact"],
    publico: ["public"], publica: ["public"], publicos: ["public"], publicas: ["public"],
    terminos: ["terms"], condiciones: ["terms"],
    servicios: ["services"], servicio: ["services"],
    acerca: ["about"], nosotros: ["about"],
    instalar: ["install", "mcp"], instalacion: ["install", "mcp"]
  };

  var MARKUP_QUERY_RE = /<\/?[a-z][a-z0-9-]*(?:\s[^>]*)?>|javascript:|on(?:error|load|click|mouseover)\s*=/i;

  var TYPO_MAP = {
    polcy: "policy", ploicy: "policy", policie: "policy",
    refnud: "refund", refudn: "refund", refnd: "refund",
    retrun: "return", retun: "return",
    prcing: "pricing", pricng: "pricing", priceing: "pricing",
    isntall: "install", intall: "install", instal: "install", instll: "install",
    citaiton: "citation", citaton: "citation", citatoin: "citation",
    tarrif: "tariff", tarif: "tariff", tarriff: "tariff",
    recal: "recall", recll: "recall", reclls: "recall",
    grnat: "grant", grnats: "grant",
    securty: "security", secuirty: "security",
    supprot: "support", suport: "support",
    contcat: "contact", conact: "contact",
    prviacy: "privacy", privcy: "privacy",
    quitet: "quiet", apfiy: "apify",
    servr: "server", sevrer: "server",
    toosl: "tools", tolls: "tools"
  };

  var KNOWN_TOPICS = new Set((
    "citation citations retraction tariff tariffs duty recall recalls grant grants sponsor sponsors " +
    "federal register tender tenders broker removal dataset merge dedupe hidden scanner prompt injection " +
    "email security checker domain whois pubmed scholar apify actor actors agensi skill skills quiet " +
    "pricing price refund refunds return returns support contact privacy terms install server servers " +
    "policy directory digest books spiral tools tool free mcp vin vehicle h1b h-1b spf dkim dmarc faq"
  ).split(" "));

  var OUT_OF_SCOPE_RE = /\b(flights?|weather|forecast|hotels?|motels?|recipes?|restaurants?|pizza|burger|shoes?|sneakers?|airlines?|airfare|uber|lyft|showtimes?)\b/i;
  var PANDA_ANCHOR_RE = /\b(mcp|apify|agensi|citation|tariff|hts|grant|sbir|recall|spf|dkim|dmarc|vin|h-?1b|edgar|pubmed|quiet file|panda|refund|pricing|privacy|faq)\b/i;

  function mapEmojiQuery(q) {
    var map = {
      "\uD83D\uDD0D": " search tools ",
      "\uD83D\uDD0E": " search tools ",
      "\uD83D\uDCE7": " email spf dmarc contact ",
      "\u2709\uFE0F": " email contact ",
      "\u2709": " email contact ",
      "\uD83D\uDCEC": " email contact ",
      "\uD83D\uDE97": " vin vehicle recall ",
      "\uD83D\uDE99": " vin vehicle recall ",
      "\uD83D\uDCDA": " citation reference books ",
      "\uD83D\uDCD6": " citation reference books ",
      "\uD83D\uDCB0": " pricing cost free ",
      "\uD83D\uDCB5": " pricing cost free ",
      "\uD83D\uDCB3": " pricing billing ",
      "\uD83D\uDD12": " security privacy data broker ",
      "\uD83D\uDEE1\uFE0F": " security privacy ",
      "\uD83D\uDEE1": " security privacy ",
      "\uD83C\uDFDB\uFE0F": " federal grants register ",
      "\uD83C\uDFDB": " federal grants register ",
      "\uD83D\uDCDC": " federal register terms ",
      "\uD83E\uDD16": " mcp server agent ",
      "\uD83D\uDD0C": " mcp server install ",
      "\u2753": " faq help ",
      "\u2754": " faq help ",
      "\uD83D\uDCCA": " csv dataset excel ",
      "\uD83D\uDCC8": " dataset trends ",
      "\uD83D\uDCE6": " tariff hts recall "
    };
    var out = String(q || "");
    Object.keys(map).forEach(function (emo) {
      if (out.indexOf(emo) >= 0) out = out.split(emo).join(map[emo]);
    });
    return out;
  }

  function phraseNorm(s) {
    return normalize(s)
      .replace(/(\d):(\d)/g, "$1\x01$2")
      .replace(/[-\u2013\u2014_/]+/g, " ")
      .replace(/[^a-z0-9$\x01 ]+/g, " ")
      .replace(/\x01/g, ":")
      .replace(/\s+/g, " ")
      .trim();
  }

  function docHay(doc) {
    return phraseNorm([doc.title, doc.desc || "", (doc.passages || []).join(" ")].join(" "));
  }

  function tidyTitle(s) {
    return String(s || "").replace(/\s+:/g, ":").replace(/([^0-9]):([A-Za-z])/g, "$1: $2");
  }

  function isKnownTopicWord(w) {
    var s = stem(normalize(w));
    if (KNOWN_TOPICS.has(w) || KNOWN_TOPICS.has(s)) return true;
    if (Object.prototype.hasOwnProperty.call(SYNONYMS, w) || Object.prototype.hasOwnProperty.call(SYNONYMS, s)) return true;
    return CONCEPTS.some(function (c) {
      return c.triggers.indexOf(w) >= 0 || c.triggers.indexOf(s) >= 0 || c.terms.indexOf(w) >= 0 || c.terms.indexOf(s) >= 0;
    });
  }

  function stripMarkupForSearch(s) {
    return String(s || "")
      .replace(/<\/?[a-z][a-z0-9-]*(?:\s[^>]*)?>/gi, " ")
      .replace(/javascript:/gi, " ")
      .replace(/\bon(?:error|load|click|mouseover)\s*=\s*[^\s>]+/gi, " ")
      .replace(/\b(?:alert|prompt|confirm|eval|document|window|onerror|onload)\s*\([^)]*\)/gi, " ");
  }

  function normalize(s) {
    var out = String(s || "");
    if (typeof out.normalize === "function") {
      out = out.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    }
    return out
      .toLowerCase()
      .replace(/[‘’ʼ]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/\bf\.?\s*a\.?\s*q\.?s?\b/g, "faq")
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
    return normalize(s).match(/\d+:\d+|\$?\d+(?:\.\d+)?|[a-z0-9]+(?:[-.][a-z0-9]+)*/g) || [];
  }

  function isInactiveDoc(doc) {
    if (!doc) return false;
    if (doc.archived === true || doc.active === false) return true;
    var st = String(doc.status || "").toLowerCase().trim();
    return st === "archived" || st === "deprecated" || st === "queued" || st === "inactive" || st === "retired" || st === "sold_out" || st === "out_of_stock";
  }

  function canonicalBase(url) {
    var base = String(url || "").replace(/#.*$/, "");
    if (base.charAt(0) === "/") {
      base = base.replace(/\/index\.html$/i, "/");
    }
    return base;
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
    var phraseSyn = [];
    Object.keys(SYNONYMS).forEach(function (k) {
      if (k.indexOf(" ") >= 0 || k.indexOf("-") >= 0) { if (q.indexOf(k) >= 0) phraseSyn = phraseSyn.concat(SYNONYMS[k]); }
    });
    return { q: q, raw: raw, terms: terms, concepts: concepts, phraseSyn: phraseSyn };
  }

  function prepare(docs) {
    return docs.map(function (d) {
      var title = normalize(d.title);
      var desc = normalize(d.desc || "");
      var body = normalize((d.desc || "") + " " + d.passages.join(" "));
      var base = canonicalBase(d.url);
      var urlWords = normalize(base.replace(/[^a-z0-9]+/g, " "));
      return {
        doc: d,
        title: title,
        titleWords: words(title).map(stem),
        desc: desc,
        body: body,
        bodyWords: words(body).map(stem),
        urlWords: urlWords,
        base: base,
        hasFragment: d.url.indexOf("#") >= 0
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
    var s = 0, matched = false, typoTo = null;
    if (p.titleWords.indexOf(st) >= 0) { s += 9; matched = true; }
    else if (term.length >= 5 && p.titleWords.some(function (t) { return t.indexOf(st) === 0; })) { s += 5; matched = true; }
    if (p.urlWords.split(" ").indexOf(st) >= 0) { s += (p.doc.kind === "Free browser tool" ? 6 : 4); matched = true; }
    var n = countWord(p.bodyWords, st);
    if (!n && term.length >= 5) {
      for (var i = 0; i < p.bodyWords.length; i++) if (p.bodyWords[i].length > st.length && p.bodyWords[i].indexOf(st) === 0) { n++; if (n > 3) break; }
    }
    if (n) { s += Math.min(n, 5) * 1.2 + (/^\d+:\d+$/.test(st) ? 4 : 0); matched = true; }
    if (!matched && st.length >= 5) {
      for (var ti = 0; ti < p.titleWords.length; ti++) {
        var tw = p.titleWords[ti];
        if (tw.length >= 5 && (editDistance1(tw, st) || transposed(tw, st))) {
          s += 5;
          matched = true;
          typoTo = tw;
          break;
        }
      }
    }
    return { s: s * weight, matched: matched, typoTo: typoTo };
  }

  function indexTermStatus(index, term) {
    var direct = false, typoTo = null;
    for (var i = 0; i < index.length; i++) {
      var r = termScore(index[i], term, 1);
      if (r.matched) {
        if (!r.typoTo) { direct = true; break; }
        if (!typoTo) typoTo = r.typoTo;
      }
    }
    return { direct: direct, typoTo: direct ? null : typoTo, any: direct || !!typoTo };
  }

  function unquotedNear(index, query) {
    var plain = String(query || "").replace(/["“”]/g, " ").replace(/\s+/g, " ").trim();
    if (!plain) return [];
    var r = search(index, plain, 8);
    return (r.allHits || []).slice(0, 6);
  }

  function search(index, query, limit) {
    limit = limit || 6;
    var rawQuery = String(query || "");
    var trimmedQuery = rawQuery.trim();
    if (!trimmedQuery) {
      return { state: "empty", hits: [], allHits: [], totalHits: 0, corrections: [], missingTerms: [], analysis: analyze("") };
    }
    rawQuery = mapEmojiQuery(rawQuery);
    var hasMarkup = MARKUP_QUERY_RE.test(rawQuery);
    var effectiveQuery = hasMarkup ? stripMarkupForSearch(rawQuery) : rawQuery;
    var quoted = [];
    var qm, qre = /["“]([^"“”]{2,80})["”]/g;
    while ((qm = qre.exec(normalize(effectiveQuery)))) {
      var ph = qm[1].replace(/\s+/g, " ").trim();
      if (ph) quoted.push(ph);
    }
    var a = analyze(effectiveQuery);
    a.quoted = quoted;
    if (hasMarkup && !a.terms.length && !a.concepts.length) {
      return { state: "markup", hits: [], allHits: [], totalHits: 0, corrections: [], missingTerms: [], analysis: a };
    }
    if (!a.raw.length) {
      return { state: "symbols", hits: [], allHits: [], totalHits: 0, corrections: [], missingTerms: [], analysis: a };
    }
    if (!quoted.length && OUT_OF_SCOPE_RE.test(effectiveQuery) && !PANDA_ANCHOR_RE.test(effectiveQuery)) {
      return { state: "out_of_scope", hits: [], allHits: [], totalHits: 0, corrections: [], missingTerms: [], analysis: a };
    }
    if (!a.terms.length && !a.concepts.length) {
      var rawTerms = a.raw.filter(function (w) { return w.length >= 3 && !STOP.has(w); });
      if (!rawTerms.length && !quoted.length) return { state: "none", hits: [], allHits: [], totalHits: 0, corrections: [], missingTerms: [], analysis: a };
      a.terms = rawTerms;
    }

    // Apply explicit typo map first, then guarded fuzzy typo correction, and re-analyze so corrected terms rank properly.
    var corrections = [];
    var seenCorr = Object.create(null);
    function addCorrection(from, to) {
      if (!from || !to || from === to || seenCorr[from]) return;
      seenCorr[from] = to;
      corrections.push({ from: from, to: to });
    }
    var mappedQuery = effectiveQuery;
    var changedQuery = false;
    a.terms = a.terms.map(function (t) {
      if (Object.prototype.hasOwnProperty.call(TYPO_MAP, t)) {
        addCorrection(t, TYPO_MAP[t]);
        mappedQuery = mappedQuery.replace(new RegExp("\\b" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "gi"), TYPO_MAP[t]);
        changedQuery = true;
        return TYPO_MAP[t];
      }
      return t;
    });
    if (changedQuery) {
      a = analyze(mappedQuery);
      a.quoted = quoted;
    }

    var missingTerms = [];
    var termStatuses = Object.create(null);
    var fuzzyChanged = false;
    a.terms = a.terms.map(function (t) {
      var st = indexTermStatus(index, t);
      termStatuses[t] = st;
      if (st.typoTo) {
        if (isKnownTopicWord(st.typoTo)) {
          addCorrection(t, st.typoTo);
          mappedQuery = mappedQuery.replace(new RegExp("\\b" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "gi"), st.typoTo);
          fuzzyChanged = true;
          return st.typoTo;
        }
        // Drop non-topic fuzzy correction so unknown words don't hijack results.
        st = { direct: false, typoTo: null, any: false };
        termStatuses[t] = st;
      }
      if (!st.any) {
        var hasSyn = Object.prototype.hasOwnProperty.call(SYNONYMS, t) || Object.prototype.hasOwnProperty.call(SYNONYMS, stem(t));
        var isConcept = a.concepts.some(function (c) { return c.triggers.indexOf(t) >= 0 || c.terms.indexOf(t) >= 0 || c.triggers.some(function (tr) { return tr.indexOf(" ") >= 0 && a.q.indexOf(tr) >= 0 && tr.split(" ").indexOf(t) >= 0; }); });
        if (!hasSyn && !isConcept && t.length >= 4 && !GENERIC_WORDS.has(t)) {
          missingTerms.push(t);
        }
      }
      return t;
    });
    if (fuzzyChanged) {
      a = analyze(mappedQuery);
      a.quoted = quoted;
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
    var wantsMcp = /\bmcp\b/.test(a.q);
    var wantsQft = /\b(quiet file team|qft)\b/.test(a.q);
    var wantsPaid = /\b(apify|actor|actors|paid|bulk|scraper|api|price|pricing|cost|costs|rate|rates|fee|fees|how much)\b/.test(a.q);
    var isFreeList = a.concepts.some(function (c) { return c.name === "free"; }) &&
      a.terms.every(function (t) { return t === "free" || t === "tool" || t === "tools" || t === "cost" || t === "charge" || t === "$0" || GENERIC_Q.has(t); });

    var scored = index.map(function (p) {
      var s = 0, matchedTerms = 0, matchedNonGeneric = 0, matchedViaSyn = 0;
      a.terms.forEach(function (t) {
        var r = termScore(p, t, 1);
        s += r.s;
        if (r.matched) {
          matchedTerms++;
          if (!GENERIC_WORDS.has(t)) matchedNonGeneric++;
        } else {
          var syn = (Object.prototype.hasOwnProperty.call(SYNONYMS, t) ? SYNONYMS[t] : (Object.prototype.hasOwnProperty.call(SYNONYMS, stem(t)) ? SYNONYMS[stem(t)] : []));
          if (syn.some(function (x) { return termScore(p, x, 1).matched; })) {
            matchedViaSyn++;
          }
        }
      });
      expanded.forEach(function (pair) { if (pair[1] < 1) s += termScore(p, pair[0], pair[1]).s; });
      if (phrase.length >= 4 && a.terms.length > 1 && p.title.indexOf(phrase) >= 0) s += 8;
      // Strong boost for exact title match (e.g. "Quiet File Team" -> /quiet-file-team/ over /quiet-file-team-mcp/)
      if (phrase.length >= 3 && p.title === phrase) s += 14;
      if (wantsQft && !wantsMcp && p.doc.url === "/quiet-file-team/") s += 12;
      var effectiveMatched = matchedTerms + matchedViaSyn;
      var coverage = a.terms.length ? effectiveMatched / a.terms.length : 0;
      a.concepts.forEach(function (c) {
        var boost = Object.prototype.hasOwnProperty.call(c.pages, p.doc.url) ? c.pages[p.doc.url] : 0;
        if (boost) s += boost * (a.terms.length && coverage < 0.5 && !a.concepts.length ? 0.5 : 1);
      });
      if (wantsNew && p.doc.url === "/whats-new/") s += 30;
      if (generalPricing(a) && p.doc.url === "/") s += 18;
      var isToolsHubQuery = a.terms.length > 0 && a.terms.every(function (t) {
        return /^(free|gratis|gratuito|gratuita|gratuitos|gratuitas|tool|tools|herramienta|herramientas|browser|list|all|directory|guide)$/.test(t);
      }) && a.terms.some(function (t) { return /^(tool|tools|herramienta|herramientas)$/.test(t); });
      var isApifyHubQuery = a.terms.length > 0 && a.terms.every(function (t) {
        return /^(apify|actor|actors|tool|tools|scraper|scrapers|list|all|guide|directory)$/.test(t);
      }) && a.terms.indexOf("apify") >= 0;
      if (isToolsHubQuery && p.doc.url === "/tools/") s += 32;
      if (isApifyHubQuery && p.doc.url === "/apify.html") s += 26;
      if (isFreeList && p.doc.kind === "Free browser tool") s += 6;
      // Prefer free browser tools over paid Apify Actors unless the visitor explicitly asked for Apify/paid/bulk/API/pricing.
      if (!wantsPaid && p.doc.kind === "Free browser tool" && effectiveMatched > 0) {
        s += (coverage >= 0.9 || effectiveMatched >= 2) ? 14 : 6;
      }
      // Prefer the main page itself over a section anchor or external card when scores tie.
      if (!p.hasFragment && !p.doc.external) s += 0.4;
      return { p: p, s: s, matchedTerms: matchedTerms, matchedNonGeneric: matchedNonGeneric, effectiveMatched: effectiveMatched, coverage: coverage };
    });

    var contentTerms = a.terms.filter(function (t) {
      return !a.concepts.some(function (c) {
        return c.triggers.indexOf(t) >= 0 || c.terms.indexOf(t) >= 0 ||
          c.triggers.some(function (tr) { return tr.indexOf(" ") >= 0 && a.q.indexOf(tr) >= 0 && tr.split(" ").indexOf(t) >= 0; });
      });
    });

    scored = scored.filter(function (x) {
      if (x.s < 2.5) return false;
      if (a.terms.length && x.effectiveMatched === 0 && !a.concepts.length) return false;
      if (contentTerms.length && a.concepts.length) {
        var any = contentTerms.some(function (t) {
          if (termScore(x.p, t, 1).matched) return true;
          var syn = (Object.prototype.hasOwnProperty.call(SYNONYMS, t) ? SYNONYMS[t] : (Object.prototype.hasOwnProperty.call(SYNONYMS, stem(t)) ? SYNONYMS[stem(t)] : []));
          return syn.some(function (sw) { return termScore(x.p, sw, 1).matched; });
        });
        var boosted = a.concepts.some(function (c) { return Object.prototype.hasOwnProperty.call(c.pages, x.p.doc.url); });
        if (!any && !boosted) return false;
        if (!any && boosted && contentTerms.some(function (t) { return t.length >= 6 && !/^(please|really)$/.test(t); }) && contentTerms.length >= 2) return false;
      } else if (contentTerms.length && !a.concepts.length) {
        var m = contentTerms.filter(function (t) {
          if (termScore(x.p, t, 1).matched) return true;
          var syn = (Object.prototype.hasOwnProperty.call(SYNONYMS, t) ? SYNONYMS[t] : (Object.prototype.hasOwnProperty.call(SYNONYMS, stem(t)) ? SYNONYMS[stem(t)] : []));
          return syn.some(function (sw) { return termScore(x.p, sw, 1).matched; });
        }).length;
        if (m === 0) return false;
        var titleHit = contentTerms.some(function (t) { var st = stem(t); return x.p.titleWords.indexOf(st) >= 0; });
        if (contentTerms.length >= 3 && m / contentTerms.length < 0.34 && !titleHit) return false;
      }
      return true;
    }).sort(function (x, y) {
      var xi = isInactiveDoc(x.p.doc) ? 1 : 0;
      var yi = isInactiveDoc(y.p.doc) ? 1 : 0;
      if (xi !== yi) return xi - yi;
      return y.s - x.s;
    });

    // Quoted phrase exact matching (hyphen/space-insensitive).
    if (a.quoted && a.quoted.length) {
      var normQuotes = a.quoted.map(phraseNorm).filter(Boolean);
      if (normQuotes.length) {
        var scoreByUrl = Object.create(null);
        scored.forEach(function (x) { scoreByUrl[x.p.doc.url] = x; });
        var qScored = [];
        index.forEach(function (p) {
          var hay = docHay(p.doc);
          var ok = normQuotes.every(function (nq) {
            return (" " + hay + " ").indexOf(" " + nq + " ") >= 0 || hay.indexOf(nq) >= 0;
          });
          if (!ok) return;
          var existing = scoreByUrl[p.doc.url];
          var titleHay = phraseNorm(p.doc.title);
          var titleBoost = normQuotes.some(function (nq) { return titleHay.indexOf(nq) >= 0; }) ? 20 : 0;
          qScored.push(existing
            ? { p: existing.p, s: existing.s + titleBoost, matchedTerms: existing.matchedTerms, matchedNonGeneric: existing.matchedNonGeneric, effectiveMatched: existing.effectiveMatched, coverage: 1 }
            : { p: p, s: 10 + titleBoost, matchedTerms: 1, matchedNonGeneric: 1, effectiveMatched: 1, coverage: 1 });
        });
        qScored.sort(function (x, y) { return y.s - x.s; });
        scored = qScored;
        missingTerms = [];
        if (!scored.length) {
          var nearHits = unquotedNear(index, rawQuery);
          return {
            state: "quoted_none",
            hits: [],
            allHits: [],
            totalHits: 0,
            nearHits: nearHits,
            corrections: corrections,
            missingTerms: [],
            analysis: a
          };
        }
      }
    }

    // Policy intent filtering: "refund/return policy" or "política de devoluciones" prioritizes /refunds.html cleanly.
    var isRefundPolicy = /\b(refund|refunds|return|returns|devolucion|devoluciones|reembolso|reembolsos)\b/.test(a.q) &&
      /\b(policy|policies|politica|politicas)\b/.test(a.q);
    if (isRefundPolicy && scored.length) {
      var refOnly = scored.filter(function (x) { return x.p.doc.url === "/refunds.html" || x.p.doc.url === "/faq/" || x.p.doc.url === "/pricing.html"; });
      if (refOnly.length) {
        refOnly.sort(function (x, y) {
          if (x.p.doc.url === "/refunds.html") return -1;
          if (y.p.doc.url === "/refunds.html") return 1;
          return y.s - x.s;
        });
        scored = refOnly;
        missingTerms = [];
      }
    }

    // Uncovered / low-confidence topic detection:
    // If the query has 2+ terms and at least one substantive term is completely absent from the site,
    // check whether any hit actually matched a domain-specific (non-generic) term.
    var lowConfidence = false;
    if (missingTerms.length && a.terms.length >= 2) {
      var anyDomainMatch = scored.some(function (x) { return x.matchedNonGeneric > 0 || x.effectiveMatched >= 2; });
      if (!anyDomainMatch) {
        // e.g. "book a flight", "order a pizza", "buy shoes": only a generic word matched while the real topic is absent.
        return { state: "none", hits: [], allHits: [], totalHits: 0, corrections: corrections, missingTerms: missingTerms, analysis: a };
      }
      lowConfidence = true;
    }

    // Exact / near-exact long title queries drop the noisy low-relevance tail.
    if (!isFreeList && scored.length > 1 && a.terms.length >= 4) {
      var topTitleWords = scored[0].p.titleWords;
      var topTitleCov = a.terms.filter(function (t) { return topTitleWords.indexOf(stem(t)) >= 0; }).length / a.terms.length;
      if (topTitleCov >= 0.7) {
        var topS = scored[0].s;
        scored = scored.filter(function (x, idx) {
          if (idx === 0) return true;
          var cov = a.terms.filter(function (t) { return x.p.titleWords.indexOf(stem(t)) >= 0; }).length / a.terms.length;
          return x.s >= topS * 0.72 && cov >= 0.5;
        });
      }
    }

    var allHits = [], perBase = Object.create(null);
    var topScore = scored.length ? scored[0].s : 0;
    var topFullCoverage = scored.length && a.terms.length >= 2 && scored[0].coverage >= 0.9;
    var minRatio = isFreeList ? 0.18 : 0.28;

    for (var i = 0; i < scored.length; i++) {
      var x = scored[i];
      if (allHits.length && x.s < topScore * minRatio && !(a.quoted && a.quoted.length)) break;
      // When the top hit covers all terms of a multi-term query, drop weak single-term noise (e.g. SEC on "data broker removal").
      if (topFullCoverage && allHits.length && x.effectiveMatched <= 1 && x.s < topScore * 0.48 && !(a.quoted && a.quoted.length)) continue;
      // Dedupe canonical URLs (a page and a section on that same page share the same base).
      var b = x.p.doc.external ? x.p.doc.url : x.p.base;
      perBase[b] = (perBase[b] || 0) + 1;
      if (perBase[b] > 1) continue;
      allHits.push({ doc: x.p.doc, score: Math.round(x.s * 10) / 10, excerpt: excerpt(x.p.doc, a, expanded) });
    }

    if (lowConfidence) {
      allHits = allHits.slice(0, 3);
    }

    var state = !allHits.length ? "none" : (lowConfidence ? "low" : "hits");
    return {
      state: state,
      hits: allHits.slice(0, limit),
      allHits: allHits,
      totalHits: allHits.length,
      quotedMatch: !!(a.quoted && a.quoted.length && allHits.length),
      corrections: corrections,
      missingTerms: state === "hits" ? [] : missingTerms,
      analysis: a
    };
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

  function isPaidUpsell(psg) {
    return /(?:\$\d|apify actor|list rate:|run our cloud|bulk runs via|automated multi-gb)/i.test(psg);
  }

  function isBoilerplate(psg, docTitle) {
    if (!psg || psg.length < 40 || psg === docTitle) return true;
    if (/^(Free tools|Free browser tool|Free public-data tool|Free Verified|Free MIT Bash|Steps Pitfalls|Built by Panda Federation)/i.test(psg)) return true;
    if (/^Free [A-Z][^.]*·/.test(psg)) return true;
    if (/^(curl |\{"mcpServers")/.test(psg)) return true;
    if (/^Panda Federation, ["\u201c]/.test(psg) || /\(accessed [A-Z][a-z]+ \d/.test(psg)) return true;
    if (/^\[[^\]]+\]\(https?:/.test(psg)) return true;
    return false;
  }

  function excerpt(doc, a, expanded) {
    var needles = excerptNeedles(a, expanded);
    if (a.quoted && a.quoted.length) {
      var nq = phraseNorm(a.quoted[0]);
      if (nq) {
        var pool = (doc.passages || []).concat(doc.desc ? [doc.desc] : []);
        for (var qi = 0; qi < pool.length; qi++) {
          if (pool[qi] && phraseNorm(pool[qi]).indexOf(nq) >= 0) {
            return trimPassage(pool[qi], [nq].concat(needles), 240);
          }
        }
      }
    }
    var wantsPaid = a.concepts.some(function (c) { return c.name === "pricing"; }) || /\b(apify|paid|price|pricing|cost|actor|bulk|api)\b/.test(a.q);
    var isFreeTool = doc.kind === "Free browser tool";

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
          return trimPassage(text, needles, 300);
        }
      }
    }

    var candidates = [];
    if (doc.desc && doc.desc.length >= 40) {
      candidates.push({ psg: doc.desc, idx: 0, isDesc: true });
    }
    doc.passages.forEach(function (psg, idx) {
      if (isBoilerplate(psg, doc.title)) return;
      candidates.push({ psg: psg, idx: idx + 1, isDesc: false });
    });

    var best = null;
    candidates.forEach(function (item) {
      var psg = item.psg;
      var ws = words(psg).map(stem);
      var sc = 0, distinct = 0;
      needles.forEach(function (n, ni) {
        var c = countWord(ws, stem(n));
        if (!c && n.length >= 5) c = ws.filter(function (w) { return w.indexOf(n) === 0; }).length ? 1 : 0;
        if (c) { distinct++; sc += (ni < a.terms.length ? 3 : 1.5) + Math.min(c, 3) * 0.3; }
      });
      // Prefer the page's meta description or opening summary paragraph over deep fragments.
      if (item.isDesc) sc += 5.5;
      else if (item.idx <= 5 && psg.length >= 70) sc += 4.8 - item.idx * 0.3;
      if (/^what (this|it) is/i.test(psg)) sc += 0.8;
      // For free browser tools, never lead with paid Apify upsell copy unless the user asked about pricing/Apify.
      if (isFreeTool && !wantsPaid && isPaidUpsell(psg)) sc -= 9;
      if (/rebuilt from the Apify Store API when this site builds/.test(psg)) sc -= 5;
      if (/\brates above\b|^An Agensi skill from Panda Federation/i.test(psg)) sc -= 8;
      if (/^[^:]{0,140}: List rate:/.test(psg) && !a.terms.some(function (t) { return t.length >= 5 && normalize(psg).indexOf(t) >= 0 && !/^(price|pricing|costs?)$/.test(t); })) sc -= 3;
      if (/for reference only and is not/.test(psg) && !/reference only/.test(a.q)) sc -= 3;
      if (/welcome to link directly/.test(psg)) sc -= 3;
      sc += distinct * 0.5;
      if (!best || sc > best.sc) best = { psg: psg, sc: sc };
    });

    if (!best) {
      var fallback = doc.desc || doc.passages.filter(function (p) { return p.length >= 25; })[0] || doc.passages[0] || "";
      best = { psg: fallback };
    }
    return trimPassage(best.psg, needles, 240);
  }

  function trimPassage(text, needles, max) {
    var full = String(text || "").replace(/\s+/g, " ").trim();
    var out = trimPassageBase(full, needles, max);
    if (full.indexOf("AGENSI.IO") < 0 || full.length <= max) return out;
    // Keep the whole Stripe disclosure rather than cutting off the statement name.
    var begin = full.indexOf("Checkout for the done-for-you");
    var end = full.indexOf("AGENSI.IO");
    if (begin < 0 || begin > end) {
      begin = full.lastIndexOf(". ", end);
      begin = begin < 0 ? 0 : begin + 2;
    }
    var close = full.indexOf(". ", end);
    end = close < 0 ? full.length : close + 1;
    var disclosure = full.slice(begin, end).trim();
    if (out.indexOf(disclosure) >= 0) return out;
    return disclosure;
  }

  function trimPassageBase(text, needles, max) {
    text = String(text || "").replace(/\s+/g, " ").trim();
    if (text.length <= max) return text;
    var lower = text.toLowerCase();
    var at = -1;
    for (var i = 0; i < needles.length; i++) {
      var k = lower.indexOf(needles[i]);
      if (k >= 0 && (at < 0 || k < at)) at = k;
    }
    var start = 0;
    // Only shift start forward if the match is well past the first window AND we can start on a clean sentence boundary.
    if (at > max * 0.8) {
      var sent = text.lastIndexOf(". ", at);
      if (sent >= 0 && at - sent < max * 0.75) {
        start = sent + 2;
      }
    }
    var slice = text.slice(start);
    if (slice.length <= max) return slice;
    // Prefer ending at a complete sentence boundary within [max * 0.45, max] so excerpts read cleanly without trailing ellipses.
    var windowText = slice.slice(0, max);
    var lastSent = -1;
    var sentRe = /[.!?](?:\s|$)/g, m;
    while ((m = sentRe.exec(windowText))) {
      if (m.index >= Math.floor(max * 0.42)) lastSent = m.index + 1;
    }
    if (lastSent > 0) {
      return slice.slice(0, lastSent).trim();
    }
    var end = max;
    var cut = slice.lastIndexOf(" ", end);
    if (cut > Math.floor(max * 0.5)) end = cut;
    var out = slice.slice(0, end).replace(/[\s,;:]+$/, "");
    return out + " …";
  }

  function highlightTerms(a) {
    var set = Object.create(null);
    a.terms.forEach(function (t) { set[stem(t)] = 1; });
    a.concepts.forEach(function (c) { c.terms.forEach(function (t) { words(t).forEach(function (w) { set[stem(w)] = 1; }); }); });
    return set;
  }

  function appendHighlighted(el, text, set) {
    var re = /AGENSI\.IO|[A-Za-z0-9][A-Za-z0-9'-]*/g, last = 0, m;
    while ((m = re.exec(text))) {
      var w = m[0];
      if (w === "AGENSI.IO") {
        if (m.index > last) el.appendChild(document.createTextNode(text.slice(last, m.index)));
        var keep = document.createElement("span");
        keep.className = "statement-descriptor";
        keep.setAttribute("translate", "no");
        keep.textContent = w;
        el.appendChild(keep);
        last = m.index + w.length;
        continue;
      }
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
    if (!cleanDocs.length || rejected > Math.max(2, Math.floor(data.docs.length * 0.1))) return null;
    return {
      version: data.version || 1,
      generated: typeof data.generated === "string" ? data.generated : "",
      site: data.site,
      contentSha256: typeof data.contentSha256 === "string" ? data.contentSha256 : "",
      docs: cleanDocs
    };
  }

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
    var hasHash = doc.url.indexOf("#") >= 0;
    return "pandafederation.com" + doc.url.replace(/#.*$/, "") + (hasHash ? " (section)" : "");
  }

  var uid = 0;
  function mount(data, loadError, source) {
    if (document.getElementById("pf-guide")) return;
    var docs = data && Array.isArray(data.docs) ? data.docs : [];
    var index = prepare(docs);
    var id = "pf-guide-" + (++uid);

    var root = el("div", { id: "pf-guide", "data-clarity-mask": "true" });
    var panel = el("section", { id: id + "-panel", "class": "pf-guide-panel", role: "dialog", "aria-modal": "false", "aria-labelledby": id + "-title", hidden: "" });
    var head = el("div", { "class": "pf-guide-head" });
    var titleWrap = el("div");
    titleWrap.appendChild(el("h2", { id: id + "-title" }, "Free site search"));
    titleWrap.appendChild(el("p", { "class": "pf-guide-badge" }, "Keyword search, not generative AI"));
    var close = el("button", { type: "button", "class": "pf-guide-close", "aria-label": "Close site search" }, "×");
    head.appendChild(titleWrap); head.appendChild(close);
    panel.appendChild(head);
    panel.appendChild(el("p", { "class": "pf-guide-note" }, "Finds matching pages on pandafederation.com and quotes them. It does not write new answers. Queries stay in this browser and are masked from site analytics."));
    if (source === "backup" || source === "cache") {
      panel.appendChild(el("p", { "class": "pf-guide-cache-note" }, source === "backup" ? "Using verified backup index." : "Using verified cached index from a recent visit."));
    }

    var form = el("form", { "class": "pf-guide-form", role: "search" });
    var label = el("label", { "for": id + "-q" }, "Search the site");
    var row = el("div", { "class": "pf-guide-row" });
    var input = el("input", { id: id + "-q", name: "q", type: "search", autocomplete: "off", spellcheck: "false", maxlength: "200",
      "data-clarity-mask": "true", placeholder: "Search the site", "aria-controls": id + "-results" });
    var submit = el("button", { type: "submit", "class": "pf-guide-submit" }, "Search");
    row.appendChild(input); row.appendChild(submit);
    form.appendChild(label); form.appendChild(row);
    panel.appendChild(form);

    var starters = el("div", { "class": "pf-guide-starters", role: "group", "aria-label": "Example searches" });
    STARTERS.forEach(function (q) {
      var b = el("button", { type: "button" }, q);
      b.addEventListener("click", function () { input.value = q; run(q, false); input.focus(); });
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
    foot.appendChild(document.createTextNode(" · "));
    foot.appendChild(el("a", { href: siteHref("/faq/") }, "F.A.Q."));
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
      p.appendChild(document.createTextNode(", or read the "));
      p.appendChild(el("a", { href: siteHref("/faq/") }, "F.A.Q. page"));
      p.appendChild(document.createTextNode("."));
      container.appendChild(p);
    }

    function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

    function renderHits(listEl, hits, hset) {
      hits.forEach(function (h) {
        var li = el("li");
        var art = el("article");
        var meta = el("p", { "class": "pf-guide-kind" }, h.doc.kind + (h.doc.external ? " · opens " + displayUrl(h.doc).split("/")[0] : ""));
        var h3 = el("h3");
        var a = el("a", { href: siteHref(h.doc.url) });
        if (h.doc.external) { a.setAttribute("rel", "noopener noreferrer"); }
        appendHighlighted(a, tidyTitle(h.doc.title), hset);
        h3.appendChild(a);
        var p = el("p", { "class": "pf-guide-excerpt" });
        appendHighlighted(p, h.excerpt, hset);
        var url = el("p", { "class": "pf-guide-url" }, displayUrl(h.doc));
        art.appendChild(meta); art.appendChild(h3); art.appendChild(p); art.appendChild(url);
        li.appendChild(art);
        listEl.appendChild(li);
      });
    }

    function run(q, showAll) {
      var searched = !!(String(q || "").trim()) && !(loadError || !docs.length);
      if (searched) starters.setAttribute("data-compact", ""); else starters.removeAttribute("data-compact");
      clear(results);
      if (loadError || !docs.length) {
        contactFallback(results, "The search index could not be loaded right now.");
        return;
      }
      var res = search(index, q, showAll ? 100 : 6);
      if (res.state === "empty") {
        results.appendChild(el("p", null, "Type a question or a tool name, or pick an example above."));
        return;
      }
      if (res.state === "markup") {
        contactFallback(results, "No matching page — enter plain search words rather than HTML or code markup.");
        return;
      }
      if (res.state === "symbols") {
        contactFallback(results, "No matching page for symbols or emoji alone. Try plain keywords such as pricing, free tools, F.A.Q., or refunds.");
        return;
      }
      if (res.state === "out_of_scope") {
        contactFallback(results, "This search only covers Panda Federation tools, MCP servers, Apify Actors, and site pages. That question looks outside this site, so there are no matching results.");
        return;
      }
      if (res.state === "quoted_none") {
        var qLabel = (res.analysis && res.analysis.quoted ? res.analysis.quoted : []).join("”, “");
        results.appendChild(el("p", { "class": "pf-guide-notice" }, "No exact matches for “" + qLabel + "”."));
        if (res.nearHits && res.nearHits.length) {
          results.appendChild(el("p", { "class": "pf-guide-subhead" }, "Closest unquoted matches"));
          var nearList = el("ol", { "class": "pf-guide-list" });
          renderHits(nearList, res.nearHits, highlightTerms(res.analysis));
          results.appendChild(nearList);
        } else {
          contactFallback(results, "Try searching without quotation marks, or browse our tools and F.A.Q.");
        }
        results.scrollTop = 0;
        return;
      }
      if (res.state === "none") {
        var cleanQ = String(q).trim().slice(0, 80);
        var lead = "No matching page was found for “" + cleanQ + "”.";
        if (res.missingTerms && res.missingTerms.length) {
          lead += " Panda Federation covers public-data tools, MCP servers, Apify Actors, and site info — not “" + res.missingTerms[0] + "”.";
        } else {
          lead += " Try a tool name or a topic such as pricing, refunds, or MCP install.";
        }
        contactFallback(results, lead);
        return;
      }
      if (res.quotedMatch && res.analysis && res.analysis.quoted && res.analysis.quoted.length) {
        results.appendChild(el("p", { "class": "pf-guide-notice" }, "Exact phrase matches for “" + res.analysis.quoted.join("”, “") + "”."));
      }
      if (res.state === "low" && res.missingTerms && res.missingTerms.length) {
        results.appendChild(el("p", { "class": "pf-guide-notice" },
          "No page matched “" + res.missingTerms.join("”, “") + "”. Showing closest partial matches:"));
      }
      if (res.corrections && res.corrections.length) {
        var corrText = res.corrections.map(function (c) { return "“" + c.from + "” → “" + c.to + "”"; }).join(", ");
        results.appendChild(el("p", { "class": "pf-guide-notice" }, "Matched close spelling: " + corrText + "."));
      }
      var shownCount = res.hits.length;
      var totalCount = res.totalHits || shownCount;
      var countText = totalCount > shownCount
        ? "Showing top " + shownCount + " of " + totalCount + " matching pages"
        : shownCount + (shownCount === 1 ? " matching page" : " matching pages");
      results.appendChild(el("p", { "class": "pf-guide-count" }, countText));

      var list = el("ol", { "class": "pf-guide-list" });
      var hset = highlightTerms(res.analysis);
      renderHits(list, res.hits, hset);
      results.appendChild(list);

      if (totalCount > shownCount) {
        var moreBtn = el("button", { type: "button", "class": "pf-guide-more" }, "Show all " + totalCount + " matching pages");
        moreBtn.addEventListener("click", function () { run(q, true); });
        results.appendChild(moreBtn);
      }
      results.scrollTop = 0;
    }

    function setOpen(show) {
      if (show) {
        panel.hidden = false;
        open.hidden = true;
        root.setAttribute("data-open", "");
        open.setAttribute("aria-expanded", "true");
        if (loadError || !docs.length) run("", false);
        input.focus();
      } else {
        panel.hidden = true;
        open.hidden = false;
        root.removeAttribute("data-open");
        open.setAttribute("aria-expanded", "false");
        open.focus();
      }
    }

    open.addEventListener("click", function () { setOpen(panel.hidden); });
    close.addEventListener("click", function () { setOpen(false); });
    form.addEventListener("submit", function (e) { e.preventDefault(); run(input.value, false); try { input.setSelectionRange(0, 0); input.scrollLeft = 0; } catch (err) {} });
    var timer = null;
    input.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () { if (input.value.trim()) run(input.value, false); else { clear(results); starters.removeAttribute("data-compact"); } }, 180);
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
    window.PandaSiteGuide.run = function (q) { setOpen(true); input.value = String(q || ""); run(input.value, false); };
    var pageForms = document.querySelectorAll("form[data-pf-guide-form]");
    for (var fi = 0; fi < pageForms.length; fi++) {
      pageForms[fi].addEventListener("submit", function (e) {
        var field = e.currentTarget.querySelector('input[type="search"], input[name="q"]');
        if (!field) return;
        e.preventDefault();
        setOpen(true);
        input.value = field.value;
        run(field.value, false);
      });
    }
    window.PandaSiteGuide.source = source || (loadError ? "unavailable" : "primary");
  }

  function ensureStyles() {
    if (!baseUrl || document.querySelector('link[data-pf-guide-css]')) return;
    var link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = baseUrl + "site-guide.css" + assetQuery;
    link.setAttribute("data-pf-guide-css", "");
    document.head.appendChild(link);
  }

  function saveCache(validData) {
    try {
      var payload = JSON.stringify({ savedAt: Date.now(), data: validData });
      if (payload.length < 1800000) localStorage.setItem(CACHE_KEY, payload);
    } catch (e) { /* storage disabled or quota exceeded */ }
  }

  function loadCache() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.savedAt !== "number" || Date.now() - parsed.savedAt > CACHE_TTL_MS) return null;
      return validateIndexData(parsed.data);
    } catch (e) {
      return null;
    }
  }

  function fetchJson(url, timeoutMs, cacheMode) {
    return new Promise(function (resolve, reject) {
      var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); reject(new Error("timeout")); }, timeoutMs);
      var opts = { credentials: "omit", cache: cacheMode || "default" };
      if (ctrl) opts.signal = ctrl.signal;
      fetch(url, opts)
        .then(function (r) { clearTimeout(timer); if (!r.ok) throw new Error(String(r.status)); return r.json(); })
        .then(resolve)
        .catch(function (err) { clearTimeout(timer); reject(err); });
    });
  }

  function delay(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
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

  function stickyHeaderOffset() {
    var minOffset = (typeof window !== "undefined" && typeof window.innerWidth === "number" && window.innerWidth <= 960) ? 96 : 124;
    if (typeof document === "undefined") return minOffset;
    var header = document.querySelector ? document.querySelector("header.nav") : null;
    var headerH = header && typeof header.getBoundingClientRect === "function" ? Math.ceil(header.getBoundingClientRect().height) : 0;
    return Math.max(headerH ? headerH + 16 : 0, minOffset);
  }

  function scrollTargetWithOffset(target) {
    if (!target) return;
    if (typeof window !== "undefined" && typeof window.scrollTo === "function" && typeof target.getBoundingClientRect === "function") {
      var rect = target.getBoundingClientRect();
      var scrollY = typeof window.scrollY === "number" ? window.scrollY : (window.pageYOffset || 0);
      var top = Math.max(0, Math.round(rect.top + scrollY - stickyHeaderOffset()));
      window.scrollTo({ top: top, behavior: "auto" });
      return;
    }
    if (typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ block: "start" });
    }
  }

  function scrollFaqHash() {
    if (typeof location === "undefined" || typeof document === "undefined") return false;
    var rawHash = (location.hash || "").slice(1);
    if (!rawHash) return false;
    var id = "";
    try { id = decodeURIComponent(rawHash); } catch (e) { id = rawHash; }
    if (!id) return false;
    var target = document.getElementById(id);
    if (!target) return false;
    var d = target.closest ? target.closest("details") : null;
    if (d) d.open = true;
    if (target.tagName === "DETAILS") target.open = true;
    var next = target.nextElementSibling;
    if (target.classList && target.classList.contains("faq-anchor") && next && next.tagName === "DETAILS") next.open = true;
    scrollTargetWithOffset(target);
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(function () { scrollTargetWithOffset(target); });
    }
    setTimeout(function () { scrollTargetWithOffset(target); }, 400);
    setTimeout(function () { scrollTargetWithOffset(target); }, 1200);
    return true;
  }
  if (typeof window !== "undefined") {
    window.addEventListener("hashchange", scrollFaqHash);
    window.addEventListener("load", function () { setTimeout(scrollFaqHash, 0); });
    if (typeof document !== "undefined" && document.addEventListener) {
      document.addEventListener("click", function (e) {
        var a = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
        if (!a) return;
        var href = a.getAttribute("href");
        if (href && href.length > 1 && href === location.hash) {
          setTimeout(scrollFaqHash, 0);
        }
      });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", scrollFaqHash);
    else scrollFaqHash();
  }

  if (typeof document === "undefined") { /* node tests */ }
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();

  if (typeof module !== "undefined" && module.exports) module.exports = { search: search, prepare: prepare, analyze: analyze, words: words, normalize: normalize, isInactiveDoc: isInactiveDoc, scrollFaqHash: scrollFaqHash, stickyHeaderOffset: stickyHeaderOffset, safeUrl: safeUrl, validateIndexData: validateIndexData, phraseNorm: phraseNorm, tidyTitle: tidyTitle, mapEmojiQuery: mapEmojiQuery };
})();

(function () {
  'use strict';

  const CR = 'https://api.crossref.org/works';
  const POLITE_MAILTO = 'support@pandafederation.com';
  const OA = 'https://api.openalex.org/works';
  const PM = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';
  const OA_SELECT = 'id,doi,title,display_name,publication_year,publication_date,type,is_retracted,cited_by_count,ids,authorships,primary_location,open_access,best_oa_location';
  const MAX_BATCH = 25;
  const LABELS = {
    verified: 'Verified',
    notice: 'Retracted / Notice',
    mismatch: 'Partial / Mismatch',
    notfound: 'Not Found / Possible Hallucination',
    incomplete: 'Incomplete Check — Retry',
    error: 'Lookup Error — Retry'
  };

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const cache = new Map();
  const queues = {};
  const limited = { oaSearch: 0, oaSingle: 0 };
  const INTERVAL = { crossref: 180, openalex: 120, pubmed: 380 };

  function decode(s) {
    let t = String(s == null ? '' : s);
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—' };
    t = t.replace(/&#(x[0-9a-f]+|\d+);/gi, (m, n) => {
      const v = n[0].toLowerCase() === 'x' ? parseInt(n.slice(1), 16) : parseInt(n, 10);
      try { return String.fromCodePoint(v); } catch (e) { return m; }
    });
    t = t.replace(/&(amp|lt|gt|quot|apos|nbsp|ndash|mdash);/gi, (m, n) => named[n.toLowerCase()]);
    return t.replace(/<\/?(?:i|b|em|strong|sup|sub|scp|span|p|mml:[a-z]+|jats:[a-z]+|br)\b[^>]*>/gi, ' ').replace(/\s+/g, ' ').trim();
  }

  function norm(s) {
    return decode(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/ß/g, 'ss').replace(/[ø]/g, 'o').replace(/[ł]/g, 'l')
      .replace(/[’'`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }
  const tokens = s => { const n = norm(s); return n ? n.split(' ') : []; };
  const hasPhrase = (hay, needle) => !!needle && (' ' + hay + ' ').includes(' ' + needle + ' ');
  const STOP = new Set(['a','an','the','of','in','on','and','or','to','for','with','by','from','at','as','is','are','de','la','le','et','der','die','das']);

  function cleanTitle(s) {
    return decode(s).replace(/^(?:\[?(?:retracted(?: article)?|withdrawn(?: article)?)\]?\s*[:.\-–—]\s*)+/i, '').trim();
  }

  function safeUrl(u) {
    try {
      const x = new URL(String(u || ''));
      return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : '';
    } catch (e) { return ''; }
  }
  function normDoi(d) {
    return String(d || '').trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '').toLowerCase();
  }
  function doiUrl(d) {
    return d ? 'https://doi.org/' + d.split('/').map(encodeURIComponent).join('/') : '';
  }

  function trimDoi(d) {
    let s = d;
    while (s) {
      const last = s[s.length - 1];
      if (/[.,;:!?'"”’]/.test(last)) { s = s.slice(0, -1); continue; }
      const pairs = { ')': '(', ']': '[', '}': '{', '>': '<' };
      if (pairs[last]) {
        const open = s.split(pairs[last]).length - 1;
        const close = s.split(last).length - 1;
        if (close > open) { s = s.slice(0, -1); continue; }
      }
      break;
    }
    return s;
  }

  function parseInput(raw) {
    const original = String(raw || '').trim();
    let text = original
      .replace(/^(?:\[\d+\]|\(\d+\)|\d+[.)])\s+/, '')
      .replace(/^[-*•]\s+/, '')
      .replace(/^\[FABRICATED EXAMPLE\]\s*/i, '')
      .trim();

    const p = { original, text, doi: '', pmid: '', rest: text, issues: [] };

    // arXiv identifiers have DataCite DOIs, which OpenAlex indexes.
    const arx = text.match(/(?:arxiv(?:\.org\/(?:abs|pdf)\/|:\s*))(\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})(?:v\d+)?(?:\.pdf)?/i);
    const doiMatches = [];
    const re = /(?:https?:\/\/(?:dx\.)?doi\.org\/|doi\s*:\s*)?(10\.\d{4,9}\/[^\s<>"“”]+)/gi;
    let m;
    while ((m = re.exec(text)) !== null) {
      const trimmed = trimDoi(m[1]);
      const prefixLen = m[0].length - m[1].length;
      let d = trimmed;
      if (/%[0-9a-f]{2}/i.test(d)) {
        try { d = decodeURIComponent(d); } catch (e) { /* keep literal */ }
      }
      doiMatches.push({ doi: d, full: m[0].slice(0, prefixLen + trimmed.length) });
    }
    let rest = text;
    if (doiMatches.length) {
      p.doi = doiMatches[0].doi;
      const unique = new Set(doiMatches.map(x => x.doi.toLowerCase()));
      if (unique.size > 1) p.issues.push('This line contains more than one DOI. Only the first DOI was checked; put each reference on its own line.');
      for (const x of doiMatches) rest = rest.replace(x.full, ' ');
    }

    const pmUrl = rest.match(/(?:https?:\/\/)?(?:pubmed\.ncbi\.nlm\.nih\.gov\/|(?:www\.)?ncbi\.nlm\.nih\.gov\/pubmed\/)(\d+)\/?/i);
    const pmLabel = rest.match(/\bPMID\s*[:#]?\s*(\d+)\b/i);
    const bare = rest.match(/^\d{1,9}$/);
    if (pmUrl || pmLabel || bare) {
      const hit = pmUrl || pmLabel || bare;
      p.pmid = hit[1] || hit[0];
      rest = rest.replace(hit[0], ' ');
    }
    if (!p.doi && arx) {
      p.doi = '10.48550/arXiv.' + arx[1];
      p.arxiv = true;
      rest = rest.replace(arx[0], ' ');
    }
    rest = rest.replace(/(?:available\s+(?:at|from)|retrieved\s+from)\s*:?\s*$/i, ' ')
      .replace(/^[\s,;:.()[\]{}]+|[\s,;:]+$/g, '')
      .replace(/\s+/g, ' ').trim();
    if ((p.doi || p.pmid) && !/[\p{L}\p{N}]/u.test(rest)) rest = '';
    p.rest = rest;
    p.identifierOnly = !!(p.doi || p.pmid) && !rest;
    return p;
  }

  function abortError() {
    const e = new Error('Cancelled');
    e.name = 'AbortError';
    return e;
  }
  function checkAbort(signal) {
    if (signal && signal.aborted) throw abortError();
  }

  async function schedule(host, signal) {
    const prev = queues[host] || Promise.resolve();
    let release;
    const next = new Promise(r => { release = r; });
    queues[host] = prev.then(() => next);
    await prev;
    try {
      checkAbort(signal);
      await sleep(INTERVAL[host]);
      checkAbort(signal);
    } finally {
      release();
    }
  }

  // Crossref's public pool allows only one concurrent request, and only one
// list/search request per second. Serialize Crossref calls to respect both.
let crossrefChain = Promise.resolve();
let crossrefNext = 0;
function request(host, url, signal, format) {
  if (host !== 'crossref') return requestInner(host, url, signal, format);
  if (cache.has(url)) { checkAbort(signal); return Promise.resolve(cache.get(url)); }
  const task = crossrefChain.then(async () => {
    checkAbort(signal);
    const delay = crossrefNext - Date.now();
    if (delay > 0) await sleep(delay);
    checkAbort(signal);
    try {
      return await requestInner(host, url, signal, format);
    } finally {
      crossrefNext = Date.now() + (url.startsWith(CR + '?') ? 1050 : 220);
    }
  });
  crossrefChain = task.catch(() => {});
  return task;
}

async function requestInner(host, url, signal, format) {
    checkAbort(signal);
    if (cache.has(url)) return cache.get(url);
    const kind = host === 'openalex' ? (url.startsWith(OA + '?') ? 'oaSearch' : 'oaSingle') : '';
    if (kind && limited[kind] > Date.now()) {
      const e = new Error('OpenAlex rate limit reached');
      e.status = 429;
      throw e;
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      await schedule(host, signal);
      const ctl = new AbortController();
      const onAbort = () => ctl.abort();
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
      const timer = setTimeout(() => ctl.abort(), 15000);
      let retry = false;
      try {
        const res = await fetch(url, { signal: ctl.signal, credentials: 'omit', headers: { Accept: format === 'xml' ? 'application/xml, text/xml' : 'application/json' } });
        if (res.status === 404) { cache.set(url, null); return null; }
        if (res.status === 429) {
          const ra = Number(res.headers.get('Retry-After') || 0);
          if (kind) {
            limited[kind] = Date.now() + Math.min(Math.max(ra, 60), 3600) * 1000;
          } else if (attempt === 0 && ra <= 3) {
            retry = true;
          }
          if (!retry) {
            const e = new Error(hostName(host) + ' rate limit reached' + (ra > 0 ? ' (retry after ' + Math.round(ra) + 's)' : ''));
            e.status = 429;
            throw e;
          }
        } else if (res.status >= 500 && attempt === 0) {
          retry = true;
        } else if (!res.ok) {
          const e = new Error(hostName(host) + ' returned HTTP ' + res.status);
          e.status = res.status;
          throw e;
        } else {
          let data;
          if (format === 'xml') {
            const xml = await res.text();
            data = new DOMParser().parseFromString(xml, 'text/xml');
            if (data.getElementsByTagName('parsererror').length) throw new Error('PubMed returned unreadable XML');
          } else {
            data = await res.json();
          }
          if (cache.size > 500) cache.delete(cache.keys().next().value);
          cache.set(url, data);
          return data;
        }
      } catch (e) {
        checkAbort(signal);
        if (e.name === 'AbortError') throw new Error(hostName(host) + ' timed out');
        if (e instanceof TypeError) {
          if (attempt < 2) {
            retry = true;
            if (host === 'crossref') await sleep(1200 * (attempt + 1));
          } else {
            throw new Error(hostName(host) + ' could not be reached (network error or rate limit)');
          }
        } else {
          throw e;
        }
      } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
      }
      if (retry) await sleep(900);
    }
    throw new Error(hostName(host) + ' is temporarily unavailable');
  }

  function hostName(h) {
    return { crossref: 'Crossref', openalex: 'OpenAlex', pubmed: 'PubMed' }[h] || h;
  }

  function qs(obj) {
    return new URLSearchParams(obj).toString();
  }

  async function settle(ctx, source, fn) {
    try {
      const value = await fn();
      if (ctx.sources[source] !== 'ok' && ctx.sources[source] !== 'unavailable') ctx.sources[source] = value ? 'ok' : (ctx.sources[source] || 'not found');
      return value;
    } catch (e) {
      checkAbort(ctx.signal);
      ctx.sources[source] = 'unavailable';
      const msg = e.message || (source + ' unavailable');
      if (!ctx.warnings.includes(msg)) ctx.warnings.push(msg);
      ctx.failed = true;
      return null;
    }
  }

  function yearOf(d) {
    const y = d && d['date-parts'] && d['date-parts'][0] && d['date-parts'][0][0];
    return Number.isInteger(y) ? y : null;
  }
  function first(a) { return Array.isArray(a) ? (a[0] || '') : (a || ''); }

  function fromCrossref(m) {
    if (!m) return null;
    const main = cleanTitle(first(m.title));
    const sub = cleanTitle(first(m.subtitle));
    const title = sub && !hasPhrase(norm(main), norm(sub)) ? main + ': ' + sub : main;
    const years = [...new Set(['published-print','published-online','published','issued'].map(k => yearOf(m[k])).filter(Boolean))];
    const year = yearOf(m['published-print']) || yearOf(m.issued) || yearOf(m.published) || yearOf(m['published-online']);
    return {
      doi: m.DOI || '',
      pmid: '',
      title,
      mainTitle: main,
      rawTitle: decode(first(m.title)),
      authors: (m.author || []).map(a => ({
        family: decode(a.family || ''),
        given: decode(a.given || ''),
        name: decode(a.name || '')
      })).filter(a => a.family || a.name || a.given),
      venue: decode(first(m['container-title'])),
      publisher: decode(m.publisher || ''),
      year,
      years,
      volume: decode(m.volume || ''),
      issue: decode(m.issue || ''),
      pages: decode(m.page || m['article-number'] || ''),
      type: m.type || 'journal-article',
      crossrefCitations: typeof m['is-referenced-by-count'] === 'number' ? m['is-referenced-by-count'] : null,
      raw: m
    };
  }

  function splitName(name) {
    const n = decode(name);
    if (!n) return { family: '', given: '', name: '' };
    if (n.includes(',')) {
      const [family, ...g] = n.split(',');
      return { family: family.trim(), given: g.join(' ').trim(), name: '' };
    }
    const parts = n.split(/\s+/);
    if (parts.length === 1) return { family: '', given: '', name: n };
    return { family: parts.pop(), given: parts.join(' '), name: '' };
  }

  function fromOpenAlex(w) {
    if (!w || !w.id) return null;
    const pmid = w.ids && w.ids.pmid ? String(w.ids.pmid).match(/(\d+)\/?$/) : null;
    const typeMap = { article: 'journal-article', review: 'journal-article', preprint: 'posted-content', book: 'book', 'book-chapter': 'book-chapter', dissertation: 'dissertation', report: 'report' };
    return {
      doi: w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//i, '') : '',
      pmid: pmid ? pmid[1] : '',
      title: cleanTitle(w.title || w.display_name || ''),
      mainTitle: cleanTitle(w.title || w.display_name || ''),
      rawTitle: decode(w.title || w.display_name || ''),
      authors: (w.authorships || []).map(a => {
        const name = (a.author && a.author.display_name) || a.raw_author_name || '';
        if (a.author && a.author.type === 'organization') return { family: '', given: '', name: decode(name) };
        return splitName(name);
      }).filter(a => a.family || a.name),
      venue: decode((w.primary_location && ((w.primary_location.source && w.primary_location.source.display_name) || w.primary_location.raw_source_name)) || ''),
      publisher: '',
      year: w.publication_year || null,
      years: w.publication_year ? [w.publication_year] : [],
      volume: '', issue: '', pages: '',
      type: typeMap[w.type] || w.type || 'journal-article',
      crossrefCitations: null,
      popularity: w.cited_by_count || 0,
      originalOpenAlexId: w.id,
      markedRetracted: Boolean(w.is_retracted),
      versionData: w
    };
  }

  function fromPubmed(s) {
    if (!s || s.error || !s.title) return null;
    const doi = (s.articleids || []).find(a => a.idtype === 'doi');
    const y = String(s.pubdate || s.epubdate || '').match(/\b(1[5-9]\d{2}|20\d{2})\b/);
    const years = [...new Set([s.pubdate, s.epubdate].map(v => {
      const mm = String(v || '').match(/\b(1[5-9]\d{2}|20\d{2})\b/);
      return mm ? Number(mm[1]) : null;
    }).filter(Boolean))];
    return {
      doi: doi ? doi.value : '',
      pmid: String(s.uid || ''),
      title: cleanTitle(s.title).replace(/\.$/, ''),
      mainTitle: cleanTitle(s.title).replace(/\.$/, ''),
      rawTitle: decode(s.title),
      authors: (s.authors || []).filter(a => !a.authtype || a.authtype === 'Author' || a.authtype === 'CollectiveName').map(a => {
        if (a.authtype === 'CollectiveName') return { family: '', given: '', name: decode(a.name) };
        const mm = decode(a.name).match(/^(.*)\s+([A-Z]{1,4})$/);
        return mm ? { family: mm[1], given: mm[2], name: '' } : { family: '', given: '', name: decode(a.name) };
      }),
      venue: decode(s.fulljournalname || s.source || ''),
      publisher: decode(s.publishername || ''),
      year: y ? Number(y[1]) : null,
      years,
      volume: decode(s.volume || ''),
      issue: decode(s.issue || ''),
      pages: decode(s.pages || ''),
      type: 'journal-article',
      crossrefCitations: null
    };
  }

  function merge(records) {
    const list = records.filter(Boolean);
    if (!list.length) return null;
    const out = Object.assign({}, list[0]);
    for (const r of list.slice(1)) {
      for (const k of ['doi','pmid','title','mainTitle','rawTitle','venue','publisher','year','volume','issue','pages','type']) {
        if (!out[k] && r[k]) out[k] = r[k];
      }
      if ((!out.authors || !out.authors.length) && r.authors.length) out.authors = r.authors;
      if (out.crossrefCitations == null && r.crossrefCitations != null) out.crossrefCitations = r.crossrefCitations;
    }
    out.years = [...new Set(list.flatMap(r => r.years || []))].sort();
    return out;
  }

  // Split citation sentences without breaking author initials or common abbreviations.
  function sentences(s) {
    const protectedText = String(s || '')
      .replace(/\b([A-Z])\.(?=\s|$|,)/g, '$1\u0001')
      .replace(/\b(et al|vs|eds?|vol|no|pp|fig|dr|st|jr|sr|inc|u\.s)\./gi, m => m.replace(/\./g, '\u0001'));
    return protectedText.split(/(?<=[.!?])\s+(?=\S)/).map(x => x.replace(/\u0001/g, '.').trim()).filter(Boolean);
  }

  function structure(p, rec) {
    const t = p.rest || '';
    const n = norm(t);
    const out = { citation: false, title: '', authorText: '', year: null, yearText: '' };
    if (!t) return out;

    const titleVariants = rec ? [rec.title, rec.mainTitle].map(norm).filter(Boolean) : [];
    if (titleVariants.includes(n) && !p.doi && !p.pmid) return out;

    let yearMatch = t.match(/\(((?:1[6-9]|20)\d{2})[a-z]?(?:\s*,\s*[^)]{0,30})?\)/);
    const quoted = t.match(/[“"]([^”"]{3,})[”"]/);

    if (yearMatch) {
      out.year = Number(yearMatch[1]);
      out.yearText = yearMatch[0];
    }

    if (quoted) {
      out.citation = true;
      out.title = quoted[1].replace(/[.,;:]+$/, '').trim();
      out.authorText = t.slice(0, quoted.index).trim();
    } else if (yearMatch && yearMatch.index > 0 && yearMatch.index < 700) {
      const before = t.slice(0, yearMatch.index).trim();
      const after = t.slice(yearMatch.index + yearMatch[0].length).replace(/^[\s.,:;]+/, '');
      // APA / Harvard: authors precede the parenthesized year.
      if (before && after) {
        out.citation = true;
        out.authorText = before;
        out.title = (sentences(after)[0] || '').replace(/[.]+$/, '').trim();
      }
    }

    if (!out.citation) {
      const van = t.match(/^([\p{Lu}][^.]*?\s[A-Z]{1,3})\.\s+(.+)$/u);
      if (van && !/[“"]/.test(t) && !/\(\s*(?:1[6-9]|20)\d{2}/.test(van[1])) {
        const authorPart = van[1];
        const chunks = authorPart.split(/,\s*/);
        const vancouver = chunks.every(c => /^[\p{Lu}][\p{L}'’\-]+(?:\s+[\p{L}][\p{L}'’\-]*)*\s+[A-Z]{1,3}$/u.test(c.trim()));
        if (vancouver) {
          out.citation = true;
          out.authorText = authorPart;
          out.title = (sentences(van[2])[0] || '').replace(/[.]+$/, '').trim();
        }
      }
    }

    if (!out.citation) {
      const parts = sentences(t);
      const firstPart = parts[0] || '';
      const authorLike =
        /\bet al\.?$/i.test(firstPart) ||
        /^[\p{Lu}][\p{L}'’\-]+(?:\s+[\p{Lu}][\p{L}'’\-]+)*\s+[A-Z]{1,3}(?:\s*,|\s*\.?$)/u.test(firstPart) ||
        /^[\p{Lu}][\p{L}'’\-]+,\s*(?:[A-Z]\.?\s*)+/u.test(firstPart) ||
        /^(?:[A-Z]\.\s*)+[\p{Lu}][\p{L}'’\-]+/u.test(firstPart);
      const hasYear = /\b(?:1[6-9]|20)\d{2}\b/.test(t);
      if (parts.length >= 2 && authorLike && (hasYear || p.doi || p.pmid || /\bet al\b/i.test(firstPart))) {
        out.citation = true;
        out.authorText = firstPart;
        out.title = parts[1].replace(/[.]+$/, '').trim();
      } else if (rec && rec.authors && rec.authors.length) {
        // Use known author names to recognize other citation layouts.
        const tn = norm(rec.mainTitle || rec.title);
        const idx = (' ' + n + ' ').indexOf(' ' + tn + ' ');
        if (tn && idx > 0) {
          const prefix = n.slice(0, Math.max(0, idx - 1)).trim();
          if (rec.authors.some(a => hasPhrase(prefix, norm(a.family || a.name)))) {
            out.citation = true;
            out.authorText = prefix;
            out.title = rec.mainTitle || rec.title;
          }
        }
      }
    }

    if (!out.citation && (p.doi || p.pmid)) {
      // Identifier plus some descriptive text: compare that text as a title
      // unless it looks like a citation.
      out.citation = false;
      out.attached = true;
    }

    if (out.citation && !out.year) {
      let remaining = t;
      for (const v of [out.title, rec && rec.title, rec && rec.mainTitle]) {
        if (v && v.length > 2) {
          const i = remaining.toLowerCase().indexOf(v.toLowerCase());
          if (i >= 0) remaining = remaining.slice(0, i) + ' ' + remaining.slice(i + v.length);
        }
      }
      const ys = [...remaining.matchAll(/(?:^|[^\d])((?:1[6-9]|20)\d{2})(?=$|[^\d])/g)].map(x => Number(x[1]));
      if (ys.length) out.year = ys[0];
    }
    return out;
  }

  function dice(a, b) {
    if (!a.length || !b.length) return 0;
    const counts = new Map();
    for (const x of a) counts.set(x, (counts.get(x) || 0) + 1);
    let inter = 0;
    for (const x of b) {
      const c = counts.get(x) || 0;
      if (c) { inter++; counts.set(x, c - 1); }
    }
    return (2 * inter) / (a.length + b.length);
  }

  function levenshtein(a, b) {
    if (a === b) return 1;
    if (!a || !b) return 0;
    if (a.length > 400 || b.length > 400) return 0;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return 1 - prev[b.length] / Math.max(a.length, b.length);
  }

  function similarity(a, b) {
    const x = norm(a), y = norm(b);
    if (!x || !y) return 0;
    if (x === y) return 1;
    const d = dice(x.split(' '), y.split(' '));
    const l = levenshtein(x, y);
    return Math.max(d * 0.65 + l * 0.35, d * 0.9, l * 0.9);
  }

  function windowScore(input, title) {
    const a = tokens(input), b = tokens(title);
    if (!a.length || !b.length) return 0;
    if (hasPhrase(a.join(' '), b.join(' '))) return 1;
    let best = dice(a, b);
    const sizes = new Set([b.length - 1, b.length, b.length + 1].filter(x => x > 0));
    for (const size of sizes) {
      for (let i = 0; i + size <= a.length; i++) {
        const d = dice(a.slice(i, i + size), b);
        if (d > best) best = d;
      }
    }
    return best;
  }


  // Strict token-level title check (same rules as remote MCP check_citation v0.2.2).
  const STRICT_STOP = new Set(['a','an','the','of','in','on','for','to','and','or','with','by','from','at','as','is','are','via']);
  function strictTokens(s) { const n = norm(s || ''); return n ? n.split(' ') : []; }
  function sameSeqJs(a, b) { return a.length === b.length && a.every((t, i) => t === b[i]); }
  function interiorStop(toks) {
    const idx = toks.map((t, i) => STRICT_STOP.has(t) ? -1 : i).filter(i => i >= 0);
    if (!idx.length) return [];
    return toks.slice(idx[0] + 1, idx[idx.length - 1]).filter(t => STRICT_STOP.has(t));
  }
  function mainBeforeSubtitle(raw) {
    let t = decode(raw || '').replace(/^(?:\[?(?:retracted(?: article)?|withdrawn(?: article)?)\]?\s*[:.\-–—]\s*)+/i, '').trim();
    const m = t.match(/^(.{3,}?)\s*(?::\s+|\s+[-–—]\s+|[–—]\s+)(\S.*)$/);
    return m ? m[1].trim() : null;
  }
  function strictTitleMatch(supplied, official) {
    const a = strictTokens(supplied), b = strictTokens(official);
    if (!a.length || !b.length) return false;
    if (sameSeqJs(a, b)) return true;
    const ca = a.filter(t => !STRICT_STOP.has(t)), cb = b.filter(t => !STRICT_STOP.has(t));
    const main = mainBeforeSubtitle(official);
    if (main) {
      const cm = strictTokens(main).filter(t => !STRICT_STOP.has(t));
      if (cm.length && sameSeqJs(cm, ca)) return true;
    }
    return ca.length > 0 && sameSeqJs(ca, cb) && sameSeqJs(interiorStop(a), interiorStop(b));
  }
  function exactTitleMatch(q, c) { const a = strictTokens(q), b = strictTokens(c); return a.length > 0 && sameSeqJs(a, b); }

  function authorFamily(a) { return a.family || a.name || a.given || ''; }

  function compare(p, rec) {
    const issues = p.issues.slice();
    if (p.identifierOnly) return { score: 1, titleScore: 1, issues, citation: false };
    const st = structure(p, rec);
    const variants = [...new Set([rec.title, rec.mainTitle].filter(Boolean))];
    // A recorded title may include a subtitle after a colon; accepting the
    // main title alone is reasonable, but keep it as a variant only if long enough.
    const colon = (rec.title || '').split(/:\s+/);
    if (colon.length > 1 && tokens(colon[0]).length >= 3) variants.push(colon[0]);

    let titleScore = 0;
    let rank = 0;
    if (st.citation && st.title) {
      for (const v of variants) titleScore = Math.max(titleScore, similarity(st.title, v));
      // If sentence splitting cut a title incorrectly, allow an exact full-title
      // occurrence, provided the extracted title is a prefix of the full title.
      for (const v of variants) {
        const ex = norm(st.title), nv = norm(v);
        if (ex && nv.startsWith(ex + ' ') && hasPhrase(norm(p.rest), nv)) titleScore = 1;
      }
      rank = titleScore;
    } else if (st.citation) {
      titleScore = Math.max(0, ...variants.map(v => windowScore(p.rest, v)));
      rank = titleScore;
    } else {
      for (const v of variants) titleScore = Math.max(titleScore, similarity(p.rest, v));
      rank = titleScore;
      if (!p.doi && !p.pmid) {
        // Unstructured text containing a complete title can still be a candidate.
        const w = Math.max(0, ...variants.map(v => windowScore(p.rest, v)));
        if (w === 1 && titleScore < 0.88) {
          rank = Math.max(rank, 0.72);
        }
      }
    }

    // Token-level guard: when the user supplied a title (structured citation title, or a DOI/PMID
    // followed by descriptive text), added, substituted or reordered content words are a mismatch
    // even if character similarity is high.
    let strictChecked = false;
    let strictOk = true;
    if (!p.identifierOnly && st.citation && st.title) {
      strictChecked = true;
      strictOk = [rec.title, rec.mainTitle].filter(Boolean).some(v => strictTitleMatch(st.title, v));
    } else if (!p.identifierOnly && !st.citation && (p.doi || p.pmid) && p.rest && tokens(p.rest).length <= 40) {
      strictChecked = true;
      strictOk = [rec.title, rec.mainTitle].filter(Boolean).some(v => strictTitleMatch(p.rest, v));
    }
    if (strictChecked && !strictOk) {
      titleScore = Math.min(titleScore, 0.6);
      rank = Math.min(rank, 0.6);
    } else if (strictChecked && strictOk && titleScore < 0.88) {
      titleScore = Math.max(titleScore, 0.97);
      rank = Math.max(rank, 0.97);
    }

    if (titleScore < 0.88) {
      issues.push('Title differs. Recorded title: “' + rec.title + '”.');
    }

    if (!st.citation && !p.doi && !p.pmid && titleScore >= 0.88 &&
        norm(p.rest) !== norm(rec.title) && norm(p.rest) !== norm(rec.mainTitle) &&
        colon.length > 1 && norm(p.rest) === norm(colon[0])) {
      issues.push('Only the main title matches. The recorded publication has an additional subtitle: “' + rec.title + '”.');
    }

    let authorOk = null;
    if (st.citation && rec.authors && rec.authors.length) {
      const authorArea = norm(st.authorText || p.rest);
      const present = rec.authors.filter(a => {
        const f = norm(authorFamily(a));
        return f && hasPhrase(authorArea, f);
      });
      authorOk = present.length > 0;
      if (!authorOk) {
        issues.push('Author differs. Recorded authors: ' + shortAuthors(rec.authors) + '.');
      } else {
        const firstAuthor = rec.authors[0];
        const f = norm(authorFamily(firstAuthor));
        if (st.authorText && f && !hasPhrase(authorArea, f)) {
          issues.push('First author differs. Recorded first author: ' + displayAuthor(firstAuthor) + '.');
        } else if (st.authorText) {
          // Check the leading surname when the citation uses a recognizable author list.
          const lead = leadingAuthor(st.authorText);
          if (lead && f && lead !== f) {
            const matchesAny = rec.authors.some(a => norm(authorFamily(a)) === lead);
            if (!matchesAny || lead !== f) {
              // Compound surnames and particles: accept containment either way.
              if (!(hasPhrase(lead, f) || hasPhrase(f, lead))) {
                issues.push('First author differs. Your citation starts with “' + lead + '”; the record lists ' + displayAuthor(firstAuthor) + ' first.');
              }
            }
          }
        }
      }
    }

    if (st.citation && st.year && rec.years && rec.years.length && !rec.years.includes(st.year)) {
      issues.push('Year differs. Your citation says ' + st.year + '; the record says ' + rec.years.join(' / ') + '.');
    }

    let score = rank;
    if (st.citation) {
      if (authorOk === true) score += 0.12;
      if (authorOk === false) score -= 0.08;
      if (st.year && rec.years && rec.years.includes(st.year)) score += 0.06;
      if (rec.venue && hasPhrase(norm(p.rest), norm(rec.venue))) score += 0.04;
    }
    const enteredTitle = norm(st.citation ? st.title : p.rest);
    if (enteredTitle && enteredTitle === norm(rec.title)) score += 0.10;
    else if (!st.citation && enteredTitle !== norm(rec.title) && titleScore >= 0.88) {
      // A bare title that matches only the main part of a longer title is ambiguous.
      score -= 0.04;
    }
    const popularity = rec.crossrefCitations != null ? rec.crossrefCitations : (rec.popularity || 0);
    if (popularity > 0) score += Math.min(0.08, Math.log10(popularity + 1) * 0.016);
    if (rec.type === 'posted-content') score -= 0.025;
    if (rec.raw && (rec.raw['update-to'] || []).length && !(rec.raw['updated-by'] || []).length) score -= 0.03;
    return { score, titleScore, issues, citation: st.citation, authorOk };
  }

  function leadingAuthor(s) {
    const t = String(s || '').trim();
    let m = t.match(/^([\p{L}][\p{L}'’\-]*(?:\s+[\p{L}][\p{L}'’\-]*){0,2}),\s*(?:[A-Z]\.|[A-Z]{1,3}\b|[A-Z][a-z]+\b)/u);
    if (m) return norm(m[1]);
    m = t.match(/^(?:[A-Z]\.\s*)+([\p{L}][\p{L}'’\-]+)/u);
    if (m) return norm(m[1]);
    m = t.match(/^([\p{L}][\p{L}'’\-]+(?:\s+[\p{L}][\p{L}'’\-]+)?)\s+[A-Z]{1,3}(?:[,.]|$)/u);
    if (m) return norm(m[1]);
    return '';
  }

  function displayAuthor(a) {
    if (a.name) return a.name;
    return [a.given, a.family].filter(Boolean).join(' ');
  }
  function shortAuthors(authors) {
    if (!authors || !authors.length) return 'Not listed';
    const names = authors.slice(0, 3).map(displayAuthor);
    return names.join(', ') + (authors.length > 3 ? ', et al.' : '');
  }


  function publicationTier(type) {
    const t = String(type || '').toLowerCase();
    if (!t) return 1;
    if (['book-chapter','book-section','book-part','book','posted-content','dataset','peer-review','component','other','paratext','reference-entry','report','dissertation','grant','database'].includes(t)) return 3;
    if (t === 'preprint') return 2;
    return 0;
  }
  function browserCitesOf(c) {
    return Math.max(Number(c.crossrefCitations) || 0, Number(c.popularity) || 0, Number(c.citations) || 0);
  }
  function isPreprintLike(c) {
    const t = String((c && c.type) || '').toLowerCase();
    const d = String((c && c.doi) || '').toLowerCase().replace(/^https?:\/\/(?:dx\.)?doi\.org\//, '');
    return t === 'preprint' || t === 'posted-content' || d.startsWith('10.48550/arxiv.');
  }
  // A heavily cited preprint or arXiv record (many famous ML originals) counts as a canonical original.
  function preprintIsCanonicalOriginal(c, peerMax) {
    if (!isPreprintLike(c)) return false;
    const n = browserCitesOf(c);
    return n >= 1000 && n >= 0.25 * Math.max(0, peerMax);
  }
  function canonicalTier(c, peerMax) {
    const t = publicationTier(c.type);
    if (t !== 0 && preprintIsCanonicalOriginal(c, peerMax)) return 0;
    return t;
  }

  function stemPlural(word) {
    return word.length >= 4 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
  }
  function closeWordForms(a, b) {
    if (!a || !b || a === b) return false;
    const pairs = [[a, b], [stemPlural(a), stemPlural(b)]];
    for (const [x, y] of pairs) {
      const shorter = x.length <= y.length ? x : y;
      const longer = x.length <= y.length ? y : x;
      if (shorter.length >= 3 && longer.startsWith(shorter) && longer.length - shorter.length >= 2) return true;
    }
    return false;
  }
  function prefixVariantTitle(query, candidate) {
    const tq = norm(query || '').split(' ').filter(Boolean);
    const tc = norm(candidate || '').split(' ').filter(Boolean);
    if (tq.length < 2 || tq.length !== tc.length) return false;
    let diffs = 0;
    for (let i = 0; i < tq.length; i++) {
      if (tq[i] === tc[i]) continue;
      diffs++;
      if (diffs > 1 || !closeWordForms(tq[i], tc[i])) return false;
    }
    return diffs === 1;
  }

  function rankCandidates(p, candidates) {
    const seen = new Set();
    const ranked = [];
    const counts = new Map();
    for (const c of candidates) {
      if (!c || !c.title || !c.doi) continue;
      const d = normDoi(c.doi);
      counts.set(d, Math.max(counts.get(d) || 0, Number(c.crossrefCitations) || 0, Number(c.popularity) || 0));
    }
    for (const c of candidates) {
      if (!c || !c.title) continue;
      const key = c.doi ? 'doi:' + normDoi(c.doi) : c.pmid ? 'pmid:' + c.pmid : norm(c.title) + c.year;
      if (seen.has(key)) continue;
      seen.add(key);
      const st = structure(p, c);
      const target = norm(st.citation && st.title ? st.title : (p.rest || ''));
      const full = Boolean(target && norm(c.title) === target);
      const main = Boolean(target && c.mainTitle && norm(c.mainTitle) === target);
      const variant = Boolean(target && !full && prefixVariantTitle(target, c.title));
      const cites = c.doi ? (counts.get(normDoi(c.doi)) || 0) : Math.max(Number(c.crossrefCitations) || 0, Number(c.popularity) || 0);
      const cmp = compare(p, c);
      const authorBad = Boolean(st.citation && st.authorText && cmp.authorOk === false);
      const yearBad = Boolean(st.citation && st.year && !(c.years || [c.year]).includes(st.year));
      ranked.push({ rec: c, cmp, level: full ? 2 : main ? 1 : 0, cites, authorBad, yearBad, variant, titleOnly: !st.citation, target });
    }
    // Full exact titles first, then main-title matches, then other candidates.
    // Duplicate exact titles: more citations, then the older work.
    const titleOnly = ranked.some(x => x.titleOnly);
    if (titleOnly) {
      const exacts = ranked.filter(x => x.level === 2);
      const exactPeer = Math.max(0, ...exacts.map(x => x.cites));
      const bestExact = exacts.slice().sort((a, b) => canonicalTier(a.rec, exactPeer) - canonicalTier(b.rec, exactPeer) || b.cites - a.cites)[0] || null;
      for (const x of ranked) {
        if (!x.variant || !x.titleOnly || !bestExact) continue;
        const vPeer = Math.max(x.cites, bestExact.cites);
        const vt = canonicalTier(x.rec, vPeer);
        const et = canonicalTier(bestExact.rec, vPeer);
        const vy = Number(x.rec.year) || 9999;
        const ey = Number(bestExact.rec.year) || 9999;
        if (vt > et) continue;
        if (vt >= 2 && et === 0) continue;
        if (vy >= ey) continue;
        if (x.cites <= bestExact.cites) continue;
        if (et >= 3 || x.cites >= Math.max(1000, 5 * Math.max(bestExact.cites, 1))) x.level = 2;
      }
    }
    ranked.sort((a, b) => {
      if (a.level !== b.level) return b.level - a.level;
      if (a.level === 2) {
        if (a.authorBad !== b.authorBad) return Number(a.authorBad) - Number(b.authorBad);
        if (a.yearBad !== b.yearBad) return Number(a.yearBad) - Number(b.yearBad);
        if (a.titleOnly && b.titleOnly) {
          const peer = Math.max(a.cites, b.cites);
          const at = canonicalTier(a.rec, peer), bt = canonicalTier(b.rec, peer);
          if (at !== bt) return at - bt;
          // A quarter of the peer maximum: a later reprint can out-cite the original.
          const threshold = Math.max(20, 0.25 * peer);
          const ae = a.cites >= threshold ? 1 : 0;
          const be = b.cites >= threshold ? 1 : 0;
          if (ae !== be) return be - ae;
          const ay = Number(a.rec.year) || Infinity;
          const by = Number(b.rec.year) || Infinity;
          if (ae && be && ay !== by) return ay < by ? -1 : 1;
        }
        if (a.cites !== b.cites) return b.cites - a.cites;
        const ay = Number(a.rec.year) || Infinity;
        const by = Number(b.rec.year) || Infinity;
        if (ay !== by) return ay < by ? -1 : 1;
      }
      if (a.level === 0 && Math.abs(b.cmp.titleScore - a.cmp.titleScore) > 0.0001) {
        // keep score ordering, but a clearly closer title wins over bonuses
        if (b.cmp.titleScore - a.cmp.titleScore >= 0.05) return 1;
        if (a.cmp.titleScore - b.cmp.titleScore >= 0.05) return -1;
      }
      return b.cmp.score - a.cmp.score;
    });
    return promoteBrowserCitableVersion(ranked);
  }

  // Related preprint annotations; the same rules as the remote citation checker.
  const browserPreprints = (() => {
    const normalizeTitle = norm;

                                      
                     
                         
                         
                           
                          
                  
     

    const SERVERS = [
      ["10.1101/", "bioRxiv/medRxiv"],
      ["10.64898/", "bioRxiv/medRxiv"],
      ["10.21203/", "Research Square"],
      ["10.2139/ssrn", "SSRN"],
      ["10.20944/preprints", "Preprints.org"],
      ["10.36227/techrxiv", "TechRxiv"],
      ["10.31219/osf.io", "OSF Preprints"],
      ["10.31234/osf.io", "PsyArXiv"],
      ["10.26434/chemrxiv", "ChemRxiv"],
      ["10.31235/osf.io", "SocArXiv"],
    ];

    function cleanVersionDoi(d ) {
      return String(d || "").trim().toLowerCase().replace(/^https?:\/\/(?:dx\.)?doi\.org\//, "").replace(/^doi:\s*/, "");
    }

    function identifier(value ) {
      const raw = String(value || "").trim();
      if (!raw) return null;
      const ar = raw.match(/(?:10\.48550\/arxiv\.|arxiv\.org\/(?:abs|pdf|html)\/|oai:arxiv\.org:)((?:\d{4}\.\d{4,5})|(?:[a-z][a-z.-]*\/\d{7}))(?:v\d+)?(?:\.pdf)?\/?(?:[?#].*)?$/i);
      if (ar) {
        const id = ar[1].toLowerCase();
        const stamp = id.includes("/") ? id.split("/")[1].slice(0, 4) : id.slice(0, 4);
        const yy = Number(stamp.slice(0, 2));
        const year = yy >= 91 ? 1900 + yy : 2000 + yy;
        return { source: "arXiv", identifier: "arXiv:" + id, doi: "10.48550/arxiv." + id, title: null, year, url: "https://arxiv.org/abs/" + id };
      }
      const bio = raw.match(/(?:bio|med)rxiv\.org\/content\/(10\.\d{4,9}\/[^?#]+?)(?:v\d+)?(?:\.full(?:\.pdf)?|\.abstract)?\/?$/i);
      const d = bio ? bio[1].toLowerCase() : cleanVersionDoi(raw);
      if (!/^10\.\d{4,9}\//.test(d)) return null;
      const server = SERVERS.find(([prefix]) => d.startsWith(prefix));
      if (!server) return null;
      let source = server[1];
      if (/medrxiv\.org/i.test(raw)) source = "medRxiv";
      else if (/biorxiv\.org/i.test(raw)) source = "bioRxiv";
      const dated = source.includes("Rxiv") ? d.match(/^10\.\d+\/((?:19|20)\d{2})\.\d{2}\.\d{2}\./) : null;
      return { source, identifier: "DOI " + d, doi: d, title: null, year: dated ? Number(dated[1]) : null, url: "https://doi.org/" + d };
    }

    function genericPreprint(d0 ) {
      const known = identifier(d0);
      if (known) return known;
      const d = cleanVersionDoi(d0);
      if (!/^10\.\d{4,9}\//.test(d)) return null;
      return { source: "preprint", identifier: "DOI " + d, doi: d, title: null, year: null, url: "https://doi.org/" + d };
    }

    const yearOf = (y ) => {
      const n = Number(y);
      return Number.isInteger(n) && n > 1000 ? n : null;
    };

    function crossrefPreprintHit(w ) {
      return {
        doi: w?.DOI || null,
        title: w?.title?.[0] || null,
        year: w?.issued?.["date-parts"]?.[0]?.[0] || w?.published?.["date-parts"]?.[0]?.[0] || null,
        type: w?.type || null,
        authors: (w?.author || []).map((a ) => a?.family || a?.name || "").filter(Boolean),
      };
    }

    function openalexPreprintHit(w ) {
      return {
        doi: w?.doi ? cleanVersionDoi(w.doi) : null,
        openalex_id: w?.id || null,
        title: w?.display_name || w?.title || null,
        year: w?.publication_year || null,
        type: w?.type || null,
        authors: (w?.authorships || []).map((a ) => a?.author?.display_name).filter(Boolean),
      };
    }

    function families(authors ) {
      if (!Array.isArray(authors)) return [];
      return authors.map((a) => normalizeTitle(String(a || "")).split(" ").filter(Boolean).pop() || "").filter(Boolean);
    }

    function samePaper(a , b ) {
      if (!a || !b) return false;
      if (a === b) return true;
      const ad = cleanVersionDoi(a.doi), bd = cleanVersionDoi(b.doi);
      if (ad && bd) return ad === bd;
      return Boolean(a.openalex_id && b.openalex_id && a.openalex_id === b.openalex_id);
    }

    /** Related preprints of a published work. This only annotates the result; ranking is unchanged. */
    function findRelatedPreprints(
      best ,
      hits ,
      openalex = [],
      crossref = [],
    ) {
      if (!best || !best.title) return [];
      const type = String(best.type || "").toLowerCase();
      const own = cleanVersionDoi(best.doi);
      if (type === "preprint" || type === "posted-content" || identifier(own)) return [];

      const year = yearOf(best.year);
      const found = new Map ();
      const add = (p , title , y ) => {
        if (!p) return;
        const key = p.doi ? cleanVersionDoi(p.doi) : p.url;
        if (key === own) return;
        const py = yearOf(y) || p.year;
        if (year && py && py > year) return;
        const prev = found.get(key);
        if (prev) {
          if (!prev.year && py) prev.year = py;
          if ((prev.source === "bioRxiv/medRxiv" || prev.source === "preprint") && p.source !== "preprint") prev.source = p.source;
          return;
        }
        found.set(key, { ...p, title: title || best.title || null, year: py });
      };

      const sameOpenAlex = openalex.filter((w) => w && samePaper(best, openalexPreprintHit(w)));
      for (const w of sameOpenAlex) {
        if (["preprint", "posted-content"].includes(String(w.type || "").toLowerCase())) return [];
        const locations = [...(Array.isArray(w.locations) ? w.locations : []), w.primary_location, w.best_oa_location].filter(Boolean);
        for (const loc of locations) {
          let p = null;
          for (const v of [loc.landing_page_url, loc.doi, loc.id, loc.pdf_url]) {
            p = identifier(v);
            if (p) break;
          }
          if (!p && String(loc.raw_type || "").toLowerCase() === "preprint") p = genericPreprint(loc.doi);
          if (p) add(p, w.display_name || w.title, loc.publication_year);
        }
        if (w.ids?.arxiv) add(identifier(w.ids.arxiv), w.display_name || w.title);
      }

      const sameCrossref = crossref.filter((w) => w && samePaper(best, crossrefPreprintHit(w)));
      const separate = [...hits, ...openalex.filter(Boolean).map(openalexPreprintHit), ...crossref.filter(Boolean).map(crossrefPreprintHit)];
      for (const cr of sameCrossref) {
        for (const rel of cr.relation?.["has-preprint"] || []) {
          if (rel?.["id-type"] !== "doi" || !rel.id) continue;
          const d = cleanVersionDoi(rel.id);
          const known = separate.find((h) => h && cleanVersionDoi(h.doi) === d);
          add(genericPreprint(d), known?.title, known?.year);
        }
      }

      const A = families(best.authors);
      const title = normalizeTitle(String(best.title));
      for (const h of separate) {
        if (!h || !h.title || samePaper(best, h)) continue;
        if (h.retracted || h.is_retraction_notice || h.is_retracted) continue;
        const ht = String(h.type || "").toLowerCase();
        if (["peer-review", "component", "dataset", "paratext"].includes(ht)) continue;
        const known = identifier(h.doi);
        if (!known && ht !== "preprint") continue;
        if (normalizeTitle(String(h.title)) !== title) continue;
        const B = families(h.authors);
        if (!A.length || !B.length) continue;
        const sa = new Set(A), sb = new Set(B);
        let overlap = 0;
        for (const x of sa) if (sb.has(x)) overlap++;
        if (!overlap || overlap * 2 < Math.min(sa.size, sb.size)) continue;
        if (A[0] !== B[0] && overlap < 2) continue;
        const hy = yearOf(h.year);
        if (!year || !hy || hy > year) continue;
        const p = known || genericPreprint(h.doi);
        if (p) add(p, h.title, hy);
        else if (h.openalex_id && /^https:\/\/openalex\.org\/W\d+$/.test(String(h.openalex_id))) {
          add({ source: "preprint", identifier: String(h.openalex_id), doi: null, title: h.title, year: hy, url: String(h.openalex_id) }, h.title, hy);
        }
      }

      return [...found.values()]
        .sort((a, b) => (a.year || 9999) - (b.year || 9999) || Number(b.source === "arXiv") - Number(a.source === "arXiv"))
        .slice(0, 3);
    }

    function relatedPreprintNote(preprints , year ) {
      const y = yearOf(year);
      return preprints.map((p) => {
        const label = p.source === "arXiv" || p.source === "preprint" ? p.identifier : p.source + ", " + p.identifier;
        const when = p.year ? " (" + p.year + ")" : "";
        const prefix = y && p.year && p.year < y ? "Earlier preprint" : "Also available as a preprint";
        return prefix + ": " + label + when + ".";
      }).join(" ");
    }
    return { findRelatedPreprints, relatedPreprintNote, openalexPreprintHit, crossrefPreprintHit };
  })();

  function browserFamilies(rec) {
    return (rec && rec.authors || []).map(a => {
      if (!a) return '';
      const value = typeof a === 'object' ? (a.family || displayAuthor(a)) : String(a);
      const parts = norm(value).split(' ').filter(Boolean);
      return parts.length ? parts[parts.length - 1] : '';
    }).filter(Boolean);
  }

  function browserCites(item) {
    return Math.max(Number(item.cites) || 0, Number(item.rec.crossrefCitations) || 0, Number(item.rec.popularity) || 0);
  }

  function promoteBrowserCitableVersion(ranked) {
    const top = ranked[0];
    if (!top || !top.titleOnly || top.level !== 2 || top.rec.doi) return ranked;
    const original = top.rec;
    const af = browserFamilies(original);
    if (!af.length || !Number(original.year)) return ranked;
    const matches = ranked.slice(1).filter(x => {
      const c = x.rec;
      if (!c.doi || x.level !== 2 || norm(c.title) !== norm(original.title)) return false;
      const bf = browserFamilies(c);
      if (!bf.length || bf[0] !== af[0]) return false;
      const A = new Set(af), B = new Set(bf);
      let overlap = 0;
      for (const f of A) if (B.has(f)) overlap++;
      if (overlap * 2 < Math.min(A.size, B.size)) return false;
      return Number(c.year) && Number(c.year) >= Number(original.year);
    });
    matches.sort((a, b) => publicationTier(a.rec.type) - publicationTier(b.rec.type) || browserCites(b) - browserCites(a));
    if (!matches.length) return ranked;
    const found = matches[0];
    const promoted = Object.assign({}, found, { original: top });
    ranked.splice(ranked.indexOf(found), 1);
    ranked.unshift(promoted);
    return ranked;
  }

  function browserDominance(top, rec, collisions) {
    if (!top || !top.titleOnly || !collisions.length) return false;
    const original = top.original || top;
    const domPeer = Math.max(browserCites(top), browserCites(original), ...collisions.map(browserCites), 0);
    const primary = (r) => publicationTier(r.type) === 0 || preprintIsCanonicalOriginal(r, domPeer);
    if (!primary(rec) || !primary(original.rec)) return false;
    if (!browserFamilies(rec).length) return false;
    const year = Number(original.rec.year) || 0;
    if (!year) return false;
    const cites = Math.max(browserCites(top), browserCites(original), Number(rec.citations) || 0);
    if (cites < 100) return false;
    let others = 0;
    for (const c of collisions) {
      const y = Number(c.rec.year) || 0;
      if (!y || y <= year) return false;
      others += browserCites(c);
    }
    return cites >= 10 * Math.max(1, others);
  }

  function acceptable(r) {
    if (!r) return false;
    const c = r.cmp;
    if (c.citation && c.authorOk === false && c.titleScore < 0.88) return false;
    if (c.titleScore >= 0.72) return true;
    if (c.citation && c.titleScore >= 0.5 && c.authorOk) return true;
    return false;
  }

  const getCrossref = (ctx, doi) => settle(ctx, 'Crossref', async () => {
    const d = await request('crossref', CR + '/' + encodeURIComponent(doi) + '?' + qs({ mailto: POLITE_MAILTO }), ctx.signal);
    return d && d.message ? d.message : null;
  });
  const getOpenAlex = (ctx, id) => settle(ctx, 'OpenAlex', () =>
    request('openalex', OA + '/' + id + '?' + qs({ select: OA_SELECT + ',locations', mailto: POLITE_MAILTO }), ctx.signal));

  function oaDoi(doi) {
    return 'doi:' + doi.split('/').map(encodeURIComponent).join('/');
  }

  const getPubmed = (ctx, pmid) => settle(ctx, 'PubMed', async () => {
    const d = await request('pubmed', PM + 'esummary.fcgi?' + qs({ db: 'pubmed', id: pmid, retmode: 'json', tool: 'panda_federation_citation_checker', email: POLITE_MAILTO }), ctx.signal);
    const s = d && d.result && d.result[String(pmid)];
    return s && !s.error && s.title ? s : null;
  });

  async function searchPubmed(ctx, term, max) {
    return settle(ctx, 'PubMed', async () => {
      const d = await request('pubmed', PM + 'esearch.fcgi?' + qs({ db: 'pubmed', term, retmode: 'json', retmax: String(max || 5), tool: 'panda_federation_citation_checker', email: POLITE_MAILTO }), ctx.signal);
      const ids = d && d.esearchresult && d.esearchresult.idlist || [];
      return ids.length ? ids : null;
    }) || [];
  }

  async function getPubmedMany(ctx, ids) {
    if (!ids || !ids.length) return [];
    const d = await settle(ctx, 'PubMed', () => request('pubmed', PM + 'esummary.fcgi?' + qs({ db: 'pubmed', id: ids.join(','), retmode: 'json', tool: 'panda_federation_citation_checker', email: POLITE_MAILTO }), ctx.signal));
    if (!d || !d.result) return [];
    return (d.result.uids || []).map(id => d.result[id]).filter(s => s && !s.error && s.title);
  }

  function searchQuery(p) {
    return p.rest.replace(/[“”"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
  }

  async function searchText(ctx, p, options) {
    const q = searchQuery(p);
    if (!q) return [];
    const cr = await settle(ctx, 'Crossref', async () => {
      const d = await request('crossref', CR + '?' + qs({ 'query.bibliographic': q, rows: '8', mailto: POLITE_MAILTO }), ctx.signal);
      const items = d && d.message && d.message.items || [];
      return items.length ? items : null;
    });
    let candidates = (cr || []).filter(m => !['component','peer-review','grant'].includes(m.type)).map(fromCrossref);
    let ranked = rankCandidates(p, candidates);

    // Always compare both sources: an exact-title Crossref result may be a later re-post.
    {
      const st = structure(p, null);
      const oq = (st.title || q).slice(0, 300);
      const oa = await settle(ctx, 'OpenAlex', async () => {
        const d = await request('openalex', OA + '?' + qs({ search: oq, 'per-page': '10', select: OA_SELECT + ',locations', mailto: POLITE_MAILTO }), ctx.signal);
        return d && d.results && d.results.length ? d.results : null;
      });
      candidates = candidates.concat((oa || []).map(fromOpenAlex));
      const cited = await settle(ctx, 'OpenAlex', async () => {
        const d = await request('openalex', OA + '?' + qs({ search: oq, sort: 'cited_by_count:desc', 'per-page': '100', select: OA_SELECT, mailto: POLITE_MAILTO }), ctx.signal);
        return d && d.results && d.results.length ? d.results : null;
      });
      candidates = candidates.concat((cited || []).map(fromOpenAlex));
      ranked = rankCandidates(p, candidates);
    }

    const best = ranked[0];
    const weak = !best || !acceptable(best) || (ctx.sources.Crossref === 'unavailable' && best.cmp.issues.length > 0);
    if (weak && options.pubmed !== false) {
      const st = structure(p, null);
      const term = (st.title || q).replace(/[\[\]()]/g, ' ').slice(0, 300);
      const ids = await searchPubmed(ctx, term, 5);
      const many = await getPubmedMany(ctx, ids || []);
      candidates = candidates.concat(many.map(fromPubmed));
      ranked = rankCandidates(p, candidates);
    }
    return ranked;
  }

  function noticeKind(type) {
    const t = String(type || '').toLowerCase().replace(/[_\s]+/g, '-');
    if (/retract|withdraw|removal|removed/.test(t)) return 'retraction';
    if (/concern/.test(t)) return 'concern';
    if (/correct|errat|corrig|amend/.test(t)) return 'correction';
    if (/reinstat/.test(t)) return 'reinstatement';
    return 'update';
  }

  function dateString(d) {
    if (!d) return '';
    if (d['date-parts'] && d['date-parts'][0]) {
      return d['date-parts'][0].filter(Boolean).map((v, i) => i ? String(v).padStart(2, '0') : String(v)).join('-');
    }
    return '';
  }

  async function enrich(ctx, base, options, preloaded) {
    const pre = preloaded || {};
    let doi = base.doi || '';
    let pmid = base.pmid || '';
    let cr = pre.cr || null;
    let oa = pre.oa || null;
    let pm = pre.pm || null;

    const jobs = [];
    if (doi && !('cr' in pre)) {
      if (base.raw && normDoi(base.raw.DOI) === normDoi(doi)) cr = base.raw;
      else jobs.push(getCrossref(ctx, doi).then(v => { cr = v; }));
    }
    if (!('oa' in pre)) {
      if (doi) jobs.push(getOpenAlex(ctx, oaDoi(doi)).then(v => { oa = v; }));
      else if (pmid) jobs.push(getOpenAlex(ctx, 'pmid:' + encodeURIComponent(pmid)).then(v => { oa = v; }));
    }
    await Promise.all(jobs);

    const o = fromOpenAlex(oa);
    if (!doi && o && o.doi) {
      doi = o.doi;
      if (!cr) cr = await getCrossref(ctx, doi);
    }
    if (!pmid && o && o.pmid) pmid = o.pmid;

    let pmXml = null;
    const checkPm = options.pubmed !== false || !!base.pmid;
    if (checkPm) {
      if (!pm && pmid) pm = await getPubmed(ctx, pmid);
      if (!pm && !pmid && doi) {
        const ids = await searchPubmed(ctx, '"' + doi.replace(/"/g, '') + '"[doi]', 3);
        if (ids && ids.length) {
          const many = await getPubmedMany(ctx, ids);
          const match = many.find(s => {
            const f = fromPubmed(s);
            return f && normDoi(f.doi) === normDoi(doi);
          });
          if (match) { pm = match; pmid = String(match.uid); }
        }
      }
      if (pm) {
        pmXml = await settle(ctx, 'PubMed', () => request('pubmed', PM + 'efetch.fcgi?' + qs({ db: 'pubmed', id: pmid, retmode: 'xml', tool: 'panda_federation_citation_checker', email: POLITE_MAILTO }), ctx.signal, 'xml'));
      }
    }

    let updates = [];
    // Full Crossref records carry incoming updates in updated-by. Use the
    // slower reverse-search endpoint only when that record is unavailable.
    if (doi && !cr) {
      updates = await settle(ctx, 'Crossref', async () => {
        const d = await request('crossref', CR + '?' + qs({ filter: 'updates:' + doi, rows: '20', select: 'DOI,title,update-to', mailto: POLITE_MAILTO }), ctx.signal);
        return d && d.message && d.message.items && d.message.items.length ? d.message.items : null;
      }) || [];
    }

    const c = fromCrossref(cr);
    const pmr = fromPubmed(pm);
    const rec = merge([c, o, pmr, base]);
    if (!rec) return null;
    rec.doi = rec.doi || doi;
    rec.pmid = pmid || rec.pmid || '';

    // Use PubMed XML for structured author names when Crossref is unavailable.
    if (pmXml) {
      const article = pmXml.querySelector('PubmedArticle > MedlineCitation > Article, PubmedBookArticle > BookDocument');
      if (article) {
        const authors = [...article.querySelectorAll(':scope > AuthorList > Author')].map(a => ({
          family: textOf(a, 'LastName'),
          given: textOf(a, 'ForeName') || textOf(a, 'Initials'),
          name: textOf(a, 'CollectiveName')
        })).filter(a => a.family || a.name);
        if (!c && authors.length) rec.authors = authors;
      }
    }

    const notices = [];
    function addNotice(n) {
      const key = [n.kind, normDoi(n.doi || ''), n.pmid || ''].join('|');
      const existing = notices.find(x =>
        (n.doi && x.doi && normDoi(x.doi) === normDoi(n.doi) && x.kind === n.kind) ||
        (n.pmid && x.pmid && x.pmid === n.pmid && x.kind === n.kind) ||
        ([x.kind, normDoi(x.doi || ''), x.pmid || ''].join('|') === key));
      if (existing) {
        if (!existing.sources.includes(n.source)) existing.sources.push(n.source);
        if (!existing.date && n.date) existing.date = n.date;
        if (!existing.pmid && n.pmid) existing.pmid = n.pmid;
        return;
      }
      notices.push({ kind: n.kind, label: n.label, date: n.date || '', doi: n.doi || '', pmid: n.pmid || '', sources: [n.source] });
    }

    if (cr) {
      for (const u of cr['updated-by'] || []) {
        addNotice({ kind: noticeKind(u.type || u.label), label: decode(u.label || u.type || 'Update'), date: dateString(u.updated), doi: u.DOI || '', source: 'Crossref' + (u.source === 'retraction-watch' ? ' / Retraction Watch' : '') });
      }
      // Some records expose incoming updates through update-to entries that
      // point to the same DOI. Normally update-to describes a notice itself.
      for (const u of cr['update-to'] || []) {
        const same = normDoi(u.DOI) === normDoi(cr.DOI);
        addNotice({
          kind: noticeKind(u.type || u.label),
          label: same ? decode(u.label || u.type || 'Update') : 'This record is itself a ' + decode(u.label || u.type || 'publication notice').toLowerCase() + ' notice',
          date: dateString(u.updated),
          doi: same ? '' : (u.DOI || ''),
          source: 'Crossref'
        });
      }
      const rel = cr.relation || {};
      for (const [key, kind, label] of [
        ['retraction','retraction','Retraction'],
        ['is-retracted-by','retraction','Retraction'],
        ['is-corrected-by','correction','Correction'],
        ['is-withdrawn-by','retraction','Withdrawal']
      ]) {
        for (const u of rel[key] || []) {
          addNotice({ kind, label, doi: u['id-type'] === 'doi' ? u.id : '', source: 'Crossref' });
        }
      }
    }
    for (const item of updates) {
      for (const u of item['update-to'] || []) {
        if (normDoi(u.DOI) === normDoi(doi)) {
          addNotice({ kind: noticeKind(u.type || u.label), label: decode(u.label || u.type || 'Update'), date: dateString(u.updated), doi: item.DOI || '', source: 'Crossref' + (u.source === 'retraction-watch' ? ' / Retraction Watch' : '') });
        }
      }
    }
    if (oa && oa.is_retracted) {
      if (!notices.some(n => n.kind === 'retraction')) addNotice({ kind: 'retraction', label: 'Marked as retracted', source: 'OpenAlex' });
      else {
        const n = notices.find(x => x.kind === 'retraction');
        if (!n.sources.includes('OpenAlex')) n.sources.push('OpenAlex');
      }
    }
    if (pm) {
      const types = pm.pubtype || [];
      if (types.includes('Retracted Publication')) {
        const n = notices.find(x => x.kind === 'retraction');
        if (n) { if (!n.sources.includes('PubMed')) n.sources.push('PubMed'); }
        else addNotice({ kind: 'retraction', label: 'Retracted Publication', source: 'PubMed' });
      }
      if (types.includes('Retraction of Publication') && !notices.length) {
        addNotice({ kind: 'retraction', label: 'This record is itself a retraction notice', source: 'PubMed' });
      }
    }
    if (pmXml) {
      const list = pmXml.querySelector('PubmedArticle > MedlineCitation > CommentsCorrectionsList, PubmedBookArticle > BookDocument > CommentsCorrectionsList');
      if (list) {
        for (const cc of list.querySelectorAll('CommentsCorrections')) {
          const type = cc.getAttribute('RefType');
          const map = {
            RetractionIn: ['retraction','Retraction'],
            PartialRetractionIn: ['retraction','Partial retraction'],
            ErratumIn: ['correction','Erratum'],
            CorrectedAndRepublishedIn: ['correction','Corrected and republished'],
            ExpressionOfConcernIn: ['concern','Expression of concern'],
            RepublishedIn: null
          };
          const info = map[type];
          if (!info) continue;
          const ref = textOf(cc, 'RefSource');
          const dm = ref.match(/\b10\.\d{4,9}\/[^\s]+/);
          addNotice({ kind: info[0], label: info[1], doi: dm ? trimDoi(dm[0]) : '', pmid: textOf(cc, 'PMID'), source: 'PubMed' });
        }
      }
    }
    for (const r of [c, o, pmr]) {
      if (r && /^(?:\[)?(?:retracted|withdrawn)\b/i.test(r.rawTitle || '')) {
        if (!notices.some(n => n.kind === 'retraction')) addNotice({ kind: 'retraction', label: 'Title marked as retracted', source: 'Publication title' });
      }
    }

    rec.citations = oa && typeof oa.cited_by_count === 'number' ? oa.cited_by_count : null;
    rec.openAlexId = oa && oa.id || '';
    rec.openAccess = oa && oa.open_access ? {
      isOpen: !!oa.open_access.is_oa,
      status: oa.open_access.oa_status || '',
      url: safeUrl((oa.best_oa_location && (oa.best_oa_location.pdf_url || oa.best_oa_location.landing_page_url)) || oa.open_access.oa_url || '')
    } : null;
    return { rec, notices, cr, oa };
  }

  function textOf(el, tag) {
    for (const c of el.children) if (c.tagName === tag) return decode(c.textContent);
    return '';
  }

  function initials(given) {
    if (!given) return '';
    return given.trim().split(/\s+/).map(part => {
      if (/^[A-Z]{2,3}$/.test(part)) return part.split('').map(x => x + '.').join(' ');
      return part.split('-').map(x => {
        const ch = Array.from(x.replace(/^[^\p{L}]+/u, ''))[0];
        return ch ? ch.toUpperCase() + '.' : '';
      }).filter(Boolean).join('-');
    }).filter(Boolean).join(' ');
  }

  function apaAuthor(a) {
    if (a.name && !a.family) return a.name;
    if (!a.family) return a.given || '';
    return a.family + (a.given ? ', ' + initials(a.given) : '');
  }
  function endPunct(s) {
    s = String(s || '').trim();
    return !s ? '' : /[.!?]$/.test(s) ? s : s + '.';
  }

  function makeApa(r) {
    const a = (r.authors || []).map(apaAuthor).filter(Boolean);
    let authors = '';
    if (a.length === 1) authors = a[0];
    else if (a.length === 2) authors = a[0] + ', & ' + a[1];
    else if (a.length > 2 && a.length <= 20) authors = a.slice(0, -1).join(', ') + ', & ' + a[a.length - 1];
    else if (a.length > 20) authors = a.slice(0, 19).join(', ') + ', . . . ' + a[a.length - 1];
    if (a.length === 2 && r.authors[0].name && !r.authors[0].family) authors = a[0] + ' & ' + a[1];

    const parts = [];
    if (authors) parts.push(endPunct(authors));
    parts.push('(' + (r.year || 'n.d.') + ').');
    parts.push(endPunct(r.title || 'Untitled'));
    if (r.type === 'book' || r.type === 'monograph' || r.type === 'edited-book') {
      if (r.publisher) parts.push(endPunct(r.publisher));
    } else if (r.type === 'posted-content') {
      parts.push(endPunct(r.venue || r.publisher || 'Preprint'));
    } else {
      let source = r.venue || r.publisher || '';
      if (r.type === 'book-chapter' && r.venue) {
        source = 'In ' + r.venue + (r.pages ? ' (pp. ' + r.pages.replace(/-/g, '–') + ')' : '');
        if (r.publisher) source += '. ' + r.publisher;
      } else {
        if (r.volume) source += (source ? ', ' : '') + r.volume;
        if (r.issue) source += '(' + r.issue + ')';
        if (r.pages) source += (source ? ', ' : '') + r.pages.replace(/\s*-\s*/g, '–');
      }
      if (source) parts.push(endPunct(source));
    }
    if (r.doi) parts.push('https://doi.org/' + r.doi);
    else if (r.pmid) parts.push('https://pubmed.ncbi.nlm.nih.gov/' + r.pmid + '/');
    return parts.join(' ');
  }

  function bibEscape(s) {
    return String(s == null ? '' : s)
      .replace(/\\/g, '\\textbackslash{}')
      .replace(/([&%$#_{}])/g, '\\$1')
      .replace(/~/g, '\\textasciitilde{}')
      .replace(/\^/g, '\\textasciicircum{}');
  }

  function makeBibtex(r) {
    const types = {
      'journal-article': 'article',
      'proceedings-article': 'inproceedings',
      'book': 'book',
      'monograph': 'book',
      'edited-book': 'book',
      'book-chapter': 'incollection',
      'dissertation': 'phdthesis',
      'report': 'techreport'
    };
    const type = types[r.type] || 'misc';
    const authorKey = norm(r.authors && r.authors[0] ? authorFamily(r.authors[0]) : 'unknown').replace(/\s+/g, '') || 'unknown';
    const word = tokens(r.title).find(t => !STOP.has(t)) || 'paper';
    const key = (authorKey + (r.year || '') + word).replace(/[^\p{L}\p{N}]/gu, '');
    const fields = [];
    const add = (k, v, raw) => { if (v !== '' && v != null) fields.push('  ' + k + ' = {' + (raw ? String(v) : bibEscape(v)) + '}'); };
    add('title', r.title ? '{' + bibEscape(r.title) + '}' : '', true);
    add('author', (r.authors || []).map(a => a.family ? bibEscape(a.family) + (a.given ? ', ' + bibEscape(a.given) : '') : '{' + bibEscape(a.name || a.given) + '}').join(' and '), true);
    if (type === 'article') add('journal', r.venue);
    else if (type === 'inproceedings' || type === 'incollection') add('booktitle', r.venue);
    else if (r.venue) add('howpublished', r.venue);
    add('year', r.year);
    add('volume', r.volume);
    add('number', r.issue);
    add('pages', r.pages ? String(r.pages).replace(/\s*[–—-]+\s*/g, '--') : '');
    if (type !== 'article') add('publisher', r.publisher);
    add('doi', r.doi, true);
    add('pmid', r.pmid, true);
    add('url', r.doi ? 'https://doi.org/' + r.doi : r.pmid ? 'https://pubmed.ncbi.nlm.nih.gov/' + r.pmid + '/' : '', true);
    return '@' + type + '{' + key + ',\n' + fields.join(',\n') + '\n}';
  }

  function resultLabel(r) {
    if (r.retracted) return 'Retracted — Do Not Cite';
    if (r.status === 'notice') {
      if ((r.notices || []).some(n => n.kind === 'concern')) return 'Expression of Concern';
      return 'Publication Notice — Review';
    }
    return LABELS[r.status];
  }

  function addDecision(r) {
    const metadata = r.paper ? ((r.issues || []).length ? 'mismatch' : 'verified') : r.status;
    let verdict;
    if (r.retracted) verdict = 'retracted';
    else if (r.status === 'notice') {
      if ((r.notices || []).some(n => n.kind === 'concern')) verdict = 'expression-of-concern';
      else if ((r.issues || []).length) verdict = 'title-mismatch';
      else verdict = 'needs-review';
    } else verdict = ({ verified: 'verified', mismatch: 'title-mismatch', notfound: 'not-found', incomplete: 'could-not-check', error: 'error' })[r.status] || 'could-not-check';
    const safeToCite = r.status === 'verified' && !r.retracted && !(r.issues || []).length && !(r.notices || []).length && !(r.warnings || []).length;
    if (r.retracted) {
      if (r.apa) r.apa = '[RETRACTED - do not cite as supporting evidence] ' + r.apa;
      if (r.bibtex) r.bibtex = '% [RETRACTED - do not cite as supporting evidence]\n' + r.bibtex;
    }
    return { verdict, safeToCite, metadataVerdict: metadata, ...r };
  }

  async function checkOne(raw, options, signal) {
    return addDecision(await checkOneRaw(raw, options, signal));
  }

  async function checkOneRaw(raw, options, signal) {
    options = options || {};
    const p = parseInput(raw);
    const ctx = { signal, sources: {}, warnings: [], failed: false };
    let base = null;
    let preloaded = {};
    const identifierIssues = [];
    let alternatives = [];

    if (p.pmid) {
      const pm = await getPubmed(ctx, p.pmid);
      if (pm) {
        base = fromPubmed(pm);
        preloaded.pm = pm;
        if (p.doi && base.doi && normDoi(p.doi) !== normDoi(base.doi)) {
          identifierIssues.push('The DOI and PMID in this citation identify different papers. PubMed links this PMID to DOI ' + base.doi + '.');
        }
        if (!base.doi && p.doi) base.doi = p.doi;
      } else {
        identifierIssues.push('PMID ' + p.pmid + (ctx.sources.PubMed === 'unavailable' ? ' could not be checked because PubMed was unavailable.' : ' was not found in PubMed.'));
      }
    }

    if (!base && p.doi) {
      const [cr, oa] = await Promise.all([
        getCrossref(ctx, p.doi),
        getOpenAlex(ctx, oaDoi(p.doi))
      ]);
      preloaded = { cr, oa };
      base = merge([fromCrossref(cr), fromOpenAlex(oa)]);
      if (base) {
        base.doi = base.doi || p.doi;
      } else if (options.pubmed !== false) {
        const ids = await searchPubmed(ctx, '"' + p.doi.replace(/"/g, '') + '"[doi]', 3);
        const many = await getPubmedMany(ctx, ids || []);
        const match = many.find(s => normDoi((fromPubmed(s) || {}).doi) === normDoi(p.doi));
        if (match) { base = fromPubmed(match); preloaded = { pm: match }; }
      }
      if (!base) identifierIssues.push('DOI ' + p.doi + ' could not be resolved in the available databases.');
    }

    const hadIdentifier = !!(p.doi || p.pmid);
    let titleRanked = [];
    if (!base && p.rest) {
      const ranked = await searchText(ctx, p, options);
      titleRanked = ranked;
      alternatives = ranked.slice(0, 3);
      if (ranked.length && acceptable(ranked[0])) {
        base = ranked[0].rec;
        preloaded = {};
        if (hadIdentifier) identifierIssues.push('The paper below was found by searching the remaining citation text. Verify its identifier before using it.');
      }
    }

    if (!base) {
      const failed = ctx.failed;
      return {
        input: p.original,
        status: failed ? 'error' : 'notfound',
        issues: identifierIssues.concat(failed
          ? ['One or more databases could not be reached. This result is inconclusive; retry the check.']
          : ['No sufficiently close publication was found. Check the spelling, search by DOI, or confirm that the reference exists.']),
        notices: [],
        paper: null,
        suggestions: alternatives.filter(a => a.cmp.titleScore >= 0.3).map(a => ({
          title: a.rec.title, year: a.rec.year, doi: a.rec.doi || '', authors: shortAuthors(a.rec.authors)
        })),
        sources: ctx.sources,
        warnings: ctx.warnings,
        checkedAt: new Date().toISOString()
      };
    }

    const enriched = await enrich(ctx, base, options, preloaded);
    const rec = enriched.rec;
    const cmp = compare(p, rec);
    const issues = [...new Set(identifierIssues.concat(cmp.issues))];
    const infoNotes = [];
    let sameTitleWorks = [];
    let titleCollisionResolved = null;
    let originalPublication = null;
    const promotedOriginal = !hadIdentifier && titleRanked.length && titleRanked[0].rec === base ? titleRanked[0].original : null;
    if (promotedOriginal) {
      const o = promotedOriginal.rec;
      originalPublication = { title: o.title, year: o.year || null, venue: o.venue || '', openAlexId: o.originalOpenAlexId || '' };
      infoNotes.push('This work was first published in ' + o.year + ' in a record without a DOI. The citable result is the ' + (rec.year || 'later') + ' version by the same authors, DOI ' + rec.doi + '.');
      if (o.markedRetracted && !enriched.notices.some(n => n.kind === 'retraction')) {
        enriched.notices.push({ kind: 'retraction', label: 'Original publication marked as retracted', date: '', doi: '', pmid: '', sources: ['OpenAlex'] });
      }
    }
    if (!hadIdentifier && titleRanked.length && base) {
      const target = norm(p.rest || '');
      const chosen = new Set(browserFamilies(rec));
      const collisions = titleRanked.filter(item => {
        const c = item.rec;
        if (!c || !c.title || norm(c.title) !== target) return false;
        if (c === rec) return false;
        if (c.doi && rec.doi && normDoi(c.doi) === normDoi(rec.doi)) return false;
        const fams = browserFamilies(c);
        if (!chosen.size || !fams.length) return false;
        for (const f of fams) if (chosen.has(f)) return false;
        return true;
      });
      if (collisions.length) {
        sameTitleWorks = collisions.slice(0, 5).map(item => ({
          doi: item.rec.doi || '', title: item.rec.title, year: item.rec.year || null,
          authors: shortAuthors(item.rec.authors), citedByCount: browserCites(item)
        }));
        titleCollisionResolved = browserDominance(titleRanked[0], rec, collisions) &&
          !ctx.failed && !(ctx.warnings && ctx.warnings.length);
        if (titleCollisionResolved) {
          infoNotes.push('Other later works share this title, but this result is the earliest and by far the most cited.');
          if (prefixVariantTitle(p.rest, rec.title)) {
            const titleIssue = 'Title differs. Recorded title: “' + rec.title + '”.';
            const idx = issues.indexOf(titleIssue);
            if (idx >= 0) issues.splice(idx, 1);
            infoNotes.push('The indexed title “' + rec.title + '” is a close variant of the supplied title.');
          }
        } else {
          issues.push('Other works share this title. Confirm the author and year before citing.');
        }
      }
    }
    let relatedPreprints = [];
    const titleRejected = issues.some(issue => /title (?:differs|mismatch)|different title/i.test(String(issue)));
    if (!titleRejected) {
      const asHit = r => r ? ({
        doi: r.doi || null,
        title: r.mainTitle || r.title || null,
        year: r.year || null,
        type: r.type || null,
        authors: browserFamilies(r),
        openalex_id: r.originalOpenAlexId || r.openAlexId || null,
        is_retracted: Boolean(r.markedRetracted)
      }) : null;
      const oaData = [enriched.oa, base.versionData, ...titleRanked.map(item => item.rec && item.rec.versionData)].filter(Boolean);
      const crData = [enriched.cr, base.raw, ...titleRanked.map(item => item.rec && item.rec.raw)].filter(Boolean);
      const bestHit = asHit(rec);
      // Use the selected record itself so a DOI-less record still matches its OpenAlex data.
      relatedPreprints = browserPreprints.findRelatedPreprints(
        bestHit,
        [base, promotedOriginal && promotedOriginal.rec, ...titleRanked.map(item => item.rec)].filter(Boolean).map(asHit),
        oaData,
        crData
      );
      if (relatedPreprints.length) infoNotes.push(browserPreprints.relatedPreprintNote(relatedPreprints, rec.year));
    }

    const notices = enriched.notices;
    const retracted = notices.some(n => n.kind === 'retraction');
    let status = issues.length ? 'mismatch' : 'verified';
    if (notices.length) status = 'notice';
    if (!issues.length && !notices.length && (ctx.failed || ctx.warnings.length)) status = 'incomplete';

    const paper = {
      title: rec.title,
      authors: rec.authors.map(displayAuthor),
      venue: rec.venue || '',
      publisher: rec.publisher || '',
      year: rec.year || null,
      years: rec.years || [],
      volume: rec.volume || '',
      issue: rec.issue || '',
      pages: rec.pages || '',
      type: rec.type || '',
      doi: rec.doi || '',
      doiUrl: doiUrl(rec.doi),
      pmid: rec.pmid || '',
      pubmedUrl: rec.pmid ? 'https://pubmed.ncbi.nlm.nih.gov/' + encodeURIComponent(rec.pmid) + '/' : '',
      openAlexUrl: safeUrl(rec.openAlexId),
      citedByOpenAlex: rec.citations,
      citedByCrossref: rec.crossrefCitations == null ? null : rec.crossrefCitations,
      openAccess: rec.openAccess
    };
    return {
      input: p.original,
      status,
      retracted,
      issues,
      infoNotes,
      ...(sameTitleWorks.length ? { sameTitleWorks, titleCollisionResolved } : {}),
      ...(originalPublication ? { originalPublication } : {}),
      ...(relatedPreprints.length ? { relatedPreprints } : {}),
      notices,
      match: {
        method: hadIdentifier && !identifierIssues.length ? (p.pmid ? 'PMID' : 'DOI') : 'title search',
        titleSimilarity: Math.round(cmp.titleScore * 100)
      },
      paper,
      apa: makeApa(rec),
      bibtex: makeBibtex(rec),
      sources: ctx.sources,
      warnings: ctx.warnings,
      checkedAt: new Date().toISOString()
    };
  }

  const PRESETS = {
    landmark: { mode: 'single', text: '10.1038/nature14539' },
    retracted: { mode: 'single', text: '10.1016/S0140-6736(97)11096-0' },
    pmid: { mode: 'single', text: 'PMID: 26017442' },
    mixed: {
      mode: 'batch',
      text: [
        'LeCun, Y., Bengio, Y., & Hinton, G. (2015). Deep learning. Nature, 521, 436–444.',
        'Wakefield, A. J., et al. (1998). Ileal-lymphoid-nodular hyperplasia, non-specific colitis, and pervasive developmental disorder in children. The Lancet, 351, 637–641.',
        '[FABRICATED EXAMPLE] Zorblax, Q. (2024). Quantum banana teleportation through imaginary libraries of the moon. Journal of Fictional Studies, 12, 1–10.'
      ].join('\n')
    }
  };

  if (typeof document === 'undefined') return;
  const $ = id => document.getElementById(id);
  if (!$('cc-form')) return;

  let mode = 'single';
  let results = [];
  let filter = 'all';
  let controller = null;
  let running = false;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = String(text);
    return n;
  }
  function link(text, url, cls) {
    const safe = safeUrl(url);
    if (!safe) return el('span', cls, text);
    const a = el('a', cls, text);
    a.href = safe;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }

  function setMode(next, transfer) {
    const single = $('cc-single'), batch = $('cc-batch');
    if (transfer && next !== mode) {
      if (next === 'batch' && single.value.trim()) batch.value = single.value.trim();
      if (next === 'single' && batch.value.trim()) {
        const lines = batch.value.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
        if (lines.length === 1) single.value = lines[0];
      }
    }
    mode = next;
    for (const m of ['single','batch']) {
      const active = m === mode;
      const tab = $('cc-tab-' + m);
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      $('cc-panel-' + m).hidden = !active;
    }
    $('cc-submit').textContent = mode === 'batch' ? 'Check bibliography' : 'Check citation';
  }

  function setStatus(text, error) {
    const s = $('cc-status');
    s.textContent = text;
    s.classList.toggle('cc-error-text', !!error);
  }

  async function copyText(text, button) {
    const old = button.textContent;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = el('textarea', 'cc-copy-buffer');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        if (!ok) throw new Error('Copy failed');
      }
      button.textContent = 'Copied!';
    } catch (e) {
      button.textContent = 'Copy failed — select text below';
      const details = button.closest('.cc-result') && button.closest('.cc-result').querySelector('details.cc-citations');
      if (details) details.open = true;
    }
    setTimeout(() => { button.textContent = old; }, 1800);
  }

  function copyButton(label, text) {
    const b = el('button', 'cc-secondary cc-small', label);
    b.type = 'button';
    b.addEventListener('click', () => copyText(text, b));
    return b;
  }

  function meta(list, label, value) {
    const d = el('div');
    d.appendChild(el('dt', '', label));
    const dd = el('dd');
    if (value instanceof Node) dd.appendChild(value);
    else dd.textContent = value == null || value === '' ? 'Not available' : String(value);
    d.appendChild(dd);
    list.appendChild(d);
  }

  function renderResult(r, index) {
    const card = el('article', 'cc-result cc-' + r.status);
    const head = el('div', 'cc-result-head');
    head.appendChild(el('span', 'cc-index', '#' + (index + 1)));
    head.appendChild(el('span', 'cc-badge cc-badge-' + r.status, resultLabel(r)));
    if (r.status === 'notice') {
      if (!r.retracted) head.appendChild(el('span', 'cc-badge cc-badge-mismatch',
        [...new Set(r.notices.map(n => n.kind === 'correction' ? 'Correction' : n.kind === 'concern' ? 'Expression of concern' : 'Publication update'))].join(', ')));
      if (r.issues.length) head.appendChild(el('span', 'cc-badge cc-badge-mismatch', 'Citation mismatch'));
    }
    if (r.warnings && r.warnings.length) head.appendChild(el('span', 'cc-badge cc-badge-neutral', 'Some sources unavailable'));
    card.appendChild(head);
    card.appendChild(el('p', 'cc-input-echo', 'Your input: ' + r.input));

    if (r.paper) {
      const p = r.paper;
      const h = el('h3', 'cc-paper-title');
      if (p.doiUrl || p.pubmedUrl || p.openAlexUrl) h.appendChild(link(p.title || 'Untitled', p.doiUrl || p.pubmedUrl || p.openAlexUrl));
      else h.textContent = p.title || 'Untitled';
      card.appendChild(h);

      const authorText = p.authors.length > 8
        ? p.authors.slice(0, 8).join(', ') + ', and ' + (p.authors.length - 8) + ' more'
        : p.authors.join(', ');
      card.appendChild(el('p', 'cc-authors', authorText || 'Authors not listed'));
      if (p.authors.length > 8) {
        const det = el('details', 'cc-details');
        det.appendChild(el('summary', '', 'Show all ' + p.authors.length + ' authors'));
        det.appendChild(el('p', '', p.authors.join(', ')));
        card.appendChild(det);
      }

      const dl = el('dl', 'cc-meta');
      meta(dl, 'Journal / venue', p.venue || p.publisher);
      meta(dl, 'Year', p.year);
      meta(dl, 'DOI', p.doi ? link(p.doi, p.doiUrl) : 'Not available');
      meta(dl, 'Citations (OpenAlex)', p.citedByOpenAlex == null ? 'Not available' : p.citedByOpenAlex.toLocaleString('en-US'));
      let access;
      if (p.openAccess && p.openAccess.isOpen) {
        const label = 'Open access' + (p.openAccess.status ? ' · ' + p.openAccess.status : '');
        access = p.openAccess.url ? link(label, p.openAccess.url, 'cc-badge cc-badge-verified') : el('span', 'cc-badge cc-badge-verified', label);
      } else if (p.openAccess) access = 'No open-access copy listed';
      else access = 'Not available';
      meta(dl, 'Access', access);
      if (p.pmid) meta(dl, 'PubMed', link('PMID ' + p.pmid, p.pubmedUrl));
      card.appendChild(dl);
    }

    if (r.notices && r.notices.length) {
      const box = el('div', 'cc-notices');
      box.appendChild(el('strong', '', r.retracted ? 'Retraction information' : 'Publication notices'));
      const ul = el('ul');
      for (const n of r.notices) {
        const li = el('li');
        const label = n.label + (n.date ? ' (' + n.date + ')' : '');
        if (n.doi) li.appendChild(link(label, doiUrl(n.doi)));
        else if (n.pmid) li.appendChild(link(label, 'https://pubmed.ncbi.nlm.nih.gov/' + encodeURIComponent(n.pmid) + '/'));
        else li.appendChild(document.createTextNode(label));
        li.appendChild(document.createTextNode(' — ' + n.sources.join(', ')));
        ul.appendChild(li);
      }
      box.appendChild(ul);
      card.appendChild(box);
    }

    if (r.issues && r.issues.length) {
      const ul = el('ul', 'cc-issues');
      for (const issue of r.issues) ul.appendChild(el('li', '', issue));
      card.appendChild(ul);
    } else if (r.status === 'verified') {
      card.appendChild(el('p', 'cc-ok-text', r.match.method === 'title search'
        ? 'High-confidence match based on the title and any author or year information you provided. No retraction or publication notice was found in the sources checked.'
        : 'Matched by ' + r.match.method + '. No retraction or publication notice was found in the sources checked.'));
    }

    if (r.infoNotes && r.infoNotes.length) {
      for (const note of r.infoNotes) card.appendChild(el('p', 'cc-info-note', note));
    }
    if (r.sameTitleWorks && r.sameTitleWorks.length) {
      const det = el('details', 'cc-details');
      det.appendChild(el('summary', '', 'Other works with the same title'));
      const ul = el('ul');
      for (const w of r.sameTitleWorks) {
        const li = el('li');
        const label = w.title + (w.year ? ' (' + w.year + ')' : '');
        li.appendChild(w.doi ? link(label, doiUrl(w.doi)) : document.createTextNode(label));
        li.appendChild(document.createTextNode(' — ' + w.authors));
        ul.appendChild(li);
      }
      det.appendChild(ul);
      card.appendChild(det);
    }

    if (r.suggestions && r.suggestions.length) {
      const det = el('details', 'cc-details');
      det.appendChild(el('summary', '', 'Unconfirmed search suggestions'));
      const ul = el('ul');
      for (const s of r.suggestions) {
        const li = el('li');
        const label = s.title + (s.year ? ' (' + s.year + ')' : '');
        li.appendChild(s.doi ? link(label, doiUrl(s.doi)) : document.createTextNode(label));
        if (s.authors) li.appendChild(document.createTextNode(' — ' + s.authors));
        ul.appendChild(li);
      }
      det.appendChild(ul);
      card.appendChild(det);
    }

    if (r.warnings && r.warnings.length) {
      card.appendChild(el('p', 'cc-warning', 'Incomplete source check: ' + r.warnings.join('; ') + '. Available data is shown; recheck later for full coverage.'));
    }

    if (r.paper) {
      const actions = el('div', 'cc-actions');
      actions.appendChild(copyButton('Copy APA', r.apa));
      actions.appendChild(copyButton('Copy BibTeX', r.bibtex));
      if (r.paper.openAlexUrl) actions.appendChild(link('View in OpenAlex', r.paper.openAlexUrl, 'cc-secondary cc-small'));
      card.appendChild(actions);
      const det = el('details', 'cc-details cc-citations');
      det.appendChild(el('summary', '', 'View formatted citations'));
      det.appendChild(el('p', 'cc-label', 'APA 7'));
      det.appendChild(el('pre', 'cc-code', r.apa));
      det.appendChild(el('p', 'cc-label', 'BibTeX'));
      det.appendChild(el('pre', 'cc-code', r.bibtex));
      card.appendChild(det);
    }
    const sourceText = Object.entries(r.sources || {}).map(([k, v]) => k + ': ' + v).join(' · ');
    if (sourceText) card.appendChild(el('p', 'cc-sources', sourceText));
    return card;
  }

  function visibleResults() {
    return results.map((r, i) => ({ r, i })).filter(x => x.r && (filter === 'all' || x.r.status === filter || (filter === 'mismatch' && (x.r.status === 'notice' || x.r.status === 'incomplete') && x.r.issues.length > 0)));
  }

  function render() {
    const done = results.filter(Boolean);
    $('cc-results').hidden = results.length === 0;
    const counts = { all: done.length, verified: 0, notice: 0, mismatch: 0, notfound: 0, incomplete: 0, error: 0 };
    for (const r of done) {
      counts[r.status]++;
      if (r.status === 'notice' && r.issues.length) counts.mismatch++;
    }
    document.querySelectorAll('[data-cc-filter]').forEach(b => {
      const f = b.dataset.ccFilter;
      b.querySelector('.cc-count').textContent = String(counts[f] || 0);
      b.classList.toggle('active', f === filter);
      b.setAttribute('aria-pressed', String(f === filter));
      if (f === 'error' || f === 'incomplete') b.hidden = counts[f] === 0 && filter !== f;
    });
    const list = $('cc-list');
    const frag = document.createDocumentFragment();
    const vis = visibleResults();
    for (const x of vis) frag.appendChild(renderResult(x.r, x.i));
    if (!vis.length && done.length) frag.appendChild(el('p', 'cc-muted', 'No results match this filter.'));
    list.replaceChildren(frag);
    $('cc-export-csv').disabled = !vis.length || running;
    $('cc-export-json').disabled = !vis.length || running;
    $('cc-copy-bib').disabled = !vis.some(x => x.r.bibtex) || running;
  }

  function csvCell(v) {
    let s = v == null ? '' : String(v);
    if (/^[\s]*[=+\-@]/.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function download(name, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = el('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportData(type) {
    const rows = visibleResults().map(x => x.r);
    if (!rows.length) return;
    const stamp = new Date().toISOString().slice(0, 10);
    if (type === 'json') {
      download('citation-check-' + stamp + '.json', JSON.stringify({ exportedAt: new Date().toISOString(), filter, results: rows }, null, 2), 'application/json;charset=utf-8');
      return;
    }
    const headers = ['Input','Status','Retracted','Safe to cite','Issues','Notices','Title','Authors','Venue','Year','DOI','PMID','OpenAlex citations','Open access','Open access URL','APA','BibTeX','Warnings','Checked at'];
    const data = rows.map(r => {
      const p = r.paper || {};
      return [
        r.input, resultLabel(r), r.paper ? (r.retracted ? 'yes' : 'no') : '', r.safeToCite ? 'yes' : 'no',
        (r.issues || []).join(' | '),
        (r.notices || []).map(n => n.label + (n.date ? ' (' + n.date + ')' : '') + (n.doi ? ' https://doi.org/' + n.doi : '')).join(' | '),
        p.title || '', (p.authors || []).join('; '), p.venue || '', p.year || '', p.doi || '', p.pmid || '',
        p.citedByOpenAlex == null ? '' : p.citedByOpenAlex,
        p.openAccess ? (p.openAccess.isOpen ? 'yes' : 'no') : '',
        p.openAccess ? p.openAccess.url : '',
        r.apa || '', r.bibtex || '', (r.warnings || []).join(' | '), r.checkedAt
      ];
    });
    const csv = '\uFEFF' + [headers, ...data].map(row => row.map(csvCell).join(',')).join('\r\n');
    download('citation-check-' + stamp + '.csv', csv, 'text/csv;charset=utf-8');
  }

  function setRunning(value) {
    running = value;
    $('cc-submit').disabled = value;
    $('cc-cancel').hidden = !value;
    $('cc-clear').disabled = value;
    document.querySelectorAll('[data-cc-preset]').forEach(b => { b.disabled = value; });
  }

  async function run() {
    if (running) return;
    const value = mode === 'single' ? $('cc-single').value : $('cc-batch').value;
    const lines = value.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    if (!lines.length) {
      setStatus('Enter a DOI, PMID, paper title, or reference first.', true);
      $(mode === 'single' ? 'cc-single' : 'cc-batch').focus();
      return;
    }
    if (mode === 'single' && lines.length > 1) {
      setStatus('Single lookup accepts one reference. Switch to batch mode for multiple references.', true);
      return;
    }
    if (lines.length > MAX_BATCH) {
      setStatus('You entered ' + lines.length + ' references. This free tool checks up to ' + MAX_BATCH + ' at a time; split the list or use the bulk API below.', true);
      return;
    }
    if (lines.some(x => x.length > 3000)) {
      setStatus('Each reference must be 3,000 characters or fewer.', true);
      return;
    }

    controller = new AbortController();
    const signal = controller.signal;
    const options = { pubmed: $('cc-pubmed').checked };
    results = new Array(lines.length).fill(null);
    filter = 'all';
    setRunning(true);
    render();
    let next = 0, completed = 0;
    $('cc-progress').hidden = false;
    $('cc-progress').max = lines.length;
    $('cc-progress').value = 0;
    setStatus('Checking ' + lines.length + (lines.length === 1 ? ' reference…' : ' references…'));

    async function worker() {
      while (!signal.aborted) {
        const i = next++;
        if (i >= lines.length) return;
        try {
          const r = await checkOne(lines[i], options, signal);
          if (signal.aborted) return;
          results[i] = r;
        } catch (e) {
          if (signal.aborted || e.name === 'AbortError') return;
          results[i] = { input: lines[i], status: 'error', issues: ['The lookup failed: ' + (e.message || 'Unknown error') + '. Please retry.'], notices: [], paper: null, sources: {}, warnings: [], checkedAt: new Date().toISOString() };
        }
        completed++;
        $('cc-progress').value = completed;
        setStatus('Checked ' + completed + ' of ' + lines.length + '.');
        render();
      }
    }
    try {
      await Promise.all(Array.from({ length: Math.min(3, lines.length) }, worker));
    } finally {
      const cancelled = signal.aborted;
      if (cancelled) results = results.filter(Boolean);
      setRunning(false);
      $('cc-progress').hidden = true;
      render();
      setStatus(cancelled
        ? 'Cancelled. ' + completed + ' of ' + lines.length + ' references completed.'
        : 'Finished checking ' + completed + (completed === 1 ? ' reference.' : ' references.'));
    }
  }

  $('cc-form').addEventListener('submit', e => { e.preventDefault(); run(); });
  $('cc-cancel').addEventListener('click', () => { if (controller) controller.abort(); });
  $('cc-clear').addEventListener('click', () => {
    $('cc-single').value = '';
    $('cc-batch').value = '';
    $('cc-file').value = '';
    results = [];
    filter = 'all';
    updateCount();
    render();
    setStatus('');
  });

  for (const m of ['single','batch']) {
    const tab = $('cc-tab-' + m);
    tab.addEventListener('click', () => setMode(m, true));
    tab.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        const next = e.key === 'Home' ? 'single' : e.key === 'End' ? 'batch' : (m === 'single' ? 'batch' : 'single');
        setMode(next, true);
        $('cc-tab-' + next).focus();
      }
    });
  }

  document.querySelectorAll('[data-cc-preset]').forEach(b => b.addEventListener('click', () => {
    const p = PRESETS[b.dataset.ccPreset];
    if (!p || running) return;
    setMode(p.mode, false);
    $(p.mode === 'single' ? 'cc-single' : 'cc-batch').value = p.text;
    updateCount();
    run();
  }));
  document.querySelectorAll('[data-cc-filter]').forEach(b => b.addEventListener('click', () => {
    filter = b.dataset.ccFilter;
    render();
  }));
  $('cc-export-csv').addEventListener('click', () => exportData('csv'));
  $('cc-export-json').addEventListener('click', () => exportData('json'));
  $('cc-copy-bib').addEventListener('click', e => {
    const text = visibleResults().map(x => x.r.bibtex).filter(Boolean).join('\n\n');
    if (text) copyText(text, e.currentTarget);
  });

  function updateCount() {
    const n = $('cc-batch').value.split(/\r?\n/).filter(x => x.trim()).length;
    $('cc-line-count').textContent = n + ' / ' + MAX_BATCH + ' references';
    $('cc-line-count').classList.toggle('cc-error-text', n > MAX_BATCH);
  }
  $('cc-batch').addEventListener('input', updateCount);
  $('cc-file').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    if (f.size > 200000) {
      setStatus('That file is too large. Upload a plain-text file smaller than 200 KB.', true);
      e.target.value = '';
      return;
    }
    try {
      $('cc-batch').value = await f.text();
      updateCount();
      setStatus('Loaded ' + f.name + ' locally. Select “Check bibliography” to start.');
    } catch (err) {
      setStatus('Could not read that file.', true);
    }
  });

  // Support links such as ?q=10.1038/nature14539 without automatically sending data.
  try {
    const q = new URLSearchParams(window.location.search).get('q');
    if (q && q.length <= 3000) $('cc-single').value = q;
  } catch (e) { /* ignore */ }
  setMode('single', false);
  updateCount();
})();

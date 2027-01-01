(function () {
  'use strict';
  const NLM = 'https://clinicaltables.nlm.nih.gov/api/';
  const HOST = 'clinicaltables.nlm.nih.gov';
  const MAX_BATCH = 50;
  const PAGE_SIZE = 20;
  const MAX_OFFSET = 7500;
  const EF = 'name:nm,name_other:other,addr_practice:addr,licenses:lic,misc.enumeration_date:enumerated,misc.last_update_date:updated';

  // Common names mapped to the terminology used by the health care provider taxonomy.
  const ALIASES = {
    'cardiologist': ['Cardiology', 'Cardiovascular Disease'],
    'cardiology': ['Cardiology', 'Cardiovascular Disease'],
    'dentist': ['Dentist'],
    'family doctor': ['Family Medicine'],
    'family physician': ['Family Medicine'],
    'primary care': ['Family Medicine', 'Internal Medicine', 'General Practice'],
    'pediatrician': ['Pediatrics'],
    'dermatologist': ['Dermatology'],
    'psychiatrist': ['Psychiatry'],
    'psychologist': ['Psychologist'],
    'ob-gyn': ['Obstetrics & Gynecology', 'Obstetrics', 'Gynecology'],
    'obgyn': ['Obstetrics & Gynecology', 'Obstetrics', 'Gynecology'],
    'ent': ['Otolaryngology'],
    'orthopedic surgeon': ['Orthopaedic Surgery', 'Orthopedic Surgery'],
    'orthopaedic surgeon': ['Orthopaedic Surgery', 'Orthopedic Surgery'],
    'eye doctor': ['Optometrist', 'Ophthalmology'],
    'physical therapist': ['Physical Therapist'],
    'occupational therapist': ['Occupational Therapist'],
    'speech therapist': ['Speech-Language Pathologist'],
    'rn': ['Registered Nurse'],
    'nurse practitioner': ['Nurse Practitioner'],
    'np': ['Nurse Practitioner'],
    'lcsw': ['Social Worker'],
    'therapist': ['Counselor', 'Psychologist', 'Social Worker', 'Marriage & Family Therapist'],
    'neurologist': ['Neurology'],
    'urologist': ['Urology'],
    'radiologist': ['Radiology', 'Diagnostic Radiology'],
    'gastroenterologist': ['Gastroenterology'],
    'endocrinologist': ['Endocrinology'],
    'oncologist': ['Oncology', 'Medical Oncology'],
    'pharmacist': ['Pharmacist'],
    'hospital': ['Hospital']
  };

  class LookupError extends Error {
    constructor(code, message, source = HOST, retry = null) {
      super(message);
      this.code = code;
      this.source = source;
      this.retry = retry;
    }
  }
  function errorPayload(e) {
    return {
      error_code: (e && e.code) || 'UNEXPECTED_ERROR',
      retry_after_seconds: e && e.retry != null ? e.retry : null,
      upstream_source: (e && e.source) || HOST
    };
  }
  function clean(v) {
    if (v === null || v === undefined || typeof v === 'object') return '';
    const s = String(v).trim().replace(/\s+/g, ' ');
    return s === '--' || s === '<UNAVAIL>' ? '' : s;
  }
  function arr(v) { return Array.isArray(v) ? v : v && typeof v === 'object' ? [v] : []; }
  function norm(v) {
    return clean(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }
  function tokens(v) {
    return norm(v).match(/[a-z0-9]+/g) || [];
  }
  function validNpi(npi) {
    if (!/^[0-9]{10}$/.test(String(npi || ''))) return false;
    let sum = 0;
    const digits = ('80840' + npi).split('').reverse();
    digits.forEach((ch, i) => {
      let d = Number(ch);
      if (i % 2) { d *= 2; if (d > 9) d -= 9; }
      sum += d;
    });
    return sum % 10 === 0;
  }
  function stripNpi(input) {
    return String(input || '').trim().replace(/^npi(?:\s*(?:number|#))?\s*[:#-]?\s*/i, '').trim();
  }
  function asNpi(input) {
    const s = stripNpi(input);
    if (/^[0-9][0-9\s-]*$/.test(s)) return s.replace(/[\s-]/g, '');
    return null;
  }
  function checkNpi(input) {
    const n = asNpi(input);
    if (n === null || !/^[0-9]{10}$/.test(n)) {
      return { valid: false, npi: clean(input), code: 'INVALID_FORMAT', message: 'An NPI must contain exactly 10 digits.' };
    }
    if (!validNpi(n)) {
      return { valid: false, npi: n, code: 'INVALID_CHECK_DIGIT', message: 'The check digit does not match. Check the number for a typing error.' };
    }
    return { valid: true, npi: n, code: 'VALID_FORMAT', message: 'Valid format and check digit.' };
  }
  function specialtyQuery(specialty) {
    const raw = clean(specialty);
    if (!raw) return null;
    const key = norm(raw);
    const fields = ['provider_type', 'licenses.taxonomy.classification', 'licenses.taxonomy.specialization', 'licenses.taxonomy.code'];
    let alias = Object.prototype.hasOwnProperty.call(ALIASES, key) ? ALIASES[key] : null;
    if (!alias && key.endsWith('s')) {
      const singular = key.slice(0, -1);
      if (Object.prototype.hasOwnProperty.call(ALIASES, singular)) alias = ALIASES[singular];
    }
    if (alias) {
      const clauses = [];
      alias.forEach(a => fields.slice(0, 3).forEach(f => clauses.push(f + ':"' + a + '"')));
      if (key === 'hospital') clauses.push('licenses.taxonomy.grouping:"Hospitals"');
      return { q: '(' + clauses.join(' OR ') + ')', match: text => alias.some(a => norm(text).includes(norm(a))) };
    }
    const ws = tokens(raw);
    if (!ws.length || /[^\x00-\x7F]/.test(raw.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))) {
      throw new LookupError('INVALID_INPUT', 'Enter a specialty in English, such as dentist, cardiologist, or Family Medicine.', 'browser');
    }
    return {
      q: ws.map(w => '(' + fields.map(f => f + ':' + w + '*').join(' OR ') + ')').join(' AND '),
      match: text => ws.every(w => tokens(text).some(t => t.startsWith(w)))
    };
  }
  function prepare(input) {
    const query = clean(input.query);
    const state = clean(input.state).toUpperCase();
    const city = clean(input.city);
    let zip = clean(input.zip);
    const specialty = clean(input.specialty);
    const type = clean(input.type);
    if (type && type !== 'NPI-1' && type !== 'NPI-2') throw new LookupError('INVALID_INPUT', 'Choose a valid provider type.', 'browser');
    if (state && !/^[A-Z]{2}$/.test(state)) throw new LookupError('INVALID_INPUT', 'Choose a valid state.', 'browser');
    if (zip) {
      if (!/^[0-9]{5}(?:-?[0-9]{4})?$/.test(zip)) throw new LookupError('INVALID_INPUT', 'Enter a 5-digit ZIP code or a ZIP+4 code.', 'browser');
      zip = zip.slice(0, 5);
    }
    if ([query, city, specialty].some(v => v.length > 120)) throw new LookupError('INVALID_INPUT', 'Keep each search field under 121 characters.', 'browser');
    if (!query && !state && !city && !zip && !specialty) throw new LookupError('INVALID_INPUT', 'Enter an NPI, provider name, specialty, or practice location.', 'browser');

    const numeric = query ? asNpi(query) : null;
    if (numeric !== null) {
      const c = checkNpi(numeric);
      if (!c.valid) throw new LookupError(c.code, c.message + (c.code === 'INVALID_FORMAT' ? ' Use a ZIP code in the ZIP field.' : ''), 'browser');
      return { exact: true, npi: c.npi, terms: '', filters: ['NPI:' + c.npi], type, ignoreFilters: Boolean(state || city || zip || specialty) };
    }
    const filters = [];
    if (state) filters.push('addr_practice.state:' + state);
    if (city) {
      const cw = tokens(city);
      if (!cw.length) throw new LookupError('INVALID_INPUT', 'Enter a city name using letters or numbers.', 'browser');
      const variants = [clean(city).replace(/["\\]/g, ' ')];
      if (/^st\.?\s/i.test(city)) variants.push(city.replace(/^st\.?\s+/i, 'Saint ').replace(/["\\]/g, ' '));
      if (/^saint\s/i.test(city)) variants.push(city.replace(/^saint\s+/i, 'St ').replace(/["\\]/g, ' '));
      if (/^ft\.?\s/i.test(city)) variants.push(city.replace(/^ft\.?\s+/i, 'Fort ').replace(/["\\]/g, ' '));
      filters.push('(' + variants.map(v => 'addr_practice.city:"' + v + '"').join(' OR ') + ')');
    }
    if (zip) filters.push('addr_practice.zip:' + zip);
    const spec = specialtyQuery(specialty);
    if (spec) filters.push(spec.q);
    let terms = '';
    if (query) {
      // Keep apostrophes inside names; remove punctuation that the search service can misread.
      terms = query.replace(/[\u2018\u2019]/g, "'").replace(/[^\p{L}\p{N}' -]+/gu, ' ')
        .replace(/-/g, ' ').replace(/(^|\s)'+|'+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
      if (!terms || terms.length < 2) throw new LookupError('INVALID_INPUT', 'Enter at least two characters of a provider or organization name.', 'browser');
    }
    return { exact: false, terms, filters, type, state, city, zip, specialty, spec };
  }

  function isoDate(v) {
    const s = clean(v);
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
    return m ? m[3] + '-' + m[1] + '-' + m[2] : s;
  }
  function parseNlm(data, kind) {
    if (!Array.isArray(data) || data.length < 3 || !Number.isInteger(data[0]) || data[0] < 0 || !Array.isArray(data[1])) {
      throw new LookupError('INVALID_RESPONSE', 'The NIH provider service returned an unreadable response.');
    }
    const extra = data[2] || {};
    if (typeof extra !== 'object' || Array.isArray(extra)) throw new LookupError('INVALID_RESPONSE', 'The NIH provider service returned an unreadable response.');
    const items = data[1].map((code, i) => {
      const get = (k, d) => {
        const a = extra[k];
        return Array.isArray(a) && a[i] !== null && a[i] !== undefined ? a[i] : d;
      };
      const npi = String(code);
      const nm = arr(get('nm', {}))[0] || {};
      const ad = arr(get('addr', {}))[0] || {};
      const name = kind === 'NPI-1'
        ? ([nm.first, nm.middle, nm.last, nm.suffix].map(clean).filter(Boolean).join(' ') || clean(nm.full))
        : clean(nm.full);
      if (!/^[0-9]{10}$/.test(npi) || !name) throw new LookupError('INVALID_RESPONSE', 'The NIH provider service returned an incomplete provider record.');
      const licenses = arr(get('lic', [])).slice().sort((a, b) => Number(b.is_primary_taxonomy === 'Y') - Number(a.is_primary_taxonomy === 'Y'));
      return {
        npi, name,
        credential: clean(nm.credential),
        type: kind,
        address: clean(ad.full),
        city: clean(ad.city),
        state: clean(ad.state),
        zip: clean(ad.zip),
        phone: clean(ad.phone),
        taxonomies: licenses.map(l => ({
          code: clean((l.taxonomy || {}).code),
          desc: [clean((l.taxonomy || {}).classification), clean((l.taxonomy || {}).specialization)].filter(Boolean).join(', '),
          primary: l.is_primary_taxonomy === 'Y',
          license: clean(l.lic_number),
          licenseState: clean(l.lic_state)
        })),
        otherNames: arr(get('other', [])).map(o => clean(o.full)).filter(Boolean),
        enumerated: isoDate(get('enumerated', '')),
        lastUpdated: isoDate(get('updated', '')),
        source: 'NIH NLM'
      };
    });
    return { total: data[0], items };
  }

  function parseRetry(headers, now = Date.now()) {
    if (!headers) return null;
    const get = k => headers.get ? headers.get(k) : headers[k];
    let result = null;
    const v = get('Retry-After');
    if (v !== null && v !== undefined && String(v).trim() !== '') {
      const s = String(v).trim();
      if (/^\d+(?:\.\d+)?$/.test(s)) result = Number(s);
      else {
        const t = Date.parse(s);
        if (!Number.isNaN(t)) result = Math.max(0, (t - now) / 1000);
      }
    }
    for (const k of ['X-RateLimit-Reset', 'RateLimit-Reset']) {
      const r = get(k);
      if (r !== null && r !== undefined && /^\d+$/.test(String(r).trim())) {
        let n = Number(r);
        if (n > 1000000000) n = Math.max(0, n - now / 1000);
        result = result === null ? n : Math.max(result, n);
      }
    }
    return result;
  }

  function createClient(env = {}) {
    const fetcher = env.fetch || ((...a) => fetch(...a));
    const now = env.now || (() => Date.now());
    const sleep = env.sleep || (ms => new Promise(r => setTimeout(r, ms)));
    const cache = new Map();
    const inflight = new Map();
    const backoff = new Map();
    let requests = [];

    async function request(url, options) {
      const host = new URL(url).host;
      const key = host + '|keyless';
      let last;
      for (let attempt = 0; attempt < 3; attempt++) {
        const remaining = (backoff.get(key) || 0) - now();
        if (remaining > 0) {
          if (remaining > 15000) throw new LookupError('UPSTREAM_RATE_LIMITED', host + ' asked this page to wait before trying again.', host, Math.ceil(remaining / 1000));
          await sleep(remaining);
          if ((backoff.get(key) || 0) > now()) {
            const secs = Math.ceil((backoff.get(key) - now()) / 1000);
            throw new LookupError('UPSTREAM_RATE_LIMITED', host + ' asked this page to wait before trying again.', host, secs);
          }
        }
        if (host === HOST) {
          const t = now();
          requests = requests.filter(x => t - x < 60000);
          if (requests.length >= 60) {
            const secs = Math.max(1, Math.ceil((60000 - (t - requests[0])) / 1000));
            throw new LookupError('CLIENT_RATE_LIMITED', 'This page has reached 60 lookups in one minute. Try again shortly.', host, secs);
          }
          requests.push(t);
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        let wait = null;
        try {
          const res = await fetcher(url, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            credentials: 'omit',
            referrerPolicy: 'strict-origin-when-cross-origin',
            signal: controller.signal
          });
          const remainingHeader = res.headers && res.headers.get('X-RateLimit-Remaining');
          if (res.ok) {
            if (remainingHeader === '0') {
              const w = parseRetry(res.headers, now());
              backoff.set(key, now() + Math.min(60, w === null ? 2 : w) * 1000);
            }
            let data;
            try { data = await res.json(); }
            catch (_) { throw new LookupError('INVALID_RESPONSE', host + ' returned an unreadable response.', host); }
            return options.parse ? options.parse(data) : data;
          }
          if (![429, 500, 502, 503, 504].includes(res.status)) {
            throw new LookupError('UPSTREAM_HTTP_' + res.status, host + ' returned HTTP ' + res.status + '.', host);
          }
          wait = parseRetry(res.headers, now());
          last = new LookupError(res.status === 429 ? 'UPSTREAM_RATE_LIMITED' : 'UPSTREAM_ERROR',
            host + (res.status === 429 ? ' is limiting requests.' : ' returned HTTP ' + res.status + '.'),
            host, wait === null ? null : Math.ceil(wait));
        } catch (e) {
          if (e instanceof LookupError) {
            if (e.code !== 'INVALID_RESPONSE') throw e;
            last = e;
          } else {
            last = new LookupError(controller.signal.aborted ? 'TIMEOUT' : 'NETWORK_ERROR', 'Could not read data from ' + host + '.', host);
          }
        } finally {
          clearTimeout(timer);
        }
        const delay = Math.min(60, wait === null ? Math.pow(2, attempt + 1) : wait);
        backoff.set(key, Math.max(backoff.get(key) || 0, now() + (wait !== null && wait > 60 ? wait : delay) * 1000));
        if (attempt === 2 || (wait !== null && wait > 15)) throw last;
        await sleep(delay * 1000);
      }
      throw last;
    }

    function get(url, options = {}) {
      if (!options.fresh && cache.has(url)) {
        const c = cache.get(url);
        if (c.expires > now()) return Promise.resolve(c.value);
        cache.delete(url);
      }
      if (inflight.has(url)) return inflight.get(url);
      const p = request(url, options).then(value => {
        const ttl = typeof options.ttl === 'function' ? options.ttl(value) : options.ttl;
        if (ttl > 0) {
          if (cache.size >= 200) cache.delete(cache.keys().next().value);
          cache.set(url, { value, expires: now() + ttl });
        }
        return value;
      }).finally(() => inflight.delete(url));
      inflight.set(url, p);
      return p;
    }

    function buildUrl(kind, terms, filters, offset = 0, count = PAGE_SIZE) {
      const service = kind === 'NPI-1' ? 'npi_idv' : 'npi_org';
      const p = new URLSearchParams({
        terms: terms || '',
        sf: 'name.full,name_other.full',
        df: 'NPI',
        ef: EF,
        count: String(count),
        offset: String(offset)
      });
      if (filters.length) p.set('q', filters.length > 1 ? filters.map(f => '(' + f + ')').join(' AND ') : filters[0]);
      return NLM + service + '/v3/search?' + p.toString();
    }

    function lookup(kind, terms, filters, offset, count, options = {}) {
      const url = buildUrl(kind, terms, filters, offset, count);
      return get(url, {
        fresh: options.fresh,
        parse: data => {
          const parsed = parseNlm(data, kind);
          return Object.assign(parsed, { retrievedAt: new Date(now()).toISOString() });
        },
        ttl: value => value.total === 0 ? 15 * 60 * 1000 : options.exact ? 6 * 60 * 60 * 1000 : 30 * 60 * 1000
      });
    }
    return { get, lookup, buildUrl, clear: () => cache.clear() };
  }

  function parseCSV(text) {
    const rows = [];
    let row = [], cell = '', quoted = false;
    const s = String(text || '').replace(/^\uFEFF/, '');
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (quoted) {
        if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && s[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.some(x => x.trim() !== '')) rows.push(row);
        row = [];
      } else cell += c;
    }
    row.push(cell);
    if (row.some(x => x.trim() !== '')) rows.push(row);
    return rows;
  }

  function parseBatch(text) {
    const s = String(text || '').trim();
    let entries;
    const csv = parseCSV(s);
    const header = csv.length ? csv[0].findIndex(c => /^(npi|npi[ _-]?(number|no)|national provider identifier)$/i.test(c.trim())) : -1;
    if (header >= 0) entries = csv.slice(1).map(r => clean(r[header])).filter(Boolean);
    else {
      entries = [];
      s.split(/[\n\r,;]+/).forEach(line => {
        const t = line.trim();
        if (!t) return;
        const single = asNpi(t);
        if (single !== null && single.length === 10) entries.push(single);
        else t.replace(/\bnpi\b\s*:?/ig, ' ').split(/\s+/).filter(Boolean).forEach(x => entries.push(x));
      });
    }
    const seen = new Set();
    const items = [];
    let duplicates = 0;
    entries.forEach(e => {
      const c = checkNpi(e);
      const key = c.npi;
      if (seen.has(key)) { duplicates++; return; }
      seen.add(key);
      items.push({ entered: e, npi: c.npi, valid: c.valid, code: c.code, message: c.message });
    });
    if (!items.length) throw new LookupError('INVALID_INPUT', 'Enter at least one NPI number.', 'browser');
    if (items.length > MAX_BATCH) throw new LookupError('INVALID_INPUT', 'Batch checks accept up to ' + MAX_BATCH + ' unique entries. This list has ' + items.length + '.', 'browser');
    return { items, duplicates };
  }

  function matchesSaved(r, input) {
    const query = clean(input.query);
    if (query) {
      const n = asNpi(query);
      if (n !== null) return r.npi === n;
      const hay = tokens([r.name].concat(r.otherNames || []).join(' '));
      const qs = tokens(query);
      if (!qs.length || !qs.every(q => hay.some(h => h.startsWith(q)))) return false;
    }
    if (input.type && r.type !== input.type) return false;
    if (input.state && r.state !== input.state) return false;
    if (input.zip && r.zip !== clean(input.zip).slice(0, 5)) return false;
    if (clean(input.city)) {
      const cityNorm = v => tokens(v).map(t => t === 'st' ? 'saint' : t === 'ft' ? 'fort' : t).join(' ');
      if (cityNorm(r.city) !== cityNorm(input.city)) return false;
    }
    if (clean(input.specialty)) {
      const spec = specialtyQuery(input.specialty);
      const text = [r.category].concat((r.taxonomies || []).map(t => t.code + ' ' + t.desc)).join(' | ');
      if (!spec.match(text)) return false;
    }
    return true;
  }

  function statusText(code) {
    return ({
      FOUND: 'Active record found',
      INVALID_FORMAT: 'Invalid NPI format',
      INVALID_CHECK_DIGIT: 'Invalid check digit',
      NOT_FOUND: 'No active record found',
      SAVED_FALLBACK: 'Saved record — live check incomplete',
      ERROR: 'Could not check'
    })[code] || 'Could not check';
  }
  function csvCell(v) {
    let s = v === null || v === undefined ? '' : String(v);
    if (/^[\s]*[=+\-@]/.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function flat(r) {
    const p = r.provider || {};
    const tax = p.taxonomies || [];
    return {
      status: r.code,
      npi: p.npi || r.npi || '',
      name: p.name || '',
      credential: p.credential || '',
      provider_type: p.type || '',
      primary_taxonomy: tax.length ? tax[0].desc : '',
      taxonomy_code: tax.length ? tax[0].code : '',
      all_taxonomies: tax.map(t => [t.code, t.desc].filter(Boolean).join(' ')).join(' | '),
      practice_address: p.address || '',
      city: p.city || '',
      state: p.state || '',
      zip: p.zip || '',
      phone: p.phone || '',
      enumeration_date: p.enumerated || '',
      last_updated: p.lastUpdated || '',
      source: p.source || '',
      official_url: p.npi ? official(p.npi) : '',
      note: r.message || ''
    };
  }
  function official(npi) {
    return 'https://npiregistry.cms.hhs.gov/provider-view/' + encodeURIComponent(npi);
  }
  function toCSV(rows) {
    const records = rows.map(flat);
    const keys = Object.keys(flat({}));
    return '\uFEFF' + [keys.map(csvCell).join(','), ...records.map(r => keys.map(k => csvCell(r[k])).join(','))].join('\r\n') + '\r\n';
  }
  function vcard(p) {
    const esc = v => clean(v).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
    const lines = [
      'BEGIN:VCARD', 'VERSION:3.0',
      'N:' + esc(p.name) + ';;;;',
      'FN:' + esc(p.name + (p.credential ? ', ' + p.credential : ''))
    ];
    if (p.type === 'NPI-2') lines.push('ORG:' + esc(p.name));
    if (p.phone) lines.push('TEL;TYPE=WORK:' + esc(p.phone));
    if (p.address) lines.push('ADR;TYPE=WORK:;;' + esc([p.address.split(', ')[0]].join('')) + ';' + esc(p.city) + ';' + esc(p.state) + ';' + esc(p.zip) + ';');
    lines.push('NOTE:' + esc('NPI ' + p.npi + (p.taxonomies && p.taxonomies[0] ? ' - ' + p.taxonomies[0].desc : '')));
    lines.push('URL:' + official(p.npi), 'END:VCARD');
    return lines.join('\r\n') + '\r\n';
  }

  const api = {
    LookupError, errorPayload, validNpi, checkNpi, prepare, parseNlm, parseRetry,
    createClient, parseBatch, parseCSV, matchesSaved, toCSV, csvCell, vcard, specialtyQuery, clean
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  if (typeof document === 'undefined') return;

  function init() {
    const $ = id => document.getElementById(id);
    if (!$('npi-form')) return;
    const client = createClient();
    let mode = 'live';
    let generation = 0;
    let session = null;
    let snapshotPromise = null;
    let snapshot = null;

    function el(tag, cls, text) {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text !== undefined && text !== null) n.textContent = String(text);
      return n;
    }
    function link(text, href, cls) {
      const a = el('a', cls, text);
      a.href = href;
      if (/^https?:/.test(href)) { a.target = '_blank'; a.rel = 'noopener'; }
      return a;
    }
    function button(text, fn, cls = 'fr-secondary fr-small') {
      const b = el('button', cls, text);
      b.type = 'button';
      b.addEventListener('click', fn);
      return b;
    }
    function status(text, level = '') {
      const s = $('npi-status');
      s.textContent = text;
      s.className = 'fr-status' + (level ? ' npi-' + level : '');
    }
    function announce(text) { $('npi-action-status').textContent = text; }

    function loadSnapshot() {
      if (snapshot) return Promise.resolve(snapshot);
      if (!snapshotPromise) {
        snapshotPromise = client.get(new URL('npi-data.json', location.href.split(/[?#]/)[0]).href, {
          parse: data => {
            if (!data || !Array.isArray(data.items) || !data.items.length || data.totalCount !== data.items.length) {
              throw new LookupError('INVALID_SNAPSHOT', 'The saved provider file could not be read.', location.host);
            }
            return data;
          },
          ttl: 60 * 60 * 1000
        }).then(data => { snapshot = data; return data; }).finally(() => { snapshotPromise = null; });
      }
      return snapshotPromise;
    }

    async function copy(text, target) {
      try {
        if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
        else throw new Error('fallback');
        return true;
      } catch (_) {
        const area = el('textarea', 'fr-copy-buffer');
        area.value = text;
        area.setAttribute('aria-label', 'Text to copy');
        (target || document.body).appendChild(area);
        area.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
        area.remove();
        return ok;
      }
    }
    function download(name, content, type) {
      const blob = new Blob([content], { type });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function setMode(next) {
      mode = ['live', 'batch', 'saved'].includes(next) ? next : 'live';
      document.querySelectorAll('[data-npi-mode]').forEach(b => {
        b.setAttribute('aria-pressed', String(b.dataset.npiMode === mode));
      });
      $('npi-search-fields').hidden = mode === 'batch';
      $('npi-batch-fields').hidden = mode !== 'batch';
      $('npi-submit').textContent = mode === 'batch' ? 'Check NPI list' : mode === 'saved' ? 'Search saved snapshot' : 'Search providers';
      $('npi-mode-help').textContent = mode === 'batch'
        ? 'Check up to 50 NPIs at once. Invalid check digits are identified here without sending a request.'
        : mode === 'saved'
          ? 'Search only the saved sample. Leave every field empty to browse all saved providers. This search stays in your browser.'
          : 'Search the nationwide NPI data published by the National Library of Medicine. Use a name, an NPI, or any combination of filters.';
    }

    function readInput() {
      return {
        query: $('npi-query').value.trim(),
        type: $('npi-type').value,
        state: $('npi-state').value,
        city: $('npi-city').value.trim(),
        zip: $('npi-zip').value.trim(),
        specialty: $('npi-specialty').value.trim()
      };
    }
    function writeInput(p) {
      ['query', 'type', 'state', 'city', 'zip', 'specialty'].forEach(k => {
        $('npi-' + k).value = p[k] || '';
        if ($('npi-' + k).tagName === 'SELECT' && $('npi-' + k).selectedIndex < 0) $('npi-' + k).value = '';
      });
    }

    function setBusy(busy) {
      session.busy = busy;
      $('npi-more').disabled = busy;
      $('npi-recheck').disabled = busy;
      $('npi-results').setAttribute('aria-busy', String(busy));
    }

    function visible() {
      if (!session) return [];
      const text = norm($('npi-filter').value);
      const only = $('npi-issues').checked;
      let rows = session.rows.slice();
      if (text) {
        const ws = text.split(/\s+/);
        rows = rows.filter(r => {
          const p = r.provider || {};
          const hay = norm([p.npi || r.npi, p.name, p.credential, p.address, p.phone, statusText(r.code), r.message]
            .concat(p.otherNames || [], (p.taxonomies || []).map(t => t.code + ' ' + t.desc)).filter(Boolean).join(' '));
          return ws.every(w => hay.includes(w));
        });
      }
      if (only) rows = rows.filter(r => r.code !== 'FOUND');
      const sort = $('npi-sort').value;
      if (sort === 'name') rows.sort((a, b) => ((a.provider && a.provider.name) || '~').localeCompare((b.provider && b.provider.name) || '~'));
      if (sort === 'updated') rows.sort((a, b) => ((b.provider && b.provider.lastUpdated) || '').localeCompare((a.provider && a.provider.lastUpdated) || ''));
      return rows;
    }

    function card(r) {
      const p = r.provider;
      const c = el('article', 'fr-result npi-card');
      const top = el('div', 'npi-card-top');
      const level = r.code === 'FOUND' ? 'good' : ['INVALID_FORMAT', 'INVALID_CHECK_DIGIT', 'ERROR'].includes(r.code) ? 'bad' : 'warn';
      c.classList.add('npi-' + level + '-card');
      top.appendChild(el('h3', 'fr-title', p ? p.name + (p.credential ? ', ' + p.credential : '') : 'NPI ' + (r.entered || r.npi)));
      const saved = r.code === 'SAVED';
      top.appendChild(el('span', 'fr-badge ' + (saved ? 'whois-badge-neutral' : 'whois-badge-' + level), saved ? 'Saved snapshot record' : statusText(r.code)));
      c.appendChild(top);
      if (!p) {
        c.appendChild(el('p', 'fr-help', r.message || ''));
        if (validNpi(r.npi)) {
          const actions = el('div', 'fr-row');
          actions.appendChild(link('Check official CMS record', official(r.npi), 'fr-secondary fr-small'));
          c.appendChild(actions);
        }
        return c;
      }
      c.appendChild(el('p', 'npi-sub', 'NPI ' + p.npi + ' · ' + (p.type === 'NPI-2' ? 'Organization (Type 2)' : 'Individual (Type 1)')));
      if (r.message) c.appendChild(el('p', 'fr-help', r.message));
      const tax = p.taxonomies || [];
      const dl = el('dl', 'fr-meta');
      const add = (k, v) => {
        const d = el('div');
        d.append(el('dt', '', k), el('dd', '', v || 'Not published'));
        dl.appendChild(d);
      };
      add(tax.length && tax[0].primary ? 'Primary specialty' : 'Listed specialty', tax.length ? [tax[0].desc, tax[0].code && '(' + tax[0].code + ')'].filter(Boolean).join(' ') : '');
      add('Practice address', p.address);
      add('Practice phone', p.phone);
      c.appendChild(dl);
      const details = el('details', 'npi-details');
      details.appendChild(el('summary', '', 'Specialties, reported licenses, and record dates'));
      const ul = el('ul');
      tax.forEach(t => {
        let line = [t.desc || 'Specialty not published', t.code && '(' + t.code + ')'].filter(Boolean).join(' ');
        if (t.primary) line += ' — primary';
        if (t.license) line += ' — reported license ' + t.license + (t.licenseState ? ' (' + t.licenseState + ')' : '');
        ul.appendChild(el('li', '', line));
      });
      if (!tax.length) ul.appendChild(el('li', '', 'No specialties published.'));
      details.appendChild(ul);
      if (p.otherNames && p.otherNames.length) details.appendChild(el('p', 'fr-help', 'Other published names: ' + p.otherNames.join('; ')));
      details.appendChild(el('p', 'fr-help', 'Enumerated: ' + (p.enumerated || 'Not published') + ' · Provider record last updated: ' + (p.lastUpdated || 'Not published') + ' · Source: ' + p.source));
      c.appendChild(details);
      const actions = el('div', 'fr-row');
      actions.appendChild(link('Official CMS record', official(p.npi), 'fr-secondary fr-small'));
      actions.appendChild(button('Copy NPI', async () => announce(await copy(p.npi) ? 'Copied NPI ' + p.npi + '.' : 'Could not copy. Select the NPI and copy it manually.')));
      actions.appendChild(button('Copy details', async () => {
        const text = [p.name, 'NPI: ' + p.npi, tax[0] ? tax[0].desc : '', p.address, p.phone, official(p.npi)].filter(Boolean).join('\n');
        announce(await copy(text) ? 'Copied provider details.' : 'Could not copy the provider details.');
      }));
      actions.appendChild(button('Save contact (.vcf)', () => download('npi-' + p.npi + '.vcf', vcard(p), 'text/vcard;charset=utf-8')));
      c.appendChild(actions);
      return c;
    }

    function render() {
      if (!session) return;
      $('npi-results').hidden = false;
      const rows = visible();
      const list = $('npi-list');
      list.replaceChildren();
      const limit = session.mode === 'saved' ? session.shown : rows.length;
      const frag = document.createDocumentFragment();
      rows.slice(0, limit).forEach(r => frag.appendChild(card(r)));
      list.appendChild(frag);
      const filtered = Boolean($('npi-filter').value.trim() || $('npi-issues').checked);
      $('npi-count').textContent = session.rows.length
        ? (filtered ? rows.length.toLocaleString() + ' of ' + session.rows.length.toLocaleString() + ' loaded results match the filter.' : session.rows.length.toLocaleString() + (session.rows.length === 1 ? ' result loaded.' : ' results loaded.'))
          + (limit < rows.length ? ' Showing ' + limit.toLocaleString() + '.' : '')
        : '';
      ['npi-csv', 'npi-json'].forEach(id => { $(id).disabled = !rows.length; });
      $('npi-issues-wrap').hidden = session.mode !== 'batch';
      $('npi-more').hidden = !hasMore(session, rows.length);
    }

    function hasMore(s, visibleCount) {
      if (s.mode === 'saved') return (visibleCount === undefined ? visible().length : visibleCount) > s.shown;
      if (s.mode !== 'live' || !s.cursors) return false;
      return s.cursors.some(c => !c.error && c.offset < Math.min(c.total, MAX_OFFSET));
    }
    function addProviders(s, items) {
      items.forEach(p => {
        if (!s.seen.has(p.npi)) {
          s.seen.add(p.npi);
          s.rows.push({ code: s.mode === 'saved' ? 'SAVED' : 'FOUND', npi: p.npi, provider: p, message: '' });
        }
      });
    }

    async function fallback(s, errors) {
      try {
        const data = await loadSnapshot();
        let matches = [];
        if (s.mode === 'batch') {
          const byId = new Map(data.items.map(p => [p.npi, p]));
          s.rows.forEach(r => {
            if ((r.code === 'ERROR' || r.code === 'NOT_FOUND') && r.failed && byId.has(r.npi)) {
              r.provider = byId.get(r.npi);
              r.code = 'SAVED_FALLBACK';
              r.message = 'Live lookup failed. Showing the saved snapshot from ' + data.updated + '.';
            }
          });
          return data;
        }
        matches = data.items.filter(p => matchesSaved(p, s.input));
        matches = matches.filter(p => !s.seen.has(p.npi));
        s.savedMatches = matches;
        matches.slice(0, 40).forEach(p => {
          s.seen.add(p.npi);
          s.rows.push({
            code: 'SAVED_FALLBACK', npi: p.npi, provider: p,
            message: 'Live lookup failed. Showing the saved snapshot from ' + data.updated + '.'
          });
        });
        return data;
      } catch (_) {
        return null;
      }
    }

    // Saved records are real records, but they are not a live confirmation.
    function liveMessage(s) {
      const parts = s.cursors.map(c => {
        const label = c.kind === 'NPI-1' ? 'individuals' : 'organizations';
        if (c.error && !c.loadedOnce) return label + ': could not check';
        return (c.total >= 10000 ? '10,000+' : c.total.toLocaleString()) + ' ' + (c.total === 1 ? label.slice(0, -1) : label);
      });
      const failed = s.cursors.filter(c => c.error);
      let text;
      if (failed.length) {
        text = (s.rows.length || s.cursors.some(c => c.loadedOnce) ? 'Incomplete lookup: ' : 'Could not check: ')
          + failed.map(c => c.error.message).filter((v, i, a) => a.indexOf(v) === i).join(' ')
          + ' The provider may still exist. Use Recheck to try again.';
        if (s.fallbackData) {
          text += ' Matching saved records, if any, come from the limited ' + s.fallbackData.updated + ' snapshot.';
        }
        status(text, 'warn');
        return;
      }
      if (s.prepared.exact) {
        text = s.rows.length ? 'Active record found.' : 'No active record found for NPI ' + s.prepared.npi + '. The NPI may be deactivated, too new for this service, or never issued.';
        if (s.prepared.ignoreFilters || s.input.type) text += ' Exact NPI lookups ignore the other search filters.';
      } else if (!s.rows.length) {
        text = 'No active records found. Try fewer filters or a shorter name.';
      } else {
        text = 'Live search: ' + parts.join(' and ') + '.';
        if (s.cursors.every(c => c.offset >= Math.min(c.total, MAX_OFFSET)) && s.cursors.some(c => c.total > MAX_OFFSET)) {
          text += ' The service cannot return more results for this search. Add filters to narrow it.';
        } else if (s.cursors.some(c => c.total > PAGE_SIZE)) {
          text += ' Add a state, ZIP code, or specialty to narrow a broad search.';
        }
      }
      status(text, !s.rows.length ? 'warn' : '');
    }

    async function loadLivePage(s, id, fresh) {
      const active = s.cursors.filter(c => !c.error && (!c.loadedOnce || c.offset < Math.min(c.total, MAX_OFFSET)));
      const results = await Promise.allSettled(active.map(c =>
        client.lookup(c.kind, s.prepared.terms, s.prepared.filters, c.offset, PAGE_SIZE, { fresh, exact: s.prepared.exact })
      ));
      if (id !== generation) return;
      const lists = [];
      results.forEach((r, i) => {
        const c = active[i];
        if (r.status === 'fulfilled') {
          c.loadedOnce = true;
          c.total = r.value.total;
          c.offset += r.value.items.length;
          if (!r.value.items.length) c.total = Math.min(c.total, c.offset);
          lists.push(r.value.items.filter(p => !s.prepared.exact || p.npi === s.prepared.npi));
          s.retrievedAt = r.value.retrievedAt;
        } else {
          c.error = r.reason;
        }
      });
      const max = Math.max(0, ...lists.map(l => l.length));
      for (let i = 0; i < max; i++) lists.forEach(l => { if (l[i]) addProviders(s, [l[i]]); });
      const errors = s.cursors.filter(c => c.error).map(c => c.error);
      if (errors.length && !s.fallbackAttempted) {
        s.fallbackAttempted = true;
        const data = await fallback(s, errors);
        if (id !== generation) return;
        s.fallbackData = data;
      }
      liveMessage(s);
    }

    async function runBatch(s, id, fresh) {
      const valid = s.batch.items.filter(x => x.valid).map(x => x.npi);
      const found = new Map();
      const errors = [];
      if (valid.length) {
        const filter = [valid.map(n => 'NPI:' + n).join(' OR ')];
        // First phase: if an NPI is found among individuals, it need not be queried as an organization.
        let indError = null;
        try {
          const r = await client.lookup('NPI-1', '', filter, 0, valid.length, { fresh, exact: true });
          r.items.forEach(p => found.set(p.npi, p));
          s.retrievedAt = r.retrievedAt;
        } catch (e) { indError = e; errors.push(e); }
        if (id !== generation) return;
        const remaining = valid.filter(n => !found.has(n));
        if (remaining.length) {
          try {
            const r = await client.lookup('NPI-2', '', [remaining.map(n => 'NPI:' + n).join(' OR ')], 0, remaining.length, { fresh, exact: true });
            r.items.forEach(p => found.set(p.npi, p));
            s.retrievedAt = r.retrievedAt;
          } catch (e) { errors.push(e); }
        }
      }
      if (id !== generation) return;
      s.rows = s.batch.items.map(x => {
        if (!x.valid) return { code: x.code, npi: x.npi, entered: x.entered, message: x.message };
        if (found.has(x.npi)) return { code: 'FOUND', npi: x.npi, provider: found.get(x.npi), message: '' };
        if (errors.length) return { code: 'ERROR', npi: x.npi, failed: true, message: 'Could not check this NPI. ' + errors[0].message, error: errorPayload(errors[0]) };
        return { code: 'NOT_FOUND', npi: x.npi, message: 'The check digit is valid, but no active record was returned. The NPI may be deactivated, too new, or never issued.' };
      });
      if (errors.length) {
        await fallback(s, errors);
        if (id !== generation) return;
      }
      const count = codes => s.rows.filter(r => codes.includes(r.code)).length;
      const invalid = count(['INVALID_FORMAT', 'INVALID_CHECK_DIGIT']);
      const unknown = count(['ERROR', 'SAVED_FALLBACK']);
      const missing = count(['NOT_FOUND']);
      const parts = [count(['FOUND']) + ' active'];
      if (invalid) parts.push(invalid + ' invalid');
      if (missing) parts.push(missing + ' with no active record');
      if (unknown) parts.push(unknown + ' not fully checked');
      let text = (unknown ? 'Incomplete batch: ' : invalid || missing ? 'Batch checked — issues found: ' : 'Batch checked: ') + parts.join(', ') + '.';
      if (s.batch.duplicates) text += ' Removed ' + s.batch.duplicates + ' duplicate ' + (s.batch.duplicates === 1 ? 'entry.' : 'entries.');
      status(text, unknown || invalid || missing ? 'warn' : '');
    }

    async function start(options = {}) {
      const id = ++generation;
      const input = options.input || readInput();
      const m = options.mode || mode;
      let prepared, batch;
      try {
        if (m === 'batch') batch = parseBatch(options.batchText !== undefined ? options.batchText : $('npi-batch').value);
        else if (m === 'live') prepared = prepare(input);
        else {
          const empty = !Object.values(input).some(Boolean);
          if (!empty) prepared = prepare(input);
        }
      } catch (e) {
        // Clear stale results so an old result is not mistaken for the new search.
        session = null;
        $('npi-results').hidden = true;
        $('npi-list').replaceChildren();
        status(e.message || 'Check the search fields.', 'bad');
        return;
      }
      $('npi-filter').value = '';
      $('npi-issues').checked = false;
      $('npi-sort').value = '';
      announce('');
      const s = {
        mode: m, input, prepared, batch, rows: [], seen: new Set(), shown: 20,
        batchText: m === 'batch' ? (options.batchText !== undefined ? options.batchText : $('npi-batch').value) : ''
      };
      session = s;
      $('npi-results-heading').textContent = m === 'saved' ? 'Saved snapshot results' : m === 'batch' ? 'Batch check results' : 'Lookup results';
      setBusy(true);
      status(m === 'saved' ? 'Searching the saved snapshot…' : 'Checking official provider data…');
      render();
      try {
        if (m === 'live') {
          const kinds = prepared.exact || !input.type ? ['NPI-1', 'NPI-2'] : [input.type];
          s.cursors = kinds.map(kind => ({ kind, offset: 0, total: 0, loadedOnce: false, error: null }));
          await loadLivePage(s, id, Boolean(options.fresh));
        } else if (m === 'batch') {
          await runBatch(s, id, Boolean(options.fresh));
        } else {
          const data = await loadSnapshot();
          if (id !== generation) return;
          addProviders(s, data.items.filter(p => matchesSaved(p, input)));
          s.savedDate = data.updated;
          status(s.rows.length
            ? s.rows.length.toLocaleString() + ' matching ' + (s.rows.length === 1 ? 'provider' : 'providers') + ' in the saved snapshot from ' + data.updated + '. Use Live search to search the nationwide registry.'
            : 'No matches in the saved snapshot from ' + data.updated + '. This sample covers only part of the registry; try Live search.', s.rows.length ? '' : 'warn');
        }
      } catch (e) {
        if (id !== generation) return;
        status('Could not complete the lookup. ' + (e instanceof LookupError ? e.message : 'An unexpected error occurred.') + ' Use Recheck to try again.', 'bad');
      } finally {
        if (id === generation) {
          setBusy(false);
          render();
        }
      }
    }

    function shareUrl() {
      const s = session;
      const u = new URL(location.href);
      u.search = '';
      u.hash = 'tracker';
      if (s && s.mode !== 'batch') {
        u.searchParams.set('mode', s.mode);
        Object.entries(s.input).forEach(([k, v]) => { if (v) u.searchParams.set(k, v); });
      }
      return u.href;
    }

    document.querySelectorAll('[data-npi-mode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.npiMode)));
    $('npi-form').addEventListener('submit', e => { e.preventDefault(); start(); });
    $('npi-clear').addEventListener('click', () => {
      generation++;
      session = null;
      $('npi-form').reset();
      client.clear();
      snapshot = null;
      writeInput({});
      $('npi-results').hidden = true;
      $('npi-list').replaceChildren();
      status('');
      announce('');
      history.replaceState(null, '', location.pathname + location.hash);
      (mode === 'batch' ? $('npi-batch') : $('npi-query')).focus();
    });
    document.querySelectorAll('[data-npi-example]').forEach(b => b.addEventListener('click', () => {
      const ex = b.dataset.npiExample;
      if (ex === 'saved') {
        setMode('saved'); writeInput({}); start();
      } else if (ex === 'batch') {
        setMode('batch');
        $('npi-batch').value = '1679576722\n1356291603\n1234567890';
        start();
      } else {
        setMode('live');
        writeInput(ex === 'org' ? { query: 'Mayo Clinic', type: 'NPI-2' } : { specialty: 'dentist', state: 'AZ', zip: '85004', type: 'NPI-1' });
        start();
      }
    }));
    $('npi-file').addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try {
        if (f.size > 1024 * 1024) throw new Error('Choose a CSV or text file smaller than 1 MB.');
        $('npi-batch').value = await f.text();
        announce('File loaded locally. Press Check NPI list to continue.');
        $('npi-action-status').scrollIntoView({ block: 'nearest' });
      } catch (err) {
        status(err.message || 'Could not read that file.', 'bad');
      }
      e.target.value = '';
    });
    ['input', 'change'].forEach(ev => {
      $('npi-filter').addEventListener(ev, () => { if (session) { session.shown = 20; render(); } });
    });
    $('npi-sort').addEventListener('change', render);
    $('npi-issues').addEventListener('change', render);
    $('npi-more').addEventListener('click', async () => {
      const s = session;
      if (!s || s.busy) return;
      if (s.mode === 'saved') { s.shown += 20; render(); return; }
      const id = generation;
      setBusy(true);
      try { await loadLivePage(s, id, false); }
      catch (e) { if (id === generation) status('Incomplete lookup. Could not load more results. Use Recheck to try again.', 'warn'); }
      finally { if (id === generation) { setBusy(false); render(); } }
    });
    $('npi-recheck').addEventListener('click', () => {
      if (!session) return;
      const s = session;
      if (s.mode === 'saved') { snapshot = null; client.clear(); }
      start({ mode: s.mode, input: s.input, batchText: s.batchText, fresh: true });
    });
    $('npi-csv').addEventListener('click', () => download('npi-results.csv', toCSV(visible()), 'text/csv;charset=utf-8'));
    $('npi-json').addEventListener('click', () => {
      const output = {
        exportedAt: new Date().toISOString(),
        mode: session.mode,
        summary: $('npi-status').textContent,
        savedSnapshotDate: session.savedDate || (session.fallbackData && session.fallbackData.updated) || null,
        results: visible().map(r => {
          const o = { status: r.code, npi: r.npi || (r.provider && r.provider.npi), provider: r.provider || null };
          if (r.message) o.message = r.message;
          if (r.error) o.error = r.error;
          return o;
        })
      };
      download('npi-results.json', JSON.stringify(output, null, 2), 'application/json');
    });
    $('npi-share').addEventListener('click', async () => {
      if (session && session.mode === 'batch') {
        announce('Batch lists are not added to links. Copy or download the results instead.');
        return;
      }
      announce(await copy(shareUrl()) ? 'Search link copied. Anyone with this link can see the search terms.' : 'Could not copy the search link.');
    });
    $('npi-copy-citation').addEventListener('click', async () => {
      $('npi-citation-status').textContent = await copy($('npi-citation').textContent) ? 'Citation copied.' : 'Could not copy. Select the citation and copy it manually.';
    });

    setMode('live');
    const params = new URLSearchParams(location.search);
    if (params.has('mode') && ['live', 'saved'].includes(params.get('mode'))) {
      const input = {};
      ['query', 'type', 'state', 'city', 'zip', 'specialty'].forEach(k => { input[k] = (params.get(k) || '').slice(0, 120); });
      setMode(params.get('mode'));
      writeInput(input);
      start();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

(function () {
  'use strict';

  const IANA = 'https://data.iana.org/rdap/dns.json';
  const DAY = 86400000;
  const MAX_DOMAINS = 10;
  const REGISTERED_TTL = 30 * 60 * 1000;
  const MISSING_TTL = 15 * 60 * 1000;
  const DIRECTORY_TTL = 24 * 60 * 60 * 1000;
  const SECOND_LEVEL = new Set((
    'co.uk org.uk me.uk ltd.uk plc.uk ac.uk gov.uk net.uk sch.uk nhs.uk com.au net.au org.au edu.au gov.au asn.au id.au ' +
    'co.nz org.nz com.br net.br org.br gov.br edu.br co.jp co.za co.in net.in org.in firm.in gen.in ind.in ac.in edu.in gov.in ' +
    'com.sg org.sg edu.sg gov.sg net.sg com.tr com.cn com.hk com.ar com.co co.il org.il com.my com.ph com.pk com.ng ' +
    'co.id or.id ac.id go.id web.id com.ua org.ua net.ua in.ua com.pl net.pl org.pl com.tw org.tw net.tw idv.tw edu.tw gov.tw ' +
    'co.kr or.kr ac.kr go.kr ne.kr re.kr co.th in.th ac.th go.th or.th com.mx nom.co'
  ).split(' '));

  const STATUS = {
    active: ['Active', 'The registry lists the domain as active.'],
    inactive: ['No delegated nameservers', 'The registry has not delegated this domain to nameservers, so it may not resolve in DNS.'],
    'client transfer prohibited': ['Transfer locked by registrar', 'Helps prevent an unauthorized transfer to another registrar. The owner usually removes this lock before transferring.'],
    'server transfer prohibited': ['Transfer locked by registry', 'The registry prevents transfers to another registrar.'],
    'client delete prohibited': ['Deletion locked by registrar', 'Helps prevent accidental or unauthorized deletion.'],
    'server delete prohibited': ['Deletion locked by registry', 'The registry prevents deletion of this domain.'],
    'client update prohibited': ['Updates locked by registrar', 'Helps prevent accidental or unauthorized changes to the registration.'],
    'server update prohibited': ['Updates locked by registry', 'The registry prevents changes to this registration.'],
    'client renew prohibited': ['Renewal locked by registrar', 'The registrar currently prevents renewal requests.'],
    'server renew prohibited': ['Renewal locked by registry', 'The registry currently prevents renewal requests.'],
    'client hold': ['On hold by registrar', 'The domain is not activated in DNS. Contact the registrar.'],
    'server hold': ['On hold by registry', 'The registry has not activated this domain in DNS. Contact the registrar.'],
    'pending delete': ['Pending deletion', 'The domain is scheduled to be deleted from the registry.'],
    'redemption period': ['Redemption period', 'The registration has been removed and may still be restorable by the previous owner, often for an extra fee.'],
    'pending transfer': ['Pending transfer', 'A transfer to another registrar is in progress.'],
    'pending create': ['Pending creation', 'A request to create this domain is being processed.'],
    'pending update': ['Pending update', 'A change to this registration is being processed.'],
    'pending renew': ['Pending renewal', 'A renewal request is being processed.'],
    'pending restore': ['Pending restore', 'The registrar has asked to restore this domain.'],
    'auto renew period': ['Auto-renew grace period', 'The registry automatically renewed the domain; the registrar may still delete it within this grace period.'],
    'renew period': ['Renewal grace period', 'The domain was recently renewed.'],
    'add period': ['Initial registration grace period', 'The domain was recently registered.'],
    'transfer period': ['Transfer grace period', 'The domain was recently transferred.']
  };

  class LookupError extends Error {
    constructor(code, message, source, retryAfter = null) {
      super(message);
      this.code = code;
      this.source = source || null;
      this.retryAfter = retryAfter;
    }
  }

  function errorPayload(e) {
    return {
      error_code: e && e.code ? e.code : 'LOOKUP_FAILED',
      retry_after_seconds: e && e.retryAfter != null ? e.retryAfter : null,
      upstream_source: e && e.source ? e.source : null
    };
  }

  function normalize(input) {
    let s = String(input == null ? '' : input).trim();
    if (!s) throw new LookupError('INVALID_INPUT', 'Enter a domain name or URL.');
    if (s.length > 2048 || /\s/.test(s) || /\\/.test(s)) {
      throw new LookupError('INVALID_INPUT', 'Enter one domain name or URL, without spaces.');
    }
    let u;
    try {
      if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
        u = new URL(s);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('protocol');
      } else {
        if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[^/:]+:\d+(?:[/?#]|$)/.test(s)) {
          throw new Error('protocol');
        }
        u = new URL('https://' + s);
      }
    } catch (_) {
      throw new LookupError('INVALID_INPUT', 'Enter a valid domain name or an http/https URL.');
    }
    if (u.username || u.password) {
      throw new LookupError('INVALID_INPUT', 'Remove the username or password from the URL. Email addresses and IP addresses are not supported.');
    }
    if (s.includes('@') && !/^[a-z][a-z0-9+.-]*:\/\//i.test(s) && s.split(/[/?#]/)[0].includes('@')) {
      throw new LookupError('INVALID_INPUT', 'Enter a domain name, not an email address.');
    }
    let h = u.hostname.toLowerCase().replace(/\.$/, '');
    if (h.startsWith('www.') && h.split('.').length > 2) h = h.slice(4);
    const labels = h.split('.');
    if (labels.length < 2 || h.length > 253 ||
        labels.some(l => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l)) ||
        /^\d+$/.test(labels[labels.length - 1])) {
      throw new LookupError('INVALID_INPUT', 'Enter a valid domain, such as example.com. IP addresses are not supported.');
    }
    if (SECOND_LEVEL.has(h)) {
      throw new LookupError('INVALID_INPUT', h + ' is a domain suffix. Enter a full domain registered under it.');
    }
    return h;
  }

  function registrable(h) {
    const p = h.split('.');
    for (let i = 1; i < p.length; i++) {
      const suffix = p.slice(i).join('.');
      if (SECOND_LEVEL.has(suffix)) return p.slice(i - 1).join('.');
    }
    return h;
  }

  // Generic endings below are registered directly under the top-level domain.
  const GENERIC = new Set('com net org ai app dev xyz info biz online site store shop blog live tech fun space website pro mobi name cloud icu top club news wiki art design health gov'.split(' '));

  function prepare(h) {
    const reduced = registrable(h);
    if (reduced !== h) return reduced;
    const p = h.split('.');
    if (GENERIC.has(p[p.length - 1]) && p.length > 2) return p.slice(-2).join('.');
    return h;
  }

  function splitInput(text) {
    return String(text || '').split(/[\s,;]+/).map(x => x.trim()).filter(Boolean);
  }

  function parseList(text) {
    const tokens = splitInput(text);
    if (!tokens.length) throw new LookupError('INVALID_INPUT', 'Enter a domain name or URL.');
    if (tokens.length > 100) throw new LookupError('TOO_MANY_DOMAINS', 'Check up to ' + MAX_DOMAINS + ' domains at a time.');
    const good = [];
    const bad = [];
    const seen = new Set();
    for (const token of tokens) {
      try {
        const h = normalize(token);
        const domain = prepare(h);
        if (!seen.has(domain)) {
          seen.add(domain);
          good.push({ domain, entered: h });
        }
      } catch (e) {
        bad.push({ input: token.slice(0, 120), error: e });
      }
    }
    if (good.length > MAX_DOMAINS) {
      throw new LookupError('TOO_MANY_DOMAINS', 'Check up to ' + MAX_DOMAINS + ' domains at a time. You entered ' + good.length + '.');
    }
    return { good, bad };
  }

  function compareName(text, endings) {
    let s = String(text || '').trim();
    if (!s) throw new LookupError('INVALID_INPUT', 'Enter a name to compare across domain endings.');
    let label;
    if (/\./.test(s) || /\//.test(s)) {
      const parts = prepare(normalize(s)).split('.');
      label = parts[parts.length - 2];
      for (let i = 1; i < parts.length; i++) {
        if (SECOND_LEVEL.has(parts.slice(i).join('.'))) { label = parts[i - 1]; break; }
      }
    } else {
      label = normalize(s.toLowerCase() + '.com').split('.')[0];
    }
    const unique = [...new Set(endings)];
    if (!unique.length) throw new LookupError('INVALID_INPUT', 'Select at least one domain ending.');
    if (unique.length > MAX_DOMAINS) throw new LookupError('TOO_MANY_DOMAINS', 'Select up to ' + MAX_DOMAINS + ' domain endings.');
    return unique.map(t => {
      const domain = normalize(label + '.' + t);
      return { domain, entered: domain };
    });
  }

  function indexDirectory(items) {
    const map = new Map();
    for (const item of items || []) {
      if (item && typeof item.tld === 'string' && typeof item.rdap === 'string') map.set(item.tld, item);
    }
    return map;
  }

  function findService(map, domain) {
    const p = domain.split('.');
    for (let i = 1; i < p.length; i++) {
      const suffix = p.slice(i).join('.');
      if (map.has(suffix)) return map.get(suffix);
    }
    return null;
  }

  function parseRetryAfter(value, now = Date.now()) {
    if (value == null || String(value).trim() === '') return null;
    const s = String(value).trim();
    if (/^\d+(?:\.\d+)?$/.test(s)) return Number(s);
    const t = Date.parse(s);
    if (Number.isFinite(t)) return Math.max(0, (t - now) / 1000);
    return null;
  }

  function arr(v) { return Array.isArray(v) ? v : []; }

  function vcard(entity, key) {
    const rows = entity && Array.isArray(entity.vcardArray) ? arr(entity.vcardArray[1]) : [];
    for (const row of rows) {
      if (Array.isArray(row) && row[0] === key && typeof row[3] === 'string' && row[3].trim()) return row[3].trim();
    }
    return '';
  }

  function safeHttps(value) {
    try {
      const u = new URL(value);
      return u.protocol === 'https:' && !u.username && !u.password ? u.href : '';
    } catch (_) { return ''; }
  }

  function isoDate(value) {
    if (typeof value !== 'string' || !value) return null;
    let s = value;
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s += 'T00:00:00Z';
    else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(s)) s += 'Z';
    const t = Date.parse(s);
    return Number.isFinite(t) ? new Date(t).toISOString() : null;
  }

  function flatten(entities, out = [], depth = 0) {
    if (depth > 5) return out;
    for (const e of arr(entities)) {
      if (!e || typeof e !== 'object') continue;
      out.push(e);
      flatten(e.entities, out, depth + 1);
    }
    return out;
  }

  function parseRecord(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data) ||
        (data.objectClassName && data.objectClassName !== 'domain') ||
        typeof data.ldhName !== 'string' && typeof data.unicodeName !== 'string') {
      throw new Error('invalid record');
    }
    const entities = flatten(data.entities);
    const registrar = entities.find(e => arr(e.roles).includes('registrar'));
    const abuse = flatten(registrar ? [registrar] : []).find(e => arr(e.roles).includes('abuse')) ||
      entities.find(e => arr(e.roles).includes('abuse'));
    const event = name => {
      const found = arr(data.events).find(e => e && e.eventAction === name);
      return found ? isoDate(found.eventDate) : null;
    };
    const registrarId = registrar ? arr(registrar.publicIds).find(p => p && /IANA Registrar ID/i.test(p.type || '')) : null;
    const related = arr(data.links).find(l => l && l.rel === 'related' && safeHttps(l.href));
    return {
      domain: String(data.ldhName || data.unicodeName).toLowerCase().replace(/\.$/, ''),
      unicodeName: typeof data.unicodeName === 'string' ? data.unicodeName : '',
      handle: typeof data.handle === 'string' ? data.handle : '',
      registrar: registrar ? (vcard(registrar, 'fn') || vcard(registrar, 'org') || '') : '',
      registrarId: registrarId ? String(registrarId.identifier || '') : '',
      registrarRecord: related ? safeHttps(related.href) : '',
      abuseEmail: abuse ? vcard(abuse, 'email') : '',
      registered: event('registration'),
      expires: event('expiration'),
      changed: event('last changed'),
      transferred: event('transfer'),
      statuses: [...new Set(arr(data.status).filter(s => typeof s === 'string').map(s => s.toLowerCase()))],
      nameservers: [...new Set(arr(data.nameservers).map(n => n && n.ldhName).filter(n => typeof n === 'string').map(n => n.toLowerCase()))],
      dnssec: data.secureDNS && typeof data.secureDNS.delegationSigned === 'boolean' ? data.secureDNS.delegationSigned : null
    };
  }

  function verdict(result, now = Date.now()) {
    if (!result) return { code: 'unknown', label: 'Could not check', level: 'bad', detail: 'No result is available.' };
    if (result.kind === 'error') return { code: 'unknown', label: 'Could not check', level: 'bad', detail: result.message };
    if (result.kind === 'unsupported') return { code: 'unsupported', label: 'Not supported here', level: 'neutral', detail: result.message };
    if (result.kind === 'invalid') return { code: 'invalid', label: 'Invalid input', level: 'bad', detail: result.message };
    if (result.kind === 'cancelled') return { code: 'unknown', label: 'Check cancelled', level: 'bad', detail: 'This lookup was cancelled before a result was received.' };
    if (result.kind === 'notfound') return {
      code: 'not_found', label: 'Not found in registry', level: 'neutral',
      detail: 'The registry returned no record for this domain. It may be available to register, but it could also be reserved, premium, restricted, or a subdomain. Confirm with a registrar.'
    };
    const r = result.record;
    const st = new Set(r.statuses);
    const exp = r.expires ? Date.parse(r.expires) : null;
    const days = exp == null ? null : (exp >= now ? Math.ceil((exp - now) / DAY) : Math.floor((exp - now) / DAY));
    const make = (code, label, level, detail) => ({ code, label, level, detail, days });
    if (st.has('pending delete')) return make('pending_delete', 'Pending deletion', 'bad', 'The registry says this domain is pending deletion.');
    if (st.has('redemption period')) return make('redemption', 'Redemption period', 'bad', 'The owner may still be able to restore this domain through the registrar.');
    if (st.has('client hold') || st.has('server hold')) return make('on_hold', 'On hold', 'bad', 'This domain is on hold and is not activated in DNS. The owner should contact the registrar.');
    if (exp != null && exp <= now) return make('expired', 'Expiration date passed', 'bad', 'The recorded expiration date has passed. A grace period or renewal may still apply; check with the registrar.');
    if (exp != null && exp - now <= 30 * DAY) {
      return make('expiring', 'Expires within 30 days', 'warn', days <= 1 ? 'The recorded expiration is less than or about one day away.' : 'The recorded expiration is in ' + days + ' days.');
    }
    if (st.has('inactive')) return make('inactive', 'Registered · inactive', 'warn', 'The registry has a record, but the domain has no delegated nameservers.');
    if (st.has('pending transfer')) return make('pending_transfer', 'Transfer pending', 'warn', 'The registry reports a transfer in progress.');
    if (exp == null) return make('incomplete', 'Registered · expiry not published', 'warn', 'The registry found this domain but did not publish an expiration date, so its renewal status could not be checked.');
    if (!r.statuses.length) return make('incomplete', 'Registered · status not published', 'warn', 'The registry found this domain but did not publish domain status codes.');
    return make('registered', 'Registered', 'good', 'The registry returned a registration record, and its published expiration date is more than 30 days away.');
  }

  function summarize(results, now = Date.now()) {
    const counts = { total: results.length, attention: 0, registered: 0, notfound: 0, incomplete: 0 };
    for (const r of results) {
      const v = verdict(r, now);
      if (['unknown', 'unsupported', 'invalid'].includes(v.code)) counts.incomplete++;
      else if (v.code === 'not_found') counts.notfound++;
      else if (v.code === 'registered') counts.registered++;
      else counts.attention++;
    }
    let headline;
    if (!results.length) headline = 'No domains checked.';
    else {
      const parts = [];
      if (counts.attention) parts.push(counts.attention + ' need attention');
      if (counts.incomplete) parts.push(counts.incomplete + ' could not be checked here');
      if (counts.notfound) parts.push(counts.notfound + ' not found');
      if (counts.registered) parts.push(counts.registered + ' registered');
      headline = counts.total + (counts.total === 1 ? ' domain checked: ' : ' domains checked: ') + parts.join(' · ') + '.';
    }
    return { ...counts, headline };
  }

  function createClient(env = {}) {
    const fetcher = env.fetch || ((...a) => fetch(...a));
    const now = env.now || (() => Date.now());
    const sleep = env.sleep || ((ms, signal) => new Promise((resolve, reject) => {
      if (signal && signal.aborted) return reject(new LookupError('CANCELLED', 'Lookup cancelled.'));
      const timer = setTimeout(() => {
        if (signal) signal.removeEventListener('abort', abort);
        resolve();
      }, ms);
      function abort() { clearTimeout(timer); reject(new LookupError('CANCELLED', 'Lookup cancelled.')); }
      if (signal) signal.addEventListener('abort', abort, { once: true });
    }));
    const cache = new Map();
    const inflight = new Map();
    const backoff = new Map();
    let requests = [];

    function checkAbort(signal) {
      if (signal && signal.aborted) throw new LookupError('CANCELLED', 'Lookup cancelled.');
    }

    async function getJSON(url, options = {}) {
      const host = new URL(url).host;
      const key = host + '|keyless';
      const attempts = options.attempts || 3;
      const signal = options.signal;
      let last;
      for (let attempt = 0; attempt < attempts; attempt++) {
        checkAbort(signal);
        const until = backoff.get(key) || 0;
        const remaining = until - now();
        if (remaining > 0) {
          // An upstream server can block further calls. Do not send a request before its stated retry time.
          await sleep(Math.min(remaining, 60000), signal);
          if ((backoff.get(key) || 0) > now()) {
            const secs = Math.ceil((backoff.get(key) - now()) / 1000);
            throw new LookupError('UPSTREAM_RATE_LIMITED', host + ' is limiting requests. Try again in ' + secs + ' seconds.', host, secs);
          }
        }
        checkAbort(signal);
        const t = now();
        requests = requests.filter(x => t - x < 60000);
        if (requests.length >= 60) {
          const secs = Math.max(1, Math.ceil((60000 - (t - requests[0])) / 1000));
          throw new LookupError('CLIENT_RATE_LIMITED', 'This page has reached 60 requests in one minute. Try again in ' + secs + ' seconds.', host, secs);
        }
        requests.push(t);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), options.timeout || 12000);
        const onAbort = () => controller.abort();
        if (signal) signal.addEventListener('abort', onAbort, { once: true });
        let retry = false;
        let wait = null;
        try {
          const response = await fetcher(url, {
            method: 'GET',
            headers: { Accept: 'application/rdap+json, application/json' },
            credentials: 'omit',
            referrerPolicy: 'strict-origin-when-cross-origin',
            signal: controller.signal
          });
          if (response.status === 404 && options.allow404) {
            // Some registries return an RDAP error body; any HTTP 404 still means no record.
            return { notFound: true };
          }
          if (response.ok) {
            let data;
            try { data = await response.json(); }
            catch (err) {
              checkAbort(signal);
              throw new LookupError('INVALID_RESPONSE', host + ' returned an unreadable response.', host);
            }
            return { data };
          }
          const status = response.status;
          const retrySeconds = parseRetryAfter(response.headers.get('Retry-After'), now());
          if ([429, 500, 502, 503, 504].includes(status)) {
            retry = true;
            wait = retrySeconds;
            last = new LookupError(
              status === 429 ? 'UPSTREAM_RATE_LIMITED' : 'UPSTREAM_ERROR',
              host + (status === 429 ? ' is limiting requests.' : ' returned HTTP ' + status + '.') + ' The domain status is unknown.',
              host, retrySeconds == null ? null : Math.ceil(retrySeconds)
            );
            if (status === 429 || retrySeconds != null) {
              const delay = retrySeconds != null ? retrySeconds : Math.pow(2, attempt + 1);
              backoff.set(key, Math.max(backoff.get(key) || 0, now() + delay * 1000));
            }
          } else {
            throw new LookupError('UPSTREAM_HTTP_' + status, host + ' returned HTTP ' + status + '. The domain status is unknown.', host);
          }
        } catch (err) {
          checkAbort(signal);
          if (err instanceof LookupError) {
            if (err.code !== 'INVALID_RESPONSE') throw err;
            retry = true;
            last = err;
          } else {
            retry = true;
            last = new LookupError(
              controller.signal.aborted ? 'TIMEOUT' : 'NETWORK_ERROR',
              'Could not read a response from ' + host + '. The registry may be unavailable, limiting requests, or blocking browser access. The domain status is unknown.',
              host
            );
          }
        } finally {
          clearTimeout(timer);
          if (signal) signal.removeEventListener('abort', onAbort);
        }
        if (!retry || attempt === attempts - 1) throw last;
        // If the server asks for more than 60 seconds, stop rather than retrying too early or stalling the user.
        if (wait != null && wait > 60) throw last;
        const delay = Math.min(60, Math.max(wait || 0, wait != null ? 0 : Math.pow(2, attempt + 1)));
        await sleep(delay * 1000, signal);
      }
      throw last;
    }

    function cached(key) {
      const item = cache.get(key);
      if (!item) return null;
      if (item.expires <= now()) { cache.delete(key); return null; }
      return item.value;
    }

    function store(key, value, ttl) {
      if (cache.size >= 200) cache.delete(cache.keys().next().value);
      cache.set(key, { value, expires: now() + ttl });
    }

    async function one(domain, service, signal, force) {
      const url = service.rdap + 'domain/' + encodeURIComponent(domain);
      const host = new URL(url).host;
      if (!force) {
        const hit = cached(url);
        if (hit) return { ...hit, cached: true };
      }
      // Share identical concurrent requests across callers.
      if (inflight.has(url)) {
        const existing = inflight.get(url);
        return await existing;
      }
      const promise = (async () => {
        const response = await getJSON(url, { allow404: true, signal });
        const checkedAt = new Date(now()).toISOString();
        if (response.notFound) {
          const value = { kind: 'notfound', domain, source: url, checkedAt };
          store(url, value, MISSING_TTL);
          return value;
        }
        let record;
        try { record = parseRecord(response.data); }
        catch (_) { throw new LookupError('INVALID_RESPONSE', host + ' returned an unexpected registration record. The domain status is unknown.', host); }
        if (record.domain !== domain && (!record.unicodeName || record.unicodeName.toLowerCase() !== domain)) {
          throw new LookupError('MISMATCHED_RESPONSE', host + ' returned a record for a different domain. The requested domain status is unknown.', host);
        }
        const value = { kind: 'registered', domain, source: url, checkedAt, record };
        store(url, value, REGISTERED_TTL);
        return value;
      })();
      inflight.set(url, promise);
      try { return await promise; }
      finally { if (inflight.get(url) === promise) inflight.delete(url); }
    }

    async function lookup(item, directory, options = {}) {
      const domain = item.domain;
      const base = { domain, entered: item.entered || domain };
      const service = findService(directory.map, domain);
      const tld = domain.split('.').pop();
      if (!service) return {
        ...base, kind: 'unsupported', tld,
        message: 'IANA does not list an RDAP service for .' + tld + '. This tool cannot determine the registration status. Try ICANN Lookup or the registry itself.'
      };
      if (!service.supported) return {
        ...base, kind: 'unsupported', tld,
        message: 'IANA lists an RDAP service for .' + tld + ', but this page does not query that registry directly because browser access has not been verified. Use ICANN Lookup.'
      };
      try {
        let result = await one(domain, service, options.signal, options.force);
        if (result.kind === 'notfound') {
          const parts = domain.split('.');
          // For other endings, walk toward the parent domain to find a registered parent.
          for (let i = 1; parts.length - i >= 2 && i <= 4; i++) {
            const parent = parts.slice(i).join('.');
            if (SECOND_LEVEL.has(parent) || parent === service.tld) break;
            const p = await one(parent, service, options.signal, options.force);
            if (p.kind === 'registered') { result = p; break; }
          }
          if (result.kind === 'notfound' && parts.length > 5) {
            return { ...base, kind: 'error', message: 'No record was found within the parent-domain search limit. Enter the registered parent domain directly.', error: { error_code: 'INCOMPLETE_LOOKUP', retry_after_seconds: null, upstream_source: new URL(service.rdap).host } };
          }
        }
        return { ...result, entered: item.entered || domain, queried: domain };
      } catch (e) {
        if (e.code === 'CANCELLED') return { ...base, kind: 'cancelled', message: 'Lookup cancelled.' };
        return { ...base, kind: 'error', message: e instanceof LookupError ? e.message : 'The lookup could not be completed. The domain status is unknown.', error: errorPayload(e) };
      }
    }
    return { getJSON, lookup, clear: () => cache.clear(), cache, backoff };
  }

  function directoryFromLive(data, local) {
    if (!data || !Array.isArray(data.services) || typeof data.publication !== 'string') throw new Error('Invalid IANA directory');
    if (!local || !Array.isArray(local.supportedHosts)) throw new Error('No local allowlist');
    const allowed = new Set(local.supportedHosts);
    const items = [];
    for (const service of data.services) {
      if (!Array.isArray(service) || !Array.isArray(service[0]) || !Array.isArray(service[1])) continue;
      const urls = service[1].filter(u => typeof u === 'string' && /^https:\/\//i.test(u) && safeHttps(u));
      const base0 = urls[0] || service[1].find(u => typeof u === 'string' && /^http:\/\//i.test(u));
      if (!base0) continue;
      const rdap = base0.endsWith('/') ? base0 : base0 + '/';
      let supported = false;
      try {
        const u = new URL(rdap);
        supported = u.protocol === 'https:' && !u.port && !u.username && allowed.has(u.hostname);
      } catch (_) {}
      for (const t of service[0]) {
        if (typeof t === 'string') items.push({ tld: t.toLowerCase(), rdap, supported });
      }
    }
    if (items.length < 500) throw new Error('Incomplete IANA directory');
    return { ...local, publication: data.publication, items, totalCount: items.length, supportedCount: items.filter(i => i.supported).length };
  }

  function outputRow(r, now = Date.now()) {
    const v = verdict(r, now);
    const d = r.record || {};
    return {
      domain: r.domain,
      entered: r.entered || r.domain,
      verdict: v.code,
      summary: v.label,
      detail: v.detail,
      registrar: d.registrar || null,
      registrarId: d.registrarId || null,
      registered: d.registered || null,
      expires: d.expires || null,
      daysToExpiry: v.days == null ? null : v.days,
      lastChanged: d.changed || null,
      statuses: d.statuses || [],
      nameservers: d.nameservers || [],
      dnssec: d.dnssec == null ? null : d.dnssec,
      abuseEmail: d.abuseEmail || null,
      source: r.source || null,
      checkedAt: r.checkedAt || null,
      ...(r.error ? { error: r.error } : {})
    };
  }

  function csvCell(value) {
    let s = value == null ? '' : Array.isArray(value) ? value.join('; ') : typeof value === 'object' ? JSON.stringify(value) : String(value);
    if (/^[\s]*[=+\-@]/.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function toCSV(results, now = Date.now()) {
    const keys = ['domain','entered','verdict','summary','detail','registrar','registrarId','registered','expires','daysToExpiry','lastChanged','statuses','nameservers','dnssec','abuseEmail','source','checkedAt'];
    return [keys.join(','), ...results.map(r => {
      const row = outputRow(r, now);
      return keys.map(k => csvCell(row[k])).join(',');
    })].join('\r\n') + '\r\n';
  }

  function icsEscape(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
  }

  function foldICS(line) {
    const enc = new TextEncoder();
    let out = '', size = 0;
    for (const ch of line) {
      const n = enc.encode(ch).length;
      if (size + n > 75) { out += '\r\n '; size = 1; }
      out += ch; size += n;
    }
    return out;
  }

  function toICS(results, now = Date.now()) {
    const stamp = iso => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Panda Federation//Domain WHOIS Lookup//EN', 'CALSCALE:GREGORIAN'];
    for (const r of results) {
      if (r.kind !== 'registered' || !r.record.expires) continue;
      const d = r.record;
      const date = d.expires.slice(0, 10);
      const end = new Date(Date.parse(date + 'T00:00:00Z') + DAY).toISOString().slice(0, 10);
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + d.domain + '-' + date + '@pandafederation.com',
        'DTSTAMP:' + stamp(new Date(now).toISOString()),
        'DTSTART;VALUE=DATE:' + date.replace(/-/g, ''),
        'DTEND;VALUE=DATE:' + end.replace(/-/g, ''),
        'SUMMARY:' + icsEscape(d.domain + ' domain expires'),
        'DESCRIPTION:' + icsEscape('Recorded expiration: ' + d.expires + '. Registrar: ' + (d.registrar || 'not published') + '. Confirm renewal with your registrar. Source: ' + r.source),
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P30D', 'DESCRIPTION:' + icsEscape(d.domain + ' expires in 30 days'), 'END:VALARM',
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P7D', 'DESCRIPTION:' + icsEscape(d.domain + ' expires in 7 days'), 'END:VALARM',
        'END:VEVENT'
      );
    }
    lines.push('END:VCALENDAR');
    return lines.map(foldICS).join('\r\n') + '\r\n';
  }

  const api = {
    normalize, prepare, parseList, compareName, indexDirectory, findService, parseRetryAfter,
    parseRecord, verdict, summarize, createClient, directoryFromLive, outputRow, toCSV, toICS, csvCell,
    IANA, DIRECTORY_TTL
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    const $ = id => document.getElementById(id);
    const client = createClient();
    let directory = null, directoryPromise = null, directoryTime = 0;
    let results = [], controller = null, runId = 0, lastQuery = '';

    function el(tag, cls, text) {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text != null) node.textContent = text;
      return node;
    }
    function link(text, href, cls) {
      const a = el('a', cls, text);
      a.href = href;
      if (/^https:/i.test(href)) { a.target = '_blank'; a.rel = 'noopener'; }
      return a;
    }

    async function loadLocal() {
      const res = await fetch('domain-whois-data.json');
      if (!res.ok) throw new Error('Directory unavailable');
      const data = await res.json();
      if (!data || !Array.isArray(data.items) || !Array.isArray(data.supportedHosts)) throw new Error('Invalid directory');
      return data;
    }

    function loadDirectory() {
      if (directory && Date.now() - directoryTime < DIRECTORY_TTL) return Promise.resolve(directory);
      if (directoryPromise) return directoryPromise;
      directoryPromise = (async () => {
        let local = null;
        try { local = await loadLocal(); } catch (_) {}
        if (local) {
          directory = { ...local, map: indexDirectory(local.items) };
          directoryTime = Date.now();
          return directory;
        }
        throw new LookupError('DIRECTORY_UNAVAILABLE', 'The domain directory could not be loaded. Check your connection and try again.', 'pandafederation.com');
      })();
      directoryPromise = directoryPromise.finally(() => { directoryPromise = null; });
      return directoryPromise;
    }

    // Refresh the directory from IANA in the background on the first lookup.
    // The bundled official snapshot remains the fallback if IANA is unavailable.
    let liveAttempt = false;
    async function refreshLiveDirectory() {
      if (liveAttempt || !directory) return;
      liveAttempt = true;
      try {
        const response = await client.getJSON(IANA, { attempts: 1, timeout: 5000 });
        const live = directoryFromLive(response.data, directory);
        if (Date.parse(live.publication) >= Date.parse(directory.publication)) {
          directory = { ...live, map: indexDirectory(live.items) };
          renderDirectory();
        }
      } catch (_) {
        // Keep using the bundled IANA snapshot.
      }
    }

    function currentMode() {
      const checked = document.querySelector('input[name="whois-mode"]:checked');
      return checked ? checked.value : 'lookup';
    }

    function setMode(mode) {
      document.querySelectorAll('input[name="whois-mode"]').forEach(r => { r.checked = r.value === mode; });
      $('whois-compare').hidden = mode !== 'compare';
      $('whois-label').textContent = mode === 'compare' ? 'Name to compare' : 'Domain names or website URLs';
      $('whois-query').placeholder = mode === 'compare' ? 'e.g. pandafederation' : 'e.g. example.com, https://www.bbc.co.uk/news';
      $('whois-help').textContent = mode === 'compare'
        ? 'Enter one name and choose up to 10 endings. If you enter a full domain or URL, its main name is used.'
        : 'Check up to 10 domains at a time. Separate them with new lines, commas, or spaces. Internationalized domains and full URLs are accepted.';
    }

    function dateText(iso) {
      if (!iso) return 'Not published';
      return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
    }

    function ageText(iso) {
      if (!iso) return '';
      const days = Math.floor((Date.now() - Date.parse(iso)) / DAY);
      if (days < 0) return '';
      if (days >= 365) {
        const years = Math.floor(days / 365.2425);
        return years + (years === 1 ? ' year old' : ' years old');
      }
      return days + (days === 1 ? ' day old' : ' days old');
    }

    async function copy(text, target) {
      try {
        await navigator.clipboard.writeText(text);
        target.textContent = 'Copied.';
      } catch (_) {
        target.textContent = 'Copy failed. Select and copy the text manually.';
      }
    }

    function download(name, content, type) {
      const blob = new Blob([content], { type });
      const url = URL.createObjectURL(blob);
      const a = el('a');
      a.href = url; a.download = name;
      document.body.appendChild(a);
      a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function icannLink(domain) {
      return link('Open ICANN Lookup', 'https://lookup.icann.org/en/lookup?name=' + encodeURIComponent(domain), 'fr-secondary fr-small');
    }

    function renderCard(r) {
      const v = verdict(r);
      const card = el('article', 'fr-result whois-' + v.level);
      const badge = el('span', 'fr-badge whois-badge-' + v.level, v.label);
      card.appendChild(badge);
      let shown = r.domain;
      if (r.record && r.record.unicodeName && r.record.unicodeName.toLowerCase() !== r.domain) shown = r.record.unicodeName + ' (' + r.domain + ')';
      card.appendChild(el('h3', 'fr-title', shown));
      card.appendChild(el('p', 'fr-abstract', v.detail));
      if (r.entered && r.entered !== r.domain && r.kind === 'registered') {
        card.appendChild(el('p', 'fr-muted fr-help', 'You entered ' + r.entered + '. Showing the registered domain ' + r.domain + '.'));
      }
      if (r.kind === 'registered') {
        const d = r.record;
        const dl = el('dl', 'fr-meta');
        const expiryText = d.expires ? dateText(d.expires) + ' · ' + (v.days < 0 ? Math.abs(v.days) + ' days ago' : v.days === 0 ? 'expires today' : v.days + (v.days === 1 ? ' day left' : ' days left')) : 'Not published';
        const pairs = [
          ['Registrar', d.registrar ? d.registrar + (d.registrarId ? ' (IANA ID ' + d.registrarId + ')' : '') : 'Not published'],
          ['Registered', dateText(d.registered) + (ageText(d.registered) ? ' · ' + ageText(d.registered) : '')],
          ['Expires', expiryText],
          ['Last changed', dateText(d.changed)],
          ['Transfer lock', d.statuses.length ? (d.statuses.some(s => s === 'client transfer prohibited' || s === 'server transfer prohibited') ? 'Locked' : 'No transfer lock listed') : 'Not published'],
          ['DNSSEC', d.dnssec == null ? 'Not published' : d.dnssec ? 'Signed delegation' : 'Not signed']
        ];
        for (const [k, value] of pairs) {
          const div = el('div');
          div.appendChild(el('dt', '', k));
          div.appendChild(el('dd', '', value));
          dl.appendChild(div);
        }
        card.appendChild(dl);
        const details = el('details', 'fr-details');
        details.open = results.length === 1;
        details.appendChild(el('summary', '', 'Status codes, nameservers, and abuse contact'));
        const list = el('dl', 'fr-detail-list');
        const add = (k, content) => {
          list.appendChild(el('dt', '', k));
          const dd = el('dd');
          if (content instanceof Node) dd.appendChild(content); else dd.textContent = content;
          list.appendChild(dd);
        };
        if (d.statuses.length) {
          const ul = el('ul', 'whois-status-list');
          for (const s of d.statuses) {
            const li = el('li');
            li.appendChild(el('code', '', s));
            if (STATUS[s]) li.appendChild(document.createTextNode(' — ' + STATUS[s][1]));
            ul.appendChild(li);
          }
          add('Domain status', ul);
        } else add('Domain status', 'Not published');
        add('Nameservers', d.nameservers.length ? d.nameservers.join(', ') : 'Not published');
        add('Abuse contact', d.abuseEmail || 'Not published');
        if (d.transferred) add('Last transfer', dateText(d.transferred));
        if (d.handle) add('Registry handle', d.handle);
        details.appendChild(list);
        card.appendChild(details);
      }
      const actions = el('div', 'fr-row fr-card-actions');
      if (r.source && safeHttps(r.source)) actions.appendChild(link('Official RDAP record', safeHttps(r.source), 'fr-secondary fr-small'));
      if (r.kind === 'registered') {
        if (r.record.registrarRecord) actions.appendChild(link('Registrar RDAP record', r.record.registrarRecord, 'fr-secondary fr-small'));
        const c = el('button', 'fr-secondary fr-small', 'Copy summary');
        c.type = 'button';
        c.addEventListener('click', () => {
          const d = r.record;
          copy([
            r.domain + ': ' + v.label,
            'Registrar: ' + (d.registrar || 'Not published'),
            'Registered: ' + (d.registered || 'Not published'),
            'Expires: ' + (d.expires || 'Not published'),
            'Status: ' + (d.statuses.join(', ') || 'Not published'),
            'Nameservers: ' + (d.nameservers.join(', ') || 'Not published'),
            'Source: ' + r.source,
            'Checked: ' + r.checkedAt
          ].join('\n'), $('whois-copy-status'));
        });
        actions.appendChild(c);
        actions.appendChild(link('Check email security', '../email-security-checker/', 'fr-secondary fr-small'));
      } else if (r.kind !== 'invalid') {
        actions.appendChild(icannLink(r.domain));
      }
      if (r.kind === 'error' || r.kind === 'cancelled') {
        const retry = el('button', 'fr-secondary fr-small', 'Retry');
        retry.type = 'button';
        retry.disabled = !!controller;
        retry.addEventListener('click', () => retryOne(r));
        actions.appendChild(retry);
      }
      card.appendChild(actions);
      if (r.checkedAt) {
        card.appendChild(el('p', 'fr-muted fr-help', 'Checked ' + new Date(r.checkedAt).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' + (r.cached ? ' · cached result' : '') + ' · Dates shown in UTC'));
      }
      return card;
    }

    function filtered() {
      const filter = $('whois-filter').value;
      const sort = $('whois-sort').value;
      let out = results.filter(r => {
        const v = verdict(r);
        if (filter === 'attention') return ['registered'].includes(r.kind) && v.code !== 'registered';
        if (filter === 'registered') return r.kind === 'registered';
        if (filter === 'notfound') return r.kind === 'notfound';
        if (filter === 'unknown') return ['error', 'unsupported', 'invalid', 'cancelled'].includes(r.kind);
        return true;
      });
      const rank = { bad: 0, warn: 1, neutral: 2, good: 3 };
      if (sort === 'expiry') out = out.slice().sort((a, b) => {
        const x = a.record && a.record.expires ? Date.parse(a.record.expires) : Infinity;
        const y = b.record && b.record.expires ? Date.parse(b.record.expires) : Infinity;
        return x === y ? 0 : x < y ? -1 : 1;
      });
      else if (sort === 'severity') out = out.slice().sort((a, b) => rank[verdict(a).level] - rank[verdict(b).level]);
      else if (sort === 'domain') out = out.slice().sort((a, b) => a.domain.localeCompare(b.domain));
      return out;
    }

    function render() {
      $('whois-results-section').hidden = false;
      const box = $('whois-results');
      box.replaceChildren();
      const shown = filtered();
      for (const r of shown) box.appendChild(renderCard(r));
      if (!shown.length && results.length) box.appendChild(el('p', 'fr-muted', 'No results match this filter.'));
      const s = summarize(results);
      $('whois-stat-total').textContent = String(s.total);
      $('whois-stat-attention').textContent = String(s.attention);
      $('whois-stat-notfound').textContent = String(s.notfound);
      $('whois-stat-unknown').textContent = String(s.incomplete);
      $('whois-csv').disabled = !shown.length;
      $('whois-json').disabled = !shown.length;
      $('whois-ics').disabled = !shown.some(r => r.kind === 'registered' && r.record.expires);
      $('whois-share').disabled = !lastQuery;
      $('whois-export-note').textContent = shown.length !== results.length
        ? 'Exports include only the ' + shown.length + ' filtered results shown. The summary above covers every checked domain.'
        : 'Exports include the results shown. Calendar export includes only domains with a published expiration date.';
    }

    function setBusy(busy) {
      $('whois-submit').disabled = busy;
      $('whois-cancel').hidden = !busy;
    }

    async function run(items, bad = [], options = {}) {
      if (controller) controller.abort();
      const ctl = new AbortController();
      controller = ctl;
      const id = ++runId;
      results = [];
      $('whois-error').textContent = '';
      $('whois-copy-status').textContent = '';
      $('whois-filter').value = '';
      setBusy(true);
      $('whois-status').textContent = 'Checking official domain registries…';
      render();
      const invalid = bad.map(b => ({ kind: 'invalid', domain: b.input, entered: b.input, message: b.error.message, error: errorPayload(b.error) }));
      try {
        if (items.length) {
          await loadDirectory();
          const live = refreshLiveDirectory();
          await live;
        }
        if (id !== runId) return;
        if (ctl.signal.aborted) throw new LookupError('CANCELLED', 'Lookup cancelled.');
        const slots = new Array(items.length);
        let next = 0;
        const hostChains = new Map();
        const worker = async () => {
          while (next < items.length) {
            const i = next++;
            if (ctl.signal.aborted) {
              slots[i] = { ...items[i], kind: 'cancelled' };
            } else {
              const service = findService(directory.map, items[i].domain);
              const host = service ? new URL(service.rdap).host : '';
              const previous = hostChains.get(host) || Promise.resolve();
              const task = previous.catch(() => {}).then(() => {
                if (ctl.signal.aborted) return { ...items[i], kind: 'cancelled' };
                return client.lookup(items[i], directory, { signal: ctl.signal, force: options.force });
              });
              hostChains.set(host, task);
              slots[i] = await task;
            }
            if (id !== runId) return;
            results = [...slots.filter(Boolean), ...invalid];
            $('whois-status').textContent = 'Checked ' + slots.filter(Boolean).length + ' of ' + items.length + ' domains…';
            render();
          }
        };
        await Promise.all(Array.from({ length: Math.min(3, items.length) }, worker));
        if (id !== runId) return;
        results = [...slots.filter(Boolean), ...invalid];
        const summary = summarize(results).headline;
        $('whois-status').textContent = (ctl.signal.aborted ? 'Lookup cancelled. ' : '') + summary;
      } catch (e) {
        if (id !== runId) return;
        if (ctl.signal.aborted) {
          results = [...items.map(i => ({ ...i, kind: 'cancelled' })), ...invalid];
          $('whois-status').textContent = 'Lookup cancelled. ' + summarize(results).headline;
        } else {
          results = [...items.map(i => ({ ...i, kind: 'error', message: e.message, error: errorPayload(e) })), ...invalid];
          $('whois-status').textContent = summarize(results).headline;
        }
      } finally {
        if (id === runId) {
          controller = null;
          setBusy(false);
          render();
        }
      }
    }

    async function retryOne(r) {
      if (controller || !directory) return;
      const ctl = new AbortController();
      controller = ctl;
      setBusy(true);
      $('whois-status').textContent = 'Retrying ' + (r.queried || r.entered || r.domain) + '…';
      try {
        const domain = r.queried || r.entered || r.domain;
        const replacement = await client.lookup({ domain, entered: r.entered || domain }, directory, { signal: ctl.signal, force: true });
        const i = results.indexOf(r);
        if (i >= 0) results[i] = replacement;
      } finally {
        controller = null;
        setBusy(false);
        $('whois-status').textContent = summarize(results).headline;
        render();
      }
    }

    function submit(fresh = false) {
      $('whois-error').textContent = '';
      const mode = currentMode();
      const text = $('whois-query').value;
      let items, bad = [];
      try {
        if (mode === 'compare') {
          const endings = [...document.querySelectorAll('input[name="whois-ending"]:checked')].map(x => x.value);
          items = compareName(text, endings);
        } else {
          const parsed = parseList(text);
          items = parsed.good; bad = parsed.bad;
        }
      } catch (e) {
        $('whois-error').textContent = e.message;
        $('whois-query').focus();
        return;
      }
      // Share only validated domains; do not put invalid input or URL paths into the address bar.
      lastQuery = items.map(i => i.domain).join(',');
      const u = new URL(location.href);
      if (lastQuery) u.searchParams.set('q', lastQuery); else u.searchParams.delete('q');
      history.replaceState(null, '', u.pathname + u.search + u.hash);
      run(items, bad, { force: fresh });
    }

    function renderDirectory() {
      if (!directory) return;
      const q = $('whois-dir-q').value.trim().toLowerCase().replace(/^\./, '');
      const mode = $('whois-dir-filter').value;
      const matches = directory.items.filter(i => {
        if (mode === 'supported' && !i.supported) return false;
        if (mode === 'unsupported' && i.supported) return false;
        return !q || i.tld.includes(q) || i.rdap.toLowerCase().includes(q);
      });
      const limit = 40;
      const body = $('whois-dir-body');
      body.replaceChildren();
      for (const i of matches.slice(0, limit)) {
        const tr = el('tr');
        const th = el('th', '', '.' + i.tld); th.scope = 'row';
        tr.appendChild(th);
        tr.appendChild(el('td', '', i.supported ? 'Live lookup on this page' : 'Use ICANN Lookup'));
        const td = el('td'); td.appendChild(el('code', '', i.rdap)); tr.appendChild(td);
        body.appendChild(tr);
      }
      $('whois-dir-status').textContent = matches.length
        ? 'Showing ' + Math.min(limit, matches.length) + ' of ' + matches.length.toLocaleString('en-US') + ' matching endings.' + (matches.length > limit ? ' Type a more specific ending to narrow the list.' : '')
        : 'No matching ending is listed in the IANA RDAP directory.';
    }

    document.querySelectorAll('input[name="whois-mode"]').forEach(r => r.addEventListener('change', () => setMode(currentMode())));
    $('whois-form').addEventListener('submit', e => { e.preventDefault(); submit(false); });
    $('whois-refresh').addEventListener('click', () => submit(true));
    $('whois-cancel').addEventListener('click', () => { if (controller) controller.abort(); });
    $('whois-clear').addEventListener('click', () => {
      if (controller) controller.abort();
      controller = null; runId++;
      client.clear();
      results = []; lastQuery = '';
      $('whois-query').value = '';
      $('whois-error').textContent = '';
      $('whois-status').textContent = '';
      $('whois-results').replaceChildren();
      $('whois-results-section').hidden = true;
      setBusy(false);
      history.replaceState(null, '', location.pathname + location.hash);
      $('whois-query').focus();
    });
    document.querySelectorAll('[data-whois-example]').forEach(b => b.addEventListener('click', () => {
      setMode(b.dataset.whoisMode || 'lookup');
      $('whois-query').value = b.dataset.whoisExample;
      submit(false);
    }));
    $('whois-filter').addEventListener('change', render);
    $('whois-sort').addEventListener('change', render);
    $('whois-csv').addEventListener('click', () => download('domain-whois-results.csv', '\ufeff' + toCSV(filtered()), 'text/csv;charset=utf-8'));
    $('whois-json').addEventListener('click', () => download('domain-whois-results.json', JSON.stringify({ exportedAt: new Date().toISOString(), results: filtered().map(r => outputRow(r)) }, null, 2), 'application/json'));
    $('whois-ics').addEventListener('click', () => download('domain-expiration-dates.ics', toICS(filtered()), 'text/calendar;charset=utf-8'));
    $('whois-share').addEventListener('click', () => {
      if (lastQuery) copy('https://pandafederation.com/tools/domain-whois-lookup/?q=' + encodeURIComponent(lastQuery) + '#tracker', $('whois-copy-status'));
    });
    $('whois-copy-citation').addEventListener('click', () => copy($('whois-citation').textContent, $('whois-citation-status')));

    const dirSearch = () => loadDirectory().then(renderDirectory).catch(() => {
      $('whois-dir-status').textContent = 'The searchable directory could not be loaded. The common endings table above is still available.';
    });
    $('whois-dir-q').addEventListener('input', dirSearch);
    $('whois-dir-filter').addEventListener('change', dirSearch);
    $('whois-directory').addEventListener('toggle', () => { if ($('whois-directory').open) dirSearch(); });

    function fromURL() {
      const u = new URL(location.href);
      const q = u.searchParams.get('q');
      if (q) {
        setMode('lookup');
        $('whois-query').value = q.split(',').join('\n');
        submit(false);
      }
    }
    window.addEventListener('popstate', fromURL);
    setMode('lookup');
    fromURL();
  }
})();

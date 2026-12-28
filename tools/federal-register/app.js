(function (root) {
  'use strict';

  const API = 'https://www.federalregister.gov/api/v1/documents.json';
  const PAGE_SIZE = 20;
  const ALIASES = {
    'Environmental Protection Agency': 'EPA',
    'Food and Drug Administration': 'FDA',
    'Securities and Exchange Commission': 'SEC',
    'Federal Trade Commission': 'FTC',
    'Federal Communications Commission': 'FCC',
    'Health and Human Services Department': 'HHS Department of Health and Human Services',
    'Centers for Medicare & Medicaid Services': 'CMS Medicare Medicaid',
    'Centers for Disease Control and Prevention': 'CDC',
    'National Institutes of Health': 'NIH',
    'Internal Revenue Service': 'IRS',
    'Labor Department': 'DOL Department of Labor',
    'Transportation Department': 'DOT Department of Transportation',
    'Defense Department': 'DOD Department of Defense',
    'Energy Department': 'DOE Department of Energy',
    'Justice Department': 'DOJ Department of Justice',
    'Homeland Security Department': 'DHS Department of Homeland Security',
    'Agriculture Department': 'USDA Department of Agriculture',
    'Housing and Urban Development Department': 'HUD',
    'Consumer Financial Protection Bureau': 'CFPB',
    'Occupational Safety and Health Administration': 'OSHA',
    'Federal Aviation Administration': 'FAA',
    'Federal Emergency Management Agency': 'FEMA',
    'National Oceanic and Atmospheric Administration': 'NOAA',
    'Drug Enforcement Administration': 'DEA',
    'Veterans Affairs Department': 'VA Department of Veterans Affairs',
    'Small Business Administration': 'SBA',
    'Federal Energy Regulatory Commission': 'FERC',
    'Nuclear Regulatory Commission': 'NRC',
    'U.S. Citizenship and Immigration Services': 'USCIS',
    'National Highway Traffic Safety Administration': 'NHTSA',
    'Consumer Product Safety Commission': 'CPSC',
    'Education Department': 'Department of Education',
    'Commerce Department': 'Department of Commerce',
    'Interior Department': 'Department of the Interior',
    'State Department': 'Department of State',
    'Treasury Department': 'Department of the Treasury',
    'Fish and Wildlife Service': 'FWS',
    'Social Security Administration': 'SSA'
  };

  function norm(s) {
    return String(s == null ? '' : s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[‐-―]/g, '-');
  }

  function todayEastern(now) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(now || new Date());
    const get = t => parts.find(p => p.type === t).value;
    return get('year') + '-' + get('month') + '-' + get('day');
  }

  function dayNum(d) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return NaN;
    const [y, m, dd] = d.split('-').map(Number);
    return Date.UTC(y, m - 1, dd) / 86400000;
  }

  function addDays(d, n) {
    return new Date((dayNum(d) + n) * 86400000).toISOString().slice(0, 10);
  }

  function daysUntil(d, today) {
    return dayNum(d) - dayNum(today);
  }

  function formatDate(d) {
    if (!d || !Number.isFinite(dayNum(d))) return 'Not listed';
    return new Date(dayNum(d) * 86400000).toLocaleDateString('en-US', {
      timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric'
    });
  }

  function countdown(d, today) {
    if (!d) return '';
    const n = daysUntil(d, today);
    if (n === 0) return 'today';
    if (n === 1) return 'tomorrow';
    if (n > 1) return 'in ' + n.toLocaleString('en-US') + ' days';
    return n === -1 ? '1 day ago' : (-n).toLocaleString('en-US') + ' days ago';
  }

  function escapeRe(s) {
    return s.replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&');
  }

  // Pull CFR references out first so "21 CFR 820" matches part 820 exactly.
  function parseQuery(q) {
    const result = { terms: [], cfr: [] };
    let text = norm(q).trim();
    text = text.replace(/(^|\s)(-)?(\d{1,2})\s*(?:c\.?\s*f\.?\s*r\.?)\s*(?:part\s*)?(?:§+\s*)?(\d+[a-z]?)?(?:\.[\w-]+)?(?=$|[\s,;])/g,
      function (all, pre, neg, title, part) {
        result.cfr.push({ title: String(Number(title)), part: part || '', exclude: Boolean(neg) });
        return pre + ' ';
      });
    const re = /(-)?"([^"]+)"|(-)?([^\s"]+)/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      let value, exclude;
      if (m[2] !== undefined) {
        value = m[2].trim();
        exclude = Boolean(m[1]);
      } else {
        value = m[4];
        exclude = Boolean(m[3]);
      }
      if (value && value !== '-') result.terms.push({ value: value, exclude: exclude });
    }
    return result;
  }

  function prepare(items) {
    return items.map(function (it) {
      const agencies = (it.agencies || []).concat(it.parents || []);
      const aliases = agencies.map(a => ALIASES[a] || '').filter(Boolean);
      const text = norm([
        it.title, it.type, it.subtype, agencies.join(' ; '), aliases.join(' ; '),
        it.abstract, it.action, it.dates, it.id, it.citation,
        (it.dockets || []).join(' ; '), (it.rins || []).join(' ; '),
        (it.cfr || []).join(' ; '), (it.topics || []).join(' ; '),
        it.eo ? 'executive order ' + it.eo + ' EO ' + it.eo : ''
      ].join(' \n '));
      return { item: it, text: text };
    });
  }

  function matcher(value) {
    // Match from the start of a word; short acronyms and numbers must be whole words.
    const whole = value.length <= 3 || /^\d+$/.test(value);
    const start = /^[a-z0-9]/.test(value) ? '(?:^|[^a-z0-9])' : '';
    const end = whole && /[a-z0-9]$/.test(value) ? '(?=$|[^a-z0-9])' : '';
    return new RegExp(start + escapeRe(value).replace(/\s+/g, '\\s+') + end);
  }

  function matchesCfr(it, c) {
    return (it.cfr || []).some(function (ref) {
      const m = /^(\d+)\s+CFR(?:\s+(.+))?$/i.exec(ref);
      if (!m) return false;
      return String(Number(m[1])) === c.title && (!c.part || norm(m[2] || '') === c.part);
    });
  }

  function defaults() {
    return { q: '', view: 'all', type: '', agency: '', month: '', from: '', to: '', significant: false, sort: 'newest' };
  }

  function inRange(d, from, to) {
    return Boolean(d) && (!from || d >= from) && (!to || d <= to);
  }

  function filterItems(prepared, state, today) {
    const s = Object.assign(defaults(), state || {});
    const q = parseQuery(s.q);
    const terms = q.terms.map(t => ({ re: matcher(t.value), exclude: t.exclude }));
    const out = [];
    for (const p of prepared) {
      const it = p.item;
      if (s.type && it.type !== s.type) continue;
      if (s.significant && !it.significant) continue;
      if (s.agency && !(it.agencies || []).includes(s.agency) && !(it.parents || []).includes(s.agency)) continue;
      if (s.month && (it.effective || '').slice(0, 7) !== s.month) continue;
      let ok = true;
      switch (s.view) {
        case 'comments': ok = Boolean(it.comments && it.comments >= today); break;
        case 'comments7': ok = inRange(it.comments, today, addDays(today, 7)); break;
        case 'comments30': ok = inRange(it.comments, today, addDays(today, 30)); break;
        case 'effective': ok = it.type === 'Rule' && Boolean(it.effective && it.effective >= today); break;
        case 'effective7': ok = it.type === 'Rule' && inRange(it.effective, today, addDays(today, 7)); break;
        case 'effective30': ok = it.type === 'Rule' && inRange(it.effective, today, addDays(today, 30)); break;
      }
      if (!ok) continue;
      if (s.from || s.to) {
        let d = it.published;
        if (s.view.indexOf('comments') === 0) d = it.comments;
        else if (s.view.indexOf('effective') === 0) d = it.effective;
        if (!inRange(d, s.from, s.to)) continue;
      }
      if (s.from && s.to && s.from > s.to) continue;
      for (const t of terms) {
        const hit = t.re.test(p.text);
        if (hit === t.exclude) { ok = false; break; }
      }
      if (!ok) continue;
      for (const c of q.cfr) {
        if (matchesCfr(it, c) === c.exclude) { ok = false; break; }
      }
      if (ok) out.push(it);
    }
    return sortItems(out, s.sort, today);
  }

  function cmp(a, b) {
    a = String(a || ''); b = String(b || '');
    return a < b ? -1 : a > b ? 1 : 0;
  }

  function sortItems(items, sort, today) {
    const newest = (a, b) => cmp(b.published, a.published) || cmp(b.id, a.id);
    // Upcoming dates first (soonest), then past dates (most recent), then missing dates.
    const byDate = field => (a, b) => {
      const x = a[field], y = b[field];
      if (!x || !y) return x ? -1 : y ? 1 : newest(a, b);
      const xf = x >= today, yf = y >= today;
      if (xf !== yf) return xf ? -1 : 1;
      return (xf ? cmp(x, y) : cmp(y, x)) || newest(a, b);
    };
    const arr = items.slice();
    switch (sort) {
      case 'comments': return arr.sort(byDate('comments'));
      case 'effective': return arr.sort(byDate('effective'));
      case 'oldest': return arr.sort((a, b) => -newest(a, b));
      case 'title': return arr.sort((a, b) => a.title.localeCompare(b.title, 'en') || newest(a, b));
      default: return arr.sort(newest);
    }
  }

  function safeUrl(u, hosts) {
    try {
      const p = new URL(u);
      return p.protocol === 'https:' && hosts.includes(p.hostname) ? p.href : '';
    } catch (e) { return ''; }
  }

  function csvCell(v) {
    let s = Array.isArray(v) ? v.join('; ') : v == null ? '' : String(v);
    if (/^[\s]*[=+\-@]/.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function toCSV(items) {
    const cols = [
      ['Document number', 'id'], ['Type', 'type'], ['Subtype', 'subtype'], ['Title', 'title'],
      ['Agencies', 'agencies'], ['Published', 'published'], ['Effective', 'effective'],
      ['Comments close', 'comments'], ['Significant', 'significant'], ['Action', 'action'],
      ['Dates as published', 'dates'], ['Citation', 'citation'], ['CFR', 'cfr'],
      ['Dockets', 'dockets'], ['RINs', 'rins'], ['Abstract', 'abstract'],
      ['Federal Register URL', 'url'], ['PDF URL', 'pdf']
    ];
    const rows = [cols.map(c => csvCell(c[0])).join(',')];
    for (const it of items) rows.push(cols.map(c => csvCell(it[c[1]])).join(','));
    return '\uFEFF' + rows.join('\r\n') + '\r\n';
  }

  function icsEscape(s) {
    return String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
  }

  function foldICS(line) {
    const enc = new TextEncoder();
    let out = '', bytes = 0;
    for (const ch of line) {
      const n = enc.encode(ch).length;
      if (bytes + n > 75) {
        out += '\r\n ';
        bytes = 1;
      }
      out += ch;
      bytes += n;
    }
    return out;
  }

  function calendarEvents(items, today, view) {
    const events = [];
    for (const it of items) {
      const wantComments = !view || view.indexOf('effective') !== 0;
      const wantEffective = !view || view.indexOf('comments') !== 0;
      if (wantComments && it.comments && it.comments >= today) {
        events.push({ it: it, date: it.comments, kind: 'comments', label: 'Comments close' });
      }
      if (wantEffective && it.effective && it.effective >= today) {
        events.push({ it: it, date: it.effective, kind: 'effective', label: 'Effective date' });
      }
    }
    return events.sort((a, b) => cmp(a.date, b.date) || cmp(a.it.id, b.it.id));
  }

  function toICS(events, now) {
    const stamp = (now || new Date()).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Panda Federation//Federal Register Tracker//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    for (const e of events) {
      const it = e.it;
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + it.id.replace(/[^A-Za-z0-9-]/g, '') + '-' + e.kind + '@pandafederation.com',
        'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + e.date.replace(/-/g, ''),
        'DTEND;VALUE=DATE:' + addDays(e.date, 1).replace(/-/g, ''),
        'SUMMARY:' + icsEscape(e.label + ': ' + it.title),
        'DESCRIPTION:' + icsEscape([(it.agencies || []).join('; '), it.dates || '', 'Verify the official document: ' + it.url].filter(Boolean).join('\n')),
        'URL:' + it.url,
        'TRANSP:TRANSPARENT',
        'END:VEVENT'
      );
    }
    lines.push('END:VCALENDAR');
    return lines.map(foldICS).join('\r\n') + '\r\n';
  }

  const VIEWS = ['all', 'comments', 'comments7', 'comments30', 'effective', 'effective7', 'effective30'];
  const TYPES = ['', 'Rule', 'Proposed Rule', 'Notice', 'Presidential Document'];
  const SORTS = ['newest', 'oldest', 'comments', 'effective', 'title'];

  function readState(search) {
    const p = new URLSearchParams(search || '');
    const s = defaults();
    s.q = (p.get('q') || '').slice(0, 300);
    if (VIEWS.includes(p.get('view'))) s.view = p.get('view');
    if (TYPES.includes(p.get('type'))) s.type = p.get('type');
    if (SORTS.includes(p.get('sort'))) s.sort = p.get('sort');
    s.agency = (p.get('agency') || '').slice(0, 200);
    if (/^\d{4}-\d{2}$/.test(p.get('month') || '')) s.month = p.get('month');
    for (const k of ['from', 'to']) if (/^\d{4}-\d{2}-\d{2}$/.test(p.get(k) || '')) s[k] = p.get(k);
    s.significant = p.get('significant') === '1';
    return s;
  }

  function writeState(s) {
    const p = new URLSearchParams();
    const d = defaults();
    for (const k of Object.keys(d)) {
      if (s[k] && s[k] !== d[k]) p.set(k, s[k] === true ? '1' : s[k]);
    }
    return p.toString();
  }

  function cleanText(s) {
    return String(s == null ? '' : s)
      .replace(/<\/?(?:a|abbr|b|br|div|em|i|li|ol|p|span|strong|sub|sup|u|ul)(?:\s[^>]*)?\/?>/gi, ' ')
      .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'").replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ').trim();
  }

  function liveURL(query, type, order, page) {
    const p = new URLSearchParams();
    const q = String(query || '').trim();
    if (q) {
      // A bare Federal Register document number is looked up exactly.
      if (/^\d{4}-\d{4,6}$/.test(q)) {
        p.append('conditions[document_numbers][]', q);
      } else {
        p.append('conditions[term]', q);
      }
    }
    const types = { 'Rule': 'RULE', 'Proposed Rule': 'PRORULE', 'Notice': 'NOTICE', 'Presidential Document': 'PRESDOCU' };
    if (types[type]) p.append('conditions[type][]', types[type]);
    p.set('per_page', '20');
    p.set('page', String(page || 1));
    p.set('order', order === 'relevance' && q ? 'relevance' : 'newest');
    for (const f of ['document_number', 'title', 'type', 'subtype', 'abstract', 'agencies', 'publication_date',
      'effective_on', 'comments_close_on', 'docket_ids', 'regulation_id_numbers', 'html_url', 'pdf_url',
      'significant', 'action', 'dates', 'citation', 'topics', 'cfr_references', 'executive_order_number']) {
      p.append('fields[]', f);
    }
    return API + '?' + p.toString();
  }

  function normalizeLive(d) {
    const cfr = [];
    for (const c of d.cfr_references || []) {
      if (c.title == null) continue;
      const ref = c.title + ' CFR' + (c.part ? ' ' + c.part : '');
      if (!cfr.includes(ref)) cfr.push(ref);
    }
    return {
      id: cleanText(d.document_number),
      title: cleanText(d.title),
      type: cleanText(d.type),
      subtype: cleanText(d.subtype),
      agencies: (d.agencies || []).map(a => cleanText(a.name || a.raw_name)).filter(Boolean),
      parents: [],
      published: d.publication_date || '',
      effective: d.effective_on || '',
      comments: d.comments_close_on || '',
      significant: d.significant === true,
      action: cleanText(d.action),
      dates: cleanText(d.dates),
      abstract: cleanText(d.abstract),
      citation: cleanText(d.citation),
      dockets: (d.docket_ids || []).map(cleanText),
      rins: (d.regulation_id_numbers || []).map(r => cleanText(typeof r === 'object' && r ? r.regulation_id_number : r)),
      cfr: cfr,
      topics: (d.topics || []).map(cleanText),
      eo: cleanText(d.executive_order_number),
      url: safeUrl(d.html_url, ['www.federalregister.gov', 'federalregister.gov']),
      pdf: safeUrl(d.pdf_url, ['www.govinfo.gov', 'govinfo.gov', 'www.federalregister.gov'])
    };
  }

  const core = {
    norm, todayEastern, addDays, daysUntil, formatDate, countdown, parseQuery, prepare,
    filterItems, sortItems, toCSV, csvCell, calendarEvents, toICS, readState, writeState,
    defaults, liveURL, normalizeLive, safeUrl
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  if (typeof document === 'undefined') return;

  const $ = id => document.getElementById(id);
  let data = null, prepared = [], filtered = [], shown = 0;
  let state = readState(root.location.search);
  let timer = null;
  const liveCache = new Map();

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function link(text, url, cls) {
    const a = el('a', cls || '', text);
    a.href = url;
    a.rel = 'noopener';
    return a;
  }

  function excerpt(s, n) {
    if (!s || s.length <= n) return s || '';
    const cut = s.slice(0, n);
    const i = cut.lastIndexOf(' ');
    return cut.slice(0, i > n * 0.6 ? i : n) + '…';
  }

  function download(content, type, name) {
    const blob = new Blob([content], { type: type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copy(text, statusId) {
    try {
      await navigator.clipboard.writeText(text);
      $(statusId).textContent = 'Copied to clipboard.';
    } catch (e) {
      const t = el('textarea', 'fr-copy-buffer');
      t.value = text;
      t.setAttribute('readonly', '');
      document.body.appendChild(t);
      t.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      t.remove();
      $(statusId).textContent = ok ? 'Copied to clipboard.' : 'Copy failed. Select and copy the text manually.';
    }
  }

  function citation(it) {
    const agency = (it.agencies || [])[0] || 'U.S. Federal Government';
    return agency + ', "' + it.title + '," ' + (it.citation ? it.citation + ', ' : '') +
      'Federal Register document ' + it.id + ' (' + formatDate(it.published) + '). ' + it.url;
  }

  function card(it) {
    const today = todayEastern();
    const art = el('article', 'fr-result');
    const badges = el('div', 'fr-row');
    const typeClass = { 'Rule': 'fr-rule', 'Proposed Rule': 'fr-proposed', 'Notice': 'fr-notice', 'Presidential Document': 'fr-pres' }[it.type] || 'fr-notice';
    badges.appendChild(el('span', 'fr-badge ' + typeClass, it.subtype || it.type || 'Document'));
    if (it.significant) badges.appendChild(el('span', 'fr-badge fr-sig', 'Significant'));
    badges.appendChild(el('span', 'fr-muted', (it.agencies || []).join(' · ')));
    art.appendChild(badges);

    const h = el('h3', 'fr-title');
    const url = safeUrl(it.url, ['www.federalregister.gov', 'federalregister.gov']);
    if (url) h.appendChild(link(it.title, url));
    else h.textContent = it.title;
    art.appendChild(h);

    const meta = el('dl', 'fr-meta');
    function addMeta(label, value, sub) {
      const div = el('div');
      div.appendChild(el('dt', '', label));
      const dd = el('dd', '', value);
      if (sub) dd.appendChild(el('span', 'fr-countdown', ' (' + sub + ')'));
      div.appendChild(dd);
      meta.appendChild(div);
    }
    addMeta('Published', formatDate(it.published), it.published > today ? 'upcoming issue' : '');
    addMeta('Effective', formatDate(it.effective), countdown(it.effective, today));
    addMeta('Comments close', formatDate(it.comments), countdown(it.comments, today));
    art.appendChild(meta);

    if (it.abstract) art.appendChild(el('p', 'fr-abstract', excerpt(it.abstract, 360)));

    const details = el('details', 'fr-details');
    details.appendChild(el('summary', '', 'Details, dates and identifiers'));
    // Build detail content only when opened to keep rendering fast.
    details.addEventListener('toggle', function () {
      if (!details.open || details.childElementCount > 1) return;
      const dl = el('dl', 'fr-detail-list');
      const rows = [
        ['Abstract', it.abstract],
        ['Action', it.action],
        ['Dates as published', it.dates],
        ['Parent departments', (it.parents || []).join('; ')],
        ['Document number', it.id],
        ['Citation', it.citation],
        ['Executive order', it.eo],
        ['CFR references', (it.cfr || []).join('; ')],
        ['Docket IDs', (it.dockets || []).join('; ')],
        ['RINs', (it.rins || []).join('; ')],
        ['Topics', (it.topics || []).join('; ')]
      ];
      for (const [k, v] of rows) {
        if (!v) continue;
        dl.appendChild(el('dt', '', k));
        dl.appendChild(el('dd', '', v));
      }
      details.appendChild(dl);
    });
    art.appendChild(details);

    const actions = el('div', 'fr-row fr-card-actions');
    if (url) actions.appendChild(link('Read official document', url, 'fr-secondary fr-small'));
    const pdf = safeUrl(it.pdf, ['www.govinfo.gov', 'govinfo.gov', 'www.federalregister.gov']);
    if (pdf) actions.appendChild(link('PDF', pdf, 'fr-secondary fr-small'));
    const events = calendarEvents([it], today, '');
    if (events.length) {
      const b = el('button', 'fr-secondary fr-small', 'Add dates to calendar');
      b.type = 'button';
      b.addEventListener('click', () => download(toICS(events), 'text/calendar;charset=utf-8', 'federal-register-' + it.id + '.ics'));
      actions.appendChild(b);
    }
    const c = el('button', 'fr-secondary fr-small', 'Copy citation');
    c.type = 'button';
    const local = el('span', 'fr-muted');
    local.setAttribute('role', 'status');
    c.addEventListener('click', async function () {
      try {
        await navigator.clipboard.writeText(citation(it));
        local.textContent = 'Citation copied.';
      } catch (e) {
        local.textContent = citation(it);
      }
    });
    actions.appendChild(c);
    actions.appendChild(local);
    art.appendChild(actions);
    return art;
  }

  const controls = {
    q: 'fr-q', view: 'fr-view', type: 'fr-type', agency: 'fr-agency', month: 'fr-month',
    from: 'fr-from', to: 'fr-to', sort: 'fr-sort'
  };

  function syncControls() {
    for (const [k, id] of Object.entries(controls)) {
      const c = $(id);
      if (c.tagName === 'SELECT' && state[k] && !Array.from(c.options).some(o => o.value === state[k])) {
        // Preserve an unknown shared value rather than silently showing a different filter.
        const o = el('option', '', state[k]);
        o.value = state[k];
        c.appendChild(o);
      }
      c.value = state[k];
    }
    $('fr-significant').checked = state.significant;
  }

  function readControls() {
    for (const [k, id] of Object.entries(controls)) state[k] = $(id).value;
    state.significant = $('fr-significant').checked;
  }

  function renderMore() {
    const frag = document.createDocumentFragment();
    const end = Math.min(filtered.length, shown + PAGE_SIZE);
    for (let i = shown; i < end; i++) frag.appendChild(card(filtered[i]));
    $('fr-results').appendChild(frag);
    shown = end;
    $('fr-more').hidden = shown >= filtered.length;
    $('fr-more').textContent = 'Show more (' + (filtered.length - shown).toLocaleString('en-US') + ' remaining)';
  }

  function update(push) {
    if (!data) return;
    clearTimeout(timer);
    const today = todayEastern();
    filtered = filterItems(prepared, state, today);
    shown = 0;
    $('fr-results').replaceChildren();
    const invalid = state.from && state.to && state.from > state.to;
    $('fr-status').textContent = invalid
      ? 'The start date is after the end date. Change the date range.'
      : filtered.length.toLocaleString('en-US') + ' of ' + data.items.length.toLocaleString('en-US') +
        ' documents match' + (filtered.length ? '.' : '. Try fewer words, reset the filters, or search the full archive below.');
    $('fr-retry').hidden = true;
    renderMore();

    const basis = state.view.indexOf('comments') === 0 ? 'comment deadline' :
      state.view.indexOf('effective') === 0 ? 'effective date' : 'publication date';
    $('fr-range-label').textContent = 'Date range based on: ' + basis;

    const events = calendarEvents(filtered, today, state.view);
    $('fr-csv').disabled = !filtered.length;
    $('fr-json').disabled = !filtered.length;
    $('fr-ics').disabled = !events.length || events.length > 300;
    $('fr-export-note').textContent = events.length > 300
      ? 'Calendar export is limited to 300 upcoming dates; this selection has ' + events.length.toLocaleString('en-US') + '. Narrow the filters to export a calendar.'
      : 'Exports include all matching documents. Calendar export includes ' + events.length.toLocaleString('en-US') + ' upcoming date' + (events.length === 1 ? '' : 's') + '.';

    const current = writeState(state);
    for (const b of document.querySelectorAll('[data-fr-preset]')) {
      const active = writeState(preset(b.getAttribute('data-fr-preset'))) === current;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    if (push !== false) {
      const url = root.location.pathname + (current ? '?' + current : '') + root.location.hash;
      root.history.replaceState(null, '', url);
    }
  }

  function nextJanuary(today) {
    const y = Number(today.slice(0, 4));
    return (today.slice(5, 7) === '01' ? y : y + 1) + '-01';
  }

  function preset(name) {
    const s = defaults();
    const today = todayEastern();
    switch (name) {
      case 'closing': s.view = 'comments7'; s.sort = 'comments'; break;
      case 'proposed': s.view = 'comments'; s.type = 'Proposed Rule'; s.sort = 'comments'; break;
      case 'effective': s.view = 'effective30'; s.sort = 'effective'; break;
      case 'january': s.type = 'Rule'; s.month = nextJanuary(today); s.sort = 'effective'; break;
      case 'significant': s.significant = true; break;
      case 'executive': s.type = 'Presidential Document'; break;
      case 'health': s.agency = 'Health and Human Services Department'; break;
      case 'medicare': s.q = 'Medicare'; break;
    }
    return s;
  }

  function fillOptions() {
    const agencies = new Map();
    const months = new Map();
    for (const it of data.items) {
      for (const a of new Set((it.agencies || []).concat(it.parents || []))) agencies.set(a, (agencies.get(a) || 0) + 1);
      if (it.effective) {
        const m = it.effective.slice(0, 7);
        months.set(m, (months.get(m) || 0) + 1);
      }
    }
    const ag = $('fr-agency');
    for (const a of Array.from(agencies.keys()).sort((x, y) => x.localeCompare(y, 'en'))) {
      const o = el('option', '', a + ' (' + agencies.get(a).toLocaleString('en-US') + ')');
      o.value = a;
      ag.appendChild(o);
    }
    const mo = $('fr-month');
    for (const m of Array.from(months.keys()).sort()) {
      const label = new Date(dayNum(m + '-01') * 86400000).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
      const o = el('option', '', label + ' (' + months.get(m).toLocaleString('en-US') + ')');
      o.value = m;
      mo.appendChild(o);
    }
    const jan = nextJanuary(todayEastern());
    const jb = document.querySelector('[data-fr-preset="january"]');
    if (jb) {
      jb.textContent = 'Final rules effective January ' + jan.slice(0, 4);
      jb.hidden = !months.has(jan);
    }
  }

  function renderStats() {
    const today = todayEastern();
    const items = data.items;
    $('fr-stat-total').textContent = items.length.toLocaleString('en-US');
    $('fr-stat-comments').textContent = items.filter(i => i.comments && i.comments >= today).length.toLocaleString('en-US');
    $('fr-stat-effective').textContent = items.filter(i => i.type === 'Rule' && i.effective && i.effective >= today).length.toLocaleString('en-US');
    $('fr-stat-sig').textContent = items.filter(i => i.significant).length.toLocaleString('en-US');
    const age = daysUntil(today, data.updated);
    $('fr-snapshot').textContent = 'Snapshot: ' + formatDate(data.updated) + ' · Official FederalRegister.gov data' +
      (age > 10 ? ' · This snapshot is more than 10 days old; use the live archive search for newer documents.' : '');
  }

  async function load() {
    $('fr-status').textContent = 'Loading official Federal Register documents…';
    try {
      const r = await fetch('federal-register-data.json');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json();
      if (!d || !Array.isArray(d.items)) throw new Error('Invalid data');
      data = d;
      prepared = prepare(d.items);
      fillOptions();
      renderStats();
      syncControls();
      update(false);
    } catch (e) {
      $('fr-status').textContent = 'The snapshot could not be loaded. Retry, or use the live archive search below.';
      $('fr-retry').hidden = false;
    }
  }

  $('fr-form').addEventListener('submit', function (e) {
    e.preventDefault();
    readControls();
    update();
  });
  $('fr-q').addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(() => { readControls(); update(); }, 120);
  });
  for (const [k, id] of Object.entries(controls)) {
    if (k === 'q') continue;
    $(id).addEventListener('change', function () {
      readControls();
      if (k === 'view') {
        if (state.view.indexOf('comments') === 0) state.sort = 'comments';
        else if (state.view.indexOf('effective') === 0) state.sort = 'effective';
        $('fr-sort').value = state.sort;
      }
      update();
    });
  }
  $('fr-significant').addEventListener('change', () => { readControls(); update(); });
  $('fr-reset').addEventListener('click', () => { state = defaults(); syncControls(); update(); });
  for (const b of document.querySelectorAll('[data-fr-preset]')) {
    b.addEventListener('click', function () {
      state = preset(b.getAttribute('data-fr-preset'));
      syncControls();
      update();
    });
  }
  $('fr-more').addEventListener('click', renderMore);
  $('fr-retry').addEventListener('click', load);
  root.addEventListener('popstate', function () {
    state = readState(root.location.search);
    syncControls();
    update(false);
  });

  $('fr-csv').addEventListener('click', () => download(toCSV(filtered), 'text/csv;charset=utf-8', 'federal-register-' + todayEastern() + '.csv'));
  $('fr-json').addEventListener('click', () => download(JSON.stringify({
    source: data.source, sourceUrl: data.sourceUrl, snapshot: data.updated, count: filtered.length, items: filtered
  }, null, 2), 'application/json', 'federal-register-' + todayEastern() + '.json'));
  $('fr-ics').addEventListener('click', function () {
    const events = calendarEvents(filtered, todayEastern(), state.view);
    if (events.length && events.length <= 300) download(toICS(events), 'text/calendar;charset=utf-8', 'federal-register-dates-' + todayEastern() + '.ics');
  });
  $('fr-share').addEventListener('click', function () {
    readControls();
    update();
    const qs = writeState(state);
    copy('https://pandafederation.com/tools/federal-register/' + (qs ? '?' + qs : '') + '#tracker', 'fr-copy-status');
  });
  $('fr-copy-page').addEventListener('click', () => copy($('fr-page-citation').textContent.trim(), 'fr-page-copy-status'));

  // Live search across the full Federal Register archive.
  let liveController = null, liveSeq = 0;
  let live = { query: '', type: '', order: 'relevance', page: 1 };

  async function runLive(page) {
    if (liveController) liveController.abort();
    const controller = new AbortController();
    liveController = controller;
    const seq = ++liveSeq;
    live.page = page;
    const timeout = setTimeout(() => controller.abort(), 20000);
    $('fr-live-status').textContent = 'Searching FederalRegister.gov…';
    $('fr-live-prev').disabled = true;
    $('fr-live-next').disabled = true;
    const reqUrl = liveURL(live.query, live.type, live.order, page);
    try {
      const now = Date.now();
      const cached = liveCache.get(reqUrl);
      let d;
      if (cached && cached.expires > now) {
        d = cached.data;
      } else {
        const r = await fetch(reqUrl, { signal: controller.signal, credentials: 'omit' });
        if (r.status === 429 || r.status === 503) {
          const ra = Number(r.headers.get('Retry-After') || 0);
          const err = new Error(
            'FederalRegister.gov rate limit reached' + (ra > 0 ? ' (retry after ' + Math.round(ra) + 's)' : '')
          );
          err.status = r.status;
          throw err;
        }
        if (!r.ok) throw new Error('HTTP ' + r.status);
        d = await r.json();
        if (!d || typeof d.count !== 'number') throw new Error('Unexpected response');
        if (liveCache.size >= 100) liveCache.delete(liveCache.keys().next().value);
        liveCache.set(reqUrl, { data: d, expires: now + 300000 });
      }
      if (seq !== liveSeq) return;
      const items = (d.results || []).map(normalizeLive);
      const frag = document.createDocumentFragment();
      for (const it of items) frag.appendChild(card(it));
      $('fr-live-results').replaceChildren(frag);
      const total = d.count;
      const pages = Math.min(Number(d.total_pages) || 0, 100);
      $('fr-live-status').textContent = total
        ? (total >= 10000 ? '10,000+' : total.toLocaleString('en-US')) + ' live result' + (total === 1 ? '' : 's') +
          ' from FederalRegister.gov · page ' + page + (pages ? ' of ' + pages.toLocaleString('en-US') : '')
        : 'No documents found in the Federal Register. Try a different keyword or document type.';
      $('fr-live-pager').hidden = !items.length;
      $('fr-live-prev').disabled = page <= 1;
      $('fr-live-next').disabled = !d.next_page_url || page >= 100;
    } catch (e) {
      if (seq !== liveSeq) return;
      $('fr-live-results').replaceChildren();
      $('fr-live-pager').hidden = true;
      $('fr-live-status').textContent = (e && (e.status === 429 || e.status === 503))
        ? e.message + '. Try again shortly, or open the official search link below.'
        : 'FederalRegister.gov did not respond' +
          (e && e.name === 'AbortError' ? ' in time' : '') + '. Try again, or open the official search link below.';
    } finally {
      clearTimeout(timeout);
    }
    const official = new URL('https://www.federalregister.gov/documents/search');
    if (live.query) official.searchParams.set('conditions[term]', live.query);
    $('fr-live-official').href = official.href;
  }

  function startLive() {
    const q = $('fr-live-q').value.trim();
    if (!q && !$('fr-live-type').value) {
      $('fr-live-status').textContent = 'Enter a keyword, phrase, or document number, or choose a document type.';
      $('fr-live-q').focus();
      return;
    }
    live = { query: q, type: $('fr-live-type').value, order: $('fr-live-order').value, page: 1 };
    runLive(1);
  }

  $('fr-live-form').addEventListener('submit', function (e) { e.preventDefault(); startLive(); });
  $('fr-live-prev').addEventListener('click', () => { if (live.page > 1) runLive(live.page - 1); });
  $('fr-live-next').addEventListener('click', () => runLive(live.page + 1));
  $('fr-to-live').addEventListener('click', function () {
    readControls();
    $('fr-live-q').value = state.q;
    $('fr-live-type').value = state.type;
    $('live-search').scrollIntoView({ behavior: root.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    if (state.q || state.type) startLive();
    else $('fr-live-q').focus({ preventScroll: true });
  });

  load();
})(typeof window !== 'undefined' ? window : globalThis);

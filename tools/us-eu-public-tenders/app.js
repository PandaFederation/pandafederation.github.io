(() => {
  'use strict';
  const $ = (id) => document.getElementById('uet-' + id);
  const DAY = 86400000;
  const PAGE = 20;
  const STORE = 'pandafederation-us-eu-tenders-saved';
  const fields = ['q', 'source', 'location', 'code', 'deadline', 'setaside', 'type', 'department', 'sort', 'locationBasis', 'contract'];
  const defaults = { q: '', source: '', location: '', code: '', deadline: '', setaside: '', type: '', department: '', sort: 'newest', locationBasis: 'either', contract: '' };
  const presets = {
    small: { source: 'US', setaside: 'ANY' },
    it: { source: 'US', code: '5415' },
    construction: { source: 'EU', code: '45' },
    medical: { source: 'EU', code: '331' },
    closing: { deadline: '7', sort: 'deadline' },
    sources: { source: 'US', type: 'Sources Sought' }
  };
  const states = {
    AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',DC:'District of Columbia',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming',PR:'Puerto Rico',GU:'Guam',VI:'US Virgin Islands',MP:'Northern Mariana Islands',AS:'American Samoa'
  };

  let data = null;
  let items = [];
  let filtered = [];
  let shown = PAGE;
  let activePreset = '';
  let saved = new Set();
  let storageOK = true;
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) || '[]');
    if (Array.isArray(raw)) saved = new Set(raw.filter((x) => typeof x === 'string'));
  } catch (_) { storageOK = false; }

  const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const fmt = (n) => n.toLocaleString('en-US');

  function endTime(value, source) {
    if (!value) return NaN;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      // Date-only records remain open through the end of that calendar day.
      const [y, m, d] = value.split('-').map(Number);
      const zone = source === 'US' ? 'America/New_York' : 'Europe/Brussels';
      const guess = Date.UTC(y, m - 1, d, 23, 59, 59);
      try {
        const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' }).formatToParts(new Date(guess));
        const off = (parts.find((p) => p.type === 'timeZoneName') || {}).value || 'GMT';
        const mm = off.match(/GMT([+-])(\d{2}):?(\d{2})?/);
        if (mm) {
          const mins = (Number(mm[2]) * 60 + Number(mm[3] || 0)) * (mm[1] === '-' ? -1 : 1);
          return guess - mins * 60000;
        }
      } catch (_) { /* fall through */ }
      return guess;
    }
    return Date.parse(value);
  }

  function currentDeadline(item, now) {
    const list = item._deadlines;
    return list.find((d) => d.time > now) || list[list.length - 1];
  }

  function dateLabel(value) {
    if (!value) return 'Not listed';
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return new Date(value + 'T12:00:00Z').toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
    }
    const t = Date.parse(value);
    if (!Number.isFinite(t)) return value;
    return new Date(t).toLocaleString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  }

  function countryName(c) { return (data && data.countryNames && data.countryNames[c]) || c; }
  function stateName(s) { return states[s] ? states[s] + ' (' + s + ')' : s; }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function safeUrl(u) {
    try {
      const p = new URL(u);
      return p.protocol === 'https:' && (p.hostname === 'sam.gov' || p.hostname === 'ted.europa.eu') ? p.href : '';
    } catch (_) { return ''; }
  }

  function fillSelect(id, first, entries, groups) {
    const sel = $(id);
    sel.replaceChildren(new Option(first, ''));
    if (groups) {
      for (const [label, list] of groups) {
        const g = document.createElement('optgroup');
        g.label = label;
        for (const [v, t] of list) g.appendChild(new Option(t, v));
        sel.appendChild(g);
      }
    } else {
      for (const [v, t] of entries) sel.appendChild(new Option(t, v));
    }
  }

  function counted(map, key) { map.set(key, (map.get(key) || 0) + 1); }
  function sortedEntries(map, label) {
    return [...map.entries()].map(([k, n]) => [k, label(k) + ' (' + fmt(n) + ')', label(k)])
      .sort((a, b) => a[2].localeCompare(b[2])).map(([k, t]) => [k, t]);
  }

  function populate() {
    const countries = new Map(), usStates = new Map(), sets = new Map(), types = new Map(), deps = new Map();
    for (const i of items) {
      if (i.source === 'EU') for (const c of i.countries || []) counted(countries, c);
      if (i.source === 'US') {
        for (const s of new Set([i.state, i.officeState].filter(Boolean))) counted(usStates, s);
        if (i.setAsideCode && i.setAsideCode !== 'NONE') counted(sets, i.setAsideCode);
        if (i.department) counted(deps, i.department);
      }
      if (i.type) counted(types, i.type);
    }
    fillSelect('location', 'All locations', null, [
      ['US states and regions', sortedEntries(usStates, stateName).map(([k, t]) => ['us:' + k, t])],
      ['European buyer countries', sortedEntries(countries, countryName).map(([k, t]) => ['eu:' + k, t])]
    ]);
    const labels = new Map(items.filter((i) => i.setAsideCode).map((i) => [i.setAsideCode, i.setAside || i.setAsideCode]));
    fillSelect('setaside', 'Any set-aside status', [
      ['ANY', 'Any small-business or other set-aside'],
      ...sortedEntries(sets, (k) => labels.get(k)),
      ['NONE', 'No set-aside used'],
      ['UNLISTED', 'Set-aside not listed']
    ]);
    fillSelect('type', 'All notice types', sortedEntries(types, (k) => k));
    fillSelect('department', 'All US departments', sortedEntries(deps, (k) => k));
  }

  function parseQuery(q) {
    const out = [];
    const re = /(-?)"([^"]+)"|(-?)([^\s"]+)/g;
    let m;
    while ((m = re.exec(q)) !== null) {
      if (m[2] !== undefined) out.push({ text: norm(m[2]), exclude: m[1] === '-' });
      else {
        let t = m[4];
        let exclude = false;
        if (t.length > 1 && t.startsWith('-')) { exclude = true; t = t.slice(1); }
        if (t) out.push({ text: norm(t), exclude });
      }
    }
    return out;
  }

  function state() {
    const s = {};
    for (const f of fields) s[f] = $(f).value;
    s.closed = $('closed').checked;
    s.saved = $('saved').checked;
    return s;
  }

  function setState(s) {
    for (const f of fields) {
      const node = $(f);
      const v = s[f] != null ? String(s[f]) : defaults[f];
      node.value = v;
      if (node.tagName === 'SELECT' && node.value !== v) node.value = defaults[f];
    }
    $('closed').checked = !!s.closed;
    $('saved').checked = !!s.saved;
    if (s.closed || s.saved || (s.contract || '') || (s.locationBasis && s.locationBasis !== 'either')) $('more-filters').open = true;
  }

  function readURL() {
    const p = new URLSearchParams(location.search);
    const s = {};
    for (const f of fields) if (p.has(f)) s[f] = p.get(f).slice(0, 300);
    s.closed = p.get('closed') === '1';
    s.saved = p.get('saved') === '1';
    setState(s);
  }

  function writeURL() {
    const s = state();
    const p = new URLSearchParams();
    for (const f of fields) if (s[f] && s[f] !== defaults[f]) p.set(f, s[f]);
    if (s.closed) p.set('closed', '1');
    if (s.saved) p.set('saved', '1');
    const qs = p.toString();
    try { history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash); } catch (_) { /* ignore */ }
  }

  function apply(resetPage = true) {
    if (!data) return;
    if (resetPage) shown = PAGE;
    const s = state();
    const now = Date.now();
    const terms = parseQuery(s.q);
    const codes = s.code.toUpperCase().replace(/\b(NAICS|CPV)\b/g, '').split(/[\s,;]+/).map((c) => c.trim()).filter(Boolean);
    filtered = items.filter((i) => {
      const d = currentDeadline(i, now);
      const open = d.time > now;
      if (!s.closed && !open) return false;
      if (s.saved && !saved.has(i.id)) return false;
      if (s.source && i.source !== s.source) return false;
      if (s.location) {
        const kind = s.location.slice(0, 3);
        const val = s.location.slice(3);
        if (kind === 'eu:') {
          if (i.source !== 'EU' || !(i.countries || []).includes(val)) return false;
        } else {
          if (i.source !== 'US') return false;
          const perf = i.state === val;
          const office = i.officeState === val;
          if (s.locationBasis === 'performance' ? !perf : s.locationBasis === 'office' ? !office : !(perf || office)) return false;
        }
      }
      if (codes.length && !(i.codes || []).some((c) => codes.some((p) => c.toUpperCase().startsWith(p)))) return false;
      if (s.deadline && (!open || d.time > now + Number(s.deadline) * DAY)) return false;
      if (s.setaside) {
        if (i.source !== 'US') return false;
        const c = i.setAsideCode || '';
        if (s.setaside === 'ANY') { if (!c || c === 'NONE') return false; }
        else if (s.setaside === 'UNLISTED') { if (c) return false; }
        else if (c !== s.setaside) return false;
      }
      if (s.type && i.type !== s.type) return false;
      if (s.department && i.department !== s.department) return false;
      if (s.contract && (i.source !== 'EU' || !(i.contractType || '').split('; ').includes(s.contract))) return false;
      for (const t of terms) {
        const hit = i._text.includes(t.text);
        if (t.exclude ? hit : !hit) return false;
      }
      return true;
    });

    const newest = (a, b) => (b.published || '').localeCompare(a.published || '') || a._order - b._order;
    filtered.sort((a, b) => {
      if (s.sort === 'deadline') return currentDeadline(a, now).time - currentDeadline(b, now).time || newest(a, b);
      if (s.sort === 'latest') return currentDeadline(b, now).time - currentDeadline(a, now).time || newest(a, b);
      if (s.sort === 'title') return a.title.localeCompare(b.title) || newest(a, b);
      return newest(a, b);
    });

    let us = 0, eu = 0, soon = 0, savedCount = 0;
    for (const i of items) {
      const d = currentDeadline(i, now);
      if (saved.has(i.id)) savedCount++;
      if (d.time > now) {
        if (i.source === 'US') us++; else eu++;
        if (d.time <= now + 7 * DAY) soon++;
      }
    }
    $('stat-us').textContent = fmt(us);
    $('stat-eu').textContent = fmt(eu);
    $('stat-soon').textContent = fmt(soon);
    $('stat-saved').textContent = fmt(savedCount);
    for (const b of document.querySelectorAll('[data-uet-preset]')) b.setAttribute('aria-pressed', String(b.dataset.uetPreset === activePreset));
    writeURL();
    render();
  }

  function money(i) {
    if (typeof i.value !== 'number') return '';
    try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: i.currency, maximumFractionDigits: 2 }).format(i.value); }
    catch (_) { return fmt(i.value) + ' ' + (i.currency || ''); }
  }

  function persist() {
    try { localStorage.setItem(STORE, JSON.stringify([...saved])); storageOK = true; }
    catch (_) { storageOK = false; }
  }

  function card(i, now) {
    const d = currentDeadline(i, now);
    const art = el('article', 'fr-result' + (saved.has(i.id) ? ' fr-saved' : ''));
    const badges = el('div', 'fr-row');
    badges.appendChild(el('span', 'fr-badge ' + (i.source === 'US' ? 'fr-us' : 'fr-eu'), i.source === 'US' ? 'US · SAM.gov' : 'Europe · TED'));
    if (i.type) badges.appendChild(el('span', 'fr-badge fr-notice', i.type));
    if (i.setAsideCode && i.setAsideCode !== 'NONE') badges.appendChild(el('span', 'fr-badge fr-rule', i.setAside || i.setAsideCode));
    if (i.contractType) badges.appendChild(el('span', 'fr-badge fr-notice', i.contractType.charAt(0).toUpperCase() + i.contractType.slice(1)));
    art.appendChild(badges);

    const h = el('h3', 'fr-title');
    const url = safeUrl(i.url);
    if (url) {
      const a = el('a', '', i.title);
      a.href = url; a.target = '_blank'; a.rel = 'noopener';
      h.appendChild(a);
    } else h.textContent = i.title;
    art.appendChild(h);

    let buyer = i.buyer || 'Buyer not listed';
    if (i.source === 'US' && i.department && i.department !== i.buyer) buyer += ' · ' + i.department;
    if (i.source === 'EU') buyer += ' · ' + (i.countries || []).map(countryName).join(', ');
    art.appendChild(el('p', 'fr-buyer', buyer));

    let countdown;
    let cls = 'fr-deadline';
    if (d.time <= now) { countdown = 'Closed'; cls += ' fr-closed'; }
    else {
      const left = d.time - now;
      if (left < DAY) countdown = 'Closes in ' + Math.max(1, Math.ceil(left / 3600000)) + ' hr';
      else {
        const days = Math.floor(left / DAY);
        countdown = days + (days === 1 ? ' day left' : ' days left');
      }
      if (left <= 7 * DAY) cls += ' fr-soon';
    }
    art.appendChild(el('p', cls, 'Deadline: ' + dateLabel(d.value) + ' · ' + countdown));

    if (i.description) {
      const desc = i.description.length > 260 ? i.description.slice(0, 260).replace(/\s+\S*$/, '') + '…' : i.description;
      art.appendChild(el('p', 'fr-abstract', desc));
    }

    const meta = el('dl', 'fr-meta');
    const addMeta = (k, v) => {
      const box = el('div');
      box.appendChild(el('dt', '', k));
      box.appendChild(el('dd', '', v || 'Not listed'));
      meta.appendChild(box);
    };
    addMeta('Published', dateLabel(i.published));
    const codes = i.codes || [];
    addMeta(i.source === 'US' ? 'NAICS' : 'CPV', codes.length ? codes.slice(0, 4).join(', ') + (codes.length > 4 ? ' +' + (codes.length - 4) + ' more' : '') : '');
    if (i.source === 'US') addMeta('Place of performance', i.location);
    else addMeta('Estimated value', money(i));
    art.appendChild(meta);

    const details = el('details', 'fr-details');
    details.appendChild(el('summary', '', 'Notice details'));
    const dl = el('dl', 'fr-detail-list');
    const add = (k, v) => { if (v) { dl.appendChild(el('dt', '', k)); dl.appendChild(el('dd', '', v)); } };
    add('Notice ID', i.noticeId);
    add('Solicitation number', i.reference);
    add('Original title', i.originalTitle);
    add('Department', i.department);
    add('Contracting office', i.office);
    add('Contracting office location', i.officeLocation);
    add('Set-aside', i.source === 'US' ? (i.setAside || 'Not listed') : '');
    add('Product service code', i.psc);
    if (codes.length > 4) add('All industry codes', codes.join(', '));
    add('Procedure', i.procedure);
    add('Deadline as published', i._deadlines.map((x) => x.value).join('; '));
    add('Description excerpt', i.description);
    details.appendChild(dl);
    art.appendChild(details);

    const actions = el('div', 'fr-row fr-card-actions');
    if (url) {
      const a = el('a', 'fr-secondary fr-small', i.source === 'US' ? 'Open official SAM.gov notice' : 'Open official TED notice');
      a.href = url; a.target = '_blank'; a.rel = 'noopener';
      actions.appendChild(a);
    }
    const save = el('button', 'fr-secondary fr-small', saved.has(i.id) ? 'Saved ✓' : 'Save notice');
    save.type = 'button';
    save.dataset.save = i.id;
    save.setAttribute('aria-pressed', String(saved.has(i.id)));
    save.setAttribute('aria-label', (saved.has(i.id) ? 'Remove saved notice: ' : 'Save notice: ') + i.title);
    save.addEventListener('click', () => {
      if (saved.has(i.id)) saved.delete(i.id); else saved.add(i.id);
      persist();
      const keep = shown;
      apply(false);
      shown = keep;
      render();
      const again = [...document.querySelectorAll('[data-save]')].find((b) => b.dataset.save === i.id);
      if (again) again.focus({ preventScroll: true });
      else document.getElementById('uet-results-heading')?.focus();
      if (!storageOK) $('copy-status').textContent = 'Browser storage is unavailable; saved notices will last only while this page is open.';
    });
    actions.appendChild(save);
    const cal = el('button', 'fr-secondary fr-small', 'Add deadline to calendar');
    cal.type = 'button';
    cal.addEventListener('click', () => download(calendar([i]), 'tender-' + i.id + '.ics', 'text/calendar;charset=utf-8'));
    actions.appendChild(cal);
    art.appendChild(actions);
    return art;
  }

  function render() {
    const now = Date.now();
    const box = $('results');
    const frag = document.createDocumentFragment();
    for (const i of filtered.slice(0, shown)) frag.appendChild(card(i, now));
    box.replaceChildren(frag);
    if (!filtered.length) {
      const empty = el('div', 'fr-panel');
      empty.appendChild(el('p', '', $('saved').checked && !saved.size
        ? 'You have not saved any notices yet. Use Save notice on a result to build a shortlist.'
        : 'No notices match these filters. Try fewer keywords, remove a filter, or search the official SAM.gov or TED websites.'));
      box.appendChild(empty);
    }
    $('status').textContent = filtered.length
      ? 'Showing ' + fmt(Math.min(shown, filtered.length)) + ' of ' + fmt(filtered.length) + ' matching notices.'
      : 'No matching notices.';
    $('more').hidden = shown >= filtered.length;
    $('more').textContent = 'Show ' + fmt(Math.min(PAGE, Math.max(0, filtered.length - shown))) + ' more';
    for (const id of ['csv', 'json', 'ics']) $(id).disabled = !filtered.length;
    $('export-note').textContent = filtered.length ? 'Exports include all ' + fmt(filtered.length) + ' matching notices, not only those displayed.' : '';
  }

  function download(content, name, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function plain(i) {
    const out = {};
    for (const [k, v] of Object.entries(i)) if (!k.startsWith('_')) out[k] = v;
    return out;
  }

  function csvCell(v) {
    let s = Array.isArray(v) ? v.join('; ') : v == null ? '' : String(v);
    if (typeof v !== 'number' && /^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function csv(list) {
    const cols = [
      ['Source', (i) => i.source === 'US' ? 'SAM.gov' : 'EU TED'],
      ['Notice ID', (i) => i.noticeId], ['Title', (i) => i.title],
      ['Buyer', (i) => i.buyer], ['Department', (i) => i.department],
      ['Contracting office', (i) => i.office],
      ['Buyer country', (i) => (i.countries || []).map(countryName).join('; ')],
      ['Place of performance', (i) => i.location],
      ['Contracting office location', (i) => i.officeLocation],
      ['Notice type', (i) => i.type], ['Published', (i) => i.published],
      ['Deadline', (i) => currentDeadline(i, Date.now()).value],
      ['Other upcoming deadlines', (i) => i._deadlines.filter((d) => d.time > Date.now()).slice(1).map((d) => d.value)],
      ['NAICS or CPV', (i) => i.codes], ['PSC', (i) => i.psc],
      ['Set-aside', (i) => i.setAside], ['Solicitation number', (i) => i.reference],
      ['Contract type', (i) => i.contractType], ['Procedure', (i) => i.procedure],
      ['Estimated value', (i) => i.value], ['Currency', (i) => i.currency],
      ['Description excerpt', (i) => i.description], ['Official URL', (i) => i.url]
    ];
    return '\ufeff' + [cols.map((c) => csvCell(c[0])).join(','), ...list.map((i) => cols.map((c) => csvCell(c[1](i))).join(','))].join('\r\n') + '\r\n';
  }

  function icsEscape(s) {
    return String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
  }

  function fold(line) {
    const enc = new TextEncoder();
    let out = '', part = '', bytes = 0;
    for (const ch of line) {
      const n = enc.encode(ch).length;
      if (bytes + n > 75) { out += part + '\r\n '; part = ''; bytes = 1; }
      part += ch; bytes += n;
    }
    return out + part;
  }

  function stamp(t) { return new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z'); }

  function calendar(list) {
    const now = Date.now();
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Panda Federation//US and EU Public Tenders//EN', 'CALSCALE:GREGORIAN'];
    for (const i of list) {
      const ds = i._deadlines.filter((d) => d.time > now);
      for (const d of (ds.length ? ds : i._deadlines.slice(-1))) {
        lines.push('BEGIN:VEVENT', 'UID:' + i.id + '-' + stamp(d.time) + '@pandafederation.com', 'DTSTAMP:' + stamp(now));
        if (/^\d{4}-\d{2}-\d{2}$/.test(d.value)) {
          const day = d.value.replace(/-/g, '');
          const next = new Date(d.value + 'T00:00:00Z');
          next.setUTCDate(next.getUTCDate() + 1);
          lines.push('DTSTART;VALUE=DATE:' + day, 'DTEND;VALUE=DATE:' + next.toISOString().slice(0, 10).replace(/-/g, ''));
        } else {
          lines.push('DTSTART:' + stamp(d.time), 'DTEND:' + stamp(d.time));
        }
        lines.push('SUMMARY:' + icsEscape('Tender deadline: ' + i.title),
          'DESCRIPTION:' + icsEscape((i.buyer || '') + '\nConfirm details on the official notice: ' + i.url),
          'URL:' + i.url, 'END:VEVENT');
      }
    }
    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }

  async function copy(text, status) {
    try {
      await navigator.clipboard.writeText(text);
      $(status).textContent = 'Copied.';
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.className = 'fr-copy-buffer';
      document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
      ta.remove();
      $(status).textContent = ok ? 'Copied.' : 'Could not copy automatically. Copy it manually: ' + text;
    }
  }

  async function load() {
    $('retry').hidden = true;
    $('status').textContent = 'Loading official government tenders…';
    try {
      let resp;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          resp = await fetch('us-eu-tenders-data.json', { cache: 'no-cache' });
          if (resp.ok) break;
          if (resp.status < 500 && resp.status !== 429) break;
        } catch (err) {
          if (attempt === 2) throw err;
        }
        await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
      }
      if (!resp || !resp.ok) throw new Error('HTTP ' + (resp ? resp.status : 'error'));
      data = await resp.json();
      if (!data || !Array.isArray(data.items)) throw new Error('Invalid snapshot');
      items = data.items.map((i, idx) => {
        const ds = [i.deadline, ...(i.otherDeadlines || [])].filter(Boolean)
          .map((value) => ({ value, time: endTime(value, i.source) }))
          .filter((d) => Number.isFinite(d.time)).sort((a, b) => a.time - b.time);
        const text = [i.title, i.originalTitle, i.buyer, i.department, i.office, i.location, i.officeLocation,
          i.state && states[i.state], i.officeState && states[i.officeState],
          ...(i.countries || []).map(countryName), i.noticeId, i.reference, ...(i.codes || []),
          i.psc, i.setAside, i.type, i.description].filter(Boolean).join(' ');
        return Object.assign({}, i, { _deadlines: ds.length ? ds : [{ value: '', time: 0 }], _text: norm(text), _order: idx });
      });
      populate();
      readURL();
      const age = Date.now() - Date.parse(data.generatedAt);
      $('snapshot').textContent = 'Snapshot: ' + dateLabel(data.updated) + ' · Official SAM.gov and TED data' +
        (age > 10 * DAY ? ' · This snapshot is more than 10 days old; check the official sites for newer notices.' : '');
      apply();
    } catch (err) {
      data = null;
      $('status').textContent = 'Could not load the tender snapshot. Retry, or open the official SAM.gov and TED websites linked below.';
      $('retry').hidden = false;
    }
  }

  let timer;
  $('form').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(timer); apply(); });
  $('form').addEventListener('input', (e) => {
    activePreset = '';
    if (e.target.matches('input[type="search"], input[type="text"]')) {
      clearTimeout(timer);
      timer = setTimeout(() => apply(), 150);
    }
  });
  $('form').addEventListener('change', (e) => {
    if (!e.target.matches('input[type="search"], input[type="text"]')) {
      activePreset = '';
      clearTimeout(timer);
      apply();
    }
  });
  $('reset').addEventListener('click', () => { activePreset = ''; setState({}); apply(); });
  for (const b of document.querySelectorAll('[data-uet-preset]')) {
    b.addEventListener('click', () => {
      activePreset = b.dataset.uetPreset;
      setState(presets[activePreset]);
      apply();
    });
  }
  $('more').addEventListener('click', () => {
    const before = shown;
    shown += PAGE;
    render();
    const next = $('results').children[before];
    const link = next && next.querySelector('h3 a');
    if (link) link.focus({ preventScroll: true });
  });
  $('retry').addEventListener('click', load);
  const suffix = () => (data && data.updated ? data.updated : 'snapshot');
  $('csv').addEventListener('click', () => download(csv(filtered), 'us-eu-tenders-' + suffix() + '.csv', 'text/csv;charset=utf-8'));
  $('json').addEventListener('click', () => download(JSON.stringify({ snapshot: data.updated, sources: data.sources, totalCount: filtered.length, items: filtered.map(plain) }, null, 2), 'us-eu-tenders-' + suffix() + '.json', 'application/json'));
  $('ics').addEventListener('click', () => download(calendar(filtered), 'us-eu-tender-deadlines-' + suffix() + '.ics', 'text/calendar;charset=utf-8'));
  $('share').addEventListener('click', () => { writeURL(); copy(location.href, 'copy-status'); });
  $('copy-citation').addEventListener('click', () => copy($('citation').textContent, 'citation-status'));
  window.addEventListener('popstate', () => { if (data) { activePreset = ''; readURL(); apply(); } });
  load();
})();

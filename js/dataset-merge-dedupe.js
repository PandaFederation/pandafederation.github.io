/* Free In-Browser CSV & JSON Dataset Merge, Dedupe & Clean — Panda Federation */
(function () {
  "use strict";

  const state = {
    sources: [], // { id, name, format, rows: Array<Record<string,string>> }
    headers: [],
    selectedKeys: new Set(),
    cleanRows: [],
    stats: { inRows: 0, dupes: 0, emptyDropped: 0, outRows: 0 },
  };

  const $ = (id) => document.getElementById(id);

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function parseCSV(text) {
    const rows = [];
    let row = [];
    let cur = "";
    let inQuotes = false;
    const src = String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (inQuotes) {
        if (ch === '"') {
          if (src[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(cur);
        cur = "";
      } else if (ch === "\n") {
        row.push(cur);
        rows.push(row);
        row = [];
        cur = "";
      } else {
        cur += ch;
      }
    }
    if (cur.length > 0 || row.length > 0) {
      row.push(cur);
      rows.push(row);
    }
    const nonBlank = rows.filter((r) => r.some((c) => c.trim() !== ""));
    if (nonBlank.length === 0) return [];
    const headers = nonBlank[0].map((h, idx) => h.trim() || "col_" + (idx + 1));
    return nonBlank.slice(1).map((r) => {
      const obj = {};
      for (let i = 0; i < headers.length; i++) {
        obj[headers[i]] = r[i] != null ? String(r[i]) : "";
      }
      return obj;
    });
  }

  function parseInput(text) {
    const trimmed = String(text || "").trim();
    if (!trimmed) return { format: "empty", rows: [] };
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed);
        const arr = Array.isArray(parsed) ? parsed : [parsed];
        return {
          format: "JSON",
          rows: arr.filter((x) => x && typeof x === "object").map((obj) => {
            const flat = {};
            for (const [k, v] of Object.entries(obj)) {
              flat[k] = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
            }
            return flat;
          }),
        };
      } catch (_) {
        // Try JSONL
        const lines = trimmed.split(/\r?\n/).filter((l) => l.trim());
        const out = [];
        let ok = true;
        for (const l of lines) {
          try {
            const obj = JSON.parse(l);
            if (obj && typeof obj === "object" && !Array.isArray(obj)) {
              const flat = {};
              for (const [k, v] of Object.entries(obj)) {
                flat[k] = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
              }
              out.push(flat);
            } else {
              ok = false;
              break;
            }
          } catch (e) {
            ok = false;
            break;
          }
        }
        if (ok && out.length) return { format: "JSONL", rows: out };
      }
    }
    return { format: "CSV", rows: parseCSV(trimmed) };
  }

  function normDomain(val) {
    return String(val || "")
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .replace(/\/.*$/, "")
      .replace(/\s+/g, "");
  }

  function recomputeHeaders() {
    const seen = new Set();
    const list = [];
    for (const src of state.sources) {
      for (const r of src.rows) {
        for (const k of Object.keys(r)) {
          if (!seen.has(k)) {
            seen.add(k);
            list.push(k);
          }
        }
      }
    }
    state.headers = list;
    // Prune invalid selected keys
    for (const k of Array.from(state.selectedKeys)) {
      if (!seen.has(k)) state.selectedKeys.delete(k);
    }
    if (state.selectedKeys.size === 0 && list.length > 0) {
      const preferred = list.find((h) => /^(email|e-mail|domain|id|url)$/i.test(h));
      if (preferred) state.selectedKeys.add(preferred);
    }
  }

  function renderSources() {
    const wrap = $("dmd-sources");
    if (!state.sources.length) {
      wrap.innerHTML = '<p class="dmd-empty-note">No datasets loaded yet. Drop CSV/JSON files above, paste data, or click <strong>Load sample datasets</strong>.</p>';
      return;
    }
    wrap.innerHTML = state.sources
      .map(
        (s) =>
          '<span class="dmd-chip">' +
          "<strong>" + esc(s.name) + "</strong> · " + esc(s.format) + " · " + s.rows.length + " rows " +
          '<button type="button" class="dmd-chip-x" data-remove="' + esc(s.id) + '" aria-label="Remove ' + esc(s.name) + '">×</button>' +
          "</span>"
      )
      .join("");
  }

  function renderKeyPills() {
    const wrap = $("dmd-keys");
    if (!state.headers.length) {
      wrap.innerHTML = '<span class="dmd-empty-note">Load at least one dataset to pick deduplication key columns.</span>';
      return;
    }
    const fullActive = state.selectedKeys.size === 0;
    let html =
      '<button type="button" class="hts-pill' +
      (fullActive ? " is-active" : "") +
      '" data-key="__FULL__">Full row match</button>';
    for (const h of state.headers) {
      const active = state.selectedKeys.has(h);
      html +=
        '<button type="button" class="hts-pill' +
        (active ? " is-active" : "") +
        '" data-key="' +
        esc(h) +
        '">' +
        esc(h) +
        "</button>";
    }
    wrap.innerHTML = html;
  }

  function runMerge() {
    const optTrim = $("opt-trim").checked;
    const optLowerKey = $("opt-lower").checked;
    const optNormEmail = $("opt-email").checked;
    const optNormDomain = $("opt-domain").checked;
    const optStripEmpty = $("opt-empty").checked;
    const optFillBlanks = $("opt-merge-fields").checked;
    const keepLast = $("opt-keep").value === "last";

    let inRows = 0;
    let emptyDropped = 0;
    let dupes = 0;
    const map = new Map();
    const order = [];

    for (const src of state.sources) {
      for (const raw of src.rows) {
        inRows++;
        const row = {};
        let hasAny = false;
        for (const h of state.headers) {
          let v = raw[h] != null ? String(raw[h]) : "";
          if (optTrim) v = v.trim();
          if (optNormEmail && /email|e-mail/i.test(h) && v) v = v.trim().toLowerCase();
          if (optNormDomain && /(domain|website|url|site)/i.test(h) && v) v = normDomain(v);
          if (v !== "") hasAny = true;
          row[h] = v;
        }
        if (optStripEmpty && !hasAny) {
          emptyDropped++;
          continue;
        }
        const keyCols = state.selectedKeys.size > 0 ? Array.from(state.selectedKeys) : state.headers;
        const key = keyCols
          .map((c) => {
            const v = row[c] || "";
            return optLowerKey ? v.toLowerCase() : v;
          })
          .join("\u001F");

        if (!map.has(key)) {
          map.set(key, row);
          order.push(key);
        } else {
          dupes++;
          const prev = map.get(key);
          if (keepLast) {
            if (optFillBlanks) {
              for (const h of state.headers) {
                if (!row[h] && prev[h]) row[h] = prev[h];
              }
            }
            map.set(key, row);
          } else if (optFillBlanks) {
            for (const h of state.headers) {
              if (!prev[h] && row[h]) prev[h] = row[h];
            }
          }
        }
      }
    }

    state.cleanRows = order.map((k) => map.get(k));
    state.stats = { inRows, dupes, emptyDropped, outRows: state.cleanRows.length };
    renderStats();
    renderPreview();
  }

  function renderStats() {
    $("stat-sources").textContent = String(state.sources.length);
    $("stat-in").textContent = String(state.stats.inRows);
    $("stat-dupes").textContent = String(state.stats.dupes);
    $("stat-out").textContent = String(state.stats.outRows);
    const hasOut = state.cleanRows.length > 0;
    $("btn-dl-csv").disabled = !hasOut;
    $("btn-dl-json").disabled = !hasOut;
    $("btn-copy-csv").disabled = !hasOut;
  }

  function renderPreview() {
    const thead = $("dmd-thead");
    const tbody = $("dmd-tbody");
    const note = $("dmd-preview-note");
    if (!state.cleanRows.length) {
      thead.innerHTML = "";
      tbody.innerHTML = '<tr><td class="hts-empty">Clean merged rows will appear here.</td></tr>';
      note.textContent = "";
      return;
    }
    const q = ($("dmd-filter").value || "").trim().toLowerCase();
    const filtered = q
      ? state.cleanRows.filter((r) => state.headers.some((h) => (r[h] || "").toLowerCase().includes(q)))
      : state.cleanRows;
    const shown = filtered.slice(0, 100);
    thead.innerHTML = "<tr>" + state.headers.map((h) => "<th>" + esc(h) + "</th>").join("") + "</tr>";
    tbody.innerHTML = shown
      .map(
        (r) =>
          "<tr>" +
          state.headers.map((h) => "<td>" + esc(r[h] || "") + "</td>").join("") +
          "</tr>"
      )
      .join("");
    note.textContent =
      "Showing " + shown.length + " of " + filtered.length + " clean rows" + (q ? " (filtered)" : "") + ".";
  }

  function toCSV(headers, rows) {
    const cell = (v) => {
      const s = String(v == null ? "" : v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return [headers.map(cell).join(",")]
      .concat(rows.map((r) => headers.map((h) => cell(r[h])).join(",")))
      .join("\n");
  }

  function downloadFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function addSource(name, text) {
    const parsed = parseInput(text);
    if (!parsed.rows.length) return false;
    state.sources.push({
      id: "src-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      name,
      format: parsed.format,
      rows: parsed.rows,
    });
    recomputeHeaders();
    renderSources();
    renderKeyPills();
    runMerge();
    return true;
  }

  function loadSamples() {
    state.sources = [];
    state.selectedKeys.clear();
    const csvSample = [
      "email,name,company,website,phone",
      "alice@acme.io,Alice Chen,Acme Corp,https://www.acme.io/about,555-0101",
      "BOB@GLOBEX.COM,Bob Rivera,Globex Inc,http://globex.com/,",
      "carol@northwind.dev,Carol Wu,Northwind,,555-0142",
      "alice@acme.io,Alice Chen,Acme Corp,acme.io,",
      ",,,,",
    ].join("\n");
    const jsonSample = JSON.stringify(
      [
        { email: "bob@globex.com", name: "Bob Rivera", company: "Globex Inc", website: "www.globex.com", phone: "555-0199", tier: "Enterprise" },
        { email: "dan@initech.co", name: "Dan Patel", company: "Initech", website: "https://initech.co", phone: "555-0188", tier: "Growth" },
        { email: "  CAROL@northwind.dev ", name: "Carol Wu", company: "Northwind Labs", website: "northwind.dev", tier: "Pro" },
      ],
      null,
      2
    );
    addSource("crm-export.csv", csvSample);
    addSource("webinar-leads.json", jsonSample);
  }

  function init() {
    const drop = $("dmd-drop");
    const fileInput = $("dmd-file");

    drop.addEventListener("click", () => fileInput.click());
    drop.addEventListener("dragover", (e) => {
      e.preventDefault();
      drop.classList.add("is-drag");
    });
    drop.addEventListener("dragleave", () => drop.classList.remove("is-drag"));
    drop.addEventListener("drop", (e) => {
      e.preventDefault();
      drop.classList.remove("is-drag");
      handleFiles(e.dataTransfer.files);
    });
    fileInput.addEventListener("change", (e) => {
      handleFiles(e.target.files);
      fileInput.value = "";
    });

    function handleFiles(files) {
      for (const f of Array.from(files || [])) {
        const reader = new FileReader();
        reader.onload = () => addSource(f.name, String(reader.result || ""));
        reader.readAsText(f);
      }
    }

    $("btn-add-paste").addEventListener("click", () => {
      const ta = $("dmd-paste");
      if (addSource("pasted-" + (state.sources.length + 1), ta.value)) {
        ta.value = "";
      }
    });

    $("btn-sample").addEventListener("click", loadSamples);
    $("btn-clear").addEventListener("click", () => {
      state.sources = [];
      state.headers = [];
      state.selectedKeys.clear();
      state.cleanRows = [];
      renderSources();
      renderKeyPills();
      runMerge();
    });

    $("dmd-sources").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-remove]");
      if (!btn) return;
      const id = btn.getAttribute("data-remove");
      state.sources = state.sources.filter((s) => s.id !== id);
      recomputeHeaders();
      renderSources();
      renderKeyPills();
      runMerge();
    });

    $("dmd-keys").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-key]");
      if (!btn) return;
      const k = btn.getAttribute("data-key");
      if (k === "__FULL__") {
        state.selectedKeys.clear();
      } else if (state.selectedKeys.has(k)) {
        state.selectedKeys.delete(k);
      } else {
        state.selectedKeys.add(k);
      }
      renderKeyPills();
      runMerge();
    });

    for (const id of ["opt-trim", "opt-lower", "opt-email", "opt-domain", "opt-empty", "opt-merge-fields", "opt-keep"]) {
      $(id).addEventListener("change", runMerge);
    }
    $("dmd-filter").addEventListener("input", renderPreview);

    $("btn-dl-csv").addEventListener("click", () => {
      downloadFile(toCSV(state.headers, state.cleanRows), "merged-clean.csv", "text/csv;charset=utf-8");
    });
    $("btn-dl-json").addEventListener("click", () => {
      downloadFile(JSON.stringify(state.cleanRows, null, 2), "merged-clean.json", "application/json;charset=utf-8");
    });
    $("btn-copy-csv").addEventListener("click", () => {
      const btn = $("btn-copy-csv");
      navigator.clipboard.writeText(toCSV(state.headers, state.cleanRows)).then(() => {
        const old = btn.textContent;
        btn.textContent = "Copied CSV!";
        setTimeout(() => { btn.textContent = old; }, 1600);
      });
    });

    const citeBtn = $("btn-copy-cite");
    if (citeBtn) {
      citeBtn.addEventListener("click", () => {
        const txt = $("cite-box").textContent.trim();
        navigator.clipboard.writeText(txt).then(() => {
          const old = citeBtn.textContent;
          citeBtn.textContent = "Copied!";
          setTimeout(() => { citeBtn.textContent = old; }, 1600);
        });
      });
    }

    // Load sample on first visit so the table is immediately alive
    loadSamples();
  }

  document.addEventListener("DOMContentLoaded", init);
})();

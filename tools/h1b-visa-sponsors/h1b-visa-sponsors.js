/* Free H-1B LCA Visa Sponsor & Wage Explorer — client-side search over the official DOL OFLC snapshot. */
(function () {
  "use strict";

  var PAGE = 50;
  var $ = function (id) { return document.getElementById(id); };
  var meta = null;
  var rows = [];
  var filtered = [];
  var shown = PAGE;

  var STATE_NAMES = {
    AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut",
    DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", GU: "Guam", HI: "Hawaii", ID: "Idaho",
    IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
    MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska",
    NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina",
    ND: "North Dakota", MP: "Northern Mariana Islands", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania",
    PR: "Puerto Rico", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas",
    UT: "Utah", VT: "Vermont", VI: "U.S. Virgin Islands", VA: "Virginia", WA: "Washington", WV: "West Virginia",
    WI: "Wisconsin", WY: "Wyoming"
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(n) { return n == null ? "—" : Number(n).toLocaleString("en-US"); }
  function money(n) { return n == null ? "—" : "$" + Math.round(n).toLocaleString("en-US"); }
  function median(vals) {
    if (!vals.length) return null;
    var s = vals.slice().sort(function (a, b) { return a - b; });
    var n = s.length;
    return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  }
  function longDate(iso) {
    if (!iso) return "";
    var p = iso.split("-");
    var m = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    return m[parseInt(p[1], 10) - 1] + " " + parseInt(p[2], 10) + ", " + p[0];
  }

  function toObj(cols, r) {
    var o = {};
    cols.forEach(function (c, i) { o[c] = r[i]; });
    o.rank = 0;
    var lv = o.levels || [0, 0, 0, 0];
    var lvTotal = (lv[0] || 0) + (lv[1] || 0) + (lv[2] || 0) + (lv[3] || 0);
    o.l34_pct = lvTotal > 0 ? Math.round((((lv[2] || 0) + (lv[3] || 0)) / lvTotal) * 100) : null;
    o.search = [o.name, o.hq_city, o.hq_state].concat((o.titles || []).map(function (t) { return t[0]; })).join(" ").toLowerCase();
    return o;
  }

  function stateCount(o, st) {
    var hit = (o.states || []).filter(function (s) { return s[0] === st; })[0];
    return hit ? hit[1] : 0;
  }

  function applyFilters(resetShown) {
    var q = $("h1b-q").value.trim().toLowerCase();
    var terms = q ? q.split(/\s+/) : [];
    var st = $("h1b-state").value;
    var visa = $("h1b-visa").value;
    var wage = parseInt($("h1b-wage").value, 10) || 0;
    var minc = parseInt($("h1b-min").value, 10) || 0;
    var sort = $("h1b-sort").value;
    filtered = rows.filter(function (o) {
      if (terms.length && !terms.every(function (t) { return o.search.indexOf(t) !== -1; })) return false;
      if (st !== "ALL" && !stateCount(o, st)) return false;
      if (visa !== "ALL" && !(o[visa] > 0)) return false;
      if (wage && !(o.median_wage >= wage)) return false;
      if (minc && !(o.certified >= minc)) return false;
      return true;
    });
    filtered.sort(function (a, b) {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "workers") return b.workers - a.workers || b.certified - a.certified;
      if (sort === "wage") return (b.median_wage || 0) - (a.median_wage || 0) || b.certified - a.certified;
      if (sort === "l34") return (b.l34_pct == null ? -1 : b.l34_pct) - (a.l34_pct == null ? -1 : a.l34_pct) || b.certified - a.certified;
      if (st !== "ALL") return stateCount(b, st) - stateCount(a, st) || b.certified - a.certified;
      return b.certified - a.certified;
    });
    if (resetShown !== false) shown = PAGE;
    renderStats(st);
    renderRows(st);
    syncUrl();
  }

  function renderStats(st) {
    $("stat-sponsors").textContent = fmt(filtered.length) + " / " + fmt(rows.length);
    var cases = filtered.reduce(function (a, o) { return a + (st !== "ALL" ? stateCount(o, st) : o.certified); }, 0);
    $("stat-cases").textContent = fmt(cases);
    $("stat-wage").textContent = money(median(filtered.map(function (o) { return o.median_wage; }).filter(function (v) { return v != null; })));
    $("h1b-count").textContent = fmt(filtered.length) + " sponsor" + (filtered.length === 1 ? "" : "s") + " match" +
      (st !== "ALL" ? " · sorted by certified LCAs in " + st + " when sorting by certified LCAs" : "");
    var lbl = $("stat-cases").parentNode.querySelector(".hts-stat-label");
    if (lbl) lbl.textContent = st !== "ALL" ? "Certified LCAs in " + st + " (filtered)" : "Certified LCAs (filtered sponsors)";
  }

  function tags(list, kind, st) {
    return '<div class="h1b-tags">' + (list || []).slice(0, kind === "state" ? 4 : 3).map(function (x) {
      var label = kind === "state" ? x[0] : x[0];
      var cls = "h1b-tag";
      return '<span class="' + cls + '"' + (kind === "state" && x[0] === st ? ' title="Selected worksite state"' : "") + ">" + esc(label) + " " + fmt(x[1]) + "</span>";
    }).join("") + "</div>";
  }

  function renderRows(st) {
    var tb = $("h1b-rows");
    if (!filtered.length) {
      tb.innerHTML = '<tr><td colspan="8" class="hts-empty">No sponsors match these filters. Try fewer words or reset filters.</td></tr>';
      $("h1b-page-info").textContent = "";
      $("btn-more").hidden = true;
      return;
    }
    var slice = filtered.slice(0, shown);
    tb.innerHTML = slice.map(function (o, i) {
      var states = (o.states || []).slice();
      if (st !== "ALL") states.sort(function (a, b) { return (b[0] === st) - (a[0] === st); });
      var visaBits = [];
      if (o.h1b1) visaBits.push("H-1B1 " + fmt(o.h1b1));
      if (o.e3) visaBits.push("E-3 " + fmt(o.e3));
      return "<tr>" +
        '<td class="h1b-rank">' + (i + 1) + "</td>" +
        '<td><div class="h1b-emp">' + esc(o.name) + '</div><div class="h1b-sub">HQ: ' + esc([o.hq_city, o.hq_state].filter(Boolean).join(", ")) +
          " · overall rank #" + o.rank + (visaBits.length ? " · " + esc(visaBits.join(", ")) : "") + "</div></td>" +
        '<td class="h1b-num">' + fmt(o.certified) + (st !== "ALL" ? '<div class="h1b-sub">' + fmt(stateCount(o, st)) + " in " + esc(st) + "</div>" : "") + "</td>" +
        '<td class="h1b-num">' + fmt(o.workers) + "</td>" +
        '<td class="h1b-num">' + money(o.median_wage) + '<div class="h1b-sub">' + money(o.min_wage) + " – " + money(o.max_wage) + "</div></td>" +
        '<td class="h1b-num">' + money(o.median_pw) + '<div class="h1b-sub">Levels I–IV: ' + (o.levels || []).map(fmt).join(" / ") + (o.l34_pct != null ? " · " + o.l34_pct + "% L3–L4" : "") + "</div></td>" +
        "<td>" + tags(states, "state", st) + "</td>" +
        "<td>" + tags(o.titles, "title") + "</td>" +
        "</tr>";
    }).join("");
    $("h1b-page-info").textContent = "Showing " + fmt(slice.length) + " of " + fmt(filtered.length) + " matching sponsors";
    $("btn-more").hidden = shown >= filtered.length;
  }

  function renderSide() {
    var socs = meta.top_occupations || [];
    $("h1b-socs").innerHTML = socs.map(function (s) {
      return '<tr><td>' + esc(s[0]) + '</td>' +
        '<td><button type="button" class="hts-pill" data-title="' + esc(s[1]) + '">' + esc(s[1]) + "</button></td>" +
        '<td class="h1b-num">' + fmt(s[2]) + '</td><td class="h1b-num">' + money(s[3]) + "</td></tr>";
    }).join("");
    $("h1b-state-tags").innerHTML = (meta.states || []).map(function (s) {
      return '<button type="button" class="hts-pill" data-state="' + esc(s[0]) + '" title="' + esc(STATE_NAMES[s[0]] || s[0]) + '">' + esc(s[0]) + " · " + fmt(s[1]) + "</button>";
    }).join("");
  }

  function populateStates() {
    var sel = $("h1b-state");
    var present = {};
    rows.forEach(function (o) { (o.states || []).forEach(function (s) { present[s[0]] = (present[s[0]] || 0) + 1; }); });
    Object.keys(present).sort(function (a, b) { return (STATE_NAMES[a] || a).localeCompare(STATE_NAMES[b] || b); }).forEach(function (s) {
      var opt = document.createElement("option");
      opt.value = s;
      opt.textContent = (STATE_NAMES[s] || s) + " (" + present[s] + ")";
      sel.appendChild(opt);
    });
  }

  function syncUrl() {
    var p = new URLSearchParams();
    if ($("h1b-q").value.trim()) p.set("q", $("h1b-q").value.trim());
    if ($("h1b-state").value !== "ALL") p.set("state", $("h1b-state").value);
    if ($("h1b-visa").value !== "ALL") p.set("visa", $("h1b-visa").value);
    if ($("h1b-wage").value !== "0") p.set("wage", $("h1b-wage").value);
    if ($("h1b-min").value !== "0") p.set("min", $("h1b-min").value);
    if ($("h1b-sort").value !== "cases") p.set("sort", $("h1b-sort").value);
    var qs = p.toString();
    window.history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : "") + window.location.hash);
  }

  function setSelect(id, v) {
    var sel = $(id);
    if (v && Array.prototype.some.call(sel.options, function (o) { return o.value === v; })) sel.value = v;
  }

  function resetFilters() {
    $("h1b-q").value = "";
    $("h1b-state").value = "ALL";
    $("h1b-visa").value = "ALL";
    $("h1b-wage").value = "0";
    $("h1b-min").value = "0";
    $("h1b-sort").value = "cases";
  }

  var PRESETS = {
    top: {},
    "tx-software": { q: "software developers", state: "TX" },
    "ca-wage": { state: "CA", wage: "150000" },
    nurse: { q: "registered nurses" },
    amazon: { q: "amazon" },
    level34: { min: "50", sort: "l34" }
  };

  function applyPreset(name) {
    var p = PRESETS[name] || {};
    resetFilters();
    if (p.q) $("h1b-q").value = p.q;
    if (p.state) setSelect("h1b-state", p.state);
    if (p.wage) setSelect("h1b-wage", p.wage);
    if (p.min) setSelect("h1b-min", p.min);
    if (p.sort) setSelect("h1b-sort", p.sort);
    applyFilters();
    $("explorer").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function exportRow(o) {
    return {
      overall_rank: o.rank,
      employer: o.name,
      hq_city: o.hq_city,
      hq_state: o.hq_state,
      certified_lcas: o.certified,
      worker_positions: o.workers,
      h1b: o.h1b,
      h1b1: o.h1b1,
      e3: o.e3,
      median_offered_wage_annual: o.median_wage,
      median_prevailing_wage_annual: o.median_pw,
      min_offered_wage_annual: o.min_wage,
      max_offered_wage_annual: o.max_wage,
      wage_level_I: (o.levels || [])[0],
      wage_level_II: (o.levels || [])[1],
      wage_level_III: (o.levels || [])[2],
      wage_level_IV: (o.levels || [])[3],
      level_3_4_pct: o.l34_pct,
      top_worksite_states: (o.states || []).map(function (s) { return s[0] + ":" + s[1]; }).join("; "),
      top_occupations: (o.titles || []).map(function (t) { return t[0] + ":" + t[1]; }).join("; ")
    };
  }

  function exportCsv() {
    var items = filtered.map(exportRow);
    if (!items.length) return;
    var cols = Object.keys(items[0]);
    var cellv = function (v) {
      var s = String(v == null ? "" : v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    var csv = [cols.join(",")].concat(items.map(function (r) { return cols.map(function (c) { return cellv(r[c]); }).join(","); })).join("\n");
    download("h1b-lca-sponsors-filtered.csv", csv, "text/csv;charset=utf-8");
  }

  function exportJson() {
    var items = filtered.map(exportRow);
    download("h1b-lca-sponsors-filtered.json", JSON.stringify({
      exportedAt: new Date().toISOString(),
      source: meta ? meta.source : "U.S. DOL OFLC",
      source_file: meta ? meta.source_file : "",
      period: meta ? meta.period : "",
      count: items.length,
      items: items
    }, null, 2), "application/json");
  }

  function copyText(text, btn, done) {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(function () {
      var old = btn.textContent;
      btn.textContent = done;
      setTimeout(function () { btn.textContent = old; }, 1600);
    });
  }

  function fillMeta() {
    var t = meta.totals || {};
    var set = function (id, v) { if ($(id) && v != null) $(id).textContent = v; };
    set("h1b-period", meta.period);
    set("h1b-period2", meta.period);
    set("h1b-topn", fmt(t.top_employers_listed));
    set("h1b-topn2", fmt(t.top_employers_listed));
    set("h1b-topn3", fmt(t.top_employers_listed));
    set("h1b-topn4", fmt(t.top_employers_listed));
    set("h1b-empall", fmt(t.certified_employers));
    set("stat-file", fmt(t.certified));
    set("h1b-cert", fmt(t.certified));
    set("h1b-filecases", fmt(t.cases_in_file));
    set("h1b-covered", fmt(t.certified_cases_covered_by_listed));
    set("h1b-updated", meta.updated);
    if (meta.decision_date_range) set("h1b-range", longDate(meta.decision_date_range.from) + " to " + longDate(meta.decision_date_range.to));
    if (meta.source_url && $("h1b-src-link")) {
      $("h1b-src-link").href = meta.source_url;
      $("h1b-src-link").textContent = meta.source_file;
    }
  }

  async function init() {
    var params = new URLSearchParams(window.location.search);
    $("h1b-form").addEventListener("submit", function (e) { e.preventDefault(); applyFilters(); });
    $("h1b-q").addEventListener("input", function () { applyFilters(); });
    ["h1b-state", "h1b-visa", "h1b-wage", "h1b-min", "h1b-sort"].forEach(function (id) {
      $(id).addEventListener("change", function () { applyFilters(); });
    });
    $("btn-reset-filters").addEventListener("click", function () { resetFilters(); applyFilters(); });
    $("btn-more").addEventListener("click", function () { shown += PAGE; renderRows($("h1b-state").value); });
    $("btn-export-csv").addEventListener("click", exportCsv);
    $("btn-export-json").addEventListener("click", exportJson);
    $("btn-share").addEventListener("click", function () { copyText(window.location.href, $("btn-share"), "Link copied!"); });
    $("btn-copy-cite").addEventListener("click", function () { copyText($("cite-box").textContent.trim(), $("btn-copy-cite"), "Copied!"); });
    Array.prototype.forEach.call(document.querySelectorAll("[data-preset]"), function (b) {
      b.addEventListener("click", function () { applyPreset(b.getAttribute("data-preset")); });
    });
    document.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-state],[data-title]") : null;
      if (!b) return;
      if (b.hasAttribute("data-state")) {
        setSelect("h1b-state", b.getAttribute("data-state"));
      } else {
        $("h1b-q").value = b.getAttribute("data-title") || "";
      }
      applyFilters();
      $("explorer").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    try {
      var resp = await fetch("h1b-data.json");
      meta = await resp.json();
      rows = (meta.employers || []).map(function (r) { return toObj(meta.columns, r); });
      rows.forEach(function (o, i) { o.rank = i + 1; });
      fillMeta();
      populateStates();
      renderSide();
      if (params.get("q")) $("h1b-q").value = params.get("q");
      setSelect("h1b-state", params.get("state"));
      setSelect("h1b-visa", params.get("visa"));
      setSelect("h1b-wage", params.get("wage"));
      setSelect("h1b-min", params.get("min"));
      setSelect("h1b-sort", params.get("sort"));
      applyFilters();
    } catch (err) {
      $("h1b-rows").innerHTML = '<tr><td colspan="8" class="hts-empty">Could not load h1b-data.json. Try refreshing the page.</td></tr>';
      $("h1b-count").textContent = "Snapshot unavailable.";
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();

/* Free US Federal Grants & SBIR/STTR Deadline Tracker (official Grants.gov snapshot) — Panda Federation */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const PAGE = 50;
  const DAY = 86400000;
  let allItems = [];
  let filtered = [];
  let shown = PAGE;
  let activePill = "all";
  const today = (() => {
    const n = new Date();
    return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
  })();

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function daysLeft(d) {
    if (!d) return null;
    const t = Date.parse(d + "T00:00:00Z");
    if (isNaN(t)) return null;
    return Math.round((t - today) / DAY);
  }

  function agencyGroup(it) {
    const code = String(it.agencyCode || "").toUpperCase();
    if (/^HHS-NIH/.test(code)) return "NIH";
    return code.split("-")[0] || "";
  }

  function matchesAgencyPill(it, pill) {
    return agencyGroup(it) === pill;
  }

  function deadlineBadge(it) {
    const n = daysLeft(it.closeDate);
    if (n === null) return '<span class="grt-dl grt-dl-none">No close date</span>';
    let cls = "grt-dl-ok";
    let label = n + "d left";
    if (n < 0) { cls = "grt-dl-none"; label = "Closed"; }
    else if (n === 0) { cls = "grt-dl-urgent"; label = "Closes today"; }
    else if (n <= 14) cls = "grt-dl-urgent";
    else if (n <= 30) cls = "grt-dl-soon";
    return '<span class="grt-dl ' + cls + '">' + esc(label) + '</span><div class="tnd-sub">' + esc(it.closeDate) + "</div>";
  }

  function syncUrl() {
    const params = new URLSearchParams();
    const q = ($("grt-q").value || "").trim();
    if (q) params.set("q", q);
    if ($("grt-agency").value !== "ALL") params.set("agency", $("grt-agency").value);
    if ($("grt-window").value !== "ALL") params.set("window", $("grt-window").value);
    if ($("grt-sbir").checked) params.set("sbir", "1");
    if ($("grt-sort").value !== "soon") params.set("sort", $("grt-sort").value);
    const qs = params.toString();
    window.history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : ""));
  }

  function withinWindow(it, win) {
    if (win === "ALL") return true;
    if (win === "NONE") return !it.closeDate;
    const n = daysLeft(it.closeDate);
    return n !== null && n >= 0 && n <= Number(win);
  }

  function applyFilters(keepShown) {
    const q = ($("grt-q").value || "").trim().toLowerCase();
    const agency = $("grt-agency").value;
    const win = $("grt-window").value;
    const sbirOnly = $("grt-sbir").checked;
    const sort = $("grt-sort").value;

    filtered = allItems.filter((it) => {
      if (agency !== "ALL" && (it.agencyCode || it.agency) !== agency) return false;
      if (sbirOnly && !it.isSbir) return false;
      if (!withinWindow(it, win)) return false;
      if (activePill === "sbir" && !it.isSbir) return false;
      if (activePill === "d30" && !withinWindow(it, "30")) return false;
      if (activePill === "d60" && !withinWindow(it, "60")) return false;
      if (["NIH", "NSF", "DOE", "DOD"].includes(activePill) && !matchesAgencyPill(it, activePill)) return false;
      if (q) {
        const hay = (
          (it.title || "") + " " +
          (it.number || "") + " " +
          (it.agency || "") + " " +
          (it.agencyCode || "") + " " +
          (it.cfdaList || []).join(" ")
        ).toLowerCase();
        if (!q.split(/\s+/).every((tok) => hay.includes(tok))) return false;
      }
      return true;
    });

    const byClose = (a, b) => {
      const ea = a.closeDate ? 0 : 1;
      const eb = b.closeDate ? 0 : 1;
      return ea - eb || String(a.closeDate).localeCompare(String(b.closeDate)) || String(a.title).localeCompare(String(b.title));
    };
    if (sort === "posted") filtered.sort((a, b) => String(b.openDate || "").localeCompare(String(a.openDate || "")) || byClose(a, b));
    else if (sort === "agency") filtered.sort((a, b) => String(a.agency || "").localeCompare(String(b.agency || "")) || byClose(a, b));
    else if (sort === "title") filtered.sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
    else filtered.sort(byClose);

    if (!keepShown) shown = PAGE;
    syncUrl();
    renderStats();
    renderTable();
  }

  function renderStats() {
    $("stat-open").textContent = filtered.length + " / " + allItems.length;
    $("stat-30").textContent = String(filtered.filter((it) => withinWindow(it, "30")).length);
    $("stat-sbir").textContent = String(filtered.filter((it) => it.isSbir).length);
    $("stat-agencies").textContent = String(new Set(filtered.map((it) => it.agencyCode || it.agency)).size);
  }

  function renderTable() {
    $("grt-count").textContent = filtered.length + " of " + allItems.length + " open opportunities match";
    const tbody = $("grt-tbody");
    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="hts-empty">No open federal grants match your current filters. Try broadening your search.</td></tr>';
      $("grt-page-info").textContent = "";
      ["btn-prev", "btn-next", "btn-more"].forEach((id) => { $(id).disabled = true; });
      return;
    }
    const slice = filtered.slice(0, shown);
    tbody.innerHTML = slice
      .map((it) => {
        const cfda = (it.cfdaList || []);
        const cfdaTxt = cfda.slice(0, 4).join(", ") + (cfda.length > 4 ? " +" + (cfda.length - 4) + " more" : "");
        return (
          "<tr>" +
          "<td>" + deadlineBadge(it) + "</td>" +
          '<td><a class="tnd-link" href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer">' + esc(it.title) + "</a>" +
          '<div class="tnd-sub">' + esc(it.number || "") + "</div>" +
          (it.isSbir ? '<span class="grt-sbir">SBIR/STTR</span>' : "") + "</td>" +
          "<td>" + esc(it.agency || "—") + '<div class="tnd-sub">' + esc(it.agencyCode || "") + "</div></td>" +
          "<td>" + esc(it.openDate || "—") + "</td>" +
          "<td>" + esc(cfdaTxt || "—") + "</td>" +
          '<td><a class="tnd-link" href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer">View on Grants.gov</a></td>' +
          "</tr>"
        );
      })
      .join("");
    $("grt-page-info").textContent = "Showing " + slice.length + " of " + filtered.length + " matching opportunities";
    $("btn-prev").disabled = shown <= PAGE;
    $("btn-next").disabled = shown >= filtered.length;
    $("btn-more").disabled = shown >= filtered.length;
  }

  function download(name, text, type) {
    const blob = new Blob([text], { type: type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportCsv() {
    const cols = ["id", "number", "title", "agencyCode", "agency", "openDate", "closeDate", "daysLeft", "oppStatus", "isSbir", "cfdaList", "url"];
    const cell = (v) => {
      const s = Array.isArray(v) ? v.join("; ") : String(v == null ? "" : v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const csv = [cols.join(",")].concat(filtered.map((r) => cols.map((c) => cell(c === "daysLeft" ? daysLeft(r.closeDate) : r[c])).join(","))).join("\n");
    download("us-federal-grants.csv", csv, "text/csv;charset=utf-8");
  }

  function exportJson() {
    download("us-federal-grants-filtered.json", JSON.stringify({ exportedAt: new Date().toISOString(), count: filtered.length, items: filtered }, null, 2), "application/json");
  }

  function copyText(text, btn, done) {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(() => {
      const old = btn.textContent;
      btn.textContent = done;
      setTimeout(() => { btn.textContent = old; }, 1600);
    });
  }

  function populateAgencies() {
    const counts = new Map();
    const names = new Map();
    allItems.forEach((it) => {
      const key = it.agencyCode || it.agency;
      counts.set(key, (counts.get(key) || 0) + 1);
      if (!names.has(key)) names.set(key, it.agency || key);
    });
    const keys = Array.from(counts.keys()).sort((a, b) => String(names.get(a)).localeCompare(String(names.get(b))) || a.localeCompare(b));
    const sel = $("grt-agency");
    sel.innerHTML = '<option value="ALL">All agencies (' + allItems.length + ")</option>" +
      keys.map((k) => '<option value="' + esc(k) + '">' + esc(names.get(k)) + " (" + esc(k) + ") — " + counts.get(k) + "</option>").join("");
  }

  function setPill(p) {
    activePill = p;
    document.querySelectorAll("[data-pill]").forEach((b) => b.classList.toggle("is-active", b.getAttribute("data-pill") === p));
  }

  async function init() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("q")) $("grt-q").value = params.get("q");
    if (params.get("window")) $("grt-window").value = params.get("window");
    if (params.get("sbir") === "1") $("grt-sbir").checked = true;
    if (params.get("sort")) $("grt-sort").value = params.get("sort");

    $("grt-q").addEventListener("input", () => applyFilters());
    ["grt-agency", "grt-window", "grt-sort"].forEach((id) => $(id).addEventListener("change", () => applyFilters()));
    $("grt-sbir").addEventListener("change", () => {
      if (!$("grt-sbir").checked && activePill === "sbir") setPill("all");
      applyFilters();
    });

    document.querySelectorAll("[data-pill]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = btn.getAttribute("data-pill");
        setPill(activePill === p && p !== "all" ? "all" : p);
        if (p === "sbir") $("grt-sbir").checked = activePill === "sbir";
        else if (activePill !== "sbir") $("grt-sbir").checked = false;
        applyFilters();
      });
    });

    $("btn-more").addEventListener("click", () => { shown += PAGE; renderTable(); });
    $("btn-next").addEventListener("click", () => { shown += PAGE; renderTable(); $("grt-tbody").scrollIntoView({ block: "start" }); });
    $("btn-prev").addEventListener("click", () => { shown = Math.max(PAGE, shown - PAGE); renderTable(); });
    $("btn-export-csv").addEventListener("click", exportCsv);
    $("btn-export-json").addEventListener("click", exportJson);
    $("btn-share").addEventListener("click", () => copyText(window.location.href, $("btn-share"), "Link copied!"));
    $("btn-copy-cite").addEventListener("click", () => copyText($("cite-box").textContent.trim(), $("btn-copy-cite"), "Copied!"));

    try {
      const resp = await fetch("grants-data.json");
      const data = await resp.json();
      allItems = data.items || [];
      const updated = data.updated || String(data.generatedAt || "").slice(0, 10);
      if (updated) {
        document.querySelectorAll("#grt-updated").forEach((el) => { el.textContent = updated; });
      }
      if ($("grt-total")) $("grt-total").textContent = String(allItems.length);
      populateAgencies();
      if (params.get("agency") && Array.from($("grt-agency").options).some((o) => o.value === params.get("agency"))) {
        $("grt-agency").value = params.get("agency");
      }
      if ($("grt-sbir").checked) setPill("sbir");
      applyFilters();
    } catch (err) {
      $("grt-tbody").innerHTML = '<tr><td colspan="6" class="hts-empty">Could not load grants-data.json. Try refreshing the page.</td></tr>';
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();

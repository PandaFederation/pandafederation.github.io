/* Free US Product Recall Lookup (FDA Food, Drug, Device & CPSC) — Panda Federation */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  let allItems = [];
  let filtered = [];
  let activeSource = "ALL";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function classBadge(cls) {
    const c = String(cls || "");
    if (/Class I\b/i.test(c)) return '<span class="rec-sev rec-sev-1">Class I</span>';
    if (/Class II\b/i.test(c)) return '<span class="rec-sev rec-sev-2">Class II</span>';
    if (/Class III\b/i.test(c)) return '<span class="rec-sev rec-sev-3">Class III</span>';
    return '<span class="rec-sev rec-sev-cpsc">' + esc(c || "Recall") + "</span>";
  }

  function syncUrl() {
    const params = new URLSearchParams();
    const q = ($("rec-q").value || "").trim();
    const cls = $("rec-class").value;
    if (q) params.set("q", q);
    if (activeSource !== "ALL") params.set("source", activeSource);
    if (cls !== "ALL") params.set("class", cls);
    const qs = params.toString();
    window.history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : ""));
  }

  function applyFilters() {
    const q = ($("rec-q").value || "").trim().toLowerCase();
    const cls = $("rec-class").value;

    filtered = allItems.filter((it) => {
      if (activeSource !== "ALL" && it.source !== activeSource) return false;
      if (cls !== "ALL" && (it.classification || "") !== cls) return false;
      if (q) {
        const hay = (
          (it.product || "") + " " +
          (it.reason || "") + " " +
          (it.firm || "") + " " +
          (it.location || "") + " " +
          (it.distribution || "") + " " +
          (it.id || "") + " " +
          (it.source || "")
        ).toLowerCase();
        if (!q.split(/\s+/).every((tok) => hay.includes(tok))) return false;
      }
      return true;
    });

    syncUrl();
    renderTable();
  }

  function renderTable() {
    $("rec-count").textContent = filtered.length + " of " + allItems.length + " recalls";
    const tbody = $("rec-tbody");
    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="hts-empty">No US recalls match your current filter. Try broadening your search.</td></tr>';
      return;
    }
    tbody.innerHTML = filtered
      .slice(0, 150)
      .map(
        (it) =>
          "<tr>" +
          '<td><span class="tnd-tag">' + esc(it.source) + '</span><div class="tnd-sub">' + esc(it.id) + "</div></td>" +
          "<td>" + classBadge(it.classification) + '<div class="tnd-sub">' + esc(it.date || "—") + "</div></td>" +
          '<td><a class="tnd-link" href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer">' + esc(it.product) + "</a></td>" +
          "<td>" + esc(it.reason || "See official notice") + "</td>" +
          "<td><strong>" + esc(it.firm || "—") + '</strong><div class="tnd-sub">' + esc(it.location || "") + "</div></td>" +
          '<td>' + esc(it.distribution || "—") + (it.quantity ? '<div class="tnd-sub">Qty: ' + esc(it.quantity) + "</div>" : "") + "</td>" +
          "</tr>"
      )
      .join("");
  }

  function exportCsv() {
    const cols = ["source", "id", "date", "classification", "status", "product", "reason", "firm", "location", "distribution", "quantity", "url"];
    const cell = (v) => {
      const s = String(v == null ? "" : v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const csv = [cols.join(",")].concat(filtered.map((r) => cols.map((c) => cell(r[c])).join(","))).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "us-product-recalls.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function init() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("q")) $("rec-q").value = params.get("q");
    if (params.get("source")) activeSource = params.get("source");
    if (params.get("class")) $("rec-class").value = params.get("class");

    document.querySelectorAll("[data-source]").forEach((btn) => {
      const s = btn.getAttribute("data-source");
      btn.classList.toggle("is-active", s === activeSource);
      btn.addEventListener("click", () => {
        activeSource = s;
        document.querySelectorAll("[data-source]").forEach((b) => b.classList.toggle("is-active", b === btn));
        applyFilters();
      });
    });

    $("rec-q").addEventListener("input", applyFilters);
    $("rec-class").addEventListener("change", applyFilters);
    $("btn-export-csv").addEventListener("click", exportCsv);

    $("btn-share").addEventListener("click", () => {
      const btn = $("btn-share");
      navigator.clipboard.writeText(window.location.href).then(() => {
        const old = btn.textContent;
        btn.textContent = "Link copied!";
        setTimeout(() => { btn.textContent = old; }, 1600);
      });
    });

    const citeBtn = $("btn-copy-cite");
    if (citeBtn) {
      citeBtn.addEventListener("click", () => {
        navigator.clipboard.writeText($("cite-box").textContent.trim()).then(() => {
          const old = citeBtn.textContent;
          citeBtn.textContent = "Copied!";
          setTimeout(() => { citeBtn.textContent = old; }, 1600);
        });
      });
    }

    try {
      const resp = await fetch("recalls-data.json");
      const data = await resp.json();
      allItems = data.items || [];
      if ($("rec-updated") && data.updated) $("rec-updated").textContent = data.updated;
      if ($("rec-total")) $("rec-total").textContent = String(allItems.length);
      applyFilters();
    } catch (err) {
      $("rec-tbody").innerHTML = '<tr><td colspan="6" class="hts-empty">Could not load recalls-data.json. Try refreshing the page.</td></tr>';
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();

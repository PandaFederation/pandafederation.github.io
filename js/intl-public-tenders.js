/* Free International Public Tenders Explorer (UK, Australia, Canada) — Panda Federation */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  let allItems = [];
  let filtered = [];
  let activeCountry = "ALL";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtMoney(val, ccy) {
    if (val == null || isNaN(Number(val))) return "—";
    try {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: ccy || "USD",
        maximumFractionDigits: 0,
      }).format(Number(val));
    } catch (_) {
      return Number(val).toLocaleString() + " " + (ccy || "");
    }
  }

  function syncUrl() {
    const params = new URLSearchParams();
    const q = ($("tnd-q").value || "").trim();
    const st = $("tnd-status").value;
    if (q) params.set("q", q);
    if (activeCountry !== "ALL") params.set("country", activeCountry);
    if (st !== "ALL") params.set("status", st);
    const qs = params.toString();
    const next = window.location.pathname + (qs ? "?" + qs : "");
    window.history.replaceState(null, "", next);
  }

  function applyFilters() {
    const q = ($("tnd-q").value || "").trim().toLowerCase();
    const st = $("tnd-status").value;
    const onlyVal = $("tnd-has-val").checked;
    const sortBy = $("tnd-sort").value;

    filtered = allItems.filter((it) => {
      if (activeCountry !== "ALL" && it.countryCode !== activeCountry) return false;
      if (st !== "ALL" && !(it.status || "").toLowerCase().includes(st)) return false;
      if (onlyVal && it.value == null) return false;
      if (q) {
        const hay = (
          (it.title || "") + " " +
          (it.buyer || "") + " " +
          (it.category || "") + " " +
          (it.id || "") + " " +
          (it.source || "") + " " +
          (it.country || "")
        ).toLowerCase();
        if (!q.split(/\s+/).every((tok) => hay.includes(tok))) return false;
      }
      return true;
    });

    if (sortBy === "value") {
      filtered.sort((a, b) => (b.value || -1) - (a.value || -1));
    } else if (sortBy === "deadline") {
      filtered.sort((a, b) => (a.deadline || "9999-99-99").localeCompare(b.deadline || "9999-99-99"));
    } else {
      filtered.sort((a, b) => (b.published || "").localeCompare(a.published || ""));
    }

    syncUrl();
    renderTable();
  }

  function renderTable() {
    $("tnd-count").textContent = filtered.length + " of " + allItems.length + " notices";
    const tbody = $("tnd-tbody");
    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="hts-empty">No tenders match your current filter. Try clearing search terms or switching country.</td></tr>';
      return;
    }
    const rows = filtered.slice(0, 150);
    tbody.innerHTML = rows
      .map(
        (it) =>
          "<tr>" +
          '<td><span class="tnd-cc tnd-cc-' + esc(it.countryCode).toLowerCase() + '">' + esc(it.countryCode) + "</span><div class="tnd-sub">" + esc(it.source) + "</div></td>" +
          '<td><a class="tnd-link" href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer">' + esc(it.title) + '</a><div class="tnd-sub">' + esc(it.id) + "</div></td>" +
          "<td>" + esc(it.buyer) + "</td>" +
          '<td><span class="tnd-tag">' + esc(it.category || "general") + '</span><div class="tnd-sub">' + esc(it.status || "active") + "</div></td>" +
          '<td class="tnd-num">' + esc(fmtMoney(it.value, it.currency)) + "</td>" +
          "<td><div>" + esc(it.published || "—") + '</div><div class="tnd-sub">' + (it.deadline ? "Due " + esc(it.deadline) : "No closing date") + "</div></td>" +
          "</tr>"
      )
      .join("");
  }

  function exportCsv() {
    const cols = ["countryCode", "source", "id", "title", "buyer", "category", "status", "value", "currency", "published", "deadline", "url"];
    const cell = (v) => {
      const s = String(v == null ? "" : v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const csv = [cols.join(",")].concat(filtered.map((r) => cols.map((c) => cell(r[c])).join(","))).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "intl-public-tenders.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function init() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("q")) $("tnd-q").value = params.get("q");
    if (params.get("country")) activeCountry = params.get("country").toUpperCase();
    if (params.get("status")) $("tnd-status").value = params.get("status").toLowerCase();

    document.querySelectorAll("[data-country]").forEach((btn) => {
      const cc = btn.getAttribute("data-country");
      btn.classList.toggle("is-active", cc === activeCountry);
      btn.addEventListener("click", () => {
        activeCountry = cc;
        document.querySelectorAll("[data-country]").forEach((b) => b.classList.toggle("is-active", b === btn));
        applyFilters();
      });
    });

    $("tnd-q").addEventListener("input", applyFilters);
    $("tnd-status").addEventListener("change", applyFilters);
    $("tnd-has-val").addEventListener("change", applyFilters);
    $("tnd-sort").addEventListener("change", applyFilters);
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
      const resp = await fetch("tenders-data.json");
      const data = await resp.json();
      allItems = data.items || [];
      if ($("tnd-updated") && data.updated) $("tnd-updated").textContent = data.updated;
      if ($("tnd-total")) $("tnd-total").textContent = String(allItems.length);
      applyFilters();
    } catch (err) {
      $("tnd-tbody").innerHTML = '<tr><td colspan="6" class="hts-empty">Could not load tenders-data.json. Try refreshing the page.</td></tr>';
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();

/* Client-side search & filter for Panda Federation's Free US HTS Tariff Lookup.
 * Reads official USITC Harmonized Tariff Schedule snapshot from ./hts-data.json.
 * Zero external dependencies, CSP-safe (no inline handlers or eval).
 */
(function () {
  "use strict";

  const DATA_URL = "hts-data.json";
  const MAX_RENDER = 100;

  const els = {
    input: document.getElementById("hts-q"),
    clearBtn: document.getElementById("hts-clear"),
    freeToggle: document.getElementById("hts-free-only"),
    catBar: document.getElementById("hts-cats"),
    chips: document.querySelectorAll("[data-hts-example]"),
    meta: document.getElementById("hts-meta"),
    status: document.getElementById("hts-status"),
    tbody: document.getElementById("hts-tbody"),
    empty: document.getElementById("hts-empty"),
    shareBtn: document.getElementById("hts-share"),
    copyBtns: document.querySelectorAll("[data-copy-target]"),
  };

  if (!els.input || !els.tbody) return;

  let dataset = null;
  let records = [];
  let activeCategory = "All";

  function normDigits(s) {
    return (s || "").replace(/\D/g, "");
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function copyText(text, btn, doneLabel) {
    if (!navigator.clipboard || !navigator.clipboard.writeText) return;
    navigator.clipboard.writeText(text).then(function () {
      if (!btn) return;
      const prev = btn.textContent;
      btn.textContent = doneLabel || "Copied";
      btn.classList.add("copied");
      window.setTimeout(function () {
        btn.textContent = prev;
        btn.classList.remove("copied");
      }, 1500);
    }).catch(function () {});
  }

  function readUrlParams() {
    try {
      const p = new URLSearchParams(window.location.search);
      const q = p.get("q");
      const cat = p.get("cat");
      const free = p.get("free");
      if (q) els.input.value = q;
      if (cat) activeCategory = cat;
      if (free === "1" && els.freeToggle) els.freeToggle.checked = true;
    } catch (_) {}
  }

  function syncUrlParams() {
    try {
      const p = new URLSearchParams();
      const q = els.input.value.trim();
      if (q) p.set("q", q);
      if (activeCategory && activeCategory !== "All") p.set("cat", activeCategory);
      if (els.freeToggle && els.freeToggle.checked) p.set("free", "1");
      const qs = p.toString();
      const next = window.location.pathname + (qs ? "?" + qs : "") + window.location.hash;
      window.history.replaceState(null, "", next);
    } catch (_) {}
  }

  function buildCategories(cats) {
    if (!els.catBar) return;
    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.className = "hts-pill" + (activeCategory === "All" ? " active" : "");
    allBtn.dataset.cat = "All";
    allBtn.textContent = "All (" + records.length + ")";
    els.catBar.innerHTML = "";
    els.catBar.appendChild(allBtn);

    (cats || []).forEach(function (c) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hts-pill" + (activeCategory === c.name ? " active" : "");
      btn.dataset.cat = c.name;
      btn.textContent = c.name + " (" + c.count + ")";
      els.catBar.appendChild(btn);
    });

    els.catBar.addEventListener("click", function (ev) {
      const target = ev.target.closest("button[data-cat]");
      if (!target) return;
      activeCategory = target.dataset.cat;
      els.catBar.querySelectorAll("button[data-cat]").forEach(function (b) {
        b.classList.toggle("active", b.dataset.cat === activeCategory);
      });
      render();
      syncUrlParams();
    });
  }

  function scoreRecord(rec, qRaw, qDigits, tokens) {
    if (!qRaw) return 1;
    let score = 0;
    if (qDigits.length >= 2) {
      if (rec.digits === qDigits) score += 100;
      else if (rec.digits.indexOf(qDigits) === 0) score += 70;
      else if (rec.digits.indexOf(qDigits) !== -1) score += 30;
    }
    if (tokens.length > 0) {
      const hayDesc = rec._hayDesc;
      const hayFull = rec._hayFull;
      let allMatch = true;
      for (let i = 0; i < tokens.length; i++) {
        const t = tokens[i];
        if (hayDesc.indexOf(t) !== -1) {
          score += 20;
        } else if (hayFull.indexOf(t) !== -1) {
          score += 10;
        } else {
          allMatch = false;
          break;
        }
      }
      if (!allMatch && score < 30) return 0;
    }
    return score;
  }

  function render() {
    const qRaw = els.input.value.trim();
    const qLower = qRaw.toLowerCase();
    const qDigits = normDigits(qRaw);
    const tokens = qLower.split(/[\s,;/]+/).filter(function (t) {
      return t.length >= 2 && !/^\d+$/.test(t);
    });
    const freeOnly = !!(els.freeToggle && els.freeToggle.checked);

    const matched = [];
    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      if (activeCategory !== "All" && rec.category !== activeCategory) continue;
      if (freeOnly && !rec.isFree) continue;
      const sc = scoreRecord(rec, qRaw, qDigits, tokens);
      if (sc > 0) matched.push({ rec: rec, score: sc });
    }

    if (qRaw) {
      matched.sort(function (a, b) {
        if (b.score !== a.score) return b.score - a.score;
        return a.rec.digits < b.rec.digits ? -1 : 1;
      });
    }

    const total = matched.length;
    const slice = matched.slice(0, MAX_RENDER);

    if (els.status) {
      let msg = "Showing " + slice.length + " of " + total + " matching official USITC HTS lines";
      if (activeCategory !== "All") msg += " in " + activeCategory;
      if (freeOnly) msg += " (duty-free only)";
      if (qRaw) msg += ' for "' + qRaw + '"';
      msg += ".";
      if (total > MAX_RENDER) {
        msg += " Narrow your search to see additional matches.";
      }
      els.status.textContent = msg;
    }

    if (slice.length === 0) {
      els.tbody.innerHTML = "";
      if (els.empty) els.empty.hidden = false;
      return;
    }
    if (els.empty) els.empty.hidden = true;

    const rowsHtml = slice.map(function (item) {
      const r = item.rec;
      const rateClass = r.isFree ? "rate-pill rate-free" : "rate-pill rate-duty";
      const ctxHtml = r.context
        ? '<div class="hts-ctx">' + escapeHtml(r.context) + "</div>"
        : "";
      return (
        "<tr>" +
          '<td class="hts-code-cell">' +
            '<div class="hts-code-row">' +
              '<code class="hts-code">' + escapeHtml(r.htsCode) + "</code>" +
              '<button type="button" class="hts-mini-btn" data-copy-code="' + escapeHtml(r.htsCode) + '" title="Copy HTS code">Copy</button>' +
            "</div>" +
            '<div class="hts-row-links">' +
              '<a href="' + escapeHtml(r.usitcUrl) + '" target="_blank" rel="noopener">USITC</a>' +
              " · " +
              '<a href="' + escapeHtml(r.crossUrl) + '" target="_blank" rel="noopener">CBP Rulings</a>' +
            "</div>" +
            '<div class="hts-cat-tag">' + escapeHtml(r.category) + "</div>" +
          "</td>" +
          '<td class="hts-desc-cell">' +
            '<div class="hts-desc">' + escapeHtml(r.description) + "</div>" +
            ctxHtml +
          "</td>" +
          '<td><span class="' + rateClass + '">' + escapeHtml(r.generalRate) + "</span></td>" +
          '<td class="hts-special">' + escapeHtml(r.specialRate) + "</td>" +
          '<td class="hts-col2">' + escapeHtml(r.column2Rate) + "</td>" +
          '<td class="hts-units">' + escapeHtml(r.units) + "</td>" +
        "</tr>"
      );
    }).join("");

    els.tbody.innerHTML = rowsHtml;
  }

  els.tbody.addEventListener("click", function (ev) {
    const btn = ev.target.closest("button[data-copy-code]");
    if (!btn) return;
    copyText(btn.dataset.copyCode, btn, "Copied");
  });

  els.input.addEventListener("input", function () {
    render();
    syncUrlParams();
  });

  if (els.clearBtn) {
    els.clearBtn.addEventListener("click", function () {
      els.input.value = "";
      activeCategory = "All";
      if (els.freeToggle) els.freeToggle.checked = false;
      if (els.catBar) {
        els.catBar.querySelectorAll("button[data-cat]").forEach(function (b) {
          b.classList.toggle("active", b.dataset.cat === "All");
        });
      }
      render();
      syncUrlParams();
      els.input.focus();
    });
  }

  if (els.freeToggle) {
    els.freeToggle.addEventListener("change", function () {
      render();
      syncUrlParams();
    });
  }

  els.chips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      els.input.value = chip.dataset.htsExample || "";
      activeCategory = "All";
      if (els.catBar) {
        els.catBar.querySelectorAll("button[data-cat]").forEach(function (b) {
          b.classList.toggle("active", b.dataset.cat === "All");
        });
      }
      render();
      syncUrlParams();
    });
  });

  if (els.shareBtn) {
    els.shareBtn.addEventListener("click", function () {
      syncUrlParams();
      copyText(window.location.href, els.shareBtn, "Link copied");
    });
  }

  els.copyBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      const target = document.getElementById(btn.dataset.copyTarget);
      if (!target) return;
      copyText(target.textContent.trim(), btn, "Copied");
    });
  });

  readUrlParams();

  fetch(DATA_URL)
    .then(function (resp) {
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      return resp.json();
    })
    .then(function (data) {
      dataset = data;
      records = (data.records || []).map(function (r) {
        r._hayDesc = (r.description || "").toLowerCase();
        r._hayFull = (
          (r.htsCode || "") + " " +
          (r.digits || "") + " " +
          (r.fullDescription || "") + " " +
          (r.category || "")
        ).toLowerCase();
        return r;
      });
      if (els.meta) {
        const fetched = (data.fetched_at || "").slice(0, 10);
        els.meta.textContent =
          "Official USITC " + (data.revision || "HTS") +
          (data.release_name ? " (" + data.release_name + ")" : "") +
          " · " + records.length + " curated high-demand tariff lines indexed (from " +
          (data.total_usitc_tariff_lines || 0).toLocaleString() + " total USITC lines)" +
          (fetched ? " · Snapshot fetched " + fetched : "");
      }
      buildCategories(data.categories || []);
      render();
    })
    .catch(function (err) {
      if (els.status) {
        els.status.textContent = "Could not load hts-data.json (" + err.message + "). Refresh or open hts-data.json directly.";
      }
    });
})();

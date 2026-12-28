/* Live measured MCP health & latency status checker for /mcp/remote/ (100% client-side, CSP-safe) */
(function () {
  "use strict";

  var HEALTH_URL = "https://mcp.pandafederation.com/health";
  var META_URL = "https://mcp.pandafederation.com/metadata.json";

  function init() {
    var card = document.getElementById("mcp-live-status");
    if (!card) return;

    var badgeEl = document.getElementById("mcp-status-badge");
    var latencyEl = document.getElementById("mcp-status-latency");
    var toolsEl = document.getElementById("mcp-status-tools");
    var versionEl = document.getElementById("mcp-status-version");
    var transportEl = document.getElementById("mcp-status-transport");
    var checkedEl = document.getElementById("mcp-status-checked");
    var noteEl = document.getElementById("mcp-status-note");
    var refreshBtn = document.getElementById("mcp-status-refresh");

    function setBadge(kind, text) {
      if (!badgeEl) return;
      badgeEl.className = "mcp-st-badge mcp-st-" + kind;
      badgeEl.textContent = text;
    }

    async function timedJson(url) {
      var t0 = performance.now();
      var res = await fetch(url, { method: "GET", cache: "no-store", headers: { Accept: "application/json" } });
      var elapsed = Math.max(1, Math.round(performance.now() - t0));
      var data = null;
      try {
        data = await res.json();
      } catch (_) {
        data = null;
      }
      return { ok: res.ok, status: res.status, ms: elapsed, data: data };
    }

    async function runCheck() {
      card.setAttribute("aria-busy", "true");
      if (refreshBtn) {
        refreshBtn.disabled = true;
        refreshBtn.textContent = "Checking…";
      }
      setBadge("loading", "Checking…");
      if (noteEl) noteEl.textContent = "Measuring live round-trip from your browser to mcp.pandafederation.com…";

      var healthRes = null;
      var metaRes = null;
      var healthErr = null;
      var metaErr = null;

      await Promise.all([
        timedJson(HEALTH_URL).then(function (r) { healthRes = r; }).catch(function (e) { healthErr = e; }),
        timedJson(META_URL).then(function (r) { metaRes = r; }).catch(function (e) { metaErr = e; })
      ]);

      var nowStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      if (checkedEl) checkedEl.textContent = "Last checked " + nowStr;

      var healthOk = !!(healthRes && healthRes.ok && healthRes.data && healthRes.data.ok === true);
      var metaOk = !!(metaRes && metaRes.ok && metaRes.data && typeof metaRes.data === "object");

      if (healthOk && metaOk) {
        var meta = metaRes.data;
        var toolCount = typeof meta.tool_count === "number"
          ? meta.tool_count
          : (typeof healthRes.data.tools === "number" ? healthRes.data.tools : null);
        var version = meta.version || (healthRes.data.server && healthRes.data.server.version) || "unknown";
        var transport = meta.transport || "streamable-http";
        var protocol = meta.protocol_version ? " · " + meta.protocol_version : "";

        setBadge("online", "Online");
        if (latencyEl) latencyEl.textContent = healthRes.ms + " ms";
        if (toolsEl) toolsEl.textContent = toolCount !== null ? String(toolCount) : "—";
        if (versionEl) versionEl.textContent = "v" + String(version).replace(/^v/i, "");
        if (transportEl) transportEl.textContent = transport + protocol;
        if (noteEl) {
          noteEl.textContent = "Live check passed (/health " + healthRes.ms + " ms, /metadata.json " + metaRes.ms + " ms).";
        }
      } else if (healthOk && !metaOk) {
        var fallbackTools = typeof healthRes.data.tools === "number" ? String(healthRes.data.tools) : "—";
        var fallbackVer = (healthRes.data.server && healthRes.data.server.version) ? "v" + String(healthRes.data.server.version).replace(/^v/i, "") : "—";
        setBadge("degraded", "Degraded");
        if (latencyEl) latencyEl.textContent = healthRes.ms + " ms";
        if (toolsEl) toolsEl.textContent = fallbackTools;
        if (versionEl) versionEl.textContent = fallbackVer;
        if (transportEl) transportEl.textContent = "—";
        if (noteEl) {
          var metaReason = metaErr ? (metaErr.message || "network error") : ("HTTP " + (metaRes ? metaRes.status : "error"));
          noteEl.textContent = "/health responded OK (" + healthRes.ms + " ms), but /metadata.json failed (" + metaReason + ").";
        }
      } else {
        setBadge("error", "Unreachable");
        if (latencyEl) latencyEl.textContent = "—";
        if (toolsEl) toolsEl.textContent = "—";
        if (versionEl) versionEl.textContent = "—";
        if (transportEl) transportEl.textContent = "—";
        if (noteEl) {
          var reason = healthErr
            ? (healthErr.message || "network or CORS error")
            : ("HTTP " + (healthRes ? healthRes.status : "error"));
          noteEl.textContent = "Live browser check could not reach /health (" + reason + "). Try opening the endpoint directly or click Refresh.";
        }
      }

      card.setAttribute("aria-busy", "false");
      if (refreshBtn) {
        refreshBtn.disabled = false;
        refreshBtn.textContent = "Refresh";
      }
    }

    if (refreshBtn) {
      refreshBtn.addEventListener("click", runCheck);
    }
    runCheck();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

/* Email Security Checker (SPF, DKIM, DMARC, MX, MTA-STS & TLS-RPT)
 * Client-side DNS-over-HTTPS checker (dns.google with cloudflare-dns.com fallback)
 * + Offline SPF/DMARC/DKIM record linter. Zero backend, zero tracking of queried domains.
 * Built by Panda Federation — https://pandafederation.com/tools/email-security-checker/
 */
(function (root) {
  "use strict";

  var DEFAULT_DKIM_SELECTORS = [
    "google", "selector1", "selector2", "default", "k1", "s1", "s2",
    "dkim", "mail", "mandrill", "resend", "pm", "fm1", "zoho"
  ];

  var RR_TYPES = { A: 1, CNAME: 5, MX: 15, TXT: 16, AAAA: 28 };

  function normalizeDomain(input) {
    if (!input || typeof input !== "string") return "";
    var s = input.trim().toLowerCase();
    s = s.replace(/^mailto:/i, "");
    if (s.indexOf("@") !== -1) {
      s = s.slice(s.lastIndexOf("@") + 1);
    }
    s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
    s = s.split(/[\/?#]/)[0];
    s = s.replace(/:\d+$/, "");
    s = s.replace(/^\.+|\.+$/g, "");
    if (!s || s.length > 253) return "";
    var re = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
    return re.test(s) ? s : "";
  }

  function parseTxtData(raw) {
    if (typeof raw !== "string") return "";
    var s = raw.trim();
    if (!s) return "";
    // Handle RFC-style quoted TXT strings (single or multi-chunk: "part1" "part2")
    if (s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') {
      var out = "";
      var i = 0;
      var inQuote = false;
      var parsedAny = false;
      while (i < s.length) {
        var ch = s.charAt(i);
        if (!inQuote) {
          if (ch === '"') {
            inQuote = true;
            parsedAny = true;
          }
          i++;
        } else {
          if (ch === "\\" && i + 1 < s.length) {
            out += s.charAt(i + 1);
            i += 2;
          } else if (ch === '"') {
            inQuote = false;
            i++;
          } else {
            out += ch;
            i++;
          }
        }
      }
      if (parsedAny && !inQuote) return out;
    }
    return s;
  }

  var dnsCache = new Map();
  var DNS_CACHE_TTL_MS = 60000;

  async function queryDns(name, type, fetchImpl) {
    var fetcher = fetchImpl || (typeof fetch === "function" ? fetch.bind(root) : null);
    if (!fetcher) throw new Error("No fetch implementation available");
    var typeUpper = String(type).toUpperCase();
    var expectedTypeNum = RR_TYPES[typeUpper] || 0;
    var cacheKey = !fetchImpl ? (String(name).toLowerCase() + "|" + typeUpper) : null;
    if (cacheKey) {
      var hit = dnsCache.get(cacheKey);
      if (hit && hit.expires > Date.now()) return hit.value;
    }

    var endpoints = [
      {
        provider: "dns.google",
        url: "https://dns.google/resolve?name=" + encodeURIComponent(name) + "&type=" + encodeURIComponent(typeUpper),
        headers: { Accept: "application/dns-json" }
      },
      {
        provider: "cloudflare-dns.com",
        url: "https://cloudflare-dns.com/dns-query?name=" + encodeURIComponent(name) + "&type=" + encodeURIComponent(typeUpper),
        headers: { Accept: "application/dns-json" }
      }
    ];

    var lastErr = null;
    for (var i = 0; i < endpoints.length; i++) {
      var ep = endpoints[i];
      try {
        var res = await fetcher(ep.url, { headers: ep.headers });
        if (!res.ok) {
          var ra = (res.status === 429 || res.status === 503) && res.headers ? Number(res.headers.get("Retry-After") || 0) : 0;
          lastErr = new Error(
            ep.provider + " HTTP " + res.status + (ra > 0 ? " (retry after " + Math.round(ra) + "s)" : "")
          );
          continue;
        }
        var json = await res.json();
        var answers = Array.isArray(json.Answer) ? json.Answer : [];
        var filtered = answers
          .filter(function (a) { return !expectedTypeNum || a.type === expectedTypeNum; })
          .map(function (a) {
            return {
              name: a.name,
              type: a.type,
              ttl: a.TTL,
              data: typeUpper === "TXT" ? parseTxtData(a.data) : String(a.data || "")
            };
          });
        var resultObj = {
          status: typeof json.Status === "number" ? json.Status : 0,
          answers: filtered,
          provider: ep.provider,
          error: null
        };
        if (cacheKey) {
          if (dnsCache.size >= 250) dnsCache.delete(dnsCache.keys().next().value);
          dnsCache.set(cacheKey, { value: resultObj, expires: Date.now() + DNS_CACHE_TTL_MS });
        }
        return resultObj;
      } catch (err) {
        lastErr = err;
      }
    }
    return {
      status: -1,
      answers: [],
      provider: null,
      error: lastErr ? String(lastErr.message || lastErr) : "DNS query failed"
    };
  }

  function parseSpfRecord(raw) {
    var record = parseTxtData(raw).trim();
    var result = {
      raw: record,
      valid: false,
      mechanisms: [],
      modifiers: [],
      includes: [],
      redirect: null,
      allQualifier: null,
      ownLookups: 0,
      issues: [],
      status: "fail"
    };

    if (!/^v=spf1(?:\s|$)/i.test(record)) {
      result.issues.push({ severity: "fail", code: "not-spf", message: "Record does not start with v=spf1." });
      return result;
    }

    var tokens = record.split(/\s+/).slice(1).filter(Boolean);
    var seenAll = false;

    for (var i = 0; i < tokens.length; i++) {
      var tok = tokens[i];
      if (seenAll && !/^[a-z][a-z0-9._-]*=/i.test(tok)) {
        result.issues.push({
          severity: "warn",
          code: "after-all",
          message: "Mechanism '" + tok + "' appears after 'all' and will never be evaluated."
        });
      }

      // Modifier (key=value)
      var modMatch = tok.match(/^([a-z][a-z0-9._-]*)=(.*)$/i);
      if (modMatch) {
        var modKey = modMatch[1].toLowerCase();
        var modVal = modMatch[2];
        result.modifiers.push({ key: modKey, value: modVal, raw: tok });
        if (modKey === "redirect") {
          result.redirect = modVal;
          result.ownLookups += 1;
        } else if (modKey !== "exp") {
          result.issues.push({
            severity: "info",
            code: "unknown-modifier",
            message: "Unknown SPF modifier '" + tok + "' (ignored by receivers per RFC 7208)."
          });
        }
        continue;
      }

      // Mechanism ([+|-|~|?]type[:value][/cidr])
      var mechMatch = tok.match(/^([+\-~?]?)(all|include|a|mx|ptr|ip4|ip6|exists)(?::([^/]+))?(?:\/(.+))?$/i);
      if (!mechMatch) {
        result.issues.push({
          severity: "fail",
          code: "syntax-error",
          message: "Unrecognized SPF mechanism or syntax error: '" + tok + "'."
        });
        continue;
      }

      var qual = mechMatch[1] || "+";
      var type = mechMatch[2].toLowerCase();
      var val = mechMatch[3] || "";
      var cidr = mechMatch[4] || "";
      var mech = { qualifier: qual, type: type, value: val, cidr: cidr, raw: tok, countsLookup: false };

      if (type === "include" || type === "a" || type === "mx" || type === "ptr" || type === "exists") {
        mech.countsLookup = true;
        result.ownLookups += 1;
      }

      if (type === "include") {
        if (!val) {
          result.issues.push({ severity: "fail", code: "empty-include", message: "include mechanism is missing a target domain." });
        } else {
          result.includes.push(val.toLowerCase());
        }
      } else if (type === "ptr") {
        result.issues.push({
          severity: "warn",
          code: "deprecated-ptr",
          message: "The 'ptr' mechanism is deprecated by RFC 7208 §5.5 (slow and unreliable)."
        });
      } else if (type === "all") {
        seenAll = true;
        result.allQualifier = qual;
        if (qual === "+") {
          result.issues.push({
            severity: "fail",
            code: "plus-all",
            message: "CRITICAL: '+all' authorizes any server on the internet to send email as this domain."
          });
        } else if (qual === "?") {
          result.issues.push({
            severity: "warn",
            code: "neutral-all",
            message: "'?all' (neutral) provides no spoofing protection. Use '~all' or '-all'."
          });
        } else if (qual === "~") {
          result.issues.push({
            severity: "pass",
            code: "softfail-all",
            message: "'~all' (softfail) marks unauthorized senders as suspicious; pair with DMARC p=quarantine or p=reject."
          });
        } else if (qual === "-") {
          result.issues.push({
            severity: "pass",
            code: "hardfail-all",
            message: "'-all' (hardfail) strictly rejects unauthorized senders."
          });
        }
      } else if (type === "ip4" && !val) {
        result.issues.push({ severity: "fail", code: "empty-ip4", message: "ip4 mechanism is missing an IPv4 address." });
      } else if (type === "ip6" && !val) {
        result.issues.push({ severity: "fail", code: "empty-ip6", message: "ip6 mechanism is missing an IPv6 address." });
      }

      result.mechanisms.push(mech);
    }

    if (!seenAll && !result.redirect) {
      result.issues.push({
        severity: "warn",
        code: "missing-all",
        message: "No 'all' mechanism or 'redirect=' modifier found (defaults to '?all' neutral)."
      });
    }

    if (result.ownLookups > 10) {
      result.issues.push({
        severity: "fail",
        code: "too-many-lookups",
        message: "Exceeds RFC 7208 limit of 10 DNS lookups (" + result.ownLookups + " in this record alone)."
      });
    }

    var hasFail = result.issues.some(function (x) { return x.severity === "fail"; });
    var hasWarn = result.issues.some(function (x) { return x.severity === "warn"; });
    result.valid = !result.issues.some(function (x) { return x.code === "syntax-error" || x.code === "not-spf"; });
    result.status = hasFail ? "fail" : (hasWarn ? "warn" : "pass");
    return result;
  }

  async function checkSpf(domain, resolver) {
    var query = resolver || queryDns;
    var rootRes = await query(domain, "TXT");
    if (rootRes.error) {
      return {
        status: "fail",
        found: false,
        records: [],
        parsed: null,
        totalLookups: 0,
        tree: null,
        issues: [{ severity: "fail", code: "dns-error", message: "DNS lookup failed: " + rootRes.error }]
      };
    }

    var spfRecords = rootRes.answers
      .map(function (a) { return a.data; })
      .filter(function (txt) { return /^v=spf1(?:\s|$)/i.test(txt.trim()); });

    if (spfRecords.length === 0) {
      return {
        status: "fail",
        found: false,
        records: [],
        parsed: null,
        totalLookups: 0,
        tree: null,
        issues: [{ severity: "fail", code: "missing-spf", message: "No SPF (v=spf1) TXT record found on " + domain + "." }]
      };
    }

    var issues = [];
    if (spfRecords.length > 1) {
      issues.push({
        severity: "fail",
        code: "multiple-spf",
        message: "Multiple SPF records found (" + spfRecords.length + "). RFC 7208 §3.2 requires exactly one; multiple records cause a permerror."
      });
    }

    var parsed = parseSpfRecord(spfRecords[0]);
    issues = issues.concat(parsed.issues);

    var totalLookups = parsed.ownLookups;
    var visited = {};
    visited[domain.toLowerCase()] = true;
    var MAX_DEPTH = 6;

    async function resolveChild(target, relation, depth) {
      var cleanTarget = target.toLowerCase().replace(/\.$/, "");
      if (visited[cleanTarget]) {
        return { domain: cleanTarget, relation: relation, record: null, ownLookups: 0, children: [], cycle: true, depthLimit: false, error: null };
      }
      if (depth > MAX_DEPTH) {
        return { domain: cleanTarget, relation: relation, record: null, ownLookups: 0, children: [], cycle: false, depthLimit: true, error: null };
      }
      visited[cleanTarget] = true;
      var res = await query(cleanTarget, "TXT");
      if (res.error) {
        return { domain: cleanTarget, relation: relation, record: null, ownLookups: 0, children: [], cycle: false, depthLimit: false, error: res.error };
      }
      var recs = res.answers.map(function (a) { return a.data; }).filter(function (t) { return /^v=spf1(?:\s|$)/i.test(t.trim()); });
      if (recs.length === 0) {
        return { domain: cleanTarget, relation: relation, record: null, ownLookups: 0, children: [], cycle: false, depthLimit: false, error: "No SPF record found" };
      }
      var childParsed = parseSpfRecord(recs[0]);
      totalLookups += childParsed.ownLookups;
      var subTargets = childParsed.includes.map(function (inc) { return { target: inc, rel: "include" }; });
      if (childParsed.redirect) {
        subTargets.push({ target: childParsed.redirect, rel: "redirect" });
      }
      var children = [];
      for (var j = 0; j < subTargets.length; j++) {
        children.push(await resolveChild(subTargets[j].target, subTargets[j].rel, depth + 1));
      }
      return {
        domain: cleanTarget,
        relation: relation,
        record: recs[0],
        ownLookups: childParsed.ownLookups,
        children: children,
        cycle: false,
        depthLimit: false,
        error: null
      };
    }

    var rootTargets = parsed.includes.map(function (inc) { return { target: inc, rel: "include" }; });
    if (parsed.redirect) {
      rootTargets.push({ target: parsed.redirect, rel: "redirect" });
    }
    var rootChildren = [];
    for (var k = 0; k < rootTargets.length; k++) {
      rootChildren.push(await resolveChild(rootTargets[k].target, rootTargets[k].rel, 1));
    }

    var tree = {
      domain: domain,
      relation: "root",
      record: spfRecords[0],
      ownLookups: parsed.ownLookups,
      children: rootChildren,
      cycle: false,
      depthLimit: false,
      error: null
    };

    if (totalLookups > 10 && !issues.some(function (x) { return x.code === "too-many-lookups"; })) {
      issues.push({
        severity: "fail",
        code: "too-many-lookups",
        message: "Recursive SPF lookup count is " + totalLookups + "/10, exceeding the RFC 7208 §4.6.4 limit of 10 DNS lookups (causes permerror)."
      });
    } else if (totalLookups >= 8 && totalLookups <= 10) {
      issues.push({
        severity: "warn",
        code: "near-lookup-limit",
        message: "Recursive SPF lookup count is " + totalLookups + "/10 (close to the RFC 7208 limit of 10)."
      });
    }

    var hasFail = issues.some(function (x) { return x.severity === "fail"; });
    var hasWarn = issues.some(function (x) { return x.severity === "warn"; });

    return {
      status: hasFail ? "fail" : (hasWarn ? "warn" : "pass"),
      found: true,
      records: spfRecords,
      parsed: parsed,
      totalLookups: totalLookups,
      tree: tree,
      issues: issues
    };
  }

  function parseDmarcRecord(raw) {
    var record = parseTxtData(raw).trim();
    var result = {
      raw: record,
      valid: false,
      tags: {},
      policy: null,
      subdomainPolicy: null,
      pct: 100,
      rua: [],
      ruf: [],
      adkim: "r",
      aspf: "r",
      fo: "0",
      ri: 86400,
      issues: [],
      status: "fail"
    };

    if (!/^v=DMARC1\s*(?:;|$)/i.test(record)) {
      result.issues.push({ severity: "fail", code: "not-dmarc", message: "Record does not start with v=DMARC1." });
      return result;
    }

    var parts = record.split(";").map(function (p) { return p.trim(); }).filter(Boolean);
    for (var i = 0; i < parts.length; i++) {
      var eq = parts[i].indexOf("=");
      if (eq === -1) {
        result.issues.push({ severity: "warn", code: "malformed-tag", message: "Malformed DMARC tag: '" + parts[i] + "'." });
        continue;
      }
      var key = parts[i].slice(0, eq).trim().toLowerCase();
      var val = parts[i].slice(eq + 1).trim();
      result.tags[key] = val;
    }

    var p = (result.tags.p || "").toLowerCase();
    if (!p) {
      result.issues.push({ severity: "fail", code: "missing-p", message: "Required 'p=' policy tag is missing." });
    } else if (p !== "none" && p !== "quarantine" && p !== "reject") {
      result.issues.push({ severity: "fail", code: "invalid-p", message: "Invalid DMARC policy p='" + p + "'. Must be none, quarantine, or reject." });
    } else {
      result.policy = p;
      if (p === "none") {
        result.issues.push({
          severity: "warn",
          code: "policy-none",
          message: "Policy is p=none (monitor only). Unauthorized spoofed mail is still delivered; upgrade to p=quarantine or p=reject after reviewing reports."
        });
      } else if (p === "quarantine") {
        result.issues.push({
          severity: "pass",
          code: "policy-quarantine",
          message: "Policy is p=quarantine (spoofed mail sent to spam/junk). p=reject is the strictest level."
        });
      } else if (p === "reject") {
        result.issues.push({
          severity: "pass",
          code: "policy-reject",
          message: "Policy is p=reject (strictest enforcement — receivers block unauthenticated mail)."
        });
      }
    }

    if (result.tags.sp) {
      var sp = result.tags.sp.toLowerCase();
      result.subdomainPolicy = sp;
      if (sp !== "none" && sp !== "quarantine" && sp !== "reject") {
        result.issues.push({ severity: "warn", code: "invalid-sp", message: "Invalid subdomain policy sp='" + sp + "'." });
      } else if (sp === "none" && (p === "quarantine" || p === "reject")) {
        result.issues.push({ severity: "warn", code: "weak-sp", message: "Subdomain policy sp=none is weaker than root policy p=" + p + "." });
      }
    } else {
      result.subdomainPolicy = result.policy;
    }

    if (result.tags.pct !== undefined) {
      var pctNum = Number(result.tags.pct);
      if (isNaN(pctNum) || pctNum < 0 || pctNum > 100) {
        result.issues.push({ severity: "warn", code: "invalid-pct", message: "Invalid pct='" + result.tags.pct + "' (must be 0-100)." });
      } else {
        result.pct = pctNum;
        if (pctNum < 100) {
          result.issues.push({
            severity: "warn",
            code: "partial-pct",
            message: "pct=" + pctNum + " applies DMARC policy to only " + pctNum + "% of failing messages. Raise to pct=100 for full protection."
          });
        }
      }
    }

    if (result.tags.rua) {
      result.rua = result.tags.rua.split(",").map(function (u) { return u.trim(); }).filter(Boolean);
      var badRua = result.rua.filter(function (u) { return !/^mailto:/i.test(u); });
      if (badRua.length > 0) {
        result.issues.push({ severity: "warn", code: "invalid-rua", message: "rua URI should start with mailto:: " + badRua.join(", ") });
      }
    } else {
      result.issues.push({
        severity: "warn",
        code: "missing-rua",
        message: "No 'rua=' aggregate reporting address configured. Adding rua=mailto:... gives visibility into who sends as your domain."
      });
    }

    if (result.tags.ruf) {
      result.ruf = result.tags.ruf.split(",").map(function (u) { return u.trim(); }).filter(Boolean);
    }

    if (result.tags.adkim) {
      result.adkim = result.tags.adkim.toLowerCase();
      if (result.adkim !== "r" && result.adkim !== "s") {
        result.issues.push({ severity: "warn", code: "invalid-adkim", message: "Invalid adkim='" + result.tags.adkim + "' (use r or s)." });
      }
    }
    if (result.tags.aspf) {
      result.aspf = result.tags.aspf.toLowerCase();
      if (result.aspf !== "r" && result.aspf !== "s") {
        result.issues.push({ severity: "warn", code: "invalid-aspf", message: "Invalid aspf='" + result.tags.aspf + "' (use r or s)." });
      }
    }
    if (result.tags.fo) result.fo = result.tags.fo;
    if (result.tags.ri) result.ri = Number(result.tags.ri) || 86400;

    var hasFail = result.issues.some(function (x) { return x.severity === "fail"; });
    var hasWarn = result.issues.some(function (x) { return x.severity === "warn"; });
    result.valid = !hasFail;
    result.status = hasFail ? "fail" : (hasWarn ? "warn" : "pass");
    return result;
  }

  async function checkDmarc(domain, resolver) {
    var query = resolver || queryDns;
    var host = "_dmarc." + domain;
    var res = await query(host, "TXT");
    if (res.error) {
      return {
        status: "fail",
        found: false,
        host: host,
        records: [],
        parsed: null,
        issues: [{ severity: "fail", code: "dns-error", message: "DNS lookup failed: " + res.error }]
      };
    }

    var dmarcRecords = res.answers
      .map(function (a) { return a.data; })
      .filter(function (txt) { return /^v=DMARC1\s*(?:;|$)/i.test(txt.trim()); });

    if (dmarcRecords.length === 0) {
      return {
        status: "fail",
        found: false,
        host: host,
        records: [],
        parsed: null,
        issues: [{ severity: "fail", code: "missing-dmarc", message: "No DMARC record found at " + host + "." }]
      };
    }

    var issues = [];
    if (dmarcRecords.length > 1) {
      issues.push({
        severity: "fail",
        code: "multiple-dmarc",
        message: "Multiple DMARC records found (" + dmarcRecords.length + "). RFC 7489 requires a single DMARC TXT record."
      });
    }

    var parsed = parseDmarcRecord(dmarcRecords[0]);
    issues = issues.concat(parsed.issues);
    var hasFail = issues.some(function (x) { return x.severity === "fail"; });
    var hasWarn = issues.some(function (x) { return x.severity === "warn"; });

    return {
      status: hasFail ? "fail" : (hasWarn ? "warn" : "pass"),
      found: true,
      host: host,
      records: dmarcRecords,
      parsed: parsed,
      issues: issues
    };
  }

  function estimateRsaBits(base64Key) {
    var clean = String(base64Key || "").replace(/\s+/g, "");
    if (!clean) return 0;
    var padding = (clean.match(/=+$/) || [""])[0].length;
    var bytes = Math.floor((clean.length * 3) / 4) - padding;
    if (bytes <= 0) return 0;
    if (bytes <= 100) return 512;
    if (bytes <= 190) return 1024;
    if (bytes <= 340) return 2048;
    if (bytes <= 600) return 4096;
    return 4096;
  }

  function parseDkimRecord(raw, selector) {
    var record = parseTxtData(raw).trim();
    var result = {
      selector: selector || "",
      raw: record,
      valid: false,
      tags: {},
      keyType: "rsa",
      publicKey: "",
      revoked: false,
      estimatedBits: 0,
      issues: [],
      status: "fail"
    };

    var parts = record.split(";").map(function (p) { return p.trim(); }).filter(Boolean);
    for (var i = 0; i < parts.length; i++) {
      var eq = parts[i].indexOf("=");
      if (eq === -1) continue;
      var k = parts[i].slice(0, eq).trim().toLowerCase();
      var v = parts[i].slice(eq + 1).trim();
      result.tags[k] = v;
    }

    if (result.tags.v && result.tags.v.toUpperCase() !== "DKIM1") {
      result.issues.push({ severity: "fail", code: "invalid-v", message: "Invalid DKIM version v=" + result.tags.v + " (expected DKIM1)." });
    }
    if (!("p" in result.tags)) {
      result.issues.push({ severity: "fail", code: "missing-p", message: "Not a valid DKIM key record (missing 'p=' public key tag)." });
      return result;
    }

    result.keyType = (result.tags.k || "rsa").toLowerCase();
    result.publicKey = result.tags.p.replace(/\s+/g, "");

    if (result.publicKey === "") {
      result.revoked = true;
      result.valid = true;
      result.issues.push({
        severity: "warn",
        code: "revoked-key",
        message: "Empty 'p=' tag: this DKIM selector has been explicitly revoked."
      });
      result.status = "warn";
      return result;
    }

    if (result.keyType === "ed25519") {
      result.estimatedBits = 256;
      result.issues.push({ severity: "pass", code: "ed25519-key", message: "Ed25519 DKIM key (strong modern elliptic-curve key)." });
    } else {
      result.estimatedBits = estimateRsaBits(result.publicKey);
      if (result.estimatedBits < 1024) {
        result.issues.push({
          severity: "fail",
          code: "weak-key",
          message: "Weak RSA key (~" + result.estimatedBits + "-bit). Upgrade to at least 1024-bit (2048-bit recommended)."
        });
      } else if (result.estimatedBits < 2048) {
        result.issues.push({
          severity: "warn",
          code: "rsa-1024",
          message: "1024-bit RSA key detected. Acceptable, but 2048-bit RSA is recommended by modern mailbox providers."
        });
      } else {
        result.issues.push({
          severity: "pass",
          code: "strong-key",
          message: "~" + result.estimatedBits + "-bit RSA DKIM key (strong)."
        });
      }
    }

    if (result.tags.t && result.tags.t.toLowerCase().indexOf("y") !== -1) {
      result.issues.push({ severity: "warn", code: "testing-mode", message: "Selector has t=y (testing mode enabled)." });
    }

    var hasFail = result.issues.some(function (x) { return x.severity === "fail"; });
    var hasWarn = result.issues.some(function (x) { return x.severity === "warn"; });
    result.valid = !hasFail;
    result.status = hasFail ? "fail" : (hasWarn ? "warn" : "pass");
    return result;
  }

  async function checkDkim(domain, customSelectors, resolver) {
    var query = resolver || queryDns;
    var extras = Array.isArray(customSelectors) ? customSelectors : [];
    var seen = {};
    var selectors = [];
    DEFAULT_DKIM_SELECTORS.concat(extras).forEach(function (s) {
      var clean = String(s || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
      if (clean && !seen[clean]) {
        seen[clean] = true;
        selectors.push(clean);
      }
    });

    var lookups = await Promise.all(selectors.map(async function (sel) {
      var host = sel + "._domainkey." + domain;
      var res = await query(host, "TXT");
      var dkimTxts = res.answers
        .map(function (a) { return a.data; })
        .filter(function (txt) { return /(?:^|;\s*)p=/i.test(txt) || /^v=DKIM1/i.test(txt); });
      if (dkimTxts.length === 0) {
        return { selector: sel, host: host, found: false, parsed: null };
      }
      return { selector: sel, host: host, found: true, parsed: parseDkimRecord(dkimTxts[0], sel) };
    }));

    var foundKeys = lookups.filter(function (x) { return x.found; });
    var activeKeys = foundKeys.filter(function (x) { return x.parsed && !x.parsed.revoked; });
    var issues = [];
    var status = "warn";

    if (foundKeys.length === 0) {
      issues.push({
        severity: "warn",
        code: "no-common-dkim",
        message: "No DKIM key found across " + selectors.length + " common selectors. The domain may use a custom selector — enter it above if known."
      });
      status = "warn";
    } else if (activeKeys.length === 0) {
      issues.push({
        severity: "warn",
        code: "all-revoked",
        message: "Only revoked DKIM selector(s) (empty p=) were found."
      });
      status = "warn";
    } else {
      var anyWeak = activeKeys.some(function (k) { return k.parsed.status === "fail"; });
      var anyWarn = activeKeys.some(function (k) { return k.parsed.status === "warn"; });
      status = anyWeak ? "fail" : (anyWarn ? "warn" : "pass");
      issues.push({
        severity: status,
        code: "dkim-found",
        message: "Found " + activeKeys.length + " active DKIM selector(s): " + activeKeys.map(function (k) { return k.selector; }).join(", ") + "."
      });
    }

    return {
      status: status,
      probedSelectors: selectors,
      found: foundKeys,
      activeCount: activeKeys.length,
      issues: issues
    };
  }

  function detectMailProvider(mxHosts) {
    var joined = mxHosts.map(function (m) { return m.exchange.toLowerCase(); }).join(" ");
    if (!joined) return "None detected";
    if (/google\.com|googlemail\.com/.test(joined)) return "Google Workspace";
    if (/protection\.outlook\.com|olc\.protection\.outlook/.test(joined)) return "Microsoft 365";
    if (/mx\.cloudflare\.net/.test(joined)) return "Cloudflare Email Routing";
    if (/messagingengine\.com/.test(joined)) return "Fastmail";
    if (/protonmail\.ch/.test(joined)) return "Proton Mail";
    if (/zoho\.(com|eu|in)/.test(joined)) return "Zoho Mail";
    if (/amazonaws\.com/.test(joined)) return "Amazon SES / WorkMail";
    if (/mimecast\.com/.test(joined)) return "Mimecast";
    if (/pphosted\.com/.test(joined)) return "Proofpoint";
    if (/improvmx\.com/.test(joined)) return "ImprovMX";
    if (/forwardemail\.net/.test(joined)) return "ForwardEmail";
    if (/mailgun\.org/.test(joined)) return "Mailgun";
    if (/secureserver\.net/.test(joined)) return "GoDaddy";
    if (/registrar-servers\.com|privateemail\.com/.test(joined)) return "Namecheap";
    if (/yahoodns\.net/.test(joined)) return "Yahoo Mail";
    if (/icloud\.com/.test(joined)) return "Apple iCloud Mail";
    return "Custom / Self-hosted (" + mxHosts[0].exchange + ")";
  }

  async function checkTransport(domain, resolver) {
    var query = resolver || queryDns;
    var results = await Promise.all([
      query(domain, "MX"),
      query("_mta-sts." + domain, "TXT"),
      query("_smtp._tls." + domain, "TXT")
    ]);

    var mxRes = results[0];
    var mtaRes = results[1];
    var tlsRes = results[2];

    var mxRecords = mxRes.answers.map(function (a) {
      var parts = a.data.trim().split(/\s+/);
      var prio = Number(parts[0]);
      var exch = (parts[1] || parts[0] || "").replace(/\.$/, "");
      return { priority: isNaN(prio) ? 0 : prio, exchange: exch };
    }).sort(function (a, b) { return a.priority - b.priority; });

    var provider = detectMailProvider(mxRecords);
    var mtaSts = mtaRes.answers.map(function (a) { return a.data; }).filter(function (t) { return /^v=STSv1/i.test(t.trim()); });
    var tlsRpt = tlsRes.answers.map(function (a) { return a.data; }).filter(function (t) { return /^v=TLSRPTv1/i.test(t.trim()); });

    return {
      mx: {
        found: mxRecords.length > 0,
        records: mxRecords,
        provider: provider,
        status: mxRecords.length > 0 ? "pass" : "warn"
      },
      mtaSts: {
        found: mtaSts.length > 0,
        record: mtaSts[0] || null,
        status: mtaSts.length > 0 ? "pass" : "info"
      },
      tlsRpt: {
        found: tlsRpt.length > 0,
        record: tlsRpt[0] || null,
        status: tlsRpt.length > 0 ? "pass" : "info"
      }
    };
  }

  function computeScore(report) {
    var spfPts = 0;
    if (report.spf.found && report.spf.records.length === 1 && report.spf.parsed && report.spf.parsed.valid) {
      spfPts += 15;
      if (report.spf.totalLookups <= 10) spfPts += 5;
      var q = report.spf.parsed.allQualifier;
      if (q === "-") spfPts += 10;
      else if (q === "~") spfPts += 8;
      else if (q === "?") spfPts += 2;
      else if (q === "+") spfPts = Math.min(spfPts, 5);
      if (report.spf.parsed.issues.some(function (i) { return i.code === "deprecated-ptr"; })) {
        spfPts = Math.max(0, spfPts - 3);
      }
    }

    var dmarcPts = 0;
    if (report.dmarc.found && report.dmarc.records.length === 1 && report.dmarc.parsed && report.dmarc.parsed.valid) {
      dmarcPts += 15;
      var pol = report.dmarc.parsed.policy;
      if (pol === "reject") dmarcPts += 15;
      else if (pol === "quarantine") dmarcPts += 12;
      else if (pol === "none") dmarcPts += 4;
      if (report.dmarc.parsed.rua.length > 0) dmarcPts += 5;
      if (report.dmarc.parsed.pct < 100) dmarcPts = Math.max(0, dmarcPts - 4);
    }

    var dkimPts = 0;
    var activeKeys = report.dkim.found.filter(function (k) { return k.parsed && !k.parsed.revoked; });
    if (activeKeys.length > 0) {
      dkimPts += 15;
      var hasStrong = activeKeys.some(function (k) {
        return k.parsed.keyType === "ed25519" || k.parsed.estimatedBits >= 2048;
      });
      var hasOk = activeKeys.some(function (k) { return k.parsed.estimatedBits >= 1024; });
      if (hasStrong) dkimPts += 5;
      else if (hasOk) dkimPts += 3;
    }

    var transportPts = 0;
    if (report.transport.mx.found) transportPts += 7;
    if (report.transport.mtaSts.found) transportPts += 4;
    if (report.transport.tlsRpt.found) transportPts += 4;

    var total = Math.max(0, Math.min(100, spfPts + dmarcPts + dkimPts + transportPts));
    var grade = "F";
    if (total >= 95) grade = "A+";
    else if (total >= 90) grade = "A";
    else if (total >= 85) grade = "A-";
    else if (total >= 80) grade = "B+";
    else if (total >= 75) grade = "B";
    else if (total >= 70) grade = "B-";
    else if (total >= 60) grade = "C";
    else if (total >= 50) grade = "D";

    return {
      total: total,
      grade: grade,
      breakdown: {
        spf: { score: spfPts, max: 30 },
        dmarc: { score: dmarcPts, max: 35 },
        dkim: { score: dkimPts, max: 20 },
        transport: { score: transportPts, max: 15 }
      }
    };
  }

  function buildDmarcValue(existingParsed, domain, overrides) {
    var tags = {};
    if (existingParsed && existingParsed.tags) {
      Object.keys(existingParsed.tags).forEach(function (k) {
        if (k !== "v") tags[k] = existingParsed.tags[k];
      });
    }
    if (overrides) {
      Object.keys(overrides).forEach(function (k) {
        if (overrides[k] === null) delete tags[k];
        else tags[k] = String(overrides[k]);
      });
    }
    if (!tags.rua) {
      tags.rua = "mailto:dmarc@" + domain;
    }
    var order = ["p", "sp", "rua", "ruf", "adkim", "aspf", "pct", "fo", "ri"];
    var out = ["v=DMARC1"];
    order.forEach(function (k) {
      if (tags[k] !== undefined && tags[k] !== "") {
        out.push(k + "=" + tags[k]);
      }
    });
    Object.keys(tags).forEach(function (k) {
      if (order.indexOf(k) === -1 && tags[k] !== undefined && tags[k] !== "") {
        out.push(k + "=" + tags[k]);
      }
    });
    return out.join("; ");
  }

  function generateDnsFixes(domain, report) {
    var fixes = [];
    var mxProvider = (report.transport && report.transport.mx && report.transport.mx.provider) || "";
    var suggestedInclude = "";
    if (mxProvider === "Google Workspace") suggestedInclude = "include:_spf.google.com ";
    else if (mxProvider === "Microsoft 365") suggestedInclude = "include:spf.protection.outlook.com ";
    else if (mxProvider === "Cloudflare Email Routing") suggestedInclude = "include:_spf.mx.cloudflare.net ";
    else if (mxProvider === "Fastmail") suggestedInclude = "include:spf.messagingengine.com ";
    else if (mxProvider === "Proton Mail") suggestedInclude = "include:_spf.protonmail.ch ";
    else if (mxProvider === "Zoho Mail") suggestedInclude = "include:zoho.com ";

    var spf = report.spf || { found: false, records: [], parsed: null, totalLookups: 0 };
    var dmarc = report.dmarc || { found: false, records: [], parsed: null };
    var transport = report.transport || { mx: { found: false }, tlsRpt: { found: false } };

    // --- SPF fixes ---
    if (!spf.found) {
      fixes.push({
        category: "spf",
        priority: "action",
        badge: "Action Needed",
        title: "Add an SPF TXT record",
        host: "@",
        fqdn: domain,
        type: "TXT",
        value: "v=spf1 " + suggestedInclude + "~all",
        note: suggestedInclude
          ? "Pre-filled for " + mxProvider + ". Add any other authorized mail senders (CRM, newsletter, transactional) before ~all. Use 'v=spf1 -all' instead if " + domain + " never sends email."
          : "Add include: entries for every mail service that sends for " + domain + " before ~all (or publish 'v=spf1 -all' if the domain never sends email)."
      });
    } else if (spf.records.length > 1) {
      var seenTok = {};
      var mergedParts = [];
      spf.records.forEach(function (r) {
        var inner = r.replace(/^v=spf1\s*/i, "").replace(/\s*[+\-~?]all\b.*$/i, "").trim();
        inner.split(/\s+/).filter(Boolean).forEach(function (tok) {
          var key = tok.toLowerCase();
          if (!seenTok[key]) {
            seenTok[key] = true;
            mergedParts.push(tok);
          }
        });
      });
      fixes.push({
        category: "spf",
        priority: "action",
        badge: "Action Needed",
        title: "Merge multiple SPF records into one",
        host: "@",
        fqdn: domain,
        type: "TXT",
        value: "v=spf1 " + (mergedParts.length ? mergedParts.join(" ") + " " : "") + "~all",
        note: "RFC 7208 forbids more than one SPF TXT record at the root domain (causes permerror). Replace the " + spf.records.length + " existing SPF records with this single deduplicated record."
      });
    } else if (spf.parsed) {
      var spfRec = spf.records[0];
      var hasPtr = spf.parsed.mechanisms.some(function (m) { return m.type === "ptr"; });
      var cleanedRec = hasPtr
        ? spfRec.replace(/(?:^|\s)[+\-~?]?ptr(?::[^\s]+)?(?=\s|$)/ig, "").replace(/\s+/g, " ").trim()
        : spfRec;

      if (hasPtr) {
        fixes.push({
          category: "spf",
          priority: "action",
          badge: "Action Needed",
          title: "Remove deprecated 'ptr' mechanism from SPF",
          host: "@",
          fqdn: domain,
          type: "TXT",
          value: cleanedRec,
          note: "RFC 7208 §5.5 deprecates 'ptr' because it is slow and unreliable. Publish this cleaned record and add explicit ip4:/ip6: or include: entries if needed."
        });
      }

      if (!spf.parsed.allQualifier && !spf.parsed.redirect) {
        fixes.push({
          category: "spf",
          priority: "action",
          badge: "Action Needed",
          title: "Add an explicit '~all' terminator to SPF",
          host: "@",
          fqdn: domain,
          type: "TXT",
          value: cleanedRec + " ~all",
          note: "Without an 'all' mechanism (or redirect=), receivers default to ?all (neutral). Adding ~all marks unauthorized senders as softfail; switch to -all once all senders are confirmed."
        });
      } else if (spf.parsed.allQualifier === "+" || spf.parsed.allQualifier === "?") {
        fixes.push({
          category: "spf",
          priority: "action",
          badge: "Action Needed",
          title: "Tighten permissive SPF '" + spf.parsed.allQualifier + "all' qualifier",
          host: "@",
          fqdn: domain,
          type: "TXT",
          value: cleanedRec.replace(/[+?]all\b/i, "~all"),
          note: "Replaces " + spf.parsed.allQualifier + "all with ~all (softfail) so unauthorized servers no longer pass SPF. Move to -all once DMARC reports confirm all legitimate senders pass."
        });
      } else if (spf.parsed.allQualifier === "~") {
        fixes.push({
          category: "spf",
          priority: "optional",
          badge: "Optional Hardening",
          title: "Tighten SPF from ~all (softfail) to -all (hardfail)",
          host: "@",
          fqdn: domain,
          type: "TXT",
          value: cleanedRec.replace(/~all\b/i, "-all"),
          note: "Optional hardening: ~all works well alongside DMARC enforcement, while -all tells receivers to reject unauthorized senders outright. Only switch after confirming every legitimate sender is listed."
        });
      }

      if (spf.totalLookups > 10) {
        var dupMap = {};
        var dedupTokens = [];
        var removedCount = 0;
        cleanedRec.split(/\s+/).filter(Boolean).forEach(function (tok, i) {
          var key = tok.toLowerCase();
          if (i === 0 || !dupMap[key]) {
            dupMap[key] = true;
            dedupTokens.push(tok);
          } else {
            removedCount += 1;
          }
        });
        fixes.push({
          category: "spf",
          priority: "action",
          badge: "Action Needed",
          title: "Reduce SPF DNS lookups to 10 or fewer (currently " + spf.totalLookups + "/10)",
          host: "@",
          fqdn: domain,
          type: "TXT",
          value: dedupTokens.join(" "),
          note: (removedCount > 0
            ? "Removed " + removedCount + " duplicate mechanism(s) above. "
            : "") + "SPF allows at most 10 recursive DNS lookups (RFC 7208 §4.6.4); exceeding 10 causes a permerror. Remove unused include:/a/mx mechanisms from the record above or move marketing/transactional mail to a subdomain."
        });
      }
    }

    // --- DMARC fixes ---
    if (!dmarc.found) {
      fixes.push({
        category: "dmarc",
        priority: "action",
        badge: "Step 1 · Monitor",
        title: "Publish a starter DMARC record (p=none, monitor first)",
        host: "_dmarc",
        fqdn: "_dmarc." + domain,
        type: "TXT",
        value: "v=DMARC1; p=none; rua=mailto:dmarc@" + domain + "; adkim=r; aspf=r; pct=100",
        note: "Start here for 2–4 weeks so legitimate mail is never disrupted while you collect daily XML aggregate reports at dmarc@" + domain + " (replace with a real mailbox or DMARC reporting address)."
      });
      fixes.push({
        category: "dmarc",
        priority: "next",
        badge: "Step 2 · Enforce",
        title: "Upgrade DMARC to p=quarantine once reports are clean",
        host: "_dmarc",
        fqdn: "_dmarc." + domain,
        type: "TXT",
        value: "v=DMARC1; p=quarantine; rua=mailto:dmarc@" + domain + "; adkim=r; aspf=r; pct=100",
        note: "After your Step 1 reports confirm all legitimate senders pass SPF or DKIM alignment, replace the TXT value with p=quarantine to send unauthenticated mail to spam. Final Step 3: change p=quarantine to p=reject."
      });
    } else if (dmarc.records.length > 1) {
      var primaryParsed = dmarc.parsed;
      fixes.push({
        category: "dmarc",
        priority: "action",
        badge: "Action Needed",
        title: "Keep only a single DMARC TXT record",
        host: "_dmarc",
        fqdn: "_dmarc." + domain,
        type: "TXT",
        value: primaryParsed
          ? buildDmarcValue(primaryParsed, domain, { p: primaryParsed.policy || "none" })
          : "v=DMARC1; p=none; rua=mailto:dmarc@" + domain + "; adkim=r; aspf=r; pct=100",
        note: "Multiple DMARC TXT records at _dmarc." + domain + " are invalid per RFC 7489 and cause receivers to ignore DMARC. Delete the duplicates and keep this single record."
      });
    } else if (dmarc.parsed) {
      var dp = dmarc.parsed;
      if (!dp.policy) {
        fixes.push({
          category: "dmarc",
          priority: "action",
          badge: "Action Needed",
          title: "Fix invalid/missing DMARC policy (p=)",
          host: "_dmarc",
          fqdn: "_dmarc." + domain,
          type: "TXT",
          value: buildDmarcValue(dp, domain, { p: "none", pct: 100 }),
          note: "Your existing DMARC record is missing a valid p= tag. Publish this corrected record (starting at p=none) so receivers evaluate DMARC and send reports."
        });
      } else if (dp.policy === "none") {
        fixes.push({
          category: "dmarc",
          priority: "action",
          badge: "Next Stage · Enforce",
          title: "Upgrade DMARC from p=none to p=quarantine",
          host: "_dmarc",
          fqdn: "_dmarc." + domain,
          type: "TXT",
          value: buildDmarcValue(dp, domain, { p: "quarantine", pct: 100 }),
          note: "Preserves your existing tags" + (dp.rua.length ? "" : " and adds aggregate reporting (rua=)") + ". Once 2–4 weeks of reports confirm legitimate senders pass SPF/DKIM alignment, publish p=quarantine (then move to p=reject)."
        });
      } else if (dp.policy === "quarantine") {
        if (dp.rua.length === 0) {
          fixes.push({
            category: "dmarc",
            priority: "action",
            badge: "Action Needed",
            title: "Add DMARC aggregate reporting (rua=)",
            host: "_dmarc",
            fqdn: "_dmarc." + domain,
            type: "TXT",
            value: buildDmarcValue(dp, domain, { rua: "mailto:dmarc@" + domain }),
            note: "Adds daily XML aggregate reporting without changing your current p=quarantine policy. Replace dmarc@" + domain + " with a monitored address."
          });
        }
        fixes.push({
          category: "dmarc",
          priority: "next",
          badge: "Final Stage · Reject",
          title: "Advance DMARC from p=quarantine to p=reject" + (dp.pct < 100 ? " at pct=100" : ""),
          host: "_dmarc",
          fqdn: "_dmarc." + domain,
          type: "TXT",
          value: buildDmarcValue(dp, domain, { p: "reject", pct: 100 }),
          note: "Moves to full spoofing protection (p=reject, pct=100) so receivers block unauthenticated mail outright once your quarantine reports show zero legitimate failures."
        });
      } else if (dp.policy === "reject") {
        if (dp.rua.length === 0 || dp.pct < 100) {
          var rejectTitle = dp.rua.length === 0 && dp.pct < 100
            ? "Add DMARC aggregate reporting (rua=) and raise pct=100"
            : (dp.rua.length === 0 ? "Add DMARC aggregate reporting (rua=)" : "Raise DMARC pct from " + dp.pct + "% to 100%");
          fixes.push({
            category: "dmarc",
            priority: "action",
            badge: "Action Needed",
            title: rejectTitle,
            host: "_dmarc",
            fqdn: "_dmarc." + domain,
            type: "TXT",
            value: buildDmarcValue(dp, domain, { pct: 100 }),
            note: dp.rua.length === 0
              ? "Keeps p=reject while adding rua= aggregate reports" + (dp.pct < 100 ? " and applying enforcement to 100% of failing mail" : "") + "."
              : "Applies your existing p=reject policy to 100% of failing messages instead of " + dp.pct + "%."
          });
        }
      }
    }

    if (transport.tlsRpt && !transport.tlsRpt.found && transport.mx && transport.mx.found) {
      fixes.push({
        category: "transport",
        priority: "optional",
        badge: "Optional",
        title: "Enable SMTP TLS Reporting (TLS-RPT)",
        host: "_smtp._tls",
        fqdn: "_smtp._tls." + domain,
        type: "TXT",
        value: "v=TLSRPTv1; rua=mailto:tls-reports@" + domain,
        note: "Receives JSON reports when sending servers hit TLS encryption failures delivering mail to your domain."
      });
    }

    return fixes;
  }

  function applyVerdict(report, dnsFailures) {
    var serious = [];
    var spf = report.spf, dm = report.dmarc;
    function dnsBad(x) { return (x.issues || []).some(function (i) { return i.code === "dns-error"; }); }
    if (!dnsBad(spf)) {
      if (!spf.found || spf.records.length !== 1 || !spf.parsed || !spf.parsed.valid) serious.push("SPF is missing, duplicated or invalid.");
      else if (spf.parsed.allQualifier === "+") serious.push("SPF allows any sender.");
      else if (spf.status === "fail") serious.push("SPF has a failing configuration.");
    }
    if (!dnsBad(dm)) {
      if (!dm.found || dm.records.length !== 1 || !dm.parsed || !dm.parsed.valid) serious.push("DMARC is missing, duplicated or invalid.");
      else if (dm.parsed.policy !== "quarantine" && dm.parsed.policy !== "reject") serious.push("DMARC only monitors; it does not block spoofed email.");
      else if (dm.parsed.pct === 0) serious.push("DMARC applies to 0% of messages.");
    }
    var failures = dnsFailures || [];
    var verdict, label;
    var raw = report.score.total;
    var cap = 100;
    if (serious.length) {
      verdict = "spoofable"; label = "Spoofing risk — fix SPF or DMARC"; cap = 74;
    } else if (failures.length || dnsBad(spf) || dnsBad(dm)) {
      verdict = "incomplete"; label = "Incomplete check — some DNS lookups failed"; cap = 89;
    } else if (raw >= 80) {
      verdict = "good"; label = "Good email protection";
    } else {
      verdict = "needs-improvement"; label = "Email protection needs improvement";
    }
    if (dm.parsed && dm.parsed.pct > 0 && dm.parsed.pct < 100) cap = Math.min(cap, 89);
    report.score.rawTotal = raw;
    report.score.total = Math.min(raw, cap);
    var t = report.score.total;
    report.score.grade = t >= 95 ? "A+" : t >= 90 ? "A" : t >= 85 ? "A-" : t >= 80 ? "B+" : t >= 75 ? "B" : t >= 70 ? "B-" : t >= 60 ? "C" : t >= 50 ? "D" : "F";
    report.score.gradeCapReason = t < raw ? label : null;
    report.verdict = verdict;
    report.verdictLabel = label;
    report.seriousIssues = serious;
    report.dnsFailures = failures;
    return { verdict: verdict, verdictLabel: label, ...report };
  }

  async function runDomainAudit(rawInput, customSelectorsStr, resolver) {
    var domain = normalizeDomain(rawInput);
    if (!domain) {
      throw new Error("Please enter a valid domain name (e.g. pandafederation.com) or email address.");
    }
    var customSelectors = String(customSelectorsStr || "")
      .split(/[,\s]+/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean);

    var dnsFailures = [];
    var underlying = resolver || queryDns;
    async function trackedResolver(name, type) {
      try {
        var res = await underlying(name, type);
        if (res && res.error) dnsFailures.push(name + " " + type + ": " + res.error);
        else if (res && typeof res.status === "number" && res.status !== 0 && res.status !== 3) dnsFailures.push(name + " " + type + ": DNS status " + res.status);
        return res;
      } catch (err) {
        dnsFailures.push(name + " " + type + ": " + String(err && err.message || err));
        throw err;
      }
    }
    var parts = await Promise.all([
      checkSpf(domain, trackedResolver),
      checkDmarc(domain, trackedResolver),
      checkDkim(domain, customSelectors, trackedResolver),
      checkTransport(domain, trackedResolver)
    ]);

    var report = {
      domain: domain,
      checkedAt: new Date().toISOString(),
      spf: parts[0],
      dmarc: parts[1],
      dkim: parts[2],
      transport: parts[3]
    };
    report.score = computeScore(report);
    report.fixes = generateDnsFixes(domain, report);
    return applyVerdict(report, dnsFailures);
  }

  function formatPlainTextReport(report) {
    var lines = [
      "Email Security Audit: " + report.domain,
      "Checked: " + report.checkedAt,
      "Verdict: " + report.verdictLabel,
      "Score: " + report.score.total + "/100 (Grade " + report.score.grade + ")" + (report.score.gradeCapReason ? " — capped from " + report.score.rawTotal : ""),
      report.seriousIssues.length ? "Serious issues: " + report.seriousIssues.join(" ") : "",
      report.dnsFailures.length ? "DNS failures: " + report.dnsFailures.join("; ") : "",
      "",
      "SPF (" + report.spf.status.toUpperCase() + "): " + (report.spf.records[0] || "Missing"),
      "  DNS lookups: " + report.spf.totalLookups + "/10",
      "DMARC (" + report.dmarc.status.toUpperCase() + "): " + (report.dmarc.records[0] || "Missing"),
      "DKIM (" + report.dkim.status.toUpperCase() + "): " + (report.dkim.activeCount > 0
        ? report.dkim.found.filter(function (k) { return k.parsed && !k.parsed.revoked; }).map(function (k) {
            return k.selector + " (" + (k.parsed.keyType === "ed25519" ? "Ed25519" : "~" + k.parsed.estimatedBits + "-bit RSA") + ")";
          }).join(", ")
        : "None found on probed selectors"),
      "MX Provider: " + report.transport.mx.provider,
      "MTA-STS: " + (report.transport.mtaSts.found ? report.transport.mtaSts.record : "Not published"),
      "TLS-RPT: " + (report.transport.tlsRpt.found ? report.transport.tlsRpt.record : "Not published")
    ];
    if (report.fixes.length > 0) {
      lines.push("", "Recommended DNS Fixes:");
      report.fixes.forEach(function (f) {
        lines.push("- " + f.title + " | Host: " + (f.fqdn || f.host) + " (or " + f.host + ") | TXT: " + f.value);
      });
    }
    lines.push("", "Generated by https://pandafederation.com/tools/email-security-checker/");
    return lines.join("\n");
  }

  // Export for Node.js tests
  var api = {
    DEFAULT_DKIM_SELECTORS: DEFAULT_DKIM_SELECTORS,
    normalizeDomain: normalizeDomain,
    parseTxtData: parseTxtData,
    queryDns: queryDns,
    parseSpfRecord: parseSpfRecord,
    checkSpf: checkSpf,
    parseDmarcRecord: parseDmarcRecord,
    checkDmarc: checkDmarc,
    estimateRsaBits: estimateRsaBits,
    parseDkimRecord: parseDkimRecord,
    checkDkim: checkDkim,
    detectMailProvider: detectMailProvider,
    checkTransport: checkTransport,
    computeScore: computeScore,
    generateDnsFixes: generateDnsFixes,
    runDomainAudit: runDomainAudit,
    formatPlainTextReport: formatPlainTextReport
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
    return;
  }

  // ---------------- Browser UI ----------------
  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function badgeHtml(status, label) {
    var cls = status === "pass" ? "esc-badge-pass" : (status === "fail" ? "esc-badge-fail" : (status === "warn" ? "esc-badge-warn" : "esc-badge-info"));
    return '<span class="esc-badge ' + cls + '">' + esc(label || status.toUpperCase()) + "</span>";
  }

  function renderSpfTree(node, depth) {
    if (!node) return "";
    var indent = depth ? "margin-left:" + (depth * 18) + "px" : "";
    var meta = node.cycle
      ? '<span class="esc-badge esc-badge-warn">CYCLE</span>'
      : node.depthLimit
      ? '<span class="esc-badge esc-badge-warn">MAX DEPTH</span>'
      : node.error
      ? '<span class="esc-badge esc-badge-fail">' + esc(node.error) + "</span>"
      : '<span class="esc-muted">' + node.ownLookups + " lookup(s)</span>";
    var html = '<div class="esc-tree-node" style="' + indent + '">';
    html += "<div><strong>" + esc(node.relation) + ":</strong> <code>" + esc(node.domain) + "</code> " + meta + "</div>";
    if (node.record) {
      html += '<div class="esc-tree-rec"><code>' + esc(node.record) + "</code></div>";
    }
    html += "</div>";
    if (node.children && node.children.length) {
      node.children.forEach(function (c) { html += renderSpfTree(c, (depth || 0) + 1); });
    }
    return html;
  }

  function renderIssues(issues) {
    if (!issues || !issues.length) return "";
    return '<ul class="esc-issues">' + issues.map(function (i) {
      return "<li>" + badgeHtml(i.severity) + " <span>" + esc(i.message) + "</span></li>";
    }).join("") + "</ul>";
  }

  function init() {
    if (typeof document === "undefined") return;
    var tabLive = document.getElementById("tab-live");
    var tabLinter = document.getElementById("tab-linter");
    var panelLive = document.getElementById("panel-live");
    var panelLinter = document.getElementById("panel-linter");
    var form = document.getElementById("esc-form");
    var domainInput = document.getElementById("esc-domain");
    var selectorInput = document.getElementById("esc-selectors");
    var statusEl = document.getElementById("esc-status");
    var resultsEl = document.getElementById("esc-results");
    var linterInput = document.getElementById("linter-input");
    var linterBtn = document.getElementById("linter-run");
    var linterOut = document.getElementById("linter-output");
    var lastReport = null;

    if (!form || !domainInput) return;

    function switchTab(mode) {
      var isLive = mode === "live";
      tabLive.setAttribute("aria-selected", isLive ? "true" : "false");
      tabLinter.setAttribute("aria-selected", isLive ? "false" : "true");
      tabLive.classList.toggle("active", isLive);
      tabLinter.classList.toggle("active", !isLive);
      panelLive.hidden = !isLive;
      panelLinter.hidden = isLive;
    }

    tabLive.addEventListener("click", function () { switchTab("live"); });
    tabLinter.addEventListener("click", function () { switchTab("linter"); });

    document.querySelectorAll("[data-sample-domain]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        switchTab("live");
        domainInput.value = btn.getAttribute("data-sample-domain");
        runLiveCheck();
      });
    });

    document.querySelectorAll("[data-sample-record]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        switchTab("linter");
        linterInput.value = btn.getAttribute("data-sample-record");
        runLinter();
      });
    });

    async function runLiveCheck() {
      var raw = domainInput.value;
      var norm = normalizeDomain(raw);
      if (!norm) {
        statusEl.textContent = "Enter a valid domain (e.g. pandafederation.com) or email address.";
        statusEl.className = "esc-status esc-status-err";
        return;
      }
      domainInput.value = norm;
      statusEl.textContent = "Querying live DNS records (SPF, DMARC, 14+ DKIM selectors, MX, MTA-STS, TLS-RPT) for " + norm + "...";
      statusEl.className = "esc-status";
      resultsEl.hidden = true;

      try {
        var report = await runDomainAudit(norm, selectorInput ? selectorInput.value : "");
        lastReport = report;
        renderReport(report);
        statusEl.textContent = report.verdictLabel + " — " + norm + " — Score " + report.score.total + "/100 (" + report.score.grade + ").";
        statusEl.className = "esc-status esc-status-ok";
      } catch (err) {
        statusEl.textContent = "Error: " + (err && err.message ? err.message : String(err));
        statusEl.className = "esc-status esc-status-err";
      }
    }

    function renderReport(r) {
      var gradeCls = r.score.total >= 80 ? "esc-grade-good" : (r.score.total >= 60 ? "esc-grade-warn" : "esc-grade-bad");
      var html = "";

      html += '<div class="esc-summary">';
      html += '<div class="esc-grade-box ' + gradeCls + '"><div class="esc-grade-letter">' + esc(r.score.grade) + '</div><div class="esc-grade-score">' + r.score.total + ' / 100</div></div>';
      html += '<div class="esc-summary-meta">';
      html += "<h2>" + esc(r.domain) + "</h2>";
      html += "<p><strong>" + esc(r.verdictLabel) + "</strong>";
      if (r.seriousIssues.length) html += ": " + esc(r.seriousIssues.join(" "));
      if (r.score.gradeCapReason) html += " Score capped from " + r.score.rawTotal + ".";
      html += "</p>";
      if (r.dnsFailures.length) html += "<p>" + esc("DNS lookups failed: " + r.dnsFailures.join("; ")) + "</p>";
      html += '<p class="esc-muted">Mail provider: <strong>' + esc(r.transport.mx.provider) + "</strong> · Checked via live DNS-over-HTTPS</p>";
      html += '<div class="esc-rubric">';
      html += "<span>SPF: <strong>" + r.score.breakdown.spf.score + "/" + r.score.breakdown.spf.max + "</strong></span>";
      html += "<span>DMARC: <strong>" + r.score.breakdown.dmarc.score + "/" + r.score.breakdown.dmarc.max + "</strong></span>";
      html += "<span>DKIM: <strong>" + r.score.breakdown.dkim.score + "/" + r.score.breakdown.dkim.max + "</strong></span>";
      html += "<span>MX/TLS: <strong>" + r.score.breakdown.transport.score + "/" + r.score.breakdown.transport.max + "</strong></span>";
      html += "</div>";
      html += '<div class="esc-actions">';
      html += '<button type="button" class="esc-btn-sec" id="btn-copy-report">Copy Report</button>';
      html += '<button type="button" class="esc-btn-sec" id="btn-dl-json">Download JSON</button>';
      if (r.fixes.length > 0) {
        html += '<a class="esc-btn-sec" href="#esc-dns-fixes">Jump to DNS Fixes (' + r.fixes.length + ')</a>';
      }
      html += "</div></div></div>";

      html += '<div class="esc-grid">';

      // SPF Card
      html += '<section class="esc-card">';
      html += '<div class="esc-card-head"><h3>SPF (Sender Policy Framework)</h3>' + badgeHtml(r.spf.status) + "</div>";
      if (r.spf.found) {
        html += '<pre class="esc-code">' + esc(r.spf.records.join("\n")) + "</pre>";
        html += '<p class="esc-kv"><span>Recursive DNS Lookups:</span> <strong>' + r.spf.totalLookups + " / 10</strong> (RFC 7208 limit)</p>";
      }
      html += renderIssues(r.spf.issues);
      if (r.spf.tree) {
        html += '<details class="esc-details"><summary>View expanded SPF lookup tree</summary>' + renderSpfTree(r.spf.tree, 0) + "</details>";
      }
      html += "</section>";

      // DMARC Card
      html += '<section class="esc-card">';
      html += '<div class="esc-card-head"><h3>DMARC (_dmarc.' + esc(r.domain) + ")</h3>" + badgeHtml(r.dmarc.status) + "</div>";
      if (r.dmarc.found && r.dmarc.parsed) {
        html += '<pre class="esc-code">' + esc(r.dmarc.records.join("\n")) + "</pre>";
        html += '<div class="esc-tag-grid">';
        html += "<div><span class=\"esc-muted\">Policy (p)</span><strong>" + esc(r.dmarc.parsed.policy || "missing") + "</strong></div>";
        html += "<div><span class=\"esc-muted\">Subdomain (sp)</span><strong>" + esc(r.dmarc.parsed.subdomainPolicy || "inherit") + "</strong></div>";
        html += "<div><span class=\"esc-muted\">Applied (pct)</span><strong>" + esc(r.dmarc.parsed.pct) + "%</strong></div>";
        html += "<div><span class=\"esc-muted\">Alignment</span><strong>DKIM:" + esc(r.dmarc.parsed.adkim) + " · SPF:" + esc(r.dmarc.parsed.aspf) + "</strong></div>";
        html += "</div>";
        if (r.dmarc.parsed.rua.length) {
          html += '<p class="esc-kv"><span>Aggregate Reports (rua):</span> <code>' + esc(r.dmarc.parsed.rua.join(", ")) + "</code></p>";
        }
      }
      html += renderIssues(r.dmarc.issues);
      html += "</section>";

      // DKIM Card
      html += '<section class="esc-card">';
      html += '<div class="esc-card-head"><h3>DKIM Selectors</h3>' + badgeHtml(r.dkim.status) + "</div>";
      html += renderIssues(r.dkim.issues);
      if (r.dkim.found.length > 0) {
        html += '<div class="esc-dkim-list">';
        r.dkim.found.forEach(function (k) {
          var keyDesc = k.parsed.revoked
            ? "Revoked (empty p=)"
            : (k.parsed.keyType === "ed25519" ? "Ed25519 (256-bit)" : "~" + k.parsed.estimatedBits + "-bit RSA");
          html += '<div class="esc-dkim-item">';
          html += '<div class="esc-dkim-top"><code>' + esc(k.host) + "</code> " + badgeHtml(k.parsed.status, keyDesc) + "</div>";
          html += '<pre class="esc-code esc-code-sm">' + esc(k.parsed.raw) + "</pre>";
          html += "</div>";
        });
        html += "</div>";
      }
      html += '<p class="esc-muted esc-sm">Probed ' + r.dkim.probedSelectors.length + " selectors: " + esc(r.dkim.probedSelectors.join(", ")) + ".</p>";
      html += "</section>";

      // MX + Transport Card
      html += '<section class="esc-card">';
      html += '<div class="esc-card-head"><h3>MX, MTA-STS &amp; TLS-RPT</h3>' + badgeHtml(r.transport.mx.status, r.transport.mx.found ? "MX OK" : "NO MX") + "</div>";
      html += '<p class="esc-kv"><span>Detected Mail Provider:</span> <strong>' + esc(r.transport.mx.provider) + "</strong></p>";
      if (r.transport.mx.records.length > 0) {
        html += '<ul class="esc-mx-list">' + r.transport.mx.records.map(function (m) {
          return "<li><span class=\"esc-muted\">[" + esc(m.priority) + "]</span> <code>" + esc(m.exchange) + "</code></li>";
        }).join("") + "</ul>";
      } else {
        html += '<p class="esc-muted">No MX records published (domain may not receive inbound email).</p>';
      }
      html += '<div class="esc-transport-row">' + badgeHtml(r.transport.mtaSts.status, r.transport.mtaSts.found ? "MTA-STS" : "NO MTA-STS") + " <code>" + esc(r.transport.mtaSts.record || "_mta-sts." + r.domain + " not found") + "</code></div>";
      html += '<div class="esc-transport-row">' + badgeHtml(r.transport.tlsRpt.status, r.transport.tlsRpt.found ? "TLS-RPT" : "NO TLS-RPT") + " <code>" + esc(r.transport.tlsRpt.record || "_smtp._tls." + r.domain + " not found") + "</code></div>";
      html += "</section>";

      html += "</div>";

      // DNS Fix Generator
      if (r.fixes.length > 0) {
        var hasDmarcFix = r.fixes.some(function (f) { return f.category === "dmarc"; });
        html += '<section class="esc-card esc-fixes" id="esc-dns-fixes">';
        html += '<div class="esc-fix-section-head">';
        html += '<div><h3>Copy-Paste DNS TXT Fix Records</h3>';
        html += '<p class="esc-muted esc-sm">Suggested DNS TXT records for <strong>' + esc(r.domain) + "</strong>. Publish at your DNS provider (nothing has been changed automatically).</p></div>";
        html += '<button type="button" class="esc-btn-sec" id="btn-copy-all-fixes">Copy All Fixes</button>';
        html += "</div>";
        html += '<div id="esc-copy-live" class="esc-sr-only" aria-live="polite"></div>';
        r.fixes.forEach(function (f, idx) {
          var badgeStatus = f.priority === "action" ? "warn" : (f.priority === "next" ? "info" : "pass");
          var hostDisplay = f.fqdn || f.host;
          var hostShort = f.host && f.host !== hostDisplay ? f.host : "";
          html += '<div class="esc-fix-item">';
          html += '<div class="esc-fix-head">';
          html += '<div class="esc-fix-title">' + badgeHtml(badgeStatus, f.badge || "Suggested") + " <strong>" + esc(f.title) + "</strong></div>";
          html += '<div class="esc-fix-btns">';
          html += '<button type="button" class="esc-btn-sm" data-copy-host="' + idx + '">Copy Host</button>';
          html += '<button type="button" class="esc-btn-sm esc-btn-sm-primary" data-copy-fix="' + idx + '">Copy TXT Value</button>';
          html += "</div></div>";
          html += '<div class="esc-fix-meta"><span>Host / Name: <code>' + esc(hostDisplay) + "</code>" + (hostShort ? ' <span class="esc-muted">(or <code>' + esc(hostShort) + '</code> in zone editor)</span>' : "") + "</span> · <span>Type: <code>" + esc(f.type) + "</code></span></div>";
          html += '<pre class="esc-code">' + esc(f.value) + "</pre>";
          html += '<p class="esc-muted esc-sm">' + esc(f.note) + "</p>";
          html += "</div>";
        });
        if (hasDmarcFix) {
          html += '<div class="esc-rollout-box">';
          html += '<strong>Safe DMARC rollout order:</strong> ';
          html += '<span><code>p=none</code> (2–4 weeks: monitor daily <code>rua</code> reports without blocking mail) → <code>p=quarantine</code> (send unauthenticated mail to spam once legitimate senders pass) → <code>p=reject</code> (block spoofed mail outright).</span>';
          html += "</div>";
        }
        html += "</section>";
      }

      resultsEl.innerHTML = html;
      resultsEl.hidden = false;

      var copyBtn = document.getElementById("btn-copy-report");
      if (copyBtn) {
        copyBtn.addEventListener("click", function () {
          navigator.clipboard.writeText(formatPlainTextReport(lastReport)).then(function () {
            copyBtn.textContent = "Copied!";
            setTimeout(function () { copyBtn.textContent = "Copy Report"; }, 1800);
          });
        });
      }

      var dlBtn = document.getElementById("btn-dl-json");
      if (dlBtn) {
        dlBtn.addEventListener("click", function () {
          var blob = new Blob([JSON.stringify(lastReport, null, 2)], { type: "application/json" });
          var url = URL.createObjectURL(blob);
          var a = document.createElement("a");
          a.href = url;
          a.download = "email-security-" + lastReport.domain + ".json";
          a.click();
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        });
      }

      function copyWithFeedback(text, btn, defaultLabel, announceText) {
        var liveEl = document.getElementById("esc-copy-live");
        function onSuccess() {
          btn.textContent = "Copied!";
          if (liveEl) liveEl.textContent = announceText || "Copied to clipboard.";
          setTimeout(function () { btn.textContent = defaultLabel; }, 1800);
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(onSuccess).catch(function () {
            fallbackCopy(text, onSuccess);
          });
        } else {
          fallbackCopy(text, onSuccess);
        }
      }

      function fallbackCopy(text, cb) {
        try {
          var ta = document.createElement("textarea");
          ta.value = text;
          ta.setAttribute("readonly", "");
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          document.body.removeChild(ta);
          cb();
        } catch (_) {}
      }

      var copyAllBtn = document.getElementById("btn-copy-all-fixes");
      if (copyAllBtn) {
        copyAllBtn.addEventListener("click", function () {
          var allText = lastReport.fixes.map(function (f) {
            return "# " + f.title + "\nHost: " + (f.fqdn || f.host) + " (or " + f.host + ")\nType: " + f.type + "\nValue: " + f.value;
          }).join("\n\n");
          copyWithFeedback(allText, copyAllBtn, "Copy All Fixes", "Copied all DNS fix records.");
        });
      }

      resultsEl.querySelectorAll("[data-copy-host]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var idx = Number(btn.getAttribute("data-copy-host"));
          var fix = lastReport.fixes[idx];
          if (!fix) return;
          copyWithFeedback(fix.fqdn || fix.host, btn, "Copy Host", "Copied DNS host " + (fix.fqdn || fix.host));
        });
      });

      resultsEl.querySelectorAll("[data-copy-fix]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var idx = Number(btn.getAttribute("data-copy-fix"));
          var fix = lastReport.fixes[idx];
          if (!fix) return;
          copyWithFeedback(fix.value, btn, "Copy TXT Value", "Copied DNS TXT value for " + fix.title);
        });
      });
    }

    function runLinter() {
      var raw = (linterInput.value || "").trim();
      if (!raw) {
        linterOut.innerHTML = '<p class="esc-muted">Paste an SPF (v=spf1 ...), DMARC (v=DMARC1; ...), or DKIM (v=DKIM1; ...) TXT record above.</p>';
        return;
      }
      var unquoted = parseTxtData(raw).trim();
      var html = "";
      if (/^v=spf1(?:\s|$)/i.test(unquoted)) {
        var spf = parseSpfRecord(unquoted);
        html += '<div class="esc-card-head"><h3>Detected: SPF Record</h3>' + badgeHtml(spf.status) + "</div>";
        html += '<p class="esc-kv"><span>Direct DNS Lookups (before nested includes):</span> <strong>' + spf.ownLookups + " / 10</strong></p>";
        html += renderIssues(spf.issues);
        if (spf.mechanisms.length) {
          html += '<p class="esc-muted esc-sm">Mechanisms: ' + spf.mechanisms.map(function (m) {
            return "<code>" + esc(m.raw) + "</code>" + (m.countsLookup ? " (DNS)" : "");
          }).join(" · ") + "</p>";
        }
      } else if (/^v=DMARC1\s*(?:;|$)/i.test(unquoted)) {
        var dmarc = parseDmarcRecord(unquoted);
        html += '<div class="esc-card-head"><h3>Detected: DMARC Record</h3>' + badgeHtml(dmarc.status) + "</div>";
        html += '<p class="esc-kv"><span>Policy:</span> <strong>' + esc(dmarc.policy || "missing") + "</strong> · <span>pct:</span> <strong>" + dmarc.pct + "%</strong> · <span>adkim/aspf:</span> <strong>" + esc(dmarc.adkim) + "/" + esc(dmarc.aspf) + "</strong></p>";
        html += renderIssues(dmarc.issues);
      } else if (/^v=DKIM1/i.test(unquoted) || /(?:^|;\s*)p=/i.test(unquoted)) {
        var dkim = parseDkimRecord(unquoted, "pasted");
        html += '<div class="esc-card-head"><h3>Detected: DKIM Record</h3>' + badgeHtml(dkim.status) + "</div>";
        html += '<p class="esc-kv"><span>Key Type:</span> <strong>' + esc(dkim.keyType) + "</strong> · <span>Strength:</span> <strong>" + (dkim.revoked ? "Revoked" : "~" + dkim.estimatedBits + "-bit") + "</strong></p>";
        html += renderIssues(dkim.issues);
      } else {
        html += badgeHtml("fail", "UNRECOGNIZED") + '<p>Record must start with <code>v=spf1</code>, <code>v=DMARC1;</code>, or <code>v=DKIM1;</code> (or contain a DKIM <code>p=</code> tag).</p>';
      }
      linterOut.innerHTML = html;
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      runLiveCheck();
    });
    if (linterBtn) {
      linterBtn.addEventListener("click", runLinter);
    }

    try {
      var params = new URLSearchParams(window.location.search);
      var qDomain = params.get("domain");
      if (qDomain) {
        domainInput.value = qDomain;
        runLiveCheck();
      }
    } catch (_) {}
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", init);
    } else {
      init();
    }
  }
})(typeof window !== "undefined" ? window : globalThis);

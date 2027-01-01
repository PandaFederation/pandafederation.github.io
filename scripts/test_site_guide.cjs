#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const repoRoot = path.resolve(__dirname, "..");
const sg = require(path.join(repoRoot, "site-guide/site-guide.js"));
const kb = JSON.parse(fs.readFileSync(path.join(repoRoot, "site-guide/knowledge.json"), "utf8"));
const index = sg.prepare(kb.docs);

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("[PASS]", name);
}

// 1. Colon-separated numeric ratio tokens
test("words() keeps colon-separated numeric ratios atomic", () => {
  assert.deepEqual(sg.words("16:9 widescreen 1:29 scale 4:3"), ["16:9", "widescreen", "1:29", "scale", "4:3"]);
  assert.equal(sg.phraseNorm("Aspect 16:9 & Scale 1:29"), "aspect 16:9 scale 1:29");
});

test("live index does not falsely match 16:9 or 1:29 on unrelated pages", () => {
  assert.equal(sg.search(index, "16:9", 3).state, "none");
  assert.equal(sg.search(index, "1:29", 3).state, "none");
  assert.equal(sg.search(index, "4:3", 3).state, "none");
  const zeroTime = sg.search(index, "00:00", 3);
  assert.equal(zeroTime.state, "hits");
  assert.ok(zeroTime.hits.length >= 1);
});

test("synthetic ratio query ranks exact 16:9 doc #1 without matching 16-inch doc", () => {
  const synth = sg.prepare([
    { title: '16" Monitor Stand', url: "/stand/", kind: "Site page", desc: 'Heavy 16" desk stand with 9 adjustments', passages: ['Fits 16" screens with 9 height stops.'] },
    { title: "Widescreen 16:9 Aspect Guide", url: "/aspect/", kind: "Site page", desc: "Standard 16:9 ratio reference", passages: ["Use 16:9 for HD video and 4:3 for legacy."] },
  ]);
  const res = sg.search(synth, "16:9", 5);
  assert.equal(res.state, "hits");
  assert.equal(res.hits[0].doc.url, "/aspect/");
  assert.equal(res.hits.length, 1);
});

// 2. Spanish diacritic folding + Spanish synonyms
test("Spanish accented queries fold diacritics and return canonical pages", () => {
  const cases = [
    ["cuánto", "/pricing.html"],
    ["cuánto cuesta", "/pricing.html"],
    ["precio", "/pricing.html"],
    ["guía de precios", "/pricing.html"],
    ["facturación", "/pricing.html"],
    ["política", "/privacy.html"],
    ["política de privacidad", "/privacy.html"],
    ["privacidad", "/privacy.html"],
    ["reembolso", "/refunds.html"],
    ["soporte", "/contact.html"],
    ["gratis", "/tools/"],
    ["herramientas", "/tools/"],
    ["herramientas gratis", "/tools/"],
    ["herramientas gratuitas", "/tools/"],
    ["servidor mcp", "/mcp.html"],
    ["términos", "/terms.html"],
  ];
  for (const [q, expectedUrl] of cases) {
    const res = sg.search(index, q, 3);
    assert.ok(res.hits.length > 0, "Expected hits for Spanish query: " + q);
    assert.equal(res.hits[0].doc.url, expectedUrl, "Query " + JSON.stringify(q) + " returned " + res.hits[0].doc.url + " instead of " + expectedUrl);
  }
  // Additional accented queries that should return relevant hits (not none)
  for (const q of ["búsqueda", "documentación", "público", "tarifas"]) {
    const res = sg.search(index, q, 3);
    assert.ok(res.hits.length > 0, "Expected hits for Spanish query: " + q);
  }
});

// 3. Explicit topic-title and canonical hub matching
test("canonical topic queries rank explicitly titled canonical pages #1", () => {
  const cases = [
    ["pricing", "/pricing.html", "Pricing"],
    ["Pricing page", "/pricing.html", "Pricing"],
    ["pricing guide", "/pricing.html", "Pricing"],
    ["free tools", "/tools/", "Free Browser Tools: Tariffs, CSV, Recalls"],
    ["free tools page", "/tools/", "Free Browser Tools: Tariffs, CSV, Recalls"],
    ["tools", "/tools/", "Free Browser Tools: Tariffs, CSV, Recalls"],
    ["MCP", "/mcp.html", "MCP Servers"],
    ["MCP server", "/mcp.html", "MCP Servers"],
    ["apify", "/apify.html", "Public-Data Apify Scrapers for AI Agents"],
    ["apify actors", "/apify.html", "Public-Data Apify Scrapers for AI Agents"],
    ["privacy", "/privacy.html", "Privacy"],
    ["contact", "/contact.html", "Contact"],
    ["FAQ", "/faq/", "F.A.Q. & Site Directory"],
  ];
  for (const [q, expectedUrl, expectedTitle] of cases) {
    const res = sg.search(index, q, 3);
    assert.ok(res.hits.length > 0, "Expected hits for topic query: " + q);
    assert.equal(res.hits[0].doc.url, expectedUrl, "Query " + JSON.stringify(q) + " ranked " + res.hits[0].doc.url);
    assert.equal(res.hits[0].doc.title, expectedTitle, "Query " + JSON.stringify(q) + " titled " + res.hits[0].doc.title);
  }
});

// 4. Active-first ranking with zero interleaving
test("active/live docs sort strictly ahead of archived/queued/deprecated docs", () => {
  const synth = sg.prepare([
    { title: "Tariff Lookup Tariff Lookup", url: "/archived/", kind: "Site page", status: "archived", desc: "Tariff Lookup", passages: ["Tariff Lookup"] },
    { title: "Tariff Queued", url: "/queued/", kind: "Site page", status: "queued", desc: "Tariff", passages: ["Tariff"] },
    { title: "Tariff Active", url: "/active/", kind: "Site page", desc: "Tariff tool", passages: ["Tariff"] },
  ]);
  const res = sg.search(synth, "tariff", 5);
  assert.equal(res.hits[0].doc.url, "/active/");
  assert.equal(sg.isInactiveDoc(res.hits[0].doc), false);
  assert.equal(sg.isInactiveDoc(res.hits[1].doc), true);
  assert.equal(sg.isInactiveDoc(res.hits[2].doc), true);
});

// 5. Same-page hash scrolling (initial load + hashchange) with exact sticky header offset
test("scrollFaqHash opens collapsed details and scrolls with sticky-header offset on desktop and mobile", () => {
  const jsCode = fs.readFileSync(path.join(repoRoot, "site-guide/site-guide.js"), "utf8");
  const scrollCalls = [];
  const listeners = {};
  const detailsInside = { tagName: "DETAILS", open: false };
  const targetInside = {
    tagName: "SPAN",
    closest: (sel) => (sel === "details" ? detailsInside : null),
    classList: { contains: () => false },
    getBoundingClientRect: () => ({ top: 500 }),
  };
  const nextDetails = { tagName: "DETAILS", open: false };
  const targetAnchor = {
    tagName: "SPAN",
    closest: () => null,
    classList: { contains: (c) => c === "faq-anchor" },
    nextElementSibling: nextDetails,
    getBoundingClientRect: () => ({ top: 820 }),
  };
  const elements = { "q-inside": targetInside, "q-anchor": targetAnchor };
  const appendedHead = [];

  const sandbox = {
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    requestAnimationFrame: (fn) => fn(),
    URL,
    location: { hash: "#q-inside", pathname: "/faq/", href: "https://pandafederation.com/faq/#q-inside" },
    window: {
      innerWidth: 1280,
      scrollY: 100,
      scrollTo: (opts) => scrollCalls.push(opts),
      addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
    },
    document: {
      readyState: "complete",
      currentScript: { src: "https://pandafederation.com/site-guide/site-guide.js?v=test1234" },
      getElementById: (id) => elements[id] || null,
      querySelector: (sel) => {
        if (sel === "header.nav") return { getBoundingClientRect: () => ({ height: 64 }) };
        return null;
      },
      createElement: (tag) => ({ tagName: tag.toUpperCase(), setAttribute() {}, appendChild() {} }),
      head: { appendChild: (node) => appendedHead.push(node) },
      body: { appendChild() {} },
      addEventListener: (ev, fn) => { (listeners["doc:" + ev] = listeners["doc:" + ev] || []).push(fn); },
    },
    fetch: () => new Promise(() => {}),
    module: { exports: {} },
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(jsCode, sandbox);

  // Initial load on desktop (minOffset=124, headerH+16=80 -> offset=124; rect.top 500 + scrollY 100 - 124 = 476)
  assert.equal(detailsInside.open, true, "Initial load should open enclosing <details>");
  assert.ok(scrollCalls.length >= 1);
  assert.equal(scrollCalls[0].top, 476);

  // Cache-busting CSS URL inherited ?v=test1234
  const cssLink = appendedHead.find((n) => n.rel === "stylesheet");
  assert.ok(cssLink && cssLink.href.endsWith("/site-guide/site-guide.css?v=test1234"), "CSS link should inherit ?v= query param");

  // Same-page hashchange on mobile (innerWidth=390, minOffset=96, headerH+16=80 -> offset=96; rect.top 820 + scrollY 100 - 96 = 824)
  scrollCalls.length = 0;
  sandbox.window.innerWidth = 390;
  sandbox.location.hash = "#q-anchor";
  assert.ok(listeners.hashchange && listeners.hashchange.length > 0, "hashchange listener should be registered");
  listeners.hashchange.forEach((fn) => fn());
  assert.equal(nextDetails.open, true, "hashchange should open next-sibling <details> for .faq-anchor");
  assert.ok(scrollCalls.length >= 1);
  assert.equal(scrollCalls[0].top, 824);
});

// 6. Cache-busting query param present in built HTML pages
test("built HTML pages include cache-busting ?v= query param on /site-guide/site-guide.js", () => {
  for (const rel of ["index.html", "pricing.html", "faq/index.html", "404.html", "mcp/remote/index.html"]) {
    const html = fs.readFileSync(path.join(repoRoot, rel), "utf8");
    assert.match(html, new RegExp('src="/site-guide/site-guide\\.js\\?v=[0-9a-f]{8}"'), rel + " missing ?v=<8-hex> on site-guide.js");
  }
});

console.log("\nAll " + passed + " site-guide unit tests passed.");

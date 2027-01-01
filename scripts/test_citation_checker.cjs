// Mocked regression tests for the browser citation checker's cross-source ranking.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const file = process.argv[2] || path.join(__dirname, '../tools/citation-checker/app.js');
let source = fs.readFileSync(file, 'utf8');
const marker = "if (typeof document === 'undefined') return;";
assert(source.includes(marker));
source = source.replace(marker, "module.exports = { checkOne };" + marker);
const T = 'Attention Is All You Need';
const cr = (doi, title, year, cites) => ({
  DOI: doi, title: [title], type: 'journal-article', author: [],
  issued: { 'date-parts': [[year]] }, 'is-referenced-by-count': cites
});
const oa = (doi, title, year, cites) => ({
  id: 'https://openalex.org/W' + encodeURIComponent(doi),
  doi: 'https://doi.org/' + doi, title, display_name: title,
  publication_year: year, cited_by_count: cites, is_retracted: false,
  authorships: [], type: 'article'
});

async function run(cross, open, input = T) {
  let oaSearches = 0;
  const context = {
    module: { exports: {} }, console, URL, URLSearchParams, AbortController,
    setTimeout, clearTimeout, Date,
    fetch: async (url) => {
      const u = new URL(url);
      let data = null;
      if (u.hostname === 'api.crossref.org' && u.pathname === '/works') data = { message: { items: cross } };
      else if (u.hostname === 'api.openalex.org' && u.pathname === '/works') { oaSearches++; data = { results: open }; }
      else if (u.hostname === 'api.crossref.org') {
        const d = decodeURIComponent(u.pathname.slice('/works/'.length)).toLowerCase();
        const c = cross.find(x => x.DOI.toLowerCase() === d);
        if (c) data = { message: c };
      } else if (u.hostname === 'api.openalex.org') {
        const d = decodeURIComponent(u.pathname.slice('/works/doi:'.length)).toLowerCase();
        data = open.find(x => x.doi.toLowerCase() === 'https://doi.org/' + d) ||
          (() => { const c = cross.find(x => x.DOI.toLowerCase() === d); return c ? oa(c.DOI, c.title[0], c.issued['date-parts'][0][0], c['is-referenced-by-count']) : null; })();
      } else throw new Error('Unexpected URL ' + u.hostname);
      return {
        ok: Boolean(data), status: data ? 200 : 404,
        headers: { get: () => null },
        json: async () => data, text: async () => JSON.stringify(data)
      };
    }
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(source, context);
  const result = await context.module.exports.checkOne(input, { pubmed: false }, new AbortController().signal);
  return { result, oaSearches };
}

(async () => {
  const cases = [
    ['original beats an exact Crossref re-post', [cr('10.65215/ysbyhc05', T, 2025, 2)], [oa('10.48550/arxiv.1706.03762', T, 2017, 138178)], '10.48550/arxiv.1706.03762'],
    ['full exact title beats a highly cited subtitle', [cr('10.1/near', T + ': An Analysis', 2010, 999999), cr('10.1/exact', T, 2025, 1)], [], '10.1/exact'],
    ['more cited Crossref record wins', [cr('10.1/low', T, 2025, 1), cr('10.1/high', T, 2020, 500)], [oa('10.1/oa', T, 2018, 100)], '10.1/high'],
    ['equal citations prefer older year', [cr('10.1/new', T, 2024, 0)], [oa('10.1/old', T, 2016, 0)], '10.1/old'],
    ['citation counts merge for the same DOI', [cr('10.1/shared', T, 2018, 3), cr('10.1/other', T, 2025, 50)], [oa('10.1/shared', T, 2018, 800)], '10.1/shared']
  ];
  for (const [name, cross, open, expected] of cases) {
    const { result, oaSearches } = await run(cross, open);
    assert.equal(result.paper && result.paper.doi.toLowerCase(), expected, name + ': ' + JSON.stringify(result));
    assert.equal(oaSearches, 2, name); // Relevance search plus the most-cited search.
    console.log('PASS', name);
  }
  const direct = await run([cr('10.65215/ysbyhc05', T, 2025, 2)], [], '10.65215/ysbyhc05');
  assert.equal(direct.result.paper.doi.toLowerCase(), '10.65215/ysbyhc05');
  assert.equal(direct.oaSearches, 0);
  console.log('PASS direct DOI stays unchanged');
})().catch(e => { console.error(e); process.exit(1); });

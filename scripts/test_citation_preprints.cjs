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
        const d = decodeURIComponent(u.pathname.slice('/works/'.length)).toLowerCase().replace(/^doi:/, '');
        data = open.find(x => x.doi && x.doi.toLowerCase() === 'https://doi.org/' + d) ||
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
  const person = n => {
    const p = n.split(' ');
    return { family: p[p.length - 1], given: p.slice(0, -1).join(' ') };
  };
  const C = (doi, title, year, cites, names, type = 'journal-article') => ({
    ...cr(doi, title, year, cites), type, author: names.map(person)
  });
  let n = 0;
  const O = (doi, title, year, cites, names, type = 'article', extra = {}) => ({
    id: 'https://openalex.org/W' + (++n), doi: doi ? 'https://doi.org/' + doi : null,
    title, display_name: title, publication_year: year, cited_by_count: cites,
    is_retracted: false, type, authorships: names.map(display_name => ({ author: { display_name } })),
    ...extra
  });
  const S = 'A Survey of Large Language Models';
  const zhao = ['Wayne Xin Zhao', 'Kun Zhou', 'Junyi Li'];
  const journal = C('10.1007/s11704-026-60308-3', S, 2026, 3000, zhao);
  const survey = O(journal.DOI, S, 2026, 9795, zhao, 'review', {
    locations: [{
      id: 'pmh:oai:arXiv.org:2303.18223',
      doi: 'https://doi.org/10.48550/arxiv.2303.18223',
      landing_page_url: 'https://arxiv.org/abs/2303.18223',
      version: 'submittedVersion'
    }]
  });
  const unrelated = O('10.48550/arxiv.2001.00001', S, 2020, 1, ['Different Author'], 'preprint');
  for (const input of [S, journal.DOI]) {
    const { result } = await run([journal], [survey, unrelated], input);
    assert.equal(result.paper.doi.toLowerCase(), journal.DOI, JSON.stringify(result));
    assert.equal(result.relatedPreprints.length, 1, JSON.stringify(result));
    assert.equal(result.relatedPreprints[0].identifier, 'arXiv:2303.18223');
    assert.ok(result.infoNotes.includes('Earlier preprint: arXiv:2303.18223 (2023).'), JSON.stringify(result));
  }
  console.log('PASS survey notes the earlier preprint for title and DOI');

  const gan = ['Ian J. Goodfellow', 'Jean Pouget-Abadie', 'Mehdi Mirza'];
  const cases = [
    ['Auto-Encoding Variational Bayes', 'Auto-Encoding Variational Bayes', '10.48550/arxiv.1312.6114', 2013, ['Diederik P. Kingma', 'Max Welling'], 'preprint'],
    ['Generative Adversarial Networks', 'Generative Adversarial Networks', '10.48550/arxiv.1406.2661', 2014, gan, 'conference-paper'],
    ['Generative Adversarial Nets', 'Generative Adversarial Networks', '10.48550/arxiv.1406.2661', 2014, gan, 'conference-paper'],
    ['Attention Is All You Need', 'Attention Is All You Need', '10.48550/arxiv.1706.03762', 2017, ['Ashish Vaswani', 'Noam Shazeer'], 'conference-paper']
  ];
  for (const [query, title, doi, year, names, type] of cases) {
    const original = O(doi, title, year, 50000, names, type);
    const later = C('10.5555/later-' + year, query, 2024, 30, ['Another Author']);
    const { result } = await run([later], [original], query);
    assert.equal(result.paper.doi.toLowerCase(), doi, query + ': ' + JSON.stringify(result));
    assert.equal(result.relatedPreprints, undefined, query + ': ' + JSON.stringify(result));
    console.log('PASS', query);
  }

  const I = 'ImageNet Classification with Deep Convolutional Neural Networks';
  const names = ['Alex Krizhevsky', 'Ilya Sutskever', 'Geoffrey Hinton'];
  const initial = O(null, I, 2012, 58158, names, 'conference-paper');
  const reprint = C('10.1145/3065386', I, 2017, 30000, names);
  const published = O(reprint.DOI, I, 2017, 95258, names);
  const { result } = await run([reprint], [initial, published], I);
  assert.equal(result.paper.doi.toLowerCase(), reprint.DOI, JSON.stringify(result));
  assert.equal(result.originalPublication && result.originalPublication.year, 2012, JSON.stringify(result));
  assert.ok(result.infoNotes.some(note => note.includes('2012')), JSON.stringify(result));
  console.log('PASS ImageNet keeps its original version note');
})().catch(e => { console.error(e); process.exit(1); });

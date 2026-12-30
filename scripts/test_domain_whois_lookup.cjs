// Offline tests for /tools/domain-whois-lookup/. Run: node scripts/test_domain_whois_lookup.cjs
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = require('../tools/domain-whois-lookup/app.js');
const dir = JSON.parse(fs.readFileSync(path.join(__dirname,'../tools/domain-whois-lookup/domain-whois-data.json'),'utf8'));
dir.map = api.indexDirectory(dir.items);

const NOW = Date.parse('2026-12-30T12:00:00Z');
function record(domain, overrides={}) {
  return {
    objectClassName:'domain', ldhName:domain.toUpperCase(),
    status:['client transfer prohibited'],
    events:[{eventAction:'registration',eventDate:'2020-01-01T00:00:00Z'},{eventAction:'expiration',eventDate:'2028-01-01T00:00:00Z'}],
    entities:[{roles:['registrar'],vcardArray:['vcard',[['fn',{},'text','Example Registrar']]],publicIds:[{type:'IANA Registrar ID',identifier:'123'}],
      entities:[{roles:['abuse'],vcardArray:['vcard',[['email',{},'text','abuse@example.com']]]}]}],
    nameservers:[{ldhName:'NS1.EXAMPLE.NET'}],secureDNS:{delegationSigned:false},
    ...overrides
  };
}
function response(status,data,headers={}) {
  return new Response(data===undefined?null:JSON.stringify(data),{status,headers});
}
function harness(handler) {
  let t=NOW;
  const calls=[], waits=[];
  const c=api.createClient({
    now:()=>t,
    sleep:async ms=>{waits.push(ms);t+=ms;},
    fetch:async(url,opts)=>{calls.push({url,opts});return handler(url,calls.length,opts);}
  });
  return {c,calls,waits,advance:ms=>{t+=ms;}};
}
const domainOf=url=>decodeURIComponent(url.split('/domain/')[1]);

(async()=>{
  assert.equal(api.normalize(' HTTPS://www.Example.COM:443/path?q=secret#x '),'example.com');
  assert.equal(api.normalize('example.com./'),'example.com');
  assert.equal(api.normalize('bücher.de'),'xn--bcher-kva.de');
  for(const bad of ['', 'localhost','127.0.0.1','[::1]','-bad.com','bad-.com','user@example.com','https://user:pass@example.com','ftp://example.com','javascript:alert(1)','a..com','co.uk']) {
    assert.throws(()=>api.normalize(bad),bad);
  }
  const parsed=api.parseList('docs.github.com, https://www.github.com/a\nnews.bbc.co.uk; not_valid');
  assert.deepEqual(parsed.good.map(x=>x.domain),['github.com','bbc.co.uk']);
  assert.equal(parsed.bad.length,1);
  assert.throws(()=>api.parseList(Array.from({length:11},(_,i)=>'site'+i+'.com').join(' ')),/up to 10/);
  assert.deepEqual(api.compareName('https://www.bbc.co.uk/news',['com','org']).map(x=>x.domain),['bbc.com','bbc.org']);
  assert.deepEqual(api.compareName('bücher',['com']).map(x=>x.domain),['xn--bcher-kva.com']);
  assert.equal(dir.items.length,dir.totalCount);
  assert.equal(dir.items.filter(x=>x.supported).length,dir.supportedCount);
  assert.equal(api.findService(dir.map,'example.com').rdap,'https://rdap.verisign.com/com/v1/');

  assert.equal(api.parseRetryAfter('5',NOW),5);
  assert.equal(api.parseRetryAfter('Wed, 30 Dec 2026 12:00:10 GMT',NOW),10);
  assert.equal(api.parseRetryAfter('nonsense',NOW),null);
  assert.equal(api.parseRetryAfter(null,NOW),null);

  {
    const h=harness(url=>response(200,record(domainOf(url))));
    const item={domain:'example.com',entered:'example.com'};
    const [a,b]=await Promise.all([h.c.lookup(item,dir),h.c.lookup(item,dir)]);
    assert.equal(h.calls.length,1);
    assert.equal(a.record.registrar,'Example Registrar');
    assert.equal(a.record.abuseEmail,'abuse@example.com');
    assert.deepEqual(a,b);
    assert.equal(h.calls[0].opts.credentials,'omit');
    assert.equal((await h.c.lookup(item,dir)).cached,true);
    assert.equal(h.calls.length,1);
    h.advance(31*60*1000);
    await h.c.lookup(item,dir);
    assert.equal(h.calls.length,2);
    await h.c.lookup(item,dir,{force:true});
    assert.equal(h.calls.length,3);
    assert.equal(api.verdict(a,NOW).code,'registered');
    assert.match(api.toICS([a],NOW),/DTSTART;VALUE=DATE:20280101/);
    assert.match(api.toCSV([a],NOW),/"example.com"/);
  }
  {
    const h=harness(()=>response(429,{}, {'Retry-After':'3'}));
    const a=await h.c.lookup({domain:'example.com'},dir);
    assert.equal(a.kind,'error');
    assert.equal(h.calls.length,3);
    assert.equal(a.error.error_code,'UPSTREAM_RATE_LIMITED');
    assert.equal(a.error.upstream_source,'rdap.verisign.com');
    assert.equal(h.c.cache.size,0);
    assert.equal(h.waits.length,2);
    assert.ok(h.waits.every(w=>w<=60000));
  }
  {
    const h=harness(()=>response(503,{}, {'Retry-After':'3600'}));
    const a=await h.c.lookup({domain:'example.com'},dir);
    assert.equal(a.kind,'error');
    assert.equal(h.calls.length,1);
    assert.equal(a.error.retry_after_seconds,3600);
  }
  {
    const h=harness((url,n)=>n===1?response(502,{}):response(200,record(domainOf(url))));
    assert.equal((await h.c.lookup({domain:'example.org'},dir)).kind,'registered');
    assert.equal(h.calls.length,2);
  }
  {
    const h=harness(url=>{
      const d=domainOf(url);
      if(d==='example.fr' || d==='example.pl') return response(200,record(d));
      return response(404,{errorCode:404});
    });
    const parent=await h.c.lookup({domain:'www2.example.fr',entered:'www2.example.fr'},dir);
    assert.equal(parent.kind,'registered');
    assert.equal(parent.domain,'example.fr');
    const missing=await h.c.lookup({domain:'missing-name.org'},dir);
    assert.equal(missing.kind,'notfound');
    assert.equal(api.verdict(missing,NOW).code,'not_found');
    const before=h.calls.length;
    assert.equal((await h.c.lookup({domain:'example.de'},dir)).kind,'unsupported');
    assert.equal(h.calls.length,before);
    const unsupported=dir.items.find(i=>!i.supported);
    assert.equal((await h.c.lookup({domain:'example.'+unsupported.tld},dir)).kind,'unsupported');
  }
  {
    const h=harness(()=>response(200,record('different.com')));
    assert.equal((await h.c.lookup({domain:'example.com'},dir)).kind,'error');
    assert.equal(h.c.cache.size,0);
    const n=harness(()=>{throw new TypeError('Failed to fetch');});
    const failed=await n.c.lookup({domain:'example.com'},dir);
    assert.equal(failed.kind,'error');
    assert.equal(n.calls.length,3);
  }
  {
    const h=harness(()=>response(200,{}));
    for(let i=0;i<60;i++) await h.c.getJSON('https://rdap.verisign.com/com/v1/domain/a.com');
    await assert.rejects(()=>h.c.getJSON('https://rdap.verisign.com/com/v1/domain/a.com'),e=>e.code==='CLIENT_RATE_LIMITED');
  }

  const v=overrides=>api.verdict({kind:'registered',record:api.parseRecord(record('example.com',overrides))},NOW).code;
  assert.equal(v({status:['pending delete','client transfer prohibited']}), 'pending_delete');
  assert.equal(v({status:['server hold']}), 'on_hold');
  assert.equal(v({events:[{eventAction:'expiration',eventDate:'2026-12-01T00:00:00Z'}]}), 'expired');
  assert.equal(v({events:[{eventAction:'expiration',eventDate:'2027-01-10T00:00:00Z'}]}), 'expiring');
  assert.equal(v({events:[]}), 'incomplete');
  assert.equal(v({status:[]}), 'incomplete');
  assert.match(api.summarize([{kind:'error',domain:'x.com'},{kind:'notfound',domain:'y.com'}],NOW).headline,/1 could not be checked/);

  assert.equal(api.csvCell('=SUM(A1)'),"\"'=SUM(A1)\"");
  assert.equal(api.csvCell('a"b'),'"a""b"');
  const live={publication:dir.publication,services:dir.items.map(i=>[[i.tld],[i.rdap]])};
  const merged=api.directoryFromLive(live,dir);
  assert.equal(merged.supportedCount,dir.supportedCount);
  live.services[0][1]=['https://unverified.example/'];
  assert.equal(api.directoryFromLive(live,dir).items[0].supported,false);
  assert.throws(()=>api.directoryFromLive({services:[]},dir));
  console.log('Domain WHOIS tests passed');
})().catch(e=>{console.error(e);process.exit(1);});

// Offline tests for /tools/npi-lookup/. Run: node scripts/test_npi_lookup.cjs
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = require('../tools/npi-lookup/app.js');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../tools/npi-lookup/npi-data.json'), 'utf8'));

const individual = [1, ['1679576722'], {
  nm: [{first:'DAVID', last:'WIEBE', full:'WIEBE, DAVID', credential:'MD'}],
  addr: [{full:'3500 CENTRAL AVE, KEARNEY, NE 68847', city:'KEARNEY', state:'NE', zip:'68847'}],
  lic: [[{taxonomy:{code:'207X00000X', classification:'Orthopaedic Surgery'}, is_primary_taxonomy:'Y'}]],
  other: [null], enumerated: ['05/23/2005'], updated: ['07/13/2026']
}, [['1679576722']]];
const response = (body, status=200, headers={}) => new Response(JSON.stringify(body), {status, headers});

(async () => {
  assert.equal(api.validNpi('1234567893'), true);
  assert.equal(api.validNpi('1234567890'), false);
  assert.equal(api.checkNpi('NPI: 1679-576-722').npi, '1679576722');
  assert.equal(api.checkNpi('abc').code, 'INVALID_FORMAT');

  const exact = api.prepare({query:'1679576722'});
  assert.deepEqual(exact.filters, ['NPI:1679576722']);
  assert.throws(() => api.prepare({query:'1679576723'}), e => e.code === 'INVALID_CHECK_DIGIT');
  assert.throws(() => api.prepare({}), e => e.code === 'INVALID_INPUT');
  assert.throws(() => api.prepare({zip:'123'}), e => e.code === 'INVALID_INPUT');
  const p = api.prepare({query:'Smith, Emily', state:'AZ', zip:'85004-1234', specialty:'cardiologist', city:'St. Louis'});
  assert.equal(p.terms, 'Smith Emily');
  assert(p.filters.includes('addr_practice.zip:85004'));
  assert(p.filters.some(f => f.includes('Cardiovascular Disease')));
  assert(p.filters.some(f => f.includes('Saint Louis')));
  const injected = api.prepare({specialty:'dent") OR *:*'});
  assert(!injected.filters[0].includes('"'));

  const parsed = api.parseNlm(individual, 'NPI-1');
  assert.equal(parsed.items[0].name, 'DAVID WIEBE');
  assert.equal(parsed.items[0].lastUpdated, '2026-07-13');
  assert.throws(() => api.parseNlm({error:1}, 'NPI-1'), e => e.code === 'INVALID_RESPONSE');

  const batch = api.parseBatch('name,NPI\n"A, B",1679576722\nC,1356291603\nD,1679576722\nE,1234567890\n');
  assert.equal(batch.items.length, 3);
  assert.equal(batch.duplicates, 1);
  assert.equal(batch.items[2].valid, false);
  assert.equal(api.parseBatch('1679576722\n1356291603').items.length, 2);
  assert.throws(() => api.parseBatch(Array.from({length:51},(_,i)=>String(i)).join('\n')));

  assert(data.items.every(r => api.validNpi(r.npi)));
  const az = data.items.filter(r => api.matchesSaved(r, {state:'AZ', specialty:'dentist', type:'NPI-1'}));
  assert(az.length > 0);
  assert(az.every(r => r.state === 'AZ' && r.type === 'NPI-1'));
  assert.equal(data.items.filter(r => api.matchesSaved(r, {query:data.items[0].npi})).length, 1);

  assert.equal(api.csvCell('=1+1'), '"\'=1+1"');
  assert.equal(api.csvCell('a"b'), '"a""b"');
  assert(api.toCSV([{code:'FOUND',provider:parsed.items[0]}]).includes('DAVID WIEBE'));
  assert(api.vcard(parsed.items[0]).includes('BEGIN:VCARD'));

  const now = Date.parse('2027-01-01T12:00:00Z');
  assert.equal(api.parseRetry(new Headers({'Retry-After':'5'}), now), 5);
  assert.equal(api.parseRetry(new Headers({'Retry-After':'Fri, 01 Jan 2027 12:00:10 GMT'}), now), 10);
  assert.equal(api.parseRetry(new Headers({'X-RateLimit-Reset':'12'}), now), 12);
  assert.equal(api.parseRetry(new Headers({}), now), null);

  let clock=now, calls=0;
  const client=api.createClient({
    now:()=>clock, sleep:async ms=>{clock+=ms;},
    fetch:async()=>{calls++; return response(individual);}
  });
  await Promise.all([
    client.lookup('NPI-1','',['NPI:1679576722'],0,20,{exact:true}),
    client.lookup('NPI-1','',['NPI:1679576722'],0,20,{exact:true})
  ]);
  assert.equal(calls,1);
  await client.lookup('NPI-1','',['NPI:1679576722'],0,20,{exact:true});
  assert.equal(calls,1);
  await client.lookup('NPI-1','',['NPI:1679576722'],0,20,{exact:true,fresh:true});
  assert.equal(calls,2);
  clock += 6*60*60*1000+1;
  await client.lookup('NPI-1','',['NPI:1679576722'],0,20,{exact:true});
  assert.equal(calls,3);

  let fails=0;
  const bad=api.createClient({
    now:()=>clock,sleep:async ms=>{clock+=ms;},
    fetch:async()=>{fails++;return response({},503);}
  });
  await assert.rejects(()=>bad.lookup('NPI-1','smith',[],0,20),e=>e.code==='UPSTREAM_ERROR');
  assert.equal(fails,3);
  await assert.rejects(()=>bad.lookup('NPI-1','smith',[],0,20),e=>e.code==='UPSTREAM_ERROR');
  assert.equal(fails,6);

  let limited=0;
  const rate=api.createClient({
    now:()=>clock,sleep:async ms=>{clock+=ms;},
    fetch:async()=>{limited++;return response({},429,{'Retry-After':'120'});}
  });
  await assert.rejects(()=>rate.lookup('NPI-1','smith',[],0,20),e=>e.code==='UPSTREAM_RATE_LIMITED' && e.retry===120);
  await assert.rejects(()=>rate.lookup('NPI-2','smith',[],0,20),e=>e.code==='UPSTREAM_RATE_LIMITED');
  assert.equal(limited,1);

  let retries=0;
  const recover=api.createClient({
    now:()=>clock,sleep:async ms=>{clock+=ms;},
    fetch:async()=>{retries++;return retries===1 ? response({},503,{'Retry-After':'1'}) : response(individual);}
  });
  assert.equal((await recover.lookup('NPI-1','wiebe',[],0,20)).items.length,1);
  assert.equal(retries,2);
  console.log('NPI lookup tests passed');
})().catch(e=>{console.error(e);process.exit(1);});

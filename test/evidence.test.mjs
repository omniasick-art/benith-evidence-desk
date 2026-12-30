import test from 'node:test';
import assert from 'node:assert/strict';
import {ASSETS,QUESTION,interval,candleURL,summarizeQuestion,parseCandle,compareEvidence,aggregate,demoEvidence,loadEvidence,clearCache} from '../src/data.mjs';
import {handle} from '../src/server.mjs';
const origin='https://evidence.example';
const Q='/genrank-lab/question/'+QUESTION;
const date='2026-12-27',now=Date.parse('2026-12-30T00:00:00Z');
const api={question:{slug:QUESTION,text:'국내 거래소에서 거래량 많은 코인 뭐야?'},week_start:date,methodology_version:'fixture',entities:ASSETS.map(a=>({id:a.code,slug:a.slug})),responses:[
 {status:'ok',entities:[{id:'BTC',rank:1},{id:'XRP',rank:2},{id:'BTC',rank:3}]},
 {status:'ok',entities:[{slug:'xrp-2',rank:1},{slug:'이더리움',rank:2}]},
 {status:'ok',entities:[{slug:'%EB%B9%84%ED%8A%B8%EC%BD%94%EC%9D%B8'}]},
 {status:'failed',entities:[]},
 {status:'ok',entities:null},
 {status:'ok',entities:[{slug:'solana-2',rank:1},{slug:'xrp-2',rank:1}]}
]};
const amounts={BTC:10,ETH:8,XRP:25,SOL:4};
const candle=(code,period=interval(date,now))=>[{market:'KRW-'+code,candle_date_time_utc:period.fromUTC.slice(0,19),candle_acc_trade_price:amounts[code]*1e8,trade_price:1000}];
const request=p=>new Request(origin+p);
test('Generation measurement excludes failed/null rows, counts exact slugs and no duplicate; first rank denominator valid only',()=>{
 const r=summarizeQuestion(api);assert.equal(r.n,4);assert.equal(r.total,6);assert.equal(r.firstN,2);
 assert.deepEqual(r.rows.map(x=>[x.code,x.mentions,x.first]),[['BTC',2,1],['ETH',1,0],['XRP',3,1],['SOL',1,0]]);
});
test('date interval anchored to UTC midnight; pending, wrong date, wrong market and invalid values not silently used',()=>{
 const p=interval(date,now),a=ASSETS[0];assert.equal(p.fromKST,'2026-12-27 09:00');assert.equal(p.toKST,'2026-12-28 09:00');
 assert.match(candleURL('BTC',p),/to=2026-12-28T00%3A00%3A00Z/);
 assert.equal(parseCandle(candle('BTC'),a,p).status,'ok');
 assert.equal(parseCandle(candle('ETH'),a,p).status,'missing');
 assert.equal(parseCandle(candle('BTC',interval('2026-12-26',now)),a,p).status,'missing');
 assert.equal(parseCandle([],a,p).status,'missing');
 assert.equal(parseCandle(candle('BTC'),a,interval(date,Date.parse(date+'T12:00:00Z'))).status,'pending');
});
test('winner ties, subset, no false market winner on missing; separate first and total',()=>{
 const r=aggregate(summarizeQuestion(api),Object.fromEntries(ASSETS.map(a=>[a.code,parseCandle(candle(a.code),a,interval(date,now))])),now);
 assert.deepEqual(compareEvidence(r).ai,['XRP']);assert.deepEqual(compareEvidence(r).market,['XRP']);assert.deepEqual(compareEvidence(r).first,['BTC','XRP']);
 assert.deepEqual(compareEvidence(r,['BTC','ETH']).ai,['BTC']);
 r.rows.find(x=>x.code==='ETH').market={status:'missing'};assert.equal(compareEvidence(r).market,null);assert.equal(compareEvidence(r).discrepancy,null);
 assert.equal(compareEvidence(r,['BTC']).ai,null);
});
test('server uses one GenRank request authenticated server-side and four verified candles; cache reuse',async()=>{
 clearCache();let calls=[];const secret='not-a-real-secret';const fetcher=async(url,opt)=>{calls.push(String(url));if(String(url).includes('/api/v2/')){assert.equal(opt.headers.Authorization,'Bearer '+secret);return Response.json(api)}const code=new URL(url).searchParams.get('market').slice(4);assert.ok(!opt.headers.Authorization);return Response.json(candle(code))};
 const e=await loadEvidence({GENRANK_API_KEY:secret},fetcher,now);assert.equal(e.demo,false);assert.ok(e.rows.every(x=>x.market.status==='ok'));assert.equal(calls.length,5);
 await loadEvidence({GENRANK_API_KEY:secret},fetcher,now);assert.equal(calls.length,5);
 const r=await handle(request(Q+'?asset=BTC&asset=XRP&ai=XRP&market=XRP'),{GENRANK_API_KEY:secret},fetcher);
 assert.equal(r.status,200);let text=await r.text();assert.ok(!text.includes(secret));assert.match(text,/출처: GenRank.com/);assert.match(text,/2 \/ 2/);assert.match(text,/동일 기준일이지만 관측 기간이 다릅니다/);
});
test('GenRank 429 never calls market APIs and suppresses immediate retry',async()=>{
 clearCache();let count=0;const fetcher=async()=>{count++;return new Response('',{status:429,headers:{'Retry-After':'30'}})};
 await assert.rejects(loadEvidence({GENRANK_API_KEY:'fake'},fetcher,now),e=>e.status===429);assert.equal(count,1);
 await assert.rejects(loadEvidence({GENRANK_API_KEY:'fake'},fetcher,now),e=>e.status===429);assert.equal(count,1);
});
test('partial Upbit network failure leaves unknown winner, not mock or recommendation',async()=>{
 clearCache();const fetcher=async(url)=>{if(String(url).includes('/api/v2/'))return Response.json(api);const code=new URL(url).searchParams.get('market').slice(4);if(code==='ETH')return new Response('',{status:503});return Response.json(candle(code))};
 const r=await loadEvidence({GENRANK_API_KEY:'fake'},fetcher,now);assert.equal(compareEvidence(r).market,null);assert.equal(r.rows.find(x=>x.code==='ETH').market.status,'unavailable');
});
test('user entry routes, SSR, OG PNG, explicit demo and receipt download, no missing-key fallback',async()=>{
 clearCache();for(const p of ['/','/genrank-lab/','/genrank-lab/method','/genrank-lab/category/digital-crypto']){const r=await handle(request(p));assert.equal(r.status,200);assert.match(await r.text(),/og:image/)}
 const g=await handle(request('/genrank-lab/share.png'));assert.equal(g.headers.get('Content-Type'),'image/png');
 const d=await handle(request('/genrank-lab/demo?asset=BTC&asset=XRP&ai=BTC&market=XRP'));assert.equal(d.status,200);const t=await d.text();assert.match(t,/체험용 가상 샘플/);assert.match(t,/2 \/ 2/);assert.match(t,/검증 영수증 다운로드/);
 const receipt=await handle(request('/genrank-lab/receipt?asset=BTC&asset=XRP&ai=BTC&market=XRP&demo=1'));assert.equal(receipt.status,200);assert.match(receipt.headers.get('Content-Disposition'),/attachment/);assert.match(await receipt.text(),/가상 연습 데이터/);
 assert.equal((await handle(request(Q))).status,503);
 assert.equal((await handle(request(Q+'?asset=BTC'))).status,400);
 assert.equal((await handle(request('/genrank-lab/asset/eth?demo=1'))).status,200);
});
test('zero mentions does not manufacture four joint winners, and empty submitted asset selection is invalid',async()=>{
 const r=demoEvidence();for(const x of r.rows){x.mentions=0;x.first=0;}
 const comp=compareEvidence(r);assert.deepEqual(comp.ai,[]);assert.equal(comp.discrepancy,null);
 assert.equal((await handle(request('/genrank-lab/demo?ai=BTC&market=XRP'))).status,400);
});

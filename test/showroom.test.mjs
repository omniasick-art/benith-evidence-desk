import test from 'node:test';
import assert from 'node:assert/strict';
import {parseUpbitTicker,parseBinanceTicker,crossCheck,loadTape,clearMarketCache,loadCross} from '../src/market.mjs';
import {handle} from '../src/server.mjs';
const origin='https://showroom.test',now=Date.now();
const upbit=()=>['BTC','ETH','XRP','SOL','USDT'].map((code,i)=>({market:'KRW-'+code,trade_price:[150000000,5000000,3000,250000,1500][i],signed_change_rate:0.01,acc_trade_price_24h:1e9,timestamp:Date.now(),trade_timestamp:Date.now()-1000}));
const binance=()=>['BTC','ETH','XRP','SOL'].map((code,i)=>({symbol:code+'USDT',price:['100000','3000','2','150'][i]}));
const req=p=>new Request(origin+p);
test('read-only snapshot parses fixed markets only, preserves timestamps and missing values',()=>{
 const a=parseUpbitTicker([...upbit(),{market:'KRW-OTHER',trade_price:7,timestamp:now}],now+500);
 assert.equal(Object.keys(a.rows).length,5);assert.equal(a.rows.BTC.price,150000000);assert.equal(a.rows.BTC.turnover24,1e9);
 const b=parseUpbitTicker([{market:'KRW-BTC',trade_price:7,timestamp:now-600000}],now);
 assert.equal(b.rows.BTC.stale,true);assert.equal(b.rows.BTC.change,null);assert.equal(b.rows.BTC.turnover24,null);
 assert.equal(parseUpbitTicker([{market:'KRW-BTC',trade_price:'7',timestamp:now}],now).rows.BTC,undefined);
});
test('USDT reference gap formula and timestamp guards; missing data never zero',()=>{
 const a=parseUpbitTicker(upbit(),now+500),b=parseBinanceTicker(binance(),now+200);
 let m=crossCheck(a,b,now+600);assert.equal(m.rows.find(x=>x.code==='BTC').gap,0);
 assert.ok(Math.abs(m.rows.find(x=>x.code==='ETH').gap-11.111111)<.001);
 a.rows.USDT.stale=true;assert.ok(crossCheck(a,b,now+600).rows.every(r=>r.gap===null));
 a.rows.USDT.stale=false;delete b.rows.ETH;assert.equal(crossCheck(a,b,now+600).rows.find(x=>x.code==='ETH').gap,null);
 b.receivedAt-=180000;assert.ok(crossCheck(a,b,now+600).rows.every(r=>r.gap===null));
});
test('root first entry shows GenRank workbench and all secondary live routes, bounded public market calls',async()=>{
 clearMarketCache();let calls=[];const fetcher=async(url,opt)=>{calls.push(String(url));assert.ok(!opt.headers.Authorization);return Response.json(String(url).includes('binance')?binance():upbit())};
 const home=await handle(req('/'),{},fetcher);assert.equal(home.status,200);const h=await home.text();assert.match(h,/내 예상과 실제 근거 비교하기/);assert.match(h,/공모전 공개 연구실/);
 for(const p of ['/showroom/','/showroom/market','/showroom/premium','/showroom/world','/showroom/sources','/genrank-lab/method']){
  assert.ok(h.includes(p)||p==='/showroom/');const r=await handle(req(p),{},fetcher);assert.equal(r.status,200);const t=await r.text();assert.match(t,/og:image/);assert.ok(!t.includes('관리자 로그인'));
 }
 assert.equal(calls.length,2);await handle(req('/showroom/premium'),{},fetcher);assert.equal(calls.length,2);
});
test('upstream error and 429 are surfaced, partial market gap withheld; no auth, order or legacy route',async()=>{
 clearMarketCache();let calls=0;const f=async()=>{calls++;return new Response('',{status:429})};
 let r=await handle(req('/showroom/market'),{},f);assert.equal(r.status,200);assert.match(await r.text(),/요청 한도/);await handle(req('/showroom/market'),{},f);assert.equal(calls,1);
 r=await handle(req('/showroom/premium'),{},f);const t=await r.text();assert.match(t,/비교 보류/);assert.equal(calls,2);
 for(const p of ['/api/onchain-restore323','/api/loan-admin534/loan','/account','/admin','/storage316.html','/paper-trade.html'])assert.equal((await handle(req(p))).status,404);
 assert.equal((await handle(new Request(origin+'/showroom/market',{method:'POST'}))).status,405);
});

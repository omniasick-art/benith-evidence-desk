const MARKETS=['BTC','ETH','XRP','SOL','USDT'];
const TICKERS=['BTC','ETH','XRP','SOL'];
export const upbitDocs='https://docs.upbit.com/kr/reference/list-tickers';
export const binanceDocs='https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints';
export const upbitTickURL='https://api.upbit.com/v1/ticker?markets='+encodeURIComponent(MARKETS.map(c=>'KRW-'+c).join(','));
export const binanceTickURL='https://data-api.binance.vision/api/v3/ticker/price?symbols='+encodeURIComponent(JSON.stringify(TICKERS.map(c=>c+'USDT')));
const snapCache=new Map(),snapPending=new Map(),snapBlocked=new Map();
const TTL=60000,MAX_AGE=5*60*1000;
export function clearMarketCache(){snapCache.clear();snapPending.clear();snapBlocked.clear()}
const fin=v=>typeof v==='number'&&Number.isFinite(v);
function validTickTime(t,now){return fin(t)&&t>0&&t<=now+5*60*1000}
export function parseUpbitTicker(data,receivedAt){
 const result={receivedAt,rows:{},source:upbitTickURL};
 if(!Array.isArray(data))return {...result,error:'응답 형식 오류'};
 for(const code of MARKETS){
  const x=data.find(x=>x?.market==='KRW-'+code);
  if(!x||!fin(x.trade_price)||x.trade_price<=0||!validTickTime(x.timestamp,receivedAt))continue;
  const tradeAt=validTickTime(x.trade_timestamp,receivedAt)?x.trade_timestamp:null;
  result.rows[code]={price:x.trade_price,change:fin(x.signed_change_rate)?x.signed_change_rate:null,turnover24:fin(x.acc_trade_price_24h)&&x.acc_trade_price_24h>=0?x.acc_trade_price_24h:null,providerAt:x.timestamp,tradeAt,stale:receivedAt-x.timestamp>MAX_AGE||!tradeAt||receivedAt-tradeAt>MAX_AGE};
 }
 return result;
}
export function parseBinanceTicker(data,receivedAt){
 const result={receivedAt,rows:{},source:binanceTickURL};
 if(!Array.isArray(data))return {...result,error:'응답 형식 오류'};
 for(const code of TICKERS){const x=data.find(x=>x?.symbol===code+'USDT');if(x&&typeof x.price==='string'&&/^\d+(?:\.\d+)?$/.test(x.price)&&Number(x.price)>0&&Number.isFinite(Number(x.price)))result.rows[code]={price:Number(x.price)}}
 return result;
}
async function snapshot(env,key,url,parse,fetcher){
 const now=Date.now(),old=snapCache.get(key);
 if(old&&old.exp>now)return old.value;if(snapPending.has(key))return snapPending.get(key);
 const task=(async()=>{
  const cacheAPI=typeof caches!=='undefined'&&caches.default&&env.CACHE_BASE?caches.default:null;
  const k=cacheAPI?new Request(env.CACHE_BASE+'/__benith-market-snapshot-v1/'+key):null;
  if(cacheAPI){try{const r=await cacheAPI.match(k);if(r){const e=await r.json();if(e.exp>Date.now()&&e.exp<=Date.now()+TTL){snapCache.set(key,e);return e.value}}}catch{}}
  if((snapBlocked.get(key)||0)>now)return {rows:{},error:'요청 한도에 도달했습니다. 잠시 후 확인하세요.',source:url,receivedAt:now};
  let resp;try{resp=await fetcher(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000)})}catch{return {rows:{},error:'외부 데이터 연결 지연 또는 실패',source:url,receivedAt:Date.now()}}
  if(resp.status===429||resp.status===418){snapBlocked.set(key,Date.now()+120000);return {rows:{},error:'외부 API 요청 한도',source:url,receivedAt:Date.now()}}
  if(!resp.ok)return {rows:{},error:'외부 API 조회 실패 ('+resp.status+')',source:url,receivedAt:Date.now()};
  let d;try{d=await resp.json()}catch{return {rows:{},error:'응답 형식 오류',source:url,receivedAt:Date.now()}}
  const v=parse(d,Date.now());if(Object.keys(v.rows).length){const e={exp:Date.now()+TTL,value:v};snapCache.set(key,e);if(cacheAPI){try{await cacheAPI.put(k,new Response(JSON.stringify(e),{headers:{'Content-Type':'application/json','Cache-Control':'public,max-age=60'}}))}catch{}}}
  return v;
 })();snapPending.set(key,task);try{return await task}finally{snapPending.delete(key)}
}
export const loadTape=(env,fetcher=fetch)=>snapshot(env,'upbit',upbitTickURL,parseUpbitTicker,fetcher);
export async function loadCross(env,fetcher=fetch){const [upbit,binance]=await Promise.all([loadTape(env,fetcher),snapshot(env,'binance',binanceTickURL,parseBinanceTicker,fetcher)]);return {upbit,binance}}
export function crossCheck(a,b,now=Date.now()){
 const usdt=a.rows.USDT;
 const snapshotsAligned=Math.abs(a.receivedAt-b.receivedAt)<=120000&&now-a.receivedAt<=MAX_AGE&&now-b.receivedAt<=MAX_AGE;
 const rows=TICKERS.map(code=>{
  const krw=a.rows[code],usd=b.rows[code];
  if(!snapshotsAligned||!krw||!usd||!usdt||krw.stale||usdt.stale||Math.abs(krw.providerAt-usdt.providerAt)>120000)return {code,krw:krw?.price??null,usdt:usd?.price??null,converted:null,gap:null,reason:'동시성 또는 원본 데이터 부족'};
  const converted=usd.price*usdt.price;
  const gap=100*(krw.price/converted-1);
  return {code,krw:krw.price,usdt:usd.price,converted,gap,reason:null};
 });
 return {rows,snapshotsAligned,reference:usdt?.price??null};
}

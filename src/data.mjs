export const QUESTION='digital-crypto-best-general-2';
export const QUESTION_TEXT='국내 거래소에서 거래량 많은 코인 뭐야?';
export const GENRANK_ROOT='https://www.genrank.com/ko-kr';
export const CATEGORY='digital-crypto';
export const ASSETS=[
 {code:'BTC',name:'비트코인',slug:'비트코인',color:'#f5bf68'},
 {code:'ETH',name:'이더리움',slug:'이더리움',color:'#b7c6cf'},
 {code:'XRP',name:'XRP',slug:'xrp-2',color:'#ebeee8'},
 {code:'SOL',name:'Solana',slug:'solana-2',color:'#75d8c0'},
];
export const questionURL=GENRANK_ROOT+'/q/'+QUESTION;
export const categoryURL=GENRANK_ROOT+'/c/'+CATEGORY;
export const brandURL=a=>GENRANK_ROOT+'/e/'+encodeURIComponent(a.slug);
export const apiDocs='https://www.genrank.com/data/api';
export const marketDocs='https://docs.upbit.com/kr/reference/list-candles-days';
const ms=24*60*60*1000,ttl=6*60*60*1000;
const cache=new Map(),pending=new Map();
let blockedUntil=0;
export const clearCache=()=>{cache.clear();pending.clear();blockedUntil=0};
export class EvidenceError extends Error {constructor(message,status=503){super(message);this.status=status}}
const slug=s=>{try{return decodeURIComponent(String(s||'')).normalize('NFKC').toLowerCase()}catch{return ''}};
const isoDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
export function interval(date,now=Date.now()){
 if(!isoDate(date))throw new EvidenceError('GenRank 측정 기준일을 확인할 수 없습니다.');
 const from=Date.parse(date+'T00:00:00Z'),end=from+ms;
 return {date,closed:now>=end,fromUTC:new Date(from).toISOString(),toUTC:new Date(end).toISOString(),fromKST:date+' 09:00',toKST:new Date(end).toISOString().slice(0,10)+' 09:00'};
}
export function candleURL(code,period){const a=ASSETS.find(x=>x.code===code);if(!a)throw new EvidenceError('지원하지 않는 비교 대상',400);const u=new URL('https://api.upbit.com/v1/candles/days');u.searchParams.set('market','KRW-'+a.code);u.searchParams.set('to',period.toUTC.replace('.000Z','Z'));u.searchParams.set('count','1');return u.href;}
export function summarizeQuestion(data){
 if(data?.question?.slug!==QUESTION||!isoDate(data.week_start)||!Array.isArray(data.responses))throw new EvidenceError('질문 또는 측정일 데이터가 다릅니다.');
 const canonical=new Map(ASSETS.map(a=>[slug(a.slug),a.code])),idCode=new Map();
 for(const e of Array.isArray(data.entities)?data.entities:[]){const code=canonical.get(slug(e.slug));if(code&&e.id!=null)idCode.set(String(e.id),code)}
 const codeFor=e=>canonical.get(slug(e?.slug))||(e?.id!=null?idCode.get(String(e.id)):null);
 // Only valid answer rows with entity arrays count; missing is not a zero.
 const valid=data.responses.filter(r=>r.status==='ok'&&Array.isArray(r.entities));
 const n=valid.length;
 const rows=ASSETS.map(a=>{
  let mentions=0,first=0;
  for(const r of valid){
   const entities=r.entities.filter(e=>e&&typeof e==='object');
   if(entities.some(e=>codeFor(e)===a.code))mentions++;
   const ranked=entities.filter(e=>Number.isInteger(e.rank)&&e.rank>0);
   if(ranked.length&&ranked.length===entities.length){
    const low=Math.min(...ranked.map(e=>e.rank)),earliest=ranked.filter(e=>e.rank===low);
    if(earliest.length===1&&codeFor(earliest[0])===a.code)first++;
   }
  }
  return {code:a.code,mentions,first};
 });
 // A first-position denominator requires complete and unambiguous ranks. Never infer from array order.
 const firstN=valid.filter(r=>{const es=r.entities;if(!es.length||!es.every(e=>Number.isInteger(e?.rank)&&e.rank>0))return false;const low=Math.min(...es.map(e=>e.rank));return es.filter(e=>e.rank===low).length===1}).length;
 return {date:data.week_start,question:String(data.question.text||QUESTION_TEXT),method:String(data.methodology_version||''),n,firstN,total:Array.isArray(data.responses)?data.responses.length:0,rows};
}
export function parseCandle(data,asset,period){
 if(!period.closed)return {status:'pending',reason:'같은 날짜의 일봉 마감 전'};
 if(!Array.isArray(data)||data.length!==1)return {status:'missing',reason:'해당 일봉 없음'};
 const x=data[0],expected=period.fromUTC.slice(0,19);
 if(x?.market!=='KRW-'+asset.code||String(x.candle_date_time_utc||'').replace(/Z$/,'').slice(0,19)!==expected)return {status:'missing',reason:'일봉 날짜 또는 마켓 불일치'};
 const amount=x.candle_acc_trade_price,price=x.trade_price;
 if(typeof amount!=='number'||!Number.isFinite(amount)||amount<0||typeof price!=='number'||!Number.isFinite(price)||price<=0)return {status:'missing',reason:'가격·거래대금 유효값 없음'};
 return {status:'ok',amount,price};
}
async function cached(env,k,lifetime,loader){
 const now=Date.now(),hit=cache.get(k);if(hit&&hit.exp>now)return hit.value;
 if(hit)cache.delete(k);
 if(pending.has(k))return pending.get(k);
 const task=(async()=>{
  const cf=typeof caches!=='undefined'&&caches.default&&env.CACHE_BASE?caches.default:null;
  const ck=cf?new Request(env.CACHE_BASE+'/__evidence-cache-v1/'+encodeURIComponent(k)):null;
  if(cf){try{const r=await cf.match(ck);if(r){const v=await r.json();if(v.exp>Date.now()&&v.exp<=Date.now()+lifetime){cache.set(k,v);return v.value}}}catch{}}
  const value=await loader();
  const effective=value?.status&&value.status!=='ok'?Math.min(lifetime,10*60*1000):lifetime;
  const entry={value,exp:Date.now()+effective};
  if(cache.size>=32)cache.delete(cache.keys().next().value);cache.set(k,entry);
  if(cf){try{await cf.put(ck,new Response(JSON.stringify(entry),{headers:{'Content-Type':'application/json','Cache-Control':'public,max-age='+Math.floor(effective/1000)}}))}catch{}}
  return value;
 })();pending.set(k,task);try{return await task}finally{pending.delete(k)};
}
async function getQuestion(env,fetcher){
 if(!env.GENRANK_API_KEY)throw new EvidenceError('실시간 GenRank API 연결이 필요합니다.');
 return cached(env,'ko:'+QUESTION,ttl,async()=>{
  if(blockedUntil>Date.now())throw new EvidenceError('GenRank 사용량 한도에 도달했습니다. 잠시 후 다시 확인하세요.',429);
  let r;try{r=await fetcher('https://www.genrank.com/api/v2/questions/'+QUESTION+'/results?language=ko',{headers:{Authorization:'Bearer '+env.GENRANK_API_KEY,Accept:'application/json'},signal:AbortSignal.timeout(12000)})}catch{throw new EvidenceError('GenRank 연결이 지연되었습니다.')}
  if(r.status===429){const retry=r.headers.get('Retry-After'),seconds=retry&&/^\d+$/.test(retry)?Number(retry):60;blockedUntil=Date.now()+Math.max(30000,Math.min(300000,seconds*1000));throw new EvidenceError('GenRank 사용량 한도에 도달했습니다. 잠시 후 다시 확인하세요.',429)}
  if(!r.ok)throw new EvidenceError(r.status===401||r.status===403?'GenRank API 인증을 확인해야 합니다.':'GenRank 관측 데이터를 읽지 못했습니다.');
  let data;try{data=await r.json()}catch{throw new EvidenceError('GenRank 응답 형식 오류입니다.')}
  return summarizeQuestion(data);
 });
}
async function getCandle(env,a,p,fetcher){
 if(!p.closed)return {status:'pending',reason:'같은 날짜의 일봉 마감 전'};
 // A failed network call is NOT cached as a valid observation.
 try{return await cached(env,'upbit:'+a.code+':'+p.date,7*ms,async()=>{
  const r=await fetcher(candleURL(a.code,p),{headers:{Accept:'application/json'},signal:AbortSignal.timeout(9000)});
  if(!r.ok)throw new Error('Upbit '+r.status);
  const x=parseCandle(await r.json(),a,p);
  if(x.status!=='ok')return x;
  return x;
 })}catch{return {status:'unavailable',reason:'Upbit 조회 실패 또는 한도'}}
}
export function aggregate(q,markets,now=Date.now(),demo=false){
 const period=interval(q.date,now);
 const rows=ASSETS.map(a=>({...a,source:brandURL(a),marketSource:demo?null:candleURL(a.code,period),mentions:q.rows.find(x=>x.code===a.code)?.mentions??0,first:q.rows.find(x=>x.code===a.code)?.first??0,market:markets[a.code]||{status:'missing',reason:'데이터 없음'}}));
 return {demo,question:q.question,period,method:q.method,n:q.n,firstN:q.firstN,total:q.total,rows,questionSource:questionURL,categorySource:categoryURL};
}
export async function loadEvidence(env,fetcher=fetch,now=Date.now()){
 const q=await getQuestion(env,fetcher),p=interval(q.date,now),pairs=await Promise.all(ASSETS.map(async a=>[a.code,await getCandle(env,a,p,fetcher)]));
 return aggregate(q,Object.fromEntries(pairs),now,false);
}
export function demoEvidence(){
 const date='2026-01-04';const q={date,question:QUESTION_TEXT,method:'fictional demonstration',n:6,firstN:6,total:6,rows:ASSETS.map((a,i)=>({code:a.code,mentions:[5,4,2,3][i],first:[2,1,1,0][i]}))};
 const markets=Object.fromEntries(ASSETS.map((a,i)=>[a.code,{status:'ok',amount:[120,80,160,65][i]*1e8,price:[100000000,4000000,2000,200000][i]}]));
 return aggregate(q,markets,Date.parse('2026-01-10T00:00:00Z'),true);
}
export function winners(rows,getter,valid=true){
 if(!valid||!rows.length)return null;
 const values=rows.map(getter);if(values.some(v=>typeof v!=='number'||!Number.isFinite(v)))return null;
 const max=Math.max(...values);if(max===0)return [];return rows.filter((x,i)=>values[i]===max).map(x=>x.code);
}
export function compareEvidence(report,chosen=ASSETS.map(a=>a.code)){
 const rows=report.rows.filter(r=>chosen.includes(r.code));
 if(rows.length<2)return {rows,ai:null,market:null,first:null,discrepancy:null};
 const ai=winners(rows,r=>r.mentions,report.n>0),market=winners(rows,r=>r.market.amount,rows.every(r=>r.market.status==='ok'));
 const first=winners(rows,r=>r.first,report.firstN>0);
 const discrepancy=ai?.length&&market?.length?ai.some(x=>market.includes(x))?'overlap':'different':null;
 return {rows,ai,market,first,discrepancy};
}

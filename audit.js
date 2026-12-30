import {readCSV} from './csv.js'
export const stages=['view_item','add_to_cart','begin_checkout','purchase']
export const labels=['Product view','Add to cart','Checkout','Purchase']
export const devices=['desktop','mobile','tablet']
export const rules={
  conflict:['ID conflict','The same event ID carries different audited fields. Exclude all variants.'],
  duplicate:['Duplicate event','Identical audited fields and event ID. Only the first copy is kept.'],
  transaction:['Repeated order','A transaction ID appears on more than one distinct valid purchase. Exclude all copies.'],
  identity:['Missing identity','Both event_id and session_id must be non-empty strings.'],
  time:['Invalid timestamp','Use an ISO timestamp with seconds and an explicit time zone.'],
  name:['Unknown event','Use one of the four supported checkout events.'],
  device:['Invalid device','Expected desktop, mobile or tablet.'],
  mixed:['Mixed devices','A session spans multiple devices. Exclude that session to avoid double counting.'],
  value:['Purchase fields','A purchase needs a transaction ID, nonnegative value and a supported currency code.'],
  unordered:['Out of order','An earlier step was absent or had the same timestamp. This event does not advance the funnel.'],
  repeat:['Repeated step','A valid step already occurred in this session. Count the step only once.']
}
const keys=['event_id','session_id','timestamp','event_name','device','value','currency','transaction_id']
const cap=25000
const clean=v=>typeof v==='string'?v.trim():''
export const rate=(n,d)=>d?(n/d*100).toFixed(1)+'%':'—'
export function parse(text,format='ndjson'){
  text=text.replace(/^\ufeff/,'').trim()
  if(text.length>6*1024*1024)throw Error('File exceeds 6 MiB.')
  let input
  if(format==='csv')input=readCSV(text,cap)
  else if(text.startsWith('[')){
    try{input=JSON.parse(text)}catch{throw Error('Expected a valid JSON array.')}
  }else input=text.split(/\r?\n/).flatMap((s,i)=>{
    if(!s.trim())return []
    try{return [JSON.parse(s)]}catch{throw Error(`Invalid JSON on line ${i+1}.`)}
  })
  if(!Array.isArray(input)||!input.length||input.length>cap)throw Error('Use 1–25,000 event objects.')
  if(!input.some(r=>r&&Object.hasOwn(r,'event_name')))throw Error('Expected an event_name field. See the sample schema.')
  return input.map((r,i)=>{
    if(!r||typeof r!=='object'||Array.isArray(r))throw Error('Expected an object at record '+(i+1)+'.')
    const e=Object.fromEntries(keys.map(k=>[k,k==='value'&&typeof r[k]==='number'?String(r[k]):clean(r[k])]))
    if(Object.values(e).some(v=>v.length>256||/[\x00-\x1F]/.test(v)))throw Error('Invalid or oversized field at record '+(i+1)+'.')
    e.currency=e.currency.toUpperCase();e.device=e.device.toLowerCase()
    return e
  })
}
function stamp(s){
  const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.exec(s)
  if(!m||+m[1]<1000||+m[2]<1||+m[2]>12||+m[3]<1||+m[3]>new Date(Date.UTC(+m[1],+m[2],0)).getUTCDate()||
    +m[4]>23||+m[5]>59||+m[6]>59||/[+-]14:(?!00)/.test(s))return NaN
  return Date.parse(s)
}
function groups(data,key){
  const sets=new Map()
  for(const row of data) {
    const k=row[key]
    if(!k)continue
    if(!sets.has(k))sets.set(k,[])
    sets.get(k).push(row)
  }
  return sets
}
export function audit(input){
  const events=input.map((e,i)=>{
    const issues=[]
    const ts=stamp(e.timestamp)
    const stage=stages.indexOf(e.event_name)
    if(!e.event_id||!e.session_id)issues.push('identity')
    if(!Number.isFinite(ts))issues.push('time')
    if(stage<0)issues.push('name')
    if(!devices.includes(e.device))issues.push('device')
    if(stage===3&&(!e.transaction_id||!/^\d+(\.\d{1,3})?$/.test(e.value)||
      Number(e.value)>1e12||!['USD','EUR','GBP','CNY','JPY','CAD','AUD','INR','SGD','HKD'].includes(e.currency)))issues.push('value')
    return {...e,row:i+1,issues,ts,stage,advanced:false}
  })
  // Apply global uniqueness rules before segmenting. An ID conflict cannot
  // disappear because its other copy belongs to a different device filter.
  for(const copies of groups(events,'event_id').values()){
    if(copies.length<2)continue
    const variants=new Set(copies.map(r=>JSON.stringify(keys.map(k=>r[k]))))
    if(variants.size>1)copies.forEach(e=>e.issues.push('conflict'))
    else for(let i=1;i<copies.length;i++)copies[i].issues.push('duplicate')
  }
  const candidates=events.filter(e=>!e.issues.length&&e.stage===3)
  for(const orders of groups(candidates,'transaction_id').values()){
    if(orders.length>1)orders.forEach(e=>e.issues.push('transaction'))
  }
  const sessions=new Map()
  for(const [id,steps] of groups(events,'session_id')){
    const types=new Set(steps.map(e=>e.device).filter(v=>devices.includes(v)))
    const mixed=types.size>1
    if(mixed)steps.forEach(e=>e.issues.push('mixed'))
    const sorted=steps.slice().sort((a,b)=>(Number.isNaN(a.ts)?Infinity:a.ts)-(Number.isNaN(b.ts)?Infinity:b.ts)||a.row-b.row)
    const path=[]
    for(const e of sorted){
      if(e.issues.length) continue
      if(e.stage<path.length)e.issues.push('repeat')
      else if(e.stage===path.length&&(!path.length||e.ts>path.at(-1).ts)){
        path.push(e);e.advanced=true
      }else e.issues.push('unordered')
    }
    sessions.set(id,{id,steps:sorted,path,device:mixed?'mixed':types.values().next().value||'unknown'})
  }
  return {events,sessions}
}
export function summarize(data,device='all'){
  const events=device==='all'?data.events:data.events.filter(e=>e.device===device)
  const sessions=[...data.sessions.values()].filter(s=>device==='all'||s.device===device)
  const counts=stages.map((_,i)=>sessions.filter(s=>s.path.length>i).length)
  const flagged=events.filter(e=>e.issues.length)
  const errors=Object.keys(rules).map(k=>({key:k,count:flagged.filter(e=>e.issues.includes(k)).length})).filter(r=>r.count).sort((a,b)=>b.count-a.count)
  const purchases=events.filter(e=>e.stage===3)
  const missing=purchases.filter(e=>!e.advanced)
  return {device,events,sessions,counts,flagged,errors,purchases,missing,
    conversion:rate(counts[3],counts[0]),passRate:rate(events.length-flagged.length,events.length)}
}

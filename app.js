import {parse,audit,summarize,labels,rules,rate} from './audit.js'
import {issueCSV,report} from './report.js'
const $=s=>document.querySelector(s)
const text=(s,v)=>$(s).textContent=v
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const icons={
 help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9.5 9.5a2.5 2.5 0 1 1 4.5 1.6Q12 12 12 14m0 2.8v.1',
 info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-8v-.1',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
 down:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',up:'M12 16V3m-5 5 5-5 5 5M3 14v6h18v-6',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
 filter:'M3 5h18M6 12h12m-9 7h6',arrow:'M9 6l6 6-6 6',
 pulse:'M2 12h5l3-9 4 18 3-9h5',eye:'M2 12q10-15 20 0-10 15-20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 cart:'M5 8h14l1 13H4zM9 10V6a3 3 0 1 1 6 0v4m-6 4 2 2 4-4',
 flag:'M5 22V4c4-4 10 4 15 0v10c-4 4-10-4-15 0'
}
const icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`
document.querySelectorAll('[data-i]').forEach(i=>i.innerHTML=icon(i.dataset.i))
const palette=['#6653e8','#7464eb','#5695e6','#21ad9b']
const issueColor={duplicate:'#7863e8',value:'#eb8a55',repeat:'#549bea',conflict:'#d96792',transaction:'#ebac36',time:'#30b7a9',name:'#8c94ad',unordered:'#9b78d8'}
let all,s,mode='excluded',page=0,version=0,focusKey=null
const count=n=>n.toLocaleString('en-US')
function tile(title,value,caption,key){
  return `<div class="metric"><div class="kpi-title"><i>${icon(key)}</i>${title}</div><strong>${value}</strong><p>${caption}</p></div>`
}
function ribbon(ns){
  if(!ns[0])return '<div class="empty">No valid product views in this segment.</div>'
  const edge=ns.map(n=>76*n/ns[0]),colors=palette
  const x=[0,190,380,570,760]
  let out='<svg viewBox="0 0 760 170" preserveAspectRatio="none" role="img" aria-label="Ordered session counts '+ns.join(', ')+'">'
  for(let k=0;k<4;k++){
    const a=x[k]+3,b=x[k+1]-4,f=edge[k],g=edge[k+1]??f
    const path=`M${a} ${85-f}C${a+90} ${85-f} ${b-90} ${85-g} ${b} ${85-g}V${85+g}C${b-90} ${85+g} ${a+90} ${85+f} ${a} ${85+f}Z`
    out+=`<defs><linearGradient id="g${k}"><stop stop-color="${colors[k]}" stop-opacity=".32"/><stop offset="1" stop-color="${colors[k+1]||colors[k]}" stop-opacity=".12"/></linearGradient></defs>
      <path d="M${a} 0V170" stroke="#dddef0" stroke-dasharray="3 4"/>
      <path d="${path}" fill="url(#g${k})"/>
      <rect x="${a-2.5}" y="${85-f}" rx="2.5" width="5" height="${f*2}" fill="${colors[k]}"/>`
    if(k===3)out+=`<rect x="${b}" y="${85-f}" width="4" rx="2" height="${f*2}" fill="${colors[k]}"/>`
  }
  return out+'</svg>'
}
function overview(){
  const [n,,,p]=s.counts
  const raw=s.purchases.length,miss=s.missing.length
  $('#stats').innerHTML=tile('Events read',count(s.events.length),count(s.sessions.length)+' session groups','pulse')+
    tile('Product views',count(n),'Unique starting sessions','eye')+
    tile('Conversion',s.conversion,count(p)+' sessions completed','cart')+
    tile('Flagged rows',count(s.flagged.length),s.events.length?rate(s.flagged.length,s.events.length)+' of events':'No events','flag')
  $('#steps').innerHTML=s.counts.map((v,i)=>`<button class="step" data-step="${i}" style="--color:${palette[i]}" title="View the events that advanced this step"><span>${labels[i]}</span><strong>${count(v)}</strong><small>${i?rate(v,n)+' of views':'Starting point'}</small></button>`).join('')
  $('#steps').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>jump('step',i))
  $('#chart').innerHTML=ribbon(s.counts)
  text('#difference',`${count(miss)} of ${count(raw)} purchase events were excluded from the final step.`)
  $('#why').hidden=!miss
  $('#rules').innerHTML=s.errors.map(({key,count})=>`<button class="rule" data-rule="${key}" style="--color:${issueColor[key]||'#8076b9'}" title="${esc(rules[key][1])}"><em></em><span>${rules[key][0]}</span><span class="track"><i style="width:${100*count/s.errors[0].count}%"></i></span><b>${count}</b></button>`).join('')||'<div class="empty">No flags for this segment.</div>'
  $('#rules').querySelectorAll('.rule').forEach(b=>b.onclick=()=>jump('rule',b.dataset.rule))
  $('#csv').disabled=!s.flagged.length
  $('#export').disabled=false
}
const pageSize=8
function filtered(){
  let rows=s.events
  if(mode==='excluded')rows=s.missing
  if(mode==='flagged')rows=s.flagged
  if(mode==='step')rows=s.events.filter(e=>e.advanced&&e.stage===focusKey)
  if(mode==='rule')rows=s.flagged.filter(e=>e.issues.includes(focusKey))
  const q=$('#q').value.trim().toLowerCase()
  return q?rows.filter(e=>e.session_id.toLowerCase().includes(q)||e.event_id.toLowerCase().includes(q)):rows
}
function render(){
  const items=filtered()
  text('#total',count(items.length))
  const tabs=$('#tabs').querySelectorAll('button')
  tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)))
  const special=$('#query')
  special.hidden=!['rule','step'].includes(mode)
  if(!special.hidden){
    special.textContent=mode==='rule'?rules[focusKey].join(' · '):'Sessions that reached '+labels[focusKey]
    const clear=document.createElement('button');clear.textContent='Clear ×'
    clear.onclick=()=>jump('all')
    special.append(clear)
  }
  const first=page*pageSize,chunk=items.slice(first,first+pageSize)
  const body=$('#rows')
  body.innerHTML=''
  for(const e of chunk){
    const issue=e.issues[0],tag=issue?rules[issue][0]+(e.issues.length>1?' +'+(e.issues.length-1):''):'Counted'
    const el=document.createElement('button')
    el.className='columns'
    el.innerHTML=`<span>#${e.row}</span><span>${esc(e.session_id||'—')}</span><span>${esc(e.event_name||'—')}</span><span class="device">${esc(e.device||'—')}</span><span class="reason ${issue?'':'ok'}">${tag}</span><i>${icon('arrow')}</i>`
    el.title='Trace session · '+(e.session_id||'no session ID')
    el.onclick=()=>trail(e)
    body.append(el)
  }
  if(!chunk.length)body.innerHTML='<div class="empty">No matching records. Try All events or change the device.</div>'
  text('#range',items.length?`${first+1}–${first+chunk.length} of ${count(items.length)} events`:'0 events')
  $('#prev').disabled=!page
  $('#next').disabled=(page+1)*pageSize>=items.length
}
function jump(kind,key=null,scroll=true){
  mode=kind;focusKey=key;page=0;$('#q').value=''
  render()
  if(scroll)$('#records').scrollIntoView({block:'start'})
}
function trail(event){
  const session=all.sessions.get(event.session_id)
  const ev=session?.steps||[event]
  text('#session',event.session_id?'Session '+event.session_id:'Record '+event.row)
  text('#trailStats',`${ev.length} records · ${session?.path.length||0} of 4 steps reached · Timeline in UTC`)
  const box=$('#timeline')
  const index=ev.indexOf(event)
  let start=Math.max(0,index-20)
  function build(){
    const sub=ev.slice(start,start+45)
    box.innerHTML=sub.map(e=>`<div class="entry ${e===event?'focus':''}">
      <small>#${e.row} · ${Number.isFinite(e.ts)?new Date(e.ts).toISOString():'Invalid timestamp'}</small>
      <h3>${esc(e.event_name||'Unknown')} · ${esc(e.event_id||'No ID')}</h3>
      ${e.issues.map(k=>`<p><b>${rules[k][0]}</b> · ${rules[k][1]}</p>`).join('')||`<p class="pass">Counted · Step ${e.stage+1} of 4</p>`}
    </div>`).join('')
    $('#more').hidden=ev.length<=45
    text('#more',start+45>=ev.length?'Back to first step':'Show next steps')
  }
  $('#more').onclick=()=>{start=start+45>=ev.length?0:start+45;build();$('#trail').scrollTop=0}
  build()
  $('#trail').showModal()
  if(index>3)box.querySelector('.focus').scrollIntoView({block:'center'})
}
function change(){
  if(!all)return
  s=summarize(all,$('#device').value)
  overview()
  jump(s.missing.length?'excluded':s.flagged.length?'flagged':'all',null,false)
}
function install(data,name,demo){
  all=data
  $('#device').value='all'
  text('.badge',demo?'Demo data':'Local file')
  text('#dataset',name)
  $('#error').hidden=true
  change()
}
async function sample(){
  const id=++version
  try{
    const response=await fetch('samples/store.ndjson')
    if(!response.ok)throw Error('Sample could not load. Import local data to continue.')
    const data=audit(parse(await response.text()))
    if(id===version)install(data,'Storefront · Synthetic event stream',true)
  }catch(e){if(id===version){text('#error',e.message);$('#error').hidden=false}}
}
async function load(file){
  if(!file)return
  const id=++version
  try{
    if(!/\.(ndjson|json|jsonl|csv)$/i.test(file.name))throw Error('Choose CSV, JSON or NDJSON.')
    if(file.size>6*1024*1024)throw Error('Choose a file up to 6 MiB.')
    const raw=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
    const data=audit(parse(raw,/\.csv$/i.test(file.name)?'csv':'json'))
    if(id!==version||!$('#importer').open)return
    install(data,file.name,false)
    $('#importer').close()
  }catch(e){if(id===version){text('#loadError',e.message);$('#loadError').hidden=false}}
}
function save(suffix,type,content){
  const a=document.createElement('a')
  a.download='MetricFlow-'+s.device+suffix
  a.href=URL.createObjectURL(new Blob([content],{type:type+';charset=utf-8'}))
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
$('#export').onclick=()=>save('-audit.html','text/html',report(s))
$('#csv').onclick=()=>save('-issues.csv','text/csv',issueCSV(s))
$('#device').onchange=change
$('#help').onclick=()=>$('#guide').showModal()
$('#open').onclick=()=>{$('#loadError').hidden=true;$('#importer').showModal()}
$('#area').onclick=()=>$('#file').click()
$('#file').onchange=e=>{load(e.target.files[0]);e.target.value=''}
$('#area').ondragover=e=>{e.preventDefault();$('#area').classList.add('active')}
$('#area').ondragleave=()=>$('#area').classList.remove('active')
$('#area').ondrop=e=>{e.preventDefault();$('#area').classList.remove('active');load(e.dataTransfer.files[0])}
$('#restore').onclick=()=>{$('#importer').close();sample()}
$('#why').onclick=()=>jump('excluded')
$('#flags').onclick=()=>jump('flagged')
$('#q').oninput=()=>{page=0;render()}
$('#prev').onclick=()=>{page--;render()}
$('#next').onclick=()=>{page++;render()}
$('#tabs').querySelectorAll('button').forEach(b=>b.onclick=()=>jump(b.dataset.mode,null,false))
$('#csv').disabled=true
sample()

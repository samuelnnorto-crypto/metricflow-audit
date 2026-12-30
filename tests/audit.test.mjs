import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {stages,parse,audit,summarize} from '../audit.js'
import {issueCSV,report} from '../report.js'
const fixture=name=>readFileSync(new URL('../samples/'+name,import.meta.url),'utf8')
const seed=parse(fixture('store.ndjson'))
const base=audit(seed),s=summarize(base)
function path(){
  return stages.map((event_name,i)=>({event_id:'secret-e'+i,session_id:'secret-s',event_name,
    timestamp:'2026-01-01T10:0'+i+':30Z',device:'mobile',...(i===3?{transaction_id:'secret-order',value:39,currency:'EUR'}:{})}))
}
function check(rows){
  return summarize(audit(parse(JSON.stringify(rows))))
}
test('sample counts reconcile raw events, flags and a strict funnel',()=>{
  assert.deepEqual(s.counts,[240,168,107,46])
  assert.equal(s.events.length,609)
  assert.equal(s.flagged.length,48)
  assert.equal(s.purchases.length,82)
  assert.equal(s.missing.length,36)
  assert.equal(s.conversion,'19.2%')
})
test('CSV and NDJSON fixtures agree field by field',()=>{
  assert.deepEqual(parse(fixture('store.csv'),'csv'),seed)
})
test('device segments partition the example funnel',()=>{
  const mobile=summarize(base,'mobile'),desktop=summarize(base,'desktop'),tablet=summarize(base,'tablet')
  assert.deepEqual(mobile.counts,[132,89,52,16])
  assert.deepEqual(s.counts,mobile.counts.map((x,i)=>x+desktop.counts[i]+tablet.counts[i]))
})
test('input order does not determine valid chronology',()=>{
  const rows=path().reverse()
  rows[0].timestamp='2026-01-01T18:03:30+08:00'
  assert.deepEqual(check(rows).counts,[1,1,1,1])
})
test('same-time steps cannot advance, a later retry can',()=>{
  const rows=path()
  rows[3].timestamp=rows[2].timestamp
  assert.equal(check(rows).missing.length,1)
  rows.push({...path()[3],event_id:'later',transaction_id:'different-order'})
  assert.deepEqual(check(rows).counts,[1,1,1,1])
})
test('duplicates keep a single row, conflicts exclude all variants',()=>{
  const rows=path()
  rows.push({...rows[3]})
  assert.equal(check(rows).counts[3],1)
  rows.at(-1).value=20
  const r=check(rows)
  assert.equal(r.counts[3],0)
  assert.equal(r.flagged.filter(e=>e.issues.includes('conflict')).length,2)
})
test('distinct IDs with the same order cannot count twice across devices',()=>{
  const a=path(),b=path().map(e=>({...e,device:'desktop',event_id:e.event_id+'b',session_id:'other'}))
  const r=audit(parse(JSON.stringify([...a,...b])))
  for(const device of ['all','mobile','desktop'])assert.equal(summarize(r,device).counts[3],0)
  assert.equal(summarize(r,'mobile').errors[0].key,'transaction')
})
test('mixed device sessions and incomplete identities are flagged',()=>{
  const rows=path()
  rows[0].device='tablet'
  assert.equal(check(rows).flagged.length,4)
  rows[0].session_id=''
  assert.ok(check(rows).events[0].issues.includes('identity'))
})
test('calendar dates, zones and purchase fields are validated',()=>{
  for(const bad of ['2026-02-29T12:00:00Z','2026-04-31T12:00:00Z','2026-01-01T10:01:00','2026-01-01T10:00:00+14:30']){
    const r=path();r[3].timestamp=bad
    assert.ok(check(r).events[3].issues.includes('time'))
  }
  for(const bad of [{value:-99},{value:''},{currency:'FAKE'},{transaction_id:null}]){
    const r=path();Object.assign(r[3],bad)
    assert.ok(check(r).events[3].issues.includes('value'))
  }
})
test('zero denominator gives no percentage and repeats cannot inflate results',()=>{
  assert.equal(check([path()[3]]).conversion,'—')
  const rows=path()
  rows.push({...rows[0],event_id:'again'})
  assert.deepEqual(check(rows).counts,[1,1,1,1])
  assert.equal(check(rows).errors[0].key,'repeat')
})
test('aggregate downloads do not expose event IDs or session content',()=>{
  const rows=path()
  rows.push({...rows[0],event_name:'<script>secret()</script>'})
  const r=check(rows)
  for(const body of [report(r),issueCSV(r)]){
    assert.ok(!body.includes('secret'))
    assert.ok(!body.includes('<script>'))
  }
  assert.ok(issueCSV(r).includes('Unknown event'))
})
test('invalid input is rejected rather than reported as clean',()=>{
  for(const text of ['','{error','[]','[null]','[{"a":1}]','[{"event_name":"b"},42]'])assert.throws(()=>parse(text))
  assert.throws(()=>parse('event_name,event_name\na,b','csv'))
})

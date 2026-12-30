import {writeFile} from 'node:fs/promises'
import {stages} from '../audit.js'
import {exportCSV} from '../csv.js'
const rows=[]
const pad=n=>String(n).padStart(3,'0')
const split={mobile:[132,89,52,29],desktop:[84,64,45,32],tablet:[24,15,10,7]}
let n=0
for(const [device,counts] of Object.entries(split)){
  for(let i=1;i<=counts[0];i++){
    const id=++n
    for(let k=0;k<4;k++){
      if(i>counts[k])break
      const e={
        event_id:`e${pad(id)}-${k}`,session_id:'s-'+pad(id),
        timestamp:new Date(Date.UTC(2026,4,18,0,5*id,22*k)).toISOString(),
        event_name:stages[k],device,value:'',currency:'',transaction_id:''
      }
      if(k===3)Object.assign(e,{value:19+(i*3)%85,currency:'USD',transaction_id:'tx-'+pad(id)})
      rows.push(e)
    }
  }
}
const pick=(n,k=3)=>rows.find(r=>r.event_id===`e${pad(n)}-${k}`)
for(const id of [1,4,11,14,23,134,138,150,219])rows.push({...pick(id)})
for(const id of [2,9,16,24,137,153])pick(id).currency=''
for(const id of [12,17,140])pick(id).value=-20
for(const id of [5,25,146,218])pick(id).timestamp='2026-05-35T10:30:00Z'
for(const id of [6,22,149])rows.push({...pick(id),value:450})
for(const id of [8,155])rows.push({...pick(id),event_id:'retry-'+id})
for(const id of [3,19,145,221])pick(id).timestamp=pick(id,1).timestamp
for(const id of [7,49,69,113,150,190,210,236])rows.push({...pick(id,0),event_id:'reload-'+id})
for(const id of [48,78,109,188])rows.push({...pick(id,0),event_id:'action-'+id,event_name:'cta_tap'})
// Different from capture order. The analyzer must use UTC timestamps.
rows.sort((a,b)=>b.timestamp.localeCompare(a.timestamp))
const cols=Object.keys(rows[0])
await writeFile(new URL('store.ndjson',import.meta.url),rows.map(r=>JSON.stringify(r)).join('\n')+'\n')
await writeFile(new URL('store.csv',import.meta.url),exportCSV([cols,...rows.map(r=>cols.map(k=>r[k]))]))

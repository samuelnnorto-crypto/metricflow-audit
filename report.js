import {rate,rules,labels,devices} from './audit.js'
import {exportCSV} from './csv.js'

// No event or session IDs and no fields copied from a user-controlled filename.
export function issueCSV(s){
  return exportCSV([['source_record','rule','description','advances_funnel'],
    ...s.flagged.flatMap(e=>e.issues.map(key=>[e.row,rules[key][0],rules[key][1],'no']))])
}
export function report(s){
  const device=devices.includes(s.device)?s.device:'all'
  const tr=(a,b,c)=>`<tr><td>${a}</td><td>${b}</td><td>${c}</td></tr>`
  const line=s.counts.map((n,i)=>tr(labels[i],n,rate(n,s.counts[0]))).join('')
  const issues=s.errors.map(item=>tr(rules[item.key][0],item.count,rules[item.key][1])).join('')
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>MetricFlow | Checkout audit</title>
<style>
body{margin:4vw auto;padding:0 18px;max-width:790px;color:#20213a;font:15px/1.55 system-ui,sans-serif}
header{border-bottom:2px solid #6b50cb;color:#6441cd;font-weight:700;display:flex;justify-content:space-between}
h1{font-size:31px;letter-spacing:-1px;line-height:1.2}h2{margin:26px 0 8px;font-size:19px}
strong{color:#5536b1}table{width:100%;border-collapse:collapse;text-align:left;font-size:14px}
tr{break-inside:avoid}th,td{border-bottom:1px solid #dedee8;padding:9px 10px;vertical-align:top}
th{background:#f1eff9}td:nth-child(2){font-weight:650}footer{font-size:13px;color:#595872;margin-top:20px}
@media print{body{font-size:12px;margin:0}table,footer{font-size:11px}td,th{padding:6px}h2{margin-top:16px}}
@media(max-width:480px){td,th{padding:6px 3px;font-size:12px}}
</style></head><body>
<header><span>MetricFlow</span><span>Device · ${device}</span></header>
<h1>Checkout tracking audit</h1>
<p>Across ${s.events.length} records, <strong>${s.flagged.length} rows</strong> were flagged. Of ${s.purchases.length} recorded purchase events, ${s.missing.length} did not advance a session through the final step.</p>
<p>${s.counts[3]} of ${s.counts[0]} sessions with a valid product view completed the ordered funnel. <strong>View-to-purchase rate &nbsp; ${s.conversion}</strong></p>
<h2>Ordered funnel</h2><table><thead><tr><th>Step</th><th>Sessions</th><th>Share of views</th></tr></thead><tbody>${line}</tbody></table>
<h2>Checks by rule</h2><table><thead><tr><th>Rule</th><th>Rows</th><th>Treatment</th></tr></thead><tbody>${issues||tr('No flags',0,'No issues detected by the configured rules.')}</tbody></table>
<footer>One session can advance once per step, with strictly increasing timestamps. Event and order IDs are checked before filtering devices. A row can trigger several rules. Counts describe event data quality, not confirmed sales. This local report excludes source identifiers and payloads.</footer>
</body></html>`
}

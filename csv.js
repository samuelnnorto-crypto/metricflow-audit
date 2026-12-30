// A deliberately small comma-delimited reader supporting RFC 4180 quoting and UTF-8 BOM.
export function readCSV(text,limit=10000) {
  const rows=[]
  let cell='',row=[],quoted=false,after=false
  const push=()=>{row.push(cell);cell='';after=false}
  const end=()=>{
    push()
    if(row.length>1||row[0].trim())rows.push(row)
    if(rows.length>limit+1)throw Error('Too many CSV records.')
    row=[]
  }
  text=text.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n')
  for(let i=0;i<text.length;i++){
    const c=text[i]
    if(quoted){
      if(c==='"'&&text[i+1]==='"'){cell+='"';i++}
      else if(c==='"'){quoted=false;after=true}
      else cell+=c
    }else if(c===',')push()
    else if(c==='\n')end()
    else if(c==='"'&&!cell&&!after)quoted=true
    else if(c==='"'||after)throw Error('Unexpected characters in a quoted CSV field.')
    else cell+=c
    if(row.length>128||cell.length>4096)throw Error('CSV field or column limit exceeded.')
  }
  if(quoted)throw Error('Unclosed CSV quote.')
  if(cell||row.length||after)end()
  if(rows.length<2)throw Error('Expected a CSV header and data.')
  const keys=rows.shift().map(s=>s.trim().toLowerCase())
  if(new Set(keys).size!==keys.length||keys.includes(''))throw Error('Check for blank or duplicate column names.')
  return rows.map((r,i)=>{
    if(r.length!==keys.length)throw Error('Wrong field count in CSV record '+(i+2)+'.')
    return Object.fromEntries(keys.map((k,j)=>[k,r[j].trim()]))
  })
}
export function exportCSV(rows) {
  function quote(value) {
    let s=String(value??'')
    if(typeof value==='string'&&/^[\s\u0000-\u001f]*[=+\-@]/.test(s))s="'"+s
    return '"'+s.replaceAll('"','""')+'"'
  }
  return '\ufeff'+rows.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n'
}

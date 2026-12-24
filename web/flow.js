'use strict'
// Render the compiler's own views. No second evaluator lives in this UI.
function elem(tag,text,cls){
  const e=document.createElement(tag)
  if(text!==undefined)e.textContent=text
  if(cls)e.className=cls
  return e
}
function hideSets(){
  $('setTools').hidden=!!game||loading||!song||tab!=='Source'||!$('setRows').childElementCount
}
function renderSets(){
  const expr=/^([ \t]*pattern[ \t]+(backbeat|chosen)[ \t]*=[ \t]*A[ \t]+)(union|diff|intersect)([ \t]+B[ \t]*(?:#.*)?)$/m
  const m=expr.exec(source.value)
  if(!m)return
  const rows=['A','B',m[2]].map(id=>{
    const symbol=song.views.Symbols.split('\n').find(x=>x.startsWith(id+'  · pattern'))
    const mask=symbol?.match(/mask (\d+) /)
    const literal=new RegExp('^[ \\t]*pattern[ \\t]+'+id+'[ \\t]*=[ \\t]*\\{[0-9, \\t]*\\}[ \\t]*(?:#.*)?$','m').exec(source.value)
    return {id,mask:mask?+mask[1]:null,literal}
  })
  if(rows.some((r,i)=>r.mask===null||i<2&&!r.literal))return
  function edit(start,length,value){
    source.setRangeText(value,start,start+length,'end')
    changed=true;compile()
  }
  $('setOp').value=m[3]
  $('setOp').onchange=e=>edit(m.index+m[1].length,m[3].length,e.target.value)
  $('setValue').textContent=T('遮罩 ','Mask ')+rows[2].mask.toString(2).padStart(8,'0')+' = '+rows[2].mask
  for(const {id,mask,literal} of rows){
    const row=elem('div')
    row.append(elem('b',literal?id:'='))
    for(let i=0;i<8;i++){
      const cell=elem(literal?'button':'span',i+1)
      const on=!!(mask&(1<<i))
      cell.classList.toggle('on',on)
      if(literal){
        cell.setAttribute('aria-pressed',on)
        cell.setAttribute('aria-label',id+' '+(i+1))
        cell.onclick=()=>{
          const a=literal[0].indexOf('{')+1,b=literal[0].indexOf('}')
          const next=[1,2,3,4,5,6,7,8].filter(n=>(mask^(1<<i))&(1<<(n-1)))
          edit(literal.index+a,b-a,next.join(','))
        }
      }
      row.append(cell)
    }
    $('setRows').append(row)
  }
}
function drawTree(view,meta,body){
  const nodes=[],stack=[]
  for(const line of view.split('\n')){
    const match=/^( *)(.*?) +· L(\d+)$/.exec(line)
    if(!match)continue
    const depth=match[1].length/2
    const node={name:match[2],line:+match[3],children:[]}
    if(depth&&stack[depth-1])stack[depth-1].children.push(node)
    stack[depth]=node
    nodes.push(node)
  }
  const picker=elem('select')
  picker.setAttribute('aria-label',T('選擇語法樹根','Select subtree'))
  const choices=nodes.filter((n,i)=>!i||n.children.length)
  choices.forEach((n,i)=>picker.add(new Option('L'+n.line+'   '+n.name.slice(0,50),i)))
  // In the discount examples, start on the expression that explains precedence.
  // The nodes still come from the current AST, including after an edit.
  const targetLine=({compose:6,roster:6,setlab:4,invoice:2}[currentExample]||2)
  const expr=['fixed','runtime'].includes(currentExample)?choices.findIndex(n=>n.line===1&&n.name==='/'):-1
  picker.value=String(expr>=0?expr:Math.max(0,choices.findIndex(n=>n.line===targetLine)))
  meta.append(picker)
  picker.onchange=()=>{
    const node=choices[+picker.value]
    body.replaceChildren()
    if(!node)return
    body.append(elem('div','L'+node.line+'    '+source.value.split('\n')[node.line-1].trim(),'origin'))
    let left=80
    function branch(n,depth){
      const li=elem('li')
      li.append(elem('span',n.name))
      left--
      if(n.children.length){
        const ul=elem('ul')
        for(const child of n.children){
          if(depth>=14||left<1){ul.append(elem('li','…'));break}
          ul.append(branch(child,depth+1))
        }
        li.append(ul)
      }
      return li
    }
    const tree=elem('ul',undefined,'tree')
    tree.append(branch(node,0))
    body.append(tree)
    body.scrollTo(0,0)
  }
  picker.onchange()
}
function unitCount(n,word){
  return n+' '+word+(n===1?'':'s')
}
function pipeline(i){
  const names=[T('原始碼','Source'),'Tokens','AST',T('符號','Symbols'),'TAC',T('最佳化','Optimize'),'C17',T('執行','Run')]
  const hints=[
    T('編譯的起點是你剛剛編輯的文字。','The compiler starts with the text you edited.'),
    T('掃描器認出名稱、數字與符號，保留行號。','The lexer finds names, numbers and signs. Each token keeps its line number.'),
    T('選節點展開子樹，從葉節點向上讀。','Read the tree from the bottom up. The lower operation runs first.'),
    T('檢查名稱、參數與集合，集合在這裡算成遮罩。','The symbol table lists names and types. The checker verifies each call and builds the set masks.'),
    T('每次呼叫展開為獨立指令，a 是參數，f 是回傳值。','Three-address code (TAC) breaks a call into short steps. Here a holds the input and f holds the result.'),
    T('先傳播及折疊常數，移除不可達指令，再刪除無人讀取的賦值。read 仍保留。','Calculate known values, skip unreachable code and remove unused copies. Keep input and any operation that could fail.'),
    T('行末註解指回原始碼。可匯出完整 C。','Comments point back to source lines. Export the complete C program from the studio.'),
    portable?T('離線 VM 執行最佳化後的指令。','The offline VM executes optimized instructions. The C file is available for export.'):T('GCC 編譯 C，再執行產生的程式。','GCC compiles C. The resulting program produces the output and timed events.')]
  if(song.views.Symbols.includes('for index (read-only)')){
    hints[3]=T('for 索引只在迴圈內有效，不能賦值或讀入。','A for index is read-only and local to its loop body.')
    hints[4]=T('先儲存兩個端點，再用比較和跳躍指令跑完包含上界的範圍。','Save both bounds once. Compare and branch before incrementing, so the last value never overflows.')
  }
  const body=$('flowBody'),meta=$('flowMeta'),route=$('route'),v=song.views
  route.replaceChildren();body.replaceChildren();meta.replaceChildren()
  body.scrollTo(0,0)
  names.forEach((n,j)=>{
    const b=elem('button',n)
    b.setAttribute('aria-current',j===i?'step':'false')
    b.onclick=()=>pipeline(j)
    route.append(b)
  })
  $('flowHint').textContent=hints[i]
  $('prevStep').disabled=i===0;$('nextStep').disabled=i===7
  $('prevStep').onclick=()=>pipeline(i-1);$('nextStep').onclick=()=>pipeline(i+1)
  const count=k=>v[k]?v[k].split('\n').length:0
  const counts=[count('TAC'),count('Propagated'),count('Folded')]
  meta.append(elem('strong',['BeatScript','Lexer · '+unitCount(count('Tokens'),'token'),
    'Parser · Abstract syntax tree','Checker · '+unitCount(count('Symbols'),'symbol'),
    unitCount(counts[0],'instruction'),'Instructions   '+counts.join(' → '),
    'C17  /  '+unitCount(count('C'),'line'),portable?'Browser VM':'Native GCC'][i]))
  if(i===2)drawTree(v.AST,meta,body)
  else if(i===1){
    let prev,row
    for(const line of v.Tokens.split('\n')){
      const l=line.split(' ')[0]
      if(prev!==l){row=elem('div',undefined,'tokenRow');row.append(elem('b',l));body.append(row);prev=l}
      const tag=elem('span',line.slice(l.length+3).trim())
      row.append(tag)
    }
  }else if(i===5){
    const pair=elem('div',undefined,'pair')
    for(const [k,other] of [['TAC','Propagated'],['Propagated','Folded'],['Folded','Propagated']]){
      const col=elem('div'),freq=new Map()
      col.append(elem('small',{TAC:'RAW',Propagated:'AFTER FOLDING',Folded:'OPTIMIZED'}[k]))
      for(const x of v[other].split('\n'))freq.set(x,(freq.get(x)||0)+1)
      for(const x of v[k].split('\n')){
        col.append(elem('div',x,(freq.get(x)||0)>0?'same':'diff'))
        freq.set(x,(freq.get(x)||0)-1)
      }
      pair.append(col)
    }
    body.append(pair)
  }else if(i===7){
    body.append(elem('small','OUTPUT'),elem('pre',v.Output||'—'))
    if(song.events.length)body.append(elem('small',unitCount(song.events.length,'note').toUpperCase()),elem('pre',v.Chart))
  }else{
    const contents=i===0?source.value.split('\n').map((l,j)=>'L'+(j+1)+'   '+l).join('\n'):v[stages[i]]
    body.append(elem('pre',contents||'—'))
  }
}
window.addEventListener('DOMContentLoaded',()=>{
  $('flowOpen').onclick=()=>{pipeline(currentExample==='fixed'?1:currentExample==='runtime'?5:2);$('flow').showModal()}
})

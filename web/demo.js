'use strict'
// Demo uses the same editor, compiler and player. Only draft storage is separate.
function draftNow(){
  return {id:currentExample,src:source.value,inputs:$('inputs').value,changed,
    dirty:!song&&$('state').className==='dirty'}
}
function sceneNumber(i){
 if(i>=mainCount)return 'Q'+(i-mainCount+1)
 const n=chapters.findIndex(c=>c.slice(2).includes(tourSteps[i]))
 const part=chapters[n].indexOf(tourSteps[i])-2
 return (n+1)+(chapters[n].length>3?'abc'[part]:'')
}
function syncTour(){
  const on=!!tourDraft
  $('tour').hidden=!on
  $('example').hidden=on
  $('demo').textContent=on?T('退出','Exit'):'Demo'
  $('demo').setAttribute('aria-pressed',String(on))
  const opts=Array.from($('example').options)
  $('scene').replaceChildren(...tourSteps.map((id,i)=>
    new Option(sceneNumber(i)+'  ·  '+opts.find(o=>o.value===id).textContent,i)))
  $('scene').value=String(tourIndex)
  renderRail(on)
}
function stepTo(i){
  if(game||loading||!tourDraft||!tourSteps[i])return
  if(tourSteps[tourIndex]===currentExample&&tourSteps.includes(currentExample)&&!$('tour').hidden)tourEdits.set(currentExample,draftNow())
  tourIndex=i
  syncTour()
  $('example').value=tourSteps[i]
  return loadExample(tourEdits.get(tourSteps[i]))
}
function enterDemo(){
  tourDraft={...draftNow(),pack:$('pack').value}
  $('pack').value='raw'
  tourEdits.clear()
  tourIndex=-1
  stepTo(0)
}
$('demo').onclick=()=>{
  if(!tourDraft)return enterDemo()
  const back=tourDraft
  tourDraft=null
  tourEdits.clear()
  syncTour()
  $('pack').value=back.pack
  $('example').value=back.id
  loadExample(back)
}
$('scene').onchange=e=>stepTo(+e.target.value)
$('backStep').onclick=()=>stepTo(tourIndex-1)
$('forwardStep').onclick=()=>stepTo(tourIndex+1)

// Sample inputs are separate from the two live rounds. Execute the same
// score rule through the browser compiler without scheduling any audio.
function showRuleCases(){
  const view=$('scoreCases')
  view.replaceChildren()
  try{
    const rows=[[200,8,6],[480,8,2],[480,8,0]].map(input=>{
      const result=runScoreRule(library.examples.ending,input)
      if(result.prints.length!==1||!resultSounds.includes(result.prints[0]))throw Error()
      return [Math.trunc(input[0]/input[1]),input[2],result.prints[0]]
    })
    const table=elem('table')
    const head=elem('tr')
    for(const name of [T('測試分數','Test score'),T('漏拍數','Misses'),T('程式輸出','Rule output')]){
      const cell=elem('th',name)
      cell.scope='col'
      head.append(cell)
    }
    table.append(head)
    for(const values of rows){
      const row=elem('tr')
      for(const v of values)row.append(elem('td',String(v)))
      table.append(row)
    }
    view.append(elem('b',T('結算程式測試 · 每例 8 音','Ending rule tests · 8 notes each')),table)
  }catch(e){
    view.append(elem('b',T('結算測試失敗','Score rule test failed')))
  }
}
function showChartProof(){
  const grid=$('beatGrid'),bits=$('bits')
  if(currentExample==='setlab'){
    if(song.beats!==8)return
    const accents=song.events.filter(n=>n.key==='K')
    for(let i=0;i<8;i++){
      const cell=elem('span',i+1,'beatSlot')
      cell.classList.toggle('lit',accents.some(n=>n.beat===i))
      grid.append(cell)
    }
    if(tourDraft)$('hint').textContent=T('D 每拍都有。黃色列選出加 K 的拍。同拍兩音之間沒有 wait。','D plays every beat. Yellow marks where K joins D. Two hits before a wait share one beat.')
    bits.textContent='K  ·  '+(accents.map(n=>n.ms).join(' / ')||'—')+' ms'
  }else{
    const last=song.events.at(-1)
    if(currentExample==='groove'&&renderArrayKeys(grid)){
      const demoText=source.value.replace(/let a = \[[12,]+\]/,'let a = []')===library.examples.groove.replace(/let a = \[[12,]+\]/,'let a = []')
      $('hint').textContent=demoText?T('rim(1) 讓 wait gap 等一拍。點上方按鍵會改寫陣列並重新編譯。','In rim(1), gap is one beat. Tap a key above the chart to edit the array and recompile.'):
        T('點按鍵改寫陣列並重編。選「追蹤行號」查看末音。','Edit a key to recompile. Open Trace and select Last note.')
    }else grid.append(elem('b',T('最後一音','LAST NOTE'),'finalTag'))
    bits.textContent=last.ms+' ms   ·   '+last.key+'   ·   '+last.sound+'   ·   L'+last.line
  }
}
$('proof').onclick=()=>{
  if(!song)return
  const v=song.views,body=$('proofBody')
  body.replaceChildren()
  $('routeLabel').textContent=portable?'BEATSCRIPT   /   BROWSER VM':'BEATSCRIPT   /   C17   /   GCC'
  const label=$('example').selectedOptions[0].textContent
  const input=$('inputs').value.trim()
  const suffix=(input?'   /   '+T('輸入','INPUT')+' '+input.slice(0,20)+(input.length>20?'…':''):'')
  $('routeLabel').textContent+='   /   '+(changed?T('已修改','EDITED'):label)+suffix
  const size=k=>v[k]?v[k].split('\n').length:0
  $('proofTitle').textContent='TAC    '+size('TAC')+' → '+size('Propagated')+' → '+size('Folded')
  const pair=elem('div',undefined,'pair')
  for(const [k,caption] of [['TAC','RAW'],['Propagated','AFTER FOLDING'],['Folded','OPTIMIZED']]){
    const col=elem('section')
    col.append(elem('small',caption),elem('pre',v[k]||'—'))
    pair.append(col)
  }
  const code=v.C.split('/* Runtime */')[0].split('\n').filter(l=>/\/\* L\d+ \*\//.test(l))
  body.append(pair,elem('small',T('產生的 C17 程式片段','GENERATED C17  /  EXCERPT')),elem('pre',code.slice(-6).join('\n')||'—'))
  if(!portable&&song.nativeRecords){
    body.append(elem('small','NATIVE STDOUT  /  GCC'),elem('pre',song.nativeRecords.join('\n')))
  }else{
    body.append(elem('small','BROWSER VM  /  OUTPUT'),elem('pre',v.Output||'—'))
  }
  // Highlight actual tokens from the latest compiler and output listings.
  if(currentExample==='runtime'){
    const show=(node,re)=>{
      const parts=node.textContent.split(re)
      if(parts.length>1)node.replaceChildren(...parts.map((val,i)=>i%2?elem('mark',val):document.createTextNode(val)))
    }
    const blocks=body.querySelectorAll(':scope > pre')
    const original=blocks[0].textContent
    const factor=original.match(/\* \(([0-9]+LL)\)/)
    if(factor){
      const at=factor.index+3
      blocks[0].replaceChildren(original.slice(0,at),elem('mark',factor[1]),original.slice(at+factor[1].length))
    }
    if(!portable&&song.nativeRecords)show(blocks[1],/^(P 0 -?\d+)$/gm)
    else show(blocks[1],/^(-?\d+)$/gm)
  }
  $('evidence').showModal()
  body.scrollTop=0
}

function renderRail(on){
 const rail=$('rail')
 rail.hidden=!on
 rail.replaceChildren()
 if(!on)return
 const id=tourSteps[tourIndex]
 chapters.forEach(([zh,en,...ids],i)=>{
   if([0,4,5].includes(i))rail.append(elem('small',i===0?T('語言','LANGUAGE'):i===4?T('編譯器','COMPILER'):T('音樂','MUSIC')))
   const btn=elem('button','')
   btn.append(elem('span',String(i+1).padStart(2,'0')),document.createTextNode(T(zh,en)))
   btn.onclick=()=>stepTo(tourSteps.indexOf(ids[0]))
   rail.append(btn)
   if(!ids.includes(id))return
   btn.setAttribute('aria-current','step')
   if(ids.length===1)return
   for(const sub of ids){
     const idx=tourSteps.indexOf(sub)
     const link=elem('button',$('scene').options[idx].textContent,'substep')
     link.onclick=()=>stepTo(idx)
     if(id===sub)link.setAttribute('aria-current','true')
     rail.append(link)
   }
 })
}

// Expose direct literal edits only while the displayed events still match the array.
function renderArrayKeys(grid){
 const m=/^([ \t]*let[ \t]+a[ \t]*=[ \t]*\[)([ \t]*[12](?:[ \t]*,[ \t]*[12]){7}[ \t]*)\][ \t]*(?:#.*)?$/m.exec(source.value)
 if(!m||song.events.length!==8)return false
 const cells=[...m[2].matchAll(/[12]/g)]
 if(!song.events.every((e,i)=>e.beat===i&&e.key===(cells[i][0]==='1'?'D':'K')))return false
 for(const [i,entry] of cells.entries()){
   const digit=entry[0],at=m.index+m[1].length+entry.index
   const btn=elem('button',song.events[i].key,'noteEdit')
   btn.dataset.keyName=song.events[i].key
   btn.title='a['+i+']   '+digit+' → '+(3-Number(digit))
   btn.setAttribute('aria-label',btn.title)
   btn.onclick=async()=>{
     if(loading||game||source.value[at]!==digit)return
     source.setRangeText(String(3-Number(digit)),at,at+1,'select')
     changed=true
     await compile()
     if(song)traceLine(source.value.slice(0,at).split('\n').length)
   }
   grid.append(btn)
 }
 return true
}

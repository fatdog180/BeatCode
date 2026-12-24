'use strict'
const $=id=>document.getElementById(id)
const source=$('source'),editor=$('editor'), play=$('play'),auto=$('auto'), build=$('compile')
let library,song,game,context,master,tab='Source',activeLine=0,loading=false,mute=false,changed=false
const portable=typeof embedded!=='undefined'
const decoded=new Map(), takes=new Map()
function bufferFor(name){return takes.get(name)||decoded.get(name)}
let ringing=null
function silenceTail(){
  if(!ringing)return
  for(const s of ringing.sources)s.stop()
  ringing.bus.disconnect()
  ringing=null
}
const stages=['Source','Tokens','AST','Symbols','TAC','Folded','C','Chart','Output']
const labels=()=>[T("原始碼","Source"),'Tokens','AST',T("符號","Symbols"),'TAC',T("最佳化","Optimized"),'C',T("譜面","Chart"),T("輸出","Output")]
stages.forEach((id,i)=>{
  const b=document.createElement('button')
  b.textContent=labels()[i];b.dataset.tab=id;b.title=id
  b.onclick=()=>select(id)
  $('tabs').append(b)
})
function select(id){
  tab=id
  $('listing').hidden=id==='Source'
  $('listing').textContent=song?.views[id]||T("此階段尚無輸出","No output at this stage")
  $('listing').scrollTop=0
  source.hidden=id!=='Source'
  for(const b of $('tabs').children){
    b.classList.toggle('active',b.dataset.tab===id)
    b.disabled=id!=='Source'&&!song
  }
  hideSets()
  if($('scoreCases').childElementCount)$('scoreCases').hidden=tab!=='Source'||!!game||loading||!song||!$('result').hidden
  if(tab==='Source') sync()
}
function sync(){
  $('paint').scrollTop=source.scrollTop
  $('paint').scrollLeft=source.scrollLeft
  $('lines').scrollTop=source.scrollTop
  const h=parseFloat(getComputedStyle(source).lineHeight)
  $('highlight').style.cssText=activeLine?'display:block;height:'+h+'px;top:'+(13+h*(activeLine-1)-source.scrollTop)+'px':''
}
function traceLine(line){
  activeLine=line
  if(line&&tab==='Source'){
    const h=parseFloat(getComputedStyle(source).lineHeight)
    const y=(line-1)*h+13
    if(y<source.scrollTop||y+h>source.scrollTop+source.clientHeight)
      source.scrollTop=Math.max(0,y-source.clientHeight*.45)
  }
  sync()
}
function paint(){
  const src=source.value, painter=$('paint')
  $('lines').textContent=src.split('\n').map((_,i)=>i+1).join('\n')+'\n '
  painter.replaceChildren()
  const re=/#.*|"[^"\n]*"|\b(?:let|if|else|while|for|to|len|repeat|track|play|print|hit|wait|tempo|read|fn|return|union|intersect|diff|pattern|in)\b|\b\d+\b/g
  let end=0
  for(const m of src.matchAll(re)){
    const val=m[0]
    const tag=document.createElement(val[0]==='#'?'i':val[0]==='"'?'span':/^\d/.test(val)?'em':'b')
    tag.textContent=val
    painter.append(src.slice(end,m.index),tag)
    end=m.index+val.length
  }
  painter.append(src.slice(end)+'\n ')
  sync()
}
function controls(){
  // The set chart needs the full loop on a projector. A user-added read restores the input.
  document.querySelector('.workshop').classList.toggle('setChart',!!tourDraft&&currentExample==='setlab'&&!/\bread\b/.test(source.value))
  const locked=!!game||loading
  play.disabled=auto.disabled=locked||!song?.events.length
  $('export').disabled=locked||!song
  $('flowOpen').disabled=$('inspect').disabled=locked||!song
  $('openBank').disabled=locked||!library||!!tourDraft
  $('locale').disabled=$('demo').disabled=locked||!library
  $('scene').disabled=locked
  for(const b of $('rail').querySelectorAll('button'))b.disabled=locked
  $('scene').disabled=locked
  $('rail').querySelectorAll('button').forEach(b=>b.disabled=locked)
  $('backStep').disabled=locked||tourIndex===0
  $('forwardStep').disabled=locked||tourIndex===mainCount-1||tourIndex===tourSteps.length-1
  $('proof').disabled=locked||!song
  hideSets()
  $('inputs').readOnly=source.readOnly=locked
  $('experiment').disabled=$('toGame').disabled=locked
  $('scoreCases').hidden=locked||tab!=='Source'||!song||!$('scoreCases').childElementCount||!$('result').hidden
  $('beats').hidden=locked||!song?.events.length||!$('beatGrid').childElementCount||!$('result').hidden
  $('pack').disabled=$('example').disabled=build.disabled=locked
  $('stop').hidden=!game
  play.hidden=auto.hidden=!!game
  $('hud').hidden=!game
  $('idle').hidden=!!game||!$('result').hidden
}
function reset(message=T("尚未編譯","Ready to compile")){
  $('console').hidden=true
  $('hint').textContent=T("請重新編譯，以更新輸出與譜面。","Compile to refresh the output and chart.")
  $('setRows').replaceChildren()
  $('output').classList.remove('arrayRows')
  $('beatGrid').replaceChildren()
  $('scoreCases').hidden=true
  $('scoreCases').replaceChildren()
  $('bits').textContent=''
  silenceTail();song=null
  $('result').hidden=true
  $('state').className='dirty';$('state').textContent=message
  $('log').textContent=T("編輯後請重新編譯","Edited. Compile again to run.")
  $('ready').textContent=message
  for(let id of ['bpm','notes','duration']) $(id).textContent='—'
  $('progress').style.width='0%'
  $('event').textContent=T("等待譜面","Waiting for chart")
  traceLine(0);select('Source');paint();controls()
}
$('inputs').oninput=()=>reset()
source.oninput=()=>{changed=true;reset()}
source.onscroll=sync
new ResizeObserver(sync).observe(editor)
source.onkeydown=e=>{
  if(e.key==='Tab'&&!source.readOnly){
    e.preventDefault();source.setRangeText('    ',source.selectionStart,source.selectionEnd,'end');source.oninput()
  }
}
async function compileText(source,inputs=''){
  if(portable)return BeatPortable.compile(source,library.sounds,embedded.runtime,inputs)
  const response=await fetch('/compile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({source,inputs})})
  const data=await response.json()
  if(!response.ok)throw data
  return data
}
$('checkDevice').onclick=async()=>{
  if(!library)return
  const report=$('checkReport'),button=$('checkDevice')
  button.disabled=true
  report.textContent=(portable?T("瀏覽器 VM","Browser VM"):T("本機 GCC","Native GCC"))+T("　檢查中…"," \u00b7 Checking\u2026")
  try{
    ensureAudio()
    const begin=performance.now()
    const input=library.examples.exam
    const a=await compileText(input)
    if(a.events.length!==2||a.events[1].ms!==500||!hasDrumScore(a)||
       !a.cSource.includes('int main(void)'))throw Error(T("編譯或譜面不一致","Compiler or chart mismatch"))
    for(const [raw,expected] of [['460 8 3','sad'],['480 8 2','bigdon'],['800 8 0','fullcombo']]){
      const choice=await compileText(library.examples.ending,raw)
      const live=runScoreRule(library.examples.ending,raw.split(' ').map(Number))
      if(choice.prints.join()!==expected||live.prints.join()!==expected)throw Error('Score rule mismatch')
    }
    const arr=await compileText(library.examples.arrays,'9')
    if(arr.prints.join(',')!=='3,3,3,9,7')throw Error('Array output mismatch')
    const general=await compileText(library.examples.gcd,'48 18')
    const rhythm=await compileText(library.examples.accents)
    if(general.prints.join(',')!=='6,3'||general.events.length||
       rhythm.events.length!==11||rhythm.prints.join(',')!=='1,4,7')throw Error(T("一般運算或集合結果不符","Unexpected GCD or chart"))
    const bill=await compileText(library.examples.invoice,'3 30 40 50')
    const set=await compileText(library.examples.setlab.replace('A union B','A intersect B'))
    if(bill.prints.join('/')!=='Discount/108'||!hasDrumScore(set)||set.events.length!==9||set.prints.join('')!=='4')
      throw Error('Function or set mismatch')
    const elapsed=Math.round(performance.now()-begin)
    let rejected=false
    try{await compileText(library.examples.broken)}
    catch(e){rejected=e.line===5&&e.stage==='Checker'}
    if(!rejected)throw Error(T("錯誤定位不符","Wrong error location"))
    const buffers=await Promise.all(library.assets.map(instrument))
    if(buffers.some(x=>!x.length))throw Error(T("空白音檔","Empty sound file"))
    report.textContent='✓ '+(portable?'VM':'GCC')+T(" 通過 · 編譯用時 "," passed \u00b7 Test time ")+elapsed+T(" ms\nGCD、陣列與集合、函式、鼓聲與結算、L5 錯誤、"," ms\nGCD, arrays, sets, functions, drum samples, score rules and diagnostics passed. ")+buffers.length+T(" 個音效代號解碼正常。請用「雙鍵試音」實聽並試按 D、K。"," sound IDs decoded. Select D/K sound check and try both keys.")
  }catch(e){report.textContent='✕ '+(e.error||e.message||T("請檢查啟動器","Check the launcher"))}
  finally{button.disabled=false}
}
async function compile(){
  if(loading||game||!library)return
  loading=true;reset(T("編譯中…","Compiling\u2026"))
  $('log').textContent=portable?'BeatScript → TAC → VM + C17':'BeatScript → TAC → C17 → GCC'
  try{
    const data=await compileText(source.value,$('inputs').value)
    song=data;select('Source')
    $('state').className='';$('state').textContent=portable?T("✓　編譯成功　·　VM","\u2713 Built \u00b7 VM"):T("✓　編譯成功　·　GCC","\u2713 Built \u00b7 GCC")
    $('log').textContent=T("輸出　","Output   ")+(song.prints.join('  /  ')||'—')
    $('bpm').textContent=song.bpm;$('notes').textContent=song.events.length
    $('duration').textContent=+song.duration.toFixed(2)
    $('event').textContent='READY　·　'+song.beats+T(" 拍"," beats")

    $('ready').textContent=T("準備演奏","Ready to play")
    showResults()
  }catch(err){
    $('state').className='error'
    $('state').textContent=err.stage==='Runtime'
      ?T("✕　執行時錯誤","\u2715 Runtime error")
      :T("✕　編譯失敗","\u2715 Build failed")
    $('log').textContent=err.error||(portable?err.message:T("無法連接本機編譯器，請檢查啟動視窗","Cannot reach the local compiler. Check the launcher."))
    $('ready').textContent=T("修正程式","Check your code")
    traceLine(err.line||0)
    $('console').hidden=false
    $('consoleTitle').textContent=err.stage||'Error'
    $('output').classList.add('compact')
    $('output').textContent=$('log').textContent
    $('lesson').textContent=currentExample==='bounds'?T('長度 3 的合法索引只有 0、1、2。','Length 3 allows indices 0, 1 and 2. Try 2.'):T('修正行號對應的程式，再執行。','Check the highlighted line and run again.')
    $('compare').textContent=''
    $('proof').hidden=$('toGame').hidden=true
    $('experiment').hidden=!demos()[currentExample]?.[1]
  }finally{loading=false;controls()}
}
build.onclick=compile
let currentExample='average'
let tourDraft=null, tourIndex=0
const chapters=[
 ['運算','Input & math','basics'],
 ['控制流程','Control flow','compare','loops'],
 ['函式與陣列','Functions & arrays','functions','arrays','bounds'],
 ['集合','Sets','sets'],
 ['編譯流程','Compilation','broken','fixed','runtime'],
 ['節奏編程','Music from data','setlab','groove'],
 ['現場演奏','Live performance','ritual']
]
const tourSteps=chapters.flatMap(c=>c.slice(2))
const mainCount=tourSteps.length
tourSteps.push('trap','invoice')
const tourEdits=new Map()
const demos=()=>({
  basics:['7','-7',T('# 表示註解。let 宣告變數，read 讀入，print 輸出。第 6 行更新 x。','A # starts a comment. Use let to declare x, read to get input and print to show a result.'),1],
  compare:['5','3',T('比較產生 1 或 0。切換輸入，讓程式走另一條路。','Each comparison returns 1 or 0. Change the input to take the other branch.'),1],
  loops:['3','0',T('依序觀察倒數、累加與倍增。','Count down to zero, sum 1 through n, then double a value n times.'),1],
  functions:['5','9',T('第一個 print 組合 one、add 和 twice，第二個印出原本的 x。','The first print combines one, add and twice. The second prints the original x.'),1],
  arrays:['9','-1',T('前兩行是長度與原本的中間值。最後三行才是改過的陣列。','The first two lines show the length and the old middle value. The last three show the updated array.'),1],
  sets:['','',T('切換聯集、交集、差集。','Choose union, intersect or diff. The loop prints each member once.'),1],
  bounds:['2','3',T('改用索引 3 觸發越界，再恢復 2。','Try index 3, then restore 2. Only indices 0, 1 and 2 are valid.'),1],
  groove:['','',T('點按譜面上方的鍵以改寫陣列並重新編譯，1 打 D，2 打 K。','Tap a key above the chart to edit the array and recompile. 1 plays D and 2 plays K.'),1],

  festival:['','',T('D 敲鼓面、K 敲鼓邊。試著替換最後的連打。','D strikes the center, K taps the rim. Change the final roll.'),3],
  band:['','',T('在音效庫替換 take1 到 take4，組成自己的樂團。','Replace take1 through take4 in the sound library to form your own band.'),3],
  fixed:['','',T('價格固定。開啟編譯流程，從詞法單元一路看到最後一行指令。','The price is fixed. Open Pipeline to follow the call from tokens to the final instruction.'),2],
  runtime:['120','109',T('read 的值到執行時才知道。切換 120 和 109。','The argument arrives at run time. Try 120 and 109, then open Build details.'),4],
  invoice:['3 30 40 50','2 40 59',T('滿 100 打九折。試著輸入 2 40 60，再按編譯。','The first number counts the prices. At 100 or more, discount returns 90% of the total. Try 2 40 60.'),14],
  trap:['2','0',T('第 3 行的值沒人用，但除法可能失敗。輸入 0，再改回 2。','Line 3 can fail even though its result is unused. Try 0, then return to 2.'),3],
  compose:['5','9',T('先算內層 add，再算 twice。原本的 x 還是多少？','Evaluate add first, then twice. The second line shows the original x.'),6],
  roster:['','',T('for 逐一檢查第 1 到 8 班，包含第 8 班。交集是哪一班？','The for loop checks shifts 1 through 8, including 8. Which shift can both people work?'),6],
  ritual:['','',T('按演奏才計分。即使漏拍，鼓聲仍照譜播放。自動演奏不評分。','Press Play to score your taps. The drum pattern keeps playing even if you miss. Auto play has no score.'),1],
  ending:['700 8 1','200 8 6',T('依序輸入總分、音符數、漏拍數。與手打結算共用這份程式。','Enter points, note count and misses. The player runs this program after a manual drum performance.'),7],
  setlab:['','', T('點 A、B 的拍號或換運算，再播放。每拍有咚，集合選中的拍加咔。','Edit A or B and change the operation. D plays don on every beat. K adds ka on selected beats.'),4],
  average:['90 80 70','59 60 60',T("平均分數採整數除法。試著讓平均剛好等於 60，預測程式會走哪一邊。","The average uses integer division. Can you make the average exactly 60 and predict the branch?"),8],
  checkout:['3 30 40 50','2 40 59',T("先輸入件數，再輸入每件價格，均為非負整數。滿 100 打九折，捨去小數。","Enter a count followed by whole prices. A total of 100 or more gets a 10% discount. Drop the fraction."),13],
  gcd:['48 18','17 13',T("輸入兩個正整數。第一行是最大公因數，第二行是求餘數的次數。","Enter two positive integers. The first line gives the GCD and the second counts iterations."),9],
  fib:['10','7',T("從 F(0) = 0、F(1) = 1 開始。請輸入 0 到 45，下一項也要能放進 int32。","F(0) is 0 and F(1) is 1. Use 0 through 45 because the loop computes one extra term."),11],
  shift:['4 5 7','1 2 3',T("每個數字是一個班次。用 in 查詢當班集合，再用同一個運算挑選重拍。","Each input is a shift. The same membership test can select a beat."),6],
  branch:['','',T("把 items 從 3 改為 4。比較 TAC 和最佳化，找出被移除的分支。","Change items from 3 to 4. Compare the instructions before and after optimization."),4],
  accents:['','',T("點金色的 4，再點 5。觀察遮罩和 K 聲部，然後自動演奏。","Turn off 4 and turn on 5. Watch the mask change, then try Auto play."),10]
})
function showResults(){
  renderSets()
  if(tourDraft && currentExample==='ritual' && hasDrumScore(song))showRuleCases()
  const demo=demos()[currentExample]
  $('hint').textContent=changed?T("自訂程式已編譯。點一行原始碼，再按「追蹤行號」。","Compiled. Select a line and open Trace, or explore Pipeline."):
    demo?.[2]||T("按 D、K 跟拍，或試試自動演奏。","Press D and K in time or try Auto play.")
  if(!song.events.length){
    $('console').hidden=false
    $('proof').hidden=!['fixed','runtime','invoice','compose','roster','trap','ending'].includes(currentExample)&&!tourDraft
    $('toGame').hidden=!!tourDraft
    $('output').classList.toggle('compact',song.prints.length>4)
    $('output').scrollTop=0
    $('consoleTitle').textContent=changed?T("執行結果","Result"):$('songTitle').textContent
    $('output').textContent=song.prints.length?song.views.Output:T("執行完成，沒有 print 輸出","Finished without print output")
    // Right-hand annotations explain output lines without changing stdout.
    const captions={
      basics:['x + 2 × 3','(x + 2) × 3','(x − 1) / 3','−7 / 3'],
      compare:['x == 5','x != 5','x < 5','x <= 5','x > 5','x >= 5','if / else'],
      arrays:['length · len(a)','before · a[1]','after · a[0]','after · a[1]','after · a[2]'],
      loops:['while  /  left','for  /  sum','repeat  /  power'],
      functions:['twice(add(x, one()))','x'],
    }
    const labels=captions[currentExample]
    if(!changed&&english&&labels?.length===song.prints.length){
      const rows=song.prints.map((v,i)=>{
        const row=elem('span',v,'valueRow')
        row.dataset.label=labels[i]
        return row
      })
      $('output').replaceChildren(...rows.flatMap((row,i)=>i?['\n',row]:[row]))
    }
    $('output').classList.toggle('arrayRows',currentExample==='arrays'&&!changed&&english&&song.prints.length===5)
    $('lesson').textContent=changed?T("輸出來自這次執行的 print，左側分頁可查看各編譯階段。","This run shows the values printed by your program. Explore the compiler tabs on the left."):$('hint').textContent
    if(currentExample==='sets'&&$('setRows').childElementCount)$('lesson').textContent=T('黃色列是運算結果。in 逐拍查詢集合。','Yellow marks the result. The loop uses “in” to check each beat.')
    $('hint').textContent=T("輸入整數後按 Ctrl + Enter 或點「編譯執行」。點任一行後選「追蹤行號」。","Press Ctrl + Enter to run. Select a line and open Trace to inspect it.")
    const size=k=>song.views[k]?song.views[k].split('\n').length:0
    $('compare').textContent=english?'TAC   '+unitCount(size('TAC'),'instruction')+'  →  optimized   '+unitCount(size('Folded'),'instruction'):
      'TAC　'+size('TAC')+' 條　→　最佳化後 '+size('Folded')+' 條'
    $('experiment').hidden=changed||!demo?.[1]
    return
  }
  const match=source.value.match(/^[ \t]*pattern\s+backbeat\s*=\s*\{([0-9, \t]*)\}/m)
  if(!match||song.beats!==8){
    if(['groove','setlab','ritual'].includes(currentExample))showChartProof()
    return
  }
  const members=match[1].split(',').map(x=>+x).filter(Boolean)
  const bits=members.reduce((a,b)=>a|(1<<(b-1)),0)
  for(let i=1;i<=8;i++){
    const btn=document.createElement('button')
    btn.textContent=i
    btn.setAttribute('aria-pressed',String(members.includes(i)))
    btn.setAttribute('aria-label',T("backbeat 第 ","Beat ")+i+T(" 拍"," beats"))
    btn.onclick=()=>{
      const next=members.includes(i)?members.filter(x=>x!==i):members.concat(i).sort((a,b)=>a-b)
      const pos=match.index+match[0].indexOf('{')+1
      source.setRangeText(next.join(','),pos,pos+match[1].length,'end')
      changed=true;compile()
    }
    $('beatGrid').append(btn)
  }
  $('bits').textContent='backbeat   '+bits.toString(2).padStart(8,'0')+'  =  '+bits+'     K  ·  '+song.events.filter(e=>e.key==='K').map(e=>e.beat+1).join('  ')
}
$('experiment').onclick=()=>{
  const [a,b]=demos()[currentExample]
  $('inputs').value=$('inputs').value===a?b:a
  compile()
}
$('toGame').onclick=()=>{$('example').value='accents';loadExample()}
function tracePath(number,focus=null){
  const lines=source.value.split('\n')
  const line=Math.min(lines.length,Math.max(1,Math.trunc(number)||1))
  $('lineInfo').scrollTop=0
  $('lineNumber').value=line
  traceLine(line)
  const view=$('lineInfo')
  view.replaceChildren()
  function entry(name,rows){
    if(!rows.length)return
    const title=document.createElement('small'),data=document.createElement('pre')
    title.textContent=name
    data.textContent=rows.join('\n')
    view.append(title,data)
  }
  const matching=song.events.filter(e=>e.line===line||e.call===line)
  entry('SOURCE',['L'+line+'   '+lines[line-1]])
  entry('AST',song.views.AST.split('\n').filter(x=>x.endsWith('· L'+line)))
  for(const k of ['Symbols','TAC','Propagated','Folded','C']){
    const rows=song.views[k].split('\n').filter(x=>k==='C'?x.endsWith('/* L'+line+' */'):
      k==='Symbols'?x.endsWith('· L'+line):x.startsWith('L'+String(line).padStart(2,'0')+'   '))
    if(k==='Folded'&&!rows.length&&song.views.TAC.split('\n').some(x=>x.startsWith('L'+String(line).padStart(2,'0')+'   ')))
      rows.push(T("這一行已被最佳化移除","Removed during optimization"))
    entry(k==='Folded'?'OPTIMIZED':k,rows)
  }
  const rows=matching.map(e=>e.ms+' ms   '+e.key+'   '+e.sound+'   L'+e.line+(e.call?' ← L'+e.call:''))
  entry('CHART  /  '+matching.length,rows)
  // A track may run several times. Highlight the actual selected event, even
  // when two calls share a source line. Keep the full listing copyable.
  const pos=matching.indexOf(focus)
  if(pos>=0){
    const chart=view.lastElementChild
    chart.replaceChildren()
    rows.forEach((row,i)=>{
      if(i)chart.append('\n')
      if(i===pos)chart.append(elem('mark',row))
      else chart.append(row)
    })
  }
}
$('inspect').onclick=()=>{
  const n=source.value.slice(0,source.selectionStart).split('\n').length
  $('lineNumber').max=source.value.split('\n').length
  $('firstNote').hidden=$('lastNote').hidden=!song.events.length
  select('Source')
  $('path').showModal()
  tracePath(source.selectionStart===0&&!changed?(demos()[currentExample]?.[3]||song.events.at(-1)?.line||1):n)
}
$('lineNumber').onchange=e=>tracePath(+e.target.value)
$('firstNote').onclick=()=>tracePath(song.events[0].line,song.events[0])
$('lastNote').onclick=()=>{
  tracePath(song.events.at(-1).line,song.events.at(-1))
  // A track can emit several notes from one line. Keep the last event visible.
  const view=$('lineInfo')
  view.scrollTop=view.scrollHeight
}
$('path').onclose=()=>traceLine(0)
function loadExample(restored=null){
  const picker=$('example')
  if(changed&&!tourDraft&&!restored&&!confirm(T("載入範例會取代目前的修改。確定繼續？","Replace your current edits with the selected example?"))){
    picker.value=currentExample;return
  }
  currentExample=picker.value
  if(!restored&&['band','festival'].includes(currentExample))$('pack').value='raw'
  source.value=restored?.src??library.examples[currentExample]
  $('inputs').value=restored?.inputs??demos()[currentExample]?.[0]??''
  source.setSelectionRange(0,0)
  source.scrollTop=source.scrollLeft=0
  changed=restored?.changed??false
  $('songTitle').textContent=picker.selectedOptions[0].textContent
  if(restored?.dirty)reset()
  else return compile()
}
$('example').onchange=()=>loadExample()

async function instrument(name){
  if(library.slots.includes(name)&&takes.has(name))return takes.get(name)
  if(library.slots.includes(name))throw Error(name+T(' 尚未匯入，請開啟音效庫。',' is empty. Import a sample in the sound library.'))
  if(!decoded.has(name)){
    let response=await fetch(portable?embedded.wav[name]:'/audio/'+name+'.wav')
    if(!response.ok)throw Error(name)
    decoded.set(name,await context.decodeAudioData(await response.arrayBuffer()))
  }
  return decoded.get(name)
}
function ensureAudio(){
  if(!context){
    context=new AudioContext({latencyHint:'interactive'})
    master=context.createGain();master.connect(context.destination)
  }
}
async function start(isAuto){
  if(!song?.events.length||game||loading)return
  silenceTail();loading=true;$('result').hidden=true;controls()
  try{
    ensureAudio()
    await context.resume()
    master.gain.value=mute?0:.72
    const judged=!isAuto && hasDrumScore(song)
    const events=await prepare(song)
    // A missing cue must never prevent the eight notes from playing.
    if(judged) await Promise.allSettled(resultSounds.map(instrument))
    let now=context.currentTime
    const start=now+2.1, score=new PerformanceScore(song.events,Math.min(200,Math.max(-200,Number($('offset').value)||0)))
    const bus=context.createGain();bus.gain.value=.68;bus.connect(master)
    const sources=schedule(context,bus,events,start)
    game={start,score,judged,auto:isAuto,bus,sources,time:-2100,index:0,lead:1550,flash:0}
    sparks=[]
    traceLine(0);source.scrollTop=0
    $('grade').textContent='';$('event').textContent=isAuto?T("AUTO　自動演奏","AUTO   Playing"):T("LIVE　準備跟拍","LIVE   Ready")
    $('progress').style.width='0%'
    if(innerWidth<=740)$('stage').scrollIntoView({block:'center'})
  }catch(e){
    $('log').textContent=T("音訊載入失敗 · ","Audio failed \u00b7 ")+e.message
  }finally{loading=false;controls()}
}
function finish(completed){
  if(!game)return
  const {score,bus,auto,sources,judged}=game
  ringing={sources,bus}
  if(!completed)silenceTail()
  else {
    const tail=ringing
    setTimeout(()=>{if(ringing===tail)silenceTail()},12400)
  }
  game=null
  document.querySelectorAll('[data-key]').forEach(b=>b.classList.remove('down'))
  if(completed){
    clearDecision()
    $('result').hidden=false
    $('endMode').textContent=auto?T("AUTO PLAY　/　示範完成","AUTO   /   Complete"):T("LIVE　/　演奏完成","LIVE   /   Complete")
    $('rank').textContent=auto?'✦':score.accuracy>=95?'S':score.accuracy>=85?'A':score.accuracy>=70?'B':'C'
    $('summon').textContent=T("演奏完成","Track complete")
    $('accuracy').textContent=auto?T("自動演奏 · 不列入計分","Auto play \u00b7 Unranked"):score.accuracy.toFixed(2)+'%　 ·　'+score.best+' COMBO'
    if(auto){
      const last=song.events.at(-1)
      $('totals').textContent=[T('末音','Last note'),last.key,last.ms+' ms',last.sound].join(' · ')
    }else{
      $('totals').textContent=Object.entries(score.totals).map(([k,v])=>k+' '+v).join('　')
    }
    $('progress').style.width='100%'
    if(judged)void judgePerformance(score,ringing)
  }else{
    $('event').textContent=T("已停止，可重新演奏","Stopped. Ready for another run.")
    $('progress').style.width='0%';traceLine(0)
  }
  controls()
}
$('dismiss').onclick=()=>{silenceTail();$('result').hidden=true;controls()}
$('stop').onclick=()=>finish(false)
play.onclick=()=>start(false)
auto.onclick=()=>start(true)
function stamp(n){
  if(!n)return
  $('grade').textContent=game.auto?'✦':n.result
  $('grade').style.color=({Perfect:'#a23b00',Good:'#006889',Miss:'#b02022'})[n.result]
  game.flash=game.time
  if(n.result!=='Miss')sparks.push({key:n.key,start:performance.now()/1000})
}
function press(key,repeat){
  if(!game||game.auto||repeat)return
  stamp(game.score.press(key,(context.currentTime-game.start)*1000,repeat))
  document.querySelector('[data-key="'+key+'"]').classList.add('down')
}
function release(key){
  if(!game)return
  game.score.release(key);document.querySelector('[data-key="'+key+'"]').classList.remove('down')
}
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'){finish(false);silenceTail()}
  if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!document.querySelector('dialog[open]')){e.preventDefault();compile()}
  if(game&&['KeyD','KeyK'].includes(e.code)){e.preventDefault();press(e.code[3],e.repeat)}
})
window.addEventListener('keyup',e=>{if(['KeyD','KeyK'].includes(e.code))release(e.code[3])})
window.addEventListener('blur',()=>{release('D');release('K')})
document.addEventListener('visibilitychange',()=>{if(document.hidden){finish(false);silenceTail()}})
for(const b of document.querySelectorAll('[data-key]')){
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);press(b.dataset.key)}
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>release(b.dataset.key)
}
$('mute').onclick=()=>{
  mute=!mute;$('mute').textContent=mute?T("♩　已靜音","\u2669 Muted"):T("♫　音效開","\u266b Sound")
  if(master)master.gain.value=mute?0:.72
}
$('guide').onclick=()=>{finish(false);silenceTail();$('help').showModal()}
for(const b of document.querySelectorAll('.close'))b.onclick=()=>b.closest('dialog').close()
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()
$('export').onclick=()=>{
  const links=$('links')
  links.replaceChildren()
  let {views,cSource,...data}=song
  const csv=['ms,key,sound,line,call',...song.events.map(n=>[n.ms,n.key,n.sound,n.line,n.call].join(','))].join('\r\n')
  for(const [filename,contents] of Object.entries({'track.beat':source.value,'inputs.txt':$('inputs').value,'score.c':cSource,'chart.csv':csv,'chart.json':JSON.stringify(data,null,2),'compiler.txt':Object.values(views).join('\n\n')})){
    const b=document.createElement('button');b.textContent='↓　'+filename
    b.onclick=()=>{
      const a=document.createElement('a');a.download=filename;a.href=URL.createObjectURL(new Blob([contents]))
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
    }
    links.append(b)
  }
  if(song.events.length){
    const wav=document.createElement('button')
    wav.textContent='↓　performance.wav'
    wav.onclick=async()=>{
      wav.disabled=true
      try{
        ensureAudio()
        const file=new Blob([await mixdown(song)],{type:'audio/wav'})
        const a=document.createElement('a')
        a.href=URL.createObjectURL(file);a.download='performance.wav';a.click()
        setTimeout(()=>URL.revokeObjectURL(a.href),3000)
      }catch(err){wav.textContent=T("匯出失敗 · ","Export failed \u00b7 ")+err.message}
      finally{wav.disabled=false}
    }
    links.prepend(wav)
  }
  $('downloads').showModal()
}
function animate(ms){
  if(game){
    const g=game
    g.time=(context.currentTime-g.start)*1000
    for(const n of g.score.tick(g.time,g.auto))stamp(n)
    while(g.index<song.events.length&&song.events[g.index].ms<=g.time){
      let n=song.events[g.index++]
      traceLine(n.line)
      $('event').textContent='L'+n.line+(n.call?' ← '+n.call:'')+'  ·  '+n.sound+'  ·  '+(Math.floor(n.beat/4)+1)+'.'+(n.beat%4+1)
    }
    $('grade').style.opacity=Math.min(1,Math.max(0,1-(g.time-g.flash)/380))
    $('score').textContent=g.auto?'AUTO':String(g.score.points).padStart(6,'0')
    $('combo').textContent=g.auto?'♫':g.score.combo+' COMBO'
    $('progress').style.width=Math.max(0,Math.min(100,g.time/(song.duration*10)))+'%'
    if(g.time>=Math.max(song.duration*1000,song.events.at(-1).ms+860))finish(true)
  }
  if($('console').hidden)drawScene(ms/1000,game)
  requestAnimationFrame(animate)
}
requestAnimationFrame(animate)
loading=true;controls()
const boot=portable?Promise.resolve(embedded.lib):fetch('/library').then(r=>r.json())
function cue(){
  $('cueInfo').textContent=T("手打鼓譜時，總分除以音符數並取整數。未滿 60 播放重試音效。60 以上依是否漏拍播放通關或全連段音效。自動演奏不計分。","After manual play, divide points by note count and drop the fraction. Below 60 gives a retry cue. At 60 or above, zero misses earns a full combo. Otherwise you hear a clear cue. Auto play skips scoring.")+
    (portable?T(" 單檔版在瀏覽器編譯並執行折疊後的 TAC，也能匯出 C。GCC 實機示範請用啟動器。"," The offline compiler runs optimized instructions in a VM and exports C. Use the native launcher to run GCC."):'')
}
$('locale').onclick=()=>{
  const old=tab,valid=!!song,failed=$('state').className==='error'
  english=!english
  localize()
  syncTour()
  cue()
  if(mute)$('mute').textContent=T('♩ 已靜音','♩ Muted')
  $('checkReport').textContent=T('驗證函式、集合、分支、錯誤與音效。','Check functions, sets, branches, diagnostics and audio.')
  $('songTitle').textContent=$('example').selectedOptions[0].textContent
  Array.from($('tabs').children).forEach((b,i)=>b.textContent=labels()[i])
  if(valid||failed)compile().then(()=>{if(song)select(old)})
  else reset()
}
window.addEventListener('DOMContentLoaded',()=>boot.then(data=>{
  loading=false;library=data
  cue()
  if(location.hash==='#festival'){
    $('example').value='festival';loadExample()
  }else if(location.hash==='#demo'){$('example').value='average';source.value=library.examples.average;$('inputs').value=demos().average[0];enterDemo()}else loadExample()
}).catch(()=>reset(T("請使用啟動器開啟","Open with the native launcher"))))

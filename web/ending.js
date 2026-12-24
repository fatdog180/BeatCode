'use strict'
// A chart determines the notes. Only completed, manually played drum charts
// pass a real performance to the second BeatScript program.
const resultSounds = ['sad','bigdon','fullcombo']
function hasDrumScore(chart){
  return chart.events.length>0 && chart.events.every(n =>
    (n.key==='D' && n.sound==='don') || (n.key==='K' && n.sound==='ka'))
}
function resultTitle(id){
  if(id==='sad')return T('再試一次','Try again')
  if(id==='fullcombo')return T('全連段','Full combo')
  return T('通關','Clear')
}
function clearDecision(){
  delete $('result').dataset.reward
  $('result').classList.remove('judged')
  $('decision').hidden=true
  $('branch').replaceChildren()
  $('ruleData').textContent=''
}
// Both players use the existing browser compiler for low-latency feedback.
// Play still uses the current chart build (GCC or VM). The rule is a separate
// program with ordinary read and print instructions and no chart events.
function runScoreRule(sourceText,inputs){
  return BeatPortable.compile(sourceText,library.sounds,'',inputs.join(' '))
}
async function judgePerformance(score,tail){
  const sourceText=library.examples.ending
  const inputs=[score.points,score.notes.length,score.totals.Miss]
  const active=()=>ringing===tail && !$('result').hidden
  $('result').classList.add('judged')
  $('summon').textContent=T('計算成績中…','Checking score…')
  $('rank').textContent=score.accuracy.toFixed(2)+'%'
  $('accuracy').textContent=score.best+T(' 連段',' COMBO')
  try{
    const output=runScoreRule(sourceText,inputs)
    if(!active())return
    const id=output.prints[0]
    if(output.prints.length!==1 || !resultSounds.includes(id))throw Error('Unexpected score output')
    const code=sourceText.trim().split('\n')
    const start=code.findIndex(line=>line.startsWith('let score'))
    const body=code.slice(start)
    $('ruleData').textContent='BeatScript / VM   '+T('總分','points')+' '+inputs[0]+'   '+T('音符','notes')+' '+inputs[1]+'   '+T('漏拍','misses')+' '+inputs[2]
    const rows=body.map(line=>{
      const selected=line.includes('print "'+id+'"')
      const el=document.createElement(selected?'mark':'span')
      el.textContent=line
      return el
    })
    $('branch').replaceChildren(...rows)
    $('decision').hidden=false
    $('result').dataset.reward=id
    $('summon').textContent=resultTitle(id)
    $('event').textContent=T('總分','Points')+' '+inputs[0]+' / '+inputs[1]+T(' 音符',' notes')+'   ·   '+T('整數分數','score')+' '+Math.trunc(score.accuracy)+'   ·   '+id
    // These sounds are preloaded at Play. Route through the same bus as the
    // chart so mute, Escape, dismiss, replay and scene changes all stop it.
    if(!mute){
      try {
        const buffer=await instrument(id)
        if(!active()||mute)return
        if(!bufferFor(id)||!buffer)throw Error('Missing result sample')
        tail.sources.push(...schedule(context,tail.bus,[{t:0,sample:id,volume:id==='sad'?1.18:.89}],context.currentTime+.045))
      } catch(error) {
        if(active())$('event').textContent=T('結算音檔無法播放','Result audio unavailable')+' · '+id
      }
    }
  }catch(error){
    if(!active())return
    $('summon').textContent=T('已完成演奏','Track complete')
    $('event').textContent=T('結算程式執行失敗','Score rule failed')+' · '+(error.error||error.message||'')
  }
}

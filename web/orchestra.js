// Sound Studio. All replacements live in this tab until explicitly saved.
;(()=>{
const bank=$('bank')
const groups=[
 ['鼓組','Drums','don ka bigdon roll drum desk clap'],
 ['音效','Effects','keys swing strike pop'],
 ['結算','Results','sad fullcombo'],
 ['自錄','My takes','take1 take2 take3 take4']
]
const labels={
 don:'鼓面|Center',ka:'鼓邊|Rim',bigdon:'大鼓|Big drum',roll:'連打|Drum roll',
 keys:'鍵盤|Keys',swing:'揮拍|Swing',strike:'全倒|Strike',pop:'泡泡|Pop',
 drum:'鼓|Drum',desk:'敲桌|Desk',clap:'拍手|Clap',
 sad:'再試一次|Try again',fullcombo:'全連段|Full combo'
}
function title(id){
  if(importedNames.has(id))return importedNames.get(id).replace(/\.[^.]+$/,'')
  if(library.slots.includes(id)&&!takes.has(id))return T('空槽','Empty')
  if(takes.has(id))return T('自訂音效','My take')
  if(id.startsWith('take'))return T('錄音槽 ','Slot ')+id.slice(-1)
  const name=labels[id].split('|')
  return english?name.at(-1):name[0]
}
let grid=[['don',null,'don',null,'roll',null,'bigdon',null],[null,'ka',null,'ka',null,'clap',null,'desk']]
let bpm=120,group=0,id='don',epoch=0,session=0,rec=null,timer,stream,busy=false,nodes=[]
const button=(label,action)=>{const b=document.createElement('button');b.textContent=label;b.onclick=action;return b}
function status(msg){$('bandStatus').textContent=msg}
function stopAudio(){
  if(musicPreview){musicPreview.disconnect();musicPreview=null;$('playMusic').textContent=T('▶ 試播','▶ Listen')}
  epoch++;for(const n of nodes)n.stop();nodes=[]}
function lock(value){
  busy=value
  for(const b of bank.querySelectorAll('button,input,select'))if(b.id!=='exitBank')b.disabled=value
  $('revert').disabled=value||!takes.has(id)
  syncMusic()
}
function draw(buffer){
  const canvas=$('wave'),c=canvas.getContext('2d'),a=buffer.getChannelData(0)
  c.clearRect(0,0,720,100)
  const gradient=c.createLinearGradient(0,0,720,0)
  gradient.addColorStop(0,'#075a89');gradient.addColorStop(.6,'#157c9a');gradient.addColorStop(1,'#b53022')
  c.fillStyle=gradient
  for(let x=0;x<240;x++){
    let peak=0
    for(let i=Math.floor(x*a.length/240);i<(x+1)*a.length/240;i++)peak=Math.max(peak,Math.abs(a[i]))
    const h=Math.min(49,1+peak*62)
    c.fillRect(x*3,50-h,2,2*h)
  }
  $('len').textContent=buffer.duration.toFixed(2)+' s'
}
function renderPads(){
  $('sections').replaceChildren(...groups.map(([zh,en,ids],i)=>{
    const b=button(T(zh,en),()=>{group=i;pick(ids.split(' ')[0],false)})
    b.setAttribute('aria-pressed',i===group);return b
  }))
  const scroll=group===slotGroup?$('pads').scrollTop:0
  $('pads').classList.toggle('slotPads',group===slotGroup)
  $('pads').replaceChildren(...groups[group][2].split(' ').map(key=>{
    const b=button('',()=>pick(key,true)),label=document.createElement('span'),code=document.createElement('code')
    b.title=importedNames.get(key)||title(key);b.dataset.voice=key;b.setAttribute('aria-pressed',key===id)
    label.textContent=title(key);code.textContent=key+(takes.has(key)?' •':'')
    b.append(label,code);return b
  }))
  $('pads').scrollTop=scroll
  $('soundName').textContent=title(id);$('soundName').title=importedNames.get(id)||''
  $('origin').textContent=takes.has(id)?T('自訂音效','Your take'):T('原創合成','Synth')
  if(library.slots.includes(id)&&!takes.has(id))$('origin').textContent=T('待匯入','Empty')
  $('command').textContent='hit D '+id
  $('revert').disabled=!takes.has(id)
  $('makeSampler').disabled=busy||!library.slots.some(k=>takes.has(k))
  $('takeCount').textContent=takes.size+T(' 個替換',' custom')
}
async function audioOn(){
  ensureAudio();master.gain.value=mute?0:.72
  if(mute)status(T('目前已靜音，請回主畫面開啟音效。','Muted. Enable sound in the main window.'))
  await context.resume()
}
async function pick(key,hear){
  stopAudio();id=key;renderPads()
  const ticket=epoch
  if(hear&&document.activeElement===document.body)bank.querySelector('[data-voice="'+key+'"]').focus({preventScroll:true})
  $('len').textContent='…'
  if(library.slots.includes(key)&&!takes.has(key)){
    $('wave').getContext('2d').clearRect(0,0,720,100);$('len').textContent='—'
    status(T('這個槽還沒有聲音。匯入音檔或錄音後即可試聽。','Empty slot. Import a clip or record a take first.'));return
  }
  try{
    ensureAudio()
    if(hear)await audioOn()
    await instrument(key)
    if(ticket!==epoch||!bank.open)return
    const buf=bufferFor(key)
    draw(buf)
    if(hear)nodes=schedule(context,master,[{sample:key,t:0,volume:.72}],context.currentTime)
  }catch{status(T('讀取失敗，請改用本機音檔。','Unable to play. Try a local clip.'))}
}
function renderGrid(){
  const g=$('sequencer')
  g.replaceChildren()
  for(const n of ['♪',1,2,3,4,5,6,7,8]){
    const tag=document.createElement('small');tag.textContent=n;g.append(tag)
  }
  grid.forEach((row,k)=>{
    const lane='DK'[k],tag=document.createElement('strong');tag.textContent=lane;g.append(tag)
    row.forEach((key,i)=>{
      const cell=button(key||'·',()=>{
        row[i]=key===id?null:id;renderGrid()
        if(row[i])pick(id,true)
      })
      cell.dataset.step=lane+(i+1)
      cell.title=key||''
      if(key&&key.length>5)cell.classList.add('wideKey')
      cell.setAttribute('aria-label',lane+' '+(i+1)+' '+(key||T('空拍','Rest')))
      if(key)cell.classList.add('lane'+lane)
      g.append(cell)
    })
  })
}
function sequence(){
  if(!$('bandTempo').reportValidity())return
  bpm=Number($('bandTempo').value)
  if(!grid.flat().some(Boolean)){status(T('請先放入音效。','Place a sound first.'));return}
  const lines=['# Sound Studio','tempo '+bpm],events=[]
  for(let i=0;i<8;i++){
    grid.forEach((row,k)=>{
      if(!row[i])return
      lines.push('hit '+'DK'[k]+' '+row[i])
      events.push({sample:row[i],t:i*60/bpm,volume:.72})
    })
    lines.push('wait 1')
  }
  return {src:lines.join('\n'),events}
}
async function previewGrid(){
  stopAudio()
  const seq=sequence(),ticket=epoch
  if(!seq)return
  try{
    await audioOn()
    await readyMusic()
    await Promise.all([...new Set(seq.events.map(e=>e.sample))].map(instrument))
    if(epoch===ticket)nodes=schedule(context,master,addBacking(seq.events,480/bpm),context.currentTime+.04)
  }catch(e){status(e.message||T('預聽失敗。','Preview failed.'))}
}
function loadEditor(src,inputs,pack,example){
  currentExample=example;$('example').value=example
  $('songTitle').textContent=$('example').selectedOptions[0].textContent
  source.value=src;source.setSelectionRange(0,0);source.scrollTop=source.scrollLeft=0
  $('inputs').value=inputs;$('pack').value=pack;changed=true
  bank.close();reset()
}
function useGrid(){
  const seq=sequence()
  if(!seq||changed&&!confirm(T('用八拍草稿取代編輯器的修改？','Replace your edits with the eight beats?')))return
  loadEditor(seq.src,'','raw','band');compile()
}
// Offline imports are staged so a bad file never erases a previous take.
const importedNames=new Map()
const slotGroup=groups.length
groups.push(['匯入音效','Imported',Array.from({length:40},(_,i)=>'s'+String(i+1).padStart(2,'0')).join(' ')])
const shortName=file=>(file.name||'Take').slice(0,180)
async function processClip(file,kind){
  if(!file.size||file.size>(kind==='take'?12:40)*1024*1024)throw Error()
  const ctx=new OfflineAudioContext(1,1,48000)
  const buf=await ctx.decodeAudioData(await file.arrayBuffer())
  const music=kind==='music'||(kind==='auto'&&buf.duration>12)
  if(buf.duration>180.1)throw Error()
  const limit=music?180:kind==='take'?8:12
  const a=new Float32Array(buf.length)
  let strongest=0,channel=0,peak=0
  for(let k=0;k<buf.numberOfChannels;k++){
    const samples=buf.getChannelData(k)
    for(let i=0;i<a.length;i++){
      a[i]+=samples[i]/buf.numberOfChannels
      if(Math.abs(samples[i])>strongest){strongest=Math.abs(samples[i]);channel=k}
    }
  }
  for(let i=0;i<a.length;i++)peak=Math.max(peak,Math.abs(a[i]))
  if(peak<strongest*.08){a.set(buf.getChannelData(channel));peak=strongest}
  if(!Number.isFinite(peak)||peak<.0001)throw Error()
  // Leave short guards so a transient isn't cut off. Preserve internal pauses.
  const gate=peak*.006
  let first=0,last=a.length-1
  while(first<last&&Math.abs(a[first])<gate)first++
  while(last>first&&Math.abs(a[last])<gate)last--
  first=Math.max(0,first-192)
  const end=Math.min(a.length,last+1+1200,first+limit*48000)
  let power=0
  for(let i=first;i<end;i+=2400){
    let sum=0
    for(let j=i;j<Math.min(end,i+4800);j++)sum+=a[j]*a[j]
    power=Math.max(power,sum/4800)
  }
  const scale=Math.min(.80/peak,(music ? .14 : .18)/Math.sqrt(power))
  const buffer=ctx.createBuffer(1,end-first,48000),out=buffer.getChannelData(0)
  for(let i=0;i<out.length;i++)
    out[i]=a[first+i]*scale*Math.min(1,i/48,(out.length-i-1)/240)
  return {buffer,name:shortName(file),music}
}
function syncMusic(){
  const sel=$('background')
  sel.replaceChildren(new Option(T('無配樂','No music'),'-1'))
  backing.tracks.forEach((t,i)=>{
    if(t)sel.add(new Option('AB'[i]+' · '+t.name+' ('+t.buffer.duration.toFixed(1)+' s)',String(i)))
  })
  sel.value=String(backing.selected)
  $('bgLevel').value=backing.volume
  $('bgValue').textContent=backing.volume+'%'
  $('makeSampler').disabled=busy||!library.slots.some(k=>takes.has(k))
  $('playMusic').disabled=busy||backing.selected<0
  $('bgLevel').disabled=busy||backing.selected<0
}
async function batch(files,manual=-1){
  if(!files.length||busy)return
  if(files.length>42){status(T('最多 40 個短音和兩首配樂。','Up to 40 short clips and two music tracks.'));return}
  stopAudio();lock(true)
  const ticket=session
  let current=''
  const ordered=files.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)
  const staged=[],music=[]
  try{
    for(const [i,file] of ordered.entries()){
      current=shortName(file)
      status((i+1)+' / '+ordered.length+' · '+current)
      $('batchProgress').textContent=(i+1)+' / '+ordered.length
      const track=await processClip(file,manual<0?'auto':'music')
      if(ticket!==session||!bank.open)return
      if(track.music)music.push(track)
      else staged.push(track)
      if(music.length>2||staged.length>40)throw Error()
    }
    const conflict=staged.some((t,i)=>takes.has(library.slots[i]))||music.some((t,i)=>backing.tracks[manual<0?i:manual])
    if(conflict&&!confirm(T('部分音效槽或配樂已有內容。要替換這次匯入對應的位置嗎？','Replace occupied slots used by this import?'))){
      status(T('已取消，原有內容不變。','Cancelled. No changes.'));return
    }
    staged.forEach(({name,buffer},i)=>{
      const key=library.slots[i];takes.set(key,buffer);importedNames.set(key,name)
    })
    music.forEach((track,i)=>{backing.tracks[manual<0?i:manual]=track})
    if(music.length)backing.selected=manual<0?0:manual
    if(staged.length){group=slotGroup;await pick(library.slots[0],false)}
    if(ticket!==session)return
    status(T('已匯入 '+staged.length+' 個音效、'+music.length+' 首配樂，請存樂團檔。','Imported '+staged.length+' samples and '+music.length+' music tracks. Save your band.'))
  }catch{
    if(ticket===session)status(T('未匯入，請檢查格式或數量。','Import cancelled. Check format or count. ')+current)
  }finally{
    if(ticket===session){lock(false);$('batchProgress').textContent='';syncMusic()}
  }
}
function mountImports(){
  const box=document.createElement('div')
  box.id='batchDock'
  box.innerHTML='<div class="batchBar"><button id="loadClips">'+T('＋ 批次匯入','＋ Import files')+'</button>'+
    '<button id="makeSampler">'+T('生成試聽譜','Make chart')+'</button>'+
    '<span id="batchProgress" role="status"></span><label for="background">'+T('配樂','Music')+'</label>'+
    '<select id="background"></select><button id="playMusic">'+T('▶ 試播','▶ Listen')+'</button>'+
    '<button id="addA">'+T('載入 A','Load A')+'</button><button id="addB">'+T('載入 B','Load B')+'</button>'+
    '<input type="range" id="bgLevel" aria-label="'+T('配樂音量','Music volume')+'" min="0" max="100" step="1"><output id="bgValue"></output></div>'+
    '<small>'+T('依檔名排序，短音從 s01 開始，超過 12 秒自動分至配樂 A、B。每檔上限 40 MB、180 秒。','Sorted by name from s01. Files over 12 s go to music A and B. Max 40 MB and 180 s each.')+'</small>'+
    '<input hidden id="multiClip" type="file" multiple accept="audio/*"><input hidden id="musicFile" type="file" accept="audio/*">'
  $('sections').before(box)
  $('makeSampler').onclick=()=>{
    const sounds=library.slots.filter(k=>takes.has(k))
    if(!sounds.length||changed&&!confirm(T('用試聽譜取代編輯器的修改？','Replace editor changes with a sample chart?')))return
    // Allow a long cue to ring, with a hard ceiling so the score fits 180 s.
    const maxBeats=Math.floor(360/sounds.length)
    const lines=['# Imported sounds','tempo 120']
    sounds.forEach((k,i)=>{
      const beats=Math.min(maxBeats,Math.max(2,Math.ceil(takes.get(k).duration*2)))
      lines.push('hit '+'DK'[i%2]+' '+k,'wait '+beats)
    })
    loadEditor(lines.join('\n'),'','raw','band');compile()
  }
  let target=0
  $('loadClips').onclick=()=>$('multiClip').click()
  $('multiClip').onchange=e=>{const files=[...e.target.files];e.target.value='';batch(files)}
  for(const i of [0,1])$('add'+'AB'[i]).onclick=()=>{target=i;$('musicFile').click()}
  $('musicFile').onchange=e=>{const files=[...e.target.files];e.target.value='';batch(files,target)}
  $('background').onchange=e=>{stopAudio();backing.selected=Number(e.target.value);syncMusic()}
  $('bgLevel').oninput=e=>{
    backing.volume=Number(e.target.value)
    $('bgValue').textContent=backing.volume+'%'
    if(musicPreview)musicPreview.gain.setTargetAtTime(backing.volume/100,context.currentTime,.01)
  }
  $('playMusic').onclick=async()=>{
    const active=!!musicPreview
    stopAudio()
    if(active)return
    const ticket=epoch
    let track
    try{await audioOn();track=await readyMusic()}
    catch{if(ticket===epoch)status(T('無法讀取配樂。','Cannot decode music.'));return}
    if(ticket!==epoch||!bank.open||!track)return
    const src=context.createBufferSource()
    src.buffer=track.buffer
    musicPreview=context.createGain();musicPreview.gain.value=backing.volume/100
    src.connect(musicPreview);musicPreview.connect(master)
    src.onended=()=>{if(ticket===epoch)stopAudio()}
    nodes.push(src);src.start()
    $('playMusic').textContent=T('■ 停止','■ Stop')
  }
  syncMusic()
}
let musicPreview=null
function studioState(){
  return {
    names:Object.fromEntries(importedNames),selected:backing.selected,volume:backing.volume,
    tracks:backing.tracks.map(t=>t?{name:t.name,wav:encode(t.buffer)}:null)
  }
}
function readStudio(d,next){
  if(d===undefined)return {names:new Map(),selected:-1,volume:28,tracks:[null,null]}
  const validName=n=>typeof n==='string'&&n.length<=180
  if(!d||![-1,0,1].includes(d.selected)||!Number.isInteger(d.volume)||d.volume<0||d.volume>100||
     !Array.isArray(d.tracks)||d.tracks.length!==2||!d.names||typeof d.names!=='object'||Array.isArray(d.names))throw Error()
  const names=new Map(Object.entries(d.names))
  for(const [k,v] of names)if(!next.has(k)||!library.slots.includes(k)||!validName(v))throw Error()
  const tracks=d.tracks.map(t=>{
    if(t===null)return null
    if(!validName(t.name))throw Error()
    return {name:t.name,buffer:restore(t.wav,180)}
  })
  if(d.selected>=0&&d.selected<2&&!tracks[d.selected])throw Error()
  return {names,selected:d.selected,volume:d.volume,tracks}
}
async function replace(file,ticket){
  try{
    const {buffer:buf}=await processClip(file,'take')
    if(session!==ticket||!bank.open)return
    if(library.slots.includes(id))importedNames.set(id,shortName(file))
    takes.set(id,buf);await pick(id,false)
    status(T('已替換 ','Replaced ')+id+T('，關閉網頁前請存檔。','. Save before leaving.'))
  }catch{if(session===ticket)status(T('請選有聲音、12 MB 內的短音檔。','Choose a non-silent audio clip up to 12 MB.'))}
  finally{if(session===ticket)lock(false)}
}
function releaseMic(){
  clearTimeout(timer)
  if(rec?.state==='recording')rec.stop()
  stream?.getTracks().forEach(t=>t.stop());stream=null;rec=null
}
async function record(){
  if(rec){releaseMic();$('recordTake').disabled=true;return}
  stopAudio();lock(true)
  const ticket=session,chunks=[]
  status(T('等待麥克風權限…','Waiting for microphone permission…'))
  try{
    const mic=await navigator.mediaDevices.getUserMedia({audio:true})
    if(session!==ticket||!bank.open){mic.getTracks().forEach(t=>t.stop());return}
    stream=mic
    const r=rec=new MediaRecorder(mic)
    r.ondataavailable=e=>chunks.push(e.data)
    r.onstop=()=>{
      if(session!==ticket||!bank.open)return
      releaseMic();$('recordTake').textContent=T('● 錄音','● Record')
      $('recordTake').disabled=true
      replace(new Blob(chunks,{type:r.mimeType}),ticket)
    }
    r.start();timer=setTimeout(releaseMic,8000)
    $('recordTake').disabled=false;$('recordTake').textContent=T('■ 停止','■ Stop')
    status(T('正在錄音，8 秒後自動停止。','Recording. Stops automatically after 8 seconds.'))
  }catch{
    if(session!==ticket)return
    releaseMic();lock(false);status(T('無法錄音。請允許麥克風或匯入音檔。','Microphone unavailable. Allow access or import a clip.'))
  }
}
function encode(buf){
  const bytes=new Uint8Array(pcmWave(buf.getChannelData(0),48000))
  let s=''
  for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return btoa(s)
}
function restore(text,seconds=8){
  if(typeof text!=='string'||text.length>Math.ceil((44+96000*seconds)/3)*4)throw Error()
  const raw=atob(text),n=(raw.length-44)/2
  if(n<1||n>48000*seconds||!Number.isInteger(n))throw Error()
  const header=new Uint8Array(pcmWave(new Float32Array(0),48000))
  const view=new DataView(header.buffer)
  view.setUint32(4,36+2*n,true);view.setUint32(40,2*n,true)
  if(!header.every((b,i)=>raw.charCodeAt(i)===b))throw Error()
  const buf=context.createBuffer(1,n,48000),samples=buf.getChannelData(0)
  for(let i=0;i<n;i++){
    const word=raw.charCodeAt(44+2*i)+256*raw.charCodeAt(45+2*i)
    samples[i]=(word>=32768?word-65536:word)/32767
  }
  return buf
}
function saveBand(){
  if(!$('bandTempo').reportValidity())return
  bpm=Number($('bandTempo').value)
  const file={version:'BeatCode-2',studio:studioState(),source:source.value,inputs:$('inputs').value,pack:$('pack').value,
    example:currentExample,grid,bpm,overrides:Object.fromEntries([...takes].map(([key,buf])=>[key,encode(buf)]))}
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:'application/json'}))
  a.download='Orchestra.rbeat';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
  status(T('已建立樂團檔，包含程式、草稿、音效與配樂。','Band file created with code, grid, samples and music.'))
}
async function openBand(file){
  const ticket=session
  stopAudio();lock(true)
  try{
    if(file.size>150*1024*1024)throw Error()
    const d=JSON.parse(await file.text())
    if(session!==ticket||!bank.open)return
    if(!['BeatCode-1','BeatCode-2'].includes(d.version)||(d.version==='BeatCode-2'&&!d.studio)||typeof d.source!=='string'||d.source.length>100000||
       typeof d.inputs!=='string'||d.inputs.length>100000||!Number.isInteger(d.bpm)||d.bpm<30||d.bpm>300||
       ![...$('pack').options].some(o=>o.value===d.pack)||![...$('example').options].some(o=>o.value===d.example)||
       !Array.isArray(d.grid)||d.grid.length!==2||!d.grid.every(row=>Array.isArray(row)&&row.length===8&&
         row.every(v=>v===null||library.sounds.includes(v)))||!d.overrides||typeof d.overrides!=='object'||Array.isArray(d.overrides))throw Error()
    const next=new Map()
    for(const [key,data] of Object.entries(d.overrides)){
      if(!library.sounds.includes(key))throw Error()
      next.set(key,restore(data,library.slots.includes(key)?12:8))
    }
    const state=readStudio(d.studio,next)
    if(!confirm(T('取代目前的程式、草稿及自訂音效？載入後請檢查再編譯。','Replace code, grid and custom audio? Review before compiling.')))return
    takes.clear();next.forEach((buf,key)=>takes.set(key,buf))
    importedNames.clear();state.names.forEach((v,k)=>importedNames.set(k,v))
    backing.tracks=state.tracks;backing.volume=state.volume;backing.selected=state.selected
    grid=d.grid;bpm=d.bpm
    loadEditor(d.source,d.inputs,d.pack,d.example)
  }catch{if(session===ticket)status(T('樂團檔無效，保留目前內容。','Invalid band file. Nothing changed.'))}
  finally{if(session===ticket)lock(false)}
}
function connectFile(btn,input,fn){
  $(btn).onclick=()=>$(input).click()
  $(input).onchange=e=>{
    const file=e.target.files[0];e.target.value=''
    if(file)fn(file)
  }
}
function dispose(){session++;stopAudio();releaseMic()}
bank.onclose=dispose
window.addEventListener('pagehide',dispose)
document.addEventListener('visibilitychange',()=>{if(document.hidden&&bank.open){stopAudio();if(stream||busy)bank.close()}})
$('openBank').onclick=()=>{
  silenceTail();session++
  bank.innerHTML=
    '<div class="bandLine"><div><small class="bandKicker">BEATCODE　 /　 SAMPLE STUDIO</small><h2 id="bankTitle">'+T('音效工作室','Sound Studio')+'</h2></div>'+
    '<button id="exitBank" aria-label="'+T('關閉','Close')+'">×</button></div>'+
    '<div id="sections"></div><div id="studio"><div id="pads"></div>'+
    '<div id="sampler"><div class="bandLine"><strong id="soundName"></strong><small id="origin"></small></div>'+
    '<canvas id="wave" width="720" height="100"></canvas><div class="bandLine"><code id="command"></code><small id="len"></small></div>'+
    '<div id="voiceActions"><button id="listen">'+T('▶ 試聽','▶ Play')+'</button><button id="recordTake">'+T('● 錄音','● Record')+
    '</button><button id="chooseClip">'+T('匯入音檔','Import clip')+'</button><button id="revert">'+T('還原','Reset')+'</button></div>'+
    '<small>'+T('替換此音色的所有音符。裁靜音後取最多 8 秒，上限 12 MB。','Replaces every use of this sound. Up to 8 s after trim, 12 MB max.')+'</small></div></div>'+
    '<div class="bandLine" id="gridHead"><strong>'+T('八拍草稿','8-beat sketch')+'</strong><label>BPM <input id="bandTempo" type="number" min="30" max="300" required></label>'+
    '<button id="clearGrid">'+T('清空','Clear')+'</button><button id="listenGrid">'+T('▶ 預聽','▶ Preview')+'</button><button id="useGrid">'+T('寫入並編譯','Write & compile')+'</button></div>'+
    '<div id="sequencer"></div><small>'+T('先選音色，再點拍格。再點一次移除。草稿獨立於程式，寫入時會取代編輯器內容。','Pick a sound, then tap a beat. Tap again to remove. Writing replaces the editor with this separate sketch.')+'</small>'+
    '<div class="bandLine" id="fileTools"><span id="bandStatus" role="status"></span><small id="takeCount"></small>'+
    '<button id="saveBand">'+T('↓ 存樂團檔','↓ Save band')+'</button><button id="loadBand">'+T('開啟樂團檔','Load band')+'</button></div>'+
    '<input hidden id="clipFile" type="file" accept="audio/*"><input hidden id="bandFile" type="file" accept=".rbeat">'
  busy=false;mountImports()
  $('bandTempo').value=bpm
  $('bandTempo').oninput=e=>{if(e.target.validity.valid)bpm=Number(e.target.value)}
  $('exitBank').onclick=()=>bank.close()
  $('listen').onclick=()=>pick(id,true)
  $('recordTake').onclick=record
  $('revert').onclick=()=>{takes.delete(id);importedNames.delete(id);pick(id,false);status(T('已還原。','Restored.'))}
  $('clearGrid').onclick=()=>{stopAudio();grid.forEach(row=>row.fill(null));renderGrid()}
  $('useGrid').onclick=useGrid;$('listenGrid').onclick=previewGrid
  $('saveBand').onclick=saveBand
  connectFile('chooseClip','clipFile',f=>{stopAudio();lock(true);replace(f,session)})
  connectFile('loadBand','bandFile',openBand)
  status(T('只在本機處理。關閉或重新整理前請存 .rbeat。','Local only. Save a .rbeat before closing or refreshing.'))
  bank.showModal();bank.scrollTop=0;renderGrid();pick(id,false)
}
})()

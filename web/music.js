// The two render paths use precisely the same event list and scheduling function.
const backing={tracks:[null,null],selected:-1,volume:28}
// Background tracks are supplied by the person using this tab.
async function readyMusic(){
  return backing.tracks[backing.selected]
}
function addBacking(events,duration){
  const track=backing.tracks[backing.selected]
  if(track?.buffer && backing.volume && duration>0 && !tourDraft)
    events.push({t:0,music:track.buffer,volume:backing.volume/100,duration})
  return events
}
function arrange(song, pack){
  const voices=pack==='desk'?{don:'desk',ka:'clap',bigdon:'drum'}:{}
  const events=song.events.map(note=>({
    t:note.ms/1000,
    sample:takes.has(note.sound)?note.sound:(voices[note.sound]||note.sound),
    volume:.72
  }))
  return addBacking(events,song.duration)
}
async function prepare(score){
  const pack=$('pack').value
  if(!tourDraft&&backing.volume&&score.duration>0)await readyMusic()
  const events=arrange(score,pack)
  await Promise.all([...new Set(events.filter(n=>n.sample).map(n=>n.sample))].map(instrument))
  return events
}
function schedule(ctx,destination,events,origin){
  const sources=[]
  for(const e of events){
    const start=origin+e.t
    const amp=ctx.createGain()
    amp.connect(destination)
    if(e.music){
      const track=ctx.createBufferSource()
      track.buffer=e.music;track.loop=true;track.connect(amp)
      amp.gain.setValueAtTime(0,start)
      amp.gain.linearRampToValueAtTime(e.volume,start+Math.min(.015,e.duration/4))
      amp.gain.setValueAtTime(e.volume,start+Math.max(e.duration/2,e.duration-.22))
      amp.gain.linearRampToValueAtTime(0,start+e.duration)
      track.start(start);track.stop(start+e.duration);sources.push(track)
    }else if(e.sample){
      const sample=ctx.createBufferSource()
      sample.buffer=bufferFor(e.sample);sample.connect(amp)
      amp.gain.value=e.volume
      sample.start(start);sources.push(sample)
    }
  }
  return sources
}
async function mixdown(score){
  const events=await prepare(score)
  const rate=48000
  let end=score.duration
  for(const e of events)end=Math.max(end,e.t+(e.sample?bufferFor(e.sample).duration:e.duration))
  const ctx=new OfflineAudioContext(1,Math.ceil(rate*end),rate)
  const gain=ctx.createGain();gain.gain.value=.55;gain.connect(ctx.destination)
  schedule(ctx,gain,events,0)
  const signal=(await ctx.startRendering()).getChannelData(0)
  let peak=0
  for(const x of signal)peak=Math.max(peak,Math.abs(x))
  if(peak>.98)for(let i=0;i<signal.length;i++)signal[i]*=.98/peak
  return pcmWave(signal,rate)
}
function pcmWave(signal,rate){
  const data=new ArrayBuffer(44+signal.length*2),v=new DataView(data)
  function tag(i,s){for(let ch of s)v.setUint8(i++,ch.charCodeAt(0))}
  function word(i,n){v.setUint16(i,n,true)}
  function dword(i,n){v.setUint32(i,n,true)}
  tag(0,'RIFF');dword(4,data.byteLength-8);tag(8,'WAVEfmt ');dword(16,16)
  word(20,1);word(22,1);dword(24,rate);dword(28,rate*2);word(32,2);word(34,16)
  tag(36,'data');dword(40,data.byteLength-44)
  signal.forEach((s,i)=>v.setInt16(44+2*i,Math.max(-32767,Math.min(32767,Math.round(32767*s))),true))
  return data
}

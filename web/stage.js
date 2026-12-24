// The playhead is fixed. Distance from it comes from the Web Audio clock.
const sky=document.getElementById('sky'),ctx=sky.getContext('2d')
let sparks=[],W,H
new ResizeObserver(()=>{
  const s=Math.min(2,devicePixelRatio||1)
  W=sky.clientWidth;H=sky.clientHeight
  sky.width=W*s;sky.height=H*s;ctx.setTransform(s,0,0,s,0,0)
}).observe(sky)
function drawScene(t,g){
  if(!W||!H)return
  const c=ctx,left=48,right=W-20,step=(right-left)/8
  const top=g?H*.286:Math.max(H*.289,Math.min(H*.33,H*.14+88))
  const h=Math.min(76,H*.101),y=j=>top+h*(j+.5)
  const ink='#142747', faces=['#ff5b45','#26bee9'],accent=['#b12920','#00678f']
  function textAt(s,x,cy,color,size=14){
    c.fillStyle=color;c.textAlign='center';c.textBaseline='middle'
    c.font='bold '+size+'px Consolas,monospace';c.fillText(s,x,cy)
  }
  function disc(x,cy,r,fill,stroke,width){
    c.beginPath();c.arc(x,cy,r,0,Math.PI*2)
    c.fillStyle=fill;c.fill()
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
  }
  c.fillStyle='#fffcf3';c.fillRect(0,0,W,H)
  for(let j=0;j<2;j++){
    textAt('DK'[j],25,y(j),accent[j],23)
    for(let i=0;i<8;i++){
      c.fillStyle=j?(i%2?'#e3f6ff':'#d0effb'):(i%2?'#ffebe2':'#ffddcf')
      c.beginPath();c.roundRect(left+i*step,y(j)-h/2+2,step-3,h-4,Math.min(9,step*.2));c.fill()
    }
  }
  if(!song?.events.length){
    textAt(T('等待音符','NO NOTES'),W/2,top+h,ink)
    return
  }
  function note(n,x,w){
    const j=n.key==='K'?1:0,cy=y(j),r=Math.min(h*.415,w*.5)
    disc(x,cy+1.3,r,ink)
    disc(x,cy-1,r,faces[j],ink,1.8)
    if(r>11)disc(x,cy-1,r-3.3,faces[j],'#ffffffdb',1.35)
    textAt(n.key,x,cy,ink,Math.min(21,r*1.04))
  }
  if(!g){
    for(let i=0;i<8;i++)textAt(i+1,left+(i+.5)*step-1.5,top-13,ink,14)
    for(const n of song.events)if(n.beat<8)note(n,left+(n.beat+.5)*step-1.5,step*.81)
    textAt(song.beats>8?'FIRST 8 BEATS':'STEP SEQUENCE',W/2,top+2*h+16,'#42607b',12)
    return
  }
  const target=left+step, speed=(right-target)/g.lead
  c.fillStyle=ink;c.fillRect(target-1.5,top-6,3,h*2+12)
  textAt(g.time<0?Math.ceil(-g.time/1000):'HIT',target,top-17,ink,18)
  for(let j=0;j<2;j++)disc(target,y(j),Math.min(h*.42,step*.41),'#fff3bb',ink,2.3)
  c.save();c.beginPath();c.rect(left,top,right-left,h*2);c.clip()
  for(const n of g.score.notes){
    const d=n.ms-g.time
    if(n.result||d>g.lead+180||d< -400)continue
    note(n,target+d*speed,Math.min(51,step*.82,speed*60000/song.bpm*.85))
  }
  sparks=sparks.filter(e=>t-e.start<.25)
  for(const e of sparks){
    const j=e.key==='K'?1:0,f=Math.min(1,Math.max(0,(t-e.start)*4))
    c.globalAlpha=1-f
    disc(target,y(j),h*(.32+.2*f),'#ffde68',accent[j],3)
    textAt(e.key,target,y(j),ink,19)
  }
  c.restore()
}

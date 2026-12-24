const {chromium}=require('playwright'),{pathToFileURL}=require('url'),path=require('path'), fs=require('fs'), assert=require('assert/strict')
const native=process.argv.includes('--gcc'), quick=process.argv.includes('--quick')
const channel=process.env.BEATCODE_BROWSER||'chrome',out=path.resolve(process.argv[2]||'qa')
fs.mkdirSync(out,{recursive:true})
let child
async function url(){
 if(!native)return pathToFileURL(path.resolve('Demo.html')).href
 child=require('child_process').spawn('python',['-Bu','app.py','--no-browser','--demo'],{windowsHide:true})
 return new Promise((ok,no)=>{child.stdout.on('data',v=>{const m=String(v).match(/http:\/\/127\.0\.0\.1:\d+\/#demo/);if(m)ok(m[0])});child.on('exit',()=>no(Error('server')));child.stderr.pipe(process.stderr)})
}
;(async()=>{
const b=await chromium.launch({channel,headless:true})
try{
 const u=await url()
 for(const [width,height] of (native?[[1440,900]]:quick?[[1280,720]]:[[1280,720],[390,844],[820,1180],[1440,900]])){
 const touch=width<900,p=await b.newPage({viewport:{width,height},offline:!native,hasTouch:touch,isMobile:touch})
 const errors=[];p.on('pageerror',e=>{console.error(e.message);errors.push(e)})
 p.setDefaultTimeout(14000)
 const shot=name=>p.screenshot({path:path.join(out,name+width+'.png')})
 const ready=()=>p.waitForFunction(()=>!document.querySelector('#compile').disabled&&document.querySelector('#source').value)
 const click=async s=>{if(touch)await p.tap(s);else await p.click(s)}
 const step=async i=>{const next=[0,1,2,3,4,6,5,8,9,11,12][i-1]
 if(+await p.inputValue('#scene')+1===next)await click('#forwardStep')
 else await p.selectOption('#scene',String(next))
 await ready();assert.equal(+await p.inputValue('#scene'),next)}
 const read=s=>p.innerText(s)
 const edit=async(a,b)=>{let s=await p.inputValue('#source');assert(s.includes(a));await p.fill('#source',s.replace(a,b));await click('#compile');await ready()}
 await p.goto(u);await ready();await shot('start')
 assert.equal(await p.locator('#rail > button:not(.substep)').count(),7)
 assert.equal(await p.locator('#scene option').count(),15)
 assert(!(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)))
 assert.equal(await read('#output'),'13\n27\n2\n-2')
 await step(2);assert.match(await read('#output'),/PASS/);await click('#experiment');await ready();assert.match(await read('#output'),/RETRY/)
 await step(3);assert.equal(await read('#output'),'0\n6\n8');await click('#experiment');await ready();assert.equal(await read('#output'),'0\n0\n1')
 await step(4);assert.equal(await read('#output'),'12\n5')
 assert.match(await read('#lesson'),/combines one, add and twice/)
 await step(5);assert.equal(await read('#output'),'3\n3\n3\n9\n7');await shot('array');await click('#experiment');await ready();assert.equal(await read('#output'),'3\n3\n3\n-1\n7')
 await edit('print len(a)','print a');assert.match(await read('#output'),/found array a/);await edit('print a\n','print len(a)\n')
 await step(7);await click('#experiment');await ready();assert.match(await read('#output'),/L4.*bounds/);await shot('error')
 await click('#experiment');await ready();assert.equal(await read('#output'),'7')
 await step(6);await p.locator('#setTools').screenshot({path:path.join(out,'setTools'+width+'.png')});assert.equal(await read('#output'),'1\n4\n5\n7')
 for(const [op,res] of [['intersect','4'],['diff','1\n7']]){await p.selectOption('#setOp',op);await ready();assert.equal(await read('#output'),res)}
 await shot('sets')
 await click('#forwardStep');await ready();assert.match(await read('#output'),/L5.*ak.*ka/);await edit('K ak','K ka');assert.equal(await read('#notes'),'2')
 await step(8);await click('#proof');assert.match(await read('#proofTitle'),/5 → 3 → 1/);await click('#evidence .close')
 await step(9);await click('#experiment');await ready();assert.equal(await read('#output'),'98')
 await edit('x * 9','x * 8');assert.equal(await read('#output'),'87')
 await click('#proof');assert.match(await read('#proofBody'),native?/P 0 87/:/BROWSER VM/);await shot('native');await p.locator('#evidence').screenshot({path:path.join(out,'proof'+width+'.png')});await click('#evidence .close')
 await click('#flowOpen');await click('#route button:nth-child(3)');await p.waitForSelector('.tree');await shot('flow');await p.selectOption('#flowMeta select','0');await p.locator('#flowBody .tree').screenshot({path:path.join(out,'ast'+width+'.png')});await click('#flow .close')
 await click('#forwardStep');await ready()
 assert.equal(await read('#notes'),'12')
 assert.equal(await read('#bits'),'K · 0 / 1500 / 2000 / 3000 ms')
 assert.match(await p.inputValue('#source'),/hit D don[\s\S]*hit K ka/)
 await shot('accents')
 if(width===1280||native){
   await click('#auto');await p.waitForSelector('#result')
   assert.equal(await read('#totals'),'Last note · D · 3500 ms · don')
   await click('#dismiss')
 }
 for (const [op,notes,lit] of [['intersect','9','4'],['diff','10','1,7']]){
   await p.selectOption('#setOp',op);await ready()
   assert.equal(await read('#notes'),notes)
   assert.equal((await p.locator('#beatGrid .lit').allTextContents()).join(','),lit)
 }
 await step(10);assert.equal(await read('#notes'),'8');await shot('groove');await p.locator('#stage').screenshot({path:path.join(out,'cover'+width+'.png')})
 await click('#inspect');await click('#lastNote');assert.match(await read('#lineInfo'),/L7 ← L13/);await click('#path .close')
 assert.equal((await p.locator('.noteEdit').allTextContents()).join(''),'DKDDKDKK')
 await click('#beatGrid button:last-child');await ready()
 assert((await p.inputValue('#source')).includes('1,2,1,1,2,1,2,1]'))
 assert.match(await read('#bits'),/3500.*D.*don.*L3/)
 await click('#inspect')
 assert.equal(await p.evaluate(()=>document.querySelector('#lineInfo').scrollTop),0)
 await click('#lastNote')
 assert.match(await read('#lineInfo'),/3500 ms.*L3 ← L12/)
 assert(await p.evaluate(()=>{
   const view=document.querySelector('#lineInfo')
   const bottom=view.lastElementChild.getBoundingClientRect().bottom
   return bottom<=Math.min(innerHeight,view.getBoundingClientRect().bottom,document.querySelector('#path').getBoundingClientRect().bottom)+1
 }), 'Last note must be visible without scrolling')
 await click('#firstNote')
 assert.equal(await p.evaluate(()=>document.querySelector('#lineInfo').scrollTop),0)
 await click('#path .close')
 await shot('edited')
 await step(11);assert.match(await read('#bits'),/4375.*ka/);await shot('final');await p.locator('#stage').screenshot({path:path.join(out,'stage'+width+'.png')})
 if(!quick&&(native||width===1280||width===390)){
   await click('#play');await p.waitForSelector('#hud:not([hidden])',{state:'attached'});await p.waitForTimeout(1400);await shot('play')
   for(let i=0;i<8;i++){
      await p.waitForFunction(n=>document.querySelector('#event').innerText.endsWith(n),(1+Math.floor(i/4))+'.'+(1+i%4))
      if(touch)await p.tap('[data-key='+('DK'[i%2])+']')
      else await p.keyboard.press('dk'[i%2])
   }
   await p.waitForSelector('#result[data-reward="fullcombo"]');assert.match(await read('#totals'),/Miss 0/)
   const resultFits=async()=>assert(await p.evaluate(()=>{
     const box=document.querySelector('#result'),branch=document.querySelector('#branch')
     const rect=box.getBoundingClientRect(),view=document.querySelector('#stage').getBoundingClientRect()
     const floor=document.querySelector('#keys').getBoundingClientRect().top
     return box.scrollHeight<=box.clientHeight+1 && branch.scrollWidth<=branch.clientWidth+1 &&
       rect.top>=view.top && rect.bottom+2<=floor
   }), 'All lines and controls must fit the result panel')
   console.log(width,await read('#totals'));await shot('fullcombo');await resultFits()
   assert.match(await read('#branch mark'),/fullcombo/)
   await click('#dismiss')
   for(const [hits,id] of [[7,'bigdon'],[2,'sad']]){
     await click('#play');await p.waitForSelector('#hud:not([hidden])',{state:'attached'})
     for(let i=0;i<hits;i++){
       await p.waitForFunction(n=>document.querySelector('#event').innerText.endsWith(n),(1+Math.floor(i/4))+'.'+(1+i%4))
       if(touch)await p.tap('[data-key='+('DK'[i%2])+']')
       else await p.keyboard.press('dk'[i%2])
     }
     await p.waitForSelector('#result[data-reward="'+id+'"]')
     await shot(id);await resultFits()
     assert((await read('#branch mark')).includes('"'+id+'"'))
     assert((await read('#ruleData')).includes('BeatScript / VM'))
     await click('#dismiss')
   }
   await click('#mute');assert.match(await read('#mute'),/Muted/)
   await click('#auto');await p.waitForSelector('#result')
   assert.equal(await read('#totals'),'Last note · K · 4375 ms · ka')
   assert(await p.isHidden('#decision'))
   assert.equal(await p.getAttribute('#result','data-reward'),null)
   await click('#dismiss');await click('#mute')
 }
 if(width>=1280){await click('#guide');await click('#checkDevice');await p.waitForFunction(()=>!document.querySelector('#checkDevice').disabled,null,{timeout:30000});console.log(await read('#checkReport'));assert.match(await read('#checkReport'),/passed/);assert((await read('#checkReport')).includes('D/K sound check'));await p.keyboard.press('Escape')}
 assert(await p.isDisabled('#forwardStep'))
 if(width>=1080){await click('#rail > button:not(.substep):nth-of-type(6)');await ready();assert.equal(await p.inputValue('#setOp'),'diff');await click('#rail .substep + .substep');await ready();assert.match(await read('#bits'),/3500.*D/)}
 await p.selectOption('#scene','13');await ready();assert.match(await read('#output'),/zero|1/)
 await p.selectOption('#scene','14');await ready();assert.match(await read('#output'),/Discount/)
 await click('#guide')
 assert.match(await read('#help'),/select Accent grid/)
 await p.keyboard.press('Escape')
 await click('#demo');await ready()
 assert.equal(await read('#toGame'),'Open Accent grid →')
 assert.equal(await read('#example option[value=accents]'),'Accent grid')
 assert.equal(await read('#example option[value=ritual]'),'Eight beats')
 assert.equal(await read('#example option[value=exam]'),'D/K sound check')
 await click('#toGame');await ready()
 assert.equal(await p.inputValue('#example'),'accents')
 assert.match(await read('#bits'),/K.*1 4 7/)
 for (const [beat,members] of [[4,'1,7'],[5,'1,5,7']]){
   await click('#beatGrid button:nth-child('+beat+')');await ready()
   assert((await p.inputValue('#source')).includes('backbeat = {'+members+'}'))
   assert((await read('#bits')).endsWith(members.replaceAll(',',' ')))
 }
 p.once('dialog', async d=>{await d.accept()})
 await p.selectOption('#example','ending');await ready()
 assert.equal(await p.inputValue('#example'),'ending')
 assert.equal(await read('#output'),'bigdon')
 await click('#experiment');await ready();assert.equal(await read('#output'),'sad')
 await click('#openBank');await p.waitForSelector('#bank[open]');await p.keyboard.press('Escape')
 assert.deepEqual(errors,[]);console.log('PASS',channel,native?'GCC':'VM',width,height)
 await p.close()
 }
}finally{if(child)child.kill();await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

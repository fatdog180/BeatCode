// Beat positions are absolute. The renderer and input both read the audio clock.
class PerformanceScore {
  constructor(events, offset=0) {
    this.notes=events.map(n=>({...n, result:null}))
    this.offset=offset
    this.combo=this.best=this.points=0
    this.totals={Perfect:0,Good:0,Miss:0}
    this.held=new Set()
  }
  mark(n, grade) {
    if(!n || n.result) return
    n.result=grade
    this.totals[grade]++
    this.combo=grade==='Miss'?0:this.combo+1
    this.best=Math.max(this.best,this.combo)
    this.points+=({Perfect:100,Good:60,Miss:0})[grade]
    return n
  }
  press(key, time, repeat=false) {
    if(repeat || this.held.has(key)) return
    this.held.add(key)
    let closest=null, distance=Infinity
    for(const n of this.notes) {
      const delta=Math.abs(time-this.offset-n.ms)
      if(!n.result && n.key===key && delta<=160 && delta<distance) {
        closest=n
        distance=delta
      }
    }
    if(closest) return this.mark(closest,distance<=80?'Perfect':'Good')
  }
  release(key) {this.held.delete(key)}
  tick(time, auto) {
    const marked=[]
    for(const n of this.notes) {
      if(n.result) continue
      if(auto && time>=n.ms) marked.push(this.mark(n,'Perfect'))
      else if(!auto && time-this.offset>n.ms+160) marked.push(this.mark(n,'Miss'))
    }
    return marked
  }
  get accuracy() {return this.points/Math.max(1,this.notes.length)}
}
if(typeof module!=='undefined') module.exports=PerformanceScore

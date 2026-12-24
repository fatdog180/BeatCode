// Standalone BeatScript compiler. No dynamic JS evaluation or network calls.
// Keep the language, register numbering, folded IR and generated C in sync
// with syntax.py, ir.py, compiler.py and runtime.h via test_portable.py.
const BeatPortable=(()=>{
'use strict'
const operators=new Map([['in',1],['==',1],['!=',1],['<',1],['>',1],['<=',1],['>=',1],['+',2],['-',2],['*',3],['/',3]])
const keywords=new Set('let if else while repeat for to print tempo hit wait track play read pattern in fn return union intersect diff'.split(' '))
const MIN=-2147483648,MAX=2147483647
function fail(stage,line,msg){
  const error=stage+' · L'+line+' · '+msg
  throw Object.assign(new Error(error),{stage,line,error})
}
function lex(src){
  if([...src].length>16000)fail('Lexer',1,'source exceeds 16000 characters')
  const tokens=[]
  let line=1
  const pattern=/[ \t]+|#[^\n]*|\n|[0-9]+|[A-Za-z_]\w*|"[^"\n]*"|==|!=|<=|>=|[+*/(){},=<>\[\]-]|[\s\S]/g
  for(const [s] of src.replace(/\r\n?/g,'\n').matchAll(pattern)){
    if(/^[ \t#]/.test(s))continue
    const kind=s==='\n'?'NL':/^\d/.test(s)?'INT':keywords.has(s)?'KW':/^\w/.test(s)?'ID':
      s.startsWith('"')&&s.length>1?'STRING':/^[+*/(){},=<>\[\]-]|^!=$/.test(s)?'OP':null
    if(!kind||s.includes('\0'))fail('Lexer',line,'invalid character or unclosed string')
    tokens.push({kind,s,line})
    if(kind==='NL')line++
  }
  tokens.push({kind:'EOF',s:'',line})
  return tokens
}
function parse(tokens){
  let pos=0
  const here=()=>tokens[pos]
  function error(msg){fail('Parser',here().line,msg+', found '+(here().s.trim()||here().kind))}
  function take(value,kind){
    const t=here()
    if((value&&t.s!==value)||(kind&&t.kind!==kind))error('expected '+(value||kind))
    pos++;return t.s
  }
  const id=()=>take(null,'ID')
  function lines(){while(here().kind==='NL')pos++}
  function expr(min=1){
    const {line,s,kind}=here()
    let left
    if(s==='('){take();left=expr();take(')')}
    else if(s==='-'){
      take()
      if(here().s==='2147483648'){take();left={op:'int',line,a:[MIN]}}
      else left={op:'-',line,a:[{op:'int',line,a:[0]},expr(4)]}
    }else if(kind==='INT'){
      if(s.length>10)error('integer literal exceeds 10 digits')
      if(+s>MAX)error('outside the int32 range')
      left={op:'int',line,a:[+take()]}
    }else if(kind==='ID'){
      const name=take()
      if(here().s==='['){take();left={op:'load',line,a:[name,expr()]};take(']')}
      else left=here().s==='('?{op:'call',line,a:[name,...args(false)]}:{op:'id',line,a:[name]}
    }
    else error('expected an integer, variable or expression')
    while(operators.get(here().s)>=min){
      const op=take()
      left={line,op,a:[left,expr(operators.get(op)+1)]}
    }
    return left
  }
  function args(definition){
    take('(')
    const values=[]
    if(here().s!==')')while(true){
      values.push(definition?id():expr())
      if(here().s!==',')break
      take()
    }
    take(')');return values
  }
  function setAtom(){
    const {line,kind}=here()
    if(kind==='ID')return {op:'ref',line,a:[id()]}
    const a=[]
    take('{')
    if(here().s!=='}')while(true){
      if(here().kind!=='INT'||here().s.length!==1)error('expected a position from 1 to 8')
      a.push(+take())
      if(here().s!==',')break
      take()
    }
    take('}');return {op:'set8',line,a}
  }
  function statement(){
    const {kind,s,line}=here()
    let op=s,a
    if(kind==='ID'||s==='let'){
      if(kind==='ID')op='set';else take()
      const name=id()
      if(op==='set'&&here().s==='['){
        take();const ix=expr();take(']');take('=')
        return {op:'store',line,a:[name,ix,expr()]}
      }
      take('=')
      if(op==='let'&&here().s==='['){
        take();a=[name,expr()]
        while(here().s===','){take();a.push(expr())}
        take(']');op='array'
      }else a=[name,expr()]
    }else{
      if(kind!=='KW'||s==='else')error('expected a statement')
      take()
      if(['if','repeat','while'].includes(s)){
        a=[expr(),block()]
        if(s==='if'){
          const save=pos;lines()
          if(here().s==='else'){take();a.push(block())}else pos=save
        }
      }else if(s==='for'){
        const index=id();take('=')
        const first=expr();take('to')
        a=[index,first,expr(),block()]
      }else if(s==='to')error('expected for before to')
      else if(s==='hit')a=[id(),id()]
      else if(s==='read')a=[id()]
      else if(s==='fn'){
        const name=id(),params=args(true)
        lines();take('{');lines()
        const at=here().line
        take('return');a=[name,{op:'return',line:at,a:[expr()]},...params]
        lines();take('}')
      }else if(['return','union','diff','intersect'].includes(s))error('unexpected keyword outside a function or pattern')
      else if(s==='pattern'){
        const name=id();take('=')
        let value=setAtom()
        while(['union','intersect','diff'].includes(here().s))value={op:take(),line,a:[value,setAtom()]}
        a=[name,value]
      }else if(s==='play'||s==='track'){
        a=[id()]
        if(here().s==='('){take();a.push(s==='track'?id():expr());take(')')}
        if(s==='track')a.splice(1,0,block())
      }else if(s==='in')error('expected an expression before in')
      else if(s==='print'&&here().kind==='STRING'){op='message';a=[take().slice(1,-1)]}
      else a=[expr()]
    }
    return {op,a,line}
  }
  function block(top=false){
    const line=here().line,a=[]
    if(!top){lines();take('{')}
    lines()
    while(here().kind!=='EOF'&&here().s!=='}'){
      a.push(statement())
      if(!['NL','EOF'].includes(here().kind)&&here().s!=='}')error('one statement per line')
      lines()
    }
    if(top)take(null,'EOF');else take('}')
    return {op:top?'program':'block',line,a}
  }
  return block(true)
}
function lower(root,sounds){
  const arrays=new Map(),vars=new Map(),tracks=new Map(),symbols=[],code=[]
  const patterns=new Map()
  let local=new Map()
  let serial=0,count=0,tempo=false
  const fresh=prefix=>prefix+(++serial)
  const bad=(n,msg)=>fail('Checker',n.line,msg)
  function emit(n,op,...a){
    if(code.length>=3000)bad(n,'expanded code exceeds 3000 instructions')
    code.push({line:n.line,op,a})
  }
  function lookup(n,id){
    if(local.has(id))return local.get(id)
    if(arrays.has(id))bad(n,'expected an integer, found array '+id+'. Use '+id+'[i] or len('+id+')')
    if(!vars.has(id))bad(n,'undeclared variable '+id+', declare it with let first')
    return vars.get(id)
  }
  const functions=new Map()
  function callee(call){
    const [name,...args]=call.a
    const fn=functions.get(name)
    if(!fn)bad(call,'unknown function '+name+' (declare first, no recursion)')
    if(args.length!==fn.params.length)bad(call,name+' expects '+fn.params.length+' argument(s)')
    return fn
  }
  function defineFn(n){
    const [name,ret,...params]=n.a
    if(name==='len')bad(n,'len is reserved for arrays')
    if(functions.has(name))bad(n,'duplicate function '+name)
    if(params.length>2||new Set(params).size!==params.length)bad(n,'use at most two distinct parameters')
    function verify(x){
      if(x.op==='id'&&!params.includes(x.a[0]))bad(x,'function may only read parameters, found '+x.a[0])
      if(x.op==='load'||(x.op==='call'&&x.a[0]==='len'))bad(x,'pass array elements as arguments')
      if(x.op==='call')callee(x)
      if(x.op==='in'){
        const [left,right]=x.a
        if(right.op!=='id'||!patterns.has(right.a[0]))bad(x,'expected a declared pattern after in')
        verify(left)
      }else for(const item of x.a)if(typeof item==='object')verify(item)
    }
    verify(ret)
    functions.set(name,{ret,params})
    symbols.push(name+'('+params.join(', ')+')  · fn → int32  · L'+n.line)
  }
  function inline(n){
    const {ret,params}=callee(n),caller=local,bindings=new Map()
    params.forEach((param,i)=>{
      const operand=value(n.a[i+1]),reg=fresh('a')
      bindings.set(param,reg);emit(n,'mov',reg,operand)
    })
    if(++count>4000)bad(n,'expansion limit exceeded')
    local=bindings
    const result=value(ret.a[0])
    local=caller
    const target=fresh('f')
    emit(ret,'mov',target,result)
    return target
  }
  function setValue(n){
    if(n.op==='ref'){
      if(!patterns.has(n.a[0]))bad(n,'unknown pattern '+n.a[0])
      return patterns.get(n.a[0])
    }
    if(n.op==='set8'){
      let mask=0
      for(const b of n.a){
        if(b<1||b>8||(mask&(1<<(b-1))))bad(n,'positions must be distinct and within 1..8')
        mask|=1<<(b-1)
      }
      return mask
    }
    const [a,b]=n.a.map(setValue)
    return n.op==='union'?a|b:n.op==='intersect'?a&b:a&~b
  }
  function arrayInfo(n,name){
    if(!arrays.has(name))bad(n,'expected an array, found '+name)
    return arrays.get(name)
  }
  function value(n){
    if(n.op==='call'&&n.a[0]==='len'){
      if(n.a.length!==2||n.a[1].op!=='id')bad(n,'len expects one array name')
      return arrayInfo(n,n.a[1].a[0]).size
    }
    if(n.op==='load'){
      const {ref,size}=arrayInfo(n,n.a[0]),ix=value(n.a[1]),dest=fresh('t')
      emit(n,'load',dest,ref,ix,size);return dest
    }
    if(n.op==='call')return inline(n)
    if(n.op==='int')return n.a[0]
    if(n.op==='id')return lookup(n,n.a[0])
    if(n.op==='in'){
      const [left,right]=n.a
      if(right.op!=='id'||!patterns.has(right.a[0]))bad(n,'expected a declared pattern after in')
      const x=value(left),d=fresh('t')
      emit(n,'contains',d,x,patterns.get(right.a[0]));return d
    }
    const x=value(n.a[0]),y=value(n.a[1]),d=fresh('t')
    emit(n,n.op,d,x,y);return d
  }
  function check(n){
    if(!['D','K'].includes(n.a[0]))bad(n,'unknown key '+n.a[0]+', use D or K')
    if(!sounds.includes(n.a[1])){
      const word=n.a[1],hint=sounds.find(name=>{
        if(name.length!==word.length)return false
        const k=[...name].findIndex((c,i)=>c!==word[i])
        return k>=0&&k+1<word.length&&word[k+1]===name[k]&&word[k]===name[k+1]&&word.slice(k+2)===name.slice(k+2)
      })
      bad(n,'unknown sound '+word+'. '+(hint?'Did you mean '+hint+'?':'See the sound bank.'))
    }
  }
  // Match Lower.lower_range. Compare before incrementing to avoid INT_MAX + 1.
  function rangeLoop(n,site){
    const [name,first,last,body]=n.a
    if(arrays.has(name)||vars.has(name)||local.has(name)||patterns.has(name))bad(n,'duplicate declaration '+name)
    const index=fresh('i'),limit=fresh('b')
    emit(n,'mov',index,value(first));emit(n,'mov',limit,value(last))
    const start=fresh('L'),end=fresh('L'),allowed=fresh('t'),more=fresh('t')
    emit(n,'<=',allowed,index,limit);emit(n,'ifZero',allowed,end)
    emit(n,'label',start);emit(n,'tick')
    symbols.push(name+'  · for index (read-only)  · '+index+'  · L'+n.line)
    local.set(name,index)
    walk(body,site)
    local.delete(name)
    emit(n,'<',more,index,limit);emit(n,'ifZero',more,end)
    emit(n,'+',index,index,1);emit(n,'goto',start);emit(n,'label',end)
  }
  function walk(block,site=0){
    for(const n of block.a){
      if(++count>4000)bad(n,'expansion limit exceeded')
      const {op,line,a:[x,y,z]}=n
      if(['let','array','track','tempo','pattern','fn'].includes(op)&&block.op!=='program')bad(n,op+' is only allowed at the top level')
      if((op==='set'||op==='read')&&local.has(x))bad(n,'for index '+x+' is read-only')
      if(op==='array'){
        if(arrays.has(x)||vars.has(x)||patterns.has(x))bad(n,'duplicate declaration '+x)
        const ref=fresh('arr'),size=n.a.length-1
        emit(n,'array',ref,size)
        n.a.slice(1).forEach((item,i)=>emit(n,'store',ref,i,value(item),size))
        arrays.set(x,{ref,size})
        symbols.push(x+'  · int32['+size+']  · '+ref+'  · L'+line)
      }else if(op==='store'){
        const {ref,size}=arrayInfo(n,x)
        emit(n,'store',ref,value(y),value(z),size)
      }else if(op==='for')rangeLoop(n,site)
      else if(op==='fn')defineFn(n)
      else if(op==='pattern'){
        if(arrays.has(x)||patterns.has(x)||vars.has(x))bad(n,'duplicate declaration '+x)
        const mask=setValue(y)
        patterns.set(x,mask)
        symbols.push(x+'  · pattern  · mask '+mask+' ('+mask.toString(2).padStart(8,'0')+')  · L'+line)
      }else if(op==='read')emit(n,op,lookup(n,x))
      else if(op==='track'){
        if(tracks.has(x))bad(n,'duplicate track '+x)
        for(const cmd of y.a){
          if(cmd.op==='hit'){check(cmd);continue}
          if(cmd.op==='play'){
            if(!tracks.has(cmd.a[0]))bad(cmd,'tracks can only call earlier tracks')
            if(!!cmd.a[1]!==!!tracks.get(cmd.a[0]).param)bad(cmd,'wrong argument count for track')
          }else if(cmd.op!=='wait')bad(cmd,'track allows only hit, wait and play')
          for(const v of cmd.a.slice(cmd.op==='play'?1:0)){
            if(!(v.op==='int'&&v.a[0]>=0||v.op==='id'&&z===v.a[0]))bad(cmd,'track expects a nonnegative literal or its own parameter')
          }
        }
        tracks.set(x,{body:y,param:z});symbols.push(x+(z?'('+z+')':'')+'  · track  · L'+line)
      }else if(op==='play'){
        if(!tracks.has(x))bad(n,'undefined track '+x)
        const {body,param}=tracks.get(x),outer=local
        if(!!param!==!!y)bad(n,'wrong argument count for track')
        if(y){
          const arg=value(y),reg=fresh('p')
          emit(n,'mov',reg,arg);local=new Map([[param,reg]])
        }else local=new Map()
        walk(body,site||line);local=outer
      }else if(op==='let'){
        if(arrays.has(x)||vars.has(x)||patterns.has(x))bad(n,'duplicate declaration '+x)
        const init=value(y),reg=fresh('v')
        vars.set(x,reg);symbols.push(x+'  · int32  · '+reg+'  · L'+line)
        emit(n,'mov',reg,init)
      }else if(op==='set')emit(n,'mov',lookup(n,x),value(y))
      else if(op==='hit'){check(n);emit(n,op,x,y,site)}
      else if(op==='message')emit(n,op,x)
      else if(op==='if'){
        let other=fresh('L')
        emit(n,'ifZero',value(x),other);walk(y,site)
        if(z){
          const end=fresh('L')
          emit(n,'goto',end);emit(n,'label',other);walk(z,site);other=end
        }
        emit(n,'label',other)
      }else if(op==='repeat'||op==='while'){
        const start=fresh('L'),end=fresh('L'),counter=op==='repeat'?fresh('r'):null
        if(counter){emit(n,'mov',counter,value(x));emit(n,'nonnegative',counter)}
        emit(n,'label',start);emit(n,'ifZero',counter||value(x),end);emit(n,'tick')
        walk(y,site)
        if(counter)emit(n,'-',counter,counter,1)
        emit(n,'goto',start);emit(n,'label',end)
      }else{
        if(op==='tempo'){if(tempo)bad(n,'set tempo only once');tempo=true}
        emit(n,op,value(x))
      }
    }
  }
  walk(root);return {code,symbols}
}
// Integer results within int32 are exact. Products outside it are rejected,
// including those too large to represent exactly as a JS Number.
function calc(op,a,b){
  switch(op){
    case 'contains':return +(a>=1&&a<=8&&((b>>(a-1))&1))
    case '+':return a+b
    case '-':return a-b
    case '*':return a*b
    case '/':return Math.trunc(a/b)
    case '>':return +(a>b)
    case '<':return +(a<b)
    case '==':return +(a===b)
    case '!=':return +(a!==b)
    case '>=':return +(a>=b)
    case '<=':return +(a<=b)
  }
}
function fold(code){
  const known=new Map(),result=[]
  const sub=v=>known.get(v)??v
  for(let {op,a,line} of code){
    const d=a[0]
    if(operators.has(op)||op==='contains'){
      const x=sub(a[1]),y=sub(a[2])
      known.delete(d)
      if(d.startsWith('t')&&typeof x==='number'&&typeof y==='number'){
        const v=calc(op,x,y)
        if(v>=MIN&&v<=MAX){known.set(d,v);continue}
      }
      a=[d,x,y]
    }else if(op==='mov'){
      const x=sub(a[1]);known.delete(d)
      if(typeof x==='number')known.set(d,x)
      a=[d,x]
    }else if(op==='store')a=[d,sub(a[1]),sub(a[2]),a[3]]
    else if(op==='load')a=[d,a[1],sub(a[2]),a[3]]
    else if(op==='read')known.delete(d)
    else if(['print','tempo','wait'].includes(op))a=[sub(d)]
    else if(op==='ifZero'){
      const cond=sub(d);known.clear()
      if(typeof cond==='number'){
        if(cond)continue
        op='goto';a=a.slice(1)
      }
    }else if(['label','goto'].includes(op))known.clear()
    result.push({op,a,line})
  }
  const labels=new Map(),live=new Set(),todo=[0]
  result.forEach(({op,a},i)=>{if(op==='label')labels.set(a[0],i)})
  while(todo.length){
    const i=todo.pop()
    if(i>=result.length||live.has(i))continue
    live.add(i)
    const {op,a}=result[i]
    if(op==='goto'||op==='ifZero')todo.push(labels.get(a.at(-1)))
    if(op!=='goto')todo.push(i+1)
  }
  return result.filter((_,i)=>live.has(i))
}
// Mirror ir.remove_dead_moves. Branches and joins start with all names live.
function removeDeadMoves(code){
  const kept=[],exceptions=new Set()
  let liveByDefault=false
  for(let i=code.length-1;i>=0;i--){
    const {op,a}=code[i],dest=a[0]
    if(['label','goto','ifZero'].includes(op)){
      liveByDefault=true
      exceptions.clear()
    }
    let uses
    if(operators.has(op)||['mov','read','contains','load'].includes(op)){
      if(op==='mov'&&liveByDefault===exceptions.has(dest))continue
      if(liveByDefault)exceptions.add(dest);else exceptions.delete(dest)
      uses=a.slice(1)
    }else if(op==='store')uses=a.slice(1,3)
    else if(op==='hit'||op==='array')uses=[]
    else if(['message','label','goto'].includes(op))uses=[]
    else uses=a.slice(0,1)
    for(const src of uses)if(typeof src==='string'){
      if(liveByDefault)exceptions.delete(src);else exceptions.add(src)
    }
    kept.push(code[i])
  }
  return kept.reverse()
}
function generate(code){
  const regs=new Set(),body=[]
  let messages=0
  const arg=v=>typeof v==='number'?'('+v+'LL)':v
  for(const {op,line,a:[d,x,y,z]} of code){
    let text
    if(op==='array')text='int64_t '+d+'['+x+'];'
    else if(op==='load'){regs.add(d);text=d+' = '+x+'[index_of('+arg(y)+', '+z+', '+line+')];'}
    else if(op==='store')text=d+'[index_of('+arg(x)+', '+z+', '+line+')] = '+arg(y)+';'
    else if(op==='read'){regs.add(d);text=d+' = read_value('+line+');'}
    else if(operators.has(op)||op==='mov'||op==='contains'){
      regs.add(d)
      const rhs=op==='contains'?'contains('+arg(x)+', '+arg(y)+')':op==='mov'?arg(x):op==='/'?'divide('+arg(x)+', '+arg(y)+', '+line+')':
        'checked('+arg(x)+' '+op+' '+arg(y)+', '+line+')'
      text=d+' = '+rhs+';'
    }else if(op==='label')text=d+': ;'
    else if(op==='goto')text='goto '+d+';'
    else if(op==='ifZero')text='if (!'+arg(d)+') goto '+x+';'
    else if(op==='tick')text='if (++steps > 10000) fail('+line+', "loop limit exceeded");'
    else if(op==='nonnegative')text='if ('+d+' < 0) fail('+line+', "negative repeat count");'
    else if(op==='hit')text="hit('"+d+"', \""+x+'", '+line+', '+y+');'
    else if(op==='message')text='output('+(++messages)+', 0, '+line+');'
    else if(op==='print')text='output(0, '+arg(d)+', '+line+');'
    else text=(op==='wait'?'advance':'tempo')+'('+arg(d)+', '+line+');'
    body.push('    '+text+'  /* L'+line+' */')
  }
  return ['int main(void){',...[...regs].map(r=>'    int64_t '+r+' = 0;'),...body,
    '    printf("E %d %d\\n", bpm, beat + (mask != 0));','    return 0;','}',''].join('\n')
}
// Execute the compiled instructions, not the AST. Only the C backend uses GCC.
function execute(code,inputs){
  if(typeof inputs!=='string'||[...inputs].length>16000)fail('Input',1,'input exceeds 16000 characters')
  const words=inputs.trim()?inputs.trim().split(/\s+/):[]
  if(words.some(w=>!/^[-+]?[0-9]{1,10}$/.test(w)||+w<MIN||+w>MAX))
    fail('Input',1,'enter int32 values separated by spaces')
  let cursor=0
  const reg=Object.create(null),labels=new Map(),events=[],prints=[]
  const read=x=>typeof x==='number'?x:reg[x]
  let bpm=120,beat=0,steps=0,mask=0,started=false,line
  code.forEach(({op,a},i)=>{if(op==='label')labels.set(a[0],i)})
  const bad=msg=>fail('Runtime',line,msg)
  for(let pc=0;pc<code.length;pc++){
    const ins=code[pc],{op,a:[d,x,y,z]}=ins
    line=ins.line
    if(op==='array')reg[d]=new Int32Array(x)
    else if(op==='load'||op==='store'){
      const ix=read(op==='load'?y:x)
      if(ix<0||ix>=z)bad('array index out of bounds')
      if(op==='load')reg[d]=reg[x][ix];else reg[d][ix]=read(y)
    }else if(op==='read'){
      if(cursor>=words.length)bad('missing input')
      reg[d]=+words[cursor++]
    }else if(operators.has(op)||op==='contains'){
      if(op==='/'&&!read(y))bad('division by zero')
      const v=calc(op,read(x),read(y))
      if(!(v>=MIN&&v<=MAX))bad('int32 overflow')
      reg[d]=v||0
    }else if(op==='mov')reg[d]=read(x)||0
    else if(op==='goto')pc=labels.get(d)
    else if(op==='ifZero'){if(!read(d))pc=labels.get(x)}
    else if(op==='tick'){if(++steps>10000)bad('loop limit exceeded')}
    else if(op==='nonnegative'){if(read(d)<0)bad('negative repeat count')}
    else if(op==='tempo'){
      const v=read(d)
      if(started||v<30||v>300)bad('tempo must be 30..300 before first hit/wait')
      bpm=v
    }else if(op==='wait'){
      const v=read(d)
      if(v<0||(beat+v)*60>180*bpm)bad('negative wait or duration > 180s')
      started=true;if(v)mask=0;beat+=v
    }else if(op==='hit'){
      if((beat+1)*60>180*bpm)bad('duration > 180s')
      const bit=d==='D'?1:2
      if(mask&bit)bad('duplicate key at same beat')
      if(events.length>=1024)bad('more than 1024 notes')
      mask|=bit;started=true
      events.push({beat,ms:+(beat*60000/bpm).toFixed(5),key:d,sound:x,line,call:y})
    }else if(op==='print'||op==='message'){
      if(prints.length>=256)bad('too many print operations')
      prints.push(op==='message'?d:String(read(d)))
    }
  }
  const beats=beat+Number(!!mask)
  return {events,prints,bpm,beats,duration:beats*60/bpm}
}
function tree(n,indent='',out=[]){
  out.push(indent+n.op+' '+n.a.filter(a=>typeof a!=='object').join(' ')+'  · L'+n.line)
  for(const child of n.a)if(typeof child==='object')tree(child,indent+'  ',out)
  return out
}
const lineNo=i=>'L'+String(i).padStart(2,'0')+'   '
function listing({op,line,a}){
  const [d,x,y]=a
  const text=operators.has(op)?d+' = '+x+' '+op+' '+y:op==='mov'?d+' = '+x:
    op==='label'?d+':':op==='message'?'print "'+d+'"':[op,...a].join(' ')
  return lineNo(line)+text
}
function compile(src,sounds,runtime,inputs=''){
  try{
    const tokens=lex(src),ast=parse(tokens),{code,symbols}=lower(ast,sounds)
    const propagated=fold(code),optimized=removeDeadMoves(propagated),main=generate(optimized),result=execute(optimized,inputs)
    const views={
      Tokens:tokens.filter(t=>!['NL','EOF'].includes(t.kind)).map(t=>lineNo(t.line)+t.kind.padEnd(8)+' '+t.s).join('\n'),
      AST:tree(ast).join('\n'),Symbols:symbols.join('\n'),TAC:code.map(listing).join('\n'),
      Propagated:propagated.map(listing).join('\n'),
      Folded:optimized.map(listing).join('\n'),C:main+'\n/* Runtime */\n'+runtime,
      Chart:'ms          key  sound     line / play\n'+result.events.map(e=>
        e.ms.toFixed(3).padStart(10)+'   '+e.key+'   '+e.sound.padEnd(8)+
        '   L'+e.line+(e.call?' / L'+e.call:'')).join('\n'),Output:result.prints.join('\n')
    }
    return {...result,views,cSource:runtime+'\n'+main}
  }catch(e){
    if(e instanceof RangeError)fail('Parser',1,'nesting too deep')
    throw e
  }
}
return {compile}
})()
if(typeof module!=='undefined')module.exports=BeatPortable

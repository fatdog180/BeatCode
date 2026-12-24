"""BeatScript acceptance. Compare unoptimized GCC, optimized GCC and the offline compiler."""
import json
import os
import subprocess
import tempfile
import sys
from app import library
from compiler import ROOT, Diagnostic, compile_song

lib = library()
examples = lib["examples"]
cases = []


def run(src, data="", expected=None, fault=None):
    def result(opt):
        try:
            return compile_song(src, optimize=opt, inputs=data)
        except Diagnostic as exc:
            return dict(stage=exc.stage, line=exc.line, error=str(exc))
    a, b = result(True), result(False)
    assert (a.get("stage"), a.get("line")) == (fault or (None, None)), (src, data, a.get("error"))
    for key in ("events", "prints", "bpm", "duration", "beats", "error"):
        assert a.get(key) == b.get(key), (key, src)
    if expected is not None:
        assert a["prints"] == [str(x) for x in expected], (src, a["prints"])
    cases.append([src, data, a])
    return a


def check_windows_temp_path():
    # Use a separate process so Python and GCC both read the test temp path.
    with tempfile.TemporaryDirectory(prefix="BeatCode 測試 ") as folder:
        env = dict(os.environ, TEMP=folder, TMP=folder, TMPDIR=folder)
        probe = (
            "import os, tempfile; from compiler import compile_song; "
            "assert os.path.samefile(tempfile.gettempdir(), os.environ['TMPDIR']); "
            "assert compile_song('print 6 * 7')['prints'] == ['42']"
        )
        subprocess.run([sys.executable, "-B", "-c", probe], cwd=ROOT, env=env, check=True)
        assert not os.listdir(folder), "compiler left temporary artifacts behind"
    print("PASS Windows non-ASCII temp directory and cleanup")


def main():
    if sys.platform == "win32":
        check_windows_temp_path()
    for k,data,out in [
        ('basics','7',[13,27,2,-2]), ('basics','-7',[-1,-15,-2,-2]),
        ('compare','5',[1,0,0,1,0,1,'PASS']), ('compare','3',[0,1,1,1,0,0,'RETRY']),
        ('loops','3',[0,6,8]), ('loops','0',[0,0,1]),('functions','5',[12,5]),
        ('arrays','9',[3,3,3,9,7]),('arrays','-1',[3,3,3,-1,7]), ('bounds','2',[7]),
        ('fixed','',[108]), ('runtime','109',[98]), ('invoice','3 30 40 50',['Discount',108]),
        ('gcd','48 18',[6,3]), ('fib','10',[55]), ('trap','2',[1])]:
        run(examples[k],data,out)
    run(examples['runtime'].replace('* 9','* 8'),'109',[87])
    for op,out in [('union',[1,4,5,7]),('intersect',[4]),('diff',[1,7])]:
        run(examples['sets'].replace('union',op),expected=out)
    for src,data,out in [
        ('let a=[1+2,3*2]\nlet b=[a[1],len(a)]\na[0]=b[1]+5\nprint a[0]\nprint b[0]','',[7,6]),
        ('let a=[5]\nfn f(x){return x+x}\nprint f(a[0])','',[10]),
        ('let a=[2,1,0]\nfor i=0 to len(a)-1 {a[i]=a[i]+1}\nprint a[0]\nprint a[2]','',[3,1]),
        ('let i=0\nread i\nlet a=[4,4,4]\na[i+1]=i*7\nprint a[i+1]','1',[7]),
        ('let a=[7]\nif 0 { print a[-1] } else {print a[0]}','',[7]),
        ('let a=[1,2]\nlet i=0\nwhile i<2 {a[i]=i+3\ni=i+1}\nprint a[1]','',[4]),
        ('for i=2147483647 to 2147483647 {print i}','',[2147483647]),
        ('for i=3 to 1 {print i}','','')]:
        run(src,data,out)
    for src,data,stage,line in [
        (examples['bounds'],'3','Runtime',4),(examples['bounds'],'-1','Runtime',4),
        (examples['trap'],'0','Runtime',3),(examples['broken'],'','Checker',5),
        ('let a=[2]\na[1]=10','','Runtime',2),('let a=[2]\nlet b=a[1]','','Runtime',2),
        ('let a=[2]\nfn f(x){return a[x]}','','Checker',2),('let a=[2]\nlet a=2','','Checker',2),
        ('let a=[]','','Parser',1),('let a=[3,]','','Parser',1),('print len(1)','','Checker',1),
        ('let a=3\nprint len(a)','','Checker',2),('print a[0]','','Checker',1),
        ('let a=[3]\npattern a={1}','','Checker',2),('let a=[1]\nfor a=1 to 2 {print a}','','Checker',2),
        ('print 1/0','','Runtime',1),('let = 5','','Parser',1),('print 2147483647+1','','Runtime',1),
        ('let a=[1]\nread a','','Checker',2), ('print @','','Lexer',1)]:
        run(src,data,fault=(stage,line))
    diagnostic=run('let a=[3]\nfn f(x){return x}\nprint f(a)',fault=('Checker',3))
    assert 'expected an integer, found array a' in diagnostic['error']
    for k,keys,last in [('groove','DKDDKDKK','ka'),('ritual','DKDKDKDK','ka')]:
        e=run(examples[k])['events']
        assert ''.join(x['key'] for x in e)==keys and e[-1]['sound']==last
        assert e[-1]['ms']==(3500 if k=='groove' else 4375)
        assert all(n['sound']==('don' if n['key']=='D' else 'ka') for n in e)
    old=run(examples['groove'])['events']
    for idx in range(8):
        digits=examples['groove'].split('[',1)[1].split(']',1)[0].split(',')
        digits[idx]=str(3-int(digits[idx]))
        edited=examples['groove'].replace('1,2,1,1,2,1,2,2',','.join(digits))
        new=run(edited)['events']
        assert len(new)==8 and [i for i in range(8) if old[i]!=new[i]]==[idx]
        e=new[idx]
        assert e['ms']==500*idx and e['key']!=old[idx]['key']
        assert (e['line'],e['call'])==((3,12) if digits[idx]=='1' else (7,13))
    for op,beats in [('union',[1,4,5,7]),('intersect',[4]),('diff',[1,7])]:
        ev=run(examples['setlab'].replace('union',op),expected=beats)['events']
        assert [e['ms'] for e in ev if e['key']=='K']==[500*(b-1) for b in beats]
        assert [e['ms'] for e in ev if e['key']=='D']==list(range(0,4000,500))
        assert all(n['sound']==('don' if n['key']=='D' else 'ka') for n in ev)
    fixed=run(examples['broken'].replace('K ak','K ka'))['events']
    assert [(n['key'],n['sound']) for n in fixed]==[('D','don'),('K','ka')]
    for data,choice in [
        ('0 8 8','sad'),('200 8 6','sad'),('460 8 3','sad'),
        ('480 8 2','bigdon'),('480 8 0','fullcombo'),
        ('700 8 1','bigdon'),('800 8 0','fullcombo')]:
        result=run(examples['ending'],data,[choice])
        assert not result['events']
    for k,src in examples.items():
        if not any(src==s for s,_,_ in cases):
            data=dict(average='90 80 70',checkout='3 30 40 50',shift='4 5 7',compose='5').get(k,'')
            run(src,data)
    print('PASS',len(cases),'native optimized + unoptimized, including',len(examples),'examples')
    if '--native' not in sys.argv:
        compare_offline()

def compare_offline():
    js = """
    const p=require('./web/portable.js')
    const [cases,sounds,rt]=JSON.parse(require('fs').readFileSync(0,'utf8'))
    process.stdout.write(JSON.stringify(cases.map(([s,d])=>{
      try{return p.compile(s,sounds,rt,d)}
      catch(e){if(!e.stage)throw e;return {stage:e.stage,line:e.line,error:e.error}}
    })))
    """
    payload=json.dumps([[c[:2] for c in cases],lib["sounds"],(ROOT/"runtime.h").read_text(encoding="utf8")])
    actual=json.loads(subprocess.check_output(["node","-e",js],cwd=ROOT,input=payload.encode()))
    assert len(actual)==len(cases)
    for (src,data,expected),got in zip(cases,actual):
        assert got==expected,(src[:120],data,[k for k in expected if expected[k]!=got.get(k)],got.get("error"))
    print("Offline PASS",len(actual),"full results including diagnostics, IR, C, events and output")


if __name__ == "__main__":
    main()

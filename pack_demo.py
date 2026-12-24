"""Build a standalone, editable compiler. No network, GCC or presets required."""
import base64
import json
from app import library,sound_path
from compiler import ROOT

def pack(path):
    web = ROOT / "web"
    def read(name):
        return (web/name).read_text(encoding="utf8")
    def url(file,mime):
        return "data:"+mime+";base64,"+base64.b64encode(file.read_bytes()).decode()
    lib=library()
    wav={k:url(sound_path(k),"audio/wav") for k in lib["assets"]}
    data=dict(lib=lib,wav=wav,runtime=(ROOT/"runtime.h").read_text(encoding="utf8"))
    html=read("index.html").replace("sigil.svg",url(web/"sigil.svg","image/svg+xml"))
    html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+read("style.css")+'</style>')
    html=html.replace('BEATSCRIPT　/　STUDIO','BEATSCRIPT　/　OFFLINE VM')
    scripts=["const embedded="+json.dumps(data,ensure_ascii=True).replace("<",r"\u003c")]
    for name in ["portable.js","engine.js","stage.js","music.js","locale.js","flow.js","main.js","ending.js","demo.js","orchestra.js"]:
        html=html.replace(f'<script defer src="{name}"></script>',"")
        scripts.append(read(name))
    script="</script>\n<script>".join(scripts)
    path.write_text(html.replace("</body>","<script>"+script+"</script></body>"),encoding="utf8")

if __name__=="__main__":
    pack(ROOT/"BeatCode-Offline.html")

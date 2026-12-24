'use strict'
let english=location.hash!=='#zh'
function T(zh,en){return english?en:zh}
const copyTable={
  "輸入與運算":"Input and math",
  "比較與分支":"Comparisons",
  "三種迴圈":"Three loops",
  "純函式":"Pure functions",
  "一維陣列":"Arrays",
  "集合":"Sets",
  "越界檢查":"Bounds check",
  "陣列編曲":"Array to beat",

  "音效工作室":"Sound Studio","鼓樂祭":"Drum festival","我們的樂團":"Our band",
  "點音效工作室按鈕可試聽、新增自己的錄音和編排八拍。關閉網頁前請儲存樂團檔。Demo 中請先退出展示。":"Open Sound Studio to audition sounds, record your own clips and write eight beats. Save a band file before leaving. Exit Demo first.",

  "常數折扣":"Constant call","輸入折扣":"Input call","編譯證據":"Build details",
  "Demo 共七段，按 › 依序切換範例，另有兩題口試。離開後回到原稿，展示中的修改只保留到退出。切換到另一組前會保留本步程式和輸入。":"Demo has seven sections. Use › for the next example. Two Q&A examples follow. Each step remembers your code and input. Exit restores your original draft and discards demo edits.",

  "BeatCode • 音樂編輯器": "BeatCode • BeatScript Studio",
  "音樂編輯器": "BeatScript Studio",
  "原譜音色": "Original",
  "教室打擊": "Classroom",
  "?　玩法": "? Guide",
  "♫　音效開": "♫ Sound",
  "編輯器": "Studio",
  "折扣函式": "Discount function",
  "組合函式": "Nested calls", "未使用的除法": "Unused division",
  "排班集合": "Shift planner",
  "成績分析": "Grade average",
  "購物結帳": "Checkout",
  "最大公因數": "GCD",
  "費氏數列": "Fibonacci",
  "值班查詢": "Shift lookup",
  "最佳化實驗": "Optimization",
  "集合合奏": "Set Studio",
  "八拍挑戰": "Accent grid",
  "八拍演奏": "Eight beats",
  "結算規則": "Score rule",
  "倒數節拍": "Countdown",
  "雙鍵蝕月": "Eclipse",
  "雙鍵試音": "D/K sound check",
  "診斷練習": "Find the typo",
  "輸入": "Input",
  "編譯流程": "Pipeline",
  "追蹤行號": "Trace",
  "↓　匯出": "↓ Export",
  "▶　編譯執行": "▶ Compile & run",
  "換一組輸入": "Try new input",
  "試玩八拍挑戰　→": "Open Accent grid →",
  "準備演奏": "Ready to play",
  "返回舞台": "Back to stage",
  "鼓面": "Center",
  "鼓邊": "Rim",
  "等待譜面": "Waiting for chart",
  "▶　開始演奏": "▶ Play",
  "♫　自動演奏": "♫ Auto play",
  "■　停止演奏": "■ Stop",
  "D 敲鼓面，K 敲鼓邊。手打成績決定尾奏。": "D plays the center. K plays the rim. Your score selects the ending.",
  "追蹤原始碼": "Trace a source line",
  "行號": "Line",
  "首音": "First note",
  "末音": "Last note",
  "從程式到音遊": "From source to sound",
  "折扣函式接收一個整數並回傳九折價。按編譯流程，逐步查看語法樹與中間碼。集合合奏的 A、B 兩列可以直接點擊，切換聯集、交集或差集後再聽一次。": "Discount takes an integer and returns 90% of its value. Open Pipeline to explore the tree and instructions. In Set Studio, tap positions in A and B and listen to the union, intersection or difference.",
  "先試成績分析。輸入三個整數，按「編譯執行」。每個 read 取下一個數。點原始碼一行後按「追蹤行號」，看這一行的語法樹節點、中間碼與 C。沒有 hit 時右側直接顯示輸出。": "Try Grade average with three numbers. Each read takes the next integer. Click a line, then Trace to see its tree nodes, instructions and C code. A program without notes displays its output directly.",
  "退出 Demo 後，從範例選單開啟「八拍挑戰」。金色按鈕代表 K 的拍點。先按 4，等重編完成再按 5。第 4 拍的 K 會移到第 5 拍。遮罩最右位代表第 1 拍。": "Exit Demo and select Accent grid from the examples. Gold buttons mark K beats. Tap 4, wait for the build to finish, then tap 5. The K moves from beat 4 to beat 5. The rightmost bit is beat 1.",
  "裝置自測": "Device check",
  "檢查編譯、分支、錯誤定位及音效解碼，不改動編輯內容。": "Tests compilation, branches, diagnostics and audio decoding without changing your program.",
  "選擇範例或編輯左側程式，按「編譯執行」。完成後按「開始演奏」，倒數結束，音符抵達判定線時按": "Choose an example or edit a program and compile it. Press Play. As each note crosses the line, press",
  "或": "or",
  "。同一拍能雙鍵齊按。也可以點擊下方按鈕。": ". Play both keys together for chords. You can also tap the buttons.",
  "每拍由音訊時鐘驅動，演奏失誤不會改變程式。誤差 ≤ 80 ms 得 100 分，≤ 160 ms 得 60 分，錯過得 0 分。持續按住不會連擊。自動演奏不計玩家成績。": "The audio clock drives playback. Within 80 ms earns 100 points. Above 80 through 160 ms earns 60. A miss earns zero. Holding a key cannot score twice. Auto play is unranked.",
  "選「結算規則」可查看計分程式，依序輸入總分、音符數和漏拍數。按": "Choose Score rule to inspect the program. Enter total points, note count and misses, in that order. Press",
  "停止演奏。": "to stop.",
  "hit D don 在當前拍敲鼓面，hit K ka 敲鼓邊。wait 1 才推進一拍。tempo 只能設定一次，介於 30–300。每首最多 180 秒。": "hit D don plays the center and hit K ka plays the rim. Only wait moves the beat forward. Set tempo once, between 30 and 300 BPM. Maximum chart length is 180 seconds.",
  "選「原譜音色」播放譜上指定的聲音。「教室打擊」改用敲桌與拍手聲，編譯結果保持不變。": "Original plays the samples in your chart. Classroom uses a desk tap and a clap for the two drum hits. The compiled events stay the same.",
  "輸入延遲補償": "Input offset",
  "若按下時總比畫面晚，填入正值。請先在展示機試打。切換範例會載入原始範本，可先匯出版本。": "Use a positive offset if your taps land late. Calibrate on the presentation device. Export your changes before switching examples.",
  "匯出編譯成果": "Export files",
  "音色包": "Sound pack",
  "靜音": "Mute",
  "切換全螢幕": "Toggle full screen",
  "程式編輯器": "Editor",
  "選擇範例": "Example",
  "一般程式": "Programs",
  "節奏遊戲": "Rhythm games",
  "集合運算": "Set operation",
  "編譯階段": "Compiler stages",
  "BeatScript 原始碼": "BeatScript source",
  "read 依序讀取，以空白分隔": "Space-separated integers for read",
  "節奏舞台": "Rhythm stage",
  "D 鼓面": "D Center",
  "K 鼓邊": "K Rim",
  "關閉": "Close",
  "離線編譯器": "BeatScript Studio"
}
const copyBindings=[]
for(const el of document.querySelectorAll('body *,title')){
  if(['SCRIPT','STYLE'].includes(el.tagName))continue
  for(const n of el.childNodes){
    if(n.nodeType!==3)continue
    const text=n.data,key=text.trim()
    if(copyTable[key])copyBindings.push(()=>{n.data=T(text,text.replace(key,copyTable[key]))})
  }
  for(const name of ['aria-label','placeholder','label']){
    const key=el.getAttribute(name)
    if(copyTable[key])copyBindings.push(()=>el.setAttribute(name,T(key,copyTable[key])))
  }
}
function localize(){
  const name=T('音效工作室','Sound Studio')
  document.querySelector('#openBank b').textContent=name
  document.getElementById('openBank').setAttribute('aria-label',name)
  document.documentElement.lang=english?'en':'zh-Hant'
  for(const apply of copyBindings)apply()
  document.getElementById('locale').textContent=english?'EN / ZH':'ZH / EN'
}
localize()

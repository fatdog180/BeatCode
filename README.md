# BeatCode

BeatCode compiles **BeatScript** programs into C17. A program can calculate a discount, print a set of numbers, or turn an array into a drum chart you can play on the keyboard. The editor shows the tokens, syntax tree, symbol table, intermediate instructions and generated C for the program on screen.

In **6b · Array to beat**, change the last `2` to `1`. The last note switches from **K** to **D** while its time stays at **3,500 ms**. Open **Trace** to see which `hit` and `play` produced it.

![BeatCode running the array example with GCC. Eight source values produce eight notes.](docs/array-to-beat.png)

## Run the native demo

Use Python 3.11 or newer, GCC with C17 support, and a current desktop Chrome or Edge browser. The application uses the Python standard library. The launcher starts its own local server, so there are no pip dependencies or account requirements.

Clone this repository with the commands below. If you use **Code → Download ZIP** instead, extract it, open a terminal in the folder that contains `app.py`, and start at the third command. Substitute `python3` for `python` if needed.

```sh
git clone https://github.com/fatdog180/BeatCode.git
cd BeatCode
python --version
gcc --version
python app.py --demo
```

On Windows, you can also double-click **Start Demo.cmd** with Python and GCC installed. To select a GCC executable for the current PowerShell session, set `$env:BEATCODE_GCC` to its full path before launching. For example, `$env:BEATCODE_GCC = 'C:\msys64\ucrt64\bin\gcc.exe'` selects a typical MSYS2 UCRT64 installation.

The launcher starts a local server on `127.0.0.1` and opens a random port in your browser. If the tab does not open, copy the full URL printed in the terminal, including `#demo`. Look for **Built · GCC**. Keep the terminal open and press **Ctrl+C** to stop the server.

## Reproduce a compiler result

1. Choose **05 Compilation** and **5c · Input call**. Enter `109` in the input field and click **Compile & run**. The program prints `98` because `109 * 9 / 10` uses integer division.
2. Change `x * 9` to `x * 8` in the first line, keep the input at `109`, and compile again. The result becomes `87`.
3. Open **Build details**. The generated C contains `8LL`, and `P 0 87` is the numeric print record from the executable. The optimizer must keep the multiplication because the program reads its input at run time.

![The edited discount function, optimized instructions, generated C and native print record.](docs/native-build.png)

You can also run the compiler without the browser. The first command prints `98`. The second creates a **new** output directory with `score.c`, compiler listings, `chart.json` and `chart.csv`. Pick another directory name if it already exists.

```sh
python compiler.py examples/runtime.beat --input 109
python compiler.py examples/groove.beat --out build/groove
```

## Explore the seven demo sections

Use the left rail to choose a section, then use the selector above the editor to switch examples. After an edit, press **Ctrl+Enter** or **Compile & run**.

| Section | What to try | What to look for |
| --- | --- | --- |
| 01 Input & math | Enter `7` in [basics](examples/basics.beat). | The four lines print `13`, `27`, `2` and `-2`. |
| 02 Control flow | Change `5` to `3` in [comparisons](examples/compare.beat), then run [three loops](examples/loops.beat) with `3`. | The branch switches to `RETRY`. The loops print `0`, `6` and `8`. |
| 03 Functions & arrays | Try [function composition](examples/functions.beat), [array updates](examples/arrays.beat) and [bounds](examples/bounds.beat). | The function leaves `x` unchanged. Array index `3` triggers a line 4 error. Index `2` returns `7`. |
| 04 Sets | Switch [sets](examples/sets.beat) from `union` to `intersect` or `diff`. | The members change from `1 4 5 7` to `4` or `1 7`. |
| 05 Compilation | Fix `ak` to `ka` in [5a](examples/broken.beat). Compare the [constant](examples/fixed.beat) and [input](examples/runtime.beat) calls. | A spelling error stops the build. A constant can be folded before execution. |
| 06 Music from data | Change the set operation in [6a](examples/setlab.beat), then click the last key above the chart in [6b](examples/groove.beat). | In 6a, K accents follow set membership. In 6b, one array edit changes just one note. |
| 07 Live performance | Press **Play** and alternate **D** and **K** on the [eight-beat chart](examples/ritual.beat). | A [second BeatScript program](examples/ending.beat) picks the ending from the points, note count and misses. **Auto play** skips scoring. |

**Exit** returns to the regular studio and discards demo-only edits. Start directly in the studio with `python app.py`. Use **EN / ZH** to change languages. The **Sound Studio** lets you import or record short sounds and save your own project as a local `.rbeat` file.

## Run without GCC

```sh
python pack_demo.py
```

Open `Demo.html` next to the resulting `BeatCode-Offline.html`, or copy the generated HTML by itself and open it on another device. The single file contains an editable JavaScript compiler and virtual machine. It can show and export C, but it executes optimized intermediate instructions in the browser. Use the native launcher above to run GCC.

## How it works

- [syntax.py](syntax.py) tokenizes the source and builds a syntax tree with line numbers.
- [ir.py](ir.py) checks names and types, expands functions and tracks, then folds constants and removes unused moves.
- [compiler.py](compiler.py) and [runtime.h](runtime.h) generate C17, compile in a temporary directory and read the executable's output.
- [web/portable.js](web/portable.js) implements the browser compiler and VM. Both players use this VM for the short score rule after manual play.
- [web/engine.js](web/engine.js) judges taps against the audio clock. [web/music.js](web/music.js) schedules the samples.

See the [language reference](docs/BeatScript.md) for syntax, limits and execution records.

### Audio and local data

This distribution includes 11 short, project-made synthetic effects. The public drum kit and result cues sound different from the classroom demo. The chart timings and score rules are the same. No third-party game samples, meme clips, backing tracks or personal recordings are bundled. Only import audio you have permission to use. Saved band files can contain audio, file names and code, so review them before sharing.

## Verify the implementation

```sh
python test_beat.py --native
python test_beat.py
```

The first command compares native builds with and without BeatScript optimization. The second also requires Node.js and compares the browser compiler's results with the native results. The suite covers 83 cases, including all 30 examples, expected errors, line mappings and all three endings.

Optional UI tests use the Playwright package for Node.js and an installed Chrome browser. Generate the offline HTML first. Set `BEATCODE_BROWSER=msedge` to test Edge instead.

```sh
node test_ui.cjs qa/native --gcc
node test_ui.cjs qa/offline
```

The release was checked on Windows with Python 3.13, GCC 16.1, Node.js 24, Chrome and Edge. Other operating systems have not been verified here.

## Checks and releases

[Download the latest offline HTML](https://github.com/fatdog180/BeatCode/releases/latest/download/BeatCode-Offline.html) and open it in Chrome or Edge. No installer is needed.

Use a short-lived branch and a pull request into main. [BeatCode checks](https://github.com/fatdog180/BeatCode/actions/workflows/verify.yml) runs on Windows for pull requests and changes to main. It compares GCC and VM results, rebuilds the offline file and checks the embedded scripts, runtime and sound references. Run the same checks locally with the following commands.

```sh
python test_beat.py
python pack_demo.py
node check_demo.cjs
```

Before publishing, run the optional browser tests above on the release candidate. After the main checks pass, tag the tested commit and attach the verified BeatCode-Offline.html and SHA256SUMS.txt to its GitHub Release. Publication is manual. On Windows, compare the output of `Get-FileHash .\BeatCode-Offline.html` with the checksum.

"""BeatScript -> TAC -> C17 -> executable -> chart. Standard library only."""
import argparse
import json
import os
import re
from pathlib import Path
import shutil
import subprocess
import tempfile
from syntax import Diagnostic, Parser, tokenize
from ir import Lower, MATH, fold, remove_dead_moves

ROOT = Path(__file__).resolve().parent


def operand(x):
    return f"({x}LL)" if isinstance(x, int) else x


def generate(code):
    messages, body, registers = [], [], []
    for ins in code:
        op, args, line = ins.op, ins.args, ins.line
        if op == "array":
            stmt = f"int64_t {args[0]}[{args[1]}];"
        elif op == "load":
            dst, ref, ix, size = args
            registers.append(dst)
            stmt = f"{dst} = {ref}[index_of({operand(ix)}, {size}, {line})];"
        elif op == "store":
            ref, ix, val, size = args
            stmt = f"{ref}[index_of({operand(ix)}, {size}, {line})] = {operand(val)};"
        elif op == "read":
            if args[0] not in registers:
                registers.append(args[0])
            stmt = f"{args[0]} = read_value({line});"
        elif op in MATH or op in ("mov", "contains"):
            dst = args[0]
            if dst not in registers:
                registers.append(dst)
            x = operand(args[1])
            if op == "mov":
                value = x
            elif op == "contains":
                value = f"contains({x}, {operand(args[2])})"
            elif op == "/":
                value = f"divide({x}, {operand(args[2])}, {line})"
            else:
                value = f"checked({x} {op} {operand(args[2])}, {line})"
            stmt = f"{dst} = {value};"
        elif op == "label":
            stmt = f"{args[0]}: ;"
        elif op == "goto":
            stmt = f"goto {args[0]};"
        elif op == "ifZero":
            stmt = f"if (!{operand(args[0])}) goto {args[1]};"
        elif op == "tick":
            stmt = f'if (++steps > 10000) fail({line}, "loop limit exceeded");'
        elif op == "nonnegative":
            stmt = f'if ({args[0]} < 0) fail({line}, "negative repeat count");'
        elif op in ("tempo", "wait"):
            fn = "tempo" if op == "tempo" else "advance"
            stmt = f"{fn}({operand(args[0])}, {line});"
        elif op == "hit":
            key, sample, call = args
            stmt = f"""hit('{key}', "{sample}", {line}, {call});"""
        elif op == "message":
            # Never paste user strings into generated C.
            messages.append(args[0])
            stmt = f"output({len(messages)}, 0, {line});"
        elif op == "print":
            stmt = f"output(0, {operand(args[0])}, {line});"
        else:
            raise AssertionError(op)
        body.append(f"    {stmt}  /* L{line} */")
    declarations = [f"    int64_t {v} = 0;" for v in registers]
    program = ["int main(void){", *declarations, *body,
               '    printf("E %d %d\\n", bpm, beat + (mask != 0));', "    return 0;", "}"]
    return "\n".join(program) + "\n", messages


def translate(src, optimize=True):
    try:
        tokens = list(tokenize(src))
        ast = Parser(tokens).block(top=True)
        lower = Lower()
        raw = lower.lower(ast)
        propagated = list(fold(raw))
        optimized = remove_dead_moves(propagated)
        main, messages = generate(optimized if optimize else raw)
        views = {
            "Tokens": "\n".join(f"L{t.line:02}   {t.kind:8} {t.value}"
                                for t in tokens if t.kind not in ("EOF", "NL")),
            "AST": "\n".join(ast.tree()),
            "Symbols": "\n".join(lower.symbols),
            "TAC": "\n".join(map(str, raw)),
            "Propagated": "\n".join(map(str, propagated)),
            "Folded": "\n".join(map(str, optimized)),
            "C": main + "\n/* Runtime */\n" + (ROOT / "runtime.h").read_text(encoding="utf8")
        }
    except RecursionError:
        raise Diagnostic("Parser", 1, "nesting too deep") from None
    return views, messages


def gcc_path():
    for name in (os.environ.get("BEATCODE_GCC"), shutil.which("gcc"),
                 r"C:\msys64\ucrt64\bin\gcc.exe"):
        if name and Path(name).is_file():
            return str(Path(name).resolve())
    raise Diagnostic("GCC", 1, "GCC missing. Set BEATCODE_GCC or PATH")


def parse_inputs(inputs):
    if not isinstance(inputs, str) or len(inputs) > 16000:
        raise Diagnostic("Input", 1, "input exceeds 16000 characters")
    words = inputs.split()
    for w in words:
        if not re.fullmatch(r"[+-]?[0-9]{1,10}", w) or not -2147483648 <= int(w) <= 2147483647:
            raise Diagnostic("Input", 1, "enter int32 values separated by spaces")
    return " ".join(words).encode("ascii")


def execute(c_source, inputs=""):
    data = parse_inputs(inputs)
    gcc = gcc_path()
    env = os.environ.copy()
    env["PATH"] = str(Path(gcc).parent) + os.pathsep + env.get("PATH", "")
    with tempfile.TemporaryDirectory(prefix="beat-") as folder:
        target = Path(folder) / "score.exe"
        opts = dict(cwd=folder, stdin=subprocess.DEVNULL, capture_output=True, env=env,
                    creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        Path(folder, "score.c").write_text(c_source, encoding="ascii")
        try:
            # MinGW's assembler can misread non-ASCII absolute temp paths.
            # Relative object names stay inside this run's private directory.
            flags = ["-std=c17", "-O0"]
            if os.name == "nt":
                flags.append("-save-temps=obj")
            build = subprocess.run([gcc, *flags, "score.c", "-o", "score.exe"],
                                   timeout=15, **opts)
            if build.returncode:
                raise Diagnostic("GCC", 1, build.stderr.decode(errors="replace")[:600])
            del opts["stdin"]
            run = subprocess.run([str(target)], input=data, timeout=3, **opts)
        except (OSError, subprocess.TimeoutExpired) as e:
            raise Diagnostic("Execute", 1, str(e)) from None
        if run.returncode:
            line, _, why = run.stderr.decode(errors="replace").strip().partition(" ")
            raise Diagnostic("Runtime", int(line) if line.isdigit() else 1, why or "execution failed")
        return run.stdout.decode("ascii").splitlines()


def compile_song(src, optimize=True, inputs="", *, include_records=False):
    views, messages = translate(src, optimize)
    # Keep all user data out of C. Only indices, whitelisted sounds and internal
    # register/label names reach the generated translation unit.
    main, runtime = views["C"].split("\n/* Runtime */\n")
    source = runtime + "\n" + main
    lines = execute(source, inputs)
    if not lines or not lines[-1].startswith("E "):
        raise Diagnostic("Runtime", 1, "incomplete event stream")
    bpm, length = map(int, lines[-1].split()[1:])
    events, prints = [], []
    for record in lines[:-1]:
        tag, *f = record.split()
        if tag == "P":
            prints.append(messages[int(f[0])-1] if int(f[0]) else f[1])
        elif tag == "H":
            beat, key, sound, line, call = f
            events.append(dict(beat=int(beat), ms=round(int(beat)*60000/bpm, 5),
                               key=key, sound=sound, line=int(line), call=int(call)))
    views["Chart"] = "ms          key  sound     line / play\n" + "\n".join(
        f"{e['ms']:10.3f}   {e['key']}   {e['sound']:8}   L{e['line']}" +
        (f" / L{e['call']}" if e["call"] else "") for e in events)
    views["Output"] = "\n".join(prints)
    return dict(events=events, bpm=bpm, beats=length, duration=length*60/bpm,
                prints=prints, views=views, cSource=source,
                **({"nativeRecords": lines} if include_records else {}))


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("file", type=Path)
    cli.add_argument("--input", default="", help="space separated int32 values for read")
    cli.add_argument("--no-fold", action="store_true")
    cli.add_argument("--out", type=Path, help="new directory for C source, chart, CSV and compiler listings")
    args = cli.parse_args()
    try:
        song = compile_song(args.file.read_text(encoding="utf-8-sig"), not args.no_fold, args.input)
        if args.out:
            args.out.mkdir(parents=True, exist_ok=False)
            (args.out / "score.c").write_text(song["cSource"], encoding="ascii")
            for key, text in song["views"].items():
                (args.out / (key+".txt")).write_text(text, encoding="utf8")
            chart = {k:v for k,v in song.items() if k not in ("views","cSource")}
            (args.out / "chart.json").write_text(json.dumps(chart, indent=2, ensure_ascii=False), encoding="utf8")
            csv = "ms,key,sound,line,call\n" + "".join(
                "{ms},{key},{sound},{line},{call}\n".format(**e) for e in song["events"])
            (args.out / "chart.csv").write_text(csv, encoding="utf8")
        for text in song["prints"]:
            print(text)
        if song["events"]:
            print(f"{song['bpm']} BPM | {len(song['events'])} notes | {song['duration']:.3f} s")
    except (Diagnostic, OSError) as err:
        cli.exit(1, f"{err}\n")

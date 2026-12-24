# BeatScript language reference

BeatScript is a small imperative language with pure integer functions. It uses the same arithmetic, variables and control flow for text programs and drum charts. [Back to the quick start](../README.md).

## Values and control flow

[Input and math](../examples/basics.beat) demonstrates `let`, `read`, reassignment, `print` and parentheses. Names are case sensitive. Start a name with an ASCII letter or an underscore. A `#` outside a string starts a comment. Write consecutive statements on separate lines.

- Integers are signed 32-bit values. Division truncates toward zero, so `-7 / 3` yields `-2`. Overflow and division by zero produce diagnostics.
- Parentheses and unary minus bind before multiplication and division, then addition and subtraction, then comparisons and membership. Binary operators at the same level associate left to right.
- `read x` consumes the next space-separated integer and writes it to an existing scalar. `print` accepts an integer expression or a quoted literal. There are no string variables.
- Comparisons `==`, `!=`, `<`, `<=`, `>` and `>=` return `0` or `1`. In `if` and `while`, zero is false.
- `repeat n` evaluates its count once. The count must be nonnegative. `while` checks the condition each time. `for i = lo to hi` evaluates both bounds once and includes both endpoints. Its local index is read-only. An empty range runs zero times.

## Pure functions

```text
fn discount(x) { return x * 9 / 10 }
let total = 0
read total
print discount(total)
```

A top-level `fn` takes zero, one or two integer arguments and returns a single expression. A function may use its parameters and call earlier functions. It cannot modify the caller, read a mutable global array directly, perform I/O or call itself. You may pass the value of an array element as an argument. The compiler expands calls before optimization.

The [constant call](../examples/fixed.beat) can be reduced to a constant. The [input call](../examples/runtime.beat) needs a runtime value. An unused division can still fail, so the optimizer retains it in the [division example](../examples/trap.beat).

## Arrays and sets

| Feature | Integer array | Pattern set |
| --- | --- | --- |
| Declaration | `let a = [3,3,7]` | `pattern A = {1,4,7}` |
| Representation | Fixed, nonempty, one-dimensional sequence | Compile-time eight-bit mask |
| Access | `a[0]`, `a[i] = x`, `len(a)` | `i in A`, `A union B`, `A intersect B`, `A diff B` |
| Bounds | Indices run from zero through length minus one. Reads and writes check the index. | Members are unique integers from 1 to 8. An empty set is valid. |
| When values change | Elements can change while the program runs. | Set expressions are resolved during compilation. A membership query can use runtime input. |

Position `4` maps to bit `3`. In [Set Studio](../examples/setlab.beat), `A = {1,4,7}` and `B = {4,5}` select four K accents under union. Intersection leaves only beat 4. The D pulse plays on all eight beats.

## Tracks and time

Use a top-level `track` to name a sequence of `hit`, `wait` or earlier `play` operations. A track can have one timing parameter. A `play` expands that sequence at the call site. A `fn` returns an integer, while a `track` emits events or advances time.

- `tempo` sets a speed from 30 to 300 BPM before the first hit or wait. The default is 120.
- `hit D don` places a center hit at the current beat. `hit K ka` places a rim hit. A D and a K can share a beat. A duplicate key on one beat is an error.
- `wait 1` advances by one beat. A note at zero-based beat `b` is scheduled at `b * 60000 / bpm` milliseconds.
- In [Array to beat](../examples/groove.beat), the last note is at `7 * 60000 / 120 = 3500` ms. **Trace** shows the line that defines the hit and the line that plays the track.

The bundled identifiers are `don`, `ka`, `bigdon`, `roll`, `keys`, `swing`, `strike`, `drum`, `desk`, `clap` and `pop`. The result names `sad` and `fullcombo` default to `pop` and `strike`. The slots `take1` through `take4` start with `don`, `ka`, `desk` and `clap`. Supply samples for `s01` through `s40` before playback. These assignments are separate from the compiled timing and key fields.

## How scoring uses BeatScript

For a manually played chart containing only D/`don` and K/`ka`, each note awards 100 points within 80 ms, 60 points within 160 ms, or zero for a miss. The player passes three integers to [ending.beat](../examples/ending.beat) in the browser VM.

| Points, notes, misses | Integer score | Printed sound identifier |
| --- | --- | --- |
| `460 8 3` | 57 | `sad` |
| `480 8 2` | 60 | `bigdon` |
| `480 8 0` | 60 | `fullcombo` |

**Auto play** skips this rule. The **Score rule** example runs an editable copy. To change the rule used by the player, edit `examples/ending.beat` and reload the native page or rebuild the offline HTML.

## Compiler output and limits

The native route emits C17, builds it with GCC and runs it in a temporary directory. The frontend stores source lines on tokens and syntax nodes. Lowering produces three-address code. The optimizer propagates known values, folds safe operations, prunes unreachable instructions and removes unused copies. Use `--no-fold` on the command line to compare the unoptimized build.

| Native record | Meaning |
| --- | --- |
| `P 0 87` | Print the integer 87. A nonzero message ID identifies a string literal. |
| `H 7 K ka 7 13` | A K event at beat index 7, defined at line 7 and played at line 13. |
| `E 120 8` | End of a chart with 120 BPM and eight beats. |

The browser compiler runs the optimized instructions in its own VM. It can emit a C listing even without GCC. See [test_beat.py](../test_beat.py) for the differential tests.

Programs are limited to 16,000 source characters, 3,000 expanded instructions, 10,000 loop steps, 256 print operations, 1,024 notes and 180 seconds per chart. The launcher is intended for local use with trusted programs. Keep it on the loopback interface.

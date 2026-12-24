"""Checked AST -> linear three-address code (TAC) -> folded TAC."""
from dataclasses import dataclass
import operator
from syntax import Diagnostic

# Result cues and take slots share short percussion effects until replaced.
INSTRUMENTS = "don ka bigdon roll keys swing strike drum desk clap pop".split()
DEFAULT_SAMPLES = {"sad": "pop", "fullcombo": "strike", "take1": "don",
                   "take2": "ka", "take3": "desk", "take4": "clap"}
BUILTINS = INSTRUMENTS + list(DEFAULT_SAMPLES)
SLOTS = [f"s{i:02d}" for i in range(1, 41)]
SOUNDS = BUILTINS + SLOTS
MATH = {"+": operator.add, "-": operator.sub, "*": operator.mul,
        "/": lambda a, b: (abs(a) // abs(b)) * (-1 if (a < 0) != (b < 0) else 1),
        "==": operator.eq, "!=": operator.ne, "<": operator.lt, ">": operator.gt,
        "<=": operator.le, ">=": operator.ge}


@dataclass(frozen=True)
class Instruction:
    op: str
    args: tuple
    line: int

    def __str__(self):
        args = list(map(str, self.args))
        if self.op in MATH:
            dest, x, y = args
            text = f"{dest} = {x} {self.op} {y}"
        elif self.op == "mov":
            text = f"{args[0]} = {args[1]}"
        elif self.op == "label":
            text = args[0] + ":"
        elif self.op == "message":
            text = f'print "{args[0]}"'
        else:
            text = " ".join([self.op] + args)
        return f"L{self.line:02}   {text}"


class Lower:
    def __init__(self):
        self.code = []
        self.vars = {}
        self.arrays = {}
        self.tracks = {}
        self.patterns = {}
        self.functions = {}
        self.local = {}
        self.symbols = []
        self.ids = 0
        self.expansions = 0
        self.call_site = 0
        self.tempo_set = False

    def fresh(self, prefix):
        self.ids += 1
        return f"{prefix}{self.ids}"

    def fail(self, n, message):
        raise Diagnostic("Checker", n.line, message)

    def emit(self, n, op, *args):
        if len(self.code) >= 3000:
            self.fail(n, "expanded code exceeds 3000 instructions")
        self.code.append(Instruction(op, args, n.line))

    def lookup(self, n, name):
        if name in self.local:
            return self.local[name]
        if name in self.arrays:
            self.fail(n, f"expected an integer, found array {name}. Use {name}[i] or len({name})")
        if name not in self.vars:
            self.fail(n, f"undeclared variable {name}, declare it with let first")
        return self.vars[name]

    def callee(self, call):
        name, *args = call.args
        if name not in self.functions:
            self.fail(call, f"unknown function {name} (declare first, no recursion)")
        ret, params = self.functions[name]
        if len(args) != len(params):
            self.fail(call, f"{name} expects {len(params)} argument(s)")
        return ret, params

    def function(self, n):
        name, ret, *params = n.args
        if name == "len":
            self.fail(n, "len is reserved for arrays")
        if name in self.functions:
            self.fail(n, f"duplicate function {name}")
        if len(params) > 2 or len(params) != len(set(params)):
            self.fail(n, "use at most two distinct parameters")

        # Validate even unused functions. Do not emit a body or evaluate it here.
        def check(x):
            if x.op == "id" and x.args[0] not in params:
                self.fail(x, f"function may only read parameters, found {x.args[0]}")
            if x.op == "load" or (x.op == "call" and x.args[0] == "len"):
                self.fail(x, "pass array elements as arguments")
            if x.op == "call":
                self.callee(x)
            if x.op == "in":
                left, right = x.args
                if right.op != "id" or right.args[0] not in self.patterns:
                    self.fail(x, "expected a declared pattern after in")
                check(left)
            else:
                for item in x.args:
                    if hasattr(item, "op"):
                        check(item)
        check(ret)
        self.functions[name] = ret, params
        self.symbols.append(f"{name}({', '.join(params)})  · fn → int32  · L{n.line}")

    def inline(self, n):
        ret, params = self.callee(n)
        caller, bindings = self.local, {}
        for param, arg in zip(params, n.args[1:]):
            operand = self.expr(arg)
            bindings[param] = self.fresh("a")
            self.emit(n, "mov", bindings[param], operand)
        self.expansions += 1
        if self.expansions > 4000:
            self.fail(n, "expansion limit exceeded")
        self.local = bindings
        result = self.expr(ret.args[0])
        self.local = caller
        target = self.fresh("f")
        self.emit(ret, "mov", target, result)
        return target

    def array_info(self, n, name):
        if name not in self.arrays:
            self.fail(n, f"expected an array, found {name}")
        return self.arrays[name]

    def expr(self, n):
        if n.op == "call" and n.args[0] == "len":
            if len(n.args) != 2 or n.args[1].op != "id":
                self.fail(n, "len expects one array name")
            return self.array_info(n, n.args[1].args[0])[1]
        if n.op == "load":
            ref, size = self.array_info(n, n.args[0])
            ix = self.expr(n.args[1])
            dest = self.fresh("t")
            self.emit(n, "load", dest, ref, ix, size)
            return dest
        if n.op == "call":
            return self.inline(n)
        if n.op == "int":
            return n.args[0]
        if n.op == "id":
            return self.lookup(n, n.args[0])
        if n.op == "in":
            left, right = n.args
            if right.op != "id" or right.args[0] not in self.patterns:
                self.fail(n, "expected a declared pattern after in")
            value = self.expr(left)
            dest = self.fresh("t")
            self.emit(n, "contains", dest, value, self.patterns[right.args[0]])
            return dest
        a, b = map(self.expr, n.args)
        dest = self.fresh("t")
        self.emit(n, n.op, dest, a, b)
        return dest

    def check_hit(self, n):
        key, sound = n.args
        if key not in ("D", "K"):
            self.fail(n, f"unknown key {key}, use D or K")
        if sound not in SOUNDS:
            suggestion = next((name for name in SOUNDS if swapped(sound, name)), None)
            hint = f"Did you mean {suggestion}?" if suggestion else "See the sound bank."
            self.fail(n, f"unknown sound {sound}. {hint}")

    def define(self, n):
        name, body, *params = n.args
        if name in self.tracks:
            self.fail(n, f"duplicate track {name}")
        # Tracks are hygienic rhythm macros. Calling only prior definitions
        # makes the expansion graph acyclic, even for unused declarations.
        for cmd in body.args:
            if cmd.op == "hit":
                self.check_hit(cmd)
                continue
            if cmd.op == "play":
                if cmd.args[0] not in self.tracks:
                    self.fail(cmd, "tracks can only call earlier tracks")
                self.check_args(cmd)
                values = cmd.args[1:]
            elif cmd.op == "wait":
                values = cmd.args
            else:
                self.fail(cmd, "track allows only hit, wait and play")
            for v in values:
                if not (v.op == "int" and v.args[0] >= 0 or v.op == "id" and v.args[0] in params):
                    self.fail(cmd, "track expects a nonnegative literal or its own parameter")
        self.tracks[name] = body, params
        signature = name + ("(" + params[0] + ")" if params else "")
        self.symbols.append(f"{signature}  · track  · L{n.line}")

    def check_args(self, n):
        if len(n.args) - 1 != len(self.tracks[n.args[0]][1]):
            self.fail(n, "wrong argument count for track")

    def set_value(self, node):
        if node.op == "ref":
            name = node.args[0]
            if name not in self.patterns:
                self.fail(node, f"unknown pattern {name}")
            return self.patterns[name]
        if node.op == "set8":
            mask = 0
            for b in node.args:
                if not 1 <= b <= 8 or mask & (1 << (b-1)):
                    self.fail(node, "positions must be distinct and within 1..8")
                mask |= 1 << (b-1)
            return mask
        a, b = map(self.set_value, node.args)
        if node.op == "union":
            return a | b
        if node.op == "intersect":
            return a & b
        return a & ~b

    def lower_pattern(self, n):
        name, value = n.args
        if name in self.arrays or name in self.patterns or name in self.vars:
            self.fail(n, f"duplicate declaration {name}")
        mask = self.patterns[name] = self.set_value(value)
        self.symbols.append(f"{name}  · pattern  · mask {mask} ({mask:08b})  · L{n.line}")

    def lower_range(self, node):
        """Inclusive bounds, captured once. Never increment INT_MAX."""
        name, first, last, body = node.args
        if name in self.arrays or name in self.vars or name in self.local or name in self.patterns:
            self.fail(node, f"duplicate declaration {name}")
        index, limit = self.fresh("i"), self.fresh("b")
        self.emit(node, "mov", index, self.expr(first))
        self.emit(node, "mov", limit, self.expr(last))
        start, end = self.fresh("L"), self.fresh("L")
        allowed, more = self.fresh("t"), self.fresh("t")
        self.emit(node, "<=", allowed, index, limit)
        self.emit(node, "ifZero", allowed, end)
        self.emit(node, "label", start)
        self.emit(node, "tick")
        self.symbols.append(f"{name}  · for index (read-only)  · {index}  · L{node.line}")
        self.local[name] = index
        self.lower(body)
        del self.local[name]
        self.emit(node, "<", more, index, limit)
        self.emit(node, "ifZero", more, end)
        self.emit(node, "+", index, index, 1)
        self.emit(node, "goto", start)
        self.emit(node, "label", end)

    def lower(self, block):
        for n in block.args:
            self.expansions += 1
            if self.expansions > 4000:
                self.fail(n, "expansion limit exceeded")
            op, a = n.op, n.args
            top = block.op == "program"
            if op in ("let", "array", "track", "tempo", "pattern", "fn") and not top:
                self.fail(n, f"{op} is only allowed at the top level")
            if op in ("set", "read") and a[0] in self.local:
                self.fail(n, f"for index {a[0]} is read-only")
            if op == "array":
                name, *items = a
                if name in self.vars or name in self.arrays or name in self.patterns:
                    self.fail(n, f"duplicate declaration {name}")
                ref = self.fresh("arr")
                size = len(items)
                self.emit(n, "array", ref, size)
                for i, item in enumerate(items):
                    self.emit(n, "store", ref, i, self.expr(item), size)
                self.arrays[name] = ref, size
                self.symbols.append(f"{name}  · int32[{size}]  · {ref}  · L{n.line}")
            elif op == "store":
                ref, size = self.array_info(n, a[0])
                self.emit(n, "store", ref, self.expr(a[1]), self.expr(a[2]), size)
            elif op == "for":
                self.lower_range(n)
            elif op == "fn":
                self.function(n)
            elif op == "read":
                self.emit(n, op, self.lookup(n, a[0]))
            elif op == "pattern":
                self.lower_pattern(n)
            elif op == "track":
                self.define(n)
            elif op == "play":
                if a[0] not in self.tracks:
                    self.fail(n, f"undefined track {a[0]}")
                self.check_args(n)
                body, params = self.tracks[a[0]]
                outer, scope = self.call_site, self.local
                if params:
                    arg = self.expr(a[1])
                    local = self.fresh("p")
                    self.emit(n, "mov", local, arg)
                    self.local = {params[0]: local}
                else:
                    self.local = {}
                self.call_site = outer or n.line
                self.lower(body)
                self.local = scope
                self.call_site = outer
            elif op == "let":
                name, init = a
                if name in self.arrays or name in self.vars or name in self.patterns:
                    self.fail(n, f"duplicate declaration {name}")
                value = self.expr(init)
                dest = self.vars[name] = self.fresh("v")
                self.symbols.append(f"{name}  · int32  · {dest}  · L{n.line}")
                self.emit(n, "mov", dest, value)
            elif op == "set":
                self.emit(n, "mov", self.lookup(n, a[0]), self.expr(a[1]))
            elif op == "hit":
                self.check_hit(n)
                self.emit(n, "hit", *a, self.call_site)
            elif op == "message":
                self.emit(n, op, a[0])
            elif op in ("wait", "tempo", "print"):
                if op == "tempo":
                    if self.tempo_set:
                        self.fail(n, "set tempo only once")
                    self.tempo_set = True
                self.emit(n, op, self.expr(a[0]))
            elif op == "if":
                other = self.fresh("L")
                self.emit(n, "ifZero", self.expr(a[0]), other)
                self.lower(a[1])
                if len(a) == 3:
                    end = self.fresh("L")
                    self.emit(n, "goto", end)
                    self.emit(n, "label", other)
                    self.lower(a[2])
                    other = end
                self.emit(n, "label", other)
            elif op in ("repeat", "while"):
                start, end = self.fresh("L"), self.fresh("L")
                if op == "repeat":
                    counter = self.fresh("r")
                    self.emit(n, "mov", counter, self.expr(a[0]))
                    self.emit(n, "nonnegative", counter)
                self.emit(n, "label", start)
                condition = counter if op == "repeat" else self.expr(a[0])
                self.emit(n, "ifZero", condition, end)
                self.emit(n, "tick")
                self.lower(a[1])
                if op == "repeat":
                    self.emit(n, "-", counter, counter, 1)
                self.emit(n, "goto", start)
                self.emit(n, "label", end)
            else:
                raise AssertionError(op)
        return self.code


def fold(code):
    """Propagate within a basic block. Retain writes visible after a join."""
    known, result = {}, []
    def value(x):
        return known.get(x, x)
    for ins in code:
        op, args = ins.op, ins.args
        d = args[0] if args else None
        if op in MATH or op == "contains":
            x, y = map(value, args[1:])
            known.pop(d, None)
            if d.startswith("t") and isinstance(x, int) and isinstance(y, int):
                if op != "/" or y:
                    val = (int(1 <= x <= 8 and (y >> (x-1)) & 1) if op == "contains"
                           else int(MATH[op](x, y)))
                    if -2147483648 <= val <= 2147483647:
                        known[d] = val
                        continue
            args = (d, x, y)
        elif op == "mov":
            x = value(args[1])
            known.pop(d, None)
            if isinstance(x, int):
                known[d] = x
            args = (d, x)
        elif op == "store":
            args = (d, value(args[1]), value(args[2]), args[3])
        elif op == "load":
            args = (d, args[1], value(args[2]), args[3])
        elif op == "read":
            known.pop(d, None)
        elif op in ("print", "tempo", "wait"):
            args = (value(d),)
        elif op == "ifZero":
            cond = value(d)
            known.clear()
            if isinstance(cond, int):
                if cond:
                    continue
                op, args = "goto", args[1:]
        elif op in ("label", "goto"):
            known.clear()
        result.append(Instruction(op, args, ins.line))

    # Retain only instructions reachable from entry, including loop back edges.
    labels = {i.args[0]: k for k, i in enumerate(result) if i.op == "label"}
    live, todo = set(), [0]
    while todo:
        pc = todo.pop()
        if pc >= len(result) or pc in live:
            continue
        live.add(pc)
        ins = result[pc]
        if ins.op in ("goto", "ifZero"):
            todo.append(labels[ins.args[-1]])
        if ins.op != "goto":
            todo.append(pc + 1)
    yield from (i for k, i in enumerate(result) if k in live)


def swapped(a, b):
    if len(a) != len(b):
        return False
    i = next((k for k, (x, y) in enumerate(zip(a, b)) if x != y), len(a))
    return i + 1 < len(a) and a[i:i+2][::-1] == b[i:i+2] and a[i+2:] == b[i+2:]


def remove_dead_moves(code):
    """Scan a block backwards. Only mov is guaranteed to have no observable effect."""
    kept, exceptions = [], set()
    # At program exit no register escapes. At a block boundary conservatively
    # assume every register is live. Exceptions invert that default per name.
    live_by_default = False
    for ins in reversed(code):
        op, args = ins.op, ins.args
        if op in ("label", "goto", "ifZero"):
            live_by_default = True
            exceptions.clear()
        if op in MATH or op in ("mov", "read", "contains", "load"):
            dest, *uses = args
            if op == "mov" and live_by_default == (dest in exceptions):
                continue
            (exceptions.add if live_by_default else exceptions.discard)(dest)
        elif op == "store":
            uses = args[1:3]
        elif op in ("array", "hit"):
            uses = ()
        elif op in ("message", "label", "goto"):
            uses = ()
        else:
            uses = args[:1]
        for src in uses:
            if isinstance(src, str):
                (exceptions.discard if live_by_default else exceptions.add)(src)
        kept.append(ins)
    return kept[::-1]

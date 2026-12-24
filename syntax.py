"""BeatScript front end. Every token and AST node keeps its source line."""
from dataclasses import dataclass
import re


class Diagnostic(ValueError):
    def __init__(self, stage, line, message):
        super().__init__(f"{stage} · L{line} · {message}")
        self.stage, self.line = stage, line


@dataclass(frozen=True)
class Token:
    kind: str
    value: str
    line: int


@dataclass(frozen=True)
class Node:
    op: str
    line: int
    args: tuple = ()

    def tree(self, indent=""):
        parts = [str(a) for a in self.args if not isinstance(a, Node)]
        children = [a for a in self.args if isinstance(a, Node)]
        yield f"{indent}{self.op} {' '.join(parts)}  · L{self.line}"
        for child in children:
            yield from child.tree(indent + "  ")


KEYWORDS = set("let if else while repeat for to print tempo hit wait track play read pattern in fn return union intersect diff".split())
LEXEME = re.compile(r'(?P<SKIP>[ \t]+|#[^\n]*)|(?P<NL>\n)|(?P<INT>[0-9]+)'
                    r'|(?P<ID>[A-Za-z_][A-Za-z_0-9]*)|(?P<STRING>"[^"\n]*")'
                    r'|(?P<OP>==|!=|<=|>=|[+*/(){},=<>\[\]-])|(?P<BAD>.)')


def tokenize(src):
    if len(src) > 16000:
        raise Diagnostic("Lexer", 1, "source exceeds 16000 characters")
    line = 1
    for m in LEXEME.finditer(src.replace("\r\n", "\n").replace("\r", "\n")):
        kind, value = m.lastgroup, m.group()
        if kind == "SKIP":
            continue
        if kind == "BAD" or "\0" in value:
            raise Diagnostic("Lexer", line, "invalid character or unclosed string")
        if kind == "ID" and value in KEYWORDS:
            kind = "KW"
        yield Token(kind, value, line)
        if kind == "NL":
            line += 1
    yield Token("EOF", "", line)


PRECEDENCE = {"in": 1, "==": 1, "!=": 1, "<": 1, ">": 1, "<=": 1, ">=": 1,
              "+": 2, "-": 2, "*": 3, "/": 3}


class Parser:
    def __init__(self, tokens):
        self.tokens = tokens
        self.pos = 0

    @property
    def here(self):
        return self.tokens[self.pos]

    def fail(self, message):
        found = self.here.value.strip() or self.here.kind
        raise Diagnostic("Parser", self.here.line, f"{message}, found {found}")

    def take(self, value=None, kind=None):
        t = self.here
        if value is not None and t.value != value or kind and t.kind != kind:
            self.fail(f"expected {value or kind}")
        self.pos += 1
        return t.value

    def lines(self):
        while self.here.kind == "NL":
            self.take()

    def expression(self, minimum=1):
        t = self.here
        if t.value == "(":
            self.take()
            left = self.expression()
            self.take(")")
        elif t.value == "-":
            self.take()
            if self.here.kind == "INT" and self.here.value == "2147483648":
                self.take()
                left = Node("int", t.line, (-2147483648,))
            else:
                left = Node("-", t.line, (Node("int", t.line, (0,)), self.expression(4)))
        elif t.kind == "INT":
            if len(t.value) > 10:
                self.fail("integer literal exceeds 10 digits")
            if int(t.value) > 2147483647:
                self.fail("outside the int32 range")
            left = Node("int", t.line, (int(self.take()),))
        elif t.kind == "ID":
            name = self.take()
            if self.here.value == "[":
                self.take()
                left = Node("load", t.line, (name, self.expression()))
                self.take("]")
            elif self.here.value == "(":
                left = Node("call", t.line, (name, *self.arguments(False)))
            else:
                left = Node("id", t.line, (name,))
        else:
            self.fail("expected an integer, variable or expression")
        # Left associativity: a-b-c parses as (a-b)-c.
        while (priority := PRECEDENCE.get(self.here.value, 0)) >= minimum:
            op = self.take()
            left = Node(op, t.line, (left, self.expression(priority + 1)))
        return left

    def block(self, top=False):
        start = self.here.line
        if not top:
            self.lines()
            self.take("{")
        body = []
        self.lines()
        while self.here.kind != "EOF" and self.here.value != "}":
            body.append(self.statement())
            if self.here.kind not in ("NL", "EOF") and self.here.value != "}":
                self.fail("one statement per line")
            self.lines()
        if top:
            self.take(kind="EOF")
        else:
            self.take("}")
        return Node("program" if top else "block", start, tuple(body))

    def arguments(self, definition):
        self.take("(")
        values = []
        if self.here.value != ")":
            while True:
                values.append(self.take(kind="ID") if definition else self.expression())
                if self.here.value != ",":
                    break
                self.take()
        self.take(")")
        return values

    def set_atom(self):
        t = self.here
        if t.kind == "ID":
            return Node("ref", t.line, (self.take(),))
        self.take("{")
        beats = []
        if self.here.value != "}":
            while True:
                if self.here.kind != "INT" or len(self.here.value) != 1:
                    self.fail("expected a position from 1 to 8")
                beats.append(int(self.take()))
                if self.here.value != ",":
                    break
                self.take()
        self.take("}")
        return Node("set8", t.line, tuple(beats))

    def statement(self):
        t = self.here
        name = t.value
        if t.kind == "ID" or name == "let":
            op = "set" if t.kind == "ID" else self.take()
            var = self.take(kind="ID")
            if op == "set" and self.here.value == "[":
                self.take()
                ix = self.expression()
                self.take("]")
                self.take("=")
                return Node("store", t.line, (var, ix, self.expression()))
            self.take("=")
            if op == "let" and self.here.value == "[":
                self.take()
                values = [self.expression()]
                while self.here.value == ",":
                    self.take()
                    values.append(self.expression())
                self.take("]")
                return Node("array", t.line, (var, *values))
            return Node(op, t.line, (var, self.expression()))
        if t.kind != "KW" or name == "else":
            self.fail("expected a statement")
        self.take()
        if name in ("while", "repeat", "if"):
            args = [self.expression(), self.block()]
            if name == "if":
                saved = self.pos
                self.lines()
                if self.here.value == "else":
                    self.take()
                    args.append(self.block())
                else:
                    self.pos = saved
        elif name == "for":
            index = self.take(kind="ID")
            self.take("=")
            first = self.expression()
            self.take("to")
            args = [index, first, self.expression(), self.block()]
        elif name == "to":
            self.fail("expected for before to")
        elif name == "hit":
            args = [self.take(kind="ID"), self.take(kind="ID")]
        elif name == "read":
            args = [self.take(kind="ID")]
        elif name == "fn":
            ident = self.take(kind="ID")
            params = self.arguments(True)
            self.lines()
            self.take("{")
            self.lines()
            line = self.here.line
            self.take("return")
            args = [ident, Node("return", line, (self.expression(),)), *params]
            self.lines()
            self.take("}")
        elif name in ("return", "union", "intersect", "diff"):
            self.fail("unexpected keyword outside a function or pattern")
        elif name == "pattern":
            ident = self.take(kind="ID")
            self.take("=")
            value = self.set_atom()
            while self.here.value in ("union", "intersect", "diff"):
                value = Node(self.take(), t.line, (value, self.set_atom()))
            args = [ident, value]
        elif name in ("track", "play"):
            args = [self.take(kind="ID")]
            if self.here.value == "(":
                self.take()
                args.append(self.take(kind="ID") if name == "track" else self.expression())
                self.take(")")
            if name == "track":
                args.insert(1, self.block())
        elif name == "in":
            self.fail("expected an expression before in")
        elif name == "print" and self.here.kind == "STRING":
            name, args = "message", [self.take()[1:-1]]
        else:
            args = [self.expression()]
        return Node(name, t.line, tuple(args))

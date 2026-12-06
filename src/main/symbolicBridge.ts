/**
 * The Python program that works out math with SymPy. It runs in the Python
 * of the settings, stays running while the app does, and speaks JSON, one
 * message a line, on its standard input and output. Formulas come as the
 * trees of shared/formulas/expression.ts (with matrices added, see
 * shared/symbolic.ts), not as code, so nothing that is sent is run.
 *
 * In:  {"id": 1, "op": "simplify" | "expand" | "factor" | "diff" | "integrate"
 *        | "solve" | "eigen" | "charpoly" | "equal",
 *       "exprs": [...], "vars": [...], "order": 1, "positive": ["x"]}
 * Out: {"type": "started", "version": "1.13.3"}  once SymPy is loaded
 *      {"type": "fail", "missing": true, "message": "..."}  without SymPy
 *      {"id": 1, "ok": true, ...}: "latex" for most, "solutions" for solve,
 *        "eigen" for eigen, "equal" (true, false or null) for equal
 *      {"id": 1, "ok": false, "error": "...", "unsupported": "integral"?}
 */
export const SYMBOLIC_BRIDGE = String.raw`
import json, re, sys

def send(message):
    sys.stdout.write(json.dumps(message, ensure_ascii=False) + "\n")
    sys.stdout.flush()

try:
    import sympy as sp
except Exception as error:
    send({"type": "fail", "missing": True, "message": str(error)})
    sys.exit(1)

send({"type": "started", "version": sp.__version__})

class Unsupported(Exception):
    def __init__(self, what):
        super().__init__(what)
        self.what = what

FUNCTIONS = {
    "sin": sp.sin, "cos": sp.cos, "tan": sp.tan, "sec": sp.sec, "csc": sp.csc, "cot": sp.cot,
    "arcsin": sp.asin, "arccos": sp.acos, "arctan": sp.atan,
    "sinh": sp.sinh, "cosh": sp.cosh, "tanh": sp.tanh,
    "ln": sp.log, "log": lambda x: sp.log(x, 10), "exp": sp.exp, "abs": sp.Abs,
    "re": sp.re, "im": sp.im, "arg": sp.arg, "sgn": sp.sign,
}

def tidy(name):
    # The parser joins tokens with spaces: "x _ { 1 }" is written x_{1}.
    return re.sub(r"\s*([_^{}])\s*", r"\1", name).strip()

class Builder:
    def __init__(self, positive):
        self.positive = set(positive or [])
        self.symbols = {}
        self.names = {}
        # Whether a number with decimals was written: the answer is given in decimals then.
        self.decimals = False

    def symbol(self, name):
        if name not in self.symbols:
            text = tidy(name)
            if name in self.positive:
                made = sp.Symbol(text, positive=True)
            else:
                made = sp.Symbol(text, real=True)
            self.symbols[name] = made
            self.names[made] = text
        return self.symbols[name]

    def build(self, node):
        kind = node["kind"]
        if kind == "number":
            value = node["value"]
            if isinstance(value, int) or float(value).is_integer():
                return sp.Integer(int(value))
            self.decimals = True
            return sp.Rational(repr(value))
        if kind == "symbol":
            if node["name"] == "i":
                return sp.I
            return self.symbol(node["name"])
        if kind == "constant":
            return sp.pi if node["name"] == "pi" else sp.E
        if kind == "add":
            return self.build(node["left"]) + self.build(node["right"])
        if kind == "subtract":
            return self.build(node["left"]) - self.build(node["right"])
        if kind == "multiply":
            left, right = self.build(node["left"]), self.build(node["right"])
            if isinstance(left, sp.MatrixBase) and isinstance(right, sp.MatrixBase):
                if node.get("op") == "dot" and left.shape[1] == 1 and right.shape[1] == 1:
                    return left.dot(right)
                if node.get("op") == "cross" and left.shape[1] == 1 and right.shape[1] == 1:
                    return left.cross(right)
            return left * right
        if kind == "divide":
            right = self.build(node["right"])
            if isinstance(right, sp.MatrixBase):
                raise Unsupported("matrix-divide")
            return self.build(node["left"]) / right
        if kind == "power":
            base = self.build(node["base"])
            exponent = node["exponent"]
            if isinstance(base, sp.MatrixBase) and exponent["kind"] == "symbol" and exponent["name"] == "T":
                return base.T
            return base ** self.build(exponent)
        if kind == "negate":
            return -self.build(node["operand"])
        if kind == "call":
            return FUNCTIONS[node["fn"]](self.build(node["argument"]))
        if kind == "root":
            radicand, index = self.build(node["radicand"]), self.build(node["index"])
            # An odd root of a negative number is the real one, as the rest of Stemma takes it.
            if index.is_Integer and index % 2 == 1 and radicand.is_negative:
                return -sp.root(-radicand, index)
            return sp.root(radicand, index)
        if kind == "factorial":
            return sp.factorial(self.build(node["operand"]))
        if kind == "derivative":
            return sp.Derivative(self.build(node["of"]), (self.build(node["by"]), node["order"]))
        if kind == "integral":
            integrand = self.build(node["integrand"])
            over = [self.build(each) for each in node["over"]]
            if "lower" in node and "upper" in node and len(over) == 1:
                return sp.Integral(integrand, (over[0], self.build(node["lower"]), self.build(node["upper"])))
            return sp.Integral(integrand, *over)
        if kind == "matrix":
            return sp.Matrix([[self.build(cell) for cell in row] for row in node["rows"]])
        if kind == "det":
            operand = self.build(node["operand"])
            if not isinstance(operand, sp.MatrixBase):
                raise Unsupported("det")
            return operand.det()
        raise Unsupported(kind)

    def latex(self, value):
        if self.decimals:
            value = value.evalf(12)
        return sp.latex(value, symbol_names=self.names, ln_notation=True, inv_trig_style="full",
                        mat_str="pmatrix", mat_delim="", full_prec=False)

def worked(value):
    value = value.doit()
    if value.has(sp.Integral):
        raise Unsupported("integral")
    return value

def simplified(value):
    if isinstance(value, sp.MatrixBase):
        return value.applyfunc(sp.simplify)
    return sp.simplify(value)

def handle(request):
    builder = Builder(request.get("positive"))
    op = request["op"]
    exprs = request.get("exprs", [])
    variables = [builder.build(each) for each in request.get("vars", [])]
    if op == "solve":
        equations = []
        for each in exprs:
            if each["kind"] == "equation":
                equations.append(sp.Eq(worked(builder.build(each["left"])), worked(builder.build(each["right"]))))
            else:
                equations.append(worked(builder.build(each)))
        found = sp.solve(equations, variables, dict=True)
        solutions = []
        for solution in found:
            solutions.append([[builder.latex(name), builder.latex(simplified(solution[name]))] for name in variables if name in solution])
        return {"solutions": solutions}
    value = builder.build(exprs[0])
    if op == "equal":
        other = builder.build(exprs[1])
        difference = simplified(worked(value) - worked(other))
        if isinstance(difference, sp.MatrixBase):
            zero = all(cell == 0 for cell in difference)
        else:
            zero = difference == 0
        if zero:
            return {"equal": True}
        known = difference.free_symbols if not isinstance(difference, sp.MatrixBase) else set()
        if not known and not isinstance(difference, sp.MatrixBase) and difference.is_number and difference.is_zero is False:
            return {"equal": False}
        return {"equal": None}
    if op == "eigen":
        if not isinstance(value, sp.MatrixBase):
            raise Unsupported("not-matrix")
        result = []
        for eigenvalue, multiplicity, vectors in value.eigenvects():
            result.append([builder.latex(sp.simplify(eigenvalue)), multiplicity, [builder.latex(vector.applyfunc(sp.simplify)) for vector in vectors]])
        return {"eigen": result}
    if op == "charpoly":
        if not isinstance(value, sp.MatrixBase):
            raise Unsupported("not-matrix")
        return {"latex": builder.latex(sp.factor(value.charpoly(variables[0]).as_expr()))}
    value = worked(value)
    if op == "simplify":
        return {"latex": builder.latex(simplified(value))}
    if op == "expand":
        if isinstance(value, sp.MatrixBase):
            return {"latex": builder.latex(value.applyfunc(sp.expand))}
        return {"latex": builder.latex(sp.expand(value))}
    if op == "factor":
        if isinstance(value, sp.MatrixBase):
            return {"latex": builder.latex(value.applyfunc(sp.factor))}
        return {"latex": builder.latex(sp.factor(value))}
    if op == "diff":
        return {"latex": builder.latex(simplified(sp.diff(value, variables[0], request.get("order", 1))))}
    if op == "integrate":
        result = sp.integrate(value, variables[0])
        if result.has(sp.Integral):
            raise Unsupported("integral")
        return {"latex": builder.latex(simplified(result))}
    raise Unsupported(op)

for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    try:
        request = json.loads(line)
    except Exception:
        continue
    try:
        answer = handle(request)
        answer.update({"id": request.get("id"), "ok": True})
        send(answer)
    except Unsupported as error:
        send({"id": request.get("id"), "ok": False, "unsupported": error.what, "error": error.what})
    except Exception as error:
        send({"id": request.get("id"), "ok": False, "error": (type(error).__name__ + ": " + str(error))[:500]})
`

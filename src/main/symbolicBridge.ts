/**
 * The Python program that works out math with SymPy. It runs in the Python
 * of the settings, stays running while the app does, and speaks JSON, one
 * message a line, on its standard input and output. Formulas come as the
 * trees of shared/formulas/expression.ts (with matrices added, see
 * shared/symbolic.ts), not as code, so nothing that is sent is run.
 *
 * In:  {"id": 1, "op": "simplify" | "expand" | "factor" | "diff" | "integrate"
 *        | "solve" | "eigen" | "charpoly" | "equal" | "series" | "lagrange"
 *        | "hamilton",
 *       "exprs": [...], "vars": [...], "order": 1, "positive": ["x"],
 *       "coordinates": [[q, q dot, q double dot, other spellings of q dot], ...],
 *       "wanted": 1}  the equations of the first coordinates only
 * Out: {"type": "started", "version": "1.13.3"}  once SymPy is loaded
 *      {"type": "fail", "missing": true, "message": "..."}  without SymPy
 *      {"id": 1, "ok": true, ...}: "latex" for most, "solutions" for solve,
 *        "eigen" for eigen, "equal" (true, false or null) for equal,
 *        "equations" for lagrange, and "momenta", "latex" (the Hamiltonian)
 *        and "equations" for hamilton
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
    "re": sp.re, "im": sp.im, "arg": sp.arg, "Arg": sp.arg, "Log": sp.log, "sgn": sp.sign,
}

def tidy(name):
    # The parser joins tokens with spaces: "x _ { 1 }" is written x_{1}.
    return re.sub(r"\s*([_^{}])\s*", r"\1", name).strip()

def sort_name(text):
    dots = re.match(r"^\\(d?dot)\{(.*)\}(.*)$", text)
    if dots:
        # After the plain letters: m r^2 \dot\phi, as it is written.
        return "~" + sort_name(dots.group(2) + dots.group(3)) + ("\u2033" if dots.group(1) == "ddot" else "\u2032")
    return re.sub(r"[\\{}\s]", "", text) or text

class Builder:
    def __init__(self, positive, complex_names=None):
        self.positive = set(positive or [])
        self.complex = set(complex_names or [])
        # Complex analysis, even with no complex symbol in the math, as \log(e^2).
        self.complex_mode = complex_names is not None
        self.symbols = {}
        self.names = {}
        self.keys = set()
        # Whether a number with decimals was written: the answer is given in decimals then.
        self.decimals = False

    def symbol(self, name):
        if name not in self.symbols:
            text = tidy(name)
            # SymPy orders a product by the names of its symbols: by the letters,
            # dots last, as m r^2\dot{\phi} is written. They are shown as written.
            key = sort_name(text)
            if key in self.keys:
                key = text
            self.keys.add(key)
            if name in self.positive:
                made = sp.Symbol(key, positive=True)
            elif name in self.complex:
                made = sp.Symbol(key)
            else:
                made = sp.Symbol(key, real=True)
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
            # In complex analysis log is the natural logarithm.
            if node["fn"] == "log" and self.complex_mode:
                return sp.log(self.build(node["argument"]))
            return FUNCTIONS[node["fn"]](self.build(node["argument"]))
        if kind == "infinity":
            return sp.oo if node.get("sign", 1) > 0 else -sp.oo
        if kind == "limit":
            to = self.build(node["to"])
            return sp.Limit(self.build(node["of"]), self.build(node["by"]), to, dir=node.get("side") or "+-")
        if kind == "residue":
            try:
                return sp.residue(self.build(node["of"]), self.build(node["by"]), self.build(node["at"]))
            except NotImplementedError:
                raise Unsupported("residue")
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
    if value.has(sp.Limit):
        raise Unsupported("limit")
    return value

def series(builder, value, variable, point):
    """
    The Taylor or Laurent series of value about point, in rising powers of
    (variable - point): enough terms to see its shape, three or as many as
    there are up to the tenth power, then the order of what is left.
    """
    # Named after the variable, so that SymPy puts it where it would put the variable in a product.
    step = sp.Symbol(variable.name + "~")
    builder.names[step] = "@"
    at_infinity = point in (sp.oo, -sp.oo)
    name = builder.latex(variable)
    if not at_infinity and point != 0:
        shown = builder.latex(point)
        name = name + (" + " + shown[1:] if shown.startswith("-") else " - " + shown)
    around = name if at_infinity or point == 0 else r"\left(" + name + r"\right)"
    # About infinity, in powers of 1/z: t is 1/z.
    moved = value.subs(variable, 1 / step) if at_infinity else value.subs(variable, point + step)
    if point == -sp.oo:
        moved = value.subs(variable, -1 / step)
    for order in range(3, 11):
        found = sp.series(moved, step, 0, order)
        powers = {}
        for term in sp.Add.make_args(sp.expand(found.removeO())):
            coefficient, power = term.as_coeff_exponent(step)
            if coefficient.has(step) or not power.is_Integer:
                raise Unsupported("series")
            powers[int(power)] = powers.get(int(power), 0) + coefficient
        powers = {power: sp.simplify(coefficient) for power, coefficient in powers.items()}
        # At -oo, t is -1/z: t^k is (-1)^k / z^k.
        if point == -sp.oo:
            powers = {power: coefficient * sp.Integer(-1) ** power for power, coefficient in powers.items()}
        powers = {power: coefficient for power, coefficient in powers.items() if coefficient != 0}
        if len(powers) >= 3 or not found.has(sp.Order):
            break
    text = ""
    for power in sorted(powers):
        coefficient = powers[power]
        negative = coefficient.could_extract_minus_sign()
        if negative:
            coefficient = -coefficient
        if at_infinity:
            latex = builder.latex(coefficient * sp.Symbol("@") ** (-power)).replace("@", name)
        else:
            latex = builder.latex(coefficient * step ** power)
            latex = latex.replace("{@}", "{" + name + "}") if power == -1 else latex
            latex = latex.replace("@", around)
        if text:
            text += (" - " if negative else " + ") + latex
        else:
            text = ("- " if negative else "") + latex
    if not text:
        text = "0"
    if found.has(sp.Order):
        rest = found.getO().expr
        if at_infinity:
            text += r" + O\left(" + builder.latex(rest.subs(step, 1 / sp.Symbol("@"))).replace("@", name) + r"\right)"
        else:
            text += r" + O\left(" + builder.latex(rest).replace("@", around) + r"\right)"
    del builder.names[step]
    return text

def simplified(value):
    if isinstance(value, sp.MatrixBase):
        return value.applyfunc(sp.simplify)
    return sp.simplify(value)

def neat(value):
    # Simplified, or expanded when that is shorter: p^2/(2m) + V rather than one fraction.
    value = sp.simplify(value)
    expanded = sp.expand(value)
    return expanded if sp.count_ops(expanded) <= sp.count_ops(value) else value

def coordinates_of(builder, value, request):
    # Each coordinate with its dot and two dots, the Lagrangian with every spelling of a dot made the same,
    # and how many coordinates, from the first, the equations are wanted for.
    found = []
    spellings = {}
    for each in request.get("coordinates", []):
        parts = [builder.build(part) for part in each]
        found.append(tuple(parts[:3]))
        for other in parts[3:]:
            spellings[other] = parts[1]
    if not found:
        raise Unsupported("coordinates")
    wanted = request.get("wanted") or len(found)
    return found, value.subs(spellings, simultaneous=True), max(1, min(wanted, len(found)))

def lagrange(builder, value, request):
    time = builder.symbol("t")
    coordinates, value, wanted = coordinates_of(builder, value, request)
    paths = [sp.Function("q_%d" % index, real=True)(time) for index in range(len(coordinates))]
    onto = {}
    for (q, velocity, _), path in zip(coordinates, paths):
        onto[q] = path
        onto[velocity] = path.diff(time)
    moving = value.subs(onto, simultaneous=True)
    equations = [sp.diff(sp.diff(moving, path.diff(time)), time) - sp.diff(moving, path) for path in paths[:wanted]]
    def back(expression):
        for (_, _, acceleration), path in zip(coordinates, paths):
            expression = expression.subs(path.diff(time, 2), acceleration)
        for (_, velocity, _), path in zip(coordinates, paths):
            expression = expression.subs(path.diff(time), velocity)
        for (q, _, _), path in zip(coordinates, paths):
            expression = expression.subs(path, q)
        return expression
    equations = [back(each) for each in equations]
    accelerations = [acceleration for _, _, acceleration in coordinates[:wanted]]
    solved = sp.solve(equations, accelerations, dict=True)
    if len(solved) == 1 and all(each in solved[0] for each in accelerations):
        return {"equations": [[builder.latex(each), builder.latex(neat(solved[0][each]))] for each in accelerations]}
    return {"equations": [[builder.latex(neat(each)), "0"] for each in equations]}

def hamilton(builder, value, request):
    # H needs every velocity turned into a momentum; the equations are of the wanted coordinates.
    coordinates, value, wanted = coordinates_of(builder, value, request)
    momenta = []
    for q, _, _ in coordinates:
        text = "p_{" + builder.names[q] + "}"
        made = sp.Symbol(sort_name(text), real=True)
        builder.names[made] = text
        momenta.append(made)
    velocities = [velocity for _, velocity, _ in coordinates]
    solved = sp.solve([p - sp.diff(value, velocity) for p, velocity in zip(momenta, velocities)], velocities, dict=True)
    if len(solved) != 1 or not all(each in solved[0] for each in velocities):
        raise Unsupported("legendre")
    velocity_of = solved[0]
    hamiltonian = neat(sum(p * velocity_of[velocity] for p, velocity in zip(momenta, velocities)) - value.subs(velocity_of, simultaneous=True))
    equations = []
    for p, velocity in zip(momenta[:wanted], velocities):
        equations.append([builder.latex(velocity), builder.latex(neat(sp.diff(hamiltonian, p)))])
    for p, (q, _, _) in zip(momenta[:wanted], coordinates):
        equations.append(["\\dot{p}_{" + builder.names[q] + "}", builder.latex(neat(-sp.diff(hamiltonian, q)))])
    return {
        "momenta": [[builder.latex(p), builder.latex(neat(sp.diff(value, velocity)))] for p, velocity in zip(momenta, velocities)],
        "latex": builder.latex(hamiltonian),
        "equations": equations,
    }

def handle(request):
    builder = Builder(request.get("positive"), request.get("complex"))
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
    if op == "lagrange":
        return lagrange(builder, worked(value), request)
    if op == "hamilton":
        return hamilton(builder, worked(value), request)
    value = worked(value)
    if op == "series":
        if isinstance(value, sp.MatrixBase):
            raise Unsupported("matrix")
        point = builder.build(request["point"]) if request.get("point") else sp.Integer(0)
        return {"latex": series(builder, value, variables[0], point)}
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

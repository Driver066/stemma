import { RATIONAL_ANALYSIS } from './rationalAnalysis'
import { SOLID_CONICS } from './solidConics'
import { SOLID_SYMBOLIC } from './solidSymbolic'

/**
 * The Python program that works out math with SymPy. It runs in the Python
 * of the settings, stays running while the app does, and speaks JSON, one
 * message a line, on its standard input and output. Formulas come as the
 * trees of shared/formulas/expression.ts (with matrices added, see
 * shared/symbolic.ts), not as code, so nothing that is sent is run.
 *
 * In:  {"id": 1, "op": "simplify" | "expand" | "factor" | "diff" | "integrate"
 *        | "solve" | "analyze" | "eigen" | "charpoly" | "equal" | "series" | "lagrange"
 *        | "hamilton" | "plotPoint" | "plotIntersections",
 *       "exprs": [...], "vars": [...], "order": 1, "positive": ["x"],
 *       "coordinates": [[q, q dot, q double dot, other spellings of q dot], ...],
 *       "wanted": 1,  the equations of the first coordinates only
 *       "lower": ..., "upper": ...}  the bounds of a definite integral
 *       "pointKind": "zero" | "extremum" | "intersection" | "at", "near": 1.41
 *         a point of a plot: the zero of exprs[0], of its derivative, of
 *         exprs[0] - exprs[1], or the value at near; the one nearest near
 * Out: {"type": "started", "version": "1.13.3"}  once SymPy is loaded
 *      {"type": "fail", "missing": true, "message": "..."}  without SymPy
 *      {"id": 1, "ok": true, ...}: "latex" for most, "solutions" for solve,
 *        "eigen" for eigen, "equal" (true, false or null) for equal,
 *        "equations" for lagrange, and "momenta", "latex" (the Hamiltonian)
 *        and "equations" for hamilton;
 *        "approx": true when an integral was worked out numerically;
 *        for simplify, "decimals": whether a decimal was written, and of a
 *        number "number": [real, imaginary] and "closed": whether it is a
 *        closed form, with no function such as sin(1) left in it;
 *        "point": [x, y] for plotPoint, "cuts" for plotIntersections
 *      {"id": 1, "ok": false, "error": "...", "unsupported": "integral"?}
 */
export const SYMBOLIC_BRIDGE = String.raw`
import json, re, signal, sys, warnings
from functools import reduce

warnings.filterwarnings("ignore")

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
        # The indexes of the sums being built, by name: what i in their terms is, not the imaginary unit.
        self.indexes = {}
        self.names = {}
        self.keys = set()
        # Whether a number with decimals was written: the answer is given in decimals then.
        self.decimals = False
        # Guards on the original operands, before SymPy can cancel a denominator.
        self.guards = None
        # What takes a derivative by t, as it is built, with the symbols that change with time: see in_time.
        self.timed = None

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
            if node["name"] in self.indexes:
                return self.indexes[node["name"]]
            if node["name"] == "i":
                return sp.I
            return self.symbol(node["name"])
        if kind == "constant":
            return sp.pi if node["name"] == "pi" else sp.E
        if kind in ("add", "subtract"):
            left, right = self.build(node["left"]), self.build(node["right"])
            if isinstance(left, sp.MatrixBase) != isinstance(right, sp.MatrixBase):
                # A - \lambda I: I is the identity matrix. A + 2 is not added.
                if isinstance(left, sp.MatrixBase):
                    right = self.identity(right, left)
                else:
                    left = self.identity(left, right)
            if isinstance(left, sp.MatrixBase) and left.shape != right.shape:
                raise Unsupported("shape")
            return left + right if kind == "add" else left - right
        if kind == "multiply":
            left, right = self.build(node["left"]), self.build(node["right"])
            if isinstance(left, sp.MatrixBase) and isinstance(right, sp.MatrixBase):
                if node.get("op") == "dot" and left.shape[1] == 1 and right.shape[1] == 1:
                    return left.dot(right)
                if node.get("op") == "cross" and left.shape[1] == 1 and right.shape[1] == 1:
                    return left.cross(right)
                if left.shape[1] != right.shape[0]:
                    raise Unsupported("shape")
            return left * right
        if kind == "divide":
            right = self.build(node["right"])
            if isinstance(right, sp.MatrixBase):
                raise Unsupported("matrix-divide")
            if self.guards is not None:
                self.guards.append(sp.Ne(right, 0))
            return self.build(node["left"]) / right
        if kind == "power":
            base = self.build(node["base"])
            exponent = node["exponent"]
            if exponent["kind"] == "symbol" and exponent["name"] == "\\dagger":
                # The conjugate transpose of a matrix, the conjugate of a number.
                return base.H if isinstance(base, sp.MatrixBase) else sp.conjugate(base)
            if isinstance(base, sp.MatrixBase) and exponent["kind"] == "symbol" and exponent["name"] == "T":
                return base.T
            power = self.build(exponent)
            if isinstance(base, sp.MatrixBase):
                if not base.is_square:
                    raise Unsupported("square")
                if not power.is_Integer:
                    raise Unsupported("matrix-power")
                if power < 0 and sp.simplify(base.det()) == 0:
                    raise Unsupported("singular")
            if self.guards is not None and not isinstance(base, sp.MatrixBase):
                if power.is_negative:
                    self.guards.append(sp.Ne(base, 0))
                if not self.complex_mode and power.is_Rational and power.q % 2 == 0:
                    self.guards.append(base >= 0)
            return base ** power
        if kind == "negate":
            return -self.build(node["operand"])
        if kind == "call":
            argument = self.build(node["argument"])
            if node["fn"] in ("log", "Log", "ln") and argument == 0:
                raise Unsupported("undefined")
            if self.guards is not None and node["fn"] in ("log", "Log", "ln"):
                self.guards.append(sp.Ne(argument, 0) if self.complex_mode else argument > 0)
            # In complex analysis log is the natural logarithm.
            if node["fn"] == "log" and self.complex_mode:
                return sp.log(argument)
            return FUNCTIONS[node["fn"]](argument)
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
        if kind == "mod":
            return self.modulo(node["of"], node["by"])
        if kind == "numberTheory":
            args = [self.build(each) for each in node["args"]]
            if node["fn"] == "totient":
                return sp.totient(args[0])
            if node["fn"] == "binomial":
                return sp.binomial(args[0], args[1])
            return reduce(sp.gcd if node["fn"] == "gcd" else sp.lcm, args)
        if kind == "root":
            radicand, index = self.build(node["radicand"]), self.build(node["index"])
            if self.guards is not None and not self.complex_mode and index.is_even:
                self.guards.append(radicand >= 0)
            # An odd root of a negative number is the real one, as the rest of Stemma takes it.
            if index.is_Integer and index % 2 == 1 and radicand.is_negative:
                return -sp.root(-radicand, index)
            return sp.root(radicand, index)
        if kind == "factorial":
            return sp.factorial(self.build(node["operand"]))
        if kind == "derivative":
            made = sp.Derivative(self.build(node["of"]), (self.build(node["by"]), node["order"]))
            by = node["by"]
            if self.timed is not None and by["kind"] == "symbol" and by["name"] == "t":
                # Taken now, before it is put in an integral or worked out at a value of t; a partial one
                # holds the coordinates fixed, before a derivative around it moves them.
                return made.doit() if node.get("partial") else self.timed(made, node.get("moving"))
            return made
        if kind == "integral":
            # Over t, of a derivative that moves coordinates with time: their dots are written as symbols, which
            # the integral would hold fixed, as 2 r \dot r t for r^2.
            if self.timed is not None and any(each.get("name") == "t" for each in node["over"]) and moves(node["integrand"]):
                raise Unsupported("integral")
            integrand = self.build(node["integrand"])
            over = [self.build(each) for each in node["over"]]
            if "lower" in node and "upper" in node and len(over) == 1:
                return sp.Integral(integrand, (over[0], self.build(node["lower"]), self.build(node["upper"])))
            return sp.Integral(integrand, *over)
        if kind == "at":
            # What is written \left. f \right|_{x = a}: f, worked out, with a put for x.
            of = self.build(node["of"])
            if isinstance(of, sp.MatrixBase):
                raise Unsupported("at")
            return of.doit().subs(self.build(node["by"]), self.build(node["at"]))
        if kind == "sum":
            # A sum or product with bounds, as \sum_{k=1}^{n} k^2; the index is a whole number.
            if "index" not in node or "lower" not in node or "upper" not in node:
                raise Unsupported("sum")
            name = node["index"]["name"]
            named = self.symbol(name)
            whole = sp.Symbol(named.name, integer=True)
            self.names[whole] = self.names[named]
            bounds = (whole, self.build(node["lower"]), self.build(node["upper"]))
            outer = self.indexes.get(name)
            self.indexes[name] = whole
            try:
                term = self.build(node["term"])
            finally:
                if outer is None:
                    del self.indexes[name]
                else:
                    self.indexes[name] = outer
            if isinstance(term, sp.MatrixBase):
                raise Unsupported("sum")
            made = sp.Product(term, bounds) if node.get("product") else sp.Sum(term, bounds)
            return made.doit()
        if kind == "matrix":
            return sp.Matrix([[self.build(cell) for cell in row] for row in node["rows"]])
        if kind == "det":
            operand = self.build(node["operand"])
            if not isinstance(operand, sp.MatrixBase):
                raise Unsupported("det")
            if not operand.is_square:
                raise Unsupported("square")
            return operand.det()
        if kind == "matrixFn":
            operand = self.build(node["operand"])
            if not isinstance(operand, sp.MatrixBase):
                raise Unsupported(node["fn"])
            if node["fn"] == "rank":
                return sp.Integer(operand.rank(simplify=True))
            if not operand.is_square:
                raise Unsupported("square")
            return operand.trace()
        raise Unsupported(kind)

    def identity(self, value, matrix):
        # c I beside a square matrix: c times the identity matrix of its size.
        eye = self.symbols.get("I")
        if matrix.is_square and value == 0:
            # 0 I, or (x - x) I, which SymPy makes 0 before it is seen here.
            return sp.zeros(*matrix.shape)
        if eye is None or not matrix.is_square or not value.has(eye):
            raise Unsupported("shape")
        coefficient = sp.expand(value / eye)
        if coefficient.has(eye):
            raise Unsupported("shape")
        return coefficient * sp.eye(matrix.shape[0])

    def modulo(self, of_node, by_node):
        by = self.build(by_node)
        if by.free_symbols:
            # A polynomial modulo another: the remainder.
            of = self.build(of_node)
            gens = sorted(of.free_symbols | by.free_symbols, key=str)
            return sp.rem(of, by, *gens)
        if not (by.is_Integer and by > 0):
            raise Unsupported("mod")
        n = int(by)
        whole = residue(of_node, n)
        if whole is not None:
            return sp.Integer(whole)
        return reduced(self.build(of_node), n)

    def latex(self, value):
        if self.decimals:
            value = value.evalf(12)
        return sp.latex(value, symbol_names=self.names, ln_notation=True, inv_trig_style="full",
                        mat_str="pmatrix", mat_delim="", full_prec=False)

def residue(node, n):
    """An integer expression worked out modulo n without working it out whole, as 2^{10^9} is; None when it is not one."""
    kind = node["kind"]
    if kind == "number":
        value = node["value"]
        if isinstance(value, float) and not value.is_integer():
            return None
        return int(value) % n
    if kind == "negate":
        inner = residue(node["operand"], n)
        return None if inner is None else (-inner) % n
    if kind in ("add", "subtract", "multiply"):
        left, right = residue(node["left"], n), residue(node["right"], n)
        if left is None or right is None:
            return None
        return (left + right if kind == "add" else left - right if kind == "subtract" else left * right) % n
    if kind == "divide":
        left, right = residue(node["left"], n), residue(node["right"], n)
        if left is None or right is None:
            return None
        return left * inverse(right, n) % n
    if kind == "power":
        base = residue(node["base"], n)
        exponent = node["exponent"]
        sign = 1
        if exponent["kind"] == "negate":
            sign, exponent = -1, exponent["operand"]
        if base is None or exponent["kind"] != "number" or not float(exponent["value"]).is_integer():
            return None
        power = pow(base, int(exponent["value"]), n)
        return power if sign > 0 else inverse(power, n)
    return None

def inverse(a, n):
    try:
        return pow(a, -1, n)
    except ValueError:
        raise Unsupported("no-inverse")

def reduced(value, n):
    """A polynomial with its coefficients modulo n, each from 0 to n - 1."""
    value = sp.expand(value)
    gens = sorted(value.free_symbols, key=str)
    if not gens:
        # A number, as one a gcd gave: its residue.
        if value.is_Rational:
            return sp.Integer(int(value.p) * inverse(int(value.q) % n, n) % n)
        raise Unsupported("mod")
    poly = sp.Poly(value, *gens)
    if not all(coefficient.is_Integer for coefficient in poly.coeffs()):
        raise Unsupported("mod")
    return sp.Poly.from_dict({monomial: int(coefficient) % n for monomial, coefficient in poly.terms()}, *gens).as_expr()

def over_field(value, p, op):
    """Simplify, Expand or Factor in F_p, or modulo n."""
    value = sp.expand(value)
    if not value.free_symbols:
        number = sp.nsimplify(value)
        if not number.is_Rational:
            raise Unsupported("mod")
        return sp.Integer(int(number.p) * inverse(int(number.q) % p, p) % p)
    if op != "factor":
        return reduced(value, p)
    if not sp.isprime(p):
        raise Unsupported("field")
    gens = sorted(value.free_symbols, key=str)
    if len(gens) != 1:
        raise Unsupported("field")
    poly = sp.Poly(value, gens[0], domain=sp.GF(p, symmetric=False))
    lead, factors = poly.factor_list()
    result = sp.Integer(int(lead) % p)
    for factor, power in factors:
        result = result * sp.Pow(sp.Poly(factor.as_expr(), gens[0], domain=sp.GF(p, symmetric=False)).as_expr(), power, evaluate=False)
    return result

GALOIS_NAMES = {
    "S1": ("1", 1), "S2": ("C_{2}", 2), "A3": ("C_{3}", 3), "S3": ("S_{3}", 6),
    "C4": ("C_{4}", 4), "V": ("V_{4}", 4), "D4": ("D_{8}", 8), "A4": ("A_{4}", 12), "S4": ("S_{4}", 24),
    "C5": ("C_{5}", 5), "D5": ("D_{10}", 10), "M20": ("F_{20}", 20), "A5": ("A_{5}", 60), "S5": ("S_{5}", 120),
    "C6": ("C_{6}", 6), "D6": ("D_{12}", 12), "G18": (r"S_{3} \times C_{3}", 18), "A4 x C2": (r"A_{4} \times C_{2}", 24),
    "S4-": ("S_{4}", 24), "S4+": ("S_{4}", 24), "G36-": (r"S_{3} \times S_{3}", 36), "G36+": (r"C_{3}^{2} \rtimes C_{4}", 36),
    "S4 x C2": (r"S_{4} \times C_{2}", 48), "PSL2(F5)": ("A_{5}", 60), "G72": (r"C_{3}^{2} \rtimes D_{8}", 72),
    "PGL2(F5)": ("S_{5}", 120), "A6": ("A_{6}", 360), "S6": ("S_{6}", 720),
}

def galois(value, variable):
    poly = sp.Poly(value, variable, domain=sp.QQ)
    degree = poly.degree()
    if degree < 1:
        raise Unsupported("galois")
    if degree > 6:
        raise Unsupported("galois-degree")
    if not poly.is_irreducible:
        raise Unsupported("reducible")
    if degree == 1:
        return "1", 1
    from sympy.polys.numberfields.galoisgroups import galois_group
    group, _ = galois_group(poly, by_name=True)
    name = group.value
    if name in GALOIS_NAMES:
        return GALOIS_NAMES[name]
    return name, int(group.get_perm_group().order())

def congruences(builder, exprs, variable):
    """The x that make every congruence hold, as residues modulo one number."""
    found = [(0, 1)]
    from sympy.ntheory.modular import solve_congruence
    for each in exprs:
        n = each["modulus"]
        difference = sp.expand(builder.build(each["left"]) - builder.build(each["right"]))
        if difference.free_symbols - {variable}:
            raise Unsupported("congruence")
        poly = sp.Poly(difference, variable)
        if not all(coefficient.is_Integer for coefficient in poly.coeffs()) or n > 100000:
            raise Unsupported("congruence")
        roots = [r for r in range(n) if int(poly.eval(r)) % n == 0]
        joined = set()
        for residue_, modulus in found:
            for root in roots:
                both = solve_congruence((residue_, modulus), (root, n))
                if both is not None:
                    joined.add((int(both[0]), int(both[1])))
        if len(joined) > 200:
            raise Unsupported("congruence")
        found = sorted(joined)
    return found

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

def integral(builder, value, variables, request):
    # The integral of value by the variable, between "lower" and "upper" when they are given;
    # with no variable, the integrals written in value worked out. One that SymPy finds no
    # closed form for, but that is a number, is worked out numerically: "approx".
    if variables:
        value = worked(value)
        if request.get("lower") is not None and request.get("upper") is not None:
            bounds = (variables[0], builder.build(request["lower"]), builder.build(request["upper"]))
            result = sp.integrate(value, bounds)
        else:
            result = sp.integrate(value, variables[0])
    else:
        result = value.doit()
        if result.has(sp.Limit):
            raise Unsupported("limit")
    if result.has(sp.Integral):
        number = numerically(result)
        if number is None:
            raise Unsupported("integral")
        return {"latex": builder.latex(number), "approx": True}
    result = simplified(result)
    return dict({"latex": builder.latex(result)}, **number_of(result))

def numerically(value):
    # The value of what has integrals left in it, to ten digits; None when it is not a number.
    if isinstance(value, sp.MatrixBase) or value.free_symbols:
        return None
    # SymPy's NonElementaryIntegral, as of x^x, will not be worked out numerically as it is.
    plain = value.xreplace({each: sp.Integral(*each.args) for each in value.atoms(sp.Integral)})
    try:
        number = plain.evalf(15)
    except Exception:
        return None
    if number.has(sp.Integral) or not number.is_number or number.is_finite is False:
        return None
    return number.evalf(10)

def simplified(value):
    if isinstance(value, sp.MatrixBase):
        return value.applyfunc(sp.simplify)
    return sp.simplify(value)

def number_of(value):
    # A number's real and imaginary parts, and whether it is a closed form: no function left in it,
    # as of sin(1), nor a decimal. Nothing for what is not a finite number.
    # Complex infinity from division by zero and NaN are not values to insert into a note.
    # Keep signed infinity for genuine limits and improper integrals.
    if value.has(sp.zoo, sp.nan):
        raise Unsupported("undefined")
    if isinstance(value, sp.MatrixBase) or not value.is_number or value.has(sp.Integral, sp.Limit):
        return {}
    try:
        number = complex(value.evalf(17))
    except Exception:
        return {}
    if number.real != number.real or abs(number.real) == float("inf") or abs(number.imag) == float("inf"):
        return {}
    # A sum or product SymPy could not work out, as of 1/k^3, is a decimal.
    closed = not value.atoms(sp.Function) and not value.atoms(sp.Float) and not value.has(sp.Sum, sp.Product)
    return {"number": [number.real, number.imag], "closed": bool(closed)}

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

def moves(node):
    """Whether a tree takes a derivative by t that moves coordinates with time: see in_time."""
    if isinstance(node, list):
        return any(moves(each) for each in node)
    if not isinstance(node, dict):
        return False
    if node.get("kind") == "derivative" and node.get("moving"):
        return True
    return any(moves(each) for key, each in node.items() if key != "kind")

def in_time(builder, value, request, names=None):
    """
    A derivative by t taken, the symbols of the coordinates changing with time: the derivative of
    r cos(theta) is r' cos(theta) - r sin(theta) theta', written with dots. Only the coordinates named
    with the derivative change, when it names them: a variable bound around it does not.
    """
    if isinstance(value, sp.MatrixBase) or isinstance(getattr(value, "expr", None), sp.MatrixBase):
        return value
    rows = request.get("coordinates", [])
    if names is not None:
        rows = [row for row in rows if row and row[0].get("name") in names]
    if not rows:
        return value
    time = builder.symbol("t")
    coordinates, value, _ = coordinates_of(builder, value, dict(request, coordinates=rows))
    paths = [sp.Function("q_%d" % index, **({"real": True} if q.is_real else {}))(time) for index, (q, _, _) in enumerate(coordinates)]
    onto = {}
    for (q, velocity, acceleration), path in zip(coordinates, paths):
        onto[q] = path
        onto[velocity] = path.diff(time)
        onto[acceleration] = path.diff(time, 2)
    value = value.subs(onto, simultaneous=True).doit()
    # A third derivative has no dots to write it with.
    if any(each.expr in paths and each.derivative_count > 2 for each in value.atoms(sp.Derivative)):
        raise Unsupported("derivative")
    back = {}
    for (q, velocity, acceleration), path in zip(coordinates, paths):
        back[path.diff(time, 2)] = acceleration
        back[path.diff(time)] = velocity
    value = value.subs(back).subs({path: q for (q, _, _), path in zip(coordinates, paths)})
    if any(value.has(path) for path in paths):
        raise Unsupported("derivative")
    return value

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

MATRIX_OPS = ("inverse", "transpose", "det", "rank", "trace", "rref", "nullspace", "columnspace", "diagonalize", "exp")

def whole_vector(vector):
    # A vector along the same line with whole numbers in it, as (1, 2) for (1/2, 1), when it has only fractions.
    if all(cell.is_Rational for cell in vector) and any(cell != 0 for cell in vector):
        scale = reduce(sp.ilcm, [int(cell.q) for cell in vector], 1)
        divisor = reduce(sp.igcd, [abs(int(cell * scale)) for cell in vector if cell != 0], 0) or 1
        return vector * sp.Rational(scale, divisor)
    return vector

def real_form(value):
    # e^{(a + bi) t} of a real matrix as e^{at}(cos bt + i sin bt), so that what cancels is gone;
    # (e^{3t} + e^{t})/2 rather than (e^{2t} + 1)e^{t}/2.
    value = sp.simplify(sp.expand_complex(value)) if value.has(sp.I) else sp.simplify(value)
    return sp.together(sp.expand(value))

def matrix_latex(builder, value):
    """
    A matrix whose entries are fractions over one denominator with that
    taken out in front, as a textbook writes an inverse: 1/(ad - bc) times
    a matrix with no fractions in it.
    """
    if builder.decimals or value.rows * value.cols < 2:
        return builder.latex(value)
    denominators = [sp.denom(sp.together(cell)) for cell in value if cell != 0]
    if not denominators:
        return builder.latex(value)
    common = sp.factor(reduce(sp.lcm, denominators))
    if common == 1 or common == -1:
        return builder.latex(value)
    inner = (value * common).applyfunc(lambda cell: sp.expand(sp.cancel(cell)))
    if any(sp.denom(sp.together(cell)) != 1 for cell in inner):
        return builder.latex(value)
    return builder.latex(1 / common) + " " + builder.latex(inner)

def matrix_op(builder, value, op):
    if not isinstance(value, sp.MatrixBase):
        raise Unsupported("not-matrix")
    if op in ("inverse", "det", "trace", "diagonalize", "exp") and not value.is_square:
        raise Unsupported("square")
    if op == "inverse":
        if sp.simplify(value.det()) == 0:
            raise Unsupported("singular")
        return {"latex": matrix_latex(builder, simplified(value.inv()))}
    if op == "transpose":
        return {"latex": builder.latex(value.T)}
    if op == "det":
        return {"latex": builder.latex(sp.factor(sp.simplify(value.det())))}
    if op == "rank":
        return {"latex": builder.latex(sp.Integer(value.rank(simplify=True)))}
    if op == "trace":
        return {"latex": builder.latex(sp.simplify(value.trace()))}
    if op == "rref":
        return {"latex": builder.latex(simplified(value.rref(simplify=True)[0]))}
    if op in ("nullspace", "columnspace"):
        found = value.nullspace(simplify=True) if op == "nullspace" else value.columnspace(simplify=True)
        return {"vectors": [builder.latex(whole_vector(simplified(vector))) for vector in found]}
    if op == "diagonalize":
        jordan = not value.is_diagonalizable()
        p, d = value.jordan_form() if jordan else value.diagonalize(sort=True)
        return {"similar": {"p": builder.latex(simplified(p)), "d": builder.latex(simplified(d)), "jordan": jordan}}
    if op == "exp":
        time = builder.symbol("t")
        return {"latex": matrix_latex(builder, (value * time).exp().applyfunc(real_form))}
    raise Unsupported(op)

class Slow(Exception):
    pass

def within(seconds, work):
    # SymPy can think for minutes about an equation it cannot solve: given up on after a few seconds where the system allows.
    if not hasattr(signal, "SIGALRM"):
        return work()
    def stop(*_):
        raise Slow()
    before = signal.signal(signal.SIGALRM, stop)
    signal.alarm(seconds)
    try:
        return work()
    finally:
        signal.alarm(0)
        signal.signal(signal.SIGALRM, before)

def real_value(value):
    try:
        number = complex(sp.N(value, 30))
    except Exception:
        return None
    if abs(number.imag) > 1e-12 * max(1.0, abs(number.real)):
        return None
    return number.real

def roots_near(h, x, near):
    """The real solution of h = 0 nearest near, if one is within a millionth of it."""
    found = sp.solveset(sp.Eq(h, 0), x, domain=sp.S.Reals)
    tolerance = 1e-6 * max(1.0, abs(near))
    best = [None, None]
    def consider(value):
        number = real_value(value)
        if number is None:
            return
        distance = abs(number - near)
        if distance < tolerance and (best[0] is None or distance < best[0]):
            best[0], best[1] = distance, value
    def walk(each):
        if isinstance(each, sp.FiniteSet):
            for value in each:
                consider(value)
        elif isinstance(each, sp.Union):
            for part in each.args:
                walk(part)
        elif isinstance(each, sp.ImageSet) and len(each.lamda.variables) == 1:
            # x = 2πn + π/4: the n nearest near.
            n = each.lamda.variables[0]
            body = each.lamda.expr
            at0, at1 = real_value(body.subs(n, 0)), real_value(body.subs(n, 1))
            if at0 is None or at1 is None or at0 == at1 or sp.diff(body, n, 2) != 0:
                return
            middle = round((near - at0) / (at1 - at0))
            for k in (middle - 1, middle, middle + 1):
                consider(sp.simplify(body.subs(n, k)))
        elif isinstance(each, sp.Intersection):
            for part in each.args:
                if isinstance(part, sp.FiniteSet):
                    walk(part)
    walk(found)
    return best[1]

def plot_point(builder, request, exprs, variable):
    kind = request.get("pointKind")
    near = float(request["near"])
    f = worked(builder.build(exprs[0]))
    if isinstance(f, sp.MatrixBase):
        raise Unsupported("matrix")
    if kind == "at":
        x = sp.nsimplify(near) if near != 0 else sp.Integer(0)
    else:
        if kind == "intersection":
            h = f - worked(builder.build(exprs[1]))
        elif kind == "extremum":
            h = sp.diff(f, variable)
        else:
            h = f
        x = within(4, lambda: roots_near(sp.simplify(h), variable, near))
        if x is None:
            raise Unsupported("no-root")
    y = within(3, lambda: sp.simplify(f.subs(variable, x)))
    if real_value(y) is None:
        raise Unsupported("no-root")
    x = sp.simplify(x)
    # Numbers written with decimals stay exact here: a point is shown in decimals besides.
    builder.decimals = False
    texts = [builder.latex(x), builder.latex(y)]
    if any(len(text) > 80 for text in texts):
        raise Unsupported("long")
    return {"point": texts, "values": [real_value(x), real_value(y)]}

${SOLID_CONICS}

${SOLID_SYMBOLIC}

def solve_domains(builder, request, variables):
    domains = {v: (sp.S.Reals if v.is_real else sp.S.Complexes) for v in variables}
    for v in variables:
        if v.is_positive:
            domains[v] = sp.Interval.open(0, sp.oo)
    def restriction(rule, base):
        op = rule["op"]
        if op == "or":
            return sp.Union(*(sp.Intersection(*(restriction(item, base) for item in group))
                              for group in rule["alternatives"]))
        if op == "integer":
            return sp.S.Integers
        if op == "real":
            return sp.S.Reals
        end = builder.build(rule["endpoint"])
        if op == "!=":
            return base - sp.FiniteSet(end)
        if op in ("<", "<="):
            return sp.Interval(-sp.oo, end, right_open=(op == "<"))
        return sp.Interval(end, sp.oo, left_open=(op == ">"))
    for rule in request.get("rootBounds", []):
        var = builder.symbols.get(rule["name"])
        if var in domains:
            domains[var] = domains[var].intersect(restriction(rule, domains[var]))
    return domains

def solve_equations(builder, request, equations, variables):
    guards = builder.guards
    builder.guards = None
    domains = solve_domains(builder, request, variables)
    if any(domain is sp.S.EmptySet for domain in domains.values()) or sp.S.false in equations or sp.S.false in guards:
        return []
    equations = [eq for eq in equations if eq is not sp.S.true and eq != 0]
    if not equations and not (len(variables) == 1 and domains[variables[0]].is_finite_set):
        raise Unsupported("identity")
    # solve() may return just representative angles or [] for both identities and contradictions.
    # For a scalar equation with no parameters use the solution set in the stated domain.
    scalar = len(variables) == 1 and all(eq.free_symbols <= set(variables) for eq in equations)
    if scalar:
        var = variables[0]
        domain = domains[var]
        roots = domain
        for eq in equations:
            roots = roots.intersect(sp.solveset(eq, var, domain=domain))
        if roots is sp.S.EmptySet:
            return []
        if roots.has(sp.ConditionSet):
            raise Unsupported("unresolved-roots")
        if roots.is_finite_set is not True:
            # SymPy leaves is_finite_set unknown on images of the integers.
            # A nonconstant arithmetic progression in a union certifies infinity.
            pieces = roots.args if isinstance(roots, sp.Union) else (roots,)
            progression = any(isinstance(part, sp.ImageSet) and part.base_set == sp.S.Integers
                              and part.lamda.expr.is_polynomial(*part.lamda.variables)
                              and sp.degree(part.lamda.expr, part.lamda.variables[0]) == 1
                              for part in pieces)
            raise Unsupported("infinite-roots" if roots.is_finite_set is False or progression else "unresolved-roots")
        if not isinstance(roots, (sp.FiniteSet, sp.Range)) or len(roots) > 256:
            raise Unsupported("unresolved-roots")
        key = (lambda value: float(value.evalf())) if domain.is_subset(sp.S.Reals) else sp.default_sort_key
        found = [{var: value} for value in sorted(roots, key=key)]
    else:
        if any(f.has(*variables) for eq in equations for f in eq.atoms(sp.sin, sp.cos, sp.tan, sp.cot, sp.csc, sp.sec)):
            raise Unsupported("unresolved-roots")
        found = sp.solve(equations, variables, dict=True)
        if not found and any(eq.free_symbols - set(variables) for eq in equations):
            raise Unsupported("unresolved-roots")
    checked = []
    for solution in found:
        allowed = [guard.subs(solution) for guard in guards]
        conditional = False
        for var, value in solution.items():
            if value.has(sp.zoo, sp.nan, sp.oo, -sp.oo):
                allowed.append(sp.S.false)
            # A symbolic formula in parameters may require assumptions on those
            # parameters. Never guess whether it satisfies an explicit interval.
            if not value.free_symbols or domains[var] not in (sp.S.Reals, sp.S.Complexes):
                member = domains[var].contains(value)
                allowed.append(member)
                if member is not sp.S.true:
                    conditional = True
        if sp.S.false in allowed:
            continue
        if conditional or any(test is not sp.S.true and (scalar or not test.free_symbols) for test in allowed):
            raise Unsupported("unresolved-roots")
        checked.append(solution)
    return checked

def rational_expression(node):
    # Restrict this to ordinary algebra. A variable inside a limit, integral or sum
    # may be bound, and its exclusions do not belong on the result.
    kind = node["kind"]
    if kind in ("number", "symbol", "constant"):
        return True
    if kind == "negate":
        return rational_expression(node["operand"])
    if kind in ("add", "subtract", "multiply", "divide"):
        return rational_expression(node["left"]) and rational_expression(node["right"])
    if kind == "power":
        exponent = node["exponent"]
        if exponent["kind"] == "negate":
            exponent = exponent["operand"]
        return (exponent["kind"] == "number" and isinstance(exponent["value"], int)
                and exponent["value"] <= 32 and rational_expression(node["base"]))
    return False

${RATIONAL_ANALYSIS}

def cancelled_points(builder, result):
    # Only list exclusions that the simplified expression no longer shows.
    # Keep them out of the LaTeX value used by other symbolic operations.
    if not builder.guards or builder.decimals:
        return {}
    exclusions = []
    for guard in builder.guards:
        if not isinstance(guard, sp.Unequality) or len(guard.free_symbols) != 1:
            continue
        x, = guard.free_symbols
        denominator = guard.lhs.as_numer_denom()[0]
        if not denominator.is_polynomial(x) or sp.degree(denominator, x) not in (1, 2):
            continue
        for root in sp.roots(denominator, x):
            if x.is_real and root.is_real is not True or x.is_positive and root.is_positive is not True:
                continue
            if result.subs(x, root).has(sp.zoo, sp.nan, sp.oo, -sp.oo):
                continue
            text = builder.latex(x) + r" \ne " + builder.latex(root)
            if text not in exclusions:
                exclusions.append(text)
    return {"domain": r",\; ".join(exclusions)} if exclusions else {}

def handle(request):
    builder = Builder(request.get("positive"), request.get("complex"))
    op = request["op"]
    exprs = request.get("exprs", [])
    if request.get("coordinates") and op in ("simplify", "solve", "integrate"):
        builder.timed = lambda value, names: in_time(builder, value, request, names)
        # The dots of a complex coordinate, as z of z z^*, are complex too: before any is built, as an unknown.
        for row in request["coordinates"]:
            if row and row[0].get("name") in builder.complex:
                builder.complex.update(each.get("name") for each in row)
    variables = [builder.build(each) for each in request.get("vars", [])]
    if op == "analyze":
        # This command describes the natural real domain of the expression.
        # A positive assumption elsewhere would erase exclusions before we see them.
        return within(5, lambda: analyze_rational(exprs[0], request["vars"][0]))
    if op == "plotIntersections":
        return plot_intersections(builder, request, exprs, variables)
    # The values given the dots, put in once every derivative by t is taken: see in_time.
    def built(node):
        value = builder.build(node)
        given = {builder.build(name): builder.build(each) for name, each in request.get("timeValues", [])}
        return value.subs(given, simultaneous=True) if given and builder.timed is not None else value
    if op == "solve":
        builder.guards = []
        equations = []
        for each in exprs:
            if each["kind"] == "equation":
                equations.append(sp.Eq(worked(built(each["left"])), worked(built(each["right"]))))
            else:
                equations.append(worked(built(each)))
        # Only those left once the derivatives by t are taken, as \ddot r of d/dt(\dot r) = 2: no more than the equations.
        if request.get("present"):
            variables = [name for name in variables if any(getattr(each, "has", lambda _: False)(name) for each in equations)]
            if not variables or len(variables) > len(equations):
                raise Unsupported("unknowns")
        found = within(5, lambda: solve_equations(builder, request, equations, variables))
        # A root is written after an equality. Keep exact rationals and radicals
        # even when a decimal occurred in the equation or its bounds.
        builder.decimals = False
        solutions = []
        for solution in found:
            solutions.append([[builder.latex(name), builder.latex(simplified(solution[name]))] for name in variables if name in solution])
        return {"solutions": solutions}
    if op == "congruence":
        found = congruences(builder, exprs, variables[0])
        if not found:
            return {"solutions": []}
        modulus = found[0][1]
        residues = ", ".join(str(r) for r, _ in found)
        return {"latex": builder.latex(variables[0]) + r" \equiv " + residues + r" \pmod{" + str(modulus) + "}"}
    if op == "simplify" and not request.get("modulus") and rational_expression(exprs[0]):
        builder.guards = []
    value = built(exprs[0])
    if op in MATRIX_OPS:
        return matrix_op(builder, worked(value), op)
    if op == "equal":
        other = builder.build(exprs[1])
        if value.has(sp.nan, sp.zoo) or other.has(sp.nan, sp.zoo):
            raise Unsupported("undefined")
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
    if op == "integrate":
        return integral(builder, value, variables, request)
    if op == "plotPoint":
        try:
            return plot_point(builder, request, exprs, variables[0])
        except Slow:
            raise Unsupported("slow")
    value = worked(value)
    if op == "series":
        if isinstance(value, sp.MatrixBase):
            raise Unsupported("matrix")
        point = builder.build(request["point"]) if request.get("point") else sp.Integer(0)
        return {"latex": series(builder, value, variables[0], point)}
    modulus = request.get("modulus")
    if modulus and op in ("simplify", "expand", "factor"):
        if isinstance(value, sp.MatrixBase):
            raise Unsupported("mod")
        return {"latex": builder.latex(over_field(value, int(modulus), op))}
    if op == "minpoly":
        if value.free_symbols:
            raise Unsupported("minpoly")
        try:
            return {"latex": builder.latex(sp.minimal_polynomial(value, variables[0]))}
        except Exception:
            raise Unsupported("minpoly")
    if op == "galois":
        name, order = galois(value, variables[0])
        return {"latex": name, "order": order}
    if op == "simplify":
        if isinstance(value, sp.MatrixBase):
            return {"latex": matrix_latex(builder, simplified(value)), "decimals": builder.decimals}
        result = simplified(value)
        return dict({"latex": builder.latex(result), "decimals": builder.decimals}, **number_of(result), **cancelled_points(builder, result))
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
    except Slow:
        send({"id": request.get("id"), "ok": False, "unsupported": "slow", "error": "slow"})
    except Unsupported as error:
        send({"id": request.get("id"), "ok": False, "unsupported": error.what, "error": error.what})
    except Exception as error:
        send({"id": request.get("id"), "ok": False, "error": (type(error).__name__ + ": " + str(error))[:500]})
`

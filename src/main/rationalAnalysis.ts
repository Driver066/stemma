/** Part of the SymPy bridge. Analyze the original real function, including
 * points missing from the graph after reduction to a polynomial quotient. */
export const RATIONAL_ANALYSIS = String.raw`
def analysis_roots(poly):
    # real_roots is complete over QQ. Do not discard implicit roots or print
    # decimal approximations as endpoints of an exact set.
    roots = set(poly.real_roots())
    return None if any(r.has(sp.CRootOf) for r in roots) else roots

def analysis_range(p, q, x, excluded):
    if p.degree() <= 0 and q.degree() == 0:
        return sp.FiniteSet(p.as_expr() / q.as_expr())
    critical = analysis_roots(p.diff() * q - p * q.diff())
    if critical is None:
        return None
    f = p.as_expr() / q.as_expr()
    # On each open piece the function is continuous and strictly monotone.
    # Add back only the attained critical values. Deleting a hole's ordinate
    # from the whole range would miss a second preimage on another piece.
    cuts = [-sp.oo, *sorted(critical | excluded), sp.oo]
    attained = [sp.simplify(f.subs(x, t)) for t in critical - excluded]
    images = [sp.FiniteSet(*attained)]
    for left, right in zip(cuts, cuts[1:]):
        a = sp.limit(f, x, left, dir="+")
        b = sp.limit(f, x, right, dir="-")
        if a.is_extended_real is not True or b.is_extended_real is not True or a == b:
            return None
        images.append(sp.Interval.open(*sorted([a, b])))
    return sp.Union(*images)

def analyze_rational(node, variable):
    if not rational_expression(node):
        raise Unsupported("rational-function")

    # Bound the expansion before building powers. Even small exponents
    # multiply when nested, and cancellation may expand both polynomials.
    def cost(term):
        kind = term["kind"]
        if kind == "power":
            power = term["exponent"]
            if power["kind"] == "negate":
                power = power["operand"]
            return max(1, power["value"]) * cost(term["base"])
        if kind in ("add", "subtract", "multiply", "divide"):
            return cost(term["left"]) + cost(term["right"])
        if kind == "negate":
            return cost(term["operand"])
        return 1

    if cost(node) > 128:
        raise Unsupported("analysis-size")
    builder = Builder([])
    x = builder.build(variable)
    builder.guards = []
    value = builder.build(node)
    builder.decimals = False
    if value.has(sp.zoo, sp.nan) or sp.S.false in builder.guards:
        raise Unsupported("undefined")

    def poly(expr):
        try:
            return sp.Poly(expr, x, domain=sp.QQ)
        except (sp.PolynomialError, sp.polys.polyerrors.CoercionFailed):
            raise Unsupported("rational-function")

    def required_roots(polynomial):
        roots = analysis_roots(polynomial)
        if roots is None:
            raise Unsupported("analysis")
        return roots

    # Every division and negative power records its own guard before SymPy
    # simplifies the parent. Nested fractions can therefore have holes even
    # when the whole function reduces to a nonzero constant.
    p, q = map(poly, sp.cancel(value).as_numer_denom())
    poles = required_roots(q)
    excluded = poles.copy()
    for guard in builder.guards:
        if guard is sp.S.true:
            continue
        if not isinstance(guard, sp.Unequality):
            raise Unsupported("analysis")
        denominator = poly(sp.cancel(guard.lhs).as_numer_denom()[0])
        if denominator.is_zero:
            raise Unsupported("undefined")
        excluded.update(required_roots(denominator))

    def real_line(missing):
        if not missing:
            return builder.latex(sp.S.Reals)
        return builder.latex(sp.Complement(sp.S.Reals, sp.FiniteSet(*missing), evaluate=False))

    domain = real_line(excluded)
    zeros = domain if p.is_zero else None
    if not p.is_zero:
        roots = analysis_roots(p)
        if roots is not None:
            zeros = builder.latex(sp.FiniteSet(*(roots - excluded)))
    f = p.as_expr() / q.as_expr()
    holes = [[builder.latex(t), builder.latex(sp.simplify(f.subs(x, t)))] for t in sorted(excluded - poles)]
    # The quotient is a horizontal or slant asymptote only when the
    # remainder is nonzero. A line does not count as its own asymptote.
    quotient, remainder = p.div(q)
    line = builder.latex(quotient.as_expr()) if not remainder.is_zero and quotient.degree() <= 1 else None
    image = analysis_range(p, q, x, excluded)
    range_tex = None
    if image is not None:
        missing = sp.S.Reals - image
        range_tex = real_line(missing) if missing.is_FiniteSet else builder.latex(image)
    return {"analysis": {"domain": domain, "range": range_tex, "zeros": zeros,
                         "holes": holes, "poles": [builder.latex(t) for t in sorted(poles)], "line": line}}
`

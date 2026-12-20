/**
 * Part of symbolicBridge.ts. Reduce equations before sampling so a tangent
 * point or line can be found even if it misses every triangle in the mesh.
 * A missing group means that the caller should still intersect its meshes.
 */
export const SOLID_SYMBOLIC = String.raw`
from itertools import combinations
from math import isfinite
from time import monotonic

def solid_weight(node, constant=False):
    """Bound expansion before Builder evaluates powers, even constant ones."""
    kind = node["kind"]
    if kind in ("number", "constant") or (kind == "symbol" and not constant):
        return 1
    if kind == "negate":
        return 1 + solid_weight(node["operand"], constant)
    if kind in ("add", "subtract", "multiply", "divide"):
        return 1 + solid_weight(node["left"], constant) + solid_weight(node["right"], constant or kind == "divide")
    if kind == "power":
        power = node["exponent"]
        if power["kind"] == "number" and power["value"] in (0, 1, 2, 3, 4):
            return 1 + max(1, power["value"]) * solid_weight(node["base"], constant)
    if kind == "root" and node["index"]["kind"] == "number" and node["index"]["value"] == 2:
        return 1 + solid_weight(node["radicand"], True)
    raise Unsupported("solid")

def solid_polynomial(expr, axes):
    poly = sp.Poly(expr, *axes)
    if poly.total_degree() > 4 or not expr.free_symbols.issubset(axes):
        raise Unsupported("solid")
    if any(c.is_real is not True or c.is_finite is not True for c in poly.coeffs()):
        raise Unsupported("solid")
    return poly

def solid_rows(rows):
    # Try the simplest equation first. Subtracting two sphere equations,
    # for example, leaves the plane containing their common circle.
    yield from sorted(enumerate(rows), key=lambda pair: pair[1].total_degree())
    for (i, a), (_, b) in combinations(enumerate(rows), 2):
        if a.total_degree() != b.total_degree():
            continue
        for term in a.monoms():
            if sum(term) != a.total_degree():
                continue
            coefficient = b.coeff_monomial(term)
            if coefficient.is_zero is False:
                yield i, sp.Poly(a.as_expr()*coefficient - b.as_expr()*a.coeff_monomial(term), *a.gens)
                break

def solid_pivot(rows, axes):
    """Isolate a coordinate using only reversible steps. Never divide
    by a variable expression, which could discard an entire branch."""
    pending = []
    for index, row in solid_rows(rows):
        if row.is_ground:
            if row.as_expr().is_zero is False:
                return index, None, []  # contradictory equations
            continue
        for axis in reversed(axes):
            coefficient = row.diff(axis)
            if coefficient.is_ground and coefficient.as_expr().is_zero is False:
                return index, axis, [-row.as_expr().subs(axis, 0) / coefficient.as_expr()]
        pending.append((index, row))

    # A squared plane can be a contact plane. A univariate quadratic can
    # also give two parallel sections. Require all roots, with multiplicity.
    for index, row in pending:
        reduced = row.sqf_part()
        if reduced.total_degree() == 1:
            axis = next(a for a in reversed(axes) if reduced.degree(a))
            return index, axis, [-reduced.as_expr().subs(axis, 0) / reduced.coeff_monomial(axis)]
        if len(reduced.free_symbols) == 1 and reduced.total_degree() == 2:
            axis = next(iter(reduced.free_symbols))
            roots = sp.roots(reduced.as_expr(), axis)
            if sum(roots.values()) == 2 and all(r.is_real is not None for r in roots):
                return index, axis, [r for r in roots if r.is_real]
    raise Unsupported("solid")

def solid_contacts(section, axes, lift):
    # An equation quadratic in v can have a fourth-degree discriminant
    # in u. A negative leading term and only even real roots certify
    # that it is never positive. The roots are then the entire section.
    for u, v in (axes, axes[::-1]):
        if section.degree(v) != 2:
            continue
        a, b, c = sp.Poly(section.as_expr(), v).all_coeffs()
        if a.free_symbols or a.is_zero is not False:
            continue
        disc = sp.Poly(b*b - 4*a*c, u)
        if disc.is_zero or disc.degree() not in (2, 4) or not disc.LC().is_negative:
            continue
        roots = sp.roots(disc, cubics=False, quartics=False)
        if sum(roots.values()) != disc.degree() or any(r.is_real is None for r in roots):
            continue
        if all(n % 2 == 0 for r, n in roots.items() if r.is_real):
            return [tuple(coord.xreplace({u: r, v: -b.subs(u, r)/(2*a)}) for coord in lift)
                    for r in roots if r.is_real]
    return None

def solid_real_roots(poly):
    """Accept radicals and factorizations only if they account for all roots."""
    axis = next(iter(poly.free_symbols))
    roots = sp.roots(poly.as_expr(), axis, cubics=False, quartics=False)
    if sum(roots.values()) != poly.degree(axis) or any(r.is_real is None for r in roots):
        raise Unsupported("solid")
    return axis, [r for r in roots if r.is_real]

def solid_solve(builder, exprs, axes, lift, bounds):
    rows = [solid_polynomial(expr, axes) for expr in exprs]
    if any(p.is_ground and p.as_expr().is_zero is False for p in rows):
        return [], []
    rows = [p for p in rows if not p.is_zero]
    if not rows:
        if len(axes) == 1:
            return [], []  # a common line contributes no isolated triple points
        raise Unsupported("solid")
    if len(axes) == 2 and len(rows) == 1:
        # Retain a repeated factor once, e.g. the circle of contact of
        # (x² + y² - 2)² with the horizontal plane through zero.
        section = rows[0]
        if section.total_degree() > 2:
            section = section.sqf_part()
        if section.total_degree() > 2 and len(section.free_symbols) == 1:
            axis, roots = solid_real_roots(section)
            points, curves = [], []
            for root in roots:
                found, paths = solid_conic(builder, axis - root, axes, lift, bounds)
                points.extend(found)
                curves.extend(paths)
            return points, curves
        if section.total_degree() > 2:
            isolated = solid_contacts(section, axes, lift)
            if isolated is not None:
                return isolated, []
        return solid_conic(builder, section.as_expr(), axes, lift, bounds)
    if len(axes) == 1:
        if len(rows) != 1:
            raise Unsupported("solid")
        axis, roots = solid_real_roots(rows[0])
        return [tuple(c.subs(axis, r) for c in lift) for r in roots], []

    index, axis, values = solid_pivot(rows, axes)
    remaining = tuple(a for a in axes if a != axis)
    points, curves = [], []
    for value in values:
        expressions = [p.as_expr().subs(axis, value) for i, p in enumerate(rows) if i != index]
        world = tuple(c.subs(axis, value) for c in lift)
        found, paths = solid_solve(builder, expressions, remaining, world, bounds)
        points.extend(found)
        curves.extend(paths)
    return points, curves

def solid_points(builder, points, exprs, axes, bounds):
    result = []
    for point in points:
        point = tuple(sp.simplify(c) for c in point)
        if any(c.is_real is not True or c.free_symbols for c in point):
            raise Unsupported("solid")
        # Only a point satisfying every original equation is an exact answer.
        if any(sp.simplify(f.subs(dict(zip(axes, point)))) != 0 for f in exprs):
            raise Unsupported("solid")
        at = [float(c) for c in point]
        if not all(map(isfinite, at)):
            raise Unsupported("solid")
        if all(bounds[2*i] <= c <= bounds[2*i+1] for i, c in enumerate(at)):
            result.append({"at": at, "latex": [builder.latex(c) for c in point]})
    return result

def solid_equation(builder, node, axes):
    # Keep an outer function separate so we can invert it with the right
    # real domain. In particular, squaring an upper hemisphere loses z >= 0.
    if node["kind"] == "subtract" and node["left"].get("name") == "z" and node["left"]["kind"] == "symbol":
        rhs = node["right"]
        kind = rhs.get("fn") if rhs["kind"] == "call" else None
        if rhs["kind"] == "root" and rhs["index"].get("value") == 2:
            kind = "sqrt"
        if kind in ("sqrt", "abs", "sin", "cos"):
            arg = rhs["radicand" if kind == "sqrt" else "argument"]
            if solid_weight(arg) > 512:
                raise Unsupported("solid")
            poly = solid_polynomial(builder.build(arg), axes[:2])
            if not poly.is_ground:
                fn = sp.sqrt if kind == "sqrt" else FUNCTIONS[kind]
                return axes[2] - fn(poly.as_expr()), (kind, poly)
    if solid_weight(node) > 512:
        raise Unsupported("solid")
    return solid_polynomial(builder.build(node), axes).as_expr(), None

def solid_levels(kind, poly, h, bounds):
    if kind in ("sqrt", "abs"):
        if h.is_negative:
            return []
        if not h.is_nonnegative:
            raise Unsupported("solid")
        return [h*h] if kind == "sqrt" else list({h, -h})
    # A linear phase on a rectangle reaches its extrema at its corners.
    # Bound the number of periods before asking solveset for all levels.
    if poly.total_degree() != 1:
        raise Unsupported("solid")
    x, y = poly.gens
    values = [poly.as_expr().subs({x: sp.Rational(str(u)), y: sp.Rational(str(v))})
              for u in bounds[:2] for v in bounds[2:4]]
    lo, hi = sp.floor(min(values)), sp.ceiling(max(values))
    if hi - lo > 100:
        raise Unsupported("solid")
    t = sp.Dummy(real=True)
    roots = sp.solveset(FUNCTIONS[kind](t) - h, t, domain=sp.Interval(lo, hi))
    if roots is sp.S.EmptySet:
        return []
    if not isinstance(roots, sp.FiniteSet):
        raise Unsupported("solid")
    return list(roots)

def solid_systems(group, axes, bounds):
    normal = [expr for expr, outer in group if outer is None]
    graphs = [outer for _, outer in group if outer is not None]
    if not graphs:
        return [normal]
    z = axes[2]
    if len(graphs) != 1:
        raise Unsupported("solid")
    kind, poly = graphs[0]
    for expr in normal:
        if expr.free_symbols == {z} and expr.diff(z) == 1:
            h = -expr.subs(z, 0)
            return [normal + [poly.as_expr() - root] for root in solid_levels(kind, poly, h, bounds)]
    raise Unsupported("solid")

def plot_intersections(builder, request, exprs, variables):
    bounds = request["bounds"]
    axes = tuple(variables)
    if not (2 <= len(exprs) <= 5 and len(axes) == 3 and len(bounds) == 6 and all(map(isfinite, bounds))):
        raise Unsupported("solid")
    cuts = []
    deadline = monotonic() + 3
    def solve():
        equations = {}
        for i, node in enumerate(exprs):
            try:
                expr, outer = solid_equation(builder, node, axes)
                if expr.free_symbols:
                    equations[i] = (expr, outer)
            except (Unsupported, sp.polys.polyerrors.BasePolynomialError, ArithmeticError, ValueError):
                continue
        builder.decimals = False  # decimal inputs were built as exact rationals
        for count in (2, 3):
            for items in combinations(equations, count):
                if monotonic() > deadline:
                    return
                group = [equations[i] for i in items]
                try:
                    points, curves = [], []
                    for system in solid_systems(group, axes, bounds):
                        found, paths = solid_solve(builder, system, axes, axes, bounds)
                        points.extend(solid_points(builder, found, [expr for expr, _ in group], axes, bounds))
                        curves.extend(paths)
                    cuts.append({"items": items, "points": points, "curves": curves if count == 2 else []})
                except (Unsupported, sp.polys.polyerrors.BasePolynomialError, ArithmeticError, ValueError, NotImplementedError):
                    continue
    try:
        within(3, solve)
    except Slow:
        pass  # keep completed sections and leave the rest to the mesh
    return {"cuts": cuts}
`

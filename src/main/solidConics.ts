/** Part of the SymPy bridge. Algebra is exact up to the point where a curve
 * has to be clipped to the display box and drawn as a path. */
export const SOLID_CONICS = String.raw`
def solid_paths(coords, t, bounds, points, seams=None, pole=False):
    """Clip a rational parametrization at the six box faces before sampling.
    Each unbounded end goes to infinity, so is outside the box. An ellipse
    uses two bounded half-angle charts instead, each on [-1, 1]."""
    import math

    def coefficients(expr):
        p = sp.Poly(expr, t)
        if p.degree() > 16:
            raise Unsupported("solid")
        values = [float(c) for c in p.all_coeffs()]
        if not all(map(math.isfinite, values)) or (not p.is_zero and not values[0]):
            raise Unsupported("solid")
        return values

    def evaluate(coefs, s):
        value = 0
        for c in coefs:
            value = value * s + c
        return value

    # Roots of numerator - face * denominator partition the parameter into
    # intervals wholly inside or wholly outside. Isolate real roots only.
    arc = seams is not None
    cuts = {-1., 1.} if arc else ({0.} if pole else set())
    faces = {}
    terms = []
    for i, coord in enumerate(coords):
        numerator, denominator = sp.fraction(sp.cancel(coord))
        terms.append((coefficients(numerator), coefficients(denominator)))
        for face in bounds[2*i:2*i+2]:
            p = sp.Poly(numerator - sp.Rational(str(face)) * denominator, t)
            if p.is_ground:
                continue
            exact = p
            # Keep rational faces exact. Approximate radicals for clipping
            # only, never for the symbolic classification of a tangency.
            if not (p.domain.is_ZZ or p.domain.is_QQ):
                p = sp.Poly.from_list([sp.Rational(str(c.evalf(30))) for c in p.all_coeffs()], t)
            for (a, b), _ in sp.intervals(p, eps=sp.Rational(1, 10**16)):
                s = float((a + b) / 2)
                if not arc or -1 < s < 1:
                    cuts.add(s)
                    faces[s] = exact

    def sample(s):
        return [evaluate(n, s) / evaluate(d, s) for n, d in terms]

    def inside(p):
        return all(bounds[2*i] <= c <= bounds[2*i+1] for i, c in enumerate(p))

    cuts = sorted(cuts)
    visible = []
    for a, b in zip(cuts, cuts[1:]):
        if inside(sample((a + b) / 2)):
            if visible and visible[-1][1] == a:
                visible[-1][1] = b
            else:
                visible.append([a, b])
    # A curve can graze a box face or meet just a corner. Recover the
    # parameter exactly only for cuts with no adjacent visible interval.
    for s in cuts:
        if (pole and s == 0) or any(a <= s <= b for a, b in visible):
            continue
        if any(c < bounds[2*i] - 1e-10 or c > bounds[2*i+1] + 1e-10 for i, c in enumerate(sample(s))):
            continue
        if arc and abs(s) == 1:
            # At a shared endpoint both half-charts must agree it is isolated.
            if s not in seams:
                seams.add(s)
                continue
            root = sp.Integer(s)
        else:
            roots = sp.roots(faces[s], cubics=False, quartics=False)
            near = [r for r in roots if r.is_real and math.isclose(float(r), s, rel_tol=1e-12, abs_tol=1e-12)]
            if len(near) != 1:
                raise Unsupported("solid")
            root = near[0]
        points.append(tuple(c.subs(t, root) for c in coords))
    paths = []
    straight = all(len(n) <= 2 and len(d) == 1 for n, d in terms)
    for a, b in visible:
        count = 1 if straight else (128 if arc else 256) // len(visible)
        if pole and a * b <= 0:
            raise Unsupported("solid")
        path = []
        for i in range(count + 1):
            r = i / count
            # Space hyperbola samples logarithmically towards the asymptote.
            s = a * (b / a) ** r if pole else a * (1 - r) + b * r
            point = sample(s)
            if not all(math.isfinite(c) for c in point):
                raise Unsupported("solid")
            for j, c in enumerate(point):
                lo, hi = bounds[2*j:2*j+2]
                if c < lo - (hi-lo)*1e-7 or c > hi + (hi-lo)*1e-7:
                    raise Unsupported("solid")
                point[j] = min(hi, max(lo, c))
            path.append(point)
        paths.append(path)
    return paths

def solid_conic(builder, expr, variables, lift, bounds):
    """An explicit graph or conic in two free coordinates, lifted to (x, y, z).
    Completing the square keeps isolated contacts and repeated lines even
    when no vertex of the mesh lies on the section."""
    u, v = variables
    poly = sp.Poly(expr, u, v)
    if poly.total_degree() > 4 or poly.is_ground:
        raise Unsupported("solid")
    t = sp.Symbol("t", real=True)
    points, curves = [], []

    def at(x, y):
        return tuple(c.xreplace({u: x, v: y}) for c in lift)

    def curve(x, y, arc=False, pole=False):
        xyz = tuple(sp.expand(c) for c in at(x, y))
        if arc:
            # Rational half-angle substitution on the right and left halves.
            paths, seams = [], set()
            for sign in (1, -1):
                half = {sp.cos(t): sign*(1-t*t)/(1+t*t), sp.sin(t): 2*t/(1+t*t)}
                paths.extend(solid_paths([c.xreplace(half) for c in xyz], t, bounds, points, seams))
            xyz = tuple(sp.trigsimp(c) for c in xyz)
        else:
            paths = solid_paths(xyz, t, bounds, points, pole=pole)
        if paths:
            latex = r"(x,y,z)=\left(" + ", ".join(builder.latex(c) for c in xyz) + r"\right)"
            if pole:
                latex += r",\quad t\ne 0"
            curves.append({"latex": latex, "paths": paths})

    def sign(a):
        if a.is_zero:
            return 0
        if a.is_positive:
            return 1
        if a.is_negative:
            return -1
        raise Unsupported("solid")

    # Any explicit graph, including e.g. y = x^4. A variable coefficient
    # would need separate treatment where it vanishes.
    for axis, other in ((v, u), (u, v)):
        coeff = poly.diff(axis)
        if coeff.is_ground and sign(coeff.as_expr()):
            value = -poly.as_expr().xreplace({axis: sp.S.Zero, other: t}) / coeff.as_expr()
            if axis == v:
                curve(t, value)
            else:
                curve(value, t)
            return points, curves
    if poly.total_degree() > 2:
        raise Unsupported("solid")

    # a v² + (b u + c) v + f(u) = 0. Prefer a nonzero square term.
    if not poly.coeff_monomial(v**2) and poly.coeff_monomial(u**2):
        u, v = v, u
    a = poly.coeff_monomial(v**2)
    b, c = poly.coeff_monomial(u*v), poly.coeff_monomial(v)
    f = poly.as_expr().subs(v, 0)
    if not a:
        # A rectangular hyperbola, or a pair of crossed lines.
        h = -c/b
        k = -poly.coeff_monomial(u)/b
        product = -f.subs(u, h)/b
        if sign(product):
            curve(h+t, k+product/t, pole=True)
        else:
            points.append(at(h, k))
            curve(t, k)
            curve(h, t)
        return points, curves

    # w = 2 a v + b u + c satisfies w² = A u² + B u + C.
    disc = sp.Poly((b*u+c)**2 - 4*a*f, u)
    A, B, C = (disc.nth(i) for i in (2, 1, 0))
    def draw(x, w, **options):
        curve(x, (w-b*x-c)/(2*a), **options)

    if not sign(A):
        if sign(B):
            draw((t*t-C)/B, t)
        elif not sign(C):
            draw(t, 0)
        elif sign(C) > 0:
            for s in (1, -1):
                draw(t, s*sp.sqrt(C))
        return points, curves

    h = -B/(2*A)
    k = sp.simplify(C - B*B/(4*A))
    # w² = A (u-h)² + k
    if not sign(k):
        points.append(at(h, -(b*h+c)/(2*a)))
        if sign(A) > 0:
            for s in (1, -1):
                draw(t, s*sp.sqrt(A)*(t-h))
    elif sign(A) < 0:
        if sign(k) > 0:
            draw(h+sp.sqrt(-k/A)*sp.cos(t), sp.sqrt(k)*sp.sin(t), arc=True)
    else:
        # (w + sqrt(A)(u-h)) (w - sqrt(A)(u-h)) = k.
        draw(h+(t-k/t)/(2*sp.sqrt(A)), (t+k/t)/2, pole=True)
    return points, curves
`

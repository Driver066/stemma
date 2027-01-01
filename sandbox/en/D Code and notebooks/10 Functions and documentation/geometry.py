"""Small geometry helpers, for trying the function index and usage cards."""

import math


def circle_area(radius):
    """The area of a circle, $A = \\pi r^2$.

    Args:
        radius (float): The radius $r$, not negative.

    Returns:
        float: The area.

    Raises:
        ValueError: If the radius is negative.

    Examples:
        >>> round(circle_area(1), 4)
        3.1416
    """
    if radius < 0:
        raise ValueError("the radius cannot be negative")
    return math.pi * radius**2


def triangle_area(a, b, c):
    """The area of a triangle from its sides, by Heron's formula.

    $$S = \\sqrt{p(p-a)(p-b)(p-c)}, \\quad p = \\frac{a+b+c}{2}$$

    Parameters
    ----------
    a, b, c : float
        The lengths of the three sides.

    Returns
    -------
    float
        The area, or 0 when the sides make no triangle.
    """
    p = (a + b + c) / 2
    product = p * (p - a) * (p - b) * (p - c)
    return math.sqrt(product) if product > 0 else 0.0


def distance(p, q):
    """The Euclidean distance between two points.

    Args:
        p: The first point, such as ``(x, y)`` or ``(x, y, z)``.
        q: The second point, with as many coordinates as ``p``.

    Returns:
        The distance $\\lVert p - q \\rVert$.
    """
    return math.sqrt(sum((a - b) ** 2 for a, b in zip(p, q)))


class Polygon:
    """A polygon in the plane, its corners given in order."""

    def __init__(self, vertices):
        self.vertices = list(vertices)

    def area(self):
        """The area, by the shoelace formula.

        Returns:
            float: The area, never negative.
        """
        n = len(self.vertices)
        s = 0.0
        for i in range(n):
            x1, y1 = self.vertices[i]
            x2, y2 = self.vertices[(i + 1) % n]
            s += x1 * y2 - x2 * y1
        return abs(s) / 2

    def perimeter(self):
        """The length of the boundary."""
        n = len(self.vertices)
        return sum(distance(self.vertices[i], self.vertices[(i + 1) % n]) for i in range(n))


if __name__ == "__main__":
    print(circle_area(2))
    print(triangle_area(3, 4, 5))
    print(Polygon([(0, 0), (4, 0), (4, 3)]).area())

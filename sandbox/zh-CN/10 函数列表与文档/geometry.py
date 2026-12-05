"""几何小工具：用来试函数列表和用法卡片。"""

import math


def circle_area(radius):
    """圆的面积 $A = \\pi r^2$。

    Args:
        radius (float): 半径 $r$，不能是负数。

    Returns:
        float: 面积。

    Raises:
        ValueError: 半径是负数时。

    Examples:
        >>> round(circle_area(1), 4)
        3.1416
    """
    if radius < 0:
        raise ValueError("半径不能是负数")
    return math.pi * radius**2


def triangle_area(a, b, c):
    """用海伦公式求三角形面积。

    $$S = \\sqrt{p(p-a)(p-b)(p-c)}, \\quad p = \\frac{a+b+c}{2}$$

    Parameters
    ----------
    a, b, c : float
        三条边的长度。

    Returns
    -------
    float
        面积；三条边构不成三角形时为 0。
    """
    p = (a + b + c) / 2
    product = p * (p - a) * (p - b) * (p - c)
    return math.sqrt(product) if product > 0 else 0.0


def distance(p, q):
    """两点之间的欧氏距离。

    Args:
        p: 第一个点，如 ``(x, y)`` 或 ``(x, y, z)``。
        q: 第二个点，维数和 ``p`` 相同。

    Returns:
        两点间距离 $\\lVert p - q \\rVert$。
    """
    return math.sqrt(sum((a - b) ** 2 for a, b in zip(p, q)))


class Polygon:
    """平面多边形，顶点按顺序给出。"""

    def __init__(self, vertices):
        self.vertices = list(vertices)

    def area(self):
        """用鞋带公式求面积。

        Returns:
            float: 面积（总是非负）。
        """
        n = len(self.vertices)
        s = 0.0
        for i in range(n):
            x1, y1 = self.vertices[i]
            x2, y2 = self.vertices[(i + 1) % n]
            s += x1 * y2 - x2 * y1
        return abs(s) / 2

    def perimeter(self):
        """周长。"""
        n = len(self.vertices)
        return sum(distance(self.vertices[i], self.vertices[(i + 1) % n]) for i in range(n))


if __name__ == "__main__":
    print(circle_area(2))
    print(triangle_area(3, 4, 5))
    print(Polygon([(0, 0), (4, 0), (4, 3)]).area())

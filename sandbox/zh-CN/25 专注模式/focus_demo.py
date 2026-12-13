import math

RADIUS = 2


def area(r):
    """The area of a circle of radius r."""
    s = r * r

    return math.pi * s


class Shape:
    def __init__(self):
        self.n = 0

    def grow(self):
        self.n += 1
        return self.n


print(area(RADIUS))
print(Shape().grow())

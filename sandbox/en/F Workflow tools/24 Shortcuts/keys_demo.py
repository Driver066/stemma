"""A small file for the shortcut exercises: run it, check it, fold it, format it."""


def area(width, height):
    """The area of a rectangle."""
    return width * height


def perimeter(width,height):
    return 2*(width+height)


if __name__ == "__main__":
    print("area:", area(3, 4))
    print("perimeter:", perimeter(3, 4))

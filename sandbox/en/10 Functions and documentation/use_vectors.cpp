// Works out the area of a triangle with vectors.hpp. Run it, then rest the mouse on cross to see its documentation.
#include <iostream>

#include "vectors.hpp"

int main() {
    Vec3 a{1, 0, 0};
    Vec3 b{0, 2, 0};
    std::cout << "area = " << norm(cross(a, b)) / 2 << std::endl;
    return 0;
}

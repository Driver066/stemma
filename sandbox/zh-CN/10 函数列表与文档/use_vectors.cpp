// 用 vectors.hpp 算一个三角形的面积：运行试试，再把鼠标停在 cross 上看文档。
#include <iostream>

#include "vectors.hpp"

int main() {
    Vec3 a{1, 0, 0};
    Vec3 b{0, 2, 0};
    std::cout << "面积 = " << norm(cross(a, b)) / 2 << std::endl;
    return 0;
}

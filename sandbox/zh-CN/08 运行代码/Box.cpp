#include <cstdio>

class Box {
public:
    int area(int width, int height) { return width * height; }
};

int main() {
    Box box;
    std::printf("%d\n", box.area(3, 4));
}

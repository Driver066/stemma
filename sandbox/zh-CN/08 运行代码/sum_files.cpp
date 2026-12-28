// 用样例运行。把 data.in 中所有整数的绝对值之和写入 sum.txt。
// 空文件也要写出 0。找出程序中的两个错误。
#include <fstream>

int main() {
    std::ifstream input("data.in");
    long long number, total = 0;
    bool any = false;
    while (input >> number) {
        total += number;
        any = true;
    }
    if (any) std::ofstream("sum.txt") << total;
}

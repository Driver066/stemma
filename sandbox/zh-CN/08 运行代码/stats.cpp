// 读入几个数，算平均值和标准差。运行后在输出面板里输入，例如：3 1 2 3
#include <cmath>
#include <iostream>
#include <vector>

int main() {
    std::cout << "先输入个数，再输入这些数：" << std::endl;
    int n = 0;
    std::cin >> n;
    std::vector<double> xs(n);
    for (auto& x : xs) std::cin >> x;

    double mean = 0;
    for (double x : xs) mean += x;
    mean /= n;

    double var = 0;
    for (double x : xs) var += (x - mean) * (x - mean);
    var /= n;

    std::cout << "平均值 = " << mean << "\n标准差 = " << std::sqrt(var) << std::endl;
    return 0;
}

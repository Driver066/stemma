// 读入几个数，算平均值和标准差。运行后在输出面板里输入，例如：3 1 2 3
#include <cmath>
#include <iostream>
#include <vector>

int main() {
    std::cout << "先输入个数，再输入这些数：" << std::endl;
    int n = 0;
    if (!(std::cin >> n) || n <= 0) {
        std::cerr << "请输入正整数作为样本个数。" << std::endl;
        return 1;
    }
    std::vector<double> xs;
    for (int i = 0; i < n; ++i) {
        double x;
        if (!(std::cin >> x)) {
            std::cerr << "请按指定个数输入数字。" << std::endl;
            return 1;
        }
        xs.push_back(x);
    }

    double mean = 0;
    for (double x : xs) mean += x;
    mean /= n;

    double var = 0;
    for (double x : xs) var += (x - mean) * (x - mean);
    var /= n;

    std::cout << "平均值 = " << mean << "\n标准差 = " << std::sqrt(var) << std::endl;
    return 0;
}

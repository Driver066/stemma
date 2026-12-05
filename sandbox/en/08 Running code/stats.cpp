// Reads some numbers and prints their mean and standard deviation.
// Run it, then type in the output panel, for example: 3 1 2 3
#include <cmath>
#include <iostream>
#include <vector>

int main() {
    std::cout << "How many numbers, then the numbers:" << std::endl;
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

    std::cout << "mean = " << mean << "\nstandard deviation = " << std::sqrt(var) << std::endl;
    return 0;
}

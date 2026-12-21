// Reads some numbers and prints their mean and standard deviation.
// Run it, then type in the output panel, for example: 3 1 2 3
#include <cmath>
#include <iostream>
#include <vector>

int main() {
    std::cout << "How many numbers, then the numbers:" << std::endl;
    int n = 0;
    if (!(std::cin >> n) || n <= 0) {
        std::cerr << "Enter a positive sample count." << std::endl;
        return 1;
    }
    std::vector<double> xs;
    for (int i = 0; i < n; ++i) {
        double x;
        if (!(std::cin >> x)) {
            std::cerr << "Enter the requested number of values." << std::endl;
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

    std::cout << "mean = " << mean << "\nstandard deviation = " << std::sqrt(var) << std::endl;
    return 0;
}

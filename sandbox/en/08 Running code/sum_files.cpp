// Use Samples. Write the sum of absolute values from data.in to sum.txt.
// Write 0 even for an empty input file. Find both bugs.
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

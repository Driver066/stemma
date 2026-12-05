// Lists the primes below 100 and adds up their square roots (with the math library).
#include <math.h>
#include <stdio.h>

static int is_prime(int n) {
    if (n < 2) return 0;
    for (int d = 2; d * d <= n; d++) {
        if (n % d == 0) return 0;
    }
    return 1;
}

int main(void) {
    double total = 0;
    for (int n = 2; n < 100; n++) {
        if (is_prime(n)) {
            printf("%d ", n);
            total += sqrt(n);
        }
    }
    printf("\nSum of the square roots: %.4f\n", total);
    return 0;
}

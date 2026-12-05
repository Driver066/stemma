// 列出 100 以内的素数，并算出它们的平方根之和（用到数学库）。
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
    printf("\n平方根之和：%.4f\n", total);
    return 0;
}

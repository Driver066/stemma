public class Lengths {
    /** Double a whole number of millimetres.
     * @param n length in millimetres
     * @return 2 * n
     * @throws ArithmeticException if the result overflows
     */
    public static int twice(int n) {
        return Math.multiplyExact(2, n);
    }

    /** For two pieces of length $x$, the total is $2x$.
     * @param x length of each piece in metres
     * @return combined length in metres
     */
    public static double twice(double x) {
        return 2 * x;
    }
}

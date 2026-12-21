public class Stats {
    /** Double a non-negative integer.
     * @param n input number
     * @return 2 * n
     * @throws IllegalArgumentException if n is negative
     */
    public static int twice(int n) {
        if (n < 0) throw new IllegalArgumentException("n < 0");
        return Math.multiplyExact(2, n);
    }
}

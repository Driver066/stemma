public class Stats {
    /** 计算一个非负整数的两倍。
     * @param n 输入值
     * @return 2 * n
     * @throws IllegalArgumentException 当输入为负数时
     */
    public static int twice(int n) {
        if (n < 0) throw new IllegalArgumentException("n < 0");
        return Math.multiplyExact(2, n);
    }
}

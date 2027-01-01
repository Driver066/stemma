public class Lengths {
    /** 计算两倍的整毫米数。
     * @param n 毫米数
     * @return 2 * n
     * @throws ArithmeticException 结果溢出时
     */
    public static int twice(int n) {
        return Math.multiplyExact(2, n);
    }

    /** 两段线的长度都是 $x$，总长为 $2x$。
     * @param x 每段的长度（米）
     * @return 总长度（米）
     */
    public static double twice(double x) {
        return 2 * x;
    }
}

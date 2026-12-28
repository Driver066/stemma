// 用样例运行。把 data.in 中所有整数的绝对值之和写入 sum.txt。
// 空文件也要写出 0。找出程序中的两个错误。
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Scanner;

public class SumFiles {
    public static void main(String[] args) throws Exception {
        long total = 0;
        boolean any = false;
        try (Scanner input = new Scanner(Path.of("data.in"))) {
            while (input.hasNextLong()) {
                total += input.nextLong();
                any = true;
            }
        }
        if (any) Files.writeString(Path.of("sum.txt"), Long.toString(total));
    }
}

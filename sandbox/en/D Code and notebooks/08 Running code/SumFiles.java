// Use Samples. Write the sum of absolute values from data.in to sum.txt.
// Write 0 even for an empty input file. Find both bugs.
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

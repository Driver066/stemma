import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        System.out.println("Enter a non-negative integer");
        Scanner input = new Scanner(System.in);
        System.out.println(Stats.twice(input.nextInt()));
    }
}

import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        System.out.println("请输入非负整数");
        Scanner input = new Scanner(System.in);
        System.out.println(Stats.twice(input.nextInt()));
    }
}

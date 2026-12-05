"""一个会问问题的小程序：运行后在下方输出面板里输入。"""

name = input("你叫什么名字？")
age = int(input("你几岁？"))

print(f"你好，{name}！")
print(f"再过 10 年你就 {age + 10} 岁了。")

for i in range(1, 6):
    print(i, "的平方是", i * i)

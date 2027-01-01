# 用「样例」运行这道题。
# 读取 data.in，将所有整数的绝对值之和写入 sum.txt。
# 输入文件为空时也要写出 0。

from pathlib import Path

data = Path("data.in").read_text(encoding="utf-8")
values = [int(word) for word in data.split()]

if values:
    total = sum(values)
    Path("sum.txt").write_text(str(total), encoding="utf-8")

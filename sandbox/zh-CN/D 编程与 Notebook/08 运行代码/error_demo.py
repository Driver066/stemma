"""故意出错的程序：运行后点报错里的行号，会跳到出错的地方。"""


def average(values):
    return sum(values) / len(values)


def report(groups):
    for name, values in groups.items():
        print(name, average(values))


report({"第一组": [90, 85, 77], "第二组": []})

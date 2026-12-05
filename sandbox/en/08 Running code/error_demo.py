"""A program that fails on purpose: run it, then click a line in the error to go there."""


def average(values):
    return sum(values) / len(values)


def report(groups):
    for name, values in groups.items():
        print(name, average(values))


report({"first group": [90, 85, 77], "second group": []})

# Use Samples to run this exercise.
# Sum the absolute values in data.in and write the total to sum.txt.
# An empty file should give 0.

from pathlib import Path

data = Path("data.in").read_text(encoding="utf-8")
values = [int(word) for word in data.split()]

if values:
    total = sum(values)
    Path("sum.txt").write_text(str(total), encoding="utf-8")

heights = [int(n) for n in input().split()]
gain = 0
for a, b in zip(heights, heights[1:]):
    gain += max(0, b - a)
print(gain)

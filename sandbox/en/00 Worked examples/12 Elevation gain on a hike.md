## Back at the start. Was the climb zero?

Start at 100 metres, climb to 140, descend to 110, climb to 130 and return to 100. The trail ends at the same height, yet your legs climbed **40 + 20 = 60 metres**.

Open [[ascent.py]], click Samples beside Run and choose Run all. The three routes below are ready to test with Python 3.

| Route | Standard input | Expected output |
| --- | --- | --- |
| Uphill | `100 120 150` | `50` |
| Loop | `100 140 110 130 100` | `60` |
| Downhill | `80 30 10` | `0` |

---

## Turn one route into a test set

### 1. Try a tempting shortcut

Press Cmd/Ctrl+N and create `walk.py`. Enter the two lines directly, without backticks. The first line splits the input at spaces and converts each value to an integer. Assume every route contains at least one height.

```python
heights = [int(n) for n in input().split()]
print(heights[-1] - heights[0])
```

Press F5. In the output panel, enter `100 120 150` and press Enter. The answer is `50`. On this route alone, subtracting the endpoints looks fine.

### 2. Save the three rows as samples

Open Samples for `walk.py`. In the first row already there, enter the name Uphill, standard input `100 120 150` and expected output `50`. Click Add sample for the loop and again for the descent. Check that there are exactly three routes, click Save samples and choose Run all.

Open the failures to compare results. The loop gives `0` and the descent gives `-70`. Adding all changes lets descents cancel climbs. Elevation gain counts only the uphill stretches.

### 3. Pair adjacent points and add the climbs

Replace all of `walk.py` with these five lines. The slice `heights[1:]` starts at the second height. With `zip`, the loop starts with the pairs `(100, 140)` and `(140, 110)`. The call to `max` gives these stretches contributions of 40 and 0.

```python
heights = [int(n) for n in input().split()]
gain = 0
for a, b in zip(heights, heights[1:]):
    gain += max(0, b - a)
print(gain)
```

Save with Cmd/Ctrl+S. Click Rerun failed, then Run all. All three routes should pass. Open [[ascent.py]] to compare the finished version.

**Try a variation.** Choose Duplicate sample and add a route with a level stretch, `20 20 30 15 25`. Predict the output before you click Run selected.

> [!tip]- Check the level stretch
> The contributions are 0, 10, 0 and 10 for a total of `20`. With a single height, `20`, there are no pairs and the answer is `0`.

[[Worked example index]] · [[Exercises - Running code]] · [[Exercises - Functions and documentation]]

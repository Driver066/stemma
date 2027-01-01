## Ten minutes for lunch. Time to queue?

| Mon | Tue | Wed | Thu | Fri |
| --- | --- | --- | --- | --- |
| 4 | 6 | 5 | 7 | 38 |

Waits are in minutes. A large group came on Friday. Four waits fit the budget, so why was the average above ten minutes?

```python
from statistics import mean, median

wait = [4, 6, 5, 7, 38]
print(mean(wait), median(wait))
```

**Mean 12, median 6.** Sort the waits and the middle one is 6. Every extra minute on Friday raises the mean while leaving the middle value alone. Five observations are too few to guarantee a short wait today.

---

## Put a live calculation in a note

### 1. Record the observations

Press Cmd/Ctrl+N, enter `Lunch.md` and press Enter. Choose Plain Source on the tab bar. Type the heading and table below. The row of dashes separates the headings from the data.

```markdown
## Ten minutes for lunch. Time to queue?

| Mon | Tue | Wed | Thu | Fri |
| --- | --- | --- | --- | --- |
| 4 | 6 | 5 | 7 | 38 |
```

### 2. Leave a blank line and add a code block

Type three backticks followed by `python`. Keep the import, data and calculation together. End with three backticks on their own line. If the editor supplies the closing line, just fill in the middle.

````markdown
```python
from statistics import mean, median

wait = [4, 6, 5, 7, 38]
print(mean(wait), median(wait))
```
````

### 3. Run the code and explain the result

Switch to Live Preview. Click inside the Python code and press Cmd/Ctrl+Enter. This takes Python 3, which includes `statistics`. Once you see `12 6`, type `**Mean 12, median 6.**` below the block. Add a sentence saying which value you would use for a typical wait.

**Try a variation.** Suppose Friday took only 8 minutes. The table records your observations and the program reads `wait`. Change just the table and run again. Then replace `38` with `8` in the code and rerun.

> [!tip]- Check both runs
> The first still prints `12 6`. The second prints `6 6`. The total is now 30 minutes and the third value in order is still 6.

[[Worked example index]] · [[Exercises - Tables]] · [[Exercises - Running code]] · [[Code blocks in notes]]

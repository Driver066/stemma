Each block runs on its own. In Python, C and C++, completion can suggest names from above, so include any imports and definitions you need in the block you run. To share Python variables between cells, try [[sample.ipynb]].

Python, Java, C and C++ code blocks in notes run too: put the cursor in one and press Cmd/Ctrl+Enter, or press the run button on the block.

Run the second Java block. It uses the helper from the first block and prints 42. Hover over Run to see which classes qualify. Add a second copy of the helper block above the call. With two definitions the name is ambiguous, so the run fails. Undo the copy.

```java
class Twice { static int of(int n) { return 2 * n; } }
```

```java
System.out.println(Twice.of(21));
```

```python
import math

for k in range(1, 6):
    print(k, math.factorial(k))
```

```c
#include <stdio.h>

int main(void) {
    for (int i = 0; i < 3; i++) printf("C line %d\n", i);
    return 0;
}
```

```cpp
#include <iostream>
#include <string>

int main() {
    std::string word;
    std::cout << "Type a word: ";
    std::cin >> word;
    std::cout << "You typed " << word << ", " << word.size() << " bytes long" << std::endl;
}
```

Point at `factorial` in the Python block. Move into the card, select part of the signature and copy it. Press Esc to close the card.

Code blocks are completed as you type too, by the same language servers as code files: library names, and what earlier blocks of the note define. Rest the mouse on a name to see what it is, press F12 to go to its definition, and a name that is not defined is underlined.

Write a code block of your own below (three backticks and the language name):


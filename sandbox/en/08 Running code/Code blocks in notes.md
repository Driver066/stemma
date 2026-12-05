Python, C and C++ code blocks in notes run too: put the cursor in one and press Cmd/Ctrl+Enter, or press the run button on the block.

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

Code blocks are completed as you type too, with built-ins, keywords and the names in the block.

Write a code block of your own below (three backticks and the language name):


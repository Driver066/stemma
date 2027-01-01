# 用 Stemma 写代码

[English](../en/programming.md) · [返回 README](../../README.zh-CN.md)

用 Python 脚本复算报告里的数据，给作业保存一组测试样例，检查 Notebook 里哪些输出需要重跑。在笔记旁边还可以运行 Java、C 和 C++。

- [笔记旁边直接跑代码](#笔记旁边直接跑代码)
- [用样例核对作业](#用样例核对作业)
- [补全、报错和跳转到定义](#补全报错和跳转到定义)
- [Jupyter notebook](#jupyter-notebook)
- [找回自己写过的函数](#找回自己写过的函数)
- [离线文档](#离线文档)
- [整理代码](#整理代码)
- [笔记里的代码](#笔记里的代码)

分栏、文件历史和共享草稿见[写作和工作区](writing.md)。

## 笔记旁边直接跑代码

打开[抛体运动实验报告](physics.md#同一落点两段飞行时间)，把下面的代码存成 `range.py`，从文件树拖到报告右边缘。选好 Python 3，在代码里按 **Cmd/Ctrl+Enter**。

```python
from math import radians, sin

def flight(angle, speed=8, g=9.81):
    theta = radians(angle)
    time = 2 * speed * sin(theta) / g
    distance = speed ** 2 * sin(2 * theta) / g
    return distance, time

for angle in (30, 60):
    r, t = flight(angle)
    print(f"{angle}°     {r:.3f} m     {t:.3f} s")
```

![抛体报告和 range.py 并排显示，下方是 Python 的两行输出](../images/zh-CN/code.png)

对照报告看两行输出。射程都是 **5.650 m**，飞行时间分别是 **0.815 s** 和 **1.412 s**。把角度改成 45° 再跑一次，射程会怎么变？

- 按 **Cmd/Ctrl+Enter**（或 F5）运行 Python、Java、C、C++ 文件。按 **Cmd/Ctrl+Shift+Enter**（或 F6）只检查语法或编译。C 和 C++ 默认运行单个源文件，多文件作业可用[「以命令运行…」](../../manual/zh-CN/11-running-code.md#c-和-c-的编译与链接)指定要一起编译的文件。
- 在输出面板里粘贴多行输入，按 Enter 一起发送。编译时提交的输入会排队，等程序启动后再送出。报错里的文件名和行号可以点，跳到那一行。
- 在 Java 菜单切换 JDK，插入主程序模板。编译器会根据包名找到同一作业的其他类，点击异常堆栈中的行号可跳到源码。把当前行或选区发到 **JShell**，就能在当前作业目录试运行表达式或方法。
- 在「设置 > 运行」里**选择 Python**，包括 conda、pyenv 环境和文件夹自己的 `.venv`。切换后，选中的代码会发到新环境，原来的交互终端仍然保留。C 和 C++ 的编译器和参数也在这里选。
- 同一个面板里有**终端**（Ctrl+\`），想开几个开几个，在当前文件夹里，程序和颜色和系统终端一样。
- 「帮助 > 检查运行环境…」列出这台电脑有哪些编译器、Python 包和语言服务器，缺的给出安装命令。

## 用样例核对作业

在 Python、Java、C 或 C++ 源文件里点运行按钮旁的「样例」，逐组填入标准输入和期望的标准输出。点「运行全部」，选中失败的样例，跳到第一处差异。改完代码点「重跑失败项」，交作业前再跑一次全部样例。

点「保存样例」，最多 50 组测试会存到源文件旁边，例如 `main.cpp.samples.json`。把它和源码一起发给同学，对方也能跑同一组测试。Java 按需选择入口类。每批使用课程 JDK 和类路径编译一次，每例在独立目录启动新 JVM。JShell 脚本不参与样例核对。

答案写到文件时，可以预先放入 `data.in`，核对 `sum.txt` 的内容，或只检查有没有生成这个文件。每个样例都有独立的临时工作目录。底部还会列出程序新建、修改或删除的其他文件。

可以打开沙盒「D 编程与 Notebook > 08 运行代码」里的 `sum_files.py` 试一试。怎样保存样例和调整比对规则，见手册的[用样例核对作业](../../manual/zh-CN/11-running-code.md#用样例核对作业)。

## 补全、报错和跳转到定义

![输入 np.linsp 后提示 NumPy 的 linspace，列表旁边显示它的签名](../images/zh-CN/completion.png)

- 在「设置 > 运行」安装 **Eclipse JDT LS**，可用 Java 补全、导入、诊断、F12 和格式化。
- Python 由 **pyright**（随应用附带）、C 和 C++ 由 **clangd** 提供补全、函数签名、输入参数时的提示，以及鼠标悬停时的文档。NumPy 这类装好的库也能补全。
- 按单词开头匹配（`lsp` 找到 `linspace`，`ke` 找到 `kinetic_energy`），上次选过的排在前面。
- 选中一个还没导入的模块里的名字，会自动在顶部加上 `import` 或 `#include`。
- 语言服务器发现的问题会画下划线，并和其他检查的结果一起列在**「问题」**面板里。F12 或 Cmd/Ctrl+单击跳到定义（同一文件、另一个单元格或另一个文件），Cmd+Opt+←（Ctrl+Alt+←）回来。
- 注释和 docstring 里的英文拼写会离线检查，代码里用到的名字不会被当成拼错。

## Jupyter notebook

![深色主题下的 Jupyter notebook，里面有一张 Matplotlib 图](../images/zh-CN/notebook.png)

- **Python** 使用所选环境中的 `ipykernel` 和 `jupyter_client`。缺少依赖时可以点「选择 Python」切换解释器，原来的输出会保留。
- **C 和 C++** 可以用已经安装的内核，例如 xeus-cpp。在「设置 > 运行」里指定「C/C++ 内核环境的 Python」，刷新列表，再在内核菜单中选标准。源文件的编译标准单独设置。可以试试沙盒「D 编程与 Notebook > 09 Notebook」里的 `BinarySearch.ipynb` 和 `Memory.ipynb`。
- `.ipynb` 按 Jupyter 格式保存单元格和输出。点击工具栏的内核名，可以选择 Python 环境、已安装的 Jupyter 内核或 **Java (JShell)**。
- Java 笔记本使用课程 JDK 17 或更高版本和已设置的类路径。在第一格运行 `int width = 6;`，下一格运行 `width * 7` 就能得到 42。通过 Jupyter 菜单可以查找当前单元格中光标处的 Java API。在其他软件里运行这份笔记本时，请在对应软件里选择 Java 内核。
- **和 Jupyter 一样的快捷键**：Shift+Enter，Esc 后按 A、B、M、Y、DD、Z、II、00，Ctrl+Shift+- 拆分单元格。
- **Jupyter 菜单**：运行上方所有、运行到这里、运行这个及下方、重启内核并全部运行、拆分合并单元格，以及**导出脚本**。Java 导出为可在 JShell 中打开的 `.jsh` 文件。Python 导出为用 `# %%` 分隔单元格的 `.py` 文件，VS Code、PyCharm 和 Spyder 都能识别。
- 丰富的输出：图片、表格、HTML、Markdown，以及程序打印的终端颜色，进度条原地刷新。**Matplotlib 图里的中文**不用另外设置就能显示。
- **计时。** 每格的耗时从内核开始执行时算起，排队时间不计入。运行全部时，状态栏还会显示从发出命令到结束的总时间，包括内核启动和单元格之间的等待。悬停可以看明细。
- Markdown 单元格和笔记一样排版公式和 callout。代码单元格能补全其他单元格定义的名字。
- **专注模式**可以聚焦当前单元格。打开打字机滚动，输入时当前行会保持在窗格中间附近。

### 眼前的输出还是这份代码算出来的吗？

在 Python Notebook 第一格运行 `v = 3`，下一格运行 `print(v * 2)`。把第一格改成 `v = 5`，只重跑这一格。第二格还显示 **6**，旁边会提示输出可能已经过时。点「运行到当前单元格」，结果就变成 **10**。

Stemma 根据编辑和运行顺序判断哪些输出可能过时。重新打开文件后，只能依据保存的运行序号判断顺序。交作业前，选「重启内核并全部运行」，从空白环境开始[核对输出](../../manual/zh-CN/12-notebooks.md#核对输出)。

![notebook 旁边的左侧栏是它的大纲，列出标题和每个代码单元格的第一行和运行序号](../images/zh-CN/notebook-outline.png)

- **大纲**列出 notebook 的标题和代码单元格（显示第一行和运行序号）；状态栏显示模式、「第 3 个单元格，共 12 个」和内核状态，点一下可以跳到某个单元格或换内核。

## 找回自己写过的函数

![函数侧栏显示 projectile_range 的用法卡片，包括参数、返回值、公式和示例](../images/zh-CN/functions.png)

- **「函数」**视图列出文件夹里所有的函数，Python 文件、Java 方法与构造器、notebook、C 和 C++ 都算，可以按名字、签名或文档里的字词搜索。
- Google、NumPy、reStructuredText 风格的 docstring，C 和 C++ 的 Doxygen 注释，以及 Java 的 Javadoc 注释，会变成**用法卡片**：参数、返回值、异常和示例分开列，`$…$` 公式会排版。
- 点一下跳到定义（notebook 里跳到所在单元格）。在笔记里用 `[[projectile.py#projectile_range]]` 链接到它，按住 Cmd（Ctrl）悬停在链接上可以预览代码。

## 离线文档

- Java API 可以从课程 JDK 自带的源码生成，也能从 Javadoc ZIP 导入。支持离线查找包、类、方法和具体重载。

- **「视图 > 文档」**（Cmd/Ctrl+Shift+D）第一次会下载和你的 Python 版本对应的 Python 文档和 cppreference，之后不联网也能搜索和阅读。中文界面下，有中文版的就下载中文版。
- 装在 Python 里的库，比如 `numpy.linspace`，直接读它自己的 docstring，不用下载。
- 在代码里的名字上右键，选**「查文档」**打开对应的页面。

## 整理代码

- **格式化代码**（⇧⌥F，其他系统 Shift+Alt+F）：Python 用 ruff 或 black，C 和 C++ 用 clang-format，按你的 `pyproject.toml`、`ruff.toml` 或 `.clang-format` 来。可以设置成按 Cmd/Ctrl+S 时自动格式化。打字后的自动保存不会触发格式化。
- **专注模式**让光标所在的函数或类之外的部分都变暗。
- **在文件中替换**：支持正则表达式，每处改动都有预览，一次撤销全部还原。
- 点状态栏的语言名就能插入常用代码。C 和 C++ 各有自己的模板和标准。在空白 `.c` 文件里试试「C > 插入常用代码 > 程序骨架」。

## 笔记里的代码

- 在 `` ```python ``、`` ```java ``、`` ```c ``、`` ```cpp `` 代码块里按 Cmd/Ctrl+Enter，或点「单独运行」。补全可以看到前面代码块的定义。请把需要的导入和定义写在同一块里。Java 还可以引用前面块中名字唯一的辅助类，前面的语句不会跟着执行。
- 草稿栏里有**代码草稿**：在内核里跑的 Python、Java、C 或 C++ 单元格，或者一小段 Python、Java、C、C++ 程序，不清空就一直留着。

进一步了解[运行代码](../../manual/zh-CN/11-running-code.md)、[Notebook](../../manual/zh-CN/12-notebooks.md)和[函数与文档](../../manual/zh-CN/13-functions-and-docs.md)。

## 运行一格，看看光标落在哪儿

前两题核对按键。没有内核也可以做，接着可以试试下方的「写实验记录」。要看 Python 输出，先在「帮助 > 检查运行环境…」确认所选环境装有 `ipykernel` 和 `jupyter_client`。

> [!exercise] 一格一格运行 %%key cell-run-next in 示例.ipynb%%
> 打开 [[示例.ipynb]]，点第一个代码格，按 Shift+Enter 运行并跳到下一格。看看 `matplotlib` 和 `numpy` 旁边是 ✓ 还是 ✗。
> > [!tip]- 缺包怎么办？
> > 在「帮助 > 检查运行环境…」的「Matplotlib 和 NumPy」查看版本和缺少的包。选好 Python 后点「重新检查」。可以先跳过依赖它们的绘图格，下一题不用这些包。

> [!exercise] 运行并留在原地 %%key cell-run in 示例.ipynb%%
> 在 `x = 21` 那一格按 Cmd/Ctrl+Enter。输出应该是 42。和上一题相比，光标还在原来的格子里吗？

## 选做 · 写实验记录（无需内核）

在 [[示例.ipynb]] 的「实时预览」里，依次点「输入」「公式输出」两个标题，再点下面的代码格。看看 `##` 在哪一格出现，换格后标题怎样恢复排版。全程不用运行代码。

> [!exercise] 加粗并撤销一次修改 %%key undo in 示例.ipynb%% %%file 示例.ipynb has **实验结论**%% %%file 示例.ipynb has + 1 = 0%% %%optional%%
> 单击 [[示例.ipynb]] 首格的文字，选中「实验结论」按 Cmd/Ctrl+B。点行内公式，把末尾的 0 换成 2。
> 按 Esc 退出编辑，再按 Enter 回来。用 Cmd/Ctrl+Z 还原 0，按 Cmd/Ctrl+S 保存。「实验结论」还是粗体吗？

> [!exercise] 填表并核对距离 %%file 示例.ipynb re /\|\s*2\s*\|\s*19\.6\s*\|/%% %%file 示例.ipynb has - [x] 已核对距离%% %%optional%%
> 在「自由落体」里算出小球下落 2 秒的距离。单击表格里的问号，删掉问号后填入数字，按 Esc 离开表格。展开「查看答案」，看看数值和箭头。点下一格，再回来看答案是否仍然展开。核对后勾选任务并保存。

> [!exercise] 对照两格公式和曲线 %%key find in 示例.ipynb%% %%file 示例.ipynb has 取 $g = 9.8$%% %%file 示例.ipynb has $g = 1.6$%% %%optional%%
> 点下一格的公式编号，看看它指向哪条公式。先点图面查看坐标，再点曲线上方的文字，按 Cmd/Ctrl+F 查找 `9.8`。把「当前单元格」切到「整个 Notebook」，多了几处匹配？
> 回到曲线上方的匹配处，按 Esc。只把画图这格的 `g = 9.8` 改为 `g = 1.6`，保存。曲线变陡还是变平？上一格的数值变了吗？

> [!exercise] 保存截图 %%file 示例.ipynb has "attachments"%% %%file 示例.ipynb has attachment:%% %%optional%%
> 给曲线截个图，复制到剪贴板。在首格另起一行，按 Cmd/Ctrl+V 粘贴，等图片显示后保存。图片跟文字保存在同一个单元格里。关掉再打开，图片还在吗？
> > [!tip]- 还可以插入什么？
> > 在 Markdown 格里输入 `[[` 选一篇笔记，或让光标留在编辑中的格子里，从公式库插入一条公式。

## 选做 · 查找输出和复制示例（无需内核）

> [!exercise] 在阅读模式中找到运行结果 %%event mode:source-highlight%% %%event mode:read%% %%key find in Memory.ipynb%% %%event notebook-find-output%% %%optional%%
> 打开 [[Memory.ipynb]]，在标签栏右上角选「源码（带高亮）」，找到标题前的 `#`。切到「阅读模式」，看看标题、代码和输出分别有什么变化。
> 在首格按 Cmd/Ctrl+F 查找 `42`，切到「整个 Notebook」，再勾选「包含输出」。跳到保存的结果，看看程序给 40 加了多少。按 Esc 关闭查找栏，切回「实时预览」。
> > [!tip]- 哪个调用打印了 42？
> > 点含有 `int *p = NULL;` 的代码格，按 Cmd/Ctrl+F，在「当前单元格」里查找 `printf`，再切到「整个 Notebook」。按 Enter 和 Shift+Enter 对照两处调用。

> [!exercise] 把示例复制到代码格 %%file 动能.ipynb has ```python%% %%file 动能.ipynb re /"cell_type":\s*"code"(?:(?!"cell_type").)*?"source":\s*\[\s*"print\(0\.5 \* 2 \* 3\*\*2\)/s%% %%optional%%
> 打开 [[动能.ipynb]]，直接单击第一格代码示例中的 `print`。Jupyter 和 Markdown 旁多了哪个菜单？
> 右键点这行，选「复制为下方代码格」，按 Cmd/Ctrl+S 保存。点进新格，看看还剩哪两个菜单。新格应该没有输出。
> > [!tip]- 排版示例会运行代码吗？
> > 在首格按 Cmd/Ctrl+Enter，看看示例排版后有没有输出。点最后一个代码格，选「Python > 切换注释」，再用右键菜单取消注释。右键点左边空白，看看有哪些单元格操作。

## 选做 · 运行整本，处理中断

> [!exercise] 全部运行 %%did lang:nb:run-all in 示例.ipynb%% %%optional%%
> 在 [[示例.ipynb]] 选 **Jupyter > 运行全部单元格**。遇到输入框先填名字，留意进度条。运行会停在故意报错的单元格，缺少绘图或表格依赖时会更早停止。

> [!exercise] 中断死循环 %%did lang:nb:interrupt in 示例.ipynb%% %%optional%%
> 在「死循环」下运行 `while True` 那格，随即选 **Jupyter > 中断内核**。本题核对菜单命令。

> [!exercise] 重启内核 %%did lang:nb:restart in 示例.ipynb%% %%optional%%
> 选 **Jupyter > 重启内核**：内核里的变量都清空了。
> > [!tip]- 变量还在吗？
> > 在新代码格中运行 `print(x)`。再运行 `x = 21` 那格并重试，结果怎么变了？

> [!exercise] 换一个内核 %%did lang:nb:choose-kernel in 示例.ipynb%% %%optional%%
> 选 **Jupyter > 选择内核…**（或点工具栏上的内核名），看看有哪些可选（不用换）。
> > [!tip]- 切换内核会重新计算吗？
> > 打开另一份样例 [[BinarySearch.ipynb]]，切换到 Java (JShell)。看看已保存的结果旁标的是哪个内核。切换时不会自动执行单元格，运行 C++ 代码前记得切回 C++ 内核。

## 选做 · 切换命令模式和编辑模式

> [!exercise] 命令模式下加一格 %%key cell-below in 示例.ipynb%% %%optional%%
> 在示例.ipynb 里按 Esc 进命令模式，按 B 在下面加一格。

> [!exercise] 改成 Markdown %%key cell-markdown in 示例.ipynb%% %%file 示例.ipynb has ## 实验记录%% %%optional%%
> 选中新加的那格，在命令模式里按 M 改成 Markdown，回车进编辑模式，写 `## 实验记录` 并保存。
> > [!tip]- 试试其他单元格类型
> > 看状态栏里的当前模式。按 Esc 进命令模式，Y 切回代码，R 切到原始文本，M 切回 Markdown。

> [!exercise] 写一格并保存 %%file 示例.ipynb has 我的第一格%% %%optional%%
> 在最后加一个代码格，写 `print("我的第一格")`，运行它，再按 Cmd/Ctrl+S 保存。
> > [!tip]- 不运行也能查到文档吗？
> > 再加两个代码格，第一格写 `import numpy as np`，第二格写 `np.linspace(0, 1, 5)`。先别运行，把光标放到 `linspace` 上，选「Jupyter > 文档」。搜索框里出现完整名称 `numpy.linspace` 了吗？

## 选做 · 选择要运行的范围

> [!exercise] 运行到当前单元格 %%did lang:nb:run-to-here in Jupyter 菜单练习.ipynb%% %%optional%%
> 打开 [[Jupyter 菜单练习.ipynb]]，选中「第 3 步」那一格，选 **Jupyter > 运行到当前单元格**。第 1 至 3 步会依次运行，包含当前格。
> > [!tip]- 第 3 步的结果还准确吗？
> > 把第 2 步的 `t = 2.0` 改成 `t = 3.0`，先不运行，保存后关闭笔记本标签页再打开。比较第 2、3 步的提示。为什么距离仍是 19.6 米？
> > 只运行第 2 步。第 3 步的提示有何变化？再运行到第 3 步，核对距离是否变成了 44.1 米。

> [!exercise] 运行上方全部 %%did lang:nb:run-above in Jupyter 菜单练习.ipynb%% %%optional%%
> 选中「第 4 步」，选 **Jupyter > 运行上方全部单元格**。

> [!exercise] 运行当前及以下 %%did lang:nb:run-below in Jupyter 菜单练习.ipynb%% %%optional%%
> 选中「第 2 步」，选 **Jupyter > 运行当前及以下单元格**，看哪些格跑了。

## 选做 · 拆分、合并、计时与导出

这组继续用 [[Jupyter 菜单练习.ipynb]]。点状态栏里的「Jupyter 笔记本」也能打开菜单。

> [!exercise] 拆分单元格 %%did lang:nb:split in Jupyter 菜单练习.ipynb%% %%optional%%
> 把光标放在「2. 拆分单元格」下面那格的空行上，选 **Jupyter > 单元格 > 在光标处拆分单元格**（快捷键 Ctrl+Shift+-）。

> [!exercise] 合并单元格 %%did lang:nb:merge-below in Jupyter 菜单练习.ipynb%% %%optional%%
> 选中「3. 合并单元格」下面第一格，选 **Jupyter > 单元格 > 与下方单元格合并**（命令模式里是 Shift+M）。

> [!exercise] 重启并运行全部 %%did lang:nb:restart-run-all in Jupyter 菜单练习.ipynb%% %%optional%%
> 选 **Jupyter > 重启内核并运行全部**：计数那一格回到 1。

> [!exercise] 比较整本和单格耗时 %%did lang:nb:run-all in Jupyter 菜单练习.ipynb%% %%key cell-run in Jupyter 菜单练习.ipynb%% %%optional%%
> 在 [[Jupyter 菜单练习.ipynb]] 里选 **Jupyter > 运行全部单元格**。把鼠标停在底部「上次完整运行」上看三项统计。在计数格里按 Cmd/Ctrl+Enter 再运行一次。哪一项保持不变，哪一项把两次都算进去了？
> > [!tip]- 让用时差异更明显
> > 在计数格开头加两行，第一行写 `import time`，下一行写 `time.sleep(1)`。运行全部，记下三项用时。再改成 `time.sleep(0.2)`，只运行计数格。关掉标签页再打开，哪些时间还在？

> [!exercise] 导出为 Python 脚本 %%file Jupyter 菜单练习.py%% %%optional%%
> 选 **Jupyter > 导出脚本（.py 或 .jsh）**：旁边多出一个同名的 `.py`，每一格前面有一行分格标记。

## 选做 · 从大纲和函数跳到单元格

> [!exercise] Notebook 的大纲 %%event panel:outline%% %%opened 示例.ipynb%% %%optional%%
> 回到 示例.ipynb，打开「视图 > 大纲」：列出标题和下面的代码单元格。点「报错」跳到那一格。

> [!exercise] 预览一节 %%event outline-preview:notebook%% %%optional%%
> 按住 Cmd/Ctrl，把鼠标停在大纲里的一个标题上：右边预览它下面的单元格和输出。
> > [!tip]- 让一个小节保持明亮
> > 选「视图 > 专注模式」，点状态栏的「专注」。比较一行、整格和一个 Markdown 标题下的多格。更多操作见 [[练习 - 专注模式]]。

> [!exercise] 跨单元格查看公式 %%key go-to-definition in 动能.ipynb%% %%optional%%
> 打开 [[动能.ipynb]]，先不运行。把鼠标停在最后一格的 `kinetic_energy` 上看动能公式。点一下函数名，按 F12 跳到定义。

## 选做 · Java 和 JShell

在「设置 > 运行」选择 JDK 17 或更高版本。

> [!exercise] 在 Java 单元格间复用方法 %%did lang:nb:run-all in Steps.ipynb%% %%optional%%
> 打开 [[Steps.ipynb]]，确认内核为 Java (JShell)。用 Jupyter 菜单运行全部单元格，最后一格应得到 42。
> > [!tip]- 内核记得哪些定义？
> > 把最后一格改成 `System.out.println(twice(value));` 并运行。把光标放在 `println` 上，用「Jupyter > 文档」查参数类型。重启内核后只运行最后一格，哪些名字需要重新定义？
>
> > [!tip]- 导出的脚本也能输出 42 吗？
> > 保留上面的打印语句，选「Jupyter > 导出脚本」。打开 `Steps.jsh`，按 F5。每次都会打开新的 JShell 会话，从头执行脚本。找一找输出的 42。

## 选做 · 用 C++20 和 C11 内核做实验

先看已保存的输出。要运行，打开「设置 > 运行」，在「C/C++ 内核环境的 Python」下确认对应内核。需要安装时查「帮助 > 检查运行环境…」，再回来刷新。重复定义前先重启内核。

> [!exercise] 用 C++20 做二分查找 %%did lang:nb:run-all in BinarySearch.ipynb%% %%optional%%
> 打开 [[BinarySearch.ipynb]]，从 Jupyter 菜单运行全部单元格，观察下标 2 和长度 6。把末格换成 `a.size()`，点 **≪** 后运行这一格。再运行一次会改变长度吗？
> > [!tip]- 装了 clangd？
> > 另起一格，分两行输入 `#include <vector>` 和 `std::vector<int> values;`。先不运行，在下一格打 `values.pu` 再按 Ctrl+Space，能找到 `push_back` 吗？
>
> > [!tip]- 不运行单元格，能导出源码吗？
> > 打开 [[BinarySearch.ipynb]]，选「Jupyter > 导出带单元格标记的源码」。找到 `// %%` 分隔线，想一想哪些语句需要放进 main。导出不会执行单元格。

> [!exercise] 用 C11 共享和释放内存 %%did lang:nb:run-all in Memory.ipynb%% %%optional%%
> 打开 [[Memory.ipynb]]，从 Jupyter 菜单运行全部单元格，核对 42 和 7。释放后再运行读取格，看看空指针保护如何处理。

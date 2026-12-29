每道题标题旁边写着「待做」，照着做完会变成「✓ 完成」。前两节不需要启动内核。运行 Python 代码需要安装 `ipykernel`，详见「帮助 > 检查运行环境…」。只核对按键或菜单的题目在没有内核时也能完成。快捷键按 Mac 写，Windows 和 Linux 上把 Cmd 换成 Ctrl，Opt 换成 Alt。

## 写实验记录（无需内核）

> [!exercise] 加粗并撤销一次修改 %%key undo in 示例.ipynb%% %%file 示例.ipynb has **实验结论**%% %%file 示例.ipynb has + 1 = 0%%
> 单击 [[示例.ipynb]] 首格的文字，选中「实验结论」按 Cmd+B。点行内公式，把末尾的 0 换成 2。按 Esc 回到命令模式，按 Enter 回到编辑，再按 Cmd+Z 还原 0。按 Cmd+S 保存，确认「实验结论」仍是粗体。

> [!exercise] 填表并核对距离 %%file 示例.ipynb re /\|\s*2\s*\|\s*19\.6\s*\|/%% %%file 示例.ipynb has - [x] 已核对距离%%
> 在「自由落体」里，算出小球下落 2 秒的距离，点表格里的问号填入数字。按 Esc 离开表格，展开「查看答案」，核对后勾选任务并保存。

> [!exercise] 对照两格公式和曲线 %%key find in 示例.ipynb%% %%file 示例.ipynb has 取 $g = 9.8$%% %%file 示例.ipynb has $g = 1.6$%%
> 看下一格的引用编号是否对应距离公式。单击曲线上方的文字，按 Cmd+F 查找 `9.8`，把「当前单元格」切到「整个 Notebook」。回到曲线上方的匹配处，按 Esc 关闭查找栏。只把画图这一格的 `g = 9.8` 改为 `g = 1.6`，保存。曲线变陡还是变平？上一格的数值变了吗？

> [!exercise] 保存截图 %%file 示例.ipynb has "attachments"%% %%file 示例.ipynb has attachment:%%
> 给曲线截个图，复制到剪贴板。在首格另起一行，按 Cmd+V 粘贴，等图片显示后保存。关闭并重新打开，确认图片还在。

## 不运行代码也能试

> [!exercise] 在阅读模式中找到运行结果 %%event mode:source-highlight%% %%event mode:read%% %%key find in Memory.ipynb%% %%event notebook-find-output%%
> 打开 [[Memory.ipynb]]，在标签栏先选「源码（带高亮）」，再选「阅读模式」。在首格按 Cmd+F 查找 `42`，切到「整个 Notebook」，勾选「包含输出」，跳到保存的结果。程序在 40 上加了多少？按 Esc 关闭查找栏，切回「实时预览」。

> [!exercise] 把示例复制到代码格 %%file 动能.ipynb has ```python%% %%file 动能.ipynb re /"cell_type":\s*"code"(?:(?!"cell_type").)*?"source":\s*\[\s*"print\(0\.5 \* 2 \* 3\*\*2\)/s%%
> 打开 [[动能.ipynb]]，点首格里的 `print` 行，在 Jupyter 和 Markdown 旁找到 Python 菜单。右键点示例，选「复制为下方代码格」，按 Cmd+S 保存。点进新格，看看还剩哪两个菜单。新格应该没有输出。

## 运行

> [!exercise] 一格一格运行 %%key cell-run-next in 示例.ipynb%%
> 打开 [[示例.ipynb]]，把光标放进第一个代码格，按 Shift+Enter 运行这一格并跳到下一格。看看 `matplotlib` 和 `numpy` 旁边是 ✓ 还是 ✗。在「帮助 > 检查运行环境…」里找到「Matplotlib 和 NumPy」，查看所选 Python 里这两个包的版本或缺少的包名。

> [!exercise] 运行并留在原地 %%key cell-run in 示例.ipynb%%
> 光标放进 `x = 21` 那一格，按 Cmd+Enter：运行完光标还在这一格。

> [!exercise] 全部运行 %%did lang:nb:run-all in 示例.ipynb%%
> 选菜单栏的 **Jupyter > 运行全部单元格**：会停在「报错」那一格，报错信息带颜色。

> [!exercise] 中断死循环 %%did lang:nb:interrupt in 示例.ipynb%%
> 运行最后「死循环」那一格，再选 **Jupyter > 中断内核**（工具栏的「中断」按钮也行，但这道题看菜单）。

> [!exercise] 重启内核 %%did lang:nb:restart in 示例.ipynb%%
> 选 **Jupyter > 重启内核**：内核里的变量都清空了。

> [!exercise] 换一个内核 %%did lang:nb:choose-kernel in 示例.ipynb%%
> 选 **Jupyter > 选择内核…**（或点工具栏上的内核名），看看有哪些可选（不用换）。

## 编辑单元格

> [!exercise] 命令模式下加一格 %%key cell-below in 示例.ipynb%%
> 在示例.ipynb 里按 Esc 进命令模式，按 B 在下面加一格。

> [!exercise] 改成 Markdown %%key cell-markdown in 示例.ipynb%% %%file 示例.ipynb has ## 实验记录%%
> 选中新加的那格，在命令模式里按 M 改成 Markdown，回车进编辑模式，写 `## 实验记录` 并保存。

> [!exercise] 写一格并保存 %%file 示例.ipynb has 我的第一格%%
> 在最后加一个代码格，写 `print("我的第一格")`，运行它，再按 Cmd+S 保存。

## Jupyter 菜单

> [!exercise] 运行到当前单元格 %%did lang:nb:run-to-here in Jupyter 菜单练习.ipynb%%
> 打开 [[Jupyter 菜单练习.ipynb]]，选中「第 3 步」那一格，选 **Jupyter > 运行到当前单元格**。第 1 至 3 步会依次运行，包含当前格。

> [!exercise] 运行上方全部 %%did lang:nb:run-above in Jupyter 菜单练习.ipynb%%
> 选中「第 4 步」，选 **Jupyter > 运行上方全部单元格**。

> [!exercise] 运行当前及以下 %%did lang:nb:run-below in Jupyter 菜单练习.ipynb%%
> 选中「第 2 步」，选 **Jupyter > 运行当前及以下单元格**，看哪些格跑了。

> [!exercise] 拆分单元格 %%did lang:nb:split in Jupyter 菜单练习.ipynb%%
> 把光标放在「2. 拆分单元格」下面那格的空行上，选 **Jupyter > 单元格 > 在光标处拆分单元格**（快捷键 Ctrl+Shift+-）。

> [!exercise] 合并单元格 %%did lang:nb:merge-below in Jupyter 菜单练习.ipynb%%
> 选中「3. 合并单元格」下面第一格，选 **Jupyter > 单元格 > 与下方单元格合并**（命令模式里是 Shift+M）。

> [!exercise] 重启并运行全部 %%did lang:nb:restart-run-all in Jupyter 菜单练习.ipynb%%
> 选 **Jupyter > 重启内核并运行全部**：计数那一格回到 1。

> [!exercise] 比较整本和单格耗时 %%did lang:nb:run-all in Jupyter 菜单练习.ipynb%% %%key cell-run in Jupyter 菜单练习.ipynb%%
> 在 [[Jupyter 菜单练习.ipynb]] 里选 **Jupyter > 运行全部单元格**。把鼠标停在底部「上次完整运行」上看三项统计。在计数格里按 Cmd+Enter 再运行一次。哪一项保持不变，哪一项把两次都算进去了？

> [!exercise] 导出为 Python 脚本 %%file Jupyter 菜单练习.py%%
> 选 **Jupyter > 导出脚本（.py 或 .jsh）**：旁边多出一个同名的 `.py`，每一格前面有一行分格标记。

## 大纲

> [!exercise] Notebook 的大纲 %%event panel:outline%% %%opened 示例.ipynb%%
> 回到 示例.ipynb，打开「视图 > 大纲」：列出标题和下面的代码单元格。点「报错」跳到那一格。

> [!exercise] 预览一节 %%event outline-preview:notebook%%
> 按住 Cmd/Ctrl，把鼠标停在大纲里的一个标题上：右边预览它下面的单元格和输出。

## 函数文档

> [!exercise] 跨单元格查看公式 %%key go-to-definition in 动能.ipynb%%
> 打开 [[动能.ipynb]]，把鼠标停在最后一格的 `kinetic_energy` 上看动能公式。点一下函数名，按 F12 跳到定义。

> [!exercise] 在 Java 单元格间复用方法 %%did lang:nb:run-all in Steps.ipynb%%
> 打开 [[Steps.ipynb]]，确认内核为 Java (JShell)。用 Jupyter 菜单运行全部单元格，最后一格应得到 42。

## C 和 C++ 实验（需要对应内核）

> [!exercise] 用 C++20 做二分查找 %%did lang:nb:run-all in BinarySearch.ipynb%%
> 打开 [[BinarySearch.ipynb]]，从 Jupyter 菜单运行全部单元格，观察下标 2 和长度 6。把末格换成 `a.size()`，点 **≪** 后运行这一格。再运行一次会改变长度吗？

> [!exercise] 用 C11 共享和释放内存 %%did lang:nb:run-all in Memory.ipynb%%
> 打开 [[Memory.ipynb]]，从 Jupyter 菜单运行全部单元格，核对 42 和 7。释放后再运行读取格，看看空指针保护如何处理。

打开 [[BinarySearch.ipynb]]，选「Jupyter > 导出带单元格标记的源码」。找到 `// %%` 分隔线，想一想哪些语句需要放进 main。导出不会执行单元格。

按对快捷键，题目就变绿。要真的跑起来，需要装好 Python（运行）和 LaTeX（编译），见「帮助 > 检查运行环境…」；没装好时只要按对键也算完成。快捷键按 Mac 写；Windows 和 Linux 上把 Cmd 换成 Ctrl，Opt 换成 Alt。

## 运行

> [!exercise] 运行文件 %%key run in keys_demo.py%%
> 打开 [[keys_demo.py]]，按 Cmd+Enter（或 F5）运行，输出出现在下面的输出面板里。

> [!exercise] 只检查不运行 %%key check in keys_demo.py%%
> 在 keys_demo.py 里按 Cmd+Shift+Enter（或 F6）只检查语法。

> [!exercise] 在光标行暂停 %%key debug-line in keys_demo.py%%
> 打开 [[keys_demo.py]]，把光标放到 `area` 的 `return width * height` 一行，按 F9。Python 暂停后查看局部变量，验证宽是 3、高是 4，然后停止调试。

> [!exercise] 在两个函数里暂停 %%key toggle-breakpoint in keys_demo.py%%
> 在 [[keys_demo.py]] 中，分别把光标放到 `area` 和 `perimeter` 的 return 行，各按一次 Shift+F9。按 F9，在第一次暂停时查看变量，再点「继续」。确认第二次停在 `perimeter` 里，停止调试，关闭文件后重新打开，检查两个红点是否都在。重启 Stemma 后也应保留。再从 Python 菜单清除此文件的断点，重新打开确认红点已清除。

> [!exercise] 停止 %%key stop-run%%
> 按 Shift+F5 停止正在运行的程序（没在运行时按了也没关系）。

> [!exercise] 输出面板 %%key toggle-output%%
> 按 Cmd+J 隐藏输出面板，再按一次显示。

> [!exercise] 终端 %%key toggle-terminal%%
> 按 Ctrl+\`（Mac 上也是 Ctrl）显示终端，再按一次隐藏。

> [!exercise] 新建终端 %%key new-terminal%%
> 按 Ctrl+Shift+\` 再开一个终端。

> [!exercise] 跳到定义 %%key go-to-definition in keys_demo.py%%
> 在 keys_demo.py 最后几行的 `area(3, 4)` 上，把光标放在 `area` 里按 F12（或按住 Cmd 点它），跳到 `def area` 那一行。

> [!exercise] 参数提示 %%key signature-help in keys_demo.py%%
> 在 keys_demo.py 里光标放进 `perimeter(3, 4)` 的括号里，按 Cmd+Shift+Space，显示它要哪些参数。

## LaTeX

> [!exercise] 编译 %%key tex-build in keys_demo.tex%%
> 打开 [[keys_demo.tex]]，按 Cmd+Enter 编译，右边出现 PDF。

> [!exercise] 在 PDF 里找到光标处 %%key tex-sync in keys_demo.tex%%
> 编译好以后，把光标放在 `Then put the cursor` 那一行，按 Cmd+Opt+J：PDF 里高亮这一行的位置。

> [!exercise] 从 PDF 跳回源码 %%key tex-source%%
> 在右边的 PDF 里按住 Cmd 点一行字，跳回源码里对应的位置。

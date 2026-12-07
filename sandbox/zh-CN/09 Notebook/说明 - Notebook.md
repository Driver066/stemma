`.ipynb` 文件以单元格的形式打开，在 Jupyter 内核里运行，保存的格式和 Jupyter 写的一样。

> [!warning] 需要 ipykernel
> 内核用的是「设置 > 运行」里选的 Python，它需要装 `ipykernel`（`pip install ipykernel`）。示例里画图的单元格还需要 `matplotlib`，表格的需要 `pandas`，没装的话跳过那两格就好。

> [!example] 试一试
> 1. 打开 `示例.ipynb`，按 Shift+Enter 一格一格往下运行。
> 2. 有 `input()` 的单元格会在下方出现输入框。
> 3. 运行「死循环」那一格，再点工具栏的「中断」；「重启」会清空内核里的变量。
> 4. 点工具栏上的内核名，可以给这个笔记本换一个已安装的内核或别的 Python。
> 5. 在新的代码单元格里打别的单元格定义的名字开头，会出现补全；鼠标停在名字上会显示它是什么、定义在哪一格。
> 6. 用 Jupyter 的按键：Esc 进入命令模式，`A`/`B` 在上/下方加格，`M` 改成 Markdown，`Y` 改回代码，`DD` 删除。

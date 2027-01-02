# 快捷键

Windows 和 Linux 上把 Cmd 换成 Ctrl，Opt 换成 Alt；它们用别的键时，表里另外写出来。「设置 > 快捷键」里有一份按你的系统写好的速查表。在「搜索设置」中输入命令名或组合键就能查找。

## 文件和窗口

| 快捷键 | 作用 |
| --- | --- |
| F10（Windows 和 Linux） | 打开菜单栏。方向键移动，回车选择，Esc 关闭 |
| Cmd+N | 新建文件 |
| 文件树中 Shift+单击或 Shift+↑/↓ | 连选可见的文件和文件夹。按 Esc 只保留焦点所在行。 |
| Cmd+Shift+N | 新建窗口 |
| Cmd+Opt+Shift+T（Windows 和 Linux：Ctrl+Alt+Shift+T） | [快速记录](25-tasks.md#快速记录)待办，在任何应用里都能用；可以在「设置 > 通用」里换键 |
| Cmd+O | 打开文件夹 |
| Cmd+Shift+P | [命令面板](01-getting-started.md#命令面板)：按名字找任何命令、设置页和手册章节，可打拼音首字母 |
| Cmd+P | 转到文件，按文件名和内容搜索 |
| Cmd+Shift+F | 只搜所有文件的内容 |
| Cmd+Shift+H | [在文件中替换](16-organizing.md#在文件中替换) |
| Cmd+S | 保存 |
| Cmd+, | 设置 |
| Cmd+\\ | 显示或隐藏左侧栏 |
| Ctrl+Cmd+1–9（Windows 和 Linux：Ctrl+Shift+1–9） | 依次打开文件、大纲、链接、公式、常数、化学、函数、变量、问题所在的页签。[计时器](24-timer.md)、[待办](25-tasks.md)、[网页](17-browser.md#侧栏的网页页签)、[样例](11-running-code.md#用样例核对作业)和[平板画板](22-drawing.md#用-ipad-画图)可从「视图」菜单打开 |
| Cmd+Opt+\\ | 显示或隐藏右侧栏 |
| Cmd+Opt+S | 在右侧再开一个视图，[并排看同一个文件](01-getting-started.md#同一文件并排看) |
| Ctrl+Opt+1–6（Windows 和 Linux：Ctrl+Alt+Shift+1–6） | [草稿](21-scratchpad.md)：画图、计算器、结构式、代码、Markdown、画板；再按一次隐藏 |
| Cmd+Shift+M | 搜索公式库 |
| Cmd+Shift+D | 离线文档 |
| Cmd+T | 新建浏览器标签页 |
| F1 | 使用手册 |
| Cmd+Shift+Backspace（Windows 和 Linux 用 Ctrl+Shift+Backspace） | [回到上次编辑处](05-links.md#回到上次编辑处)，再按一次回到更早一处 |
| Cmd+Opt+Left / Cmd+Opt+Right | [后退 / 前进](05-links.md#打开链接前进和后退)：回到点链接、跳到定义之前的位置 |

## 编辑

| 快捷键 | 作用 |
| --- | --- |
| Cmd+F | 在当前文件里查找和替换 |
| Cmd+Z / Cmd+Shift+Z | 撤销 / 重做 |
| Cmd+B / Cmd+I | 加粗 / 斜体，笔记和 LaTeX 里都能用 |
| Cmd+Opt+1–6 | 笔记里的 1–6 级标题 |
| Cmd+Shift+C | 让笔记里的段落或图片居中，再按一次取消 |
| Cmd+/ | 注释或取消注释，用于代码和 LaTeX |
| Cmd+Opt+F | [专注模式](02-editing.md#专注模式)：开或关，其余文字变暗 |
| Cmd+Opt+Shift+F | 切换专注范围：行、块、节 |
| Opt+Shift+F | [格式化](11-running-code.md#格式化代码) Python、Java、C 或 C++ 文件、笔记里光标所在的代码块或 Notebook 当前代码格 |
| Opt+拖动 | [选一列](02-editing.md#多光标和列选择)：每行一个光标，改矩阵的一列很方便 |
| Cmd+Opt+Up / Cmd+Opt+Down | 在上一行 / 下一行加光标 |
| Ctrl+Cmd+D（Windows 和 Linux：Alt+Shift+D） | [查词典](02-editing.md#查词典和同义词)：macOS 打开系统词典，其他系统显示 WordNet 释义卡片 |
| Ctrl+Cmd+T（Windows 和 Linux：Alt+Shift+T） | [同义词](02-editing.md#查词典和同义词)：光标处单词的释义和同义词，点一个就替换 |
| Ctrl+Cmd+R（Windows 和 Linux：Alt+Shift+R） | [朗读](02-editing.md#朗读校对)：从光标处或读选中的文字，再按一次停下 |
| Cmd+Opt+[（Windows 和 Linux：Ctrl+Shift+[） | 折叠代码 |
| Tab / Shift+Tab | snippet 和公式库插入的下一个 / 上一个空；表格的下一格 / 上一格 |
| 表格格子里 Enter / Shift+Enter / Esc | [下面一格](02-editing.md#表格)，最后一行时新加一行 / 格子里换行 / 离开表格 |

## 公式

| 快捷键 | 作用 |
| --- | --- |
| Cmd+Shift+E | 算出结果：算光标前的式子 |
| Cmd+Opt+E | 化简（符号计算） |
| Cmd+Opt+P | 画图 |
| Cmd+Opt+O | 截图识别文字或公式 |
| Esc | 跳过剩余符号，把光标移到从公式库插入的公式后 |
| 矩阵里 Tab / Enter / Shift+Enter | 先跳出括号或跳进空的 `{}`，没有再到下一格 / 换行 / 跳出环境 |
| 在公式里选中后按 `U` `O` `B` `C` `S` | 包起来：下大括号、上大括号、下方加字、删除线、根号 |

## 运行

| 快捷键 | 作用 |
| --- | --- |
| Cmd+Enter 或 F5 | 运行当前文件或代码块 |
| Cmd+Shift+Enter 或 F6 | 只检查，不运行 |
| Shift+F9 | 切换当前行的断点 |
| F9 | 按断点或光标行调试 |
| Shift+F5 | 停止 |
| Cmd+J | 显示或隐藏输出面板 |
| Ctrl+\` | 显示或隐藏终端 |
| Ctrl+Shift+\` | 新建终端 |
| F12 或 Cmd+点击 | 跳到代码里名字的定义 |
| Cmd+Shift+Space | 显示正在写的调用的参数 |

「运行」菜单会随当前文件变化。Python 的 F5 和 F6 是「运行文件」和「检查语法」，Java 是「编译并运行」和「仅编译」，C 和 C++ 是「编译并运行」和「检查错误」。在笔记里按 F5 运行当前代码块，在 LaTeX 里按 F5 编译 PDF。

在[输出面板](11-running-code.md#给程序输入数据)里，Shift+Enter 换行，Enter 发送，Ctrl+D 结束输入。

## LaTeX

| 快捷键 | 作用 |
| --- | --- |
| Cmd+Enter | 编译 |
| Cmd+Opt+J | 在 PDF 里显示光标所在的位置 |
| Cmd+点击 PDF | 跳回源码 |

## Notebook

在 [Markdown 格](12-notebooks.md#编辑-markdown-单元格)里，带修饰键的回车用于排版和移动单元格，表格中也一样。补全列表打开时先选词。按 Esc 会先关闭候选列表、查找栏或退出表格，再按可回到命令模式。

| 快捷键 | 作用 |
| --- | --- |
| Enter | 在命令模式下进入编辑 |
| Cmd+B / Cmd+I | 在 Markdown 格中加粗或设为斜体 |
| Cmd+F | [查找](12-notebooks.md#在-notebook-中查找)当前格，可以改为整本查找，也可以包含输出 |
| 查找框内按 Enter / Shift+Enter | 下一处 / 上一处，不运行单元格 |
| Cmd+V | 在 Markdown 格里粘贴截图，图片随格保存 |
| Tab / Shift+Tab | 在实时预览的表格中到下一格或上一格 |
| Shift+Enter | 运行并跳到下一格 |
| Cmd+Enter | 运行并留在这一格 |
| Opt+Enter | 运行并在下面加一格 |
| Esc，然后 `A` / `B` / `M` / `Y` / `R` / `DD` | 命令模式：上加一格 / 下加一格 / 改 Markdown / 改代码 / 改原始（Raw） / 删除 |
| Cmd+Z / Cmd+Shift+Z | 撤销 / 重做新增空单元格 |
| Esc，然后 `Z` / `Shift+M` | 命令模式：撤销删除 / 和下一格合并 |
| Esc，然后 `II` / `00` | 命令模式：中断内核 / 重启内核 |
| Ctrl+Shift+- | 在光标处拆分这一格（Mac 上也是 Ctrl） |
| F5 / Shift+F5 | 运行选中的格 / 中断内核 |

其余操作（运行到当前格、运行以下全部、重启并运行全部、清空输出、导出 .py 等）在菜单栏的 **Jupyter** 菜单里，见 [Notebook](12-notebooks.md#jupyter-菜单)。

## 浏览器

| 快捷键 | 作用 |
| --- | --- |
| Cmd+L | 地址栏 |
| Cmd+F | 在网页里查找 |
| Cmd+R | 刷新 |
| Cmd+[ / Cmd+]（Windows 和 Linux 也可以用 Alt+Left / Alt+Right） | 后退 / 前进 |

## 结构编辑器

鼠标停在原子或键上时可以用 ChemDraw 的快捷键画图：`o` 是 OH，`n` 是 NH₂，`1` 加一根键，`2` 加 C=O，`3` 加苯基，`w` 变楔形键，等等。完整的表在[化学](18-chemistry.md#chemdraw-快捷键)。

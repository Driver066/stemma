请在 [[快捷键练习.ipynb]] 里按键。按键即可核对，实际运行需要 Python 和 Jupyter 内核，可在「帮助 > 检查运行环境…」确认。Mac 上 Cmd 是 ⌘，Opt 是 ⌥。Windows 和 Linux 上通常把 Cmd 换成 Ctrl、Opt 换成 Alt。

单元格有两种状态：**编辑模式**（光标在格子里打字）和**命令模式**（格子选中但不在打字，左边有色条）。在编辑模式按 Esc 进命令模式，按回车回到编辑模式。下面的 A、B、M 这些单键只在命令模式里有用。

## 选做 · 运行

> [!exercise] 运行并跳到下一格 %%key cell-run-next in 快捷键练习.ipynb%% %%optional%%
> 光标放进第一个代码格，按 Shift+Enter。

> [!exercise] 运行并留在这一格 %%key cell-run in 快捷键练习.ipynb%% %%optional%%
> 光标放进第二个代码格，按 Cmd+Enter。

> [!exercise] 运行并在下面加一格 %%key cell-run-insert in 快捷键练习.ipynb%% %%optional%%
> 按 Opt+Enter：运行完在下面加一个空格子。

## 选做 · 命令模式

> [!exercise] 进命令模式 %%key cell-command in 快捷键练习.ipynb%% %%optional%%
> 光标在一个格子里时按 Esc。

> [!exercise] 上面加一格、下面加一格 %%key cell-above in 快捷键练习.ipynb%% %%key undo in 快捷键练习.ipynb%% %%key cell-below in 快捷键练习.ipynb%% %%optional%%
> 在命令模式里按 A 在上面加一格，直接按 Cmd+Z 撤销，看看是否选回了原来的格子。再按 B 在下面加一格。

> [!exercise] 改成 Markdown，再改回代码 %%key cell-markdown in 快捷键练习.ipynb%% %%key cell-code in 快捷键练习.ipynb%% %%optional%%
> 选中一个空格子，在命令模式里按 M 改成 Markdown，再按 Y 改回代码。

> [!exercise] 改成原始格 %%key cell-raw in 快捷键练习.ipynb%% %%optional%%
> 在命令模式里按 R 把一个空格子改成原始（Raw）格。

> [!exercise] 删除和撤销删除 %%key cell-delete in 快捷键练习.ipynb%% %%key cell-undo-delete in 快捷键练习.ipynb%% %%optional%%
> 选中「可以删掉这一格」那一格，在命令模式里连按两下 D 删除，再按 Z 把它找回来。

> [!exercise] 和下一格合并 %%key cell-merge in 快捷键练习.ipynb%% %%optional%%
> 选中一格，在命令模式里按 Shift+M，和下面那一格合并成一格。

> [!exercise] 中断内核 %%key cell-interrupt in 快捷键练习.ipynb%% %%optional%%
> 运行最后那个 `time.sleep(30)` 的格子，在命令模式里连按两下 I 中断它。

> [!exercise] 重启内核 %%key cell-restart in 快捷键练习.ipynb%% %%optional%%
> 在命令模式里连按两下 0（零）重启内核。

## 选做 · 拆分

> [!exercise] 在光标处拆分 %%key cell-split in 快捷键练习.ipynb%% %%optional%%
> 光标放在 `second = 2` 这一行开头，按 Ctrl+Shift+-（Mac 上也是 Ctrl）：这一格从光标处拆成两格。

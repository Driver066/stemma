# Notebook

`.ipynb` 文件以单元格的形式打开，在 Jupyter 内核里运行，保存的格式和 Jupyter 写的一样。

> [!warning] 需要 ipykernel
> 内核默认用「设置 > 运行」里选的 Python，它需要装 `ipykernel`（`python3 -m pip install ipykernel`；Linux 不让这样装时，用虚拟环境或 `sudo apt install python3-ipykernel`）。画图需要 `matplotlib`，表格需要 `pandas`。装没装可以用「帮助 > 检查运行环境…」看，那里有安装命令。

## 运行

- Shift+Enter 运行当前单元格并跳到下一格；Cmd/Ctrl+Enter 运行后留在原处；Opt/Alt+Enter 运行后在下面加一格。
- 工具栏有「全部运行」「中断」「重启」「清除输出」，还有加代码格、加 Markdown 格、上移、下移、删除。重启会清空内核里的变量。
- 有 `input()` 的单元格会在下方出现输入框。
- 输出可以是文字、图片、表格、HTML 和 Markdown。
- 文字保留程序打印的终端颜色（IPython 的报错信息、pytest、rich、colorama 都会写），颜色跟随浅色/深色主题。回车符回到行首，所以进度条会在原地更新。

## Jupyter 菜单

笔记本在最前面时，菜单栏多一个 **Jupyter** 菜单（点右下角状态栏的「Jupyter 笔记本」也能打开同一个菜单，Windows 上靠这个）。「当前单元格」指选中的那一格（左边有色条）。

- **运行**：运行单元格（F5）、运行并选中下一格（Shift+Enter）、运行并在下方插入（Opt/Alt+Enter）；运行全部、**运行上方全部**（不含当前格）、**运行到当前单元格**（含当前格）、**运行当前及以下单元格**。
- **内核**：中断（`II`，Shift+F5 也行）、重启（`00`）、**重启并清空输出**、**重启并运行全部**、选择内核。
- **单元格**子菜单：在上方/下方插入代码格或 Markdown 格；改成代码 / Markdown / 原始（Raw）；**在光标处拆分**（Ctrl+Shift+-，Mac 上也是 Ctrl；有选区时拆成三段）；**与下方 / 上方合并**（`Shift+M` 合并下方，合并后保留上面那格的类型，输出清空）；上移、下移；删除、撤销删除（`Z`）。
- **清空当前单元格输出**、**清空全部输出**。
- **导出为 Python 脚本（.py）**：在笔记本旁边写一个同名 `.py`，每格以 `# %%` 开头（VS Code、PyCharm、Spyder 都认这种格式），Markdown 格变成注释，`%matplotlib`、`!pip` 这类只有 IPython 认的行也注释掉。再导出一次会覆盖上次导出的文件；同名文件不是导出的就不动。
- **文档**：Python 离线文档、标准库、NumPy、Jupyter 使用指南。

## 画图里的中文

Matplotlib 自带的字体没有中文（日文、韩文也没有），会画成方框。这里的 Python 内核在 Matplotlib 加载时自动给它补上系统里的中文字体（macOS 用苹方或冬青黑体，Windows 用微软雅黑或黑体，Linux 用 Noto Sans CJK 或文泉驿），其余文字仍用原来的字体。你已经在 `matplotlibrc` 或 `rcParams` 里设了中文字体的话，就不动。导入之后自己改 `font.family` 会把补上的字体换掉，那时把中文字体也写进去，比如 `plt.rcParams["font.family"] = ["serif", "Songti SC"]`。

## 补全和错误

代码单元格由 pyright 当成一个文件来读，所以一个单元格能补全其他单元格定义的名字和库里的名字，也像 Python 文件一样显示文档、参数、错误和定义（见[运行代码](11-running-code.md)）。`%matplotlib inline`、`!pip install` 这类行会被跳过。

## 大纲

左侧栏的「大纲」页列出这个 Notebook 的标题和代码单元格，点一项就跳到那个单元格，见[大纲](16-organizing.md#notebook-和-pdf)。

## 内核

点工具栏上的内核名，可以给这个笔记本换一个已安装的内核（写进笔记本里），或者换一个 Python（只记在这台电脑上）。

## 按键

和 Jupyter 一样：Esc 进入命令模式，回车回到编辑。

| 命令模式下 | 作用 |
| --- | --- |
| `A` / `B` | 在上方 / 下方加一格 |
| `M` / `Y` / `R` | 改成 Markdown / 代码 / 原始（Raw） |
| `DD` | 删除这一格 |
| `Z` | 撤销删除 |
| `Shift+M` | 和下一格合并 |
| `II` | 中断内核 |
| `00` | 重启内核 |
| 上下方向键 | 换到上一格 / 下一格 |

编辑单元格时，Ctrl+Shift+- 在光标处把它拆开。

Markdown 单元格和笔记一样排版公式和 callout。

# Notebook

`.ipynb` 文件以单元格的形式打开，在 Jupyter 内核里运行，保存的格式和 Jupyter 写的一样。

> [!warning] 需要 ipykernel
> 内核默认用「设置 > 运行」里选的 Python，它需要装 `ipykernel`（`python3 -m pip install ipykernel`；Linux 不让这样装时，用虚拟环境或 `sudo apt install python3-ipykernel`）。画图需要 `matplotlib`，表格需要 `pandas`。

## 运行

- Shift+Enter 运行当前单元格并跳到下一格；Cmd/Ctrl+Enter 运行后留在原处；Opt/Alt+Enter 运行后在下面加一格。
- 工具栏有「全部运行」「中断」「重启」「清除输出」，还有加代码格、加 Markdown 格、上移、下移、删除。重启会清空内核里的变量。
- 有 `input()` 的单元格会在下方出现输入框。
- 输出可以是文字、图片、表格、HTML 和 Markdown。
- 文字保留程序打印的终端颜色（IPython 的报错信息、pytest、rich、colorama 都会写），颜色跟随浅色/深色主题。回车符回到行首，所以进度条会在原地更新。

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
| `M` / `Y` | 改成 Markdown / 代码 |
| `DD` | 删除这一格 |
| `II` | 中断内核 |
| `00` | 重启内核 |
| 上下方向键 | 换到上一格 / 下一格 |

Markdown 单元格和笔记一样排版公式和 callout。

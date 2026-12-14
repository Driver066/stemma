# 公式与 snippet

## 写公式

`$...$` 是行内公式，`$$...$$` 是独立成行的块公式，都用 KaTeX 排版。

- 实时预览里，光标进入公式时显示源码，离开后显示排版结果。
- 光标在行内公式里时，上方浮出排版预览；在 callout 里编辑块公式时，预览在下方。
- 公式源码按结构上色：命令、括号、上下标、数字各有颜色，容易看出括号有没有配对。
- 彩虹括号：套在一起的括号按层上不同的颜色，`\frac{a}{\sqrt{b^{2}}}` 里每一层的 `{}` 颜色都不一样。落单的 `{` 或 `}` 标红。光标挨着一个括号时，它和配对的那个一起框出来。
  - 圆括号和方括号可以互相配对，所以 `[0, 1)` 这样的半开区间不算错；`\{ \}`、`\langle \rangle`、`\lvert \rvert`、`\lfloor \rfloor` 等按名字配对。
  - `\left\{ … \right.` 这种只有一边的括号不标红。
  - 不想要颜色，在「设置 > 公式 > 公式输入」里关掉「彩虹括号」；落单的花括号照样标红。
- 在公式里输入 `\` 会弹出命令补全，`\frac` 这类命令自带括号和 Tab 停靠点。
  - 每个命令旁边显示排版后的样子，比如 `\omega` 旁边是 ω，`\frac` 旁边是一个分数。
  - 设置 → 公式里写的自定义命令也在列表里，标着“自定义命令”。
  - 按顺序打几个字母就能找到命令，不用打全：`\lra` 能找到 `\leftrightarrow`。
  - 笔记里已经用过的带下标符号也会列出来，标着“本笔记用过”：打 `v_` 后列表里有 `v_{0}`、`v_{max}`，打 `\om` 后有 `\omega_{n}`。
- 列表条目下面缩进的块公式会跟着条目缩进显示。

## Snippet

Snippet 是边打字边展开的缩写，用法和 Obsidian 的 LaTeX Suite 插件一样。常用的几个：

| 在哪里打 | 输入 | 得到 |
| --- | --- | --- |
| 正文 | `mk` | 行内公式 `$□$`，方框被选中，直接打字替换 |
| 正文，单独一行 | `dm` | 块公式 |
| 公式里 | `sr` / `cb` | `^{2}` / `^{3}` |
| 公式里 | `//` | `\frac{}{}`，Tab 从分子跳到分母 |
| 公式里 | `a/` | 把前面的 `a` 当分子：`\frac{a}{}` |
| 公式里 | `@a`、`@b`、`@t` | `\alpha`、`\beta`、`\theta` |
| 公式里 | `xvec`、`xhat`、`xdot` | `\vec{x}`、`\hat{x}`、`\dot{x}` |
| 公式里 | `sq` | `\sqrt{}` |
| 公式里 | `->`、`=>`、`xx`、`ooo` | `\to`、`\implies`、`\times`、`\infty` |
| 公式里 | `RR`、`NN`、`ZZ` | `\mathbb{R}` 等 |
| 块公式里 | `pmat`、`cases`、`align` | 矩阵、分段函数、对齐环境 |

全部 snippet 在「设置 > 公式」的速查表里，可以搜。

## Tab 停靠点

- Tab：跳到 snippet 的下一个空，或者跳出括号和公式。
- Shift+Tab：回到上一个空。
- 下一个空在几层括号外面时，Tab 先一层一层跳出括号，再到那个空。
- `beg` 写环境名时 `\begin{}` 和 `\end{}` 里各有一个光标；写完按 Tab 或回车进到环境里面，用方向键、End 或鼠标离开时也只留下一个光标。
- 矩阵和对齐环境里（`align`、`cases`、`array` 等）：Tab 先跳出光标所在的括号（包括 `\left( … \right)`），或者跳进这一格里还空着的 `{}`；没有可跳的才到下一格（插入 `&`）。回车换行，Shift+回车跳出环境。`gather` 没有格，Tab 照公式里平常那样跳出括号和公式。
- 在公式里选中一段再输入 `/`、`(` 这类字符，会把选中部分包起来。

## 自己的 snippet

「设置 > 公式」里可以：

- 写自己的 snippet，格式和 LaTeX Suite 一样，支持正则和替换函数；
- 从 Obsidian LaTeX Suite 的 `data.json` 导入，连它的开关（自动分式、自动放大括号等）一起带过来；
- 关掉「同时使用内置 snippet」，只用自己的；
- 关掉「启用公式 snippet」，完全不展开。

编辑 snippet 时，点编辑框上方的「查找和替换」（或在编辑框里按 Cmd/Ctrl+F）打开和笔记里一样的查找栏：可以区分大小写、整词、用正则，逐个替换或全部替换，替换完按保存才生效。拖编辑框右下角可以把它拉高。

## 公式编号和引用

块公式照 LaTeX 的规矩编号，编号显示在公式右边：

| 写法 | 结果 |
| --- | --- |
| 块公式里写 `\label{eq:newton}` | 这个公式有了编号，如 (1) |
| `equation`、`align`、`gather`、`alignat` 环境 | 不用 `\label` 也编号；`align` 等每行一个号 |
| 一行末尾写 `\notag` 或 `\nonumber` | 这一行不编号 |
| `\tag{★}` | 用自己的文字当编号，不占数字 |
| `align*` 等带星号的环境 | 不编号 |
| 正文或公式里写 `\eqref{eq:newton}` | 显示「(1)」 |
| `\ref{eq:newton}` | 显示「1」 |

- 编号按笔记里块公式的顺序数，增删公式后自动重排。
- 实时预览里点正文中的编号会跳到那个公式。没有公式用这个名字时显示红色的 (??)；两个公式用了同一个名字时，引用指向前一个。这两种情况都会在[问题面板](08-checking.md#问题面板)里列出。
- 「设置 > 公式 > 块公式编号」：「照 LaTeX」（默认，见上表）；「全部」给每个块公式编号（`\notag`、带星号的环境、交换图除外）；「不编号」什么都不编，`align` 也不编。
- [导出 PDF](15-pdf.md#把笔记导出为-pdf) 时编号和引用和编辑器里一样。[导出 LaTeX](14-latex.md#把笔记导出为-latex) 时保留 `\label`、`\eqref` 和 `\ref`，带 `\label` 的块公式写成 `equation` 环境，交给 LaTeX 自己编号。

## 公式里的定义

`:=` 表示定义，显示成 ≔，导出 PDF 和 LaTeX 时也一样。它在[核对推导](08-checking.md)里也有用。

## 自己的命令

每门课都要用的命令，在「设置 > 公式」的「自定义数学命令」里写一次，写法和 LaTeX 导言区一样：

```
\newcommand{\R}{\mathbb{R}}
\newcommand{\abs}[1]{\left\lvert #1 \right\rvert}
\DeclareMathOperator{\Hom}{Hom}
\DeclareMathOperator*{\argmax}{arg\,max}
```

之后所有笔记里的 `$\abs{z}$`、`$\Hom(V, W)$` 都能正常显示。支持 `\newcommand`、`\renewcommand`、`\providecommand`、`\def` 和 `\DeclareMathOperator`（加 `*` 时上下标写在下面），最多九个参数；读不懂的行会在输入框下面用红字列出。[核对推导](08-checking.md)、[符号计算](09-symbolic.md)和计算器都按命令代表的内容来算，[导出 LaTeX](14-latex.md#把笔记导出为-latex) 时会写进导言区。

`\operatorname{…}` 里，Stemma 算式子时认识 Re、Im、Arg、arg、Log、ln、exp 和 sgn；不认识的名字当作一个未知函数，所以两边写法相同的步骤照样能核对。

## 交换图

```` ```tikzcd ```` 块是交换图，写法和 tikz-cd 宏包一样，就地画出来：

````
```tikzcd
A \arrow[r, "f"] \arrow[d, "g"'] & B \arrow[d, "h"] \\
C \arrow[r, "k"'] & D
```
````

用 `&` 分格、`\\` 分行。`\arrow[r]`（或 `\ar[r]`、`\rar`）用字母指方向：`r`、`l`、`u`、`d`，斜方向写 `dr` 这样。标签写在引号里；加 `'` 放到另一侧，`description` 放在箭头上。箭头可以是 `hook`、`two heads`、`tail`、`mapsto`、`dashed`、`dotted`、`equal`、`Rightarrow`、`bend left` 或 `bend right`（`=30` 指定角度），以及 `shift left` 或 `shift right`；`phantom` 不画箭头只放标签，比如拉回的角标。`row sep` 和 `column sep` 调间距。点图打开源码；编辑时图画在下面，看不懂的写法用红字列出。打印和导出 PDF 时照图输出，导出 LaTeX 时写成 `\begin{tikzcd}`。

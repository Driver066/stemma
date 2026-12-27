# LaTeX

## 源码配色

在 `.tex` 文件里，章节命令和环境名会加粗。行内公式和 `equation`、`align` 等环境用同一套配色。`\frac` 和 `\theta` 等数学命令与变量、数字分色，`\text{…}` 里的文字用正文色。`\label{eq:height}` 和 `\eqref{eq:height}` 中的引用键 `eq:height` 颜色相同。

在「设置 > 外观 > LaTeX 语法高亮」里可以预览和调整颜色。配色只影响源码，编译出的 PDF 保持原样。

## 编译 .tex

打开 `.tex` 文件，按 Cmd/Ctrl+Enter 或点标签栏的编译按钮。PDF 在右边分栏打开；之后每次保存都会自动重新编译，PDF 停在原来的位置。

- 电脑上要装 LaTeX：latexmk（随 MacTeX、TeX Live 安装；Debian 或 Ubuntu 上运行 `sudo apt install texlive-latex-extra texlive-xetex texlive-lang-chinese latexmk`）或 Tectonic（`brew install tectonic`）。中文样例需要 `ctexart.cls`（上面的 `texlive-lang-chinese` 提供）。Tectonic 首次编译通常需要联网下载资源包。用哪个在「设置 > LaTeX」里选。「帮助 > 检查运行环境…」会告诉你装没装好，没装时给出这台电脑上的安装方法。
- 如果显示「无法获取 latexmk 版本」，说明 Stemma 找到了程序，但没能读到版本。展开「查看检测输出」看原因。如果 MiKTeX 提示找不到 `perl`，按「安装方法」里的步骤安装 Perl，重启 Stemma 后点「重新检查」。
- 文件开头写 `% !TeX program = xelatex` 指定引擎，`% !TeX root = main.tex` 指定主文件。
- 错误和警告标在对应的行上，下方面板的「LaTeX」里列出全部。
- 菜单栏的 LaTeX 菜单里有引擎、常用环境、文档模板和文档。
- 「设置 > LaTeX」里可以关掉「保存时重新编译」。

> [!info] 文件名
> 用 pdfLaTeX 时，`.tex` 文件名最好只用英文字母和数字。中文文档用 XeLaTeX 和 ctex。

## SyncTeX 双向跳转

- 源码到 PDF：光标放在某一行，按 Cmd/Ctrl+Opt/Alt+J，或点编译按钮旁边的按钮，PDF 里标出对应的位置。
- PDF 到源码：在 PDF 上按住 Cmd/Ctrl 点一处，跳回源码里对应的那一行。

## 把笔记导出为 LaTeX

- 「文件 > 导出为 LaTeX」：在笔记旁边生成同名的 `.tex` 并打开，可以接着改、接着编译。
- 再次导出时，未改动的生成稿会直接更新。手动改过或无法确认上次内容时，可点「比较差异」，再选「另存新文件」保留两份，或点「覆盖…」并确认。原稿有未保存修改时只能另存或取消。另存时会给文件和函数图使用新名字，如「推导-2.tex」。同名的非生成稿仍会保留。
- 「文件 > 导出为 LaTeX 并编译 PDF」：导出后马上编译，PDF 在笔记旁边打开；出错时下方面板列出问题。
- 两个内置方案都会给 `==高亮==` 加上浅黄色底色。自定义方案可以在导言区定义 `\hl` 来改变样式。
- plot 块用笔记前面给过的值，和笔记里画的一样；`:=` 写成 `\coloneqq`（自动加 mathtools），和编辑器里显示的一样。

「设置 > LaTeX」里可以编辑导出方案：文档类、导言区、引擎、每级标题用什么命令、标题编号、块公式、代码块和函数图怎么写（函数图可以是旁边的图片或 TikZ）、每种 callout 变成什么环境。自带英文 article 和用 ctex + XeLaTeX 的中文方案两个；笔记里有中文而方案不支持中文时，自动换成中文方案。

[自定义数学命令](03-math.md#自己的命令)会写进导言区，放在方案自己的导言之后，方案里已经定义过的不重复写；笔记里有 `CD` 交换图时自动加上 `amscd`，有 ```` ```tikzcd ```` 块时加上 `tikz-cd`，块写成 `\begin{tikzcd}`。

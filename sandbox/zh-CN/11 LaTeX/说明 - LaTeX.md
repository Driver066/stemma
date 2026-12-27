## 看源码配色

打开 [[example.tex]]，找到 Projectile motion。对比行内公式和 `equation` 里的 `\theta`，再找找 `\label` 和 `\eqref` 里同色的 `eq:height`。到「设置 > 外观 > LaTeX 语法高亮」里点色块，可以边调边看示例。这个练习不需要安装 LaTeX。

## 编译 .tex

打开 `example.tex`，按 Cmd/Ctrl+Enter 编译。PDF 在右边分栏打开，之后每次保存都会自动重新编译，PDF 停在原来的位置。

- 编译器用 latexmk 或 Tectonic，在「设置 > LaTeX」里选。电脑上要先装其中一个（例如 MacTeX、TeX Live，或 `brew install tectonic`）。
- 编译前可以到「帮助 > 检查运行环境…」看 LaTeX 一栏。若无法获取版本，点「查看检测输出」看原因，处理后点「重新检查」。
- 文件开头的 `% !TeX program = xelatex` 指定引擎，`% !TeX root = main.tex` 指定主文件。
- 菜单栏的 LaTeX 菜单里有引擎、常用环境、文档模板和文档。

> [!example] 试一试
> 1. 编译 `example.tex`，按注释提示删掉下一行开头的 `%` 后保存。下方「LaTeX」面板会列出错误和警告。缺少的 `$` 可能标在下一行。
> 2. 把光标放在某一段，按 Opt+Cmd+J（Windows 和 Linux：Ctrl+Alt+J），或点编译按钮旁边的按钮：PDF 里会标出这一行对应的位置。
> 3. 在 PDF 上按住 Cmd/Ctrl 点一处，会跳回源码里对应的那一行（SyncTeX）。
> 4. `ctex-example.tex` 是中文文档，要用 XeLaTeX（文件开头已经写好）。

> [!info] 文件名
> 用 pdfLaTeX 时，`.tex` 文件名最好只用英文字母和数字，所以这里的文件名是英文的。

## 把笔记导出为 LaTeX

打开 [[导出练习]]，用「文件 > 导出为 LaTeX」：旁边会生成同名的 `.tex` 并打开，可以直接编译。想一步到位，用「文件 > 导出为 LaTeX 并编译 PDF」：导出后马上用本机的 LaTeX 编译，PDF 在笔记旁边打开；出错时下方面板会列出问题。

- 「设置 > LaTeX」里可以编辑导出方案：文档类、导言区、引擎、每级标题用什么命令、块公式、代码块和函数图怎么写（函数图可以是 .tex 旁边的图片或 TikZ）、每种 callout 变成什么环境。
- 自带两个方案：英文 article，和用 ctex + XeLaTeX 的中文方案。笔记里有中文而方案不支持中文时，会自动换成中文方案。

再次导出会更新未修改的生成稿。手改后可比较差异，默认另存为新文件，原来的稿件和函数图保留。原稿有未保存修改时，先取消并处理修改，或直接另存新文件。

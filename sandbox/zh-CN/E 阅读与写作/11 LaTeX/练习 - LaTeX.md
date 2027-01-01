## 让源码和 PDF 互相定位

先在「帮助 > 检查运行环境…」确认装好了 latexmk 或 Tectonic。还没装也可以直接试下面的源码导航、配色和导出 `.tex`。

> [!exercise] 编译 %%did run in example.tex%% %%file example.pdf%%
> 打开 [[example.tex]]，按 Cmd/Ctrl+Enter 编译。右侧打开 example.pdf。改一个词再保存，看看 PDF 在原位置怎样更新。
> > [!tip]- 编译失败？
> > 在「设置 > LaTeX」选编译工具。检查运行环境时若读不到版本，点「查看检测输出」，处理后点「重新检查」。

> [!exercise] 在 PDF 里找到光标处 %%key tex-sync in example.tex%%
> SyncTeX 记录了排版位置。把光标放在一段正文里，按 Opt+Cmd+J（Windows 和 Linux 用 Ctrl+Alt+J），找到 PDF 里标出的那一行。

> [!exercise] 从 PDF 跳回源码 %%key tex-source%%
> 换到 PDF 里的另一段，按住 Cmd/Ctrl 点击。光标回到了源码的哪一行？

## 选做 · 排查编译错误

> [!exercise] 错误标在行上 %%file example.tex re /^[ \t]*The range is largest/m%% %%optional%%
> 在 [[example.tex]] 里找到注释提示的那一行，只删掉行首的 `%` 并保存。看下方「LaTeX」面板，漏掉的 `$` 可能报在下一行。回练习确认通过，再把 `%` 加回原处并保存。

> [!exercise] 中文文档 %%did run in ctex-example.tex%% %%optional%%
> 打开 [[ctex-example.tex]] 编译：文件开头的 `% !TeX program = xelatex` 让它用 XeLaTeX。
> 「LaTeX」菜单里还能查看完整的编译消息。

> [!exercise] 换一个引擎 %%setting texEngine = "xelatex"%% %%optional%%
> 在「设置 > LaTeX」里把引擎换成 XeLaTeX（文件开头没写引擎时用它）。看完可以换回来，这道题已经记下了。
> > [!tip]- 多文件项目
> > 开头写 `% !TeX root = main.tex` 可以指定主文件。用 pdfLaTeX 时尽量用英文字母和数字命名。

## 选做 · 跳到公式并折叠

无需编译。打开 [[example.tex]]，点第 17 行的 `h`。这个公式环境从哪一行开始，到哪一行结束？开启「代码编辑器装饰」时，可以沿着左侧引导线看。

把编辑区拉宽。如果右侧没显示代码导航，点编辑区右上角的导航按钮。把鼠标停在 **16** 上看提示，再点它跳到 `\begin{equation}`。

点第 16 行旁的箭头收起公式，再展开。试着收起第 13 行的章节，看看两个公式是否都收起来了。最后展开章节。

## 选做 · 辨认源码颜色

> [!exercise] 试调源码颜色 %%opened example.tex%% %%event settings:latex-color%% %%optional%%
> 打开 [[example.tex]]，到「设置 > 外观 > LaTeX 语法高亮」里给当前外观的数学命令换个颜色。看看示例和文件里的 `\frac` 有什么变化。试完可以点「跟随主题」还原。
> 再找到 `\label` 和 `\eqref` 里同色的 `eq:height`。它们指向哪一个公式？

## 选做 · 从笔记导出

> [!exercise] 导出为 LaTeX %%did export-tex%% %%file 导出练习.tex%% %%optional%%
> 打开 [[导出练习]]，选「文件 > 导出为 LaTeX」。打开新生成的同名 `.tex`，找出笔记里的第一个标题变成了哪条命令。

> [!exercise] 导出并编译 PDF %%did export-tex-build%% %%file 导出练习.pdf%% %%optional%%
> 在《导出练习》里用「文件 > 导出为 LaTeX 并编译 PDF」：导出后马上编译，PDF 在笔记旁边打开。翻到「脚注和高亮」，检查「判别式」是否有浅黄色底色，脚注是否在页底。

> [!exercise] 看看导出方案 %%event settings:latex%% %%optional%%
> 按 Cmd/Ctrl+, 打开设置，到「LaTeX」页看导出方案：文档类、导言区、每级标题用什么命令、每种 callout 变成什么环境。
> > [!tip]- 导出方案还决定什么？
> > 函数图可以导出成 PNG 或 TikZ。若所选方案不支持笔记中的中文，Stemma 会改用 ctex 和 XeLaTeX。

> [!exercise] 另存重导稿 %%file 导出练习.tex has 已核对%% %%file 导出练习-2.tex re /^(?![\s\S]*已核对)/%% %%optional%%
> 在刚导出的「导出练习.tex」的正文中加一行「已核对」并保存，保留开头的注释。回到 [[导出练习]]，重新导出为 LaTeX。点「比较差异」找到这行，再点「另存新文件」。核对原稿仍有「已核对」，新稿没有这一行。
> 未改过的生成稿会直接更新。如果手改内容还没保存，先取消导出处理修改，或直接另存新文件。

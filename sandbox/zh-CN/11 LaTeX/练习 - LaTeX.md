每道题标题旁边写着「待做」，照着做完会变成「✓ 完成」。编译要装好 latexmk 或 Tectonic（「帮助 > 检查运行环境…」）。快捷键按 Mac 写；Windows 和 Linux 上把 Cmd 换成 Ctrl，Opt 换成 Alt。

## 源码配色

> [!exercise] 试调源码颜色 %%opened example.tex%% %%event settings:latex-color%%
> 打开 [[example.tex]]，到「设置 > 外观 > LaTeX 语法高亮」里给当前外观的数学命令换个颜色。看看示例和文件里的 `\frac` 有什么变化。试完可以点「跟随主题」还原。

## 编译 .tex

> [!exercise] 编译 %%did run in example.tex%% %%file example.pdf%%
> 打开 [[example.tex]]，按 Cmd+Enter 编译：PDF 在右边分栏打开，旁边多出 example.pdf。

> [!exercise] 错误标在行上 %%file example.tex re /^[ \t]*The range is largest/m%%
> 在 [[example.tex]] 里找到写着「去掉下一行开头的 %」的注释，照做后按 Cmd+S。下方的「LaTeX」面板会列出错误，缺少的 `$` 可能标在下一行。看完可以把 `%` 加回去。

> [!exercise] 在 PDF 里找到光标处 %%key tex-sync in example.tex%%
> 把光标放在某一段，按 Opt+Cmd+J（Windows 和 Linux：Ctrl+Alt+J）：PDF 里标出这一行的位置。

> [!exercise] 从 PDF 跳回源码 %%key tex-source%%
> 在 PDF 上按住 Cmd 点一处，跳回源码里对应的那一行（SyncTeX）。

> [!exercise] 中文文档 %%did run in ctex-example.tex%%
> 打开 [[ctex-example.tex]] 编译：文件开头的 `% !TeX program = xelatex` 让它用 XeLaTeX。

> [!exercise] 换一个引擎 %%setting texEngine = "xelatex"%%
> 在「设置 > LaTeX」里把引擎换成 XeLaTeX（文件开头没写引擎时用它）。看完可以换回来，这道题已经记下了。

## 把笔记导出为 LaTeX

> [!exercise] 导出为 LaTeX %%did export-tex%% %%file 导出练习.tex%%
> 打开 [[导出练习]]，用「文件 > 导出为 LaTeX」：旁边生成同名的 `.tex` 并打开，可以直接编译。

> [!exercise] 导出并编译 PDF %%did export-tex-build%% %%file 导出练习.pdf%%
> 在 导出练习 里用「文件 > 导出为 LaTeX 并编译 PDF」：导出后马上编译，PDF 在笔记旁边打开。翻到「脚注和高亮」，检查「判别式」是否有浅黄色底色，脚注是否在页底。

> [!exercise] 看看导出方案 %%event settings:latex%%
> 按 Cmd+, 打开设置，到「LaTeX」页看导出方案：文档类、导言区、每级标题用什么命令、每种 callout 变成什么环境。

> [!exercise] 另存重导稿 %%file 导出练习.tex has 已核对%% %%file 导出练习-2.tex re /^(?![\s\S]*已核对)/%%
> 在刚导出的「导出练习.tex」的正文中加一行「已核对」并保存，保留开头的注释。回到 [[导出练习]]，重新导出为 LaTeX。点「比较差异」找到这行，再点「另存新文件」。核对原稿仍有「已核对」，新稿没有这一行。

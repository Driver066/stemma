每道题标题旁边写着「待做」，照着做完会变成「✓ 完成」。快捷键按 Mac 写；Windows 和 Linux 上把 Cmd 换成 Ctrl，Opt 换成 Alt。

## 阅读 PDF

> [!exercise] 打开 PDF %%opened 示例.pdf%%
> 在文件树里点 [[示例.pdf]]，它在标签页里打开。在工具栏的页码框里输入页码跳页。

> [!exercise] 搜索 PDF 里的文字 %%event pdf-find%%
> 在 PDF 里按 Cmd+F，搜「动量」，按回车跳到下一处。

> [!exercise] 荧光笔和画笔 %%event pdf-marks%%
> 用荧光笔划一段文字，再用画笔画一条弯线。从弯线中间起笔画一条短线。弯线应该留在原位，页面上也不会弹出选框。

> [!exercise] 选中笔迹 %%event pdf-select%%
> 切换到「选择」，把短线拖到弯线旁边，看看短线的形状有没有变。点 × 取消选中。

> [!exercise] 用套索选中多笔 %%event pdf-lasso%%
> 保持「选择」模式，从空白处画圈，把弯线和短线完整圈住。松手后拖动选框，看看两笔之间的距离有没有变。点 × 取消选中，把短线留给下一题。

> [!exercise] 擦除一笔 %%event pdf-erase%%
> 切换到「橡皮擦」，点一下短线，看看弯线是否还在。按 Esc 回到阅读模式。

> [!exercise] 反色 %%event pdf-invert%%
> 点工具栏最右边半黑半白的「反色」按钮：白底黑字变成黑底白字。再点一次换回来。

> [!exercise] 深色主题下默认反色 %%setting pdfInvertDark = true%%
> 在「设置 > 外观」里打开「深色主题下 PDF 默认反色」。试完可以关掉，这道题已经记下了。

> [!exercise] PDF 的大纲 %%event outline:pdf-bookmark%%
> PDF 在前面时打开「视图 > 大纲」：列出书签和页码。点「2. 能量」跳到第 3 页。

> [!exercise] 预览书签指向的页 %%event outline-preview:pdf%%
> 按住 Cmd/Ctrl，把鼠标停在大纲里的「动量守恒」上：右边的预览定位到书签指向的那一页。把鼠标移进预览框，向上、向下滚动看看前后页。

> [!exercise] 编辑书签 %%event pdf-bookmarks%%
> 点大纲标题栏上的铅笔：双击「目录」改个名字，或者翻到第 4 页点带加号的书签按钮加一个，最后点「存回 PDF」。

## 把笔记导出为 PDF

> [!exercise] 导出一篇笔记 %%event pdf-exported%%
> 打开 [[导出示例]]，选「文件 > 导出为 PDF…」，一边调选项一边看分页预览。点「导出…」，选好位置并保存。想保留这份 PDF，就存到沙盒外，比如桌面。

> [!exercise] 页眉写上文件名 %%event pdf-title-header%%
> 在页眉里写 `{title}`（文件名），页脚可以保持 `{page} / {pages}`。用 `|` 可以分成左、中、右。再导出并保存一份 PDF。

## 交作业和 PDF 工具箱

> [!exercise] 按题分页导出作业 %%event homework-exported%%
> 打开 [[交作业示例]]，「文件 > 导出为 PDF…」的「交作业」分区里打开「作业模式」，点「导出」：弹出每道题所在的页。

> [!exercise] 在 PDF 工具箱里保存一个 PDF %%event pdf-tools-saved%%
> 打开 [[示例.pdf]]，点工具栏上的「编辑页面」，把 `homework-photo.jpg` 从文件树拖进来，删掉一页，点「保存为 PDF…」。

> [!exercise] 拆分 PDF %%event pdf-tools-split%%
> 在工具箱打开 [[示例.pdf]]，点「拆分…」，选「每页一个文件」。点「从 PDF 提取名称」，看看哪些建议来自书签，勾选一项并应用。再试试用「命名规则」编号，或批量粘贴名称。核对后点「拆分并保存…」。

## 分页标记

> [!exercise] 分页标记 %%re /^\\newpage[ \t]*$/m%%
> 在下面两段之间单独一行写 `\newpage`。在实时预览里移开光标，看看「分页」小方框，再点一下它，看看原文。把这篇练习导出成 PDF，选「只在标记处分页」，检查第二段是否从新的一页开始。

这一段在分页标记前面。

这一段应该在新的一页。

## Word 交稿检查

> [!exercise] 从导出窗口回到原文 %%event word-review%%
> 打开 [[Word 交稿示例]]，临时把第 5 行的图片路径改成 `missing.png`。选「文件 > 导出 Word 文档 (.docx)…」，点第 5 行的缺图提示，看看光标停在哪里。把图片路径改成 `homework-photo.jpg`，再次打开导出窗口，检查缺图提示是否消失。导出后在 Word 里点第 7 行的矩阵，试着把左上角的 1 改为 2。

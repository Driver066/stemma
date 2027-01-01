## 突出重点，藏起草稿

> [!exercise] 高亮 %%has ==加速度==%%
> 用高亮提醒读者注意定义。给下方的「加速度」两边各加两个等号，移开光标。

速度的变化率叫加速度。

> [!exercise] 行内注释 %%re /%{2}[^%\n]+%{2}/%%
> 留给自己的话可以写成注释。下方行末输入两个百分号，再写「待核对」，最后再输入两个百分号。移开光标，看看注释去哪了。

这一句后面加注释：

> [!exercise] 用快捷键注释一行 %%key toggle-comment%% %%re /<!--\s*这一行先不要了\s*-->/%%
> 把光标放到下面一行，按 Cmd/Ctrl+/。编辑器会用 `<!--` 和 `-->` 把这一行变成 HTML 注释。
> > [!tip]- 导出后还能看到吗？
> > 打开 [[语法样例]]，选「文件 > 导出为 PDF…」。在预览里找一找高亮、注释和页末脚注，查看后可以取消导出。

这一行先不要了

## 选做 · 写脚注并双向预览

> [!exercise] 脚注 %%re /\[\^(\w+)\][\s\S]*^\[\^\1\]: .+/m%% %%optional%%
> 在下面一行末尾写脚注编号 `[^1]`，再在下一行写脚注正文 `[^1]: 出自《原理》`。

牛顿第一定律也叫惯性定律

> [!exercise] 行内脚注 %%re /\^\x5b[^\]]+\]/%% %%optional%%
> 在下面一行末尾直接写行内脚注：`^[这里写脚注内容]`。

开普勒三定律

> [!exercise] 预览脚注 %%event link-preview:footnote%% %%optional%%
> 按住 Cmd/Ctrl，把鼠标停在「惯性定律」后的上标数字上，预览脚注内容。

> [!exercise] 预览脚注引用处 %%event link-preview:footnote-reference%% %%optional%%
> 按住 Cmd/Ctrl，把鼠标停在「出自《原理》」前的编号上，预览写着牛顿第一定律的那一行。
> > [!tip]- 带公式的脚注
> > 在 [[语法样例]] 里按住 Cmd/Ctrl，悬停在「开普勒第三定律」后的编号上，再移到脚注里公式前的编号上。

## 选做 · 补全标签和块链接

> [!exercise] 标签 %%re /(^|\s)#力学(\s|$)/m%% %%optional%%
> 在下面一行的冒号后先加一个空格，再输入 `#力学`。输入 `#` 时会补全库里已有的标签。

这一节讲力学：

> [!exercise] 块 ID %%re /^这一段要被引用。 \^[A-Za-z0-9-]+$/m%% %%optional%%
> 在下面一段末尾加一个空格，再写 `^yinyong`。也可以自取 ID，用英文字母、数字和连字符。

这一段要被引用。

> [!exercise] 链到块 %%re /\[{2}[^\]#|]*#\^[A-Za-z0-9-]+(\|[^\]]*)?\]{2}/%% %%optional%%
> 在下面输入 `[[#^`，选中上一题的块 ID，按回车补全链接，例如 `[[#^yinyong]]`。链接到本篇笔记的块时，省略笔记名。从别的笔记引用时，把笔记名写在 `#^` 前面。

链接写在这里：

## 选做 · 文字格式与换行

> [!exercise] 下划线、上标、下标 %%has <u>%% %%has <sup>%% %%has <sub>%% %%optional%%
> 在下面写 `<u>下划线</u>`、`10<sup>3</sup>`、`H<sub>2</sub>O`。

在这里写：

> [!exercise] 强制换行 %%re /<br\s*\/?>/%% %%optional%%
> 在下面一行中间写 `<br>`，在那里断行。

第一行和第二行

## 选做 · 文字颜色与居中

用 [[颜色与居中]] 对照排版和 HTML 源码。

> [!exercise] 给文字上色 %%re /<span style="color: var\(--color-blue\)">重点<\/span>/%% %%optional%%
> 选中下面一句里的「重点」，右键 >「文字颜色」>「蓝色」（或用格式栏的文字颜色按钮）。

这句话的重点在后半句。

> [!exercise] 换一个颜色 %%re /<span style="color: var\(--color-(?!red)[a-z]+\)">要换颜色的字<\/span>/%% %%optional%%
> 光标放在下面红字中间（不用选中），换成别的颜色：整段一起换。

<span style="color: var(--color-red)">要换颜色的字</span>

> [!exercise] 去掉颜色 %%lacks <span%% %%has 不要颜色了%% %%optional%%
> 光标放在下面的彩色文字里，右键 >「去掉文字颜色」。

<span style="color: var(--color-green)">不要颜色了</span>

> [!exercise] 居中一段 %%key center%% %%re /^<div align="center">\n+这一行要居中。\n+<\/div>$/m%% %%optional%%
> 把光标放在下面一行，按 Cmd/Ctrl+Shift+C：上下各加一行标签，这一段居中了。

这一行要居中。

## 选做 · 粘贴网址与转义

> [!exercise] 粘贴网址变成链接 %%re /\[抛体运动\]\(https:\/\/[^)]+\)/%% %%optional%%
> 复制网址 `https://zh.wikipedia.org/wiki/抛体运动`，选中下面的「抛体运动」，按 Cmd/Ctrl+V。

抛体运动

> [!exercise] 写出反引号 %%has Ctrl+Shift+\`%% %%optional%%
> 在下面的加号后依次输入反斜杠和反引号。把光标移到下一行，看看反斜杠是否隐藏，`python3` 是否仍然单独显示为代码。

按 Ctrl+Shift+ 打开终端，输入 `python3`。

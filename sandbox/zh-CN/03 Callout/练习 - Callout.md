每道题标题旁边写着「待做」，照着做完会变成「✓ 完成」。题目下面就是答题的地方：callout 要写在提示行的下面，和题目之间隔一个空行，否则会并进题目的框里。

## 写 callout

> [!exercise] 第一个 callout %%re /^> \[!note\]/m%%
> 在下面写一个 note：第一行 `> [!note]`，第二行 `> ` 后面写点内容。

在这里写：


> [!exercise] 用补全选种类 %%re /^> \[!tip\]/m%%
> 在下面的空行输入 `> [!`，从弹出的列表里选 tip，回车。

在这里写：


> [!exercise] 自己的标题 %%re /^> \[!warning\] 小心单位/m%%
> 写一个 warning，标题是「小心单位」：`> [!warning] 小心单位`。

在这里写：


> [!exercise] 从菜单插入 %%did lang:insert:md.callout.question%% %%re /^> \[!question\]/m%%
> 把光标放到下面的空行，用「Markdown > Callout > 问题」插入一个 question。

在这里写：


## 折叠

> [!exercise] 一开始折叠 %%re /^> \[!\w+\]-/m%%
> 写一个一开始就折叠的 callout：种类后面紧跟一个减号，例如 `> [!tip]- 答案`。点箭头展开看看。

在这里写：


> [!exercise] 可以折叠但先展开 %%re /^> \[!\w+\]\+/m%%
> 这回用加号：`> [!example]+ 例题`。点箭头把它收起来。切到阅读模式，点标题行把它再展开。

在这里写：


## 嵌套和内容

> [!exercise] callout 里套 callout %%re /^> \[![^\]]+\].*\n(>.*\n)*> > \[!/m%%
> 写一个 note，在它里面再套一个 tip：里层的行用 `> > ` 开头。

在这里写：


> [!exercise] callout 里的代码块 %%re /^> ```python\n> .+\n(>.*\n)*> ```/m%%
> 下面的 note 里已经开了一个 Python 代码块。在 `> ```python` 这一行末尾按回车：新行自动补上 `> `，写一行代码，再写上结尾的 ```。

> [!note] 代码
> ```python

> [!exercise] callout 里的块公式 %%re /^> \$\$\n> .+\n> \$\$/m%%
> 在下面的 note 里写一个块公式：`> $$`、`> F = ma`、`> $$` 三行。编辑时排版预览在公式下方。

> [!note] 牛顿第二定律
> 写在这里：

> [!exercise] callout 里的分割线 %%re /^> \[!note\] 两部分\n(>.*\n)*>\s*\n> ---\n> .+/m%%
> 在下面 note 的两段之间加分割线：先空一行（只写 `>`），再写 `> ---`。

> [!note] 两部分
> 第一部分
> 第二部分

## 理科笔记的种类

> [!exercise] 定理和证明 %%re /^> \[!theorem\]/m%% %%re /^> \[!proof\]/m%%
> 写一个 theorem，再在下面（隔一个空行）写它的 proof。证明的最后一行末尾会自动画上 ∎。

在这里写：


> [!exercise] 定义和例题 %%re /^> \[!definition\]/m%% %%re /^> \[!(exercise|problem)\]/m%% %%re /^> \[!solution\]/m%%
> 写一个 definition、一个 problem（或 exercise）和一个 solution。不写核对条件的 exercise 就是普通的 callout。

在这里写：


## 自己的种类

> [!exercise] 在设置里加一个种类 %%setting-has calloutTypes "id":"%%
> 打开「设置 > 编辑器」的 Callout 部分，加一个自己的种类（比如 `lab`），选颜色和图标。

> [!exercise] 用上自己的种类 %%re /^> \[!(?!note|tip|warning|question|example|quote|theorem|proof|definition|problem|exercise|solution|info|success|danger|failure|bug|abstract|summary|todo|important|hint|check|done|help|faq|caution|attention|fail|missing|error|cite|tldr|lemma|proposition|corollary|remark|formula|given)[^\]]+\]/m%%
> 在下面用你刚加的种类写一个 callout，看它的颜色和图标。

在这里写：

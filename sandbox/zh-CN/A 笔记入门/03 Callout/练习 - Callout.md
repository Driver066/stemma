## 写一个带标题的提示框

Callout 的每行都以 `>` 开头。请在「在这里写」下面另起一行，保留题框后的空行，两个框才不会连在一起。

> [!exercise] 第一个 callout %%re /^> \[!note\]/m%%
> 第一行写 `> [!note]`，第二行写 `> ` 和一条笔记。移开光标，看看图标。

在这里写：


> [!exercise] 用补全选种类 %%re /^> \[!tip\]/m%%
> 只输入 `> [!`，从列表里选 tip，回车。和上一题相比，图标和颜色有什么变化？

在这里写：


> [!exercise] 自己的标题 %%re /^> \[!warning\] 小心单位/m%%
> 标题紧跟在种类后面。写一个 warning，把标题取为「小心单位」。
> > [!tip]- 标题放在哪？
> > 第一行写 `> [!warning] 小心单位`。在 [[callout 样例]] 里看看其他种类。

在这里写：


## 选做 · 从菜单插入和折叠

> [!exercise] 从菜单插入 %%did lang:insert:md.callout.question%% %%re /^> \[!question\]/m%% %%optional%%
> 把光标放到下面的空行，用「Markdown > Callout > 问题」插入一个 question。

在这里写：


> [!exercise] 一开始折叠 %%re /^> \[!\w+\]-/m%% %%optional%%
> 写一个一开始就折叠的 callout：种类后面紧跟一个减号，例如 `> [!tip]- 答案`。点箭头展开看看。
> > [!tip]- 找回折叠的文字
> > 把一行独特的文字写进框里，折叠后按 Cmd/Ctrl+F 搜索它，看看框会不会展开。

在这里写：


> [!exercise] 可以折叠但先展开 %%re /^> \[!\w+\]\+/m%% %%optional%%
> 这回用加号：`> [!example]+ 例题`。点箭头把它收起来。切到阅读模式，点标题行把它再展开。做完切回实时预览。

在这里写：


## 选做 · 嵌套、代码块、公式与分割线

> [!exercise] callout 里套 callout %%re /^> \[![^\]]+\].*\n(>.*\n)*> > \[!/m%% %%optional%%
> 写一个 note，在它里面再套一个 tip：里层的行用 `> > ` 开头。

在这里写：


> [!exercise] callout 里的代码块 %%re /^> ```python\n> .+\n(>.*\n)*> ```/m%% %%optional%%
> 下方的 note 已经写好了代码块开头。在 `python` 后按回车，新行会补上 `> `。写一行 Python 代码，再按回车，输入三个反引号结束。

> [!note] 代码
> ```python

> [!exercise] callout 里的块公式 %%re /^> \$\$\n> .+\n> \$\$/m%% %%optional%%
> 在下面的 note 里写一个块公式：`> $$`、`> F = ma`、`> $$` 三行。编辑时排版预览在公式下方。

> [!note] 牛顿第二定律
> 写在这里：

> [!exercise] callout 里的分割线 %%re /^> \[!note\] 两部分\n(>.*\n)*>\s*\n> ---\n> .+/m%% %%optional%%
> 在下面 note 的两段之间加分割线：先空一行（只写 `>`），再写 `> ---`。

> [!note] 两部分
> 第一部分
> 第二部分

## 选做 · 搭配定理、证明和例题

> [!exercise] 定理和证明 %%re /^> \[!theorem\]/m%% %%re /^> \[!proof\]/m%% %%optional%%
> 写一个 theorem，再在下面（隔一个空行）写它的 proof。证明的最后一行末尾会自动画上 ∎。

在这里写：


> [!exercise] 定义和例题 %%re /^> \[!definition\]/m%% %%re /^> \[!(exercise|problem)\]/m%% %%re /^> \[!solution\]/m%% %%optional%%
> 写一个 definition、一个 problem（或 exercise）和一个 solution。不写核对条件的 exercise 就是普通的 callout。

在这里写：


## 选做 · 自定义颜色与图标

新种类会留在个人设置里，试完可以移除。

> [!exercise] 在设置里加一个种类 %%setting-has calloutTypes "id":"%% %%optional%%
> 打开「设置 > 编辑器」的 Callout 部分，加一个自己的种类（比如 `lab`），选颜色和图标。

> [!exercise] 用上自己的种类 %%re /^> \[!(?!note|tip|warning|question|example|quote|theorem|proof|definition|problem|exercise|solution|info|success|danger|failure|bug|abstract|summary|todo|important|hint|check|done|help|faq|caution|attention|fail|missing|error|cite|tldr|lemma|proposition|corollary|remark|formula|given)[^\]]+\]/m%% %%optional%%
> 在下面用你刚加的种类写一个 callout，看它的颜色和图标。

在这里写：

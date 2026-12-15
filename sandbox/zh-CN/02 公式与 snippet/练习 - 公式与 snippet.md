每道题标题旁边写着「待做」，照着做完会变成「✓ 完成」。题目下面就是答题的地方。状态栏右下角的「练习」按钮显示进度，点它跳到下一道还没做的。snippet 打错了就按 Cmd/Ctrl+Z 撤销重来。

> [!info] 先确认 snippet 开着
> 这一篇的大部分题要用内置 snippet。如果你在「设置 > 公式」里关掉了「公式 snippet」或「内置 snippet」，先打开。

## 写公式

> [!exercise] 手写行内公式 %%re /\$E\s*=\s*mc\^(2|\{2\})\$/%%
> 在下面一行末尾手写 `$E = mc^2$`。光标离开后它排成公式，移回去又显示源码。

质能方程：

> [!exercise] 手写块公式 %%re /^\$\$\s*\n?\s*F\s*=\s*ma\s*\n?\s*\$\$$/m%%
> 在下面的空行写一个独立成行的公式：上下两行各写 `$$`，中间写 `F = ma`。



> [!exercise] 命令补全 %%re /\\sqrt\{\s*2\s*\}/%%
> 把光标放进下面的公式，输入 `\sq`，从弹出的补全里选 `\sqrt`，在括号里写 2。

$x = $

## 基本 snippet

> [!exercise] mk：行内公式 %%re /\$\s*x\^(2|\{2\})\s*\$/%%
> 在下面一行末尾输入 `mk`，变成 `$□$` 并选中方框，接着写 `x^2`，按 Tab 跳出公式。

试一试：

> [!exercise] dm：块公式 %%re /^\$\$\s*\n\s*y\s*=\s*kx\s*\n\s*\$\$$/m%%
> 在下面的空行单独输入 `dm`，变成上下两行 `$$`，光标在中间。写 `y = kx`。



> [!exercise] sr 和 cb：平方和立方 %%re /a\^\{2\}\s*\+\s*b\^\{3\}/%%
> 在公式里 `a` 后面输入 `sr`，写 `+b`，再输入 `cb`。

$a$

> [!exercise] //：分式和 Tab %%re /\\frac\{\s*1\s*\}\{\s*2\s*\}/%% %%key next-stop%%
> 在公式里输入 `//`，变成 `\frac{}{}`。写分子 1，按 Tab 跳到分母，写 2，再按 Tab 跳出去。

$ $

> [!exercise] a/：前面的字母变成分子 %%re /\\frac\{\s*v\s*\}\{\s*t\s*\}/%%
> 在公式里的 `v` 后面直接输入 `/`，`v` 变成分子；写分母 `t`。

$v$

> [!exercise] Shift+Tab 回到上一个空 %%key previous-stop in 练习 - 公式与 snippet.md%%
> 在下面的公式里输入 `//`，写分子后按 Tab 到分母，再按 Shift+Tab 回到分子。

$ $

## 符号和字母

> [!exercise] 希腊字母 %%re /\\alpha[\s\S]*\\beta[\s\S]*\\theta/%%
> 在公式里依次输入 `@a`、空格、`@b`、空格、`@t`。

$ $

> [!exercise] 向量、帽子和点 %%has \vec{x}%% %%has \hat{n}%% %%has \dot{x}%%
> 在公式里输入 `xvec`、`nhat`、`xdot`（中间各空一格）。

$ $

> [!exercise] 根号 %%re /\\sqrt\{\s*x\s*\}/%%
> 在公式里输入 `sq`，在括号里写 `x`。

$ $

> [!exercise] 箭头和运算 %%has \to%% %%has \implies%% %%has \times%% %%has \infty%%
> 在公式里依次输入 `->`、`=>`、`xx`、`ooo`（中间各空一格）。

$ $

> [!exercise] 数集 %%has \mathbb{R}%% %%has \mathbb{N}%% %%has \mathbb{Z}%%
> 在公式里输入 `RR`、`NN`、`ZZ`。

$ $

## 带空位的 snippet

> [!exercise] 极限 %%re /\\lim_\{\s*x\s*\\to\s*0\s*\}/%%
> 在公式里输入 `lim`：出现 `\lim_{ n \to \infty }`，`n` 被选中。写 `x`，按 Tab，写 `0`，再按 Tab。

$ $

> [!exercise] 定积分 %%re /\\int_\{\s*0\s*\}\^\{\s*\\pi\s*\}\s*\\sin\s*x\s*\\,\s*dx/%%
> 在公式里输入 `dint`，依次填下限 0、上限 `\pi`（或输入 `pi`）、被积函数 `\sin x`、积分变量 x。

$ $

> [!exercise] 偏导 %%re /\\frac\{\s*\\partial\s*f\s*\}\{\s*\\partial\s*x\s*\}/%%
> 在公式里输入 `par` 再按 Tab，填 `f`，Tab，填 `x`。

$ $

## 环境和矩阵

> [!exercise] pmat 矩阵 %%re /\\begin\{pmatrix\}\s*1\s*&\s*2\s*\\\\\s*3\s*&\s*4\s*\\end\{pmatrix\}/%% %%key next-cell%% %%key next-row%%
> 在下面的块公式里输入 `pmat`。写 1，按 Tab 到下一格写 2，按回车换到下一行，写 3，Tab，写 4。

$$

$$

> [!exercise] 跳出环境 %%key leave-environment in 练习 - 公式与 snippet.md%%
> 在上一题的矩阵里，光标放在 4 后面，按 Shift+Enter 跳到 `\end{pmatrix}` 后面。

> [!exercise] 格子里先跳出括号 %%re /\\right\)\s*&\s*b/%%
> 把光标放在下面公式里 `a` 的后面，按 Tab：先跳出 `}`，再按一次跳出 `\right)`，第三次才插入 `&` 到下一格。在新的格子里写 `b`。

$$
\begin{align*}
y &= \left( \frac{x}{a} \right)
\end{align*}
$$

> [!exercise] 分段函数 %%re /\\begin\{cases\}[\s\S]*&[\s\S]*\\\\[\s\S]*\\end\{cases\}/%%
> 在下面的块公式里写 `|x| = `，再输入 `cases`，写两行：`x & x \geq 0`，回车，`-x & x < 0`。

$$

$$

> [!exercise] 对齐环境 %%re /\\begin\{aligned\}[\s\S]*&=[\s\S]*\\\\[\s\S]*&=[\s\S]*\\end\{aligned\}/%%
> 在下面的块公式里输入 `align`，内置 snippet 会把它展开成 `aligned` 环境。写两行推导，每行等号前加 `&`，用回车换行。

$$

$$

## 选中后包起来

> [!exercise] 划掉一项 %%re /\\cancel\{\s*m\s*\}/%%
> 在下面的公式里选中第二个 `m`，输入大写 `C`：它被 `\cancel{}` 包起来。

$\frac{m g}{m}$

> [!exercise] 下括号 %%re /\\underbrace\{\s*a\s*\+\s*b\s*\}_\{/%%
> 选中下面公式里的 `a+b`，输入大写 `U`，在下面写说明。

$a+b+c$

> [!exercise] 根号包起来 %%re /\\sqrt\{\s*x\^2\s*\+\s*y\^2\s*\}/%%
> 选中下面公式里的 `x^2+y^2`，输入大写 `S`。

$r = x^2+y^2$

## 补全用过的符号

> [!exercise] 补全笔记里用过的下标 %%re /\$[^$]*v_\{max\}[^$]*\$\s*$/m%%
> 这一题上面写过 $v_{max}$。在下面一行输入 `mk`，再输入 `v_`，从补全列表里选 `v_{max}`。

这一题用到了 $v_{max}$ 和 $\omega_n$。下一行写：

## 引用公式

$$
E_k = \tfrac{1}{2} m v^2 \label{eq:ex-kinetic}
$$

$$
E_p = m g h \tag{P} \label{eq:ex-potential}
$$

> [!exercise] 从补全里选标签 %%re /\\eqref\{eq:ex-potential\}/%%
> 在下面一行的末尾打 `\eq`，选 `\eqref`：会列出这篇笔记里的标签和编号，选中的那条旁边显示公式。选编号是 (P) 的那个。

高处的能量：

> [!exercise] 从编号看公式 %%event equation-preview%%
> 写好上面的引用后，把光标移出那一行，按住 Cmd（Ctrl）把鼠标停在编号上：会弹出小框显示那个公式。

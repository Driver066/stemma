> [!definition] 极限
> 设函数 $f$ 在 $a$ 附近有定义。若对任意 $\varepsilon > 0$，存在 $\delta > 0$，使得 $0 < |x - a| < \delta$ 时 $|f(x) - L| < \varepsilon$，则称 $\lim_{x \to a} f(x) = L$。

> [!theorem] 中值定理
> 若 $f$ 在 $[a, b]$ 上连续、在 $(a, b)$ 内可导，则存在 $\xi \in (a, b)$，使
> $$
> f'(\xi) = \frac{f(b) - f(a)}{b - a}
> $$

> [!proof]- 证明（点标题展开）
> 令 $g(x) = f(x) - \dfrac{f(b) - f(a)}{b - a}(x - a)$，则 $g(a) = g(b)$，对 $g$ 用罗尔定理即可。

> [!example]+ 例题（可以折叠）
> 求 $f(x) = x^2$ 在 $[0, 2]$ 上满足中值定理的 $\xi$。
>
> ---
>
> $f'(\xi) = 2\xi = \dfrac{4 - 0}{2 - 0} = 2$，所以 $\xi = 1$。

> [!tip] 嵌套
> 外层的提示。
> > [!warning] 里层的警告
> > 里层还可以放代码：
> > ```python
> > for i in range(3):
> >     print(i)
> > ```

> [!question] 在这里按回车试试
> ```python
> def f(x):
>     return x
> ```

> [!problem] 习题 1
> 证明 $\sqrt{2}$ 是无理数。

> [!solution]
> 假设 $\sqrt{2} = p/q$，$p, q$ 互素……

> [!quote] 牛顿
> 如果说我看得比别人更远些，那是因为我站在巨人的肩膀上。

> [!bug] 自己加的种类
> 在「设置 > 编辑器」的 Callout 部分加一个新种类，再回来把这里的 `bug` 换成它。

没有 `[!种类]` 的普通引用整段是灰色的，里面的公式也一样：

> 动量守恒：没有外力时 $\sum p$ 不变。
> $$
> m_1 v_1 + m_2 v_2 = m_1 v_1' + m_2 v_2'
> $$

在下面输入 `> [!` 试试补全：


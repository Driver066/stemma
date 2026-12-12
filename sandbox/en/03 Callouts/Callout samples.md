> [!definition] Limit
> Let $f$ be defined near $a$. If for every $\varepsilon > 0$ there is a $\delta > 0$ such that $|f(x) - L| < \varepsilon$ whenever $0 < |x - a| < \delta$, then $\lim_{x \to a} f(x) = L$.

> [!theorem] Mean value theorem
> If $f$ is continuous on $[a, b]$ and differentiable on $(a, b)$, there is a $\xi \in (a, b)$ with
> $$
> f'(\xi) = \frac{f(b) - f(a)}{b - a}
> $$

> [!proof]- Proof (click the title to open it)
> Let $g(x) = f(x) - \dfrac{f(b) - f(a)}{b - a}(x - a)$. Then $g(a) = g(b)$, and Rolle's theorem applied to $g$ gives the result.

> [!example]+ Example (can be folded)
> Find the $\xi$ of the mean value theorem for $f(x) = x^2$ on $[0, 2]$.
>
> ---
>
> $f'(\xi) = 2\xi = \dfrac{4 - 0}{2 - 0} = 2$, so $\xi = 1$.

> [!tip] Callouts in callouts
> The outer tip.
> > [!warning] An inner warning
> > Code goes inside too:
> > ```python
> > for i in range(3):
> >     print(i)
> > ```

> [!question] Press Enter in this code
> ```python
> def f(x):
>     return x
> ```

> [!problem] Problem 1
> Show that $\sqrt{2}$ is irrational.

> [!solution]
> Suppose $\sqrt{2} = p/q$ with $p$ and $q$ coprime…

> [!quote] Newton
> If I have seen further, it is by standing on the shoulders of giants.

> [!bug] A kind of your own
> Add a kind in the Callouts part of Settings > Editor, then come back and put it in place of `bug`.

A plain quote, without a `[!kind]`, is grey, and so are the formulas in it:

> Momentum is conserved: with no outside force, $\sum p$ stays the same.
> $$
> m_1 v_1 + m_2 v_2 = m_1 v_1' + m_2 v_2'
> $$

Type `> [!` below to see the suggestions:


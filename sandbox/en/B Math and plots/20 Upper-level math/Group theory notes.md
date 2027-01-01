> [!info] `\abs`, `\Z` and `\Aut` in red?
> They are commands of your own, which Stemma does not know by itself. Follow [[Exercises - Upper-level math#Optional · Your own math commands|the exercise on defining commands]] to paste their definitions into Settings > Math > Your own math commands, and they typeset. The sandbox does not change your settings for you.

## Groups

> [!definition] Order of a group
> The order $\abs{G}$ of a finite group $G$ is the number of its elements.

> [!theorem] Lagrange
> If $H$ is a subgroup of a finite group $G$, then $\abs{H}$ divides $\abs{G}$.

> [!proof]
> The left cosets $gH$ partition $G$, and each has $\abs{H}$ elements, so $\abs{G} = [G : H]\,\abs{H}$.

> [!corollary]
> The order of every element of $G$ divides $\abs{G}$. In $\Z/n$ every element $a$ has $n \cdot a = 0$.

> [!proof]
> The order of $g$ is the order of the subgroup $\langle g \rangle$. $\blacksquare$

## Automorphisms

$\Aut(\Z/n) \cong (\Z/n)^{\times}$, a group of order $\varphi(n)$, and $\Hom(\Z/m, \Z/n) \cong \Z/\gcd(m, n)$.

## Real and imaginary parts

$\operatorname{Re}(z + w) = \operatorname{Re}(z) + \operatorname{Re}(w) = \operatorname{Re}(w) + \operatorname{Re}(z)$

$\operatorname{Re}(2z) = 2\operatorname{Re}(z) = 3\operatorname{Re}(z)$

$\operatorname{ord}(g^{2}) + 1 = 1 + \operatorname{ord}(g^{2}) = \operatorname{ord}(g^{2}) + 1$

$\operatorname{ord}(g^{2}) + 1 = \operatorname{ord}(g) + 1 = 3$

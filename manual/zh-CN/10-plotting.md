# 画图

在笔记里写一个 ` ```plot ` 代码块就能画函数图像：每行一个式子，写法和笔记里的公式一样，只是不写 `$`。光标离开代码块时显示图；光标进去时上面是式子，下面是跟着变的图。callout、引用和列表里的 plot 块也会画。

````
```plot
y = \sin x
y = a \cos x
a = 1, \quad 0 \le a \le 3
x \in [-2\pi, 2\pi]
```
````

画出来是这样（手册里是静态的图，笔记里才有滑块）：

```plot
y = \sin x
y = a \cos x
a = 1, \quad 0 \le a \le 3
x \in [-2\pi, 2\pi]
```

## 能画什么

| 这样写 | 画出来的 |
| --- | --- |
| `y = x^{10} e^{-x}` | 函数图像；也可以写 `f(x) = …` |
| `x(t) = A e^{-\gamma t}\cos(\omega t)` | x 随 t 变化，横轴是 t |
| `x = y^2` | x 是 y 的函数 |
| `r = 1 + \cos\theta` | 极坐标曲线 |
| `(\cos 3t, \sin 2t)` | 参数曲线，参数是 t |
| `x^2 + y^2 = 4` | x、y 的方程（隐函数） |
| `\vec F = (-y, x)` | 向量场 |
| `P = (1, 2)` | 一个点，标上 P |
| `w = \frac{z - 1}{z + 1}` | 复函数的域着色图 |
| `w = z^2, \quad \text{grid}` | 复函数把网格变成什么 |
| `\ddot\theta = -\sin\theta` | 相图；也可以写 `\dot x = v` 和 `\dot v = -x` 两行 |
| `y > x^2`、`x^2 + y^2 \le 4` | 不等式表示的区域，涂上阴影 |
| `y = \begin{cases} x^2 & x < 0 \\ 2x & x \ge 0 \end{cases}` | 分段函数 |
| `y = x^2 + c, \quad c \in \{0, 1, 2\}` | 每个值画一条，一族曲线 |
| `y = f'(a)(x - a) + f(a)` | 块里有 `f(x) = …` 时：它在 a 处的切线 |
| `\int_0^2 x^2 \, dx` | 曲线下的面积，涂上阴影并给出数值 |
| `\color{red} y = x, \quad \text{dashed}` | 红色虚线 |

`%` 后面是注释。画不了的行，图下面用红字说是第几行、缺什么，其他行照样画。

## 范围

- `x \in [0, 50]` 或 `0 \le x \le 50` 定横轴范围；`y \in [-1, 1]` 定纵轴。不写纵轴范围时自动选，会避开冲到无穷的地方。
- 参数曲线和极坐标默认参数范围是 $[0, 2\pi]$，可以用 `t \in [0, 10]` 改。
- 只画一段：式子后面加逗号和范围，如 `y = \sqrt{x}, \quad 0 \le x \le 4`。
- 范围里写了 `\pi`，刻度就用 π/2、π 这样的数。

## 区域（不等式）

- x、y 的不等式会把成立的地方涂上阴影：`y > x^2`、`x^2 + y^2 \le 4`、`x \ge 1`。边界属于区域时（`\le`、`\ge`）画实线，不属于时（`<`、`>`）画虚线。
- 连写表示夹在中间的部分：`x^2 \le y \le 4`、`0 \le y \le \sin x`。
- 逗号后面可以再加条件：`x + y \le 4, \quad x + 3y \le 6, \quad x \ge 0, \quad y \ge 0` 是四个条件都成立的区域，比如线性规划的可行域。只画围成区域的那部分边界，区域的顶点也会作为灰点标出来（见下面的「曲线上的点」）。

## 分段函数

照笔记里的写法写，每段的条件写在 `&` 后面；`\text{if}` 可写可不写，最后一段可以写 `\text{otherwise}`（或 `\text{其他}`）：

````
```plot
y = \begin{cases} x^2 & x < 0 \\ 2x & \text{if } 0 \le x < 1 \\ 2 & \text{otherwise} \end{cases}
```
````

cases 可以分几行写，也可以套在 `\left\{ … \right.` 里。没有哪一段成立的地方没有值；段与段之间的跳跃留空，不连竖线。用 cases 定义的函数，比如 `f(x) = \begin{cases} … \end{cases}`，可以在其他行里调用。

## 曲线族、导数和面积

- 逗号后面写 `c \in \{0, 1, 2\}`，每个值各画一条，颜色相同：`y = x^2 + c, \quad c \in \{-1, 0, 1\}`。值里可以有滑块，比如 `\{1, a, 2a\}`。
- 块里定义的函数（比如 `f(x) = \sin x`）可以写导数 `f'`、`f''`：`y = f'(a)(x - a) + f(a)` 就是 a 处的切线，跟着 a 的滑块走。
- `\int_a^b f(x) \, dx` 把曲线和 x 轴之间从 a 到 b 的部分涂上阴影，图例里给出数值，比如 $\approx 2.6667$。上下限可以是滑块。

## 线的样式

- 行首写 `\color{red}`，或者整行写成 `{\color{red} …}`，就用这个颜色画：red、blue、green、orange、purple、teal、black、gray（也可以写中文：红、蓝、绿、橙、紫、青、黑、灰），或者 `\color{#ff8800}`。
- 逗号后面写 `\text{dashed}`（虚线）、`\text{dotted}`（点线）、`\text{thick}`（粗）或 `\text{thin}`（细），中文也行，如 `\text{虚线}`。可以写好几个：`y = x, \quad \text{dashed}, \text{thick}`。
- 点后面写 `\text{coordinates}`（或 `\text{坐标}`），标签旁边会写出它的坐标，点动时跟着变。
- 这些样式在 PDF 和 TikZ 里都保留。

## 复函数

`w = f(z)`，或者带 $i$、或在 `z \in \mathbb{C}` 这一行之后的 `f(z) = …`，是复函数：

- 域着色按 $f(z)$ 给每个点 $z$ 上色：色相是辐角，正实数是红色，转一圈依次是黄、绿、青、蓝、品红。接近 0 处暗，接近 ∞ 处亮，$|f(z)|$ 每翻一倍有一道淡淡的环。零点是一个暗点，周围一圈各种颜色；极点是一个亮点。颜色转几圈就是几阶。
- 后面加 `\text{grid}`，画的是 $f$ 把直线 $\operatorname{Re} z = c$（蓝）和 $\operatorname{Im} z = c$（红）变成什么。网格取正方形 $[-1, 1]^2$，或者 x、y 写的范围，如 `x \in [-1, 1]` 和 `y \in [-\pi, \pi]`。
- $\log$、$\arg$ 和 $z^{1/2}$ 这样的幂取主值分支，所以负实轴上的割线会显出来。

## 概率分布和数据

写法照概率统计课的习惯：$N(\mu, \sigma^2)$ 写方差，$\operatorname{Exp}(\lambda)$、$\operatorname{Gamma}(\alpha, \lambda)$ 写速率，$\operatorname{Geo}(p)$ 和 $\operatorname{NegBin}(k, p)$ 数到第 k 次成功为止的试验次数，$\operatorname{Hypergeometric}(N, M, n)$ 是从 N 个（其中 M 个有标记）里抽 n 个。

| 这样写 | 画出来的 |
| --- | --- |
| `X \sim N(0, 1)` | 密度曲线，图例给出均值和方差；只写 `N(0, 1)` 也行 |
| `X \sim \operatorname{Bin}(10, 0.3)` | 离散分布画成竖线加点 |
| `P(-1.96 \le Z \le 1.96)` | 涂出这块面积，图例写出概率 |
| `P(\|T\| > c) = 0.05` | 解出 c（求临界值），图例给出 c 的值 |
| `P(X < 2 \cup X > 6)` | 几段的并 |
| `D = \{2.1, 3.4, 3.9\}` 和 `\operatorname{hist}(D)` | 直方图 |
| `\operatorname{box}(D)` | 箱线图 |
| `S = \{(1, 2), (2, 2.9)\}` 和 `\operatorname{scatter}(S), \text{fit}` | 散点和最小二乘直线 |

```plot
T \sim t_{10}
P(|T| > c) = 0.05
```

- 能认的分布：`N`、`\mathcal{N}`、`t_{5}` 或 `t(5)`、`\chi^2_{4}`、`F_{3, 10}`、`\operatorname{Bin}`、`\operatorname{Ber}`、`\operatorname{Geo}`、`\operatorname{NegBin}`、`\operatorname{Hypergeometric}`、`\operatorname{Pois}`、`\operatorname{Unif}(a, b)`、`\operatorname{Uniform}([a, b])`、`\operatorname{Uniform}(\{1, \ldots, 6\})`、`\operatorname{Exp}`、`\operatorname{Gamma}`、`\Gamma`、`\operatorname{Beta}`、`\operatorname{LogNormal}`、`\operatorname{Weibull}`、`\operatorname{Cauchy}`、`\operatorname{Laplace}`。名字可以用 `\operatorname`、`\text`、`\mathrm` 包起来，也可以直接写字母；`X \sim P(4)` 是泊松，`X \sim E(2)` 是指数。
- 参数可以是滑块，也可以是曲线族：`X \sim N(\mu, 1), \quad \mu \in \{0, 1, 2\}`。参数不对（方差不是正数、概率不在 0 到 1 之间、次数不是整数）时用红字说明。
- 概率行里的变量名对上前面 `\sim` 的那个分布；块里只有一个没起名的分布（只写 `N(0, 1)`）时用它。等号后面写概率时解出唯一没给值的字母：连续分布取离 0 最近的解，离散分布取概率最接近的整数，图例写出它真实的概率。
- 直方图的组数默认按 Sturges 规则，后面加 `\text{bins} = 6`（或 `组数`）、`\text{width} = 0.5`（或 `组距`）自己定，加 `\text{density}`（或 `\text{密度}`）画成密度。块里有连续分布时自动用密度，方便和曲线比。图例给出 $n$、$\bar x$、$s$。
- 箱线图的须线到 1.5 倍四分位距内最远的点，再远的点单独画；四分位数按课上的「上下两半的中位数」算。和别的图在一起时画在横轴下面，只有箱线图时一个一行。
- 散点加 `\text{fit}`（或 `\text{回归}`）画出最小二乘直线，图例给出 $\hat y = b_0 + b_1 x$、$r$ 和 $R^2$。
- 鼠标停在密度曲线或竖线上时显示那一点的值。导出 Mathematica 时分布用 `PDF[NormalDistribution[…]]` 这类写法画，直方图用 `Histogram`，散点用 `ListPlot`。
- 按 Cmd/Ctrl+Shift+E 在笔记里算概率、计算器里查分布表，见[算出结果](07-formulas.md#算出结果)和[科学计算器](07-formulas.md#科学计算器)。

## 相图

给出变化率的行会在相平面里画出流：`\dot x = v` 和 `\dot v = -x - \gamma v` 画在 x、v 平面上，一行 `\ddot\theta = -\frac{g}{l}\sin\theta` 画在 θ、θ̇ 平面上。淡色箭头表示流的方向。块里的每个点（比如 `A = (1, 0)`）是一条轨迹的起点：从它往前、往后各跟一段时间，并画箭头表示方向。写了 `t \in [0, 40]` 就只往前跟这段时间，适合受迫振动；变化率里有 t 的系统不画箭头。

## 参数和滑块

- 写一行 `a = 1`，图下面就有 a 的滑块；拖动时图跟着变，松手后新值写回代码块。
- 滑块范围用 `0 \le a \le 5` 定，也可以写在同一行：`a = 1, \quad 0 \le a \le 5`。
- 按滑块右边的 ▶，参数在范围里自动变化，再按一次停下。
- 式子里有没给值的符号时，红字旁边有「给 k 加滑块」按钮。
- 坐标是滑块的点可以直接拖，比如 `A = (a, b)` 加上 `a = 1`、`b = 2` 两行：鼠标移到点上变成手形，拖动时滑块和图跟着变，松手后新值写回块里。`A = (a, f(a))` 只能沿着 f 的图像拖。点不会拖出滑块的范围。
- 笔记前面给过值的符号（比如 `$g = 9.8$`）直接用那个值，不加滑块；用到的值列在图下面。哪些值算数跟着「设置 > 公式 > 核对 > 取值范围」：默认只看代码块所在的这一节，也可以选整个文件。块里自己写的值优先。

## 看图

- 拖动平移；触控板捏合或按住 Cmd/Ctrl 滚动缩放。左上角的 ⟲ 回到块里写的范围。平移缩放不改笔记。
- 鼠标在图上时，右下角显示那一点的坐标。
- 双击图或点右上角的「编辑」，光标进到代码块里。

## 曲线上的点

- 鼠标靠近一条线就会吸附上去：线上出现一个点，旁边标出坐标（参数曲线和极坐标还标出 t 或 θ）。
- 这条线上值得注意的点用灰点标出来：零点、极大值和极小值、和坐标轴的交点（截距）、和其他线的交点。鼠标靠近灰点会吸附过去，并说明是哪一种，比如「交点」。参数曲线也标最高点和最低点（比如抛体轨迹的最高点）；x、y 的方程标出和坐标轴、和其他线的交点。
- 对 $y = f(x)$ 这样的函数图像，能算的点会用 SymPy 给出精确值，比如 $\sin x = \cos x$ 的交点显示 $\left(\frac{\pi}{4}, \frac{\sqrt{2}}{2}\right)$，旁边附小数。这和符号计算一样需要装了 SymPy 的 Python。
- 单击可以把点留在图上；再点一下那个点就去掉。留下的特殊点在拖滑块时会跟着线走。标签上的 **+** 把它作为点写进块里，比如 `A = (\frac{\pi}{4}, \frac{\sqrt{2}}{2})`，之后打印和导出都会带上。
- 只在当前看得到的范围里找点：要找范围外的，先平移或缩放。

## 从公式画图

光标放在笔记里的公式上，选「画图」（Cmd/Ctrl+Opt/Alt+P，在「编辑」菜单、「Markdown > 公式」和公式的右键菜单里），公式下面会多出一个画它的 plot 块，只给块里和笔记前面都没给值的符号加滑块。光标不在公式里时插入一个空的 plot 块。不在笔记里时会提示画图只能在笔记里用。

## 导出

导出 PDF 时，plot 块印成图，下面列出画的式子、参数的值和取自笔记的值。

导出 LaTeX 时，plot 块可以变成图片（PNG，存在 `.tex` 旁边，叫 `文件名-plot-1.png` 等），也可以转成 TikZ 直接画在 LaTeX 里，数字和字母用文档的字体。在「设置 > LaTeX > 导出方案 > 函数图」里选。

### Mathematica

- 图右上角的 **Mathematica** 把这张图复制成 Wolfram 语言代码，可以直接粘贴到 Mathematica 笔记本里：每一行用 Mathematica 里对应的函数画（`Plot`、`ParametricPlot`、`PolarPlot`、`ContourPlot`、`RegionPlot`、`VectorPlot`、`StreamPlot`、`ComplexPlot`），再用 `Show` 按块里的范围合在一起，颜色和线型照旧。有滑块时外面套一层 `Manipulate`；块里定义的函数写成 `f[x_] := …`，所以 `f'[a]` 就是 Mathematica 的写法；相图的轨迹用 `NDSolve` 解。
- 「文件 > 导出为 Mathematica 笔记本」把整篇笔记写成旁边的 `.nb`：标题变成节，段落和列表变成文字，每个 plot 块变成一个可以直接运行的输入单元。标成 `wolfram`、`mathematica` 或 `wl` 的代码块也变成输入单元，其他代码按程序显示。公式保留 LaTeX 原样。
- Mathematica 里没有对应写法的行（比如复函数的网格图）留成注释。

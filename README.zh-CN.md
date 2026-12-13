<p align="center">
  <img src="build/icon.png" alt="" width="112">
</p>

<h1 align="center">Stemma</h1>

<p align="center">
  <b>写数学、物理、化学和编程作业的编辑器。</b><br>
  用 Markdown 和 LaTeX 写作业，边写边核对推导，写过的公式、结构式和函数随时一搜就到。
</p>

<p align="center">
  <a href="https://github.com/Driver066/stemma/releases/latest"><img alt="最新版本" src="https://img.shields.io/github/v/release/Driver066/stemma?label=download&color=2f7fe0"></a>
  <img alt="macOS（Apple 芯片）、Windows 和 Linux" src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey">
  <a href="LICENSE"><img alt="GPL-3.0 许可证" src="https://img.shields.io/github/license/Driver066/stemma"></a>
</p>

<p align="center">
  <a href="#下载">下载</a> ·
  <a href="#亮点">亮点</a> ·
  <a href="#能做什么">能做什么</a> ·
  <a href="#上手">上手</a> ·
  <a href="CHANGELOG.zh-CN.md">更新日志</a> ·
  <a href="README.md">English</a>
</p>

![一篇物理作业笔记，公式已排版，旁边是验算它的 Python 程序和运行输出](docs/images/zh-CN/overview.png)

Stemma 是一款免费的桌面应用，专为理工科作业而做。你像在 Obsidian 里一样用 Markdown 加 LaTeX 公式写笔记和作业，在同一份笔记里画分子和函数图，旁边就能运行 Python 和 C++。在此之上，Stemma 把你写过的东西变成可以复用、可以核对的东西：公式能搜索、能代入，推导的每一步能帮你核对，方程式能帮你配平，几周前写的函数也能马上找回来。

所有内容都是你电脑上的普通文件（`.md`、`.tex`、`.ipynb`、`.py`、`.cpp`、`.mol`、`.cdxml`），同一个文件夹随时可以用 Obsidian、VS Code、Jupyter 或 ChemDraw 打开。不用注册账号，也不上传任何东西。

## 亮点

<table>
  <tr>
    <td width="33%" valign="top">
      <a href="#帮你核对推导"><img src="docs/images/zh-CN/checking.gif" alt="推导里错的一步被标出、说明原因，改对后标记消失"></a><br>
      <b><a href="#帮你核对推导">帮你核对推导</a></b><br>
      每个 <code>=</code> 都会验算，量纲也查；错的一步标出来，并给出两边不等的取值。
    </td>
    <td width="33%" valign="top">
      <a href="#用写公式的方式画图"><img src="docs/images/zh-CN/plotting.gif" alt="沿正弦曲线拖动一个点，切线和曲线下的面积跟着变"></a><br>
      <b><a href="#用写公式的方式画图">用写公式的方式画图</a></b><br>
      滑块、可拖动的点、不等式区域、切线和面积，交点由 SymPy 给出精确值。
    </td>
    <td width="33%" valign="top">
      <a href="#能代入数值的公式库"><img src="docs/images/zh-CN/formulas.gif" alt="在公式库里找到射程公式，填入数值后算出结果"></a><br>
      <b><a href="#能代入数值的公式库">能代入数值的公式库</a></b><br>
      六百多条公式和定理，填上数值就算出结果，并写进笔记。
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <a href="#化学也写在同一份笔记里"><img src="docs/images/zh-CN/balance.gif" alt="没配平的反应式被标出，点一下配平"></a><br>
      <b><a href="#化学也写在同一份笔记里">化学也写在同一份笔记里</a></b><br>
      方程式配平、摩尔质量、结构式、反应机理和实验计算。
    </td>
    <td width="33%" valign="top">
      <a href="#符号计算从微积分到伽罗瓦群"><img src="docs/images/zh-CN/upper-math.png" alt="留数、洛朗级数和域着色图，旁边是交换图和 S3 的凯莱表"></a><br>
      <b><a href="#符号计算从微积分到伽罗瓦群">符号计算，一直到伽罗瓦群</a></b><br>
      积分、矩阵、级数、留数和凯莱表，精确结果就地写回。
    </td>
    <td width="33%" valign="top">
      <a href="#每篇笔记旁边的草稿栏"><img src="docs/images/zh-CN/calculator.gif" alt="在草稿栏的计算器里用物理常数计算，再把结果插进笔记"></a><br>
      <b><a href="#每篇笔记旁边的草稿栏">每篇笔记旁边的草稿栏</a></b><br>
      计算器、画图、结构式和代码草稿，不清空就一直留着。
    </td>
  </tr>
</table>

## 能做什么

- [数学和物理](#数学和物理)：[snippet](#公式打得和想得一样快)、[公式库和常数](#能代入数值的公式库)、[推导和量纲核对](#帮你核对推导)、[符号计算](#符号计算从微积分到伽罗瓦群)、[画图](#用写公式的方式画图)
- [化学](#化学)：[反应式](#化学也写在同一份笔记里)、[结构式](#结构式画出来还能转着看-3d)、[反应机理](#孤对电子和反应机理)、[实验计算](#化学作业直接算出来)
- [编程](#编程)：[运行代码](#笔记旁边直接跑代码)、[补全](#懂你代码的补全)、[notebook](#jupyter-notebook)、[你写的函数](#找回自己写过的函数)
- [写作和工作区](#写作和工作区)：[草稿栏](#每篇笔记旁边的草稿栏)、[PDF 和 LaTeX](#交一份干净的-pdf)、[Obsidian 库](#和-obsidian-库无缝衔接)、[其他](#还有)

## 数学和物理

### 公式打得和想得一样快

<img src="docs/images/zh-CN/snippets.gif" alt="输入 mk、K = 1/2、m v sr，变成排版好的公式 K = ½mv²" width="620">

- `$…$` 和 `$$…$$` 里的公式就地排版，光标移进去时显示源码，编辑时上方有实时预览。
- 和 Obsidian 的 LaTeX Suite 一样的 snippet：`mk` 开始一个公式，`1/` 变成分数，`sr` 变成平方，Tab 跳到下一处。可以从 LaTeX Suite 的 `data.json` 导入你自己的 snippet，也可以在设置里新写。
- 打 LaTeX 命令时有补全，列表里的命令直接排版显示；公式源码按结构上色，哪个括号配哪个一眼就能看出来。
- 在设置里写一次自己的命令，比如 `\newcommand{\R}{\mathbb{R}}`、`\DeclareMathOperator{\Hom}{Hom}`，所有笔记都能用。

### 能代入数值的公式库

![在公式侧栏里找到抛体射程公式，填入 v₀ = 20、θ = 0.785，算出 R = 40.77 m 并写进笔记](docs/images/zh-CN/formulas.gif)

- 六百多条公式和定理，覆盖微积分 1 到 3、线性代数与微分方程、数学分析、复分析、抽象代数、概率统计、大学物理（力学、热学、波动、电磁学）、中级和理论力学、电动力学、量子力学、数学物理方法、实验数据处理和化学，每条都有符号的含义、单位和其他写法。可以按名字、按公式本身搜索，中文名也能用拼音首字母搜。
- 点一下插入，再用 Tab 依次跳到各个符号，换成你自己的字母或数值。
- 除一个符号外都填上数值，Stemma 就算出剩下那个，顺便核对单位，并把计算过程写进笔记。
- 在自己的笔记里用 `> [!formula]` callout 标记一条公式，或用 `> [!theorem]` 标记一条定理，它就进了你的个人公式库。

![侧栏的「常数」页，旁边的笔记里插入了普朗克常数和光速，并用它们算出了光子的能量](docs/images/zh-CN/constants.png)

侧栏的**「常数」**页能查五十多个常用物理常数（CODATA 2022 推荐值，带单位和不确定度），按名字、符号或拼音首字母搜，点一下连同单位插进笔记，之后「算出结果」直接当已知值用。

### 帮你核对推导

![推导里有一步被标为错误，提示给出两边不相等的一组取值；把 sin θ 改成 sin 2θ 后标记消失](docs/images/zh-CN/checking.gif)

- 连等式里的每个 `=` 都会代入随机值，结合这道题前面给出的定义来核对。哪一步错了，或者只在取正值时才成立，都会标出来并给出反例。
- 给基本符号写上单位，比如 `[v] = \mathrm{m/s}`，每个等式和每个求和的量纲也会一起检查。
- 推导里写的导数（`\frac{d}{dt}`、`\frac{\partial L}{\partial \dot\theta}`）会先算出来再比较，带点的符号当作对时间的导数，所以拉格朗日力学也能逐步核对。
- 复数的推导在复数点上核对，Log 和 Arg 严格按主值比；log 或幂只差一个分支的选择时，只给提示，不标错。轮换写法的置换按置换核对。

### 符号计算：从微积分到伽罗瓦群

![矩阵的特征值和特征向量、逆矩阵、一个积分和一个泰勒展开，结果都写在各自的公式后面](docs/images/zh-CN/symbolic.png)

- 通过 SymPy 化简、展开、因式分解、求导、积分（包括定积分）、解方程、求极限和泰勒或洛朗级数，精确结果直接写回笔记，接在公式后面。
- 矩阵：行列式、逆矩阵、秩、转置、迹、行阶梯形、零空间和列空间、特征值和特征向量、对角化和特征多项式。前面写过 `A = \begin{pmatrix}…\end{pmatrix}` 的矩阵，后面可以直接用名字。
- 力学：从拉格朗日量写出运动方程和哈密顿量。
- 只有整数和分数时，「算出结果」给出精确分数，并且会用笔记前面写过的值。

![复变函数笔记里有留数、洛朗级数和默比乌斯变换的域着色图，旁边的群论笔记里有交换图和 S3 的凯莱表](docs/images/zh-CN/upper-math.png)

- 复分析：留数、在某点展开的洛朗级数，以及复函数的域着色图和网格映射图。
- 抽象代数：模 n 运算、用中国剩余定理解同余式组、有限域上的因式分解、极小多项式和伽罗瓦群，以及 $S_n$、$A_n$、$D_{2n}$、$Q_8$、$(\mathbb{Z}/n)^\times$ 等小群的凯莱表。
- `` ```tikzcd `` 块就地画交换图，导出 LaTeX 时写成 tikz-cd。

### 用写公式的方式画图

![沿正弦曲线拖动一个点，虚线切线和曲线下的阴影面积跟着变](docs/images/zh-CN/plotting.gif)

`` ```plot `` 代码块会把里面写的东西画出来，写法和平时写公式一样：函数图像、分段函数、参数曲线和极坐标曲线、x 和 y 的方程和不等式、向量场、相图、点，还有复函数。参数有滑块可以拖，拖定的值会写回笔记。

![一个可行域、一族抛物线和一条紫色直线，旁边是 sin x 和 cos x，交点精确标为 (π/4, √2/2)](docs/images/zh-CN/plot-features.png)

- **指针沿着线移动**就能读出线上的点，并标出零点、最高最低点和与其他线的交点。SymPy 给出精确值，比如 $(\frac{\pi}{4}, \frac{\sqrt 2}{2})$。单击把点留下，点 + 把它写进代码块。
- **拖动点**：坐标是滑块的点可以直接拖，依赖它的东西跟着变。
- 不等式画成**区域**，严格不等号的边画虚线；`c \in \{1, 2, 3\}` 画一**族**曲线；导数 `f'(x)`；`\int_a^b f(x)\,dx` 画出**面积**；还有 `\color{…}`、虚线、点线和粗线。
- **画图**（`⌥⌘P`，其他系统 `Ctrl+Alt+P`）把光标处的公式变成画图块，笔记里没给值的符号自动加滑块。
- 导出 PDF 时图会一起导出，导出 LaTeX 时写成 TikZ；图右上角的 **Mathematica** 按钮把图复制成 Wolfram 语言，「文件 > 导出为 Mathematica 笔记本」把整篇笔记写成 `.nb`。

## 化学

### 化学也写在同一份笔记里

![丙烷燃烧的反应式没有配平，被标出并列出两边各原子的个数，点「配平」后一下配好](docs/images/zh-CN/balance.gif)

- 用 mhchem 写反应式和带单位的量：`\ce{2H2 + O2 -> 2H2O}`、`\pu{9.0 g}`。打 `cee` 就能开始写，箭头、电荷、状态和结晶水也可以从格式栏里点。
- 原子或电荷不守恒的方程式会被标出来，写明两边各有几个，并能一键配平。
- 鼠标指向化学式，就能看到它的摩尔质量和各元素的质量分数。

![化学笔记旁边是侧栏里的元素周期表，打开的是铁](docs/images/zh-CN/chemistry.png)

侧栏和单独标签页里都有元素周期表：每个元素的原子量、电负性、电子排布、基态谱项和常见化合价，可以用中英文搜索；输入化学式还能直接算摩尔质量。

### 结构式：画出来，还能转着看 3D

![一篇关于阿司匹林合成的笔记，反应式和结构由 SMILES 和 molfile 画出，旁边开着结构式编辑器](docs/images/zh-CN/structures.png)

- 在笔记旁边用结构式编辑器 Ketcher 画结构和反应：键和楔形键、电荷和自由基、反应箭头和机理弯箭头、R/S 标记，还能用 ChemDraw 的快捷键。能打开和保存 `.ket`、`.mol`、`.rxn`、`.sdf`，以及 ChemDraw 的 `.cdxml` 和 `.cdx`。
- 用 `![[aspirin.mol]]` 把结构文件嵌进笔记，或者在 `` ```smiles `` 代码块里每行写一个 SMILES。两种都会画在笔记里，导出 PDF 时也一样。
- 任何分子都能看 3D：按键长、键角和力场算出形状，用鼠标转动。
- 从 ChemDraw 直接粘贴：结构存成 `.cdx` 文件并嵌进笔记。

### 孤对电子和反应机理

![结构式编辑器里画的 SN2 机理：氢氧根和溴上自动数出的孤对电子、部分电荷和两个弯箭头，旁边笔记里是同一张图](docs/images/zh-CN/chemistry-electrons.png)

- 打开「孤对电子」，每个原子按价电子、电荷、键和氢的个数自动显示它的孤对电子。也可以手动增减、拖到想要的位置，画成点或短线。
- 能加单电子、带圈电荷 ⊕ ⊖、部分电荷 δ+ δ−，以及 s、p 和 sp³ 轨道。
- 画反应机理的弯箭头：从孤对电子、键或原子拖到原子或键，一对电子或鱼钩单电子都行。分子移动时箭头粘在原子上跟着走，弯度可以拖动调整。
- 这些都存在 `.ket` 和 `.cdxml` 文件里，在 ChemDraw 里打开是 ChemDraw 自己的符号，也会画进笔记和导出的 PDF。

### 化学作业：直接算出来

![一份实验记录：试剂表按当量自动算好，ICE 表解出了醋酸溶液的 pH](docs/images/zh-CN/chemistry-calculations.png)

- 给一篇笔记打开有效数字，「算出结果」就按化学课的规则保留位数，对数和 pH 也一样。用 `\pm` 写的值会把不确定度传递下去。结果用克和升，不会变成千克。
- `` ```reagents `` 代码块就是实验记录里的试剂表：写上化学式、一种试剂的用量和各自的当量，摩尔质量、mmol、质量、体积和产率都会算好。
- `` ```ice `` 代码块精确求解平衡，列出 I、C、E 三行、x 和 pH。
- `` ```calibration `` 代码块给标准点拟合直线，读出未知样和它的不确定度，并画出图；`` ```tlc `` 代码块画出 TLC 板，算出每个斑点的 Rf。
- 公式库有普通化学 1 和 2、分析化学、物理化学的公式包。

## 编程

### 笔记旁边直接跑代码

![在编辑器里运行一个 Python 文件，输出显示在下方面板](docs/images/zh-CN/code.png)

- 按 Cmd/Ctrl+Enter 运行 Python、C、C++ 文件，或者笔记里的代码块。输出面板可以输入，报错能点到对应的行，同一个面板里还有终端。
- Python 和 C++ 的离线文档，下载一次之后不联网也能搜索。

### 懂你代码的补全

![输入 np.linsp 后提示 NumPy 的 linspace，列表旁边显示它的签名](docs/images/zh-CN/completion.png)

- 补全、函数签名、参数提示和悬停文档来自真正的语言服务器：Python 用 pyright（随应用附带），C 和 C++ 用 clangd，所以 NumPy 或你自己模块里的名字也会提示。按单词开头匹配，你选过的排在前面。
- notebook、笔记里的代码块（会认前面代码块里定义的东西）和代码草稿里也一样。不认识的名字会画下划线，F12 跳到定义，选中一个名字时自动加上它需要的 import。

### Jupyter notebook

![深色主题下的 Jupyter notebook，里面有一张 Matplotlib 图](docs/images/zh-CN/notebook.png)

Jupyter notebook 按单元格打开，在你自己的 Python 的内核里运行，快捷键和 Jupyter 一样，支持图片、表格、公式等输出，保存格式也和 Jupyter 一致。

### 找回自己写过的函数

![函数侧栏显示 projectile_range 的用法卡片，包括参数、返回值、公式和示例](docs/images/zh-CN/functions.png)

「函数」视图列出文件夹里所有的函数，Python 文件、notebook、C 和 C++ 都算，可以按名字、签名或文档里的字词搜索。Google、NumPy、reStructuredText、Doxygen 风格的文档注释会变成用法卡片，里面的公式也会排版。

## 写作和工作区

### 每篇笔记旁边的草稿栏

![草稿栏的计算器用物理常数算出石块落地的速度和地表的重力加速度，再把一个结果插进笔记](docs/images/zh-CN/calculator.gif)

右边的一栏（Mac 上 `⌥⌘\`，其他系统 `Ctrl+Alt+\`）放只用一会儿的草稿。重启后还在，直到你清空；每种草稿都能另存为文档，或者插进笔记。

- **计算器**：认识物理常数的科学计算器（`G M_earth / R_earth^2`），分角度和弧度，分数和 π 的倍数给出精确值，算式可以作为公式写进笔记。
- **画图草稿**：写画图块的几行，下面马上画出来。
- **结构式草稿**：结构式编辑器，随手画个分子看看。
- **代码草稿**：在内核里跑的 Python 单元格，或者一小段 Python、C、C++ 程序。
- **画板**：随手画草图的 Excalidraw 白板。

### 交一份干净的 PDF

![导出 PDF 对话框，左边是纸张、页边距和字体设置，右边是页面预览](docs/images/zh-CN/pdf-export.png)

- 按笔记的显示效果导出 PDF，可以设置纸张、页边距、字体、页眉页脚、分页和书签，旁边有实时的页面预览。
- 也可以按你设定的规则导出成 LaTeX（文档类、导言区、每种 callout 对应的环境），再用 latexmk 或 Tectonic 编译。`.tex` 文件可以直接编辑和编译，PDF 就在旁边，支持 SyncTeX 双向跳转。

### 和 Obsidian 库无缝衔接

![笔记里指向 projectile.py#projectile_range 的链接，悬停时显示这个函数的代码预览](docs/images/zh-CN/link-preview.png)

直接打开你现有的 Obsidian 库就行。`[[双链]]` 可以点击跳转、输入时有补全，笔记改名或移动时链接会跟着改；图片就地显示；callout、脚注、`==高亮==`、`%%注释%%`、标签和属性都能用。按住 Cmd（Ctrl）悬停在链接上，会预览它指向的内容：笔记、PDF 的某一页、结构式、notebook，或者代码文件里的一个函数或几行。常用插件的功能也带上了：大纲和反向链接、模板、边打字边对齐的表格、自定义 callout 类型，以及能找回已删除文件的文件历史。

### 还有

- 内置 Excalidraw 自由画图：`.excalidraw` 文件打开就是白板，嵌入笔记显示成图、导出 PDF 也带着；Obsidian 的 `.excalidraw.md` 画板照原格式打开和保存。
- 可以同时打开几个文件夹，每个一个窗口；「文件 > 最近打开」回到最近的文件夹。
- 面板可以随意拆分和排列，标签页有右键菜单，各种文件都有自己的图标；每篇笔记有四种编辑模式，从隐藏 Markdown 标记的实时预览到纯源码。
- 编辑器的右键菜单按点的位置给出合适的操作：格式、公式上的「算出结果」和符号计算、代码里名字的文档。
- 标签页里的网页浏览器，自带广告拦截，支持 Chrome 扩展，参考资料和课程网页可以开在笔记旁边。
- 浅色和深色主题，界面有简体中文和英文。

## 下载

| 系统 | 下载 |
| --- | --- |
| macOS（Apple 芯片） | [最新版本](https://github.com/Driver066/stemma/releases/latest) 里的 `Stemma-<版本>-arm64.dmg` |
| Windows | [最新版本](https://github.com/Driver066/stemma/releases/latest) 里的 `Stemma.Setup.<版本>.exe` |
| Linux（x64），大多数发行版 | [最新版本](https://github.com/Driver066/stemma/releases/latest) 里的 `Stemma-<版本>-x86_64.AppImage` |
| Linux（x64），Debian 和 Ubuntu | [最新版本](https://github.com/Driver066/stemma/releases/latest) 里的 `stemma_<版本>_amd64.deb` |

Stemma 暂时没有经过注册开发者签名，所以第一次打开时系统会先问一下：

- **macOS：** 把 Stemma 拖进“应用程序”再打开。系统提示无法验证这个应用时，打开 **系统设置 > 隐私与安全性**，往下找到关于 Stemma 的提示，点 **仍要打开**。也可以在终端里运行 `xattr -dr com.apple.quarantine /Applications/Stemma.app`。
- **Windows：** SmartScreen 提示“已保护你的电脑”时，点 **更多信息**，再点 **仍要运行**。

Linux 上不会弹提示，不过两种下载的打开方式不同：

- **AppImage：** 先用 `chmod +x Stemma-*.AppImage`（或在文件管理器的「属性 > 权限」里）允许它运行，再打开。它需要 FUSE 2：打不开的话运行 `sudo apt install libfuse2t64`（Ubuntu 22.04 和 Debian 12 上是 `libfuse2`）。
- **.deb：** `sudo apt install ./stemma_<版本>_amd64.deb` 安装，应用菜单里会出现 Stemma。更新时同样装新版本的 .deb。

Linux 版需要 glibc 2.35 或更新：Ubuntu 22.04、Debian 12、Fedora 36 及以后。

## 上手

1. **打开文件夹：** 「文件 > 打开文件夹」。任何放笔记的文件夹都可以，Obsidian 库也行。
2. **试试测试沙盒：** 「文件 > 打开测试沙盒」会打开一个样例文件夹，每个功能都有一篇简短的说明。离开时整个沙盒会被删掉，随便怎么试都行。
3. **看使用手册：** 「帮助 > Stemma 使用手册」（F1），或者状态栏最左边的按钮，里面讲了每个功能，也列出了快捷键。在 GitHub 上也能看：[manual/](manual/zh-CN/01-getting-started.md)。

写笔记、公式、公式库、画图和导出 PDF 都不需要别的东西。有些功能会用到你电脑上可能已经有的工具：

| 想要… | 需要 |
| --- | --- |
| 运行 Python 并有补全 | Python 3。在「设置 > 运行」里选用哪一个，conda 和虚拟环境都可以。 |
| 符号计算和精确的逐步核对 | [SymPy](https://www.sympy.org)：`python -m pip install sympy` |
| 运行 Jupyter notebook | `python -m pip install ipykernel` |
| 运行 C 和 C++ 并补全 | 编译器和 clangd。Mac 上运行 `xcode-select --install`；Windows 上装 [LLVM](https://llvm.org) 或 MinGW；Debian 或 Ubuntu 上运行 `sudo apt install build-essential clangd`。 |
| 编译 LaTeX | [Tectonic](https://tectonic-typesetting.github.io)，或者带 latexmk 的 TeX 发行版，比如 MacTeX、MiKTeX、TeX Live（Debian 或 Ubuntu 上：`sudo apt install latexmk texlive-latex-recommended texlive-xetex`） |

较新的 Linux 发行版不让 `pip install` 装进系统自带的 Python。可以用虚拟环境（在文件夹里运行 `python3 -m venv .venv`，「设置 > 运行」会列出它）、conda，或者发行版自己的包，比如 `sudo apt install python3-sympy python3-ipykernel`。

## 现状

Stemma 还很年轻，更新很快，各版本的改动见 [更新日志](CHANGELOG.zh-CN.md)。遇到问题或者想要什么功能，欢迎 [提 issue](https://github.com/Driver066/stemma/issues)。

## 参与开发

Stemma 用 Electron、React、CodeMirror 6 和 KaTeX 构建。怎么从源码运行、测试和打包，见 [CONTRIBUTING.md](CONTRIBUTING.md)（英文）。

## 许可证

Copyright © 2026 Xiaocheng Zhu.

Stemma 是自由软件：你可以按自由软件基金会发布的 [GNU 通用公共许可证](LICENSE)第 3 版，或（由你选择）任何更新的版本的条款再发布和修改它（GPL-3.0-or-later）。它不附带任何担保，详见许可证全文。

0.10.0 及更早的版本以 MIT 许可证发布，那些版本仍适用 MIT。改编自其他项目的部分列在 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。

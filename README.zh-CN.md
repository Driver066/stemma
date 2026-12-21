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
  <a href="#按学科看">按学科看</a> ·
  <a href="#上手">上手</a> ·
  <a href="CHANGELOG.zh-CN.md">更新日志</a> ·
  <a href="README.md">English</a>
</p>

![一篇物理作业笔记，公式已排版，旁边是验算它的 Python 程序和运行输出](docs/images/zh-CN/overview.png)

Stemma 是一款免费的桌面应用，专为理工科作业而做。你像在 Obsidian 里一样用 Markdown 加 LaTeX 公式写笔记和作业，在同一份笔记里画分子和函数图，旁边就能运行 Python、Java 和 C++。在此之上，Stemma 把你写过的东西变成可以复用、可以核对的东西：公式能搜索、能代入，推导的每一步能帮你核对，方程式能帮你配平，几周前写的函数也能马上找回来。

所有内容都是你电脑上的普通文件（`.md`、`.tex`、`.ipynb`、`.py`、`.java`、`.cpp`、`.mol`、`.cdxml`），同一个文件夹随时可以用 Obsidian、VS Code、Jupyter 或 ChemDraw 打开。不用注册账号，也不上传任何东西。

## 亮点

<table>
  <tr>
    <td width="33%" valign="top">
      <a href="docs/zh-CN/math.md#每一步都核对"><img src="docs/images/zh-CN/checking.gif" alt="推导里错的一步被标出、说明原因，改对后标记消失"></a><br>
      <b><a href="docs/zh-CN/math.md#每一步都核对">帮你核对推导</a></b><br>
      每个 <code>=</code> 都会验算，量纲也查；错的一步标出来，并给出两边不等的取值。
    </td>
    <td width="33%" valign="top">
      <a href="docs/zh-CN/math.md#画图"><img src="docs/images/zh-CN/plotting.gif" alt="沿正弦曲线拖动一个点，切线和曲线下的面积跟着变"></a><br>
      <b><a href="docs/zh-CN/math.md#画图">用写公式的方式画图</a></b><br>
      滑块、可拖动的点、不等式区域、切线和面积，交点由 SymPy 给出精确值。
    </td>
    <td width="33%" valign="top">
      <a href="docs/zh-CN/physics.md#公式库"><img src="docs/images/zh-CN/formulas.gif" alt="在公式库里找到射程公式，填入数值后算出结果"></a><br>
      <b><a href="docs/zh-CN/physics.md#公式库">能代入数值的公式库</a></b><br>
      六百多条公式和定理，填上数值就算出结果，并写进笔记。
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <a href="docs/zh-CN/chemistry.md"><img src="docs/images/zh-CN/balance.gif" alt="没配平的反应式被标出，点一下配平"></a><br>
      <b><a href="docs/zh-CN/chemistry.md">化学也写在同一份笔记里</a></b><br>
      方程式配平、摩尔质量、结构式、反应机理和实验计算。
    </td>
    <td width="33%" valign="top">
      <a href="docs/zh-CN/math.md#符号计算"><img src="docs/images/zh-CN/upper-math.png" alt="留数、洛朗级数和域着色图，旁边是交换图和 S3 的凯莱表"></a><br>
      <b><a href="docs/zh-CN/math.md#符号计算">符号计算，一直到伽罗瓦群</a></b><br>
      积分、矩阵、级数、留数和凯莱表，精确结果就地写回。
    </td>
    <td width="33%" valign="top">
      <a href="docs/zh-CN/writing.md#草稿栏和画板"><img src="docs/images/zh-CN/calculator.gif" alt="在草稿栏的计算器里用物理常数计算，再把结果插进笔记"></a><br>
      <b><a href="docs/zh-CN/writing.md#草稿栏和画板">每篇笔记旁边的草稿栏</a></b><br>
      计算器、画图、结构式和代码草稿，不清空就一直留着。
    </td>
  </tr>
</table>

## 按学科看

下面每一篇讲 Stemma 能为一个学科做什么，配了截图，下载之前就能看看合不合你的课。

### 如果你学数学

推导的每一步边写边核对，SymPy 算出的精确结果写在等号后面，公式像 LaTeX 一样编号和引用，画的图能拖。不止微积分：矩阵和特征向量、留数和洛朗级数、凯莱表、有限域和伽罗瓦群都能算，还有定理、证明、定义的 callout 和交换图。

**[数学专业的同学用 Stemma →](docs/zh-CN/math.md)**

### 如果你学物理

每个等式都查量纲，数值连同单位、有效数字和不确定度一起算出来，五十多个 CODATA 常数点一下就插进笔记，拉格朗日量一键变成运动方程和哈密顿量，相图、向量场和带滑块的轨迹直接画。公式包从大学物理一直到电动力学和量子力学。

**[物理专业的同学用 Stemma →](docs/zh-CN/physics.md)**

### 如果你学化学

用 mhchem 写反应式，一键配平；鼠标一指就看到摩尔质量；有元素周期表；用 ChemDraw 的快捷键画结构式和反应机理，孤对电子和弯箭头都有，存成 ChemDraw 文件。ICE 表、试剂表、标准曲线和 TLC 板在笔记里自动算好。

**[化学专业的同学用 Stemma →](docs/zh-CN/chemistry.md)**

### 如果你写代码

一个键在笔记旁边运行 Python、Java、C 和 C++；Jupyter notebook 按单元格打开，快捷键和 Jupyter 一样；补全和报错来自真正的语言服务器；文档离线也能查；你写过的每个函数都列出来，docstring 变成用法卡片。

**[用 Stemma 写代码 →](docs/zh-CN/programming.md)**

### 每篇笔记都有

不管学什么，笔记都能在表格格子里直接编辑、拖动块来移动，有专注模式和打字机滚动、正计时、倒计时和番茄钟，认拼音首字母的命令面板、跨文件搜索替换、链接预览、汇总所有检查结果的问题面板、草稿栏、Excalidraw 画板，PDF 能读、能批注、能导出（作业可以每题一页，并列出每题在第几页，方便交 Gradescope），PDF 工具箱能合并、拆分、重排、旋转页面，把手机拍的照片变成 PDF，标签页里还有浏览器。现有的 Obsidian 库直接打开。

**[写作和工作区 →](docs/zh-CN/writing.md)**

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
| 运行 Java notebook 和 JShell | JDK 17 及以上版本，使用内置 Java (JShell) 内核 |
| C 和 C++ 笔记本及交互式终端 | [单独安装 xeus-cpp](manual/zh-CN/12-notebooks.md) 和 jupyter-console。在「帮助 → 检查运行环境」查看安装命令。 |
| 运行 Python notebook | `python -m pip install ipykernel` |
| 运行 Java | 安装包含 `javac` 和 `java` 的 JDK，在「设置 > 运行」中选择课程版本。 |
| 运行 C 和 C++ 并补全 | 编译器和 clangd。Mac 上运行 `xcode-select --install`；Windows 上装 [LLVM](https://llvm.org) 或 MinGW；Debian 或 Ubuntu 上运行 `sudo apt install build-essential clangd`。 |
| 编译 LaTeX | [Tectonic](https://tectonic-typesetting.github.io)，或者带 latexmk 的 TeX 发行版，比如 MacTeX、MiKTeX、TeX Live（Debian 或 Ubuntu 上：`sudo apt install texlive-latex-extra texlive-xetex texlive-lang-chinese latexmk`） |

较新的 Linux 发行版不让 `pip install` 装进系统自带的 Python。可以用虚拟环境（在文件夹里运行 `python3 -m venv .venv`，「设置 > 运行」会列出它）、conda，或者发行版自己的包，比如 `sudo apt install python3-sympy python3-ipykernel`。

## 现状

Stemma 还很年轻，更新很快，各版本的改动见 [更新日志](CHANGELOG.zh-CN.md)。遇到问题或者想要什么功能，欢迎 [提 issue](https://github.com/Driver066/stemma/issues)。

## 参与开发

Stemma 用 Electron、React、CodeMirror 6 和 KaTeX 构建。怎么从源码运行、测试和打包，见 [CONTRIBUTING.md](CONTRIBUTING.md)（英文）。

## 许可证

Copyright © 2026 Xiaocheng Zhu.

Stemma 是自由软件：你可以按自由软件基金会发布的 [GNU 通用公共许可证](LICENSE)第 3 版，或（由你选择）任何更新的版本的条款再发布和修改它（GPL-3.0-or-later）。它不附带任何担保，详见许可证全文。

0.10.0 及更早的版本以 MIT 许可证发布，那些版本仍适用 MIT。改编自其他项目的部分列在 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。

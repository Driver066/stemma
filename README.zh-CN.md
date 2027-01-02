<p align="center">
  <img src="build/icon.png" alt="" width="112">
</p>

<h1 align="center">Stemma</h1>

<p align="center">
  <b>写理工科笔记、作业和实验报告。</b><br>
  用 Markdown 和 LaTeX 写推导，边写边核对。在笔记里做实验，把读数和结论一起交上去。
</p>

<p align="center">
  <a href="https://github.com/Driver066/stemma/releases/latest"><img alt="最新版本" src="https://img.shields.io/github/v/release/Driver066/stemma?label=download&color=2f7fe0"></a>
  <img alt="macOS（Apple 芯片）、Windows 和 Linux" src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey">
  <a href="LICENSE"><img alt="GPL-3.0 许可证" src="https://img.shields.io/github/license/Driver066/stemma"></a>
</p>

<p align="center">
  <a href="#下载">下载</a> ·
  <a href="#亮点">亮点</a> ·
  <a href="#主题">主题</a> ·
  <a href="#按学科看">按学科看</a> ·
  <a href="#上手">上手</a> ·
  <a href="CHANGELOG.zh-CN.md">更新日志</a> ·
  <a href="README.md">English</a>
</p>

**落在同一个地方的两颗球，为什么一前一后落地？** 在平地上以 8 m/s 的初速，分别按 30° 和 60° 抛出小球。把两次飞行记录在笔记里，对照着看。

![左边是抛体运动实验报告，右边是运动轨迹和两次发射的模拟读数](docs/images/zh-CN/overview.png)

两次射程都是 **5.650 m**。30° 的小球飞了 **0.815 s**，60° 的飞了 **1.412 s**。[自己做一次实验](docs/zh-CN/physics.md#同一落点两段飞行时间)，或[用 Python 验算](docs/zh-CN/programming.md#笔记旁边直接跑代码)。

Stemma 是一款免费开源的桌面编辑器。笔记、代码和 Notebook 都保存在本机的普通文件夹里。可以直接打开已有的 Obsidian 库，也可以从空文件夹开始。写本地文件无需注册 Stemma 账号。

## 亮点

公式库收录了 600 多条公式、定理和定义。查到[抛体射程公式](docs/zh-CN/physics.md#公式库)后，填入已知量，就能把计算过程写进笔记。想动手验证，还可以从 [19 个虚拟实验](manual/zh-CN/26-labs.md)里选一个。

| [核对推导](docs/zh-CN/math.md#核对推导) | [配平反应式](docs/zh-CN/chemistry.md#反应式和化学式) |
| --- | --- |
| ![查看有问题的等式和反例，改正推导](docs/images/zh-CN/checking.gif) | ![在笔记里一键配平化学方程式](docs/images/zh-CN/balance.gif) |
| 遇到算错或量纲不符的步骤，查看反例和提示。比如把 √(x²) 写成 x，取个负数试试，就知道少了什么条件。 | 用 mhchem 写反应式，核对原子数，一键填入配平系数。旁边还能画结构式和反应机理。 |

- **做实验。** 每次改一个条件，记录读数，也能恢复之前的装置。把模拟数据插入 Markdown 表格，换算单位，求均值和标准不确定度。[试试滴定](docs/zh-CN/chemistry.md#一滴之差)。
- **跑代码。** 在笔记旁运行 Python、Java、C 或 C++。用 Python、Java、C 和 C++ 核对样例输出，在 Jupyter Notebook 里查看哪些结果可能已经过时。[用样例核对作业](docs/zh-CN/programming.md#用样例核对作业)。
- **查资料、改稿。** 框选 PDF 识别文字和公式，剪藏网页并保留来源。按段调整顺序，也能从文件历史里只恢复一处修改。[从材料写到初稿](docs/zh-CN/writing.md#写作)。
- **交作业。** 导出 PDF 时让每道题另起一页，照着页码表在 Gradescope 选页。也能交带可编辑公式的 Word 文档或 LaTeX 源码。[选择交稿格式](docs/zh-CN/writing.md#交作业和报告)。

## 主题

| 描图纸 · 浅色 | 蓝晒 · 深色 |
| --- | --- |
| ![描图纸上的抛体运动报告，页边有刻度](docs/images/zh-CN/theme-blueprint-light.png) | ![同一篇报告换成深蓝底的蓝晒](docs/images/zh-CN/theme-blueprint-dark.png) |

点顶栏的调色盘，悬停或用方向键在自己的笔记上预览。按 **Enter** 应用，按 **Esc** 取消。在「设置 > 外观」里，浅色和深色可以各选一套主题。

[看全部 11 套主题的浅色与深色实拍](docs/zh-CN/writing.md#主题图集) · [看调色盘](docs/images/zh-CN/palette.png)

## 按学科看

| 图文导览 | 可以试试 |
| --- | --- |
| [数学](docs/zh-CN/math.md) | 找出漏掉的条件，用割线观察极限，拟合数据，画三维曲面交线。用 SymPy 算矩阵、求伽罗瓦群。 |
| [物理](docs/zh-CN/physics.md) | 查公式、代入数值、核对量纲、比较轨迹，从拉格朗日量推导运动方程。 |
| [化学](docs/zh-CN/chemistry.md) | 对比元素，从 SMILES 生成结构式，查看三维分子，凭颜色判断滴定终点。 |
| [编程](docs/zh-CN/programming.md) | 只重跑失败的样例，查看单元格耗时，找回自己写过的函数，离线查文档。 |
| [写作和工作区](docs/zh-CN/writing.md) | 用共享草稿画图、验算，按课程安排待办和计时，批注 PDF，整理交稿。 |

## 下载

从[最新版本](https://github.com/Driver066/stemma/releases/latest)选择对应的安装包。

| 系统 | 文件 |
| --- | --- |
| macOS（Apple 芯片） | `Stemma-<版本>-arm64.dmg` |
| Windows | `Stemma.Setup.<版本>.exe` |
| Linux x64 | `Stemma-<版本>-x86_64.AppImage` |
| Linux x64<br>Debian、Ubuntu | `stemma_<版本>_amd64.deb` |

<details>
<summary>安装和第一次打开</summary>

Stemma 的安装包目前还没有开发者签名。打开前请确认文件来自上面的发布页。

- **macOS** 把 Stemma 拖进「应用程序」再打开。如果系统提示无法验证，打开「系统设置 > 隐私与安全性」，找到 Stemma，点「仍要打开」。
- **Windows** 如果出现 SmartScreen 提示，点「更多信息」，再点「仍要运行」。
- **AppImage** 用 `chmod +x Stemma-*.AppImage` 赋予执行权限再打开。如果缺少 FUSE 2，Ubuntu 24.04 安装 `libfuse2t64`，Ubuntu 22.04 和 Debian 12 安装 `libfuse2`。
- **Debian 安装包** 把实际文件名代入 `sudo apt install ./stemma_<版本>_amd64.deb`。更新时用同样的命令安装新包。

Linux 版需要 glibc 2.35 或更高版本，可用 Ubuntu 22.04、Debian 12、Fedora 36 或更新的发行版。

</details>

## 上手

写笔记、画图、做虚拟实验和导出 PDF，装好 Stemma 就能用。

1. 选「文件 > 打开测试沙盒」，在「00 综合样例」的 12 篇分步讲解里挑一篇跟着做。上面的抛体实验在「C 化学与实验 > 33 运动、场与波」第一题。退出时会清除文件和历史，保留做题进度。要保留文件，先选「文件 > 把练习另存到…」。
2. 在[学习路线](manual/zh-CN/23-exercises.md)里按 A–F 六个主题选练习，或选「文件 > 打开文件夹…」开始写自己的笔记。按 **F1** 可以搜索[使用手册](manual/zh-CN/01-getting-started.md)。
3. 要跑代码、做符号计算或编译 TeX，先看「帮助 > 检查运行环境」。公式识别模型在「设置 > 公式」里单独检查。

<details>
<summary>按需要安装的工具</summary>

| 想做的事 | 需要安装的工具 |
| --- | --- |
| [运行程序](manual/zh-CN/11-running-code.md) | Python 用 Python 3，Java 用带 `javac` 和 `java` 的 JDK，C 和 C++ 用编译器，需要补全再装 clangd。在「设置 > 运行」中选择。 |
| [符号计算](manual/zh-CN/09-symbolic.md) | 在选用的 Python 环境里运行 `python -m pip install sympy`。基本数值核对无需安装。 |
| [运行 Notebook](manual/zh-CN/12-notebooks.md) | Python 用 `python -m pip install ipykernel jupyter_client`。Java 用内置 JShell 内核和 JDK 17 及以上版本。C 和 C++ 需要安装 xeus-cpp 并选中它的环境，交互式终端还需要 jupyter-console。 |
| [识别文字和公式](manual/zh-CN/03-math.md#识别图片里的文字和公式) | 识别中英文印刷体，在识别用的 Python 环境里安装 `rapidocr_onnxruntime`。安装包自带模型，装好后可离线使用。文字与公式混排用 Pix2Text，单个公式还可选 TexTeller 或 pix2tex。公式模型初次使用时可能需要下载权重。 |
| [编译 LaTeX](manual/zh-CN/14-latex.md) | 安装 [Tectonic](https://tectonic-typesetting.github.io) 或带 latexmk 的 TeX 发行版，如 MacTeX、MiKTeX、TeX Live。 |

如果 Linux 发行版限制向系统 Python 安装包，可以用 `python3 -m venv .venv` 新建虚拟环境，在「设置 > 运行」里选中后再安装。也可以用 conda 环境。

</details>

## 现状

各版本的改动见[更新日志](CHANGELOG.zh-CN.md)。遇到问题或想建议新功能，欢迎[提 issue](https://github.com/Driver066/stemma/issues)。

## 参与开发

Stemma 用 Electron、React、CodeMirror 6 和 KaTeX 构建。怎么从源码运行、测试和打包，见 [CONTRIBUTING.md](CONTRIBUTING.md)（英文）。

## 许可证

Copyright © 2026 Xiaocheng Zhu.

Stemma 是自由软件：你可以按自由软件基金会发布的 [GNU 通用公共许可证](LICENSE)第 3 版，或（由你选择）任何更新的版本的条款再发布和修改它（GPL-3.0-or-later）。它不附带任何担保，详见许可证全文。

可选的测试版字体 [Stemma Rill（微弧）和 Stemma Mono](src/renderer/public/stemma-fonts/LICENSE.txt) 单独授权，**禁止商用（NC）**。应用程序仍适用 GPL。

0.10.0 及更早的版本以 MIT 许可证发布，那些版本仍适用 MIT。改编自其他项目的部分列在 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。

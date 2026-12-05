# Stemma

[English](README.md) | **简体中文**

Stemma 是一款本地优先的编辑器，面向数学、物理和编程的日常作业。它的目标是让你以前写过的公式、推导和函数都能被快速找回并复用。

> **状态：** 早期开发中。从源码运行已经可以当作普通编辑器使用：打开文件夹，在侧栏里新建、重命名、移动和删除文件，并在可以自由拆分和排列的标签页里编辑。笔记的文件名显示为正文上方可以直接修改的标题，其他程序做的改动会自动出现。笔记有四种编辑模式，从实时预览（`**` 这类 Markdown 标记在光标靠近之前自动隐藏）到纯源码；标签栏上的按钮可以切换模式。设置分成通用、编辑器、外观、运行等几页，可以选默认模式、正文字号、正文宽度（适合阅读的一栏、铺满，或可用宽度的百分比）、是否显示行号和语言。用 `$...$` 或 `$$...$$` 写的公式由 KaTeX 就地渲染，写公式时 snippet 会自动展开：`mk` 开始一个公式，`sr` 变成 `^{2}`，`a/` 变成分数，按 Tab 在公式里跳到下一处，最后跳出公式。光标在行内公式里时，公式上方会显示排版结果；公式源码按命令、括号、上下标和数字分颜色。笔记里的代码块按语言高亮；按 Obsidian 写法写的 callout（`> [!tip]`）显示成带颜色的块，另外还有 `theorem`、`definition`、`proof` 等类型；`[!tip]-` 默认折叠，`[!tip]+` 可以折叠。callout 可以嵌套，里面的代码块和公式和别处一样好用：在代码块里回车，新的一行仍在 callout 里；正在编辑的公式会在下方显示排版结果。Python、C 和 C++ 文件、以及笔记里的 Python、C 和 C++ 代码块，点一下或按 Cmd/Ctrl+Enter 就能运行：编辑器下方的输出面板显示程序输出、可以给程序输入，错误信息能点击跳到对应行。检查按钮只找错误，不运行程序。同一个面板里还有终端：按 Ctrl+` 在当前文件夹打开你的 shell，颜色、需要输入的程序都和在终端应用里一样，可以同时开好几个。输入时会弹出补全：Python 和 C++ 文件由语言服务器分析，第三方库和你自己写的模块里的名字也能补（`np.lins` 会提示 `linspace`），输入函数调用时显示参数，鼠标停在名字上显示说明；Python 用内置的 pyright，C++ 用电脑上装好的 clangd（Mac 上随 Xcode 命令行工具安装）。没有语言服务器时，以及笔记里的代码块，补全内置函数、关键字和文件里出现的名字。公式里和 `.tex` 文件里，反斜杠后面补全 LaTeX 命令，`\frac` 这类命令会自动带上括号。可以在设置里按 LaTeX Suite 的写法写自己的 snippet（也支持函数），或者直接从 LaTeX Suite 的 `data.json` 导入，同时沿用它对自动分数、括号自动变大（括号里有 `\sum`、`\int`、`\frac` 时）、Tab 跳出和矩阵快捷键的开关；自己的 snippet 会替换同一个 trigger 的内置 snippet，内置 snippet 也可以整个关掉。设置页里列出了快捷键和正在使用的全部公式 snippet，并且可以从这台电脑上找到的 Python 和 C、C++ 编译器里选一个来用（包括 conda、pyenv 环境和文件夹里的虚拟环境），也可以自己填命令或路径。顶栏的搜索框可以按文件名、路径或文件里的文字查找，每个编辑器也有自己的查找替换栏。界面有英文和简体中文两种，默认跟随系统语言，也可以自己指定，切换后立即生效，不用重启。“计划中的功能”里列出的内容都还没有实现。

## 试用

「文件 > 打开测试沙盒」会打开一个放着样例的临时文件夹：每个功能一个文件夹，比如公式与 snippet、Callout、运行代码、LaTeX，每个文件夹里有一篇说明（试什么、怎么试）和可以直接动手的文件。沙盒有中文版和英文版，跟着界面语言走；离开沙盒、打开别的文件夹或退出应用时，它会连同里面的改动一起删除。样例在 [sandbox/](sandbox/README.md) 里。

## 为什么做

做 STEM 作业时，有两件事总在拖慢进度：

- 写作业时，要反复往前翻，找之前的某段推导或某条公式。
- 写程序时，要在很长的 notebook 或项目里找几周前写过的函数。

Stemma 把公式和函数当成可以搜索、插入和复用的对象，并且建立在你已有的普通文件之上。

## 计划中的功能

**写作**

- 以 Markdown 为主，公式边写边渲染（已完成），也可以切换到不渲染的源码模式（已完成）
- Obsidian LaTeX Suite 风格的 snippet（已完成：默认 snippet 集、自定义 snippet、从 LaTeX Suite 导入）
- Obsidian 写法的 callout，另有定理、定义、证明等类型，可以折叠和嵌套（已完成）；可以有自己的类型，带颜色和图标，直接读 Obsidian 的 Callout Manager 插件设置或在设置里添加，输入 `> [!` 时提示所有类型（已完成）
- 常用 Obsidian 插件的功能（已完成）：侧栏的大纲，以及列出反向链接、出链和未链接提及的“链接”视图（“视图 > 大纲”“视图 > 链接”）；“编辑 > 插入模板…”，从模板文件夹或内置的作业、课堂笔记模板插入，填好 `{{title}}`、`{{date}}`、`{{time}}`、`{{folder}}`，模板的属性并入笔记的属性；表格按 Tab 或回车时自动对齐各列，“Markdown > 表格”里可以增删、移动行列和设置列对齐，和 Advanced Tables 一样；“文件 > 文件历史…”，每次保存时留快照、保留 14 天，可以和现在的文件对比并恢复，已删除的文件也能找回；状态栏显示字数，中文按字计
- 能直接打开 Obsidian 库：笔记间的 `[[双链]]` 可以点击跳转、输入时补全，笔记改名或移动时链接跟着更新（已完成）；正文里显示嵌入图片，粘贴或拖入的图片存进附件文件夹（已完成）；图片和 PDF 在标签页里打开，PDF 可以搜索、可以和笔记并排（已完成）；按渲染效果把笔记导出为 PDF，在“文件 > 导出为 PDF”，对话框里可以调纸张、边距、字体、页眉页脚、分页和书签，旁边实时预览（已完成）；Obsidian 的其他语法：脚注（`[^1]` 和 `^[行内脚注]`）显示成编号，点击跳到脚注内容，`==高亮==`、`%%注释%%`、`#标签`、块 ID，以及 `<u>`、`<br>` 这类格式 HTML，导出 PDF 和 LaTeX 时也认（已完成）；用中文输入法打 `【【` 会自动变成 `[[`，打 `】】` 会像 `]]` 一样跳出链接（已完成）；按住 Cmd（Ctrl）把鼠标停在链接上，浮层预览链接指向的笔记、段落、图片或脚注，也可以在设置里改成鼠标停住就预览（已完成）
- 可配置的 Markdown 转 LaTeX，导出配置在设置界面里修改（已完成：“文件 > 导出为 LaTeX”把笔记写成旁边的 `.tex` 文件并在旁边打开，可以直接编译；导出方案可以设置文档类、导言区和引擎、每级标题对应的命令、块公式和代码块的写法、每种 callout 对应的环境；内置两个方案：英文 article，和用 ctex、XeLaTeX 的中文文章）
- 可以自由拆分和排列的并排面板，例如左边写 Markdown，右边显示生成的 LaTeX 或编译好的 PDF
- 完整的 `.tex` 编辑和编译，可以选择编译引擎（已完成：按 Cmd/Ctrl+Enter 用 latexmk 或 Tectonic 编译，PDF 在源码旁边打开，每次保存后跟着更新，错误和警告标在对应行上，并在下方面板列出；支持 `% !TeX root` 和 `% !TeX program`；按 Opt+Cmd+J（Ctrl+Alt+J）或编译按钮旁的按钮，在 PDF 里显示光标所在的行，在 PDF 上按住 Cmd/Ctrl 点击，打开它对应的源码行，用的是 SyncTeX）
- 格式辅助栏和语言菜单（已完成：笔记和 `.tex` 文件右侧有一条窄栏，放常用语法、公式、希腊字母、符号和矩阵的按钮，可在设置里关掉；菜单栏按当前文件多出 Python、C++、Markdown 或 LaTeX 菜单，里面有在终端运行、以命令运行、选择 Python 解释器、C++ 标准、格式化、常用代码、编译方式、文档模板和文档入口；点状态栏右下角的语言名也能打开同一个菜单）

**公式库**

- 可搜索的公式侧栏，每条公式有名称、别名、多种写法和每个符号的含义及单位（已完成：可按中英文名称或别名、拼音首字母或公式本身搜索；用 Cmd/Ctrl+Shift+M 打开）
- 内置微积分一到三、大学物理一二、中级动力学、数学分析一二、线性代数与常微分方程的公式包（已完成，见 [formulas/](formulas/README.md)）
- 点击插入，之后可以把任意符号替换成别的表达式或数值：每个符号都是 Tab 停靠点（已完成）
- 向量可选箭头或粗体写法（已完成）
- 在自己的笔记里用 `> [!formula] 名字` callout 标记公式，加入个人公式库（已完成）
- 数值验算和量纲检查：填入数值算出剩下的符号，检查两边单位是否一致；在笔记里用 Cmd/Ctrl+Shift+E 算出光标处的式子（已完成）

**编程**

- 列出一个文件或整个项目里的函数，支持 Python、Jupyter notebook、C 和 C++（已完成：侧栏的“函数”页按文件列出函数，可以按名字、签名或说明搜索，点一下跳到定义处，notebook 里会跳到对应的单元格）
- 由 docstring 和自己写的说明组成的用法卡片（由 docstring 和文档注释生成的卡片已完成：参数、返回值、异常和示例分开显示，公式会渲染，支持 Google、NumPy、reStructuredText 和 Doxygen 写法；自己写的说明还没做）
- 运行 Python 和 notebook，编译运行 C 和 C++（Python、C 和 C++ 文件及代码块已完成，C 程序自动链接数学库；Jupyter notebook 也已完成：`.ipynb` 按单元格打开，在“设置”里那个 Python 的 Jupyter 内核中运行（点右上角的内核名可以给这个 notebook 换成别的内核或 Python），快捷键和 Jupyter 一样，能显示表格、图片和公式等输出，支持 `input()`、中断和重启，保存格式和 Jupyter 一致；这个 Python 需要装 `ipykernel`）
- 借助语言服务器、能理解导入的库的输入补全（Python、C 和 C++ 文件已完成；笔记里的代码块用编辑器自己的补全）
- 离线文档面板（已完成：“视图 → 文档”或 Cmd/Ctrl+Shift+D。第一次用时按需下载与设置里 Python 版本对应的 Python 官方文档，以及 C、C++ 的 cppreference 离线版，也可以从自己下载的 zip 安装；之后不联网也能按名字搜索、看页面。已安装的 Python 包里的名字，比如 `numpy.linspace`，直接读它自己的 docstring，不用下载）

**浏览网页**

- 笔记旁边的标签页里就能上网：地址栏也能搜索，可以页内查找，笔记和 PDF 里的网页链接在这里打开（已完成：文件 > 新建浏览器标签页，Cmd/Ctrl+T）
- 内置广告和跟踪器拦截，规则来自 EasyList 和 EasyPrivacy（已完成；可在设置的“浏览器”页关掉）
- Chrome 扩展：从 Chrome 应用商店安装，或从文件夹、`.zip`、`.crx` 文件加载，按钮显示在工具栏（已完成；用 Chrome 新的 `declarativeNetRequest` 规则拦截的扩展，如 uBlock Origin Lite，在这里不起作用，但 uBlock Origin 的 Chromium 版可以）

## 原则

- **本地优先。** 所有功能都在你自己的电脑上运行。
- **普通文件。** 你的内容保存为 `.md`、`.tex`、`.ipynb`、`.py`、`.cpp` 文件，任何其他工具都能打开。公式库和函数索引只是叠加在这些文件之上的一层。

## 安装

最新版本在 [Releases](https://github.com/Driver066/stemma/releases) 下载：Windows 安装程序和 Apple 芯片 Mac 用的磁盘映像。各版本的改动见 [更新日志](CHANGELOG.zh-CN.md)。

每个 PR 也会打出 Windows 安装程序（`Stemma Setup <版本>.exe`）和 Apple 芯片 Mac 用的磁盘映像（`Stemma-<版本>-arm64.dmg`），在 CI 工作流那次运行的 **Artifacts** 里下载。这些安装包都没有经过注册开发者签名，所以第一次打开时系统会先问一下：

- **macOS：** 把 Stemma 拖进“应用程序”再打开。系统提示无法验证这个应用时，打开 **系统设置 > 隐私与安全性**，往下找到关于 Stemma 的提示，点 **仍要打开**。也可以在终端里运行：`xattr -dr com.apple.quarantine /Applications/Stemma.app`。
- **Windows：** SmartScreen 提示“已保护你的电脑”时，点 **更多信息**，再点 **仍要运行**。

运行和补全 Python 用的是电脑上已有的 Python。C 和 C++ 需要编译器，要补全库里的名字还需要 clangd（没有 `compile_commands.json` 或 `compile_flags.txt` 时，`.c` 文件按 C 语言和设置里的 C 编译选项来读）：Mac 上装 Xcode 命令行工具（`xcode-select --install`）就都有了，Windows 上可以装 LLVM 或 MinGW。

## 开发

需要 [Node.js](https://nodejs.org) 22 或更高版本。

```sh
npm install
npm run dev        # 启动应用，修改代码后自动刷新
```

其他命令：

| 命令 | 作用 |
| --- | --- |
| `npm run build` | 把应用构建到 `out/` |
| `npm start` | 运行构建好的应用 |
| `npm run typecheck` | 类型检查 |
| `npm test` | 运行单元测试 |
| `npm run test:e2e` | 先构建，再对真实应用运行端到端测试 |
| `npm run package` | 先构建，再把应用打包成适合本机系统的版本，放在 `release/` |

### 打包

`npm run package` 会在 `release/` 里打出适合当前系统的应用：Mac 上是 `release/mac-arm64/Stemma.app` 和一个磁盘映像，Windows 上是安装程序。它没有经过注册开发者签名，别人使用时要注意的地方见“安装”一节。

在 Mac 上，图标用的是 `build/icons/AppIcon.icon` 这个 Icon Composer 文件，macOS 26 及以后会以 Liquid Glass 样式显示。编译它需要完整的 Xcode 26 或更新版本，只有命令行工具不够。更早的 macOS 用 `build/icon.icns`。从源码运行时，程序坞显示的是 `build/icon.png` 里的普通图标。详见 [build/icons/README.md](build/icons/README.md)。

要对打包好的应用运行端到端测试，把 `STEMMA_APP` 设为它的可执行文件，例如 `STEMMA_APP=release/mac-arm64/Stemma.app/Contents/MacOS/Stemma npx playwright test`。

代码按 Electron 的进程划分：`src/main`（窗口、菜单、文件读写）、`src/preload`（暴露给页面的一小组接口）、`src/renderer`（界面）。`src/shared` 存放两边共用的类型。页面不会直接接触文件系统，主进程也只读写你打开的那个文件夹里的内容。

## 许可证

[MIT](LICENSE)。改编自其他项目的部分列在 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) 里。

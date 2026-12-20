Callout 的写法和 Obsidian 一样：引用的第一行写 `> [!种类] 标题`。

> [!note] 这是 note
> 内容写在后面的 `>` 行里。

## 试一试

1. 打开 [[callout 样例]]，看各种种类的颜色和图标。
2. 在空行输入 `> [!`，会弹出所有种类的补全，选一个回车。
3. `[!tip]-` 默认折叠，`[!tip]+` 默认展开。实时预览里点箭头切换，阅读模式里点标题行就行。查找命中折叠的内容时，callout 会自动展开。
4. callout 里可以再套 callout，嵌套的层次会叠着显示背景。
5. 在 callout 里的代码块中按回车，新行会自动补上 `>`；Tab 在 `>` 后面缩进。
6. 在 callout 里编辑块公式时，排版预览在公式下方。
7. callout 里空一行再写 `---`，是一条分隔线。

## 种类

除了 Obsidian 自带的 note、tip、warning、question、example、quote 等，Stemma 还加了适合理科笔记的 `theorem`、`lemma`、`proposition`、`corollary`、`definition`、`proof`、`remark`、`exercise`、`problem`、`solution`，以及公式库用的 `formula`（见 07 文件夹）。

在「设置 > 编辑器」的 Callout 部分可以自己加种类，选颜色和图标；如果库里有 Obsidian Callout Manager 插件的设置，也会读进来。

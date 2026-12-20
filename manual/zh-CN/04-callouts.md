# Callout

Callout 的写法和 Obsidian 一样：引用的第一行写 `> [!种类] 标题`，内容写在后面的 `>` 行里。

```
> [!tip] 小提示
> 这里是内容，可以有公式 $E = mc^2$、列表、代码和表格。
```

## 用法

- 在空行输入 `> [!` 会弹出所有种类的补全。
- `[!tip]-` 默认折叠，`[!tip]+` 默认展开。实时预览里点箭头切换，阅读模式里点标题行就行。查找命中折叠的内容时，callout 会自动展开。
- callout 里可以再套 callout。
- 在 callout 里的代码块中按回车，新行会自动补上 `>`。
- callout 里空一行再写 `---` 是一条分隔线。

## 种类

除了 Obsidian 自带的 note、abstract、info、todo、tip、success、question、warning、failure、danger、bug、example、quote，Stemma 还加了理科笔记用的：

| 种类 | 用途 |
| --- | --- |
| `theorem`、`lemma`、`proposition`、`corollary` | 定理一类 |
| `definition`、`proof`、`remark` | 定义、证明、注记 |
| `exercise`、`problem`、`solution` | 题目和解答 |
| `formula` | 标记自己的公式，见[公式库](07-formulas.md#自己的公式) |
| `given` | 推导的已知条件，见[核对推导](08-checking.md#已知和定义) |

`proof` callout 的最后一行右边会自动加上 ∎，和 LaTeX 的证明环境一样；已经以 `$\blacksquare$`、`$\square$`、`\qed` 或 ∎ 结尾的不再重复加。

定理、引理、命题、推论和定义也会收进[公式库](07-formulas.md#定理和定义)的「我的笔记」。

在「设置 > 编辑器」的 Callout 部分可以加自己的种类，选颜色和图标；库里有 Obsidian Callout Manager 插件的设置时也会读进来。

## 导出

导出 PDF 时 callout 印成带颜色的框；导出 LaTeX 时每种 callout 变成什么环境，可以在「设置 > LaTeX」的导出方案里设。

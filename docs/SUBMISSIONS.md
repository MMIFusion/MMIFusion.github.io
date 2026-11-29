# 公众号投稿台

从主导航进入[我要投稿](https://mmifusion.github.io/submission.html)。稿件和添加的图片保存在当前浏览器。交稿时下载完整投稿包，通过编辑微信 MMIFusion_ 发送。

## 写作与预览

- 首次进入会看到一篇论文解读模板，包含一句话总结、论文信息、论文摘要、核心创新、主要方法、实验结果和总结。替换标题、模板文字和模型图即可开始写稿。
- 桌面上的原稿框和预览区等宽、等高，各自可以滚动。手机在「编辑原稿」与「查看预览」间切换。原稿支持 Markdown，也可以切换到公众号 HTML，粘贴源码或从编辑器复制的富文本。
- 工具栏可插入一至四级标题。使用 `$F$` 输入行内公式，使用独占一行的 `$$` 包住多行 LaTeX。预览中的公式根据源码排版。预览标题旁可切换排版样式，随后点击相邻的「复制到公众号」。
- 原稿工具栏的「图片与公式」（窄屏显示「素材」）可管理图片和公式，也可直接把图片拖入或粘贴到正文。模型示例的输入缩略图来自 Alexander Toet 的 TNO 数据集，按 CC BY 4.0 使用，融合结果由本站提供。投稿时请保留实际图片的来源。[数据来源](https://doi.org/10.6084/m9.figshare.1008029.v2) · [许可](https://creativecommons.org/licenses/by/4.0/)

## 复制到微信

点「复制到公众号」，在微信图文正文区粘贴。一次复制整篇预览，包括标题、正文、插图和公式。公式以带源码的矢量排版进入富文本，正文图片随复制内容携带；已关联的微信素材地址优先使用。

在微信预览里核对不同屏幕上的图表和公式。如果微信清理了某个元素，可从公式素材复制单图，或从导出包补图。微信对跨屏宽度、图片原始宽度和矢量公式的深色显示有单独说明。[微信排版规范](https://developers.weixin.qq.com/doc/service/guide/product/plugin_spec.html#_1-4-width)

## 导出与投递

| 顶部操作 | 使用方式 |
| --- | --- |
| 完整投稿包 | 包含作者原稿、排版 HTML、Markdown、上传原图、公式和清单。发送给编辑，对方可在「打开稿件」中恢复。 |
| Markdown 版 | 下载 ZIP 后完整解压，在支持 Markdown 的编辑器中打开 article.md。插图使用相对路径，公式保留 LaTeX。含公式时，article-images.md 可在没有数学插件的阅读器中显示同一公式。 |
| HTML 版 | 下载 ZIP 后完整解压，在浏览器打开 article.html，正文、配图和公式可离线查看。 |
| 保存 PDF | 先看独立打印预览，图文就绪后点「打印 / 保存为 PDF」，在系统打印界面选择另存为 PDF。公式使用矢量排版。保存 PDF 或从投稿页直接打印，每页均预留左右 18 毫米、上 19 毫米、下 20 毫米。 |

部分网络图片禁止第三方读取。便携包导出遇到无法打包的配图时，可按提示替换为本地原图后再次导出。

## 维护与验证

静态界面位于 scripts/submission.py。交互、草稿、渲染和导出各自在 assets/submission*.js 中。Markdown、MathJax 和 JSZip 随站提供，公式和 ZIP 的组件按需加载。构建使用 scripts/build.py。

使用 scripts/test_submission_browser.cjs 在 Chrome 回归编辑、预览、粘贴和导出。scripts/test_submission_zip.cjs 验证投稿包结构与旧稿兼容。scripts/test_submission_pdf.cjs 使用 Chrome 和 Poppler，检查 A4 与 Letter 多页 PDF 的实际边距。

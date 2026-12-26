# 资源来源与计算约定

核对日期：2026-11-11。来源内容可能更新，请以各条目官方页面为准。本站条目是简要导航，未转载全文。站点信息架构参考 [LowLevelCV](https://lowlevelcv.com/) 的资源分类与日期导航；代码、页面布局及下载模板由本站独立实现。

## 官方日程

截至 2026 年 12 月 26 日，会议日历收录 21 场 2027 年 CCF A 类会议的 355 个已公布节点。逐会官方来源、分段会期、待公布事项与时区依据见[会议日历核对记录](CALENDAR.md)。

准确到时刻的截止在 ICS 中导出为 UTC。只给出日期的节点使用全天事件，结束日期取最后一天的次日。下载文件保留生成时的日程。

## 团队、招生与投稿方向

团队目录收录主编提供的 34 位研究者，以公开论文、作者项目和教师页补充研究资料。81 条招生及报考信息区分招募说明、方向咨询和已截止，独立招生条目直接链接校方原文。个人资料的核对入口见[团队目录维护说明](TEAMS.md)。社区成员名称、顺序与展示状态按主编要求维护。

- [闵超波](https://jszy.hhu.edu.cn/mcb/)、[张明亮](https://teacher.qlu.edu.cn/slx/zml/main.htm)、[万敏杰](https://jszy.njust.edu.cn/dzgd/wmj1/list.psp)分别提供多光谱融合、红外可见光融合、红外夜视方向的培养与申请信息。
- [杨超群](https://automation.seu.edu.cn/ycq/list.htm)、[肖晶](https://jszy.whu.edu.cn/xiaojing2/zh_CN/index.htm)、[王瀚](https://faculty-cn.tju.edu.cn/wang_han/zh_CN/index.htm)的教师页列有信息融合、遥感和多模态成像方向及申请说明。
- [李晋江](https://jsj.sdtbu.edu.cn/info/2183/3562.htm)和[富容国](https://jszy.njust.edu.cn/dzgd/frg/list.psp)的页面提供论文指导记录与研究方向，按方向咨询收录。每张卡片均附原文、核对日期和具体申请渠道。
- [马佳义官方主页](https://jiayi-ma.github.io/index.html)：武汉大学，图像匹配 / 配准、信息融合与视觉感知等研究方向。未据此推定当前招生名额。
- [刘日升 / VLOG 官方主页](https://rsliu.tech/)：大连理工大学，视觉、学习与优化。
- [刘日升的大连理工大学教师主页](https://faculty.dlut.edu.cn/rsliu/zh_CN/index/949563/list/index.htm)：明确欢迎博士后、博士、硕士及本科生科研助理，并注明长期有效。本站只转述公开招募性质，具体批次和名额由申请者向团队确认。
- [IEEE TIP 官方范围](https://signalprocessingsociety.org/publications-resources/ieee-transactions-image-processing/about-transactions-image-processing)及[作者说明](https://signalprocessingsociety.org/publications-resources/information-authors)：用作期刊范围与指南入口；CVPR、ICLR 范围来自上述征稿页。

“选刊思路”是本站基于研究问题的编辑建议，不是官方承诺，也不表示录用概率。团队按收录顺序展示，不排名。

期刊推荐现覆盖第七版正式目录全部 10 个学科，另保留领域补充期刊。早期先整理了 38 项，分类基于用户提供的第七版正式版 PDF；出版社、学会和会议官网用于范围及投稿入口核对。文件摘要、分类页码、关键版本差异和逐项官方入口记录在 [投稿目录核对说明](VENUES.md)。未收录的 Information Fusion 单列，不以 CCF 未收录推断期刊质量。

## 首页数据集

- [MSRS 原始项目](https://github.com/Linfeng-Tang/MSRS)
- [M3FD / TarDAL 原始项目](https://github.com/JinyuanLiu-CV/TarDAL)
- [RoadScene 原始项目](https://github.com/hanna-xu/RoadScene)

原数据资源目录已完整接入 [主站数据资源页](https://mmifusion.github.io/datasets.html)，保留团队作者、介绍、链接、下载说明和原图。初次导入记录及许可见 [数据目录说明](DATASETS.md)。本次整合未另行核验全部论文发表信息。

## 图像与融合评估

[Evaluation for Image Fusion](https://github.com/Linfeng-Tang/Evaluation-for-Image-Fusion)作为完整评估工具箱入口。网页实现使用 128 项单图、73 项三图协议。每个指标的公式、窗口、聚合方式与无定义条件列在评估页。[指标覆盖对照](METRIC-COVERAGE.md)列出 VIFB、MEFB、MFIFB、IBSI 纹理矩阵及自然图像质量模型。五尺度 MS-SSIM 采用两源分别比较后取均值，权重见 [Wang 等的原论文](https://www.cns.nyu.edu/pub/lcv/wang03b.pdf)，尺度边界采用 [TensorFlow 的五尺度约定](https://www.tensorflow.org/api_docs/python/tf/image/ssim_multiscale)。可用 [Wang 等人的 SSIM 项目页](https://ece.uwaterloo.ca/~z70wang/research/ssim/) 和 [LIVE 的 VIF 资料](https://live.ece.utexas.edu/research/Quality/VIF.htm) 查阅原始定义。

[PIQE](https://www.mathworks.com/help/images/ref/piqe.html) 评估单张图像的感知质量。[NLPD](https://github.com/Valerolaparra/NLPD) 与 [PSNR-HVS / HVS-M](https://ponomarenko.info/psnrhvsm.htm) 分别与两路源图比较，聚合方式见每项公式。[MEF-SSIM](https://ece.uwaterloo.ca/~z70wang/publications/TIP_MEF_SSIM.pdf) 面向同一场景的不同曝光图像。

单图的 TMQI-N 取原模型的自然度分项，细节见 [TMQI 作者项目](https://ece.uwaterloo.ca/~z70wang/research/tmqi/)。方向共离散指标 CQ-M 的参考图像和论文得分见 [IPOL 算法与复现实验](https://www.ipol.im/pub/art/2018/196/)。

灰度 FSIM 使用 Zhang 等提出的相位一致性和梯度相似度，分别对照两路源图再取平均。[FSIM 作者资料](https://www4.comp.polyu.edu.hk/~cslzhang/IQA/FSIM/FSIM.htm)

共生矩阵与游程特征采用四个方向合并后计算的二维协议，已用 IBSI 公布的数字体模逐层核对。[IBSI 特征定义](https://ibsi.readthedocs.io/en/latest/03_Image_features.html) · [参考矩阵](https://ibsi.readthedocs.io/en/latest/06_Digital_phantom_texture_matrices.html)

LABF、NABF 和互补边缘增益使用归一化 Sobel 梯度，对图像边界作镜像扩展。阈值和边缘权重与 Kumar 的实现一致。[Kumar 作者实现](https://www.mathworks.com/matlabcentral/fileexchange/43053-objective-fusion-performance-parameters-modified-fusion-artifacts-measure)

农场与行人样例的两路输入来自 Alexander Toet 的 [TNO Image Fusion Dataset v2](https://doi.org/10.6084/m9.figshare.1008029.v2)。行人对应 Kaptein_1123 场景，两张输入 PNG 与数据集的红外、可见光 BMP 逐像素一致；融合结果由站点维护者提供。内置融合样例可选择逐像素均值或最大值。来源文件、灰度约定和署名见[本站样例说明](../assets/metric-samples/README.md)。

- 8 位灰度：`floor(0.299 R + 0.587 G + 0.114 B + 0.5)`；透明度先与白底合成。
- EN：256 桶灰度直方图，以 2 为底，忽略零概率项。
- SD：总体标准差，分母 N。
- SF：分别计算横向、纵向有效相邻像素对的平方差均值，求和后开平方。无相邻像素的方向贡献为 0。
- 按原始解码尺寸计算；浏览器与 Pillow 解码及色彩管理可能产生细微差异。不要直接把演示结果与使用其他协议的论文数值混在一起。

解析测试：纯灰 EN / SD / SF 均为 0；2 × 2 黑白交错图 EN=1、SD=127.5、SF=255√2；256 级一行渐变 EN=8、SD=√5461.25、SF=1。指标增大不自动意味着融合质量提高。

## 下载模板

明度等阶按 [CIELAB 明度](https://cie.co.at/eilvterm/17-23-076)采样，近似色检索按 [OKLab](https://bottosson.github.io/posts/oklab/) 空间距离排序。白底曲线逐色检查相对白底的[非文本对比度](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)。相对背景的对比度不能保证多条曲线彼此可辨，建议同时设置线型或标记。

色板与双模态框架 SVG 为本站原创，采用 CC BY 4.0。绘图与评估 Python 代码采用 MIT License。绘图脚本的数值和框架图仅为演示，需替换成自己的方法与实验。原公众号文章和头像不因模板许可而改变其权属。


## 视觉改版资源（2026-11-11）

- 字体：[Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc)、[Space Grotesk](https://github.com/google/fonts/tree/main/ofl/spacegrotesk)，使用官方文件制作网页字形子集，保留各自 SIL Open Font License。字体随本站分发，访问网站时不请求第三方字体服务。
- 数据集样例图沿用原数据资源目录：MSRS 对应 `46ac6691890dd24b.png`，M3FD 对应 `d93037bdb9110e73.png`，RoadScene 对应 `56ef0c4862636198.png`。源索引为 `MMIFusion/Datasets/docs/data/datasets.json`，与各自原始项目 / 数据档案关联。第三方示例图不包含在本站原创代码许可内。
- 融合光轨、立体模块、论文主题封面与工具插画为本站代码绘制。它们是概念表达，不展示算法性能或实验结论。
- 论文专题与方向计数直接从现有公众号索引计算，不新增未经核实的论文录用或性能声明。

## 社区功能（2026-11-11）

- 文章与人气榜：合并用户提供的 `261028-多模态信息融合.xlsx`（微信文章导出，239 条，统计快照 2026-10-28）和 `壹伴-图文分析导出-多模态信息融合.xlsx`（Sheet1，25 条，统计快照 2026-11-12）。壹伴 A 列标题单元格内嵌文章链接，I/AC/AB/U 为阅读次数/点赞/在看/分享次数；旧表使用 B/F 标题及链接和 J/K/N/O 计数。新增 22 条、更新 2 条重复文章，用户确认第 22 行属于统计错误并排除。此次合并后共 261 篇，发布阅读、点赞、在看、转发，并按用户要求增加新表 AA 列中有值的 24 篇公众号收藏数；其余 237 篇为缺失。来源哈希及逐条统计日期见 JSON。完整工作簿、读者数、送达、涨粉等字段不提交公开仓库。
- 2026-11-30 追加同名壹伴导出，按标题超链接与存档匹配，新增 24 篇、刷新 16 篇。第 25 行缺少链接，经确认跳过。合并后 285 篇，最新文章发表于 2026-11-29。
- 网站访问次数：[不蒜子官方说明](https://busuanzi.ibruce.info/)提供 `busuanzi_value_site_pv`。接入脚本为 `https://busuanzi.ibruce.info/busuanzi/2.3/busuanzi.pure.mini.js`，不是公众号文章阅读量，也不是独立访客数；从接入起累计，受第三方服务可用性影响。
- 日期采用浏览器 `Intl.DateTimeFormat`、`Asia/Shanghai` 时区。投稿日历是本站原创的科研趣味日签，不引用传统黄历，不代表科学预测或真实截止时间。

### 投稿目录扩展（2026-11-12）

2026-11-12 曾由 38 项扩充为 183 项；按用户提供的 CCF 第七版正式 PDF 核对等级，按官方期刊、学会及会议资料整理领域。条目、范围边界、别名去重和自动读取限制见 [VENUES.md](VENUES.md)。医学、机器人、检索、交互和理论类推荐为条件性适配，具体要求写入各卡片。

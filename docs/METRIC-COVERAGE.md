# 图像与融合指标的收录范围

本次核对日期为 2026-12-09。网页接受一张图，或已配准的红外、可见光和融合图。所有输入按相同规则转换为 8 位灰度。下列对照按指标定义和输入条件整理；复现实验时还需核对窗口、边界、融合图与两路源图的聚合方式以及退化情形。

| 核对范围 | 网页对应内容与计算约定 |
| --- | --- |
| 可见光与红外融合 | VIFB 公布的 13 个名称均有站内对应项，包括 AG、EI、EN、SD、SF、MI、PSNR、RMSE、SSIM、Qabf、QCB、QCV。CE 单独复现 VIFB 的零概率处理，OCE 保留严格 KL 定义。[VIFB 表 3](https://openaccess.thecvf.com/content_CVPRW_2020/papers/w6/Zhang_VIFB_A_Visible_and_Infrared_Image_Fusion_Benchmark_CVPRW_2020_paper.pdf#page=3) · [作者 CE 实现](https://github.com/xingchenzhang/VIFB/blob/master/metrics/metricsCross_entropy.m) |
| CDDFuse 的红外与可见光实验 | EN、SD、SF、MI、SCD、VIF、Qabf、SSIM 共 8 项均可计算。作者的 VIFF 函数将两路像素域 VIF 相加，对应本站 VIF。作者代码使用自然对数 MI，本站 bit 值乘 ln 2 即可换算。作者 SSIM 两路求和，本站以两路均值计，比较时还需统一窗口。[实验入口](https://github.com/Zhaozixiang1228/MMIF-CDDFuse/blob/main/test_IVF.py) · [作者计算代码](https://github.com/Zhaozixiang1228/MMIF-CDDFuse/blob/main/utils/Evaluator.py) · [MI 单位](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.mutual_info_score.html) |
| Tang 融合评估工具的 17 个输出 | 结合入口的两个计算分支检查，17 个输出名称均有对应项。FMI_w 对应 FMI-WAVELET，另外两个特征版本分别是 FMI-DCT 和 FMI-PIXEL。普通 SSIM 对两路取均值，多尺度和特征版本仍须按条目核对参数及聚合方式。[MATLAB 计算入口](https://github.com/Linfeng-Tang/Evaluation-for-Image-Fusion/blob/main/Evaluation/analysis_Reference.m) |
| 多曝光与多聚焦 | 对照 MEFB、MFIFB 各 20 项清单，逐项映射信息、梯度、结构与感知分数。QP 使用 Zhao 相位一致性定义；MEF-SSIM 面向多曝光。VIF 采用四尺度像素域的双源求和，VIFp 展示双源均值，VIFF 使用 Han 等的融合模型。[MEFB](https://github.com/xingchenzhang/MEFB) · [MFIFB](https://github.com/xingchenzhang/MFIFB) |
| DenseFuse 与 NestFuse | DenseFuse 的式（8）和 NestFuse 的式（11）都对两路 SSIM 取算术平均（SSIMa）。DenseFuse 对 MS_SSIM 的引文 [28] 是 Ma 等的多曝光融合度量，站内对应 MEF-SSIM；通常的五尺度 MS-SSIM 使用另一套参考图和运算。NestFuse 对 VIF 的引文 [48] 是 Han 等的 VIFF。两文的 FMIdct 和 FMIw 分别归入 FMI-DCT 与 FMI-WAVELET。[DenseFuse 原文](https://arxiv.org/pdf/1804.08361#page=6) · [NestFuse 原文](https://arxiv.org/pdf/2007.00328#page=6) |
| U2Fusion 与 SEA 的红外/可见光对照实验 | U2Fusion 表 1 的四项为 CC、SSIM、PSNR、SCD。SEA 表 V–VII 涉及 15 个传统指标，各指标族在站内均有对应项；FMI、SSIM 等复算前要确定所用特征与聚合方式。SEA 的分割评价还需模型输出与分割真值，单靠 IR、VIS、F 三张图不能计算 mIoU。[U2Fusion 表 1](https://hanna-xu.github.io/files/TPAMI_U2Fusion.pdf#page=9) · [SEA 原文](https://arxiv.org/html/2410.06811v1#S6) |
| Fast-FMI 的边缘版本 | 作者 fmi.m 的缺省参数实际为 edge，FMI-EDGE 对三幅图分别取 Sobel 二值边缘，再比较 3×3 局部窗。文献中也写作 FMIedge，MEEAFusion 在 MSRS、TNO 和 RoadScene 的表 1–3 使用这一项。本站另外列出像素、水平梯度、DCT 和小波版本以匹配不同特征选择。相同的空白边缘窗会得到 1，解读分数时应检查原图是否含边缘。[Fast-FMI 参数分支](https://github.com/mhaghighat/fmi/blob/master/fmi.m#L54-L85) · [MEEAFusion 原文](https://www.mdpi.com/1424-8220/24/17/5860) |
| 经典融合评估 | 对照 Liu 等工具包中的互信息、相关信息熵、边缘保留、空间频率、相位、局部结构、视觉对比与小波方法。Q-M 是网页注明的两层 Haar 版本。QTE、Q-NAVA-2010、Q-ARIMOTO 分别给出熵、阶数与归一化定义。原作者工具里未完成的常零分支不作为独立评价项。[Liu 等工具包](https://github.com/zhengliu6699/imageFusionMetrics) · [Tang 等评估入口](https://github.com/Linfeng-Tang/Evaluation-for-Image-Fusion) |
| 单图纹理 | 核对 IBSI 的 GLCM（共生）、GLRLM（游程）、GLSZM（连通区面积）、GLDZM（连通区边距）、NGTDM（邻域灰调差）、NGLDM（邻域依赖）。采用全幅矩形、固定 16 级与二维邻域，各组指标均附公式和参数。连通区域按八邻域识别，边距按四邻域计算。各特征使用同一套样例做独立数值比对。[IBSI 定义](https://ibsi.readthedocs.io/en/latest/03_Image_features.html) · [标准矩阵](https://ibsi.readthedocs.io/en/latest/06_Digital_phantom_texture_matrices.html) |
| 无参考自然图像质量 | 使用公开模型及其灰度预处理。NIQE 比较局部统计与自然图像模型。灰度 BRISQUE 将两尺度特征送入 OpenCV 4.11 发布的 LIVE 回归模型，网页条目列有计算精度与退化图像的处理方式。对热红外或合成图，得分用于解释与自然图像统计的偏离，需结合融合任务及输入域理解。[NIQE 作者模型](https://github.com/utlive/niqe) · [OpenCV 4.11 BRISQUE](https://github.com/opencv/opencv_contrib/tree/4.11.0/modules/quality) |

NIQE 自然图像模型随计算模块提供，原作者声明见[模型文件开头](../assets/metrics-single-natural.js)。BRISQUE 使用本站保存的 LIVE 模型，训练参数来源及原作者引用要求见[模型说明](../assets/BRISQUE-NOTICE.txt)。

## 逐项核验记录

本次覆盖 128 项单图度量和 73 项双源对照。每个条目公开公式、参考文献或官方定义、参数与适用条件。部分条目基于已有变换另外定义统计量，例如以 DCT 频谱能量取熵，或在分块熵之间取平均。这些条目的来源标签写明本站口径，读者可以直接核对本页实际使用的定义。[指标目录](../metrics.html)

| 复核对象 | 可复核的证据 |
| --- | --- |
| 全部 201 项的公式与数值 | 两组 TNO 图像和七组人工样例共核对 1,809 个数值。农场最大值、行人均值、行人最大值分别核对 73 项融合指标和 4 项融合图统计，另计 231 个数值。12 组输入共 2,040 次对照，每个指标至少有一个有限参考值。检查覆盖两种实现的数值容差与无定义条件。[数值对照表](../scripts/fixtures/metric-results.json) · [检查程序](../scripts/test_metric_parity.py) |
| FMI-EDGE 外部对照 | 按公开验证程序选取 7 个 64×64 图块，以三路原输入重算 Sobel 边缘。21 张二值边缘图全部逐像素一致，7 个融合分数与公开的 Octave 参考值最大绝对差为 1.5×10⁻¹⁵ 以内（包括饱和、低对比和二值输入）。[对照程序及输入图块位置](https://github.com/VuVietAnh2309/fusion-metrics/blob/83c70ddeafe5dac2a3d9066aa253bb8c9f2f0ccc/verify/selftest.py) · [公开参考值](https://github.com/VuVietAnh2309/fusion-metrics/blob/83c70ddeafe5dac2a3d9066aa253bb8c9f2f0ccc/verify/reference_values.json) |
| IBSI 纹理特征 | 分别核对矩阵定义与特征公式；GLSZM、GLDZM、NGLDM、NGTDM 中的 47 项还对照了 IBSI 官方公开体模的二维分层参考值。全幅灰度图的分级、方向合并方式与体模的 ROI 输入可在条目中核对。[IBSI 体模](https://ibsi.readthedocs.io/en/latest/06_Digital_phantom_texture_matrices.html) · [数值测试](../scripts/test_metrics_matrix.cjs) |
| 自然图像模型与感知质量 | BRISQUE 对照 OpenCV 4.11 的三个实测参考结果，NIQE 检查公开模型、裁剪尺寸和常量区域。MEF-SSIM、FSIM、FMI 等使用对应的数值样例、恒等或边界测试。不同算法的模型、窗口和聚合方式分别注明。[BRISQUE](../scripts/test_metrics_brisque.cjs) · [NIQE](../scripts/test_metrics_natural.cjs) · [MEF-SSIM](../scripts/test_metrics_exposure.cjs) · [FSIM](../scripts/test_metrics_visual.cjs) · [FMI](../scripts/test_metrics_perceptual.cjs) |

另外使用 [scikit-image 官方指标库](https://scikit-image.org/docs/stable/api/skimage.metrics.html)、NumPy 和 SciPy 重新计算了 10 组输入，每组 29 项单图或汇总值以及 22 个分源值，共 510 次比较。新增核对灰度分布、分位数、梯度、相关系数、SCD、NMI、QMI 以及 VIF 和 VIFp。VIF 参照计算用完整二维卷积和中心化窗口，独立检查前端逐行卷积和下采样相位。新测试覆盖低纹理亮区、单侧无边缘和奇数尺寸的五尺度下采样。浏览器在降采样后的低方差窗口直接求方差与协方差，减少两个相近大数相减的损失。SSIM 使用原始分辨率、11 × 11 高斯窗、总体协方差及 255 的动态范围。两源分别计算 SSIM 后取均值；MI 按 bit 相加；PSNR 使用两源的合并均方误差。[独立比对脚本](../scripts/test_metric_library_reference.py)

双源对照展示 12 行，复用 11 对分量。VIF 对分量求和，VIFp 对同一对分量取均值。MI 求和，NMI、CC、SSIM、MS-SSIM、MAE、MSE 取均值。Qabf 按两源的梯度幅值总量加权，某路无梯度时该路无定义，另一端仍可贡献得分。RMSE 和 PSNR 由两路合并后的 MSE 换算。分源文件与原有 CSV 分开，固定样例与上传图像使用相同口径。

2026 年 12 月 9 日重核了常用融合指标的参考图顺序、窗口和求和或求均值的约定。当两张大图的直方图只差一个像素时，JS-D 与 VIFB 口径交叉熵 CE 改用计数直接计算，减少很小的差值在浮点相减时丢失。指标的定义、单位以及 CE 对非共有灰度的处理保持原样。[高精度回归算例](../scripts/test_metrics_fusion_extra.cjs)

CSV 中 `NA` 表示在当前图像或窗口下没有定义，`size-limit` 表示超过该算法的计算尺寸上限，`model-unavailable` 表示模型未加载。无穷大保留为 `Infinity` 或 `-Infinity`，其余数值保留原始精度。

独立实现的对照用于检出数值回归。与作者发布结果直接比对的项目另列证据。已有定义的双源平均、窗口边界、灰度量化和小图处理，均按条目给出的口径解释。

### 原文访问与替代核验

本轮按每项保存来源链接，按去除页内定位后的网址计，共有 93 个来源页面。81 个条目另逐个核对了 IBSI 文档的特征锚点。下表列出本轮无法经条目链接直接读到完整原文的指标，以及实际查到的材料。论文元数据只能确认题名与出处。

| 指标 | 本轮能直接复核的材料 |
| --- | --- |
| SCD、VIFF | SCD 核对两路差分及相关项的顺序。VIFF 核对 Han 署名 MATLAB 源码的四尺度权重与两源增益选择规则。[CDDFuse 代码](https://github.com/Zhaozixiang1228/MMIF-CDDFuse/blob/main/utils/Evaluator.py#L75-L86) · [Han 的 VIFF 源码副本](https://github.com/thfylsty/Objective-evaluation-for-image-fusion/blob/main/VIFF_Public.m) |
| Qabf、Qw、QS、QE、QMI、QY、QSF、Q-M、QCB、QCV | 核对 Liu 工具包的公开参考实现。Qabf 的方向折叠、Q-M 的两级 Haar、QCV 的预处理等按本站条目列明。读者可按工具包内的 Xydeas、Peilla、Hossny、Yang、Zheng、PWW、ChenBlum 与 Chen 文件查找。[融合指标工具包](https://github.com/zhengliu6699/imageFusionMetrics) |
| LBP-EN、BLUR-9、PIQE | 对照公开软件记录的基础方法。LBP-EN 使用八邻点编码并取熵；BLUR-9 有效窗与边界见条目；PIQE 另有恒定图与解析样例测试。[LBP](https://scikit-image.org/docs/stable/api/skimage.feature.html#skimage.feature.local_binary_pattern) · [重模糊度](https://scikit-image.org/docs/stable/api/skimage.measure.html#skimage.measure.blur_effect) · [PIQE](https://www.mathworks.com/help/images/ref/piqe.html) |
| IMMER | 已核对独立研究中的公式（6）与 DataEval 的实现说明。两者使用相同的 3×3 核与系数 √(π/2)/6，输出噪声标准差。本站取全部有效邻域，最少一个；色阶单位沿用 8 位灰度。[公式（6）](https://www2.cs.sfu.ca/~hamarneh/ecopy/cmig2018a.pdf#page=22) · [DataEval 参考算法](https://dataeval.readthedocs.io/en/latest-known-good/reference/autoapi/dataeval/core/noise_immerkaer.html) |
| AME、EMEE | Panetta 等的式（12）和式（9）分别给出对数 Michelson 对比度和熵加权增强度。本站按完整的 8×8 块计算。AME 只平均非平坦块，EMEE 取 α=1 并以 (M+1)/(m+1) 代替 M/m。以极值 10、30 的单块为例，AME 为 13.86294，平滑后的 EMEE 为 2.91990，未平滑原式为 3.29584。[作者全文](https://doi.org/10.1155/2014/937849) |
| EPI | Sattar 等的式（5）和（6）定义高通响应的中心化相关。本站以有效的 3×3 四邻域拉普拉斯核计算，分别对 IR、VIS 求相关后取均值。[原始研究](https://doi.org/10.1109/83.585239) · [含四邻域核与相关公式的公开研究](https://link.springer.com/article/10.1007/s44163-026-02265-1) |
| VOLL-F4 | 公开研究第 2.1.5 节第（12）项给出两个不同的求和上界，分别覆盖所有相距 1 和 2 像素的配对。本站沿水平方向计算，因此灰度为 c 的常量图在高度 H 时结果为 Hc²。[Vollath 的工作](https://doi.org/10.1111/j.1365-2818.1988.tb04620.x) · [F4 公式全文](https://e-archivo.uc3m.es/bitstreams/0978325f-5231-44dd-a610-c76e6181a16d/download#page=3) |
| OCE | 核对 Blum、Xue 与 Zhang 第 1 章第 25 页式（1.14）和（1.15）。以 256 级灰度直方图分别计算从两幅源图到融合图的 KL 散度，取算术平均。本站使用未平滑直方图，源概率为正而对应融合概率为零时输出 +∞。[原书第 1 章](https://doi.org/10.1201/9781420026986.ch1) · [夜视融合应用](https://doi.org/10.1109/ICIF.2005.1591895) |
| QILV | 研究组技术报告的在线直连有时超时，已对照报告原文中的局部方差公式和常数 C₄、C₅，同时核对独立样例。[Aja-Fernández 等技术报告](https://www.lpi.tel.uva.es/sites/default/files/qilv_techrep.pdf) |

### VIF 的三种口径

| 站内名称 | 计算方式 | 三张相同的有纹理图 | TNO 农场 / TNO 行人 |
| --- | --- | --- | --- |
| VIF | 分别以 IR、VIS 为参考求像素域 VIFp，再将两项相加 | 约 2 | 0.439992 / 0.576220 |
| VIFp | 相同两项取算术平均 | 约 1 | 0.219996 / 0.288110 |
| VIFF | Han 等的融合模型按局部信息与尺度权重汇总 | 由模型计算 | 见数值对照表中的 `viff` |

表中使用示例自带的融合图。VIF 的两个方向均以源图作参考。LIVE 的四个有效高斯窗口边长为 17、9、5、3，噪声方差为 2；最短边达到 41 像素才能容纳全部尺度。若源图信息分母为零，返回无定义。VIF 的和、均值或小波域版本应在论文中注明。[Tang 融合评测的求和行](https://github.com/Linfeng-Tang/Evaluation-for-Image-Fusion/blob/main/Evaluation/analysis_Reference.m#L29-L30) · [LIVE 像素域与小波域说明](https://live.ece.utexas.edu/research/Quality/VIF.htm) · [Han 等的融合指标](https://doi.org/10.1016/j.inffus.2011.08.002)

## 同义、可换算及常量

- 对称共生矩阵的差分均值等于不相似度（GLCM-DISS），聚类趋势等于和方差（GLCM-SVAR），和均值等于两倍联合均值（GLCM-JAVG）。共生矩阵能量可由角二阶矩 GLCM-ASM 开平方得到。
- GLDZM 与 GLSZM 采用同一组连通区。只依赖区域数或区域灰度的六项可直接查看 GLSZM 的 LOW、HIGH、GLNU、GLNUN、GLV、ZP；依赖边距的特征单独列出。
- NGLDM 允许边界上的不完整邻域，且包含中心像素。此约定下依赖计数百分比恒为 1。

## 其他输入或模型

彩色保真度需要保留色度。检测 mAP 或分割 mIoU 需要模型输出与标注。需要理想融合图或人类评分作参照的实验，还须另行提供参考数据。部分有监督感知模型依赖指定的权重和训练域，不能由现有灰度统计量推算。目录所列的纹理描述量、自然图像质量与融合对照分别回答不同的问题，实验比较应明确选择依据。

# 图像与融合指标的收录范围

核对日期为 2026-11-28。网页接受一张图，或已配准的红外、可见光和融合图。所有输入按相同规则转换为 8 位灰度。下列对照按指标定义和输入条件整理；复现实验时还需核对窗口、边界、融合图与两路源图的聚合方式以及退化情形。

| 核对范围 | 网页对应内容与计算约定 |
| --- | --- |
| 可见光与红外融合 | VIFB 公布的 13 个名称均有站内对应项，包括 AG、EI、EN、SD、SF、MI、PSNR、RMSE、SSIM、Qabf、QCB、QCV。其 CE 可按 OCE 查找；本站使用未平滑的分布，相应灰度在融合图缺失时可得到正无穷。[VIFB 作者目录](https://github.com/xingchenzhang/VIFB) |
| 多曝光与多聚焦 | 对照 MEFB、MFIFB 各 20 项清单，逐项映射信息、梯度、结构与感知分数。QP 使用 Zhao 相位一致性定义；MEF-SSIM 面向多曝光。遇到 VIF 名称时需区分本站 VIFp（像素域双源对照）和 VIFF（融合视觉信息保真度），具体论文采用的域与聚合方式可能不同。[MEFB](https://github.com/xingchenzhang/MEFB) · [MFIFB](https://github.com/xingchenzhang/MFIFB) |
| 经典融合评估 | 对照 Liu 等工具包中的互信息、相关信息熵、边缘保留、空间频率、相位、局部结构、视觉对比与小波方法。Q-M 是网页注明的两层 Haar 版本。QTE、Q-NAVA-2010、Q-ARIMOTO 分别给出熵、阶数与归一化定义。原作者工具里未完成的常零分支不作为独立评价项。[Liu 等工具包](https://github.com/zhengliu6699/imageFusionMetrics) · [Tang 等评估入口](https://github.com/Linfeng-Tang/Evaluation-for-Image-Fusion) |
| 单图纹理 | 核对 IBSI 的 GLCM（共生）、GLRLM（游程）、GLSZM（连通区面积）、GLDZM（连通区边距）、NGTDM（邻域灰调差）、NGLDM（邻域依赖）。采用全幅矩形、固定 16 级与二维邻域，各组指标均附公式和参数。连通区域按八邻域识别，边距按四邻域计算。各特征使用同一套样例做独立数值比对。[IBSI 定义](https://ibsi.readthedocs.io/en/latest/03_Image_features.html) · [标准矩阵](https://ibsi.readthedocs.io/en/latest/06_Digital_phantom_texture_matrices.html) |
| 无参考自然图像质量 | 使用公开模型及其灰度预处理。NIQE 比较局部统计与自然图像模型。灰度 BRISQUE 将两尺度特征送入 OpenCV 4.11 发布的 LIVE 回归模型，网页条目列有计算精度与退化图像的处理方式。对热红外或合成图，得分用于解释与自然图像统计的偏离，需结合融合任务及输入域理解。[NIQE 作者模型](https://github.com/utlive/niqe) · [OpenCV 4.11 BRISQUE](https://github.com/opencv/opencv_contrib/tree/4.11.0/modules/quality) |

NIQE 自然图像模型随计算模块提供，原作者声明见[模型文件开头](../assets/metrics-single-natural.js)。BRISQUE 使用本站保存的 LIVE 模型，训练参数来源及原作者引用要求见[模型说明](../assets/BRISQUE-NOTICE.txt)。

## 同义、可换算及常量

- 对称共生矩阵的差分均值等于不相似度（GLCM-DISS），聚类趋势等于和方差（GLCM-SVAR），和均值等于两倍联合均值（GLCM-JAVG）。共生矩阵能量可由角二阶矩 GLCM-ASM 开平方得到。
- GLDZM 与 GLSZM 采用同一组连通区。只依赖区域数或区域灰度的六项可直接查看 GLSZM 的 LOW、HIGH、GLNU、GLNUN、GLV、ZP；依赖边距的特征单独列出。
- NGLDM 允许边界上的不完整邻域，且包含中心像素。此约定下依赖计数百分比恒为 1。

## 其他输入或模型

彩色保真度需要保留色度。检测 mAP 或分割 mIoU 需要模型输出与标注。需要理想融合图或人类评分作参照的实验，还须另行提供参考数据。部分有监督感知模型依赖指定的权重和训练域，不能由现有灰度统计量推算。目录所列的纹理描述量、自然图像质量与融合对照分别回答不同的问题，实验比较应明确选择依据。

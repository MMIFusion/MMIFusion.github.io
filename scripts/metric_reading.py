"""Shortcuts and interpretation for the image-fusion workbench."""

# Prioritize the measures used across infrared/visible benchmarks; later rows
# offer alternatives for inspecting individual aspects of a fusion.
COMMON_METRICS = (
    ('MI', '互信息'), ('Qabf', '边缘保留'), ('VIF', '视觉保真'), ('SCD', '差分相关'),
    ('EN', '信息熵'), ('SD', '灰度反差'), ('SF', '空间频率'), ('AG', '平均梯度'),
    ('SSIM', '结构相似'), ('MS-SSIM', '多尺度结构'), ('CC', '灰度相关'), ('NABF', '融合伪影'),
    ('FMI-PIXEL', '像素特征互信息'), ('FMI-DCT', '余弦特征互信息'), ('FMI-WAVELET', '小波特征互信息'), ('VIFF', '融合视觉保真'),
    ('Qw', '显著性加权'), ('QY', '局部结构保留'), ('QCB', '显著对比度'), ('QCV', '区域视觉失真'),
    ('QP', '相位一致性'), ('QNCIE', '非线性信息熵'), ('CE', '交叉熵（VIFB）'), ('LABF', '融合边缘损失'),
    ('PSNR', '峰值信噪比'), ('MSE', '均方误差'), ('RMSE', '均方根误差'), ('FSIM', '特征相似'),
    ('NMI', '归一化互信息'), ('UIQI', '通用质量指数'), ('QS', '局部融合质量'), ('QE', '边缘融合质量'),
)

# Alternative names used by public infrared/visible benchmarks and their code.
BENCHMARK_NAMES = {
    'AG': ('Average gradient',), 'CE': ('Cross entropy', 'metricsCross_entropy'),
    'EI': ('Edge intensity',), 'EN': ('Entropy',), 'MI': ('Mutual information',),
    'SF': ('Spatial frequency',), 'SCD': ('Sum of the correlations of differences',),
    'Qabf': ('Q^{AB/F}', 'Q_AB/F', 'QAB/F'), 'NABF': ('N^{AB/F}', 'N_AB/F'),
    'QY': ('Yang_Qy',), 'FMI-WAVELET': ('FMI_w', 'FMIw', 'FMI_wavelet'),
    'FMI-DCT': ('FMI_dct', 'FMIdct'), 'FMI-EDGE': ('FMIedge', 'FMI_edge', 'Fast-FMI default'),
    'SSIM': ('SSIMa',), 'MEF-SSIM': ('DenseFuse MS_SSIM',),
    'VIF': ('CDDFuse VIFF',), 'VIFF': ('Han VIFF', 'Q_VIFF', 'NestFuse VIF'), 'OCE': ('Overall cross entropy',),
}

# Interpretation is conditional on what the metric measures. In particular,
# dispersion, sharpness and texture on their own are not rankings of overall quality.
LABELS = {
    'higher': '↑ 越大越好', 'lower': '↓ 越小越好', 'proxy': '↑ 通常看高值',
    'zero': '◎ 接近 0 更好', 'balanced': '◎ 越接近 2 越均衡', 'descriptive': '◇ 无固定优劣',
}
_RULES = (
    ('higher', '同一组输入下，数值越大，融合图与源图共享的统计信息通常越多。', 'MI NMI JOINT-MI CMI-IR CMI-VIS QMI QTE QNCIE Q-ARIMOTO Q-NAVA-2010 FMI-PIXEL FMI-GRAD FMI-EDGE FMI-DCT FMI-WAVELET'),
    ('higher', '数值越大，与源图的正向相关或一致性越强。跨模态解读需考虑源图之间的差异。', 'CC CCC EPI SPEARMAN KENDALL'),
    ('higher', '数值越大，两路差分所体现的互补信息通常保留得越充分。', 'SCD'),
    ('higher', '数值越大，按本项定义衡量的结构或视觉特征通常保留得越充分。', 'Qabf QS QE QC Qw QY QP Q-M CQ-M QCB'),
    ('higher', '数值越大，按本项参考图像与聚合规则衡量的相似性越高。', 'SSIM MS-SSIM UIQI HaarPSI QILV FSIM'),
    ('higher', '在多曝光输入上，数值越大通常表示曝光序列的局部结构保留得越好。', 'MEF-SSIM'),
    ('higher', '同一组源图下，数值越大表示保留的可感知信息通常越多。不同 VIF 版本的标度不同。', 'VIF VIFp VIFF'),
    ('higher', '数值越大，按本项衡量的像素或视觉加权误差越小。', 'PSNR PSNR-HVS PSNR-HVS-M PSNR-B'),
    ('higher', '数值越大，灰度分布的重叠或形状一致性越高。像素的空间布局需另行检查。', 'HIST-I HIST-COR'),
    ('higher', '数值越大，越接近模型所用自然照片的亮度和对比度统计。', 'TMQI-N'),
    ('lower', '数值越小，融合图与源图在本项误差或距离上的差异越小。', 'MAE MSE RMSE MAXAE MEDAE P95AE NRMSE VI NLPD'),
    ('lower', '数值越小，灰度分布越接近。该距离忽略像素的空间位置。', 'HELL JS-D W1 OCE HIST-KS HIST-CHI2'),
    ('lower', '数值越小，检测到的边缘损失、融合伪影或感知失真通常越少。', 'LABF NABF QCV'),
    ('lower', '数值越小，局部梯度相似度的波动越小。仍需检查整体的结构保留。', 'GMSD MS-GMSD'),
    ('lower', '在同一场景与分辨率下，数值越小，估计的模糊、噪声或分块伪影越轻。', 'BLUR-9 EDGE-WIDTH BEF-8 IMMER HH-MAD'),
    ('lower', '对训练或建模所针对的自然照片，较低的分数通常代表较好的感知质量。', 'NIQE BRISQUE PIQE'),
    ('zero', '越接近零，融合图的空间频率与参考频率越接近。正负号表示偏高或偏低。', 'QSF'),
    ('zero', '越接近零，平均亮度偏差越小。局部的正负偏差可能相互抵消。', 'BIAS'),
    ('balanced', '关心两路贡献是否均衡时，最均衡值为 2。贡献相等时仍需检查信息总量。', 'FS'),
    ('proxy', '同一场景中常用较高的值表示信息更丰富。噪声也能抬高灰度熵。', 'EN EN-8'),
    ('proxy', '同一场景中，较高值常表示亮度反差较强。极端亮点和过度增强也会抬高它。', 'SD RMS-8'),
    ('proxy', '同一场景中，较高值常表示细节或边缘响应较强。噪声和过度锐化同样会提高它。', 'SF AG EI TEN LAP-VAR SML BREN VOLL-F4'),
    ('descriptive', '描述这张图的亮度、分布或局部变化，应结合场景、传感器与任务解读。', 'MEAN MED IQR MAD SKEW KURT HIST-U DR CLIP MIC OTSU-ETA EME GCF AME EMEE TV LBP-EN COHER ORI-EN DCT-EN DCT-HF HAAR-FINE'),
    ('descriptive', '衡量两路在边缘保留上的独有贡献，应与总保留量和边缘损失结合解释。', 'Q-DELTA'),
    ('descriptive', '描述残差的取值多样性。判断误差大小时可同时查看 MAE 或 RMSE。', 'DIFF-EN'),
)
_BY_ID = {key: (kind, text) for kind, text, keys in _RULES for key in keys.split()}
_TEXTURE_PREFIXES = ('GLCM-', 'GLRLM-', 'GLSZM-', 'GLDZM-', 'NGLDM-', 'NGTDM-')


def interpretation(metric_id):
    if metric_id == 'CE':
        return 'lower', '↓ 基准取低值', 'VIFB 只累加共有灰度。直方图部分重叠时可能为负，完全不相交时也可能为 0。'
    if metric_id.startswith(_TEXTURE_PREFIXES):
        kind = 'descriptive'
        text = '衡量特定的纹理特征。在相同分辨率、量化和取样条件下比较其分布。'
    else:
        kind, text = _BY_ID[metric_id]
    return kind, LABELS[kind], text

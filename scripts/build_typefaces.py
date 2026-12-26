"""Build optional WOFF2 specimens from local open font sources. Not part of normal site builds."""
import hashlib
import json
import sys
from pathlib import Path
from urllib.parse import quote

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets/typefaces'
ZH = ['notoserifsc', 'notosanssc', 'lxgwwenkai', 'zcoolxiaowei', 'zcoolqingkehuangyou',
      'lxgwmarkergothic', 'xiaolai', 'handround']
EN = ['stixtwotext', 'inter', 'roboto', 'sourcesans3', 'sourceserif4', 'ebgaramond', 'lato', 'opensans',
      'jetbrainsmono', 'inconsolata', 'ibmplexsans', 'montserrat', 'merriweather', 'lora', 'firasans',
      'librebaskerville', 'crimsonpro', 'oswald',
      'cmuserif', 'cmusans', 'dejavusans', 'dejavuserif', 'tinos', 'arimo', 'carlito', 'caladea',
      'comicrelief', 'comicneue', 'patrickhand', 'balsamiqsans', 'kalam', 'caveat', 'architectsdaughter']
RELEASES = {
    'lxgwwenkai': 'https://github.com/lxgw/LxgwWenKai/releases/download/v1.530/',
    'xiaolai': 'https://github.com/lxgw/kose-font/releases/download/v3.126/',
    'handround': 'https://github.com/lxgw/yozai-font/releases/download/v0.868/',
}

# 常见图题和坐标轴单独成包。其他汉字按拼音分包，只有输入时才加载。
LABELS = """多模态图像融合红外与可见光源输入出标签预测结果真实值对比度温目标边缘纹理细节保留特征提取器空间通道
注意力机制多尺度卷积神经网络编码解重构损失函数低高频域分支层浅深差异模块变换结构框架示例整体流程上下文视场景
语义割检测分类背景监督训练测试数据集准确查全精召回率评价指标均平均方误置信参考文献实验分析最优次原始配准对齐
激活权系自适应增强消融曲线图表格统计方法本研究工作论文模型点云三维时间速度参数量大小横纵坐标轴数值像素视频
颜色轮廓图谱遥感医学磁共振电计算机断夜间白天行人车辆道路建筑树木猫狗亮暗噪声去质量图案展示说明中英文字体预览
中国科学技术大学信息工程院团队系统学习智能应用设计算法空间相关特性局部全局注意语音语言信号可视化配色差别率
联合双向跨通道堆叠拼接连接加乘最大池化标准正则约束引导共享特有反射照明动态适配轻基础主干金字塔时间推理
位置坐标热成不同场景图像处理特征图清晰强度矩阵距离数量大小通道窗口重要高低分辨趋势召回水平垂直第一二三四五六七八九十
甲乙丙丁示意质量视觉感知图例消融参数真伪精度比例阈自变量因变量散点柱状超迭代次数轮步长提升幅去除细粒化直方全连接层
数据增强流程节点路径压缩分布残差基础原理尺寸阶段像素级输入源跳跃输入深浅转换图像复原低照度去雾行驶检测器空白比较
你好世界天地永和春风日月山海研究者论文标题副注数字：，。！？、“”‘’（）《》【】—·"""
LATIN = (set(range(32, 127)) | set(range(160, 384)) | set(range(0x370, 0x400))
         | set(range(0x2000, 0x2070)) | set(range(0x2070, 0x20a0))
         | set(map(ord, '−≈≠≤≥∞→←↑↓↔∑√∂∫∇∆⋅∈∩∪∏∝⊕⊗℃℉')))


def digest(data):
    return hashlib.sha256(data).hexdigest()


def make_part(file, key, index, codes):
    options = subset.Options()
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    options.hinting = False
    with TTFont(file, recalcTimestamp=False) as font:
        builder = subset.Subsetter(options=options)
        builder.populate(unicodes=codes)
        builder.subset(font)
        if 'fvar' in font:
            axes = {a.axisTag: 400 if a.axisTag == 'wght' else a.defaultValue for a in font['fvar'].axes}
            instantiateVariableFont(font, axes, inplace=True)
        # 试排子集使用独立的内部名称。保留原字体版权信息、许可和真实来源。
        family = f'MMI Specimen {key} {index}'
        names = font['name']
        names.names = [n for n in names.names if n.nameID in (0, 5, 13, 14)]
        for id_, value in [(1, family), (2, 'Regular'), (3, family), (4, family), (6, family.replace(' ', ''))]:
            names.setName(value, id_, 3, 1, 0x409)
        if 'CFF ' in font:
            cff = font['CFF '].cff
            cff.fontNames[0] = family.replace(' ', '')
            cff.topDictIndex[0].FullName = cff.topDictIndex[0].FamilyName = family
        font.flavor = 'woff2'
        path = OUT / f'{key}-{index}.woff2'
        font.save(path)
    with TTFont(path) as check:
        assert codes <= set(check.getBestCmap()), path
    return digest(path.read_bytes())[:12]


def main(cache):
    OUT.mkdir(exist_ok=True)
    gb = b''.join(bytes([i, j]) for i in range(176, 248) for j in range(161, 255)).decode('gb2312', 'ignore')
    core = set(map(ord, ''.join(LABELS.split())))
    other = ''.join(c for c in gb if ord(c) not in core)
    step = 1100
    catalog = {'other': other, 'step': step, 'fonts': {}}
    sources = {}
    for key in ZH + EN:
        folder = cache / key
        file, = folder.glob('*.[ot]tf')
        license_name = 'LICENSE.txt' if key.startswith('dejavu') else 'OFL.txt'
        license_text = (folder / license_name).read_text()
        notice = 'Bitstream Vera Fonts Copyright' if key.startswith('dejavu') else 'SIL OPEN FONT LICENSE'
        assert notice in license_text, key
        (OUT / f'{key}-{license_name}').write_text('\n'.join(line.rstrip() for line in license_text.rstrip().splitlines()) + '\n')
        url = 'https://raw.githubusercontent.com/google/fonts/main/ofl/' + key + '/' + quote(file.name)
        if key in RELEASES:
            url = RELEASES[key] + file.name
        elif key in ('cmuserif', 'cmusans'):
            url = 'https://mirrors.ctan.org/fonts/cm-unicode.zip#cm-unicode/fonts/otf/' + file.name
        elif key.startswith('dejavu'):
            url = 'https://raw.githubusercontent.com/matplotlib/matplotlib/v3.10.7/lib/matplotlib/mpl-data/fonts/ttf/' + file.name
        elif key == 'notosanssc':
            url = url.replace('NotoSansSC.ttf', 'NotoSansSC%5Bwght%5D.ttf')
        sources[key] = {'url': url, 'sha256': digest(file.read_bytes())}
        with TTFont(file, lazy=True) as font:
            chars = set(font.getBestCmap())
        primary = (LATIN | core if key in ZH else LATIN) & chars
        assert set(range(32, 127)) <= primary
        parts = [primary]
        if key in ZH:
            assert set(map(ord, gb)) <= chars
            parts.extend(set(map(ord, other[i:i+step])) for i in range(0, len(other), step))
        hashes = [make_part(file, key, i, part) for i, part in enumerate(parts)]
        catalog['fonts'][key] = {'extra': ''.join(chr(c) for c in sorted(primary) if c > 126), 'versions': hashes}
        print(key, len(parts), 'parts', flush=True)
    (OUT / 'catalog.json').write_text(json.dumps(catalog, ensure_ascii=False, separators=(',', ':')) + '\n')
    (OUT / 'sources.json').write_text(json.dumps(sources, indent=2) + '\n')


if __name__ == '__main__':
    main(Path(sys.argv[1]))

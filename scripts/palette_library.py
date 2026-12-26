"""Original MMIFusion palettes and deterministic downloadable library.

Run --initialize once to expand the curated seeds; normal builds only read data.
Colors are sRGB HEX, not claimed to be official named-color standards.
"""
import colorsys
import csv
import io
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FAMILIES = [
    ('red','红色',5,.64), ('orange','橙色',27,.72),
    ('amber','琥珀',39,.74), ('yellow','黄色',50,.72),
    ('lime','黄绿',78,.55), ('green','绿色',138,.45),
    ('mint','薄荷',158,.43), ('teal','青绿',174,.48),
    ('cyan','青色',188,.55), ('sky','天蓝',201,.64),
    ('blue','蓝色',214,.59), ('indigo','靛蓝',238,.51),
    ('periwinkle','蓝紫',253,.51), ('purple','紫色',276,.45),
    ('magenta','洋红',309,.50), ('pink','粉色',336,.58),
    ('rose','玫瑰',350,.55), ('brown','棕色',29,.35),
    ('sand','沙色',43,.30), ('warm-gray','暖灰',30,.09),
    ('cool-gray','冷灰',215,.10), ('gray','中性灰',220,0),
]
BASIC_STYLES = [
    ('classic','经典',0,1,[.95,.81,.64,.45,.27]),
    ('mist','柔雾',-5,.58,[.965,.87,.75,.60,.42]),
    ('vivid','明亮',4,1.28,[.95,.83,.65,.47,.30]),
    ('vintage','复古',-9,.72,[.925,.78,.61,.43,.255]),
    ('deep','深邃',7,.90,[.90,.74,.56,.365,.19]),
    ('muted','灰调',2,.28,[.94,.82,.68,.51,.33]),
]
MEETING_STYLES = ['冷暖对照','柔和分组','重点强调','多组对比','模块流程','深色演示']
BASIC_USAGE = {
    '经典':(['量级热图','区域标注'],'按浅至深表达递增量级；浅色铺底，中间色填充，深色用于轮廓和重点。'),
    '柔雾':(['模块示意','浅色背景'],'适合大面积模块填充；浅色块之间增加留白或深色边框，避免投影时边界消失。'),
    '明亮':(['重点标注','结果强调'],'选择中间色突出关键结果；高纯度颜色控制面积，图中正文优先使用深色。'),
    '复古':(['学术海报','组会封面'],'适合低饱和的海报与章节页；用最浅色作底，最深色建立标题层级。'),
    '深邃':(['强调层级','区域标注'],'深色适合重点块、标题或细线；大面积深色填充时参考各色位的建议字色。'),
    '灰调':(['辅助信息','消融实验'],'适合背景方法、辅助区域与消融层级；关键方法可另外使用一组强调色。'),
}
MEETING_USAGE = {
    '冷暖对照':(['方法对比','双模态示意'],['冷端深色','冷端主色','过渡浅色','暖端浅色','暖端强调'],'前三色组织一侧信息，后两色组织另一侧；例如可见光与红外、基线与改进。','浅色背景'),
    '柔和分组':(['模块示意','组会封面'],['主模块','次模块','留白底色','辅助模块','强调模块'],'适合框架图的大色块与章节页；用深色描边或编号补充分组。','浅色背景'),
    '重点强调':(['结果强调','消融实验'],['正文辅助','基线方法','背景区域','次要结果','核心结果'],'前三色弱化背景信息，后两色突出结果；将核心方法固定使用最后一色。','浅色背景'),
    '多组对比':(['方法对比','多组实验'],['方法一','方法二','方法三','方法四','方法五'],'五种颜色用于不同方法或实验组；曲线配合线型、标记和图例，不依赖颜色单独区分。','浅色背景'),
    '模块流程':(['模块示意','双模态示意'],['输入分支','特征提取','融合模块','任务模块','输出结果'],'按流程给模块分配固定颜色；同类模块保持同色，箭头和文字使用统一深色。','浅色背景'),
    '深色演示':(['深色幻灯','组会封面'],['主曲线','辅助曲线','参考曲线','次要强调','核心强调'],'建议搭配 #111827 深色画布；这些颜色用于图形与强调，正文使用白色或浅灰。','深色背景'),
}

def hex_color(h,s,l):
    rgb=colorsys.hls_to_rgb((h%360)/360,l,max(0,min(.9,s)))
    return '#'+''.join(f'{round(v*255):02X}' for v in rgb)

def luminance(color):
    rgb=[int(color[i:i+2],16)/255 for i in (1,3,5)]
    linear=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb]
    return sum(v*w for v,w in zip(linear,(.2126,.7152,.0722)))

def color_detail(color,role):
    y=luminance(color)
    # Black and white are compared mathematically; this is not a color-vision guarantee.
    ink='#000000' if (y+.05)/.05 >= 1.05/(y+.05) else '#FFFFFF'
    contrast=(y+.05)/.05 if ink=='#000000' else 1.05/(y+.05)
    return {'hex':color,'rgb':[int(color[i:i+2],16) for i in (1,3,5)],'role':role,'textColor':ink,'textContrast':round(contrast,2)}

def meeting_colors(h,s,style):
    sat=max(.28,min(.60,s))
    params={
      '冷暖对照':[(h,.36,.24),(h,sat,.48),(h,.30,.78),(h+175,.42,.75),(h+175,.54,.48)],
      '柔和分组':[(h-28,.32,.43),(h,.28,.63),(h+25,.30,.82),(h+145,.36,.77),(h+175,.36,.52)],
      '重点强调':[(h,.06,.28),(h,.07,.50),(h,.08,.78),(h+7,sat,.62),(h+7,min(.78,sat+.16),.42)],
      '多组对比':[(h,.56,.42),(h+65,.50,.50),(h+135,.45,.38),(h+210,.50,.55),(h+280,.56,.46)],
      '模块流程':[(h,.50,.30),(h,.40,.55),(h+70,.40,.75),(h+150,.42,.65),(h+205,.48,.40)],
      '深色演示':[(h,.60,.70),(h+52,.52,.74),(h+125,.45,.68),(h+195,.57,.77),(h+275,.62,.72)],
    }
    chroma_factor=.35+min(.8,s*1.2)
    return [hex_color(hue,saturation*chroma_factor,lightness) for hue,saturation,lightness in params[style]]

def initialize():
    path=ROOT/'data/community.json';data=json.loads(path.read_text())
    if data.get('paletteLibrary'):
        raise SystemExit('Library already initialized. Edit community.json directly; existing customizations are preserved.')
    seeds={v['id']:v for v in data['basicPalettes']}
    basics=[]
    # Start with the full color wheel; a family filter then reveals its six styles.
    for style_id,style,shift,scale,levels in BASIC_STYLES:
        for key,name,h,s in FAMILIES:
            record=dict(seeds[key]) if style_id=='classic' and key in seeds else {
                'id':key if style_id=='classic' else key+'-'+style_id,
                'name':name+' · '+style,
                'note':'浅 → 深 · '+style+'渐阶',
                'colors':[hex_color(h+shift,s*scale,l) for l in levels],
            }
            uses,tips=BASIC_USAGE[style]
            record.update(family=name,style=style,uses=uses,tips=tips,background='浅色背景',roles=['极浅底色','浅色填充','中间主色','深色强调','极深轮廓'])
            basics.append(record)
    legacy=[('blue','冷暖对照'),('green','冷暖对照'),('purple','柔和分组'),('cyan','冷暖对照')]
    combos=[]
    for record,(family,style) in zip(data['palettes'],legacy):
        record=dict(record);name=next(f[1] for f in FAMILIES if f[0]==family)
        uses,roles,tips,bg=MEETING_USAGE[style]
        record.update(id=f'{family}-{MEETING_STYLES.index(style)+1}',family=name,style=style,uses=uses,roles=roles,tips=tips,background=bg)
        combos.append(record)
    for style in MEETING_STYLES:
        for key,name,h,s in FAMILIES:
            if (key,style) in legacy:continue
            # Earth/gray families use related colored accents, while retaining their own anchor.
            anchor=h if key!='gray' else 228
            uses,roles,tips,bg=MEETING_USAGE[style]
            combos.append(dict(id=f'{key}-{MEETING_STYLES.index(style)+1}',name=name+' · '+style,note=' · '.join(uses),colors=meeting_colors(anchor,s,style),family=name,style=style,uses=uses,roles=roles,tips=tips,background=bg))
    assert len(basics)==len(combos)==132
    for rows in (basics,combos):
        assert len({tuple(v['colors']) for v in rows})==len(rows), 'Duplicate complete palette'
        assert all(len(set(v['colors']))==5 for v in rows)
    for v in basics:
        assert all(luminance(x)>luminance(y) for x,y in zip(v['colors'],v['colors'][1:])),v['id']
    data['basicPalettes']=basics;data['palettes']=combos
    data['paletteLibrary']={'version':1,'updatedAt':'2026-11-12','families':[f[1] for f in FAMILIES],'basicStyles':[s[1] for s in BASIC_STYLES],'meetingStyles':MEETING_STYLES,'creator':'多模态信息融合','license':'CC BY 4.0','note':'本站原创搭配与既有配色扩展；覆盖常用色相和中性色，不是论文取色或命名颜色标准。'}
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
    print('Initialized 132 basic + 132 meeting palettes')

# Anchors are design choices in sRGB. Existing family IDs and numbered downloads are stable.
ADDITIONAL_FAMILIES = [
    ('burgundy', '酒红', '#81233A'), ('vermilion', '朱红', '#DD492B'),
    ('coral', '珊瑚', '#E87967'), ('peach', '蜜桃', '#F3AF91'),
    ('tangerine', '橘色', '#E97925'), ('ochre', '赭石', '#A66A39'),
    ('gold', '金色', '#C59832'), ('lemon', '柠檬黄', '#E4D04B'),
    ('olive', '橄榄', '#758242'), ('grass', '草绿', '#7CA348'),
    ('forest', '森林绿', '#30674C'), ('jade', '翡翠', '#268561'),
    ('seafoam', '海沫绿', '#8FCDB5'), ('turquoise', '绿松石', '#37B9B3'),
    ('petrol', '石油蓝', '#245A66'), ('navy', '海军蓝', '#213959'),
    ('cobalt', '钴蓝', '#315DB7'), ('cornflower', '矢车菊蓝', '#7896DE'),
    ('lavender', '薰衣草', '#AB99CC'), ('plum', '梅紫', '#834D78'),
    ('raspberry', '覆盆子', '#B84273'), ('blush', '浅粉', '#E6AAB9'),
    ('taupe', '灰褐', '#968875'), ('ivory', '象牙白', '#F5F0D9'),
    ('porcelain', '素白', '#FFFFFF'), ('ink', '墨黑', '#000000'),
    ('carmine', '胭脂红', '#B51D46'), ('persimmon', '柿子橙', '#E46737'),
    ('terracotta', '陶土红', '#BC654F'), ('apricot', '杏黄', '#F0B865'),
    ('sunflower', '葵黄', '#E8BE28'), ('wheat', '麦穗黄', '#D7C48D'),
    ('pear', '梨绿', '#B5C957'), ('bamboo', '竹青', '#589F50'),
    ('moss', '苔藓绿', '#687F54'), ('eucalyptus', '桉叶绿', '#619586'),
    ('pine', '松石绿', '#147769'), ('lagoon', '潟湖青', '#159EA8'),
    ('ice', '冰川蓝', '#A5DCE9'), ('azure', '蔚蓝', '#037ECE'),
    ('denim', '牛仔蓝', '#426BA3'), ('sapphire', '宝石蓝', '#244D9C'),
    ('iris', '鸢尾紫', '#6854B6'), ('wisteria', '藤紫', '#987EB3'),
    ('orchid', '兰花紫', '#B863B2'), ('fuchsia', '绛紫', '#873963'),
    ('sakura', '樱花粉', '#F4B7C8'), ('dusty-rose', '豆沙粉', '#BD8587'),
    ('slate', '石板灰', '#566779'), ('graphite', '石墨灰', '#42404B'),
    ('persian-red', '石榴红', '#BC292D'), ('clay', '杏陶橙', '#CB7343'),
    ('citron', '香柚黄', '#C6C845'), ('sprout', '嫩芽绿', '#71B456'),
    ('fern', '蕨叶绿', '#3B8949'), ('malachite', '孔雀绿', '#177F53'),
    ('lake', '湖水蓝', '#3689A9'), ('lapis', '群青', '#354CA7'),
    ('lilac', '丁香紫', '#AC7AC0'), ('amethyst', '紫晶', '#9643A2'),
    ('mulberry', '桑葚紫', '#923378'), ('camellia', '山茶粉', '#CD578D'),
]

def tone(hue, saturation, lightness):
    """固定色相，从 sRGB 相对亮度反求目标 CIELAB L*（本库的 L* 均高于 8）。"""
    target = ((lightness+16)/116)**3
    low, high = 0., 1.
    for _ in range(13):
        middle = (low+high)/2
        if luminance(hex_color(hue, saturation, middle)) < target:
            low = middle
        else:
            high = middle
    return min((hex_color(hue, saturation, v) for v in (low, high)),
               key=lambda c:abs(luminance(c)-target))


def add_research_styles(data):
    """逐组追加，保留既有锚点、色值和下载编号。"""
    library = data['paletteLibrary']
    present = {key:{p['id'] for p in data[key]} for key in ('basicPalettes','palettes')}
    scales = [
        ('even','明度等阶', [94,76,58,40,22], ['连续量热图','区域分级'],
         '沿 CIELAB 明度轴等间隔取样，浅色对应低值，深色对应高值。不同子图共用同一范围和图例。'),
        ('print','灰阶印刷', [96,78,57,34,12], ['灰度打印','消融实验'],
         '降低色彩饱和度，用较大的明度差区分实验组。打印前请再检查线型、标记与纸张效果。'),
    ]
    combinations = [
        ('curves','白底曲线',['白底折线','方法对比'],['主方法','对照一','对照二','对照三','对照四'],
         '五色分别与白底的对比度均达到 3∶1。叠线时仍需用不同点形和虚实线区分，勿只依赖颜色。'),
        ('delta','正负偏差',['差值热图','残差分析'],['负向极值','负向偏差','零点','正向偏差','正向极值'],
         '中间浅色对应零点，两侧等幅偏差使用相近明度。适合带符号的差值图，绘图时以零为中心设置对称范围。')
    ]
    for field, styles in [('basicStyles',scales),('meetingStyles',combinations)]:
        for _, name, *_ in styles:
            if name not in library[field]:
                library[field].append(name)
    for p in data['basicPalettes'].copy():
        if p['style']!='经典':
            continue
        key, name=p['id'],p['family']
        hue, _, sat=colorsys.rgb_to_hls(*(c/255 for c in color_detail(p['colors'][2],'')['rgb']))
        hue*=360
        # 无彩色仍按中性色处理，三个系列调整色阶起点以保持不同的印刷深度。
        bias={'素白':2,'墨黑':-2}.get(name,0)
        for suffix, style, levels, uses, tips in scales:
            new_id=key+'-'+suffix
            if new_id in present['basicPalettes']:continue
            saturation=sat if suffix=='even' else sat*.32
            colors=[tone(hue,saturation,L+bias) for L in levels]
            data['basicPalettes'].append(dict(id=new_id, family=name,style=style,
                name=name+' · '+style,note='浅 → 深 · '+' · '.join(uses),colors=colors,uses=uses,
                roles=['极浅底色','浅色填充','中间主色','深色强调','极深轮廓'],tips=tips,background='浅色背景'))
        for suffix,style,uses,roles,tips in combinations:
            new_id=key+'-'+suffix
            if new_id in present['palettes']:continue
            # 两端明度相同的发散色阶；中性色以邻近的冷、暖色区分两侧。
            angle={'素白':33,'墨黑':222,'中性灰':194}.get(name,hue)
            if suffix=='delta':
                strength=.32+.44*sat
                colors=[tone(angle,strength,36),tone(angle,strength*.83,70),'#F8F8F7',
                        tone(angle+174,strength*.83,70),tone(angle+174,strength,36)]
            else:
                colors=[tone(angle,sat,36+bias),tone(angle+148,.72,52),tone(angle+65,.65,43),
                        tone(angle+227,.76,59),tone(angle+292,.52,28)]
            data['palettes'].append(dict(id=new_id, family=name,style=style,name=name+' · '+style,
                note=' · '.join(uses), colors=colors,uses=uses,roles=roles,tips=tips,background='浅色背景'))

def expand_families():
    path = ROOT / 'data/community.json'
    data = json.loads(path.read_text())
    library = data['paletteLibrary']
    known = set(library['families'])
    for key, name, anchor in ADDITIONAL_FAMILIES:
        if name in known:
            continue
        rgb = [int(anchor[i:i+2], 16) / 255 for i in (1, 3, 5)]
        hue, light, saturation = colorsys.rgb_to_hls(*rgb)
        hue *= 360
        if not saturation:
            hue = 227 if key == 'ink' else 35
        for style_id, style, shift, scale, levels in BASIC_STYLES:
            # Bias lightness toward the anchor, preserving strict visible order.
            exponent = 1.55 - 1.05 * light
            colors = [hex_color(hue + shift, saturation * scale, level ** exponent) for level in levels]
            if key == 'ink':
                colors[-1] = anchor
            elif key == 'porcelain':
                colors[0] = anchor
            uses, tips = BASIC_USAGE[style]
            data['basicPalettes'].append(dict(
                id=key if style_id == 'classic' else key + '-' + style_id,
                name=name + ' · ' + style, note='浅 → 深 · ' + style + '渐阶',
                colors=colors, family=name, style=style, uses=uses, tips=tips,
                background='浅色背景', roles=['极浅底色','浅色填充','中间主色','深色强调','极深轮廓']))
        for number, style in enumerate(MEETING_STYLES, 1):
            uses, roles, tips, background = MEETING_USAGE[style]
            colors = meeting_colors(hue, saturation, style)
            # Keep a visible anchor, lifting dark anchors for a dark slide.
            anchor_slot = {'冷暖对照':1, '柔和分组':0, '重点强调':4, '多组对比':0, '模块流程':0, '深色演示':0}[style]
            accent = anchor
            if style == '深色演示':
                accent = hex_color(hue, saturation, max(light, .65))
            elif luminance(anchor) > .70:
                if style == '多组对比':
                    accent = hex_color(hue, saturation, .50)
                else:
                    anchor_slot = 2  # A pale anchor works as a panel or transition on a white canvas.
            colors[anchor_slot] = accent
            if style == '冷暖对照':
                roles = ['主端深色','主端主色','过渡浅色','对照浅色','对照强调']
            data['palettes'].append(dict(
                id=f'{key}-{number}', name=name + ' · ' + style, note=' · '.join(uses),
                colors=colors, family=name, style=style, uses=uses, roles=roles,
                tips=tips, background=background))
        library['families'].append(name)
    add_research_styles(data)
    for records in (data['basicPalettes'], data['palettes']):
        assert len(records) == len(library['families']) * 8
        assert len({tuple(p['colors']) for p in records}) == len(records)
        assert all(len(set(p['colors'])) == 5 for p in records)
    for record in data['basicPalettes']:
        assert all(luminance(a) > luminance(b) for a, b in zip(record['colors'], record['colors'][1:]))
    library.update(version=4, updatedAt='2026-12-26')
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')

def write_archives(target,entries):
    groups={'basic':[],'meeting':[]}
    for stem,record in entries:
        kind='basic' if stem.startswith('palette-basic-') else 'meeting'
        details=[color_detail(c,role) for c,role in zip(record['colors'],record['roles'])]
        groups[kind].append(dict(record,download=stem,type=kind,colorDetails=details))
    catalog=dict(creator='多模态信息融合',license='CC BY 4.0',basic=groups['basic'],meeting=groups['meeting'])
    (target/'palettes-all.json').write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n')
    csvfile=io.StringIO(newline='');writer=csv.writer(csvfile,lineterminator='\n')
    writer.writerow(['类型','名称','色系','风格','用途','色位','HEX','R','G','B','建议字色','字色对比度'])
    for kind,rows in groups.items():
        for p in rows:
            for c in p['colorDetails']:writer.writerow(['基础色系' if kind=='basic' else '组会配色',p['name'],p['family'],p['style'],'、'.join(p['uses']),c['role'],c['hex'],*c['rgb'],c['textColor'],c['textContrast']])
    (target/'palettes-all.csv').write_bytes(csvfile.getvalue().encode('utf-8-sig'))
    instructions=(f"MMIFusion 配色库 / CC BY 4.0\n\n{len(groups['basic'])} 组基础色系，{len(groups['meeting'])} 组组会配色"+'，每组 5 色。\n基础色系从浅到深；组会配色用于类别与模块区分，不代表数值大小。\n单卡 JSON 含使用建议、RGB 和建议字色；SVG 可直接编辑。\nCSV 可在 Excel 中打开；整体 JSON 便于 Python、Matplotlib 与网页复用。\n浅色在白底上宜用于填充，细线请优先选深色；曲线配合线型和标记。\n本站原创搭配，不是论文取色，也未声明全部色板满足色觉障碍可分辨性。\n来源：https://mmifusion.github.io/palettes.html\n').encode()
    for label,kinds in [('basic',['basic']),('meeting',['meeting']),('all',['basic','meeting'])]:
        payload={'README.txt':instructions}
        for kind in kinds:
            for row in groups[kind]:
                for ext in ['svg','json']:
                    name=row['download']+'.'+ext;payload[kind+'/'+name]=(target/name).read_bytes()
        if label=='all':
            for name in ['palettes-all.json','palettes-all.csv']:payload[name]=(target/name).read_bytes()
        with zipfile.ZipFile(target/f'palettes-{label}.zip','w',compression=zipfile.ZIP_DEFLATED) as z:
            for name,body in sorted(payload.items()):
                info=zipfile.ZipInfo(name,date_time=(2026,11,12,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;info.external_attr=0o100644<<16;z.writestr(info,body)

if __name__=='__main__':
    import sys
    if '--initialize' in sys.argv:initialize()
    if '--expand' in sys.argv:expand_families()

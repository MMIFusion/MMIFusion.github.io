#!/usr/bin/env python3
"""Refresh local WOFF2 subsets after building the HTML. Requires fonttools[woff]."""
import hashlib
import html.parser
import json
from pathlib import Path
import urllib.request

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT/'outputs/font-sources'
TARGET = ROOT/'assets/fonts'


class PageCharacters(html.parser.HTMLParser):
    """只将首批可见的文字放在前面的字体文件，其余字形仍在按需字库中。"""

    def __init__(self, first_page):
        super().__init__()
        self.first_page = first_page
        self.codes = set()
        self.skip = None
        self.folded = 0
        self.summary = False
        self.counts = {}
        self.article_limit = None

    def handle_starttag(self, tag, attrs):
        if self.skip:
            return
        fields = dict(attrs)
        if tag == 'style' or tag == 'script' and (self.first_page or fields.get('type') != 'application/json'):
            self.skip = tag
            return
        if self.first_page:
            if tag == 'section' and 'data-page-size' in fields:
                self.article_limit = int(fields['data-page-size'])
            if tag in ('dialog', 'template', 'noscript', 'svg'):
                self.skip = tag
                return
            if tag == 'article':
                label = fields.get('class')
                cap = {'article-row': self.article_limit, 'catalog-card': 12, 'venue-card': 30}.get(label)
                if cap:
                    self.counts[label] = self.counts.get(label, 0) + 1
                    if self.counts[label] > cap:
                        self.skip = tag
                        return
            if 'data-calendar-event' in fields:
                # 会议卡片虽折叠，但其中的节点名称也会出现在首页预告和日历时间线上。
                self.codes.update(map(ord, json.loads(fields['data-calendar-event'])['label']))
            if tag == 'details':
                self.folded += 1
            if tag == 'summary':
                self.summary = True
        if not self.folded or self.summary:
            for key in (('value', 'placeholder') if self.first_page else ('alt', 'aria-label', 'title', 'placeholder')):
                self.codes.update(map(ord, fields.get(key) or ''))

    def handle_endtag(self, tag):
        if self.skip:
            if tag == self.skip:
                self.skip = None
        elif self.first_page:
            if tag == 'summary':
                self.summary = False
            if tag == 'details':
                self.folded = max(0, self.folded - 1)

    def handle_data(self, data):
        if not self.skip and (not self.folded or self.summary):
            self.codes.update(map(ord, data))


def page_characters(name, first_page=True):
    parser = PageCharacters(first_page)
    parser.feed((ROOT/(name+'.html')).read_text())
    return parser.codes


def partition(codes, latin):
    def used(pages):
        return set().union(*(page_characters(page) for page in pages.split()))

    # 导航和投稿台工具栏共用首屏字库。覆盖时钟、访客提示与默认模板名等动态文字。
    labels = '年月日星期一二三四五六天上午下午—预览本地访问量网络直达已保存到本机本机存储不可用未选择任何文件多模态信息融合｜学术资源使用指南已恢复草稿正在加载鸢尾手记示例稿可直接编辑'
    base = (used('submission') | latin | set(map(ord, labels))) & codes
    # 资料库、指标和团队页共有的常用字只下载一次。首页日期与论文列表也共用一组。
    directory = used('404 resources')
    quick = directory | used('advertising contribute fortune')
    quick.update(ord(c) for c in (ROOT/'assets/community-core.js').read_text() if ord(c)>127)
    home = page_characters('index', first_page=False) | used('papers')
    home.update(map(ord, '官网原始日期具体时刻未列明进行中距离截止实时更新请留足上传时间已结束分钟余页同步'))
    groups = {
        'library': used('venues datasets') | set(map(ord, '拼接标注每页')),
        'tools': used('metrics') | set(map(ord,'∞棋盘渐变纯黑白灰行人农场有数值上限部分未定义请传入配准图像单图估计指标公式')),
        'calendar': used('calendar'),
        'palettes': used('palettes'),
        'community': used('teams opportunities about') | set(map(ord,'迁移早期')),
    }
    parts = {'':base, 'common':set(), 'light':set(), 'home':set(), 'shared':set(),
             **{name:set() for name in groups}, 'archive':set()}
    for cp in codes - base:
        if cp in quick:
            parts['common' if cp in home or cp in directory else 'light'].add(cp)
        elif cp in home:
            parts['home'].add(cp)
        else:
            matches = [name for name, chars in groups.items() if cp in chars]
            name = 'archive' if not matches else matches[0] if len(matches)==1 else 'shared'
            parts[name].add(cp)
    assert set.union(*parts.values()) == codes and sum(map(len,parts.values())) == len(codes)
    return parts


def ranges(codes):
    spans = []
    for cp in sorted(codes):
        if spans and cp == spans[-1][1]+1:
            spans[-1][1] = cp
        else:
            spans.append([cp, cp])
    return ','.join(f'U+{start:X}' + (f'-{end:X}' if start!=end else '') for start,end in spans)


def source(family, folder):
    url = f'https://raw.githubusercontent.com/google/fonts/main/ofl/{folder}/'
    path = CACHE/(family+'.ttf')
    for file, remote in ((path, family+'%5Bwght%5D.ttf'), (TARGET/(family+'-OFL.txt'), 'OFL.txt')):
        if not file.exists():
            with urllib.request.urlopen(url+remote, timeout=60) as response:
                file.write_bytes(response.read())
    return path


def face(source_file, codes, filename, family, weights, restricted=False):
    with TTFont(source_file, recalcTimestamp=False) as font:
        options = subset.Options()
        # 正文保留默认排版、连字和本地化字形。西文字体另需完整的等宽数字等特性。
        if family == 'Space Grotesk':
            options.layout_features = ['*']
        options.name_IDs = ['*']
        options.name_legacy = True
        options.name_languages = ['*']
        builder = subset.Subsetter(options=options)
        builder.populate(unicodes=codes)
        builder.subset(font)
        dest = TARGET/filename
        font.flavor = 'woff2'
        font.save(dest)
    digest = hashlib.sha256(dest.read_bytes()).hexdigest()[:12]
    print(filename, dest.stat().st_size, 'bytes')
    scope = ';unicode-range:'+ranges(codes) if restricted else ''
    return (f"@font-face{{font-family:{family};src:url(fonts/{filename}?v={digest}) format('woff2');"
            f"font-weight:{weights};font-style:normal;font-display:swap{scope}}}")


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    TARGET.mkdir(parents=True, exist_ok=True)
    latin = set(range(32, 128)) | set(range(0xa0, 0x180)) | set(map(ord,'→↗×−·'))
    codes = set(latin)
    for directory in ('scripts', 'assets', 'data'):
        for p in (ROOT/directory).rglob('*'):
            # 试排字库索引包含几千个可输入字符，不属于站点界面文字。
            if p.suffix not in ('.py','.js','.css','.json') or any(
                    'vendor' in part or part == 'typefaces' for part in p.parts):
                continue
            codes.update(map(ord, p.read_text()))
    chinese = source('NotoSansSC','notosanssc')
    with TTFont(chinese) as font:
        codes.intersection_update(font.getBestCmap())
    rules = []
    pieces = partition(codes, latin)
    for label, chars in pieces.items():
        if not chars:
            continue
        filename = 'mmifusion-sans' + ('-'+label if label else '') + '.woff2'
        rules.append(face(chinese, chars, filename, 'MMI Sans', '100 900', bool(label)))
    # 模板库会同时显示来自多个栏目的汉字。给投稿工具栏独立的字体名称，
    # 复用同一份基础文件，只有打开排版面板等操作才需要下载这一份增补字库。
    ui = page_characters('submission', first_page=False)
    ui.update(ord(c) for c in (ROOT/'assets/submission-style.js').read_text() if ord(c)>127)
    extra = (ui & codes) - pieces['']
    studio_rules = [rules[0].replace('MMI Sans','MMI Studio'),
                    face(chinese, extra, 'mmifusion-sans-studio.woff2', 'MMI Studio', '100 900', True)]
    (ROOT/'assets/submission-fonts.css').write_text('/* Generated by scripts/build_fonts.py. */\n'+'\n'.join(studio_rules)+'\n')
    rules.append(face(source('SpaceGrotesk','spacegrotesk'), latin, 'space-grotesk.woff2', 'Space Grotesk','300 700'))
    (ROOT/'assets/font-faces.css').write_text('/* Generated by scripts/build_fonts.py. */\n'+'\n'.join(rules)+'\n')


if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""Check optimized assets and search metadata against their original sources."""
import hashlib
import json
import re
from functools import lru_cache
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import performance

ROOT = Path(__file__).resolve().parents[1]
articles = {a['id']: a for a in json.loads((ROOT/'data/articles.json').read_text())['articles']}

@lru_cache(maxsize=None)
def asset_version(path):
    data = (ROOT/path).read_bytes()
    assert data == (ROOT/'dist'/path).read_bytes(), f'Different file in dist: {path}'
    return hashlib.sha256(data).hexdigest()[:12]

class Page(HTMLParser):
    def handle_starttag(self,tag,attributes):
        attrs = dict(attributes)
        for key in ('src','href','data-search-src','data-actions-src','data-worker-src','data-index','data-type-catalog'):
            if key not in attrs:
                continue
            url = urlsplit(attrs[key])
            path = url.path.lstrip('/')
            if url.scheme or url.netloc or not (
                path in ('data/resource-index.json','assets/typefaces/catalog.json') or
                path.startswith('assets/') and path.endswith(('.css','.js','.woff2'))
            ):
                continue
            assert url.query == 'v='+asset_version(path), f'Stale asset version in {page.name}: {attrs[key]}'
        if 'data-article-id' in attrs:
            article = articles[attrs['data-article-id']]
            assert json.loads(attrs['data-article-topics']) == article['topics']
            assert attrs['data-article-venue'] == article['venue']
        if tag == 'img' and attrs.get('data-original-src',attrs.get('src','')).lstrip('/').startswith('assets/qr/'):
            assert attrs['src'].endswith('.webp')
            assert attrs.get('loading') == 'lazy'
        if tag == 'img': assert attrs.get('src','').lstrip('/') != 'assets/avatar.png'
        assert 'data-visit-hint' not in attrs

pages = sorted((ROOT/'dist').glob('*.html'))
assert pages and {p.name for p in pages} == {p.name for p in ROOT.glob('*.html')}
for page in pages:
    assert page.read_bytes() == (ROOT/page.name).read_bytes(), f'Stale generated page: {page.name}'
    source = page.read_text();Page().feed(source)
    assert 'assets/site.css?v=' in source and 'assets/site.js?v=' in source
    styles = re.findall(r'<style data-page-style="([^"]+)"[^>]*>(.*?)</style>',source,re.S)
    assert len(styles)==len({name for name,_ in styles}),f'Duplicate page style on {page.name}'
    assert source.count('rel="stylesheet"')==1, f'Unexpected blocking stylesheet on {page.name}'
    for name,css in styles:
        assert name!='assets/site.css' and css==performance.page_css(name), f'Stale {name} in {page.name}'
        asset_version(name)  # 同时核对静态目录里保留的源文件和 dist 副本。
    for owner,groups in performance.PAGE_BUNDLES.items():
        for bundle,components in groups.items():
            ref = f'data-page-style="assets/{bundle}"' if bundle.endswith('.css') else 'assets/'+bundle+'?v='
            assert source.count(ref)==int(page.name==owner), f'{bundle} on {page.name}'
            assert not any('assets/'+name+'?v=' in source for name in components), f'Duplicate download in {page.name}'

for original,preview in json.loads((ROOT/'data/image-previews.json').read_text()).items():
    assert hashlib.sha256((ROOT/original).read_bytes()).hexdigest() == preview['sha256']
    data = (ROOT/preview['src']).read_bytes()
    assert data[:4] == b'RIFF' and data[8:12] == b'WEBP'
    assert hashlib.sha256(data).hexdigest().startswith(Path(preview['src']).stem)
    if original.startswith('assets/qr/'):
        png=(ROOT/original).read_bytes()
        assert data[12:16] == b'VP8L' and png[:8] == b'\x89PNG\r\n\x1a\n'
        assert preview['width'] == int.from_bytes(png[16:20],'big')
        assert preview['height'] == int.from_bytes(png[20:24],'big')
    elif original.startswith(('assets/alliance/','assets/recommended-accounts/')):
        assert 0 < preview['width'] == preview['height'] <= 360
        assert len(data)<(ROOT/original).stat().st_size
        assert f'src="{preview["src"]}" data-original-src="{original}"' in (ROOT/'advertising.html').read_text()
    else:
        assert 0 < preview['width'] <= 960 and 0 < preview['height'] <= 640

# 试排字体独立于全站字体，只有在配色页看到对应字卡才会请求。
samples=ROOT/'assets/typefaces'
catalog=json.loads((samples/'catalog.json').read_text())
assert set(catalog['fonts'])==set(json.loads((samples/'sources.json').read_text()))
parts=set()
for name, face in catalog['fonts'].items():
    if name in ('dejavusans','dejavuserif'):
        assert 'Bitstream Vera Fonts Copyright' in (samples/(name+'-LICENSE.txt')).read_text()
    else:
        assert 'SIL OPEN FONT LICENSE' in (samples/(name+'-OFL.txt')).read_text().upper()
    if len(face['versions'])>1:
        assert (len(face['versions'])-1)*catalog['step']>=len(catalog['other'])
    for i,version in enumerate(face['versions']):
        file=samples/f'{name}-{i}.woff2'
        assert file.read_bytes().startswith(b'wOF2') and asset_version(file.relative_to(ROOT))==version,file
        parts.add(file)
assert parts==set(samples.glob('*.woff2'))

# 字体由 CSS 按字形请求，不抢占首屏样式与编辑器的下载带宽。
font_css = '\n'.join((ROOT/'assets'/name).read_text() for name in ('font-faces.css','submission-fonts.css'))
claimed,base_fonts,files = {},{},set()
for rule in re.findall(r'@font-face\{([^}]+)\}', font_css):
    family = re.search(r'font-family:([^;]+)', rule)[1]
    filename, version = re.search(r'url\(fonts/([-\w.]+)\?v=([a-f0-9]+)\)', rule).groups()
    files.add(filename)
    file = ROOT/'assets/fonts'/filename
    content = file.read_bytes()
    assert (ROOT/'dist/assets/fonts'/filename).read_bytes() == content
    assert content.startswith(b'wOF2') and hashlib.sha256(content).hexdigest().startswith(version), filename
    if 'unicode-range:' not in rule:
        assert family not in base_fonts
        base_fonts[family] = filename
        continue
    seen = claimed.setdefault(family,set())
    for interval in rule.partition('unicode-range:')[2].split(','):
        ends = [int(s,16) for s in interval.removeprefix('U+').split('-')]
        points = range(ends[0], ends[-1]+1)
        assert seen.isdisjoint(points), filename
        seen.update(points)
assert set(claimed)=={'MMI Sans','MMI Studio'} and all(claimed.values())
assert base_fonts=={'MMI Sans':'mmifusion-sans.woff2','MMI Studio':'mmifusion-sans.woff2','Space Grotesk':'space-grotesk.woff2'}
assert files=={f.name for f in (ROOT/'assets/fonts').glob('*.woff2')}
for page in pages:
    text=page.read_text()
    assert not re.search(r'<link rel="preload"[^>]+as="font"',text),page.name
    if page.name=='submission.html':
        assert '<style data-page-style="assets/submission-vendor/codemirror-5.65.21.css" media="(min-width:761px)">' in text
        assert 'fetchpriority="high" src="assets/submission-workspace.js?v=' in text
        assert re.search(r'<link id="sub-desktop-editor" rel="preload" as="script" media="\(min-width:761px\)" href="assets/submission-vendor/codemirror-',text)
        assert not re.search(r'<script[^>]+src="assets/submission-vendor/codemirror-',text)

# 检查各栏目代表性样式的归属，避免首页动效和长列表样式又被全站重复加载。
shared = (ROOT/'assets/site.css').read_text()
for stylesheet, selector in {
    'home-reading.css': '.fusion-hero',
    'article-stats.css': '.article-row',
    'people.css': '.profile-card',
    'research.css': '.conference-card',
    'palette-workspace.css': '.palette-card',
    'metric-lab.css': '.measure-result-tools',
    'alliance.css': '.cooperation-contact',
}.items():
    assert selector in (ROOT/'assets'/stylesheet).read_text(), (stylesheet, selector)
    assert selector not in shared, f'Page-only style in site.css: {selector}'

for target,names in performance.BUNDLES.items():
    bundle = (ROOT/'assets'/target).read_text()
    offsets = [bundle.index('/* Source: '+name+' */') for name in names]
    assert offsets == sorted(offsets)
    assert all((ROOT/'assets'/name).read_text() in bundle for name in names)
    assert (ROOT/'dist/assets'/target).read_text() == bundle
print(f'PASS: {len(pages)} mirrored pages, {asset_version.cache_info().currsize} versioned assets, original image hashes, immutable WebP previews, lazy QR images, search metadata and shared bundles.')

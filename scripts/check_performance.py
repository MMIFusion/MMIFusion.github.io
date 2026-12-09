#!/usr/bin/env python3
"""Check optimized assets and search metadata against their original sources."""
import hashlib
import json
import re
from html.parser import HTMLParser
from pathlib import Path
import performance

ROOT = Path(__file__).resolve().parents[1]
articles = {a['id']: a for a in json.loads((ROOT/'data/articles.json').read_text())['articles']}

class Page(HTMLParser):
    def handle_starttag(self,tag,attributes):
        attrs = dict(attributes)
        if 'data-article-id' in attrs:
            article = articles[attrs['data-article-id']]
            assert json.loads(attrs['data-article-topics']) == article['topics']
            assert attrs['data-article-venue'] == article['venue']
        if tag == 'img' and attrs.get('data-original-src',attrs.get('src','')).lstrip('/').startswith('assets/qr/'):
            assert attrs['src'].endswith('.webp')
            assert attrs.get('loading') == 'lazy'
        if tag == 'img': assert attrs.get('src','').lstrip('/') != 'assets/avatar.png'
        assert 'data-visit-hint' not in attrs

for page in (ROOT/'dist').glob('*.html'):
    source = page.read_text();Page().feed(source)
    assert 'assets/site.css?v=' in source and 'assets/site.js?v=' in source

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
    else:
        assert 0 < preview['width'] <= 960 and 0 < preview['height'] <= 640

# Only the base Chinese font and the display font are preloaded. Supplemental
# faces must be disjoint so one character cannot trigger two chunk downloads.
font_css = (ROOT/'assets/font-faces.css').read_text()
claimed = set()
preloads = set()
for rule in re.findall(r'@font-face\{([^}]+)\}', font_css):
    filename, version = re.search(r'url\(fonts/([-\w.]+)\?v=([a-f0-9]+)\)', rule).groups()
    file = ROOT/'assets/fonts'/filename
    content = file.read_bytes()
    assert content.startswith(b'wOF2') and hashlib.sha256(content).hexdigest().startswith(version), filename
    if 'unicode-range:' not in rule:
        preloads.add('assets/fonts/'+filename+'?v='+version)
        continue
    for interval in rule.partition('unicode-range:')[2].split(','):
        ends = [int(s,16) for s in interval.removeprefix('U+').split('-')]
        points = range(ends[0], ends[-1]+1)
        assert claimed.isdisjoint(points), filename
        claimed.update(points)
assert claimed and len(preloads) == 2
for page in (ROOT/'dist').glob('*.html'):
    actual = set(re.findall(r'<link rel="preload" href="([^"]+)" as="font"', page.read_text()))
    assert {url.removeprefix('/') for url in actual} == preloads, page.name

for names,target in [(performance.CSS,'site.css'),(performance.JS,'site.js')]:
    bundle = (ROOT/'assets'/target).read_text()
    offsets = [bundle.index('/* Source: '+name+' */') for name in names]
    assert offsets == sorted(offsets)
    assert all((ROOT/'assets'/name).read_text() in bundle for name in names)
    assert (ROOT/'dist/assets'/target).read_text() == bundle
print('PASS: original image hashes, immutable WebP previews, lazy QR images, complete inline search metadata and exact shared bundles.')

#!/usr/bin/env python3
"""Validate source fidelity, URL safety, and generated internal links."""
import json
import hashlib
import csv
import re
import zipfile
from metric_catalog import EXTENSIONS, load_portal
from site_links import checked_url, check_search_destination
from cover_art import featured_covers
from collections import Counter
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote, parse_qs
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist'
errors = []
articles = json.loads((ROOT/'data/articles.json').read_text())['articles']
ids = [a['id'] for a in articles]
assert len(ids) == len(set(ids)), 'Duplicate article IDs'
assert len(set(a['url'] for a in articles)) == len(articles), 'Duplicate article URLs'
for a in articles:
    url = urlsplit(a['url'])
    assert url.scheme == 'https' and url.hostname == 'mp.weixin.qq.com', a['id']
    assert a['title'] and len(a['date']) == 10
    if url.path == '/s':
        assert all(k in parse_qs(url.query) for k in ('__biz','mid','idx','sn')), a['id']

class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links, self.ids, self.h1, self.articles, self.datasets = [], [], 0, [], []
        self.reading_covers = []
    def handle_starttag(self, tag, attrs):
        attrs=dict(attrs)
        if tag=='h1': self.h1+=1
        if 'id' in attrs: self.ids.append(attrs['id'])
        if 'data-article-id' in attrs: self.articles.append(attrs['data-article-id'])
        if 'data-cover-article' in attrs:
            self.reading_covers.append((attrs['data-cover-article'], attrs['data-cover-art']))
        if 'data-dataset-id' in attrs: self.datasets.append(attrs['data-dataset-id'])
        if tag=='a' and urlsplit(attrs.get('href','')).path=='datasets.html' and attrs.get('target'):
            errors.append('Dataset navigation must stay inside the main website')
        for key in ('href','src'):
            if key in attrs: self.links.append(attrs[key])
        if tag=='a' and attrs.get('target')=='_blank':
            if not {'noopener','noreferrer'}.issubset(set(attrs.get('rel','').split())): errors.append('Unsafe target blank')

pages={}
for file in OUT.glob('*.html'):
    page=Page(); page.feed(file.read_text()); pages[file.name]=page
    if page.h1!=1: errors.append(f'{file.name}: expected one h1')
    if len(page.ids)!=len(set(page.ids)): errors.append(f'{file.name}: duplicate DOM ids')
for name,page in pages.items():
    for link in page.links:
        parsed=checked_url(link)
        if parsed.scheme or parsed.netloc: continue
        target=unquote(parsed.path).lstrip('/') or (name if parsed.fragment else 'index.html')
        if not (OUT/target).exists(): errors.append(f'{name}: missing {target}')
        if parsed.fragment and target in pages and parsed.fragment not in pages[target].ids:
            errors.append(f'{name}: missing anchor {link}')
assert set(pages['papers.html'].articles)==set(ids), 'Full archive is incomplete'

reading_covers = pages['index.html'].reading_covers
assert reading_covers, 'Homepage reading covers are missing'
assert len(set(reading_covers)) == len(dict(reading_covers)), 'One paper has different cover motifs across tabs'
assert len(set(reading_covers)) == len({motif for _, motif in reading_covers}), 'Different featured papers share a cover motif'
# Exercise uncurated additions too. All twelve would collide under the old ID-modulo assignment.
future_papers = [dict(id=f'{index:010x}3b', title=f'Paper {index}', date='2026-12-02') for index in range(12)]
future_covers = featured_covers(future_papers)
assert len({profile[0] for profile in future_covers.values()}) == len(future_papers)
assert featured_covers(reversed(future_papers)) == future_covers

# Dataset content is a local, self-contained catalogue. Preserve original image bytes
# and stable IDs while allowing deliberate future additions to the main data file.
datasets=json.loads((ROOT/'data/datasets.json').read_text())
dataset_ids=[d['id'] for d in datasets]
assert len(dataset_ids)==len(set(dataset_ids))
assert pages['datasets.html'].datasets==dataset_ids, 'Dataset archive incomplete or reordered at build time'
assert {f'dataset={identity}' for identity in dataset_ids}.issubset(pages['datasets.html'].ids)
for dataset in datasets:
    assert all(dataset[key] for key in ('id','name','category','task','team','paper','description'))
    for link in dataset['links']:
        assert urlsplit(link['url']).scheme in ('http','https')
    for picture in dataset['images']:
        assert picture['src'].startswith('assets/dataset-catalog/')
        assert (OUT/picture['src']).is_file()
        if picture.get('source'): assert urlsplit(picture['source']).scheme in ('http','https')
provenance=json.loads((ROOT/'data/datasets-provenance.json').read_text())
for image_path,digest in provenance['images'].items():
    assert hashlib.sha256((OUT/image_path).read_bytes()).hexdigest()==digest, image_path+' differs from imported original'
assert json.loads((ROOT/'data/site.json').read_text())['datasets']=='datasets.html'
palette_data=json.loads((ROOT/'data/community.json').read_text())
palette_entries=[(f'palette-{i}',p) for i,p in enumerate(palette_data['palettes'],1)]
palette_entries += [('palette-basic-'+p['id'],p) for p in palette_data['basicPalettes']]
assert len({stem for stem,_ in palette_entries})==len(palette_entries)
for stem, palette in palette_entries:
    for extension in ('svg','json'):
        assert f'downloads/{stem}.{extension}' in pages['palettes.html'].links, 'Palette download missing'
    download=json.loads((OUT/'downloads'/f'{stem}.json').read_text())
    assert download['colors']==palette['colors'] and download['name']==palette['name']
    svg=(OUT/'downloads'/f'{stem}.svg').read_text()
    assert all(f'fill="{color}"' in svg for color in palette['colors'])
# A manually edited basic palette must still go from light to dark.
def luminance(color):
    channels=[int(color[i:i+2],16)/255 for i in (1,3,5)]
    linear=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in channels]
    return sum(v*w for v,w in zip(linear,(.2126,.7152,.0722)))
for palette in palette_data['basicPalettes']:
    assert len(palette['colors'])==5 and len(set(palette['colors']))==5
    levels=[luminance(color) for color in palette['colors']]
    assert all(a>b for a,b in zip(levels,levels[1:])), palette['id']+' must progress from light to dark'

# The two libraries cover every family/style pair and ship matching, usable exports.
library=palette_data['paletteLibrary']
assert len(palette_data['basicPalettes'])==len(palette_data['palettes'])
for key,styles in [('basicPalettes',library['basicStyles']),('palettes',library['meetingStyles'])]:
    rows=palette_data[key]
    assert len(rows)==len(library['families'])*len(styles)
    assert Counter((p['family'],p['style']) for p in rows)==Counter((f,s) for f in library['families'] for s in styles)
    assert len({p['id'] for p in rows})==len(rows)
    assert len({tuple(p['colors']) for p in rows})==len(rows)
    for row in rows:
        levels=[116*luminance(c)**(1/3)-16 for c in row['colors']]
        if row['style']=='白底曲线':
            assert all(1.05/(luminance(c)+.05)>=3 for c in row['colors']),row['id']
        if row['style']=='正负偏差':
            assert levels[0]<levels[1]<levels[2]>levels[3]>levels[4]
            assert all(abs(levels[i]-levels[4-i])<.6 for i in (0,1)),row['id']
        if row['style']=='明度等阶':
            assert all(abs(x-y-18)<.6 for x,y in zip(levels,levels[1:])),row['id']
    for p in rows:
        assert len(p['colors'])==len(p['roles'])==len(set(p['colors']))==5
        assert all(re.fullmatch(r'#[0-9A-F]{6}',c) for c in p['colors'])
        assert p['tips'] and p['uses'] and p['background']
for stem,p in palette_entries:
    details=json.loads((OUT/'downloads'/f'{stem}.json').read_text())['colorDetails']
    assert len(details)==5
    for c,role,d in zip(p['colors'],p['roles'],details):
        assert d['hex']==c and d['role']==role and d['rgb']==[int(c[i:i+2],16) for i in (1,3,5)]
        y=luminance(c); ratios={'#000000':(y+.05)/.05,'#FFFFFF':1.05/(y+.05)}
        assert d['textColor']==max(ratios,key=ratios.get)
        assert d['textContrast']==round(ratios[d['textColor']],2) and d['textContrast']>=4.5
catalog=json.loads((OUT/'downloads/palettes-all.json').read_text())
assert [p['colors'] for p in catalog['basic']]==[p['colors'] for p in palette_data['basicPalettes']]
assert [p['colors'] for p in catalog['meeting']]==[p['colors'] for p in palette_data['palettes']]
with (OUT/'downloads/palettes-all.csv').open(encoding='utf-8-sig',newline='') as f:
    csv_rows=list(csv.DictReader(f))
assert len(csv_rows)==len(palette_entries)*5
for row in csv_rows:
    assert [int(row[k]) for k in ('R','G','B')]==[int(row['HEX'][i:i+2],16) for i in (1,3,5)]
for label,kinds in [('basic',['basic']),('meeting',['meeting']),('all',['basic','meeting'])]:
    expected={f"{kind}/{p['download']}.{ext}" for kind in kinds for p in catalog[kind] for ext in ('svg','json')}
    expected.add('README.txt')
    if label=='all':expected.update(('palettes-all.json','palettes-all.csv'))
    with zipfile.ZipFile(OUT/'downloads'/f'palettes-{label}.zip') as z:
        assert z.testzip() is None and set(z.namelist())==expected
        for name in expected-{'README.txt'}:
            assert z.read(name)==(OUT/'downloads'/name.split('/')[-1]).read_bytes()
print(f"PASS {len(palette_data['basicPalettes'])} basic + {len(palette_data['palettes'])} meeting palettes; ordered shades, RGB/contrast and all archive contents.")

# Historical WeChat engagement remains separate from live website PV and local saves.
stats = json.loads((ROOT/'data/article-stats.json').read_text())
assert stats['snapshotDate'] == json.loads((ROOT/'data/articles.json').read_text())['snapshotDate']
assert stats['favoritesAvailable'] == any(r.get('favorites') is not None for r in stats['records'])
if 'favoritesComplete' in stats:
    assert stats['favoritesComplete'] == all(r.get('favorites') is not None for r in stats['records'])
if 'sources' in stats:
    assert all(set(source['sourceColumns']) == {'reads','likes','watching','shares'} for source in stats['sources'])
    source_dates = {(source['sourceFile'],source['sourceSheet'],source['snapshotDate']) for source in stats['sources']}
    assert all((r['sourceFile'],r['sourceSheet'],r['snapshotDate']) in source_dates for r in stats['records'])
    assert stats['snapshotDates'] == sorted({record['snapshotDate'] for record in stats['records']})
else:
    assert stats['sourceColumns'] == {'reads':'J','likes':'K','watching':'N','shares':'O'}
assert len(stats['records']) == len(ids)
assert {r['id'] for r in stats['records']} == set(ids)
for record in stats['records']:
    for metric in ('reads','likes','watching','shares','favorites'):
        value=record.get(metric)
        assert value is None or (type(value) is int and value >= 0)
assert len([r for r in stats['records'] if r['reads'] is not None]) >= 10

# Calendar files must encode real UTC instants or explicit all-day dates,
# preserve Unicode folding, and agree with the source records.
from datetime import datetime, timezone
portal=load_portal()
metric_cards = pages['metrics.html'].ids
for item in portal['metrics']:
    assert item['category'] and item['subcategory'].strip() and item['tex'] and item['formula'] and item['description'] and item['caution'], item['id']
    assert 'definition-'+item['id'] in metric_cards and 'metric-'+item['id'].lower() in metric_cards, item['id']
quick_links = [url for url in pages['metrics.html'].links if url.startswith('#result-')]
assert len(quick_links) == len(set(quick_links)) == 32, 'Expected 32 distinct result shortcuts'
assert '#result-VIF' in quick_links, 'Fusion VIF must be directly accessible'
metric_page = (OUT/'metrics.html').read_text()
assert 'measure-code-release' in metric_page and '下载 Python 实现' in metric_page
assert '敬请期待' not in metric_page
assert 'fusion_metrics.py' not in metric_page and not any((OUT/'downloads').rglob('fusion_metrics.*'))
reference_sources = ['fusion_metrics_base.py', *(f'metrics_{family}_{block}.py' for family,block in EXTENSIONS)]
assert not any((ROOT/'scripts'/name).exists() for name in reference_sources), 'Do not publish the archived Python measurement implementations.'
equations = re.findall(r'<math\b[^>]*>.*?</math>', metric_page, re.S)
assert len(equations) == metric_page.count('class="formula-fallback"') == len(portal['metrics'])
math_ns = '{http://www.w3.org/1998/Math/MathML}'
for equation in equations:
    node = ElementTree.fromstring(equation)
    assert node.tag == math_ns+'math' and len(node) and '\\' not in ''.join(node.itertext())
print(f'PASS: {len(equations)} structured mathematical formulas, readable fallbacks and result anchors.')
event_ids=[]
for conference in portal['conferences']:
    assert urlsplit(conference['source']).scheme == 'https'
    assert conference['ccf']=='A', 'The 2027 calendar currently covers A-class venues only'
    if not conference['events']: assert conference.get('pending'), 'Unpublished dates need an explicit notice'
    for event in conference['events']:
        event_ids.append(event['id'])
        assert event['stage'] in {'submission','meeting','review'}, event['id']
        if event.get('primary'):
            assert event['stage']=='submission' and event.get('primary') is True, event['id']
        raw=(OUT/'downloads'/(event['id']+'.ics')).read_bytes()
        assert raw.endswith(b'\r\n') and not raw.replace(b'\r\n',b'').count(b'\n')
        assert all(len(line)<=75 for line in raw.split(b'\r\n'))
        content=raw.decode().replace('\r\n ','')
        assert 'URL:'+event.get('source',conference['source']) in content
        assert event['kind'] in {'instant','deadline','date'}, event['id']
        if event['kind']!='date':
            assert datetime.fromisoformat(event['at']).utcoffset() is not None and 'start' not in event
            expected=datetime.fromisoformat(event['at']).astimezone(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
            assert 'DTSTART:'+expected in content
        else:
            assert event['start'] < event['endExclusive'] and 'at' not in event
            assert 'DTSTART;VALUE=DATE:'+event['start'].replace('-','') in content
            assert 'DTEND;VALUE=DATE:'+event['endExclusive'].replace('-','') in content
assert len(event_ids)==len(set(event_ids))
assert set(event_ids).issubset(pages['calendar.html'].ids), 'Calendar deep links incomplete'
combined=(OUT/'downloads/mmifusion-calendar.ics').read_text()
assert combined.count('BEGIN:VEVENT')==len(event_ids)
assert 'DTSTART:20261117T115959Z' in (OUT/'downloads/cvpr2027-paper.ics').read_text()
assert 'DTSTART:20270508T065900Z' in (OUT/'downloads/cvpr2027-early-registration.ics').read_text()
assert 'DTSTART:20270424T115959Z' in (OUT/'downloads/cvpr2027-workshop-camera.ics').read_text()
assert 'DTSTART:20270201T200000Z' in (OUT/'downloads/cvpr2027-rebuttal-end.ics').read_text()
assert 'DTSTART;VALUE=DATE:20261214' in (OUT/'downloads/aaai2027-camera.ics').read_text()
for category in ('teams','opportunities','venues','datasets'):
    records=portal[category]
    assert len({r['id'] for r in records})==len(records)
    for record in records:
        assert urlsplit(record['source']).scheme=='https'
for record in portal['opportunities']:
    assert record['listing'] in {'招募说明','方向咨询','已截止'}, record['id']
    assert ('已截止' in record['status']) == (record['listing']=='已截止'), record['id']
    profile = record.get('teamId')
    if profile:
        assert profile in {team['id'] for team in portal['teams']}
        assert 'teams.html#' + profile in pages['opportunities.html'].links
        assert 'opportunities.html#' + record['id'] in pages['teams.html'].links
    else:
        assert record['source'] in pages['opportunities.html'].links
# Keep the directory personal: a grouped import must not silently combine people.
assert len({t['name'] for t in portal['teams']})==len(portal['teams'])
assert [t['name'] for t in portal['teams'][:4]]==['马佳义','刘日升','吴小俊','刘羽']
for team in portal['teams']:
    assert team['members']==[team['name']]==[team['lead']], team['id']+' must describe one person'
    assert team['id'] in pages['teams.html'].ids
    assert team['verification'] in ('official','conference','publication','archive')
    for item in team['links']:
        assert urlsplit(item['url']).scheme=='https'
venue_by_id={v['id']:v for v in portal['venues']}
assert len(venue_by_id)==len(portal['venues']), 'Duplicate venue identity'
assert len({(v['type'], v['fullName'].casefold()) for v in portal['venues']})==len(portal['venues']), 'Duplicate publication title'
ranks={'A':0,'B':1,'C':2,'未收录':3}
sections={'图像融合重点':0, '视觉相关':1, None:2}
venue_order=[(sections[v.get('recommendation')], ranks[v['ccf']]) for v in portal['venues']]
assert venue_order==sorted(venue_order), 'Venue recommendations must follow research relevance, then CCF grade'
assert all(v['ccf']=='A' for v in portal['venues'] if v.get('recommendation')=='图像融合重点')
assert [v['id'] for v in portal['venues'][:7]]==['tip','tpami','ijcv','tmm','cvpr','iccv','acmmm']
# Count the PDF rows, including every cross-listed journal's separate field entry.
listings=[(v['type'], row) for v in portal['venues'] for row in v['ccfListings']]
expected_counts={'期刊':{'A':37,'B':113,'C':145}, '会议':{'A':58,'B':132,'C':196}}
for kind, totals in expected_counts.items():
    assert Counter(row['rank'] for t,row in listings if t==kind)==totals, 'Incomplete CCF entries for '+kind
keys={(kind,row['area'],row['rank'],row['number']) for kind,row in listings}
assert len(keys)==len(listings) and len({row['area'] for _,row in listings})==10, 'Duplicate row or missing field'
assert sum(bool(v['ccfListings']) for v in portal['venues'])==677, 'Seventh edition has 677 unique venues'
for v in portal['venues']:
    assert bool(v['ccfListings'])==(v['ccf']!='未收录')
    if v['ccfListings']:
        assert any((r['area'],r['rank'],r['page'])==(v['ccfArea'],v['ccf'],v['ccfPage']) for r in v['ccfListings'])
    assert v['focus'] and set(v['focus']) <= set(portal['venueFocusOrder']), 'Unknown venue focus'
    assert (v['ccfPage'] is None)==(v['ccf']=='未收录')
    if v['ccfPage'] is not None: assert 1<=v['ccfPage']<=72 and v['ccfArea']
    if v['calendar']: assert v['calendar'] in {c['id'] for c in portal['conferences']}
    if v['guide']: assert urlsplit(v['guide']).scheme=='https'
    assert 'venue-'+v['id'] in pages['venues.html'].ids
# Important seventh-edition changes, independently checked against the supplied PDF.
for identity,grade in {'tmm':'A','iclr':'A','ijcai':'B','prcv':'C','tgrs':'B','tmi':'B','proc-ieee':'A','media':'C','information-fusion':'未收录'}.items():
    assert venue_by_id[identity]['ccf']==grade, identity+' classification mismatch'
for c in portal['conferences']:
    identity=c.get('venueId',c['id'].removesuffix('2027'))
    if identity in venue_by_id:
        assert venue_by_id[identity]['ccf']=='A'
        assert venue_by_id[identity]['type']=='会议'
    else:
        # Additional calendar venues are checked against the supplied formal PDF.
        assert c['ccfPage']=={'kdd':35,'sigir':35,'www':70,'chi':64,'uist':64}[identity]
        assert c['ccfArea']
    assert '#'+c['id'] in pages['calendar.html'].links, 'Conference shortcut missing'
for note in portal.get('calendarNotes',[]):
    assert note['referenceOnly'] and not note['events'], 'Reference notes must not create dates'
    assert note['id'] in pages['calendar.html'].ids and '#'+note['id'] in pages['calendar.html'].links
    assert note['ccf']==venue_by_id[note['id']]['ccf']
    assert note['id']+'2027@mmifusion.github.io' not in combined
assert 'DTSTART:20270123T115959Z' in (OUT/'downloads/icml2027-paper.ics').read_text()
assert 'DTSTART:20260702T000000Z' in (OUT/'downloads/vldb2027-202607-paper.ics').read_text()
assert 'DTSTART:20270202T010000Z' in (OUT/'downloads/vldb2027-202702-paper.ics').read_text()
assert 'DTSTART:20270225T115900Z' in (OUT/'downloads/icde2027-doctoral-submit.ics').read_text()
assert 'DTSTART:20270311T010000Z' in (OUT/'downloads/icde2027-round2-final.ics').read_text()
assert 'DTSTART:20270112T115900Z' in (OUT/'downloads/sigmod2027-demo.ics').read_text()
assert 'DTSTART:20270128T220000Z' in (OUT/'downloads/siggraph2027-paper.ics').read_text()
assert 'DTSTART:20270101T115959Z' in (OUT/'downloads/ieee-vr2027-revision.ics').read_text()
assert 'DTSTART:20270407T150000Z' in (OUT/'downloads/uist2027-paper.ics').read_text()
assert 'DTSTART:20270331T150000Z' in (OUT/'downloads/uist2027-abstract.ics').read_text()
assert 'DTSTART:20270409T150000Z' in (OUT/'downloads/uist2027-supp.ics').read_text()
assert 'DTSTART:20270312T115959Z' in (OUT/'downloads/iccv2027-paper.ics').read_text()
assert 'DTSTART:20270513T115959Z' in (OUT/'downloads/iccv2027-rebuttal-end.ics').read_text()
assert 'DTEND;VALUE=DATE:20270513' in (OUT/'downloads/iccv2027-rebuttal.ics').read_text()
assert 'DTSTART:20270401T115900Z' in (OUT/'downloads/ieee-vis2027-paper.ics').read_text()
assert 'DTSTART:20270122T115900Z' in (OUT/'downloads/sigir2027-paper.ics').read_text()
assert 'DTSTART:20270105T115900Z' in (OUT/'downloads/acl2027-arr.ics').read_text()
assert 'DTSTART:20270316T115900Z' in (OUT/'downloads/acl2027-commitment.ics').read_text()
assert 'DTEND;VALUE=DATE:20270219' in (OUT/'downloads/acl2027-response.ics').read_text()
assert 'DTEND;VALUE=DATE:20271113' in (OUT/'downloads/ieee-vis2027-main.ics').read_text()
assert 'DTSTART:20261218T115900Z' in (OUT/'downloads/www2027-resource-paper.ics').read_text()
assert 'DTSTART:20270212T115900Z' in (OUT/'downloads/sigir2027-resource-repro-paper.ics').read_text()
# CHI 和 KDD 采用 AoE 当日结束的边界；VLDB 演示赛道明确写了 23:59。
assert 'DTSTART:20270305T120000Z' in (OUT/'downloads/chi2027-video.ics').read_text()
assert 'DTSTART:20270105T120000Z' in (OUT/'downloads/kdd2027-artifact.ics').read_text()
assert 'DTSTART:20270504T115900Z' in (OUT/'downloads/vldb2027-demo-notice.ics').read_text()
assert 'DTSTART:20261223T180000Z' in (OUT/'downloads/iclr2027-registration-open.ics').read_text()
assert 'DTSTART:20261223T020000Z' in (OUT/'downloads/cvpr2027-workshop-notice.ics').read_text()
assert 'DTEND;VALUE=DATE:20270625' in (OUT/'downloads/cvpr2027-main.ics').read_text()
# Generated search links may point to deferred cards or native detail elements.
# Their target IDs must exist in the complete, server-rendered page.
library = json.loads((OUT/'data/resource-index.json').read_text())
assert len({row[2] for row in library}) == len(library), 'Duplicate search destination'
for category, title, href, keywords in library:
    assert category and title
    url = check_search_destination(category, href)
    if category == '论文阅读':
        assert url.scheme == 'https' and url.hostname == 'mp.weixin.qq.com'
    else:
        assert url.path in pages and (not url.fragment or unquote(url.fragment) in pages[url.path].ids), href
assert {row[2] for row in library if row[0]=='期刊推荐'}=={'venues.html#venue-'+v['id'] for v in portal['venues']}
assert sum(row[0]=='数据资源' for row in library)==len(datasets)
assert sum(row[0]=='论文阅读' for row in library)==len(articles)
assert {row[2] for row in library if row[0]=='评估指标' and row[2].startswith('metrics.html#definition-')} == {
    'metrics.html#definition-'+m['id'] for m in portal['metrics']
}
assert {'submission.html','about.html#updates','papers.html?saved=1'} <= {row[2] for row in library if row[0]=='站内服务'}
assert {'calendar.html#'+identity for identity in event_ids} <= {row[2] for row in library if row[0]=='会议日历'}
metric_tags = {row[2]:row[3] for row in library if row[0]=='评估指标'}
for item in portal['metrics']:
    tags = metric_tags['metrics.html#definition-'+item['id']]
    assert item['category'] in tags and item['subcategory'] in tags, item['id']
print(f'PASS: {len(library)} searchable resources and destinations.')
assert not errors, '\n'.join(errors)
print(f'PASS: {len(pages)} pages, {len(articles)} unique WeChat articles, all local links and anchors.')
print(f'PASS: {len(event_ids)} calendar events, UTC/all-day dates, resource identities and official source links.')
print(f'PASS: {len(datasets)} full dataset profiles, stable deep links and {len(provenance["images"])} original images.')
print(f'PASS: {len(venue_by_id)} venue profiles, PDF classifications, calendar associations and pending dates.')

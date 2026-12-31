#!/usr/bin/env python3
"""Build a dependency-free, progressively enhanced GitHub Pages website."""
import html
import hashlib
import re
import portal
import design
import palette_showcase
import type_studio
import community
import performance
import site_policy
import submission
import resource_search
from site_links import validate_page_links
import metric_catalog
import datasets as dataset_catalog
import json
import shutil
from pathlib import Path
from collections import Counter
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode, urljoin

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dist'
SITE = json.loads((ROOT / 'data/site.json').read_text())
DATA = json.loads((ROOT / 'data/articles.json').read_text())
STATS = json.loads((ROOT / 'data/article-stats.json').read_text())
ARTICLE_STATS = {r['id']:dict(r,snapshotDate=r.get('snapshotDate',STATS['snapshotDate'])) for r in STATS['records']}
COMMUNITY = json.loads((ROOT / 'data/community.json').read_text())
UPDATES = json.loads((ROOT / 'data/updates.json').read_text())
ARTICLES = DATA['articles']
E = lambda v: html.escape(str(v), quote=True)
ICONS = {
 'book':'<path d="M4 5h6a3 3 0 0 1 3 3v13a4 4 0 0 0-4-3H4zM22 5h-6a3 3 0 0 0-3 3v13a4 4 0 0 1 4-3h5z"/>',
 'data':'<ellipse cx="13" cy="6" rx="8" ry="3"/><path d="M5 6v13c0 4 16 4 16 0V6M5 12c0 4 16 4 16 0"/>',
 'chart':'<path d="M4 3v19h19M8 17v-5m6 5V7m6 10V4"/>',
 'people':'<circle cx="10" cy="8" r="4"/><path d="M2 22v-3a8 8 0 0 1 16 0v3M18 5a4 4 0 0 1 0 8m3 3a6 6 0 0 1 3 6"/>',
 'calendar':'<rect x="3" y="5" width="20" height="18" rx="2"/><path d="M3 11h20M8 2v6m10-6v6M8 15h2m5 0h3M8 19h2"/>',
 'journal':'<path d="M6 3h15v20H6a3 3 0 0 1 0-6h15M6 3a3 3 0 0 0-3 3v14M9 7h8m-8 4h6"/>',
 'grad':'<path d="m2 10 11-6 11 6-11 6zM6 13v6c5 4 9 4 14 0v-6M24 10v9"/>',
 'palette':'<path d="M13 3a10 10 0 1 0 0 20c5 0-1-6 3-6h3c7 0 4-14-6-14Z"/><circle cx="8" cy="10" r="1"/><circle cx="12" cy="7" r="1"/><circle cx="17" cy="9" r="1"/>',
 'megaphone':'<path d="m4 10 17-6v17L4 16zM7 17l2 6h4l-2-5M4 10H2v6h2"/>',
 'arrow':'<path d="M5 13h16m-6-6 6 6-6 6"/>',
 'clock':'<circle cx="13" cy="13" r="9"/><path d="M13 7v6l4 2"/>',
 'search':'<circle cx="11" cy="11" r="7"/><path d="m16 16 7 7"/>'
}
def icon(name):
    return f'<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICONS[name]}</svg>'
def ext(url, text, cls=''):
    return f'<a class="{cls}" href="{E(url)}" target="_blank" rel="noopener noreferrer">{text}<span aria-hidden="true">↗</span></a>'
def issue(kind):
    return SITE['repository']+'/issues/new?'+urlencode({'title':f'[{kind}] ', 'body':'名称：\n简介：\n官方来源链接：\n公众号文章链接（如有）：\n补充说明：'})

MODULES = [
 ('book','论文阅读','PAPERS','从问题、方法到实验，读懂研究进展。','papers.html',f'{len(ARTICLES)} 篇文章'),
 ('data','数据资源','DATASETS','按模态与任务，寻找适合的研究数据。',SITE['datasets'],f'{len(dataset_catalog.ITEMS)} 项资源 · 站内检索'),
 ('chart','评估指标','EVALUATION','关注融合质量、评价方法与下游任务。','metrics.html',f'{len(portal.P["metrics"])} 个指标 · 在线试算'),
 ('people','融合团队','RESEARCH GROUPS','从代表性成果，认识研究团队。','teams.html',f'{len(portal.P["teams"])} 个团队档案'),
 ('calendar','会议日历','CALENDAR','集中查看投稿节点与会议日程。','calendar.html',f'{len(portal.P["conferences"])} 场会议 · 日历下载'),
 ('journal','期刊推荐','PUBLICATION','优先浏览图像融合与视觉方向的期刊和会议。','venues.html',f'{len(portal.P["venues"])} 项刊会 · 可筛选对比'),
 ('grad','导师招生','OPPORTUNITIES','连接研究兴趣与下一段学术旅程。','opportunities.html',f'{len(portal.P["opportunities"])} 条招生信息'),
 ('palette','配色模板','DESIGN','让论文图表清晰，也让表达更美。','palettes.html',f'{sum(a["section"]=="配色与绘图" for a in ARTICLES)} 篇配色文章'),
 ('megaphone','广告合作','PARTNERSHIP','连接学术传播、活动宣传与科研品牌。','advertising.html','合作形式 · 联系咨询'),
]

def qr_cards():
    # CSS selects a square viewport from each unmodified supplied image.
    # Keep at least four modules of quiet zone around both QR patterns.
    return f'''<div class="qr-grid"><article class="qr-card"><a class="qr-image qr-official" href="assets/qr/wechat-official.png" target="_blank" rel="noopener noreferrer" aria-label="打开公众号二维码原图"><img src="assets/qr/wechat-official.png" width="1816" height="624" alt="多模态信息融合公众号二维码"><span class="qr-center-avatar" aria-hidden="true"><img src="assets/avatar.png" width="46" height="46" alt=""></span></a><div class="qr-copy"><p class="eyebrow">WECHAT OFFICIAL ACCOUNT</p><h3>关注公众号</h3><p>微信扫码关注「多模态信息融合」，阅读论文解读与研究资源。</p><div class="qr-actions"><a href="assets/qr/wechat-official.png" download="多模态信息融合-公众号二维码.png">保存二维码 ↓</a>{ext(SITE['wechat'],'阅读公众号')}</div></div></article><article class="qr-card"><a class="qr-image qr-contact" href="assets/qr/wechat-contact.png" target="_blank" rel="noopener noreferrer" aria-label="打开交流微信二维码原图"><img src="assets/qr/wechat-contact.png" width="820" height="1219" alt="交流微信 MMIFusion_ 的好友二维码"></a><div class="qr-copy"><p class="eyebrow">CONNECT WITH THE COMMUNITY</p><h3>加入学术交流</h3><p>扫码添加微信 <strong>{SITE['contact']}</strong>，咨询加入学术交流群。</p><div class="qr-actions"><a href="assets/qr/wechat-contact.png" download="多模态信息融合-交流微信二维码.png">保存二维码 ↓</a><button type="button" data-copy="{SITE['contact']}">复制微信号</button></div></div></article></div>'''

def connect_section():
    return f'''<section class="wrap connect-section" id="connect" aria-labelledby="connect-heading"><div class="section-heading"><div><p class="eyebrow">06 / RESEARCH IS BETTER TOGETHER</p><h2 id="connect-heading">一起读论文，也一起交流。</h2><p>关注公众号获取完整解读，添加交流微信认识同行。</p></div><a class="text-link" href="contribute.html">推荐资源 →</a></div>{qr_cards()}<p class="qr-help">电脑端使用微信扫一扫；手机端可点开原图长按识别，或保存后在微信扫一扫中从相册选择。</p></section>'''

def qr_dialog():
    return f'''<dialog class="qr-dialog" id="wechat-dialog" aria-labelledby="wechat-dialog-title" aria-describedby="wechat-dialog-help"><div class="qr-dialog-heading"><div><p class="eyebrow">MMIFUSION · STAY CONNECTED</p><h2 id="wechat-dialog-title">关注与交流</h2></div><button class="qr-dialog-close" type="button" data-qr-close aria-label="关闭扫码窗口" autofocus>×</button></div>{qr_cards()}<p class="qr-help" id="wechat-dialog-help">用微信扫一扫；手机端可点开原图，或保存后从微信相册识别。</p></dialog>'''

def nav_label(text):
    return f'<span class="nav-label">{E(text)}</span>'

def quick_search():
    digest = hashlib.sha256((ROOT/'data/resource-index.json').read_bytes()).hexdigest()[:12]
    return f'''<dialog id="quick-search" class="quick-search" aria-keyshortcuts="Control+k Meta+k" data-index="data/resource-index.json?v={digest}" data-search-src="assets/resource-search.js" aria-labelledby="quick-title">
<div class="quick-heading"><h2 id="quick-title">全站检索</h2><button type="button" class="quick-close" aria-label="关闭检索">×</button></div>
<label class="quick-field">{icon('search')}<input type="search" autocomplete="off" maxlength="160" aria-label="全站检索关键词" placeholder="搜论文、数据集、指标…" enterkeyhint="search" autofocus></label>
<div class="quick-body">
<div class="quick-start"><p>常用入口</p><div class="quick-paths">
<a href="papers.html?saved=1">{icon('book')}我的收藏</a><a href="calendar.html#agenda">{icon('calendar')}近期日程</a>
<a href="metrics.html#metric-lab">{icon('chart')}指标计算</a><a href="palettes.html#palette-studio">{icon('palette')}自定义色盘</a></div></div>
<p class="quick-state" role="status"></p><ul class="quick-results" aria-label="检索结果"></ul>
<button type="button" class="text-link" data-quick-retry hidden>重新加载</button>
</div><div class="quick-foot"><span>↑ ↓ 选择　回车打开</span><a class="text-link" data-quick-all href="resources.html#resource-search">进入学术资源 →</a></div>
</dialog>'''

def header(active, filename):
    nav=[('home','index.html','首页'),('submission','submission.html','我要投稿'),('resources','resources.html','学术资源'),('about','about.html','关于我们')]
    links=''.join(f'<a href="{E(url)}"'+(' aria-current="page"' if active==key else '')+(' target="_blank" rel="noopener noreferrer"' if url.startswith('https:') else '')+f'>{label}</a>' for key,url,label in nav)
    selected = {'fortune.html':'calendar.html'}.get(filename, filename)
    resource_links = ''.join(f'<a class="resource-item" href="{E(m[4])}"' + (' aria-current="page"' if selected == m[4] else '') + (' target="_blank" rel="noopener noreferrer"' if m[4].startswith('https:') else '') + f'>{m[1]}</a>' for m in MODULES)
    return f'''<a class="skip-link" href="#main">跳转到主要内容</a>
<div class="site-navigation"><div class="navigation-surface"><div class="reading-progress" aria-hidden="true"><span></span></div><header class="site-header"><div class="header-inner wrap">
<a class="brand" href="index.html" aria-label="多模态信息融合首页"><img src="assets/avatar.png" width="46" height="46" alt="多模态信息融合公众号头像"><span><strong>多模态信息融合</strong><small>MMIFUSION · OPEN RESEARCH</small></span></a>
<div class="header-return">{design.return_control()}</div>
<button class="menu-toggle" aria-label="打开导航" aria-expanded="false" aria-controls="primary-nav"><span class="menu-label">菜单</span><span aria-hidden="true">☰</span></button>
<nav id="primary-nav" aria-label="主导航">{links}</nav>
<a href="about.html#connect" class="button small wechat-link" data-qr-open>关注公众号 <span aria-hidden="true">＋</span></a></div></header><div class="resource-nav-shell">
<button type="button" class="column-step" data-step="-1" aria-label="上一组学术栏目" aria-controls="resource-nav" aria-disabled="true"></button>
<nav id="resource-nav" class="resource-nav wrap" aria-label="学术栏目"><span class="resource-indicator" aria-hidden="true"></span>{resource_links}<a class="resource-contribute" href="contribute.html">推荐资源 ＋</a></nav>
<button type="button" class="column-step" data-step="1" aria-label="下一组学术栏目" aria-controls="resource-nav"></button></div></div></div>'''

# Small inline navigation glyphs stay legible even when external services are offline.
FOOTER_GLYPHS = {
    'index':'<rect x="2.5" y="3" width="4.5" height="4.5" rx="1"/><rect x="9.5" y="3" width="4.5" height="4.5" rx="1"/><rect x="2.5" y="10" width="4.5" height="4.5" rx="1"/><rect x="9.5" y="10" width="4.5" height="4.5" rx="1"/>',
    'zhihu':'<path d="M13.8 9.5c-.4 2-2.5 3.5-5.1 3.5h-2l-3.1 2 .5-3C2.8 11.1 2 9.7 2 8c0-3.2 2.7-5.4 6.2-5.4s6 2 6 5.1"/><path d="M6 6.3h4.2L7 9.7h3.5"/>',
    'douyin':'<path d="M9.3 10.9V2.5h2c.3 2.3 1.6 3.6 3.7 4v1.9c-1.5-.2-2.8-.8-3.7-1.6v4.3A4 4 0 1 1 7 7.2v2.1a1.8 1.8 0 1 0 2.3 1.6Z"/>',
    'rednote':'<path d="M8.4 4.5C6.3 3.3 4.1 3.3 2 3.7v9c2.2-.4 4.4-.4 6.4.9 2-1.3 4.2-1.3 6.1-.9v-9c-2.1-.4-4.1-.3-6.1.8Zm0 0v8.7"/>',
    'wechat':'<path d="M8.3 11.5a6.6 6.6 0 0 1-2.9-.2L3 12l.6-1.9C2.4 9.2 2 8.4 2 7.1c0-2.7 2.4-4.8 5.4-4.8 2.2 0 4.2 1.1 5 3"/><path d="M15.4 10.7c0 1.1-.4 1.9-1.2 2.6l.4 1.6-2-.8c-2.5.5-4.9-.9-4.9-3.4 0-2 1.8-3.6 3.9-3.6s3.8 1.5 3.8 3.6Z"/>',
    'github':'<circle cx="4.5" cy="3.8" r="1.8"/><circle cx="4.5" cy="13" r="1.8"/><circle cx="12.5" cy="5.2" r="1.8"/><path d="M4.5 5.8v5.3m8-4.1c0 3.2-2.5 4-5.1 4.1"/>',
}

def footer_glyph(key):
    return f'<svg viewBox="0 0 17 17" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true">{FOOTER_GLYPHS[key]}</svg>'

def footer():
    # 沿用站点首发年份，末年取最近的北京时间发布记录，跨时区构建结果相同。
    first, last = (datetime.fromisoformat(entry['time']).year for entry in (UPDATES[-1], UPDATES[0]))
    years = str(first) if first == last else f'{first}-{last}'
    profiles = ''.join(f'<a href="{E(p["url"])}" target="_blank" rel="noopener noreferrer">{footer_glyph(p["id"])}{nav_label(p["name"])}</a>' for p in SITE['socialProfiles'])
    latest = E(DATA['latestArticleDate'].replace('-','.'))
    return f'''<footer class="site-footer" id="site-footer"><div class="wrap footer-inner">
<div class="footer-navigation footer-nav">
<nav class="footer-index" aria-label="页脚站内索引"><span class="footer-index-label">{footer_glyph("index")}站内索引</span><a href="papers.html" title="文章索引更新至 {latest}">{nav_label("文章目录")}</a><a href="resources.html">{nav_label("学术资源")}</a><a href="submission.html">{nav_label("我要投稿")}</a><a href="about.html#updates">{nav_label("更新日志")}</a><a href="about.html">{nav_label("关于我们")}</a></nav>
<nav class="footer-social" aria-label="社交平台与社区">{profiles}<a href="about.html#connect" data-qr-open aria-label="公众号，扫码关注与交流">{footer_glyph("wechat")}{nav_label("公众号")}</a><a href="{E(SITE['github'])}" target="_blank" rel="noopener noreferrer">{footer_glyph("github")}{nav_label("GitHub")}</a></nav>
</div>
<div class="footer-identity"><a class="footer-brand" href="index.html"><img src="assets/avatar.png" width="32" height="32" alt=""><strong class="nav-label">{E(SITE['name'])}</strong></a><span class="footer-tagline">一起读论文、找资源，探索多模态研究。</span><small class="footer-copyright">© {years} <span class="footer-owner">公众号「{E(SITE['name'])}」</span><span class="footer-rights-short" aria-hidden="true">版权所有</span></small>
</div>
</div></footer>'''

def page(filename, title, body, active='resources', description=None, extras=''):
    if filename=='calendar.html':
        extras += '<link rel="stylesheet" href="assets/calendar-nav.css"><script src="assets/calendar-agenda.js" defer></script>'
    if filename == 'papers.html' or 'class="article-stat-wrap"' in body:
        extras += '<link rel="stylesheet" href="assets/article-stats.css">'
    if description is None:
        intro = re.search(r'<p class="page-description">([^<]+)</p>', body)
        description = html.unescape(intro.group(1)) if intro else SITE['description']
    canonical=SITE['url']+'/' + ('' if filename=='index.html' else filename)
    doc=f'''<!doctype html><html lang="zh-CN" class="no-js"><head><meta charset="utf-8">{site_policy.meta(filename)}<meta name="viewport" content="width=device-width,initial-scale=1"><title>{E(title)} · 多模态信息融合</title><meta name="description" content="{E(description)}"><meta name="theme-color" content="#11162e"><script>{site_policy.BOOTSTRAP}</script><link rel="canonical" href="{canonical}"><meta property="og:title" content="{E(title)} · 多模态信息融合"><meta property="og:description" content="{E(description)}"><meta property="og:type" content="website"><meta property="og:url" content="{canonical}"><meta property="og:image" content="{SITE['url']}/assets/avatar.png"><link rel="icon" href="assets/avatar.png" type="image/png"><link rel="apple-touch-icon" href="assets/avatar.png"><link rel="stylesheet" href="assets/site.css"><script src="assets/site.js" defer data-fallback="site" data-nav-prefetch="{E(site_policy.PREFETCH)}"></script></head><body class="page-{filename.removesuffix('.html')}">{header(active, filename)}{community.daily_bar()}<main id="main">{body}</main>{footer()}{qr_dialog()}{quick_search()}{community.luck_dialog()}<div id="toast" role="status" aria-live="polite"></div></body></html>'''
    doc=doc.replace('</head>', performance.page_styles(extras)+'</head>')
    # 无脚本时的隐藏规则放在页面样式之后，避免按钮或筛选框显示却无法使用。
    doc=doc.replace('</head>', '<noscript><style>.collection-controls,.menu-toggle,.directory-toolbar,[data-palette-controls],.calendar-tools label,.compare-check,.comparison-bar,.bookmark-button,.measure-content,.contribution-form,.submission-preview,.hero-search,.calendar-view-options{display:none}@media(max-width:640px){.header-inner{height:auto;min-height:72px;flex-wrap:wrap;padding-block:12px}.header-inner nav{position:static;display:flex;flex-direction:row;flex-wrap:wrap;padding:0;box-shadow:none;border:0;margin:0}.header-inner nav a{font-size:12px;padding:8px}.header-inner nav a[aria-current]:after{bottom:2px}}</style></noscript></head>')
    doc=performance.images(doc)
    # Match each document to its exact JS/CSS, including across rolling Pages caches.
    doc=re.sub(r'((?:href|src|data-actions-src|data-worker-src|data-search-src)=")(?P<asset>assets/[^"?]+\.(?:css|js|woff2))"',
        lambda m: m.group(1)+m.group('asset')+'?v='+hashlib.sha256((ROOT/m.group('asset')).read_bytes()).hexdigest()[:12]+'"', doc)
    if filename=='404.html':
        doc=doc.replace('<head>', '<head><meta name="robots" content="noindex">')
        # Pages serves this document at arbitrary paths. Keep fragment links on the
        # requested page and resolve site assets and navigation from the site root.
        doc=re.sub(r'(\s(?:href|src|data-original-src|data-search-src|data-index)=")(?!#)([^"]+)(")',
                   lambda m: m[1]+urljoin('/',m[2])+m[3], doc)
    validate_page_links(doc, filename)
    (OUT/filename).write_text(doc)

def modules():
    return '<div class="module-grid">'+''.join(f'''<a class="module" href="{E(url)}" {'target="_blank" rel="noopener noreferrer"' if url.startswith('https:') else ''}><div class="module-top">{icon(i)}<span class="module-number">0{n+1}</span></div><h3>{name}<span aria-hidden="true">↗</span></h3><p>{desc}</p><div class="module-foot"><span>{en}</span><small>{status}</small></div></a>''' for n,(i,name,en,desc,url,status) in enumerate(MODULES))+'</div>'

def article_statistics(a):
    record=ARTICLE_STATS.get(a['id'],{})
    fields=[('reads','阅读量'),('likes','点赞量'),('watching','推荐'),('favorites','收藏')]
    available=[(key,label) for key,label in fields if record.get(key) is not None]
    if not available: return '',ext(a['url'],E(a['title']))
    panel_id='article-stats-'+a['id']
    cells=''.join(f'<div data-stat-metric="{key}"><dt'+(' title="原表在看数"' if key=='watching' else '')+f'>{label}</dt><dd>{record[key]:,}</dd></div>' for key,label in available)
    date=record['snapshotDate'].replace('-','.')
    panel=f'''<button type="button" class="article-stat-toggle" aria-controls="{panel_id}" aria-expanded="false">查看数据 <span aria-hidden="true">⌄</span></button><div class="article-stat-panel" id="{panel_id}" role="tooltip"><dl class="article-stat-values" style="--stat-count:{len(available)}">{cells}</dl><div class="article-stat-source"><span>公众号数据 · {date}</span><span>右侧星标为本站收藏</span></div></div>'''
    title=ext(a['url'],E(a['title']),'article-title-link').replace(' target=',f' aria-describedby="{panel_id}" target=',1)
    return panel,title

def row(a, *, first_page_end=False):
    panel,title=article_statistics(a)
    extra = ' data-first-page-end' if first_page_end else ''
    aliases = resource_search.school_aliases(a['title'])
    if aliases:
        extra += f' data-article-aliases="{E(aliases)}"'
    return f'''<article class="article-row" data-article-id="{a['id']}"{extra} data-article-venue="{E(a['venue'])}" data-article-topics="{E(json.dumps(a['topics'],ensure_ascii=False,separators=(',',':')))}"><div class="article-date"><time datetime="{a['date']}">{a['date'].replace('-','.')}</time><span>{E(a['section'])}</span></div><div class="article-body"><div class="article-tags">{''.join('<span>'+E(t)+'</span>' for t in a['topics'])}</div><div class="article-stat-wrap"><h3>{title}</h3>{panel}</div></div><button class="bookmark-button" data-bookmark="{a['id']}" aria-pressed="false" aria-label="收藏文章">☆<span>收藏</span></button></article>'''

def reading_list_dialog():
    return '''<dialog class="reading-list-dialog" id="reading-list" aria-labelledby="reading-list-title">
<div class="quick-heading"><h2 id="reading-list-title">我的收藏</h2><button type="button" class="quick-close" aria-label="关闭收藏管理" autofocus>×</button></div>
<div class="shelf-body"><div class="shelf-total"><div><strong data-shelf-total>0</strong> 篇文章<p>包含各页收藏，不受当前筛选影响。</p></div><button type="button" class="text-link" data-shelf-view>查看全部 →</button></div>
<div class="shelf-actions">
<button type="button" data-shelf-markdown><strong>导出阅读清单 ↓</strong><small>Markdown · 标题、日期和原文链接</small></button>
<button type="button" data-shelf-backup><strong>备份收藏 ↓</strong><small>JSON · 换设备时可导入</small></button></div>
<div class="shelf-import"><h3>从备份导入</h3>
<p>选择本站导出的 JSON 文件，核对后再合并。只添加新收藏，已有收藏会保留。文件仅在本机读取。</p>
<input type="file" accept=".json,application/json" data-shelf-file hidden>
<button type="button" class="button secondary" data-shelf-choose>选择备份文件</button>
<p role="status" data-shelf-status></p><ul data-shelf-preview hidden></ul>
<button type="button" class="button primary" data-shelf-merge hidden>合并收藏</button></div></div></dialog>'''


def collection(items, scope='all', filterable=True):
    page_size = 50 if scope == 'all' else 12
    rows = ''.join(row(a, first_page_end=(index == page_size)) for index, a in enumerate(items, 1))
    sections=Counter(a['section'] for a in items)
    topic_counts=Counter(t for a in items for t in a['topics'])
    # Use the same journal and conference labels as the resource index.
    venue_aliases=resource_search.article_venue_aliases(portal.P['venues'])
    canonical={alias:name for name,aliases in venue_aliases.items() for alias in aliases}
    venues=sorted({canonical.get(a['venue'],a['venue']) for a in items if a['venue']})
    venue_options=''.join(f'<option value="{E(name)}" data-aliases="{E(",".join(venue_aliases.get(name, [])))}">{E(name)}</option>' for name in venues)
    controls=''
    if filterable:
        options=lambda entries: ''.join(f'<option value="{E(s)}">{E(s)}</option>' for s in entries)
        tabs=''.join(f'<button type="button" data-section="{E(s)}" aria-pressed="false">{E(s)} <span>{n}</span></button>' for s,n in sections.items())
        manage = '<button type="button" id="reading-list-open" aria-haspopup="dialog" aria-controls="reading-list" hidden>收藏管理 <span>0</span></button>' if scope=='all' else ''
        jump = '<label class="select-label archive-jump">页码<select id="archive-page" aria-label="选择文章页码" disabled></select></label>' if scope == 'all' else ''
        controls=f'''<div class="collection-controls"><div class="search-and-sort"><label class="search-input">{icon('search')}<input type="search" id="article-search" placeholder="搜论文、方法或学校" autocomplete="off" aria-label="搜索文章"><kbd>/</kbd></label><label class="select-label">排序<select id="sort-order"><option value="newest">最新发布</option><option value="oldest">最早发布</option></select></label>{jump}</div><div class="filter-line"><label>研究方向<select id="topic-filter"><option value="">全部方向</option>{options(sorted(topic_counts))}</select></label><label>会议 / 期刊<select id="venue-filter"><option value="">全部会议期刊</option>{venue_options}</select></label><div class="saved-actions"><label class="saved-filter"><input type="checkbox" id="saved-only">只看收藏</label>{manage}<button class="reset-button" type="button" id="reset-filters">重置筛选 ↺</button></div></div><div class="section-tabs" aria-label="文章类型"><button type="button" data-section="" class="active" aria-pressed="true">全部 <span>{len(items)}</span></button>{tabs}</div></div>'''
    heading = '<h2 class="sr-only">文章列表</h2>' if scope == 'all' else ''
    summary = f'<p id="result-count" role="status" aria-live="polite">共 {len(items)} 篇文章</p>'
    if scope == 'all':
        synced = datetime.fromisoformat(DATA['syncedAt'])
        if synced.utcoffset() is None:
            raise ValueError('文章同步时间必须包含时区')
        beijing = synced.astimezone(timezone(timedelta(hours=8)))
        summary = (f'<div class="archive-summary-meta">{summary}'
                   f'<p class="archive-sync">{icon("clock")}最近同步 '
                   f'<time data-article-sync datetime="{beijing.isoformat()}">{beijing:%Y.%m.%d %H:%M}</time>'
                   f'<small>（北京时间）</small></p></div>')
    return f'''<section class="collection" data-scope="{scope}" data-page-size="{page_size}">{heading}{controls}<div class="result-summary" id="article-results" tabindex="-1">{summary}<span>标题直达公众号 · 右侧星标仅保存在当前浏览器</span></div><div id="article-list">{rows}</div><div id="empty-results" class="empty-state" hidden>{icon('search')}<h3>没有找到匹配的文章</h3><p>试试方法名、研究方向，或缩短关键词。</p><button type="button" class="button secondary" data-reset>清除筛选</button><a class="text-link archive-global" href="resources.html#resource-search" hidden>在全站检索 →</a></div><div class="pagination" id="pagination" hidden><button class="button secondary" id="prev-page">← 上一页</button><select id="page-info" aria-label="跳转到文章页"></select><button class="button secondary" id="next-page">下一页 →</button></div></section>'''

def title_block(en, title, desc, current=None):
    current = current or title
    parents = [('index.html', '首页')]
    if current not in ('学术资源', '关于我们', '推荐资源'):
        parents.append(('resources.html', '学术资源'))
    if current == '投稿日历':
        parents.append(('calendar.html', '会议日历'))
    trail = ''.join(f'<a href="{href}">{label}</a><span aria-hidden="true">/</span>' for href, label in parents)
    return f'<div class="page-heading wrap"><nav class="breadcrumb" aria-label="面包屑导航">{trail}<span aria-current="page">{E(current)}</span></nav><p class="eyebrow">{en}</p><h1>{title}</h1><p class="page-description">{desc}</p></div>'

def home():
    stats=f'<div class="wrap community-stats"><div><strong>{len(ARTICLES)}<span>篇</span></strong><p>公众号文章，持续积累</p></div><div><strong>{len(MODULES):02d}<span>个</span></strong><p>栏目连接研究每一步</p></div><div><strong>03<span>类</span></strong><p>方向专题，从问题出发</p></div><a href="about.html#members"><img src="assets/avatar.png" width="48" height="48" alt=""><span>一个热爱分享的研究社区<strong>认识多模态信息融合 ↗</strong></span></a></div>'
    return design.hero(len(ARTICLES))+stats+portal.deadline_strip()+community.fortune_teaser()+palette_showcase.showcase()+design.reading_room(ARTICLES)+design.research_paths(ARTICLES)+portal.dataset_showcase()+design.tool_spotlight()+community.ranking(ARTICLES)+f'<section class="wrap section" id="explore"><div class="section-heading"><div><p class="eyebrow">05 / YOUR RESEARCH COMPANION</p><h2>研究的每一步，都有一个入口。</h2><p>找论文、做实验、准备投稿，或认识下一位同行。</p></div><a class="text-link" href="resources.html">全部资源 ↗</a></div>{modules()}</section>'+connect_section()

def resources():
    digest = hashlib.sha256((ROOT/'data/resource-index.json').read_bytes()).hexdigest()[:12]
    search = f'''<section class="resource-search" id="resource-search" data-index="data/resource-index.json?v={digest}" hidden>
<h2>全站检索</h2><div class="resource-search-inputs"><label>关键词<input type="search" placeholder="论文、数据集、指标、色值或站内服务" id="resource-query"></label>
<label>栏目<select id="resource-kind"><option value="">全部栏目</option>{''.join(f'<option>{E(module[1])}</option>' for module in MODULES)}<option>站内服务</option></select></label></div>
<p class="resource-search-count" role="status"></p><ul></ul><button class="button secondary" type="button" data-more hidden>更多结果 ↓</button><button class="button secondary" type="button" data-retry hidden>重新加载</button></section>'''
    return title_block('THE RESOURCE DIRECTORY','学术资源导航','跨栏目查找论文与工具，或从下方目录进入专题。','学术资源')+f'<section class="wrap section compact-top">{search}{modules()}</section>'

def palette_cards(records, basic=False):
    guides, guide_ids, entries = [], {}, []
    cards, archive = [], []
    for index, record in enumerate(records, 1):
        stem = 'palette-basic-' + record['id'] if basic else f'palette-{index}'
        signature = (record['tips'], tuple(record['roles']), tuple(record['uses']), record['style'], record['background'], record['note'])
        if signature not in guide_ids:
            guide_ids[signature] = len(guides)
            guides.append({key: record[key] for key in ('tips', 'roles', 'uses','style','background','note')})
        # 同一风格的说明共用一份，保留手工命名、色号与原始下载编号。
        entries.append([stem, record['family'], record['name'], guide_ids[signature]])
        colors = ', '.join(record['colors'])
        meta = E(record['family']) + ' · ' + E(record['style'])
        if index <= 12:
            swatches = ''.join(f'<button type="button" data-copy="{color}" style="--swatch:{color}"><span>{color}</span></button>'
                               for color in record['colors'])
            uses = ''.join(f'<span>{E(use)}</span>' for use in record['uses'])
            cards.append(f'''<article class="palette-card" id="{stem}" tabindex="-1" data-palette-card data-family="{E(record['family'])}" data-style="{E(record['style'])}"><div class="swatches">{swatches}</div><div class="palette-info"><div class="palette-meta"><span>{meta}</span><span>{E(record['background'])}</span></div><h3>{E(record['name'])}</h3><p>{E(record['note'])}</p><div class="palette-use-tags">{uses}</div><details class="palette-details"><summary>色值详情与使用建议 <span aria-hidden="true">＋</span></summary><noscript><p>{E(record['tips'])} <a href="downloads/{stem}.json">查看 RGB、建议字色与对比度 →</a></p></noscript></details><div class="palette-actions"><button class="text-link" data-copy="{colors}">复制整组色值</button><a href="downloads/{stem}.svg" download>SVG 色板 ↓</a><a href="downloads/{stem}.json" download>JSON 色值 ↓</a></div></div></article>''')
        else:
            # With scripts disabled this is a readable, fully anchored swatch archive.
            # With scripts enabled the browser skips parsing its off-page DOM.
            swatches = ''.join(f'<span style="--swatch:{color}">{color}</span>' for color in record['colors'])
            archive.append(f'''<article class="palette-card" data-palette-card id="{stem}"><div class="palette-info"><h3>{E(record['name'])}</h3><p>{meta} · {E(record['background'])} · {E(record['note'])}</p><div class="palette-values">{swatches}</div><p>{E(' · '.join(record['uses']))} · {E(record['tips'])}</p><div class="palette-actions"><a href="downloads/{stem}.svg" download>SVG 色板 ↓</a><a href="downloads/{stem}.json" download>JSON 色值与使用建议 ↓</a></div></div></article>''')
    def json_script(attribute, data):
        encoded = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
        return f'<script type="application/json" {attribute}>{encoded}</script>'

    # 每页的色号由对应卡片提供，无脚本目录和检索共用同一份颜色。
    blocks = [json_script('data-palette-guides', guides), '<div class="palette-grid">' + ''.join(cards) + '</div>']
    for start in range(0, len(entries), 12):
        blocks.append(json_script('data-palette-records', entries[start:start+12]))
        if start:
            fallback = ''.join(archive[start-12:start])
            blocks.append('<noscript data-palette-archive><div class="palette-grid" style="margin-top:24px">' + fallback + '</div></noscript>')
    return ''.join(blocks)

def palette_assets():
    return ('<link rel="stylesheet" href="assets/palette-workspace.css">'
            '<script src="assets/palettes.js" data-actions-src="assets/reader-actions.js" defer data-fallback="palettes"></script>' + palette_showcase.ASSETS
            + '<script src="assets/font-studio.js" defer></script>')

def palette_studio():
    # 首屏直接排好三行色卡，脚本只填入颜色，避免图廊整块下移。
    cells = '<button type="button"><small></small><span></span></button>' * 5
    groups = ''.join(
        f'<div class="studio-group"><div class="studio-group-head"><h3>{name}</h3><span>{guide}</span>'
        f'<button type="button" class="studio-copy-row">复制本排</button></div><div class="studio-swatches">{cells}</div></div>'
        for name, guide in [('原色色阶', '由浅到深'), ('对比色阶', '互补色相 · 180°'), ('邻近色组', '相邻色相 · −40° 至 +40°')]
    )
    return '''<section class="wrap palette-studio" id="palette-studio" data-palette-studio aria-labelledby="studio-heading" inert>
<div class="studio-settings">
<h2 id="studio-heading">用自己的颜色生成色阶</h2>
<p id="studio-instructions">在盘内拖动取色，绕圆心切换色相，越靠中心颜色越淡。</p>
<div class="studio-dial">
  <div class="studio-ring" data-studio-ring role="slider" tabindex="0" aria-label="色盘，色相与饱和度" aria-valuemin="0" aria-valuemax="359" aria-valuenow="0" aria-describedby="studio-instructions studio-keys">
    <i class="studio-indicator" aria-hidden="true"></i>
  </div>
</div>
<span class="sr-only" id="studio-keys">左右方向键调整色相，上下方向键调整饱和度。按住 Shift 可增大步长。</span>
<div class="studio-inputs">
  <label class="studio-native">系统取色<span class="studio-native-trigger">取色<input type="color" value="#4978AE" data-studio-picker aria-label="打开系统取色器"></span></label>
  <label class="studio-hex">HEX / RGB 色值<input type="text" value="#4978AE" maxlength="32" spellcheck="false" autocomplete="off" autocapitalize="characters" aria-describedby="studio-validation" data-studio-hex></label>
  <div class="studio-sliders"><label>饱和度 <span data-studio-s-value></span><input type="range" min="0" max="100" data-studio-s></label><label>明度 <span data-studio-l-value></span><input type="range" min="0" max="100" data-studio-l></label></div>
</div>
<p class="studio-validation" id="studio-validation" role="status" data-studio-status></p>
</div>
<div class="studio-output">
  <div data-studio-swatches>''' + groups + '''</div>
  <div class="studio-actions"><button type="button" class="button primary" data-studio-copy data-copy-feedback="已复制三组配色，共 15 个色值">复制全部 15 色</button><button type="button" class="text-link" data-studio-share data-copy data-copy-feedback="已复制当前配色链接">复制配色链接</button><button type="button" class="text-link" data-studio-download>下载 SVG ↓</button><button type="button" class="text-link" data-studio-match>找相近基础色 →</button></div>
</div></section>'''

def palette_section(basic=False):
    records=COMMUNITY['basicPalettes' if basic else 'palettes']
    section_id='basic-palettes' if basic else 'combined-palettes'
    kind='basic' if basic else 'meeting'
    title='基础色系，从浅到深。' if basic else '组会配色，搭配即用。'
    nfamilies=len(COMMUNITY['paletteLibrary']['families'])
    nstyles=len(COMMUNITY['paletteLibrary']['basicStyles' if basic else 'meetingStyles'])
    subtitle=f'{nfamilies} 个色系 × {nstyles} 种风格，每组 5 个色阶。从左到右由浅入深，点击色块复制 HEX。' if basic else f'{nfamilies} 个主色系 × {nstyles} 种搭配，覆盖方法对比、框架图、重点强调与深色幻灯；按用途挑选。'
    filters=[]
    for key,label,values in [('family','色系',COMMUNITY['paletteLibrary']['families']),('style','风格',COMMUNITY['paletteLibrary']['basicStyles' if basic else 'meetingStyles']),('use','用途',list(dict.fromkeys(u for p in records for u in p['uses'])))]:
        opts=''.join(f'<option value="{E(v)}">{E(v)}</option>' for v in values)
        filters.append(f'<label>{label}<select data-palette-filter="{key}"><option value="">全部{label}</option>{opts}</select></label>')
    picks=['明度等阶','灰阶印刷','柔雾','深邃'] if basic else ['白底曲线','正负偏差','模块流程','深色演示']
    quick=''.join(f'<button type="button" data-palette-style="{s}" aria-pressed="false">{s}</button>' for s in picks)
    toolbar=f'<div class="palette-toolbar" data-palette-controls><label class="palette-search"><span>搜索配色</span><input type="search" data-palette-search-input placeholder="名称、用途、HEX 或 RGB" aria-label="搜索{title[:4]}"></label>{"".join(filters)}<button type="button" data-palette-reset class="text-link">重置</button><div class="palette-picks" role="group" aria-label="常用风格">{quick}</div><p data-palette-count aria-live="polite"></p></div>'
    pagination='<nav class="palette-pagination" aria-label="'+('基础色系' if basic else '组会配色')+'分页" data-palette-pagination tabindex="-1" hidden><button class="button secondary" data-palette-prev>← 上一页</button><span data-palette-page-label aria-live="polite"></span><button class="button secondary" data-palette-next>下一页 →</button></nav>'
    empty='<div class="empty-state" data-palette-empty hidden><h3>没有匹配的配色</h3><p>试试其他色系、用途或关键词。</p><button class="button secondary" data-palette-reset>清除筛选</button></div>'
    return f'<section class="wrap section compact-top palette-series" id="{section_id}" data-palette-library><div class="section-heading"><div><p class="eyebrow">{len(records)} COLOR SETS</p><h2>{title}</h2><p>{subtitle}</p></div><a class="button secondary" href="downloads/palettes-{kind}.zip" download>下载本系列 ↓</a></div>{toolbar}{pagination}{palette_cards(records,basic)}{empty}{pagination}</section>'

def palettes():
    items=[a for a in ARTICLES if a['section']=='配色与绘图']
    basic_count=len(COMMUNITY['basicPalettes']);meeting_count=len(COMMUNITY['palettes'])
    family_count=len(COMMUNITY['paletteLibrary']['families'])
    overview=f'''<section class="wrap palette-library-intro"><div><p class="eyebrow">A COLOR LIBRARY FOR YOUR RESEARCH</p><h2>从一个色阶，到整场组会。</h2><p>基础色系负责层级，组会配色负责区分。先选色系，再选用途，找到适合你的那一组。</p></div><div class="palette-library-totals"><div><strong>{len(COMMUNITY['basicPalettes'])}</strong><span>基础色系</span></div><div><strong>{len(COMMUNITY['palettes'])}</strong><span>组会配色</span></div><div><strong>{family_count}</strong><span>色系分组</span></div></div></section>'''
    downloads=f'''<aside class="wrap palette-library-download"><div><strong>整套配色，一次带走。</strong><p>包含全部 SVG、HEX / RGB、使用建议与建议字色，便于直接用于图表和幻灯片。</p></div><div><a href="downloads/palettes-all.zip" download class="button primary">下载全部 {basic_count+meeting_count} 组 ↓</a><a class="text-link" href="downloads/palettes-all.csv" download>CSV 色值表 ↓</a><a class="text-link" href="downloads/palettes-all.json" download>整库 JSON ↓</a></div></aside>'''
    return title_block('COLOR & SCIENTIFIC DESIGN','配色模板','好的图表，让方法和结果更容易被理解。')+palette_studio()+palette_showcase.showcase(link_to_library=False)+type_studio.studio()+overview+f'''<nav class="wrap palette-section-links" aria-label="配色系列"><a class="text-link" href="#basic-palettes">基础色系 · {basic_count} ↓</a><a class="text-link" href="#combined-palettes">组会配色 · {meeting_count} ↓</a><a class="text-link" href="#palette-reading">论文配色阅读 ↓</a></nav>'''+downloads+palette_section(True)+palette_section()+'''<div class="wrap palette-library-note"><p>浅色更适合填充；细线与小字优先使用深色。曲线图同时搭配线型、标记和图例，投影前检查实际显示效果。</p><p>配色由本站原创搭配与扩展，覆盖常用色相及中性色；论文中的实际配色案例见下方文章。</p></div>'''+portal.downloads()+f'''<section class="wrap section compact-top" id="palette-reading"><div class="section-heading"><div><p class="eyebrow">LEARN FROM THE PAPERS</p><h2>论文模型图与配色阅读</h2></div></div>{collection(items,'palettes')}</section>'''

def community_members():
    cards=[]
    for member in SITE['members']:
        state=member['status']
        status={'active':'已激活','activating':'激活中','departed':'已退出'}[state]
        note='<p>“感谢参与”</p>' if state=='departed' and not member.get('quote') else ''
        thanks=' | 感谢参与' if member.get('thanks') else ''
        quote=f'<p class="member-quote">“{E(member["quote"])}”{thanks}</p>' if member.get('quote') else ''
        theme=member.get('theme','violet') if state=='active' else state
        cards.append(f'<li class="member-card member-{state}" data-member-state="{state}" data-member-theme="{E(theme)}"><span class="member-avatar" aria-hidden="true">{E(member["name"][0])}</span><div class="member-copy"><h3>{E(member["name"])}</h3>{quote}{note}</div><span class="member-status">{status}</span></li>')
    return '<section class="community-members" id="members" aria-labelledby="members-heading"><h2 id="members-heading">团队成员</h2><p>我们是去中心化的管理，账号由多个学校的兴趣小组成员构成。微信公众号所有权由在坚持更新的全体成员共同拥有，享受一切权益。为读者提供更好的学术环境！</p><ol class="member-grid">'+''.join(cards)+'</ol></section>'

def content_updates():
    updates = UPDATES
    datasets = json.loads((ROOT/'data/dataset-updates.json').read_text())
    dataset_repo = json.loads((ROOT/'data/datasets-provenance.json').read_text())['sourceRepository']

    def entry(item, heading='h3', repository=SITE['repository']):
        date, clock = item['time'].split('T')
        points = [f'<li>{E(change)}</li>' for change in item['changes']]
        if heading == 'h3' and len(points) > 5:
            body = (f'<ul>{"".join(points[:3])}</ul><details class="update-more">'
                    f'<summary><span>另有 {len(points)-3} 项更新</span><span>收起其余更新</span></summary>'
                    f'<ul>{"".join(points[3:])}</ul></details>')
        else:
            body = f'<ul>{"".join(points)}</ul>'
        source = ''
        if item.get('commit'):
            url = repository + '/commit/' + item['commit']
            source = (f'<a class="update-source-link" href="{E(url)}" target="_blank" rel="noopener noreferrer" '
                      f'aria-label="{E(item["title"])}，查看对应版本">查看改动 ↗</a>')
        return (f'<li class="update-entry"><div class="update-stamp"><time datetime="{E(item["time"])}">'
                f'{E(date)} <span>{E(clock[:8])}</span></time>{source}</div>'
                f'<div><{heading}>{E(item["title"])}</{heading}>{body}</div></li>')

    def archive(items, prefix, label, summary, css_class, repository, description=''):
        if not items:
            return ''
        by_day = {}
        for item in items:
            by_day.setdefault(item['time'][:10], []).append(item)
        jumps = ''.join(f'<a href="#{prefix}-{day}">{day[5:]}</a>' for day in by_day)
        days = ''.join(
            f'<section class="update-day" id="{prefix}-{day}"><h3>{day} <small>{len(day_items)} 条</small></h3>'
            f'<ol class="update-list">{"".join(entry(item, "h4", repository) for item in day_items)}</ol></section>'
            for day, day_items in by_day.items())
        intro = f'<p>{E(description)}</p>' if description else ''
        return (f'<details class="{css_class}"><summary>{summary}（{len(items)} 条）</summary>{intro}'
                f'<nav class="update-date-nav" aria-label="{label}">{jumps}</nav>{days}</details>')

    visible = updates[:3]
    site_archive = archive(updates[3:], 'updates-on', '按日期浏览主站更新', '更早的主站更新',
                           'update-history', SITE['repository'])
    dataset_archive = archive(datasets, 'dataset-updates-on', '按日期浏览数据资源独立站更新',
                              '数据资源独立站与迁移', 'dataset-update-history', dataset_repo,
                              '这里记录了并入主站前的 35 次更新，以及迁移后让旧链接继续可用的 1 次改动。')
    return f'''<section class="content-updates" id="updates" aria-labelledby="updates-heading">
      <header class="update-heading"><h2 id="updates-heading">内容更新日志</h2><span>主站 {len(updates)} 条 · 数据资源旧站 {len(datasets)} 条 · <span>北京时间</span></span></header>
      <div class="update-tools" role="search" aria-label="查找网站更新" hidden>
        <input id="update-query" type="search" aria-label="搜索更新内容或日期" placeholder="搜索更新，如公式、配色、{E(updates[0]['time'][:7])}" maxlength="100" autocomplete="off">
        <select id="update-group" aria-label="更新范围"><option value="">全部记录</option><option value="site">主站</option><option value="archive">数据资源旧站</option></select>
        <button id="update-clear" type="button">清除筛选</button>
      </div>
      <p id="update-status" role="status" hidden></p>
      <ol class="update-list">{"".join(entry(item) for item in visible)}</ol>{site_archive}{dataset_archive}
      <details class="update-sources"><summary>资源收录与统计说明</summary><ul class="prose-list" id="sources"><li>当前文章索引已合并公众号导出表，更新于 {DATA['snapshotDate']}，共 {len(ARTICLES)} 条，最新文章日期为 {DATA['latestArticleDate']}。</li>
<li>文章保留原始标题与发表日期。点击标题跳转公众号阅读原文；不同文章分别收录；经核对的重复文章合并，保留原有文章编号。</li>
<li>研究方向与文章类型依据标题辅助归类，会议和期刊字段也来自标题，不代表本站另行核验了录用信息。欢迎提出分类或信息勘误。</li>
<li>数据资源栏目已整合原数据集目录，保留完整介绍、团队作者、原始示例图和来源链接。数据规模、许可及划分请查看原论文与官方说明。</li>
<li>会议、团队、招生与投稿方向已收录首批官方来源，逐条标注核对日期。投稿建议为本站整理，不代表录用概率。</li>
<li>公众号人气榜使用导出表中的阅读次数、点赞、在看和分享次数，按每篇文章最新可用的导出记录更新，统计日期见榜单各行。文章列表按篇显示原表提供的收藏数，缺失项略去；推荐对应原表在看数，右侧星标仅保存在当前浏览器。</li>
<li>本站访问次数（PV）保留迁移时确认的 1,100 次历史基数，2026-11-17 起新增访问由 <a href="https://bsz.saop.cc/" target="_blank" rel="noopener noreferrer">BSZ 统计服务</a> 累计。连接失败时显示本浏览器上次同步的次数；没有缓存时显示历史基数，并标注状态。统计不代表独立访客数。</li>
<li>投稿日历与接好运是科研趣味互动，不是传统黄历或录用预测。真实截止日期请查看会议日历。</li>
<li>基础色板由本站搭配，不是从论文中提取；论文配色实例通过公众号文章提供。</li></ul></details></section>'''

def about():
    return title_block('ABOUT MMIFUSION','因为热爱，所以分享。','多模态信息融合，一个围绕论文阅读与学术资源的交流空间。','关于我们')+f'''<div class="wrap about-layout section compact-top"><section class="about-copy"><h2>从公众号，到学术资源主页。</h2><p>我们关注图像融合、多模态感知与相关研究。通过论文解读、研究动态和资源整理，帮助读者从具体问题出发，理解方法，也找到继续探索的入口。</p><p>主站整合公众号文章与数据资源目录，并逐步完善评估指标、研究团队、会议日程、投稿参考、导师招生和论文配色等栏目。</p>{community_members()}{content_updates()}<h2>一起完善这份资源</h2><p>欢迎分享论文、数据集、团队主页、招生信息，或指出已有内容中的错误。请附原始来源，方便核对和持续维护。</p><a href="contribute.html" class="button secondary">推荐资源 / 提交勘误 →</a></section><aside class="contact-card"><img src="assets/avatar.png" width="100" height="100" alt="多模态信息融合头像"><h2>多模态信息融合</h2><p>微信公众号 · MMIFusion</p><a href="about.html#connect" class="button primary" data-qr-open>扫码关注与交流</a><div class="contact-id"><span>交流微信</span><strong>{SITE['contact']}</strong><button class="text-link" data-copy="{SITE['contact']}">复制微信号</button></div><a href="#members" class="text-link">认识团队成员 →</a><a href="#updates" class="text-link">查看内容更新日志 →</a>{ext(SITE['github'],'GitHub · MMIFusion','text-link')}</aside></div>{connect_section()}'''

def main():
    if OUT.exists(): shutil.rmtree(OUT)
    OUT.mkdir()
    metric_catalog.build_browser_engine()
    portal.build_downloads(COMMUNITY['palettes'],COMMUNITY['basicPalettes'])
    resource_search.write_index(ROOT/'data/resource-index.json', ARTICLES, dataset_catalog.ITEMS, portal.P, COMMUNITY, MODULES)
    performance.bundles()
    shutil.copytree(ROOT/'assets', OUT/'assets')
    shutil.copytree(ROOT/'downloads', OUT/'downloads', ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
    (OUT/'data').mkdir()
    for path in (ROOT/'data').glob('*.json'): shutil.copy2(path,OUT/'data'/path.name)
    page('index.html','首页',home(),'home',extras='<link rel="stylesheet" href="assets/home-reading.css">'+palette_showcase.ASSETS)
    page('resources.html','学术资源',resources(),extras='<link rel="stylesheet" href="assets/resource-search.css"><script src="assets/resource-search.js" type="module"></script>')
    page('datasets.html','数据资源',title_block('DATASETS & BENCHMARKS','找到适合研究的数据。','从经典基准到多模态场景，按方向、任务、论文与团队探索完整资源目录。','数据资源')+dataset_catalog.page(ARTICLES),'datasets',description=f'{len(dataset_catalog.ITEMS)} 项图像融合与多模态感知数据资源，支持研究方向与任务筛选、全文搜索、多项对比、完整介绍、团队作者和原图查看。',extras='<link rel="stylesheet" href="assets/datasets.css"><script src="assets/dataset-reader.js" defer data-fallback="catalog"></script>')
    page('papers.html','论文阅读',title_block('THE PAPER LIBRARY','读论文，也读懂问题。','检索公众号的论文解读、学术速递与研究资源。点击标题，继续阅读完整文章。','论文阅读')+f'<div class="wrap section compact-top">{collection(ARTICLES)}{reading_list_dialog()}</div>','papers',extras='<script defer src="assets/reading-list.js"></script>')
    metric_reading=[a for a in ARTICLES if '评估与指标' in a['topics']]
    page('metrics.html','评估指标',title_block('EVALUATION & BENCHMARKS','评估指标','从示例开始，计算单张图像的统计量，或对照红外、可见光与融合图评估融合结果。')+portal.metrics()+f'<section class="wrap section compact-top"><div class="section-heading"><h2>继续阅读 · 融合质量评估</h2></div>{collection(metric_reading,"metrics")}</section>',extras='<link rel="stylesheet" href="assets/metric-lab.css"><script src="assets/metric-lab.js" defer data-fallback="metrics"></script>')
    page('teams.html','融合团队',title_block('PEOPLE BEHIND THE RESEARCH','融合团队','从研究方向认识同行，从公开主页继续探索。')+portal.teams(ARTICLES),extras='<link rel="stylesheet" href="assets/people.css">')
    page('calendar.html','会议日历',title_block('CONFERENCE CALENDAR','会议日历','按时间查看投稿、评审与会期，也可按会议查找官方日程。')+portal.calendar(),extras='<link rel="stylesheet" href="assets/research.css">')
    page('venues.html','期刊推荐',title_block('JOURNALS & CONFERENCES','期刊推荐','查找 CCF 第七版收录的期刊和会议，按研究方向比较投稿去处。')+portal.venues(ARTICLES),extras='<link rel="stylesheet" href="assets/research.css"><script defer src="assets/venue-compare.js"></script>')
    page('opportunities.html','导师招生',title_block('RESEARCH OPPORTUNITIES','导师招生','连接研究兴趣、团队方向与公开招募信息。')+portal.opportunities())
    page('contribute.html','推荐资源',title_block('BUILD THE COMMONS TOGETHER','一起完善这份资源。','推荐值得分享的研究资源，也欢迎指出已有内容中的错误。','推荐资源')+portal.contribute()+'<noscript><div class="wrap note-box"><p>启用 JavaScript 可生成投稿草稿，也可直接前往 <a href="https://github.com/MMIFusion/MMIFusion.github.io/issues/new">GitHub 提交资源</a>。</p></div></noscript>')
    page('advertising.html','广告合作',title_block('PARTNERSHIPS & COLLABORATION','广告合作','欢迎分享研究成果、发起学术交流，或联系本站洽谈品牌合作。')+community.advertising(COMMUNITY['recommendedAccounts']),
         extras='<link rel="stylesheet" href="assets/alliance.css">')
    page('fortune.html','投稿日历',title_block('A LITTLE LUCK, A LOT OF PREPARATION','投稿日历','挑个好日子，带着底气出发。')+community.fortune_page())
    page('palettes.html','配色模板',palettes(),extras=palette_assets())
    page('about.html','关于我们',about(),'about',extras='<link rel="stylesheet" href="assets/people.css"><script defer src="assets/update-log.js"></script>')
    page('submission.html','我要投稿',submission.submission(),'submission',
         description='为公众号多模态信息融合编排稿件，支持 Markdown、公众号 HTML、96 套排版模板、分模块搭配、手机预览、图片公式与完整投稿包。',
         extras=('<link rel="stylesheet" media="(min-width:761px)" href="assets/submission-vendor/codemirror-5.65.21.css">'
                 '<link id="sub-desktop-editor" rel="preload" as="script" media="(min-width:761px)" href="assets/submission-vendor/codemirror-5.65.21.min.js">'
                 '<link rel="stylesheet" href="assets/submission-workspace.css">'
                 '<script defer src="assets/submission-vendor/markdown-it.min.js"></script>'
                 '<script defer src="assets/submission-render.js"></script><script defer src="assets/submission-export.js"></script>'
                 '<script defer src="assets/submission-draft.js"></script>'
                 '<script defer fetchpriority="high" src="assets/submission-workspace.js"></script>'))
    missing_feedback = E(portal.feedback(SITE['url'] + '/404.html', '页面未找到'))
    page('404.html','页面未找到',f'<section class="wrap empty-feature"><p class="eyebrow">404 / PAGE NOT FOUND</p><h1>这一页暂时没有找到。</h1><p>可以搜索论文、数据集和其他学术资源，也可以返回首页。</p><a class="button primary" href="resources.html#resource-search">搜索学术资源 →</a> <a class="button secondary" href="/">返回首页</a> <a class="button secondary" href="{missing_feedback}" data-missing-page-feedback>反馈问题</a></section>')
    (OUT/'.nojekyll').touch()
    (OUT/'robots.txt').write_text('User-agent: *\nAllow: /\nSitemap: '+SITE['url']+'/sitemap.xml\n')
    urls=''.join(f'<url><loc>{SITE["url"]}/{p.name if p.name!="index.html" else ""}</loc></url>' for p in sorted(OUT.glob('*.html')) if p.name!='404.html')
    (OUT/'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls+'</urlset>')
    # GitHub user sites publish main / (root) automatically. Mirror the generated
    # documents there, sharing the existing assets/ and data/ source directories.
    for path in OUT.iterdir():
        if path.is_file(): shutil.copy2(path, ROOT/path.name)
    print(f'Built {len(list(OUT.glob("*.html")))} pages; {len(ARTICLES)} articles.')

if __name__ == '__main__': main()

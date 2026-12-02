"""Original visual identity and curated reading entry points for MMIFusion."""
import html
import json
from pathlib import Path
from urllib.parse import urlencode
from cover_art import cover, featured_covers

E=lambda value:html.escape(str(value),quote=True)

def hero(total):
    return f'''<section class="fusion-hero"><div class="hero-haze" aria-hidden="true"></div><div class="wrap hero-layout"><div class="hero-copy"><p class="hero-kicker"><span></span> 多模态信息融合 · 开放学术社区</p><h1>让不同模态，<br>看见<span>更多可能。</span></h1><p class="hero-lead">从一篇论文，到下一次突破。<br>一起探索图像融合、多模态感知与开放研究。</p><div class="hero-actions"><a class="button primary" href="papers.html">探索 {total} 篇文章 <span>↗</span></a><a class="button hero-secondary" href="about.html#connect" data-qr-open>加入学术交流 <span>＋</span></a></div><form action="papers.html" class="hero-search" role="search"><label class="sr-only" for="home-search">搜索公众号文章</label><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></svg><input id="home-search" name="q" type="search" placeholder="搜索论文、方法、研究方向…" required><button type="submit">搜索 <span>↗</span></button></form><div class="hero-topic-links"><span>热门方向</span><a href="papers.html?topic=图像融合">图像融合</a><a href="papers.html?topic=三维感知">三维感知</a><a href="papers.html?topic=图像配准">图像配准</a><a href="resources.html#resource-search">全站检索 ↗</a></div></div>
<div class="fusion-scene" data-mode="vision" aria-label="多模态融合概念示意"><div class="scene-topline"><span>THE FUSION FIELD</span><span class="scene-live"><i></i> 多源信息 · 共同感知</span></div><div class="fusion-stage"><div class="scene-grid" aria-hidden="true"></div><svg class="signal-svg" viewBox="0 0 620 400" fill="none" aria-hidden="true"><defs><linearGradient id="signal-gradient"><stop stop-color="#58e5dd"/><stop offset=".52" stop-color="#b2a2ff"/><stop offset="1" stop-color="#ff9c82"/></linearGradient><filter id="signal-glow"><feGaussianBlur stdDeviation="4"/></filter></defs><g stroke="url(#signal-gradient)"><path class="signal-halo" d="M70 205C180 25 230 380 310 205S455 25 550 205M70 205C180 385 230 30 310 205S455 385 550 205" stroke-width="5" filter="url(#signal-glow)"/><path class="signal-line" d="M70 205C180 25 230 380 310 205S455 25 550 205" stroke-width="1.5"/><path class="signal-line line-two" d="M70 205C180 385 230 30 310 205S455 385 550 205" stroke-width="1.5"/><ellipse class="signal-orbit" cx="310" cy="205" rx="216" ry="89" transform="rotate(-22 310 205)" stroke-opacity=".25"/><ellipse class="signal-orbit orbit-two" cx="310" cy="205" rx="200" ry="119" transform="rotate(22 310 205)" stroke-opacity=".2"/></g><g fill="#b9e8e7"><circle cx="102" cy="81" r="3"/><circle cx="530" cy="90" r="2"/><circle cx="110" cy="322" r="2"/><circle cx="532" cy="324" r="3"/></g></svg><div class="modality-node node-left"><span class="node-code">01 / INPUT</span><div class="node-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><strong data-scene-left>红外</strong><small data-scene-left-note>热辐射 · 目标线索</small></div><div class="fusion-core"><div class="core-layer layer-back"></div><div class="core-layer layer-mid"></div><div class="core-face"><span>MMI</span><small>FUSION</small></div><div class="core-glow"></div></div><div class="modality-node node-right"><span class="node-code">02 / INPUT</span><div class="node-pixels" aria-hidden="true">{''.join('<i></i>' for _ in range(16))}</div><strong data-scene-right>可见光</strong><small data-scene-right-note>纹理 · 颜色信息</small></div><div class="scene-result"><span class="result-dot"></span><strong data-scene-result>互补信息，融合表达</strong><span>↗</span></div></div><div class="scene-bottom"><div class="signal-modes" role="group" aria-label="切换融合主题"><button type="button" data-signal-mode="vision" aria-pressed="true">图像融合</button><button type="button" data-signal-mode="perception" aria-pressed="false">多模态感知</button><button type="button" data-signal-mode="research" aria-pressed="false">研究连接</button></div><p>融合概念示意<span class="scene-hint"> · 点击切换主题</span></p></div></div></div><div class="wrap hero-baseline"><span>READ. EXPERIMENT. CONNECT.</span><a href="#palette-showcase">向下探索 <span class="scroll-cue">↓</span></a><span>为研究而整理，与同行一起探索</span></div></section>'''

def reading_room(articles):
    stats = json.loads((Path(__file__).resolve().parents[1]/'data/article-stats.json').read_text())
    stats_by_id = {record['id']:dict(record,snapshotDate=record.get('snapshotDate',stats['snapshotDate'])) for record in stats['records']}
    latest=max(a['date'] for a in articles).replace('-', '.')
    categories=[('latest','最新解读',None),('fusion','图像融合','图像融合'),('perception','三维感知','三维感知'),('benchmark','数据集与基准','数据集与基准')]
    papers = [article for article in articles if article['section'] == '论文解读']
    matches = {key: [a for a in papers if topic is None or topic in a['topics']] for key, _, topic in categories}
    buttons = []
    profiles = featured_covers(a for items in matches.values() for a in items[:3])
    groups = []
    for key, name, topic in categories:
        selected = matches[key][:3]
        count = len(matches[key])
        filters = {'section':'论文解读'}
        if topic:
            filters['topic'] = topic
        archive = 'papers.html?' + E(urlencode(filters)) + '#article-results'
        label = f'查看全部 {count} 篇{topic or "论文"}解读'
        buttons.append(f'<button type="button" data-reading-tab="{key}" aria-pressed="{str(key=="latest").lower()}" aria-controls="reading-{key}">{name}<span>{count}</span></button>')
        cards=[]
        for i,a in enumerate(selected):
            cards.append(f'''<article class="reading-card">{cover(a,i,profiles[a['id']],stats_by_id.get(a['id']),key)}<div class="reading-card-body"><div class="reading-meta"><span>{E(a['venue'] or '研究解读')}</span><time datetime="{a['date']}">{a['date'].replace('-','.')}</time></div><h3 id="featured-{key}-{a['id']}"><a href="{E(a['url'])}" target="_blank" rel="noopener noreferrer">{E(a['title'])}</a></h3><div class="reading-tags">{''.join('<span>'+E(t)+'</span>' for t in a['topics'][:2])}</div><div class="reading-card-actions"><a class="reading-link" href="{E(a['url'])}" target="_blank" rel="noopener noreferrer">前往公众号阅读全文 <span>↗</span></a><button type="button" class="reading-save" data-bookmark="{a['id']}" aria-describedby="featured-{key}-{a['id']}" aria-pressed="false" title="收藏到当前浏览器">☆<span>收藏</span></button></div></div></article>''')
        groups.append(f'<div class="reading-group" id="reading-{key}" data-reading-group="{key}"><h3 class="reading-group-name">{name}</h3><div class="reading-grid">{"".join(cards)}</div><a class="text-link reading-archive" href="{archive}">{label} →</a></div>')
    return f'''<section class="wrap section reading-section" id="reading"><div class="section-heading"><div><p class="eyebrow">01 / THE READING ROOM</p><h2>值得读，也值得继续探索。</h2><p>从研究问题出发，读懂方法背后的选择。</p></div><a class="text-link" href="papers.html">全部文章 <span>↗</span></a></div><div class="reading-tabs" aria-label="精选文章分类" role="group">{''.join(buttons)}<a href="papers.html?saved=1#article-results">我的收藏 ☆</a></div>{''.join(groups)}<p class="reading-provenance">文章索引截至 {latest} · 会议期刊标签来自原始标题 · 封面为本站主题设计</p></section>'''

def research_paths(articles):
    paths=[('01','图像融合','从互补信息，走向融合表征。','红外与可见光、多曝光与多聚焦：跟进方法，回到数据和评测。','图像融合','metrics.html','理解评估指标'),('02','多模态感知','让感知走进更复杂的世界。','三维理解、自动驾驶与跨模态学习，从任务需求发现方法。','三维感知','teams.html','认识研究团队'),('03','配准与恢复','先对齐，再看清。','关注几何对齐、退化建模与恢复过程，建立完整的问题视角。','图像配准','papers.html?topic=图像恢复','继续阅读图像恢复')]
    cards=[]
    for num,title,subtitle,desc,topic,url,cta in paths:
        count=sum(topic in a['topics'] for a in articles)
        cards.append(f'<article class="path-card"><div class="path-number">{num}<span>RESEARCH PATH</span></div><h3>{title}</h3><strong>{subtitle}</strong><p>{desc}</p><div class="path-actions"><a href="papers.html?{E(urlencode({"topic":topic}))}">浏览 {count} 篇专题文章 ↗</a><a href="{url}">{cta} →</a></div></article>')
    return f'<section class="research-paths"><div class="wrap section"><div class="section-heading"><div><p class="eyebrow">02 / CHOOSE YOUR DIRECTION</p><h2>找到你的研究坐标。</h2><p>把分散的论文，串成可以继续深入的方向。</p></div></div><div class="path-grid">{"".join(cards)}</div></div></section>'

def tool_spotlight():
    return '''<section class="wrap section"><div class="section-heading"><div><p class="eyebrow">04 / THE RESEARCH WORKBENCH</p><h2>有想法，也要有顺手的工具。</h2><p>从评测到表达，让下一步更容易开始。</p></div></div><div class="workbench-grid"><a class="workbench-card workbench-metrics" href="metrics.html"><div class="workbench-art" aria-hidden="true"><span>EN<small>信息量</small></span><span>SD<small>对比度</small></span><span>SF<small>空间变化</small></span><div class="chart-sticks"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div></div><div class="workbench-copy"><span class="eyebrow">MEASURE WITH CARE</span><h3>先理解指标，再比较方法。</h3><p>选择红外与可见光示例，试算融合指标，导出结果。</p><span class="text-link">进入评估实验台 ↗</span></div></a><a class="workbench-card workbench-colors" href="palettes.html"><div class="workbench-art palette-fan" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><div class="workbench-copy"><span class="eyebrow">DESIGN FOR CLARITY</span><h3>让你的研究，被清楚看见。</h3><p>原创配色、可编辑框架图与绘图脚本，下载即可开始。</p><span class="text-link">探索配色与模板 ↗</span></div></a></div></section>'''

def motion_controls():
    return '''<div class="experience-controls"><button type="button" class="motion-toggle" aria-pressed="false" title="切换装饰动画"><span aria-hidden="true">◉</span><span data-motion-label>动效开启</span></button><button type="button" class="back-to-top" aria-label="返回页首" hidden>↑</button></div>'''

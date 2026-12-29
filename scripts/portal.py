"""Research portal views and downloadable resources."""
import html
import json
from pathlib import Path
from urllib.parse import urlencode
import conference_design
from metric_catalog import export_columns, load_portal
from resource_search import school_aliases
from team_marks import team_mark

ROOT=Path(__file__).resolve().parents[1]
P=load_portal()
E=lambda value: html.escape(str(value),quote=True)
def link(url,text,css='text-link'):
    return f'<a class="{css}" href="{E(url)}" target="_blank" rel="noopener noreferrer">{E(text)} ↗</a>'
def tags(values): return '<div class="tag-list">'+''.join(f'<span>{E(t)}</span>' for t in values)+'</div>'
def feedback(url, title='资源信息勘误'):
    return 'contribute.html?'+urlencode({'type':'内容勘误','title':title,'source':url})
def source(url, verified_at=None): return f'<div class="source-line">{link(url,"官方来源")}<span>核对于 {verified_at or P["verifiedAt"]}</span><a class="source-feedback" href="{E(feedback(url))}">反馈勘误 →</a></div>'
def related(query): return 'papers.html?'+urlencode({'q':query})+'#article-results'

def filterbar(kind,placeholder,filters):
    selects=''.join(f'<label>{label}<select data-card-filter="{key}"><option value="">全部{label}</option>'+''.join(f'<option value="{E(v)}">{E(v)}</option>' for v in values)+'</select></label>' for key,label,values in filters)
    return f'<div class="directory-toolbar"><label class="directory-search"><span aria-hidden="true">⌕</span><input data-card-search type="search" aria-label="{placeholder}" placeholder="{placeholder}"></label>{selects}<button class="reset-button" data-card-reset>重置</button><p class="directory-count" aria-live="polite"></p></div>'
def empty(): return '<div class="empty-state directory-empty" hidden><h3>没有匹配的内容</h3><p>试试其他关键词，或清除筛选条件。</p><button class="button secondary" data-card-reset>清除筛选</button></div>'
def filterattrs(record,search,**filters):
    return f'data-directory-card data-search="{E(search)}" '+ ' '.join(f'data-{key}="{E(json.dumps(value,ensure_ascii=False))}"' for key,value in filters.items())

def deadline_strip():
    events = []
    for conference in P['conferences']:
        for event in conference['events']:
            entry = {key: event[key] for key in ('id', 'kind', 'at', 'start', 'endExclusive') if key in event}
            entry['title'] = conference['name'] + ' · ' + event['label']
            events.append(entry)
    # The static preview uses the catalog snapshot date so the build stays reproducible.
    # Exact countdowns and the actual next three events are selected in the browser.
    snapshot = P.get('calendarVerifiedAt', P['verifiedAt'])
    def official_date(event):
        return event.get('at', event.get('start'))[:10]
    recent = sorted((event for event in events if official_date(event) >= snapshot), key=official_date)
    preview = (recent + sorted((e for e in events if official_date(e) < snapshot), key=official_date, reverse=True))[:3]
    cards = []
    for event in preview:
        date = official_date(event).replace('-', '.')
        cards.append(f'<a href="calendar.html#{E(event["id"])}" class="deadline-teaser"><span>{E(event["title"])}</span><strong>{date}</strong><small>官方日期 · 查看节点详情</small></a>')
    payload = json.dumps(events, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
    return '<section class="wrap deadline-strip" aria-label="近期学术节点"><div class="deadline-caption"><span class="red-dot"></span><strong>学术日历</strong><a href="calendar.html">查看全部 →</a></div>'+''.join(cards)+'<p class="deadline-empty" hidden>暂无已公布的近期节点。<a href="calendar.html">查看往期节点 →</a></p><script type="application/json" id="calendar-teasers">'+payload+'</script></section>'

def dataset_showcase():
    cards=''.join(f'<article class="dataset-preview"><a class="dataset-visual dataset-{d["id"]}" href="{E(d["catalog"])}"><img src="assets/datasets/{d["id"]}.png" alt="{E(d["name"])} 数据集红外与可见光图像示例" loading="lazy"><span>{E(d["label"])}<b>↗</b></span></a><div class="dataset-body"><p class="eyebrow">OPEN DATA / {E(d["id"].upper())}</p><h3>{E(d["name"])}</h3><p>{E(d["description"])}</p><div class="card-actions"><a class="text-link" href="{E(d["catalog"])}">查看数据档案 →</a>{link(d["source"],"原始项目")}</div></div></article>' for d in P['datasets'])
    return f'<section class="wrap section dataset-section"><div class="section-heading"><div><p class="eyebrow">03 / FROM PAPER TO EXPERIMENT</p><h2>找到数据，让想法落地。</h2><p>真实场景，多种模态。在站内查看完整介绍、团队与数据获取入口。</p></div><a class="text-link" href="datasets.html">全部数据资源 →</a></div><div class="dataset-previews">{cards}</div><p class="reading-provenance">示例图来自已收录的数据集介绍，权利归原作者；详情、许可及使用条件见原始项目。</p></section>'

def calendar():
    from datetime import date, timedelta
    cards=[]
    entries=P['conferences']+P.get('calendarNotes',[])
    primary=[('CVPR','cvpr2027'),('ICCV','iccv2027'),('ECCV','eccv'),('AAAI','aaai2027'),('ACM MM','acmmm2027'),('ICLR','iclr2027'),('NeurIPS','neurips2027')]
    pinned = {identity for _, identity in primary}
    more = [(c['name'].removesuffix(' 2027'), c['id']) for c in entries if c['id'] not in pinned]
    conferences = {c['id']:c for c in entries}
    def navlinks(items):
        links = []
        for label, identity in items:
            conference = conferences[identity]
            ink, _ = conference_design.identity(conference)
            field = '届次说明' if conference.get('referenceOnly') else conference['field']
            links.append(f'<a id="jump-{identity}" href="#{identity}" data-conference-jump style="--meeting-ink:{ink}">'
                         f'{conference_design.mark(conference)}<span>{E(label)}</span><small>{E(field)}</small></a>')
        return ''.join(links)
    navigation=f'<nav class="conference-navigation" aria-label="会议快捷导航"><div class="conference-nav-heading"><h2>会议直达</h2><a href="#conference-directory">查看会议卡片 ↓</a></div><div class="conference-nav-primary">{navlinks(primary)}</div><div class="conference-nav-more">{navlinks(more)}</div></nav>'
    for c in entries:
        events=[]
        for e in c['events']:
            last=(date.fromisoformat(e['endExclusive'])-timedelta(days=1)).isoformat() if e['kind']=='date' else ''
            span=e.get('start','')+(' 至 '+last if last and last!=e['start'] else '')
            time=f'<time data-local-time="{e["at"]}">{E(e["original"])}</time>' if e['kind']!='date' else f'<time datetime="{e["start"]}">{E(span)}</time>'
            if e['kind']=='deadline':
                countdown=f'<span class="countdown" data-countdown="{e["at"]}">{E(e["original"])}</span>'
            else:
                note = '官方公布时刻' if e['kind']=='instant' else '按官方日期显示'
                countdown=f'<span class="date-only">{note}</span>'
            eventsource=link(e.get('source',c['source']),'节点来源')
            # 时间线只需要筛选和排序字段，来源和时间注释已经在正文中。
            event = {k:e[k] for k in ('id','label','stage','primary','kind','start','endExclusive','at') if k in e}
            payload = json.dumps(event,ensure_ascii=False,separators=(',',':'))
            events.append(f'<div class="event-row" id="{e["id"]}" data-calendar-event="{E(payload)}"><div><h3>{E(e["label"])}</h3>{time}<small>{E(e["original"])}</small></div><div class="event-actions">{countdown}<a href="downloads/{e["id"]}.ics" download>加入日历 ↓</a>{eventsource}</div></div>')
        reference=c.get('referenceOnly',False)
        status=['届次说明'] if reference else (['已公布日程'] if c['events'] else [])+(['待补充日程'] if c.get('pending') else [])
        attrs=filterattrs(c,' '.join([c['name'],c['field'],c['description'],c['location'],'CCF:'+c['ccf'],*c.get('aliases',[])]),field=[c['field']],status=status)
        pending_id = f' id="{E(c["pendingAnchor"])}"' if c.get('pendingAnchor') else ''
        pending=f'<div class="conference-pending"{pending_id}><strong>待官方更新</strong><p>{E(c["pending"])}</p></div>' if c.get('pending') else ''
        notice=f'<div class="conference-pending conference-reference"><strong>届次与分类</strong><p>{E(c["notice"])}</p></div>' if reference else ''
        sources=[link(c["locationSource"],"举办地来源")] if c.get('locationSource') else []
        sources.extend(link(item['url'],item['label']) for item in c.get('relatedSources',[]))
        location_source=f'<div class="conference-location-source">{"".join(sources)}</div>' if sources else ''
        title = E(c['name'])
        if c['name'].endswith(' 2027'):
            title = E(c['name'][:-5])+' <span>2027</span>'
        main = next((e for e in c['events'] if e['kind']=='date' and e['label'] in ('主会举办','大会举办')), None)
        date_label, dates = '会期', '待官方确认'
        if main:
            date_label = main['label'].replace('举办','日期')
            first = date.fromisoformat(main['start'])
            final = date.fromisoformat(main['endExclusive'])-timedelta(days=1)
            dates = f'<time datetime="{first}">{first:%Y.%m.%d}</time>'
            if final != first:
                dates += f' – <time datetime="{final}">{final.strftime("%m.%d" if final.year==first.year else "%Y.%m.%d")}</time>'
        next_node = '<div class="conference-next" hidden><dt>最近节点</dt><dd><a></a></dd></div>' if events else ''
        facts = (f'<dl class="conference-facts"><div><dt>{date_label}</dt><dd>{dates}</dd></div>'
                 f'<div><dt>举办地</dt><dd>{E(c["location"])}</dd></div>{next_node}</dl>') if not reference else ''
        state = '届次说明' if reference else ('部分日程已公布' if events and pending else '已公布日程' if events else '日程待确认')
        details = ''
        if events:
            details = (f'<details class="conference-schedule"><summary><span>查看 {len(events)} 个日程节点</span></summary>'
                       + '<div class="conference-nodes">' + ''.join(events) + pending + '</div></details>')
        ink, _ = conference_design.identity(c)
        cards.append(f'''<article id="{c['id']}" class="conference-card" style="--meeting-ink:{ink}" tabindex="-1" aria-labelledby="{c['id']}-title" data-reference="{str(reference).lower()}" data-pending="{str(bool(c.get('pending'))).lower()}" {attrs}>
<div class="conference-title"><div class="conference-field">{conference_design.mark(c)}{E(c['field'])}</div><span class="ccf-badge">CCF {E(c['ccf'])}</span><h2 id="{c['id']}-title">{title}</h2><span class="conference-status">{state}</span></div>
<div class="conference-body">{facts}<p class="conference-description">{E(c['description'])}</p>{details}{pending if not events else ''}{notice}{location_source}</div>
<div class="source-line conference-sources">{link(c['source'],"会议官网")}<span>核对日期 {E(c.get('verifiedAt',P.get('calendarVerifiedAt')))}</span><a href="{E(feedback(c['source']))}">反馈勘误 →</a><a href="#jump-{c['id']}" aria-label="返回会议直达，{E(c['name'])}">返回直达 ↑</a></div></article>''')
    filters = filterbar('calendar', '搜索会议、地点或方向', [
        ('field', '领域', list(dict.fromkeys(c['field'] for c in entries))),
        ('status', '日程', ['已公布日程','待补充日程','届次说明'])])
    total_events = sum(len(c['events']) for c in P['conferences'])
    choices=''.join(f'<label><input type="checkbox" value="{E(c["id"])}"><span>{E(c["name"].removesuffix(" 2027"))}</span></label>'
                    for c in P['conferences'] if c['events'])
    return f'''<section class="wrap section compact-top" data-directory="calendar">
<div class="calendar-mast"><div><p>2027 年度</p><h2>视觉与多模态学术日程</h2><small>依据 CCF 第七版 · 核对至 {E(P['calendarVerifiedAt'])}</small></div>
<dl><div><dt>A 类会议</dt><dd>{len(P['conferences'])}</dd></div><div><dt>已公布节点</dt><dd>{total_events}</dd></div></dl></div>
{filters}{navigation}
<div class="calendar-tools"><label>显示时区 <select id="calendar-timezone"><option value="Asia/Shanghai">北京时间 UTC+8</option><option value="UTC">协调世界时 UTC</option><option value="local">浏览器当地时间</option></select></label>
<a href="downloads/mmifusion-calendar.ics" download class="button secondary">下载全部日程 · ICS ↓</a></div>
<section class="agenda-panel" id="agenda" aria-labelledby="agenda-title" hidden>
<div class="agenda-heading"><h2 id="agenda-title">日程时间线</h2><label>时间范围 <select id="agenda-month"><option value="upcoming">近期与进行中</option></select></label></div>
<div class="agenda-filters" role="group" aria-label="时间线节点筛选">
<button type="button" value="all" aria-pressed="true">全部节点</button><button type="button" value="primary" aria-pressed="false" title="主会研究论文的首次登记、摘要、全文与确认投稿">主会初投</button><button type="button" value="submission" aria-pressed="false">投稿与注册</button><button type="button" value="review" aria-pressed="false">评审与通知</button><button type="button" value="meeting" aria-pressed="false">会议活动</button>
<input type="search" id="agenda-keyword" aria-label="检索时间线中的会议或节点" placeholder="查节点，如摘要、终稿或资源" maxlength="90" autocomplete="off"></div>
<details class="agenda-meetings"><summary>选择会议 <span id="agenda-scope">全部会议</span></summary>
<div class="agenda-choices" role="group" aria-label="选择时间线中的会议，可多选">{choices}</div>
<div class="agenda-help"><span>可多选。仅筛选时间线和下载内容，下方会议卡片全部保留。</span><button type="button" class="text-link" id="agenda-clear">恢复全部</button></div></details>
<div class="agenda-results"><p class="agenda-count" role="status"></p><button type="button" class="text-link" id="agenda-share">复制时间线链接</button>
<div class="agenda-download"><label for="agenda-alarm">截止提醒</label><select id="agenda-alarm"><option value="0">不添加</option><option value="1">提前 1 天</option><option value="3">提前 3 天</option><option value="7">提前 7 天</option></select>
<button type="button" class="text-link" id="agenda-export" disabled>下载筛选结果 · ICS ↓</button></div></div>
<p id="agenda-alarm-hint" hidden></p><p class="agenda-export-note" id="agenda-export-note" role="status"></p><ol class="agenda-list"></ol><button type="button" class="button secondary agenda-more" hidden>显示更多节点 ↓</button></section>
<div class="schedule-directory-title" id="conference-directory"><h2>按会议查看</h2><a href="fortune.html">趣味投稿日历 ↗</a></div>
<div class="calendar-view-options"><label><input type="checkbox" id="calendar-upcoming">只看未归档节点</label><p id="calendar-event-summary" role="status"></p><span>仅公布日期的节点在 UTC−12 的当日结束后归档，能否提交请以会议官网为准。</span></div>
<div class="conference-grid">{''.join(cards)}</div>{empty()}
<p class="small-note">有明确截止时刻的节点随显示时区换算。仅公布日期的节点沿用官方日期，时间线和卡片按所选时区的今天推荐近期节点。「未来 7 天」和「未来 30 天」从今天算起，也包含进行中的活动。AoE 为 UTC−12。ICS 保留核对时的官方日程，后续变更以会议官网为准。</p></section>'''


def official_link(url, label):
    # Directory cards draw their arrows in currentColor, independent of emoji fonts.
    return f'<a class="text-link" href="{E(url)}" target="_blank" rel="noopener noreferrer">{E(label)}</a>'

def teams(articles):
    import unicodedata
    def normalize(text):
        return unicodedata.normalize('NFKC', text).casefold()
    article_texts = [normalize(' '.join([a['title'], a['section'], a['venue'], *a['topics']])) for a in articles]
    admissions = {}
    for entry in P['opportunities']:
        if entry.get('teamId'):
            admissions.setdefault(entry['teamId'], []).append(entry)
    institutions = list(dict.fromkeys(t['institution'] for t in P['teams']))
    tones = ('iris', 'jade', 'blue', 'rose', 'indigo', 'amber')
    accents = {name: tones[i % len(tones)] for i, name in enumerate(institutions)}
    cards=[]
    for t in P['teams']:
        entries = admissions.get(t['id'], [])
        words=' '.join([t['name'],t['institution'],t['city'],t['description'],*t['tags'],*t.get('aliases',[]),school_aliases(t['institution'])]).strip()
        attrs=filterattrs(t,words,institution=[t['institution']],city=t.get('cities',[t['city']]),topic=t['tags'],admissions=['已收录'] if entries else [])
        labels = ['、'.join(o['types']) + ('方向' if o['listing']=='方向咨询' else '') for o in entries]
        if len(entries) == 1:
            labels = ['招生信息']
        elif len(set(labels)) < len(entries) or not all(labels):
            labels = [o['title'] for o in entries]
        opportunity = ''.join(
            f'<a href="opportunities.html#{E(o["id"])}" title="{E(o["title"])}">{E(label)}</a>'
            for o, label in zip(entries, labels))
        badge='<span class="team-extension">相关方向</span>' if t.get('extension') else ''
        detail_links=''.join(official_link(item['url'],item['label']) for item in t['links'])
        detail_label='研究资料与学术入口' if detail_links else '研究资料'
        if detail_links:
            detail_links=f'<div class="team-detail-links">{detail_links}</div>'
        verification={'official':'主要信息已核对','conference':'依据会议官方简介','publication':'依据论文与作者项目','archive':'资料整理 · 主页待核'}[t['verification']]
        query = t['relatedQuery']
        reading = ''
        if query and any(all(term in text for term in normalize(query).split()) for text in article_texts):
            reading = f'<a href="{E(related(query))}" title="检索「{E(query)}」的文章" aria-label="相关文章，检索「{E(query)}」">相关文章</a>'
        source_label = t.get('sourceLabel','访问主页').replace('学校硕导名录','硕导名录')
        cards.append(f'''<article class="profile-card team-card" id="{t['id']}" data-tone="{accents[t['institution']]}" {attrs}>
<div class="team-card-heading"><div class="profile-badge" aria-hidden="true">{E(t['name'][0])}</div><div class="profile-heading"><div class="team-name"><h2>{E(t['name'])}</h2>{badge}</div><p>{E(t['institution'])}<span class="team-city">{E(t['city'])}</span></p></div>{team_mark(t['id'])}</div>
{tags(t['tags'])}<p class="profile-description">{E(t['description'])}</p>
<details class="team-detail"><summary>{detail_label}</summary><div><p>{E(t['note'])}</p>{detail_links}</div></details>
<div class="card-actions">{official_link(t['source'],source_label)}{reading}{opportunity}<button class="text-link" data-copy-link="teams.html#{t['id']}" title="复制链接" aria-label="复制链接，{E(t['name'])}的团队档案"><span>复制链接</span></button></div>
<div class="source-line"><span>{verification} · {E(t.get('verifiedAt', P['teamCollection']['updatedAt']))}</span><a href="{E(feedback(t['source'],t['name']+' · 团队信息勘误'))}">反馈勘误</a></div></article>''')
    cities=list(dict.fromkeys(city for t in P['teams'] for city in t.get('cities',[t['city']])))
    overview=f'<div class="team-overview"><div><p class="eyebrow">PEOPLE, IDEAS & CONNECTIONS</p><h2>找到同行，也找到新的研究线索。</h2><p>一人一卡，从研究方向与所在机构出发，认识图像融合和多模态研究领域的同行。</p></div><div class="team-totals"><div><strong>{len(P["teams"])}</strong><span>位研究者</span></div><div><strong>{len(institutions)}</strong><span>所研究机构</span></div></div></div>'
    return f'<section class="wrap section compact-top" data-directory="teams">{overview}{filterbar("teams","搜索学者、学校或研究方向",[("institution","机构",institutions),("city","地区",cities),("topic","方向",sorted(set(x for t in P["teams"] for x in t["tags"]))),("admissions","招生信息",["已收录"])])}<p class="team-reading-note">展开资料可查看学者主页、论文与项目。选择招生信息中的「已收录」，可查看有公开招生说明或院校报考咨询入口的导师。</p><div class="profile-grid">{"".join(cards)}</div>{empty()}<div class="directory-bottom"><p>整理自所提供的团队资料与公开学术主页；任职、成员与研究动态以原始来源为准。</p><a href="contribute.html?type=团队档案" class="text-link">推荐研究团队 →</a></div></section>'

def opportunities():
    entries = P['opportunities']
    # 只看标题和已核对的研究标签，不从专业背景或申请建议推断方向。
    subjects = {
        '红外与可见光': ('红外与可见光',),
        '图像融合': ('图像融合','图像信息融合','遥感融合','视觉信息融合'),
        '多源信息融合': ('信息融合','多模态融合','多传感器融合','多源数据融合','多模态特征融合','雷达视觉融合'),
        '红外成像与感知': ('红外','微光成像'),
        '遥感与高光谱': ('遥感','光谱','SAR'),
        '感知与检测': ('感知','检测','跟踪','识别','机器人','无人机','SLAM'),
        '图像处理与质量': ('图像处理','图像增强','复原','恢复','超分辨率','质量评价','光电成像','图像配准'),
        '医学影像': ('医学',),
        '多模态学习': ('多模态学习','跨模态学习','多模态大模型','视觉语言'),
        '光学与光电': ('光学','光电','微光成像','计算成像','紫外成像'),
        '视觉与机器学习': ('计算机视觉','机器学习','机器视觉','视觉计算','底层视觉','模式识别'),
    }
    filters = [
        ('listing', '资料', ['招募说明','方向咨询','已截止']),
        ('type', '类别', list(dict.fromkeys(kind for entry in entries for kind in entry['types']))),
        ('topic', '研究方向', subjects),
        ('institution', '院校', list(dict.fromkeys(entry['institution'] for entry in entries))),
        ('city', '城市', list(dict.fromkeys(entry['city'] for entry in entries))),
    ]
    cards = []
    for o in entries:
        words = ' '.join([o['title'], o['institution'], o['team'], o['city'], o['description'], *o['types'], *o['tags'],school_aliases(o['institution'])]).strip()
        research=' '.join([o['title'],*o['tags']])
        topics=[name for name,terms in subjects.items() if any(term in research for term in terms)]
        if not topics:
            raise ValueError(f"请为招生条目 {o['id']} 核对研究方向与标签")
        attrs = filterattrs(o, words, listing=[o['listing']], city=[o['city']], institution=[o['institution']], type=o['types'], topic=topics)
        extra_links = ''.join(link(item['url'], item['label']) for item in o.get('links', []))
        profile = f'<a href="teams.html#{E(o["teamId"])}" class="text-link">了解团队 →</a>' if o.get('teamId') else ''
        expiry = f' data-admission-expires="{E(o["expires"])}"' if o.get('expires') else ''
        cards.append(f'''<article class="opportunity-card" id="{E(o['id'])}" {attrs}>
<div class="opportunity-header"><div><p class="eyebrow">{E(o['institution'])} · {E(o['city'])}</p><h2>{E(o['title'])}</h2><p>{E(o['team'])}</p></div><span class="status-label"{expiry}>{E(o['status'])}</span></div>
{tags(o['types'])}<p>{E(o['description'])}</p><details><summary>申请准备与联系渠道</summary><p>{E(o['requirements'])}</p></details>
<div class="card-actions">{link(o['source'],o.get('sourceLabel','查看招生原文'),'button primary')}{extra_links}{profile}<button class="text-link" data-copy-link="opportunities.html#{E(o['id'])}">复制条目链接</button></div>
{source(o['source'],o.get('verifiedAt'))}</article>''')
    note = '<p class="admission-note">「招募说明」收录导师或团队发布的招募与申请邀请。「方向咨询」提供研究方向和联系渠道。<strong>申请前请查看原文，确认当年批次和剩余名额。</strong></p>'
    return f'<section class="wrap section compact-top" data-directory="opportunities">{filterbar("opportunities","搜学校、导师或研究方向",filters)}{note}<div class="opportunity-list">{"".join(cards)}</div>{empty()}<div class="directory-bottom"><p>申请批次、剩余名额和材料要求以院校或导师最新公布的信息为准。</p><a class="text-link" href="contribute.html?type=招生信息">提交招生信息 →</a></div></section>'

def venues(articles):
    entries = P['venues']
    indexed_venues = {a['venue'].casefold(): a['venue'] for a in articles if a['venue']}
    cards = []
    areas = set()
    rank_counts = dict.fromkeys(['A','B','C','未收录'],0)
    for v in entries:
        listings = v.get('ccfListings', [])
        fields = list(dict.fromkeys(row['area'] for row in listings)) or ([v['ccfArea']] if v['ccfArea'] else [])
        grades = sorted({row['rank'] for row in listings}) or [v['ccf']]
        areas.update(fields)
        for rank in grades:
            rank_counts[rank] += 1
        aliases = [v['name'], *v.get('aliases', [])]
        keywords = ' '.join([*aliases, *(name.replace(' ', '') for name in aliases if ' ' in name),
                             v.get('articleVenue') or '', *v['focus']])
        attrs = filterattrs(v, keywords, type=[v['type']], topic=v['tags'], ccf=grades, focus=v['focus'], area=fields)
        if len(grades) > 1:
            pairs = [(row['area'], row['rank']) for row in listings]
            attrs += f' data-venue-classifications="{E(json.dumps(pairs, ensure_ascii=False))}"'
            fields = [f'{area}（{rank} 类）' for area, rank in pairs]
        area_label, subjects = ('学科', fields) if fields else ('侧重', v['focus'])
        field_line = f'<p class="venue-areas"><span>{area_label}</span>{E(" · ".join(subjects))}</p>'
        grade = '领域补充 · 未收录' if v['ccf']=='未收录' else 'CCF ' + ' / '.join(grades)
        gradecss = 'extra' if v['ccf']=='未收录' else grades[0].lower()
        calendarlink = f'<a href="calendar.html#{v["calendar"]}">查看日程</a>' if v.get('calendar') else ''
        guide = official_link(v['guide'], v.get('guideLabel','作者指南')) if v.get('guide') else ''
        guide_note = f'<p class="venue-guide-note">{E(v["guideNote"])}</p>' if v.get('guideNote') else ''
        candidates = [v.get('articleVenue'), *aliases, v['fullName'], v.get('relatedQuery')]
        venue = next((indexed_venues[name.casefold()] for name in candidates if name and name.casefold() in indexed_venues), None)
        reading = f'<a href="papers.html?{E(urlencode({"venue":venue}))}#article-results">相关解读</a>' if venue else ''
        fullname = f'<p class="venue-fullname">{E(v["fullName"])}</p>' if v['fullName']!=v['name'] else ''
        scope = f'<p class="venue-scope">{E(v["scope"])}</p>' if v.get('scope') else ''
        fit = f'<div class="fit-note"><strong>投稿建议</strong><p>{E(v["fit"])}</p></div>' if v.get('fit') else ''
        actions = official_link(v['source'], v.get('sourceLabel', '征稿范围')) + guide + reading + calendarlink
        correction = f'<a class="source-feedback" href="{E(feedback(v["source"],v["name"]))}">反馈勘误</a>'
        if v.get('catalogOnly'):
            footer = f'<div class="card-actions source-line">{actions}{correction}</div>'
        else:
            stamp = f'<span>核对于 {E(v.get("verifiedAt") or P["verifiedAt"])}</span>'
            footer = f'<div class="card-actions">{actions}</div><div class="source-line">{stamp}{correction}</div>'
        heading = 'venue-heading long-name' if len(v['name']) > 14 else 'venue-heading'
        cards.append(
            f'<article class="venue-card" data-grade="{gradecss}" id="venue-{E(v["id"])}" tabindex="-1" {attrs}>'
            f'<div class="venue-top"><div><span class="ccf-badge ccf-{gradecss}">{E(grade)}</span>'
            f'<span class="venue-type">{E(v["type"])}</span></div>'
            f'<label class="compare-check"><input type="checkbox" data-compare="{E(v["id"])}" '
            f'aria-label="将 {E(v["name"])} 加入对比">加入对比</label></div>'
            f'<div class="{heading}"><h2>{E(v["name"])}</h2>{fullname}</div>'
            f'{field_line}{tags(v["tags"])}{scope}{fit}{guide_note}{footer}</article>')
    pagination = '<nav class="venue-pagination" data-venue-pagination aria-label="期刊推荐分页" tabindex="-1" hidden><button type="button" class="button secondary" data-venue-prev>← 上一页</button><label class="venue-page-picker"><select data-venue-jump aria-label="跳转到指定页"></select><span data-venue-page-label></span></label><button type="button" class="button secondary" data-venue-next>下一页 →</button></nav>'
    spotlight = '<aside class="venue-spotlight"><div><span class="eyebrow">JOURNAL SPOTLIGHT</span><h2>Information Fusion</h2><p>聚焦多源信息融合的期刊 · 图像融合与多模态研究</p></div><a class="button secondary" href="venues.html?type=期刊&amp;q=Information%20Fusion#venue-information-fusion">查看期刊档案 →</a></aside>'
    types = {kind:sum(v['type']==kind for v in entries) for kind in ['期刊','会议']}
    counts = ''.join(f'<div><strong>{number}</strong><span>{"CCF "+rank+" 类" if rank!="未收录" else "领域补充"}</span></div>' for rank,number in rank_counts.items())
    filters = filterbar('venues','搜索简称、完整名称或研究方向', [
        ('type','类型',['期刊','会议']), ('ccf','级别',['A','B','C','未收录']), ('area','CCF 学科',sorted(areas)),
        ('focus','侧重',P['venueFocusOrder']), ('topic','方向',sorted({tag for v in entries for tag in v['tags']}))])
    return f'''<section class="wrap section compact-top" data-directory="venues"><div class="venue-overview"><div><p class="eyebrow">FIND THE RIGHT VENUE</p><h2>{types['期刊']} 种期刊 · {types['会议']} 个会议</h2><p>优先展示与图像融合直接相关的 A 类刊会，随后可浏览视觉与成像方向及其他学科。</p></div><div class="venue-totals">{counts}</div></div>{spotlight}{filters}
<p class="small-note venue-reading-note">级别与学科按 CCF 第七版正式目录标注。方向标签及投稿建议由本站整理，具体征稿范围请以刊会官网为准。</p>
{pagination}<div class="venue-grid">{''.join(cards)}</div>{empty()}{pagination}
<details class="venue-basis" id="ccf-basis"><summary>分类依据与排序说明</summary><p>收录《{E(P['venueClassification']['title'])}》的全部期刊和会议。跨学科条目共用一张卡片，可按各自对应的学科和级别检索。Information Fusion 等目录外资源标为「领域补充」。</p><p>图像融合核心 A 类刊会优先，随后是视觉与成像方向，其余刊会按级别浏览。本站的展示顺序仅用于查找投稿方向。{link(P['venueClassification']['source'],'CCF 目录说明')}</p></details>
<div class="comparison-bar"><button type="button" id="compare-manage" aria-expanded="false" aria-controls="compare-selection">管理已选</button><div class="compare-summary"><span id="compare-count" role="status">选择 2–3 个期刊或会议进行对比</span><div id="compare-selection" role="group" aria-label="已选刊会"></div></div><div class="comparison-actions"><button class="text-link" type="button" id="compare-clear" disabled>清空所选</button><button class="button secondary" id="compare-open" disabled>比较所选项目 →</button></div></div>
<dialog id="compare-dialog" class="portal-dialog" aria-labelledby="compare-title"><div class="dialog-heading"><h2 id="compare-title">期刊与会议对比</h2><button type="button" data-close-dialog aria-label="关闭对比" autofocus>×</button></div><button type="button" class="text-link compare-share" data-copy data-copy-feedback="已复制对比链接">复制对比链接</button><div id="compare-content"></div></dialog></section>'''


def metrics():
    from metric_formulas import render_metric_formula
    from metric_reading import BENCHMARK_NAMES, COMMON_METRICS, interpretation
    from metric_catalog import sample_fingerprint, sample_payload
    from site_policy import METRIC_PRELOAD

    rows = P['metrics']
    by_id = {m['id']: m for m in rows}
    common_links, fused_cards = [], []

    def direction_badge(metric_id):
        kind, label, explanation = interpretation(metric_id)
        return f'<span class="measure-direction direction-{kind}" title="{E(explanation)}">{E(label)}</span>'

    def result_card(m, mode, index, *, fused_stat=False):
        metric_id = m['id']
        display_id = ('fused-' if fused_stat else '') + metric_id
        group_attr = 'data-result-extra' if fused_stat else 'data-result-group'
        return f'<div class="measure-value" id="result-{E(display_id)}" {group_attr}="{mode}" data-metric-id="{E(metric_id)}" data-export-index="{index}" tabindex="-1"><a href="#definition-{E(metric_id)}"><b>{E(metric_id)}</b> {E(m["name"])}</a><strong id="metric-{E(display_id.lower())}">—</strong><div class="measure-reading"><small>{E(m["unit"])}</small>{direction_badge(metric_id)}</div></div>'

    for index, (metric_id, short_name) in enumerate(COMMON_METRICS):
        m = by_id[metric_id]
        fused_stat = m['group'] == 'single'
        target = ('fused-' if fused_stat else '') + metric_id
        kind, direction, _ = interpretation(metric_id)
        symbol = {'higher':'↑', 'lower':'↓', 'proxy':'↗'}[kind]
        common_links.append(f'<a href="#result-{E(target)}" aria-label="{E(metric_id)} {E(short_name)}，{E(direction[2:])}" title="{E(direction)}"><b>{E(metric_id)} <i class="quick-symbol direction-{kind}" aria-hidden="true">{symbol}</i></b><span>{E(short_name)}</span></a>')
        if fused_stat:
            fused_cards.append(result_card(m, 'fusion', len(rows) + index, fused_stat=True))
    groups = [('single', '单图统计', '一张评估图'), ('fusion', '融合对照', 'IR、VIS 与融合图')]
    counts = {key: sum(m['group'] == key for m in rows) for key, _, _ in groups}
    buttons = ''.join(f'<button type="button" disabled data-metric-mode="{key}" aria-pressed="{str(key=="fusion").lower()}"><strong>{title}</strong><span>{subtitle} · {counts[key]} 项</span></button>' for key,title,subtitle in groups)
    inputs = []
    for key,title in [('ir','输入 IR'),('vis','输入 VIS'),('fused','融合图 F')]:
        file_id = 'metric-file' if key == 'fused' else 'metric-file-' + key
        inputs.append(f'<div class="measure-source" data-source="{key}"><button type="button" class="measure-frame" data-enlarge="{key}" disabled aria-label="放大{title}" aria-haspopup="dialog" aria-controls="metric-preview"><canvas width="4" height="3" aria-hidden="true"></canvas><span aria-hidden="true">⤢</span></button><div class="measure-source-text"><strong>{title}</strong><span data-image-name>待选择</span></div><label class="measure-file">选择图片<input id="{file_id}" type="file" data-metric-file="{key}" aria-label="选择{title}" accept="image/png,image/jpeg,image/webp,image/bmp"></label></div>')
    result_sections, definitions = [], []
    for key, title, _ in groups:
        group_rows = [m for m in rows if m['group'] == key]
        categories = dict.fromkeys(m['category'] for m in group_rows)
        definition_sections = []
        order = {metric_id:i for i,metric_id in enumerate(export_columns(rows,key))}
        for category in categories:
            members = [m for m in group_rows if m['category'] == category]
            result_topics, definition_topics = [], []
            for topic in dict.fromkeys(m['subcategory'] for m in members):
                metrics = [m for m in members if m['subcategory'] == topic]
                cards, items = [], []
                for m in metrics:
                    label = f'<b>{E(m["id"])}</b> {E(m["name"])}'
                    cards.append(result_card(m, key, order[m["id"]]))
                    ref = link(m['source'], m.get('sourceLabel', '定义参考')) if m.get('source') else ''
                    explanation = interpretation(m['id'])[2]
                    names = BENCHMARK_NAMES.get(m['id'], ())
                    alternate = f'<p class="measure-aliases">相关写法 · {E("、".join(names))}</p>' if names else ''
                    items.append(f'<details id="definition-{E(m["id"])}" class="measure-definition"><summary>{label}</summary>{alternate}<p class="measure-interpretation">{direction_badge(m["id"])} {E(explanation)}</p>{render_metric_formula(m)}<p>{E(m["description"])}</p><p>{E(m["caution"])}</p>{ref}</details>')
                heading = f'<h5>{E(topic)} <small>{len(metrics)} 项</small></h5>'
                result_topics.append(f'<section class="measure-subcategory" data-subcategory="{E(topic)}">{heading}<div class="measure-values">{"".join(cards)}</div></section>')
                definition_topics.append(f'<section class="definition-subcategory" data-subcategory="{E(topic)}">{heading}{"".join(items)}</section>')
            heading = f'<h4>{E(category)} <small>{len(members)} 项</small></h4>'
            hidden = ' hidden' if key == 'single' else ''
            result_sections.append(f'<section class="measure-result-section" data-mode="{key}" data-category="{E(category)}"{hidden}>{heading}<div class="measure-topic-grid">{"".join(result_topics)}</div></section>')
            definition_sections.append(f'<section class="definition-category" data-category="{E(category)}">{heading}<div class="definition-columns">{"".join(definition_topics)}</div></section>')
        definitions.append(f'<section class="definition-mode" data-mode="{key}"><h3>{title} <small>{counts[key]} 项</small></h3>{"".join(definition_sections)}</section>')
    return f'''<section class="wrap section compact-top">
    <div class="metric-lab measure-lab" id="metric-lab" data-worker-src="assets/metrics-core.js">
      <script data-sample-version="{sample_fingerprint()[:12]}">{METRIC_PRELOAD}</script>
      <script type="application/json" id="metric-sample-scores">{sample_payload()}</script>
      <header class="measure-head">
        <div><p class="eyebrow">IMAGE FUSION LAB</p><h2>图像融合评估台</h2><p>选用配准样例或自己的图像，查看 {len(rows)} 项指标的数值、公式与适用条件。</p></div>
        <a class="measure-library" href="https://mmifusion.github.io/Metrics/" target="_blank" rel="noopener noreferrer">
          <img src="assets/metric-library.svg" width="88" height="66" alt="">
          <span class="measure-library-copy">
            <strong>指标代码库 <span lang="en">MMIF Metrics</span></strong>
            <small>查阅源码、公式与参考文献</small>
            <span class="measure-code-release">下载 Python 实现</span>
          </span>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 16 16" fill="currentColor" shape-rendering="crispEdges"><path d="M5 1h10v10h-2V5h-2v2H9v2H7v2H5v2H3v2H1v-2h2v-2h2V9h2V7h2V5h2V3H5z"/></svg>
          <span class="sr-only">在新标签页打开</span>
        </a>
      </header>
      <div class="measure-content"><div class="measure-modes" role="group" aria-label="评估模式">{buttons}</div>
      <div class="measure-toolbar"><label>实例图<select id="metric-example"><option value="farm">TNO · 农场</option><option value="entrance">TNO · 行人</option></select></label><label>融合方式<select id="metric-fusion-method"><option value="mean">逐像素均值</option><option value="max">逐像素最大值</option></select></label><small>本地上传支持 PNG、JPEG、WebP、BMP，每张最多 20 MB。</small></div>
      <div class="measure-sources">{''.join(inputs)}</div>
      <p class="measure-hint" id="metric-hint">正在准备评估工具，已选的样例和图片会保留。</p>
      <details class="measure-protocol"><summary>样例来源与计算约定</summary><p>农场与行人的两路输入均来自 Alexander Toet / TNO（Soesterberg, The Netherlands）。{link("https://doi.org/10.6084/m9.figshare.1008029.v2","原始数据")} · {link("https://creativecommons.org/licenses/by/4.0/","CC BY 4.0")}。行人对应 Kaptein_1123 场景，融合原图由本站提供，三张图均为 620 × 450 像素。</p><p>融合对照中，均值取两路同位置灰度的算术平均并四舍五入，最大值逐像素保留较亮的灰度。行人默认展示本站提供的融合图。渐变的红外输入沿水平方向变化，可见光输入沿垂直方向变化。棋盘的两路方格边长分别为 16 和 32 像素。黑白使用一张纯黑图与一张纯白图。单图统计直接读取对应示例；上传时按所选原图计算。</p><p>按解码后的原始分辨率计算，透明像素与白底合成，彩色图按 0.299R + 0.587G + 0.114B 四舍五入到 8 位灰度。单图指标描述评估图的灰度、纹理或清晰度。融合对照指标把 IR 和 VIS 当作源输入。接近某一路输入的程度，应结合任务及另一模态的信息保留情况解读。</p><p>2026 年 11 月 28 日更新了 AG、PIQE、SSIM、GMSD、QY 的计算约定和转灰度时的舍入。同日校正了 LABF 和 NABF 的梯度尺度与边界处理，提高了近常量图像的标准差和相关系数精度，以及互信息对微弱关联的分辨能力。比较旧实验时，请用同一版本重算各组图像。</p></details>
      <nav class="measure-quick" aria-labelledby="metric-quick-title"><h3 id="metric-quick-title">图像融合常用 32 项</h3><p>选择指标跳到本次结果。EN、SD、SF、AG 直接取自当前融合图。</p><div class="measure-quick-legend" aria-label="指标方向"><span class="direction-higher">↑ 越大越好</span><span class="direction-lower">↓ 越小越好</span><span class="direction-proxy">↗ 通常看高值，也受噪声或反差影响</span></div><div class="measure-quick-grid">{''.join(common_links)}</div></nav>
      <div class="measure-result-head"><div><h3>计算结果</h3><p id="metric-image-info"></p><p id="metric-message" role="status"></p><button type="button" class="text-link" hidden id="metric-retry">重新计算</button></div>
      <button class="button secondary" type="button" id="metric-export" disabled>导出结果 CSV ↓</button></div>
      <details id="metric-source-pairs" class="measure-pairs" hidden>
        <summary><b>双源对照</b><span>分别查看红外、可见光与融合图的 12 项得分</span></summary>
        <p>IR 是红外图，VIS 是可见光图，F 是融合图。单路相似度高，可能只是更接近该输入。对照两路得分时，请同时查看目标与背景纹理。</p>
        <table aria-label="分源得分与双源汇总"><thead><tr><th scope="col">指标</th><th scope="col">IR 与 F</th><th scope="col">VIS 与 F</th><th scope="col">双源汇总</th><th scope="col">汇总方式</th></tr></thead><tbody></tbody></table>
        <div><p>VIF 与 VIFp 使用相同的两路分量。无边缘的输入不参与 Qabf 加权。无定义的分量记作 NA，零误差时 PSNR 为 +∞。</p>
          <button type="button" class="text-link" id="metric-pair-export" disabled>导出双源对照 CSV ↓</button></div>
      </details>
      <div class="measure-result-tools" hidden><label>查找结果<input type="search" id="metric-find" placeholder="如 MI、VIF 或边缘" autocomplete="off" maxlength="180"></label><label>指标大类<select id="metric-category"><option value="">全部大类</option></select></label><label>细分用途<select id="metric-subcategory"><option value="">全部用途</option></select></label><a class="text-link" href="#metric-guide">查看对应公式 ↓</a></div>
      <div class="measure-matches" hidden><p role="status" id="metric-found"></p><button class="text-link" id="metric-show-all" type="button">清除筛选</button></div>
      <section class="measure-fused-stats"><h4>当前融合图的单图统计</h4><div class="measure-values">{''.join(fused_cards)}</div></section>
      {"".join(result_sections)}</div>
      <dialog id="metric-preview" class="measure-dialog" aria-labelledby="metric-preview-caption"><div><h3 id="metric-preview-caption">图像预览</h3><button type="button" data-preview-close autofocus>关闭</button></div><canvas aria-label="放大图像"></canvas></dialog></div>
      <noscript><p class="note-box">下方可查看指标公式。启用 JavaScript 后可以选择样例或自己的图像在线计算。</p></noscript>
      <section class="measure-guide" id="metric-guide" aria-labelledby="metric-guide-title"><header class="section-heading"><div><h2 id="metric-guide-title">指标公式与计算说明</h2><p>F 为评估图或融合图，A 和 B 分别为红外与可见光输入，N 为像素数。点击指标可展开公式、计算约定与适用条件。</p></div></header>
      <details class="measure-protocol" id="metric-coverage"><summary>常用基准覆盖与指标选择</summary><p>做红外与可见光融合，可先查看<a class="text-link" href="#definition-Qabf">边缘保留（Qabf）</a>、<a class="text-link" href="#definition-MI">互信息（MI）</a>与<a class="text-link" href="#definition-QP">相位一致性（QP）</a>。多曝光可查看 <a class="text-link" href="#definition-MEF-SSIM">MEF-SSIM</a>。相同指标在不同工具中可能使用不同的窗口和边界处理，展开条目可核对本站公式。</p><p>复现 CDDFuse 时，作者代码的 VIFF 函数对应本站 <a class="text-link" href="#definition-VIF">VIF</a>。其 MI 以 nat 计，本站 bit 值乘 ln 2 即可换算。其 SSIM 对两路求和，本站取均值，复现时还需核对窗口。{link("https://github.com/Zhaozixiang1228/MMIF-CDDFuse/blob/main/utils/Evaluator.py","查看 CDDFuse 作者实现")}</p>
      <p>DenseFuse 与 NestFuse 的 SSIMa 对两路 SSIM 取均值，可查<a class="text-link" href="#definition-SSIM">SSIM</a>。DenseFuse 的 MS_SSIM 引用 Ma 等的<a class="text-link" href="#definition-MEF-SSIM">多曝光结构相似性</a>，NestFuse 的 VIF 引用 Han 等的<a class="text-link" href="#definition-VIFF">融合视觉保真度</a>。{link("https://arxiv.org/pdf/1804.08361#page=6","DenseFuse 公式（8）")} · {link("https://arxiv.org/pdf/2007.00328#page=6","NestFuse 公式（11）")}</p>
      <p>运行 Fast-FMI 时，作者的 fmi.m 省略特征参数会选择<a class="text-link" href="#definition-FMI-EDGE">二值边缘（FMI-EDGE）</a>。要比较原始灰度，在作者函数中指定 none，对应本站<a class="text-link" href="#definition-FMI-PIXEL">像素版</a>。{link("https://github.com/mhaghighat/fmi/blob/master/fmi.m#L54-L85","查看特征选择代码")}</p>
      <p>复现 VIFB 的交叉熵可选 <a class="text-link" href="#definition-CE">CE</a>。若源图的某个灰度在融合图中消失，CE 跳过该灰度，<a class="text-link" href="#definition-OCE">OCE</a> 则返回正无穷。</p><p>单图统计中的共生、游程、连通区和邻域指标描述纹理。<a class="text-link" href="#definition-NIQE">NIQE</a> 衡量图像与自然照片统计的距离，<a class="text-link" href="#definition-BRISQUE">BRISQUE</a> 根据自然图像训练模型预测失真程度。评价红外图时，可将这些结果与目标边缘、可见光纹理及融合对照分数一起解读。</p><p>{link("https://github.com/MMIFusion/MMIFusion.github.io/blob/main/docs/METRIC-COVERAGE.md","查看基准清单、同义指标与适用范围")}</p></details>
      <div class="definition-tools" hidden><label>查找指标<input type="search" id="metric-formula-query" placeholder="输入简称、名称或用途" autocomplete="off"></label><label>计算模式<select id="metric-formula-mode"><option value="">全部模式</option><option value="single">单图统计</option><option value="fusion">融合对照</option><option value="combined">融合及附加统计</option></select></label><label>指标大类<select id="metric-formula-category"><option value="">全部大类</option></select></label><label>细分用途<select id="metric-formula-subcategory"><option value="">全部用途</option></select></label><p id="metric-formula-count" role="status"></p></div>
      <p class="definition-empty" hidden>没有匹配的指标。<button class="text-link" type="button" id="metric-formula-reset">清除筛选</button></p>
      <div class="measure-definitions">{''.join(definitions)}</div></section>
    </section>'''

def downloads():
    return f'''<section class="wrap section compact-top"><div class="section-heading"><div><p class="eyebrow">READY FOR YOUR NEXT FIGURE</p><h2>下载后，就能开始画。</h2><p>本站原创基础模板，均可直接下载。示意数据仅用于演示排版。</p></div></div><div class="download-grid"><article class="download-card template-feature"><span class="file-type">SVG · 可编辑</span><h3>双模态融合框架图</h3><img src="downloads/fusion-diagram.svg" width="640" height="260" alt="可编辑双模态融合框架图示例"><p>包含两路输入、编码器、融合模块和输出。可在矢量编辑器中修改。</p><a class="button secondary" href="downloads/fusion-diagram.svg" download>下载框架图 ↓</a></article><article class="download-card"><span class="file-type">PYTHON · MATPLOTLIB</span><h3>论文折线图模板</h3><p>三组演示方法、明确的线型与标记，运行后导出 PDF 和 PNG。数据集中在脚本开头，便于替换。</p><div class="line-preview" aria-hidden="true"><span>——●—— 方法 A</span><span>– – ■ – – 方法 B</span><span>····▲···· 方法 C</span></div><a class="button secondary" href="downloads/plot_template.py" download>下载绘图脚本 ↓</a></article></div></section>'''

def contribute():
    return '''<section class="wrap section compact-top contribute-layout">
<form id="contribution-form" class="contribution-form">
<h2>让好的资源，被更多同行找到。</h2><p>填写后生成投稿内容，可复制，或带到 GitHub 继续提交。</p>
<label>资源类型<select name="type" required disabled><option>论文推荐</option><option>数据集</option><option>评估指标</option><option>团队档案</option><option>会议日程</option><option>会议期刊</option><option>招生信息</option><option>配色模板</option><option>内容勘误</option></select></label>
<label>名称 / 标题<input name="title" required disabled maxlength="150" placeholder="例如：一个红外与可见光视频融合数据集"></label>
<label>官方来源链接<input name="source" type="url" required disabled maxlength="1000" placeholder="https://…"></label>
<label>简介与补充信息<textarea name="description" required disabled maxlength="4000" rows="6" placeholder="请写明用途、研究方向。会议信息请补充年份与时区，招生信息请补充有效时间。"></textarea></label>
<div class="card-actions"><button class="button primary" type="submit" disabled>生成投稿内容 →</button><button class="button secondary" type="button" id="contribution-clear" hidden>清除本次填写</button></div>
<p class="small-note" id="contribution-save-note">填写内容暂存在当前浏览器标签页。提交到 GitHub 时，请登录并确认发布。</p>
<p class="small-note" id="contribution-fallback">也可直接前往 <a class="text-link" href="https://github.com/MMIFusion/MMIFusion.github.io/issues/new" target="_blank" rel="noopener noreferrer">GitHub 填写 ↗</a></p>
</form>
<aside class="submission-preview"><p class="eyebrow">CONTRIBUTION PREVIEW</p><h2>投稿预览</h2>
<p id="submission-help" role="status">填好表单后，可在这里核对内容。</p>
<textarea id="submission-text" readonly rows="13" aria-label="生成的投稿内容" hidden></textarea>
<div class="card-actions" id="submission-actions" hidden><button id="submission-copy" class="button secondary">复制内容</button><a id="submission-github" class="button primary" target="_blank" rel="noopener noreferrer">前往 GitHub 提交 ↗</a></div>
<div class="note-box"><strong>推荐内容需要什么？</strong><p>真实名称、原始来源和简要说明。团队及论文信息请保留完整作者与机构；失效链接、过期日期也欢迎反馈。</p></div></aside></section><script defer src="assets/contribution.js"></script>'''

def download_records(conferences, palettes, basic_palettes):
    """Validate catalogue-derived filenames and SVG/ICS fields before writing anything."""
    import re
    from site_links import checked_url

    events=[(c,e) for c in conferences for e in c['events']]
    entries=[(f'palette-{i+1}',p) for i,p in enumerate(palettes)]+[('palette-basic-'+p['id'],p) for p in basic_palettes]
    names={'mmifusion-calendar'}
    for name in [e['id'] for _,e in events]+[stem for stem,_ in entries]:
        if not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_-]*', name) or name.casefold() in names:
            raise ValueError(f'Invalid or duplicate download identifier: {name!r}')
        names.add(name.casefold())
    for c,e in events:
        if not checked_url(e.get('source',c['source'])).netloc:
            raise ValueError('A calendar source must be an absolute web URL')
    for _,p in entries:
        if not all(re.fullmatch(r'#[a-fA-F0-9]{6}', color) for color in p['colors']):
            raise ValueError('A downloadable palette has an invalid hex color')
    return events, entries


def build_downloads(palettes, basic_palettes=()):
    from palette_library import color_detail, write_archives
    from datetime import date, datetime, timedelta, timezone
    events,entries=download_records(P['conferences'],palettes,basic_palettes)
    target=ROOT/'downloads'
    target.mkdir(exist_ok=True)
    def escape(s): return str(s).replace('\r\n','\n').replace('\r','\n').replace('\\','\\\\').replace('\n','\\n').replace(';','\\;').replace(',','\\,')
    def fold(line):
        parts=[]; current=''
        for char in line:
            if len((current+char).encode())>75:
                # 保留原文空格，并把它放在续行标记后，避免行尾空白被客户端裁掉。
                text=current.rstrip(' ')
                parts.append(text);current=' '+current[len(text):]+char
            else: current+=char
        return '\r\n'.join(parts+[current])
    def calendar_text(events):
        lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//MMIFusion//Research Calendar//ZH','CALSCALE:GREGORIAN','METHOD:PUBLISH']
        for c,e in events:
            verified=c.get('verifiedAt') or P.get('calendarVerifiedAt',P['verifiedAt'])
            lines+=['BEGIN:VEVENT','UID:'+e['id']+'@mmifusion.github.io','DTSTAMP:'+date.fromisoformat(verified).strftime('%Y%m%d')+'T000000Z','SUMMARY:'+escape(c['name']+' · '+e['label'])]
            if e.get('sequence'):
                lines.append('SEQUENCE:'+str(e['sequence']))
            if e['kind']!='date':
                dt=datetime.fromisoformat(e['at']).astimezone(timezone.utc)
                lines+=['DTSTART:'+dt.strftime('%Y%m%dT%H%M%SZ'),'DTEND:'+(dt+timedelta(minutes=1)).strftime('%Y%m%dT%H%M%SZ')]
            else:
                lines+=['DTSTART;VALUE=DATE:'+date.fromisoformat(e['start']).strftime('%Y%m%d'),'DTEND;VALUE=DATE:'+date.fromisoformat(e['endExclusive']).strftime('%Y%m%d')]
            event_source=e.get('source',c['source'])
            lines+=['DESCRIPTION:'+escape(e['original']+'\n官方来源：'+event_source+'\n核对日期：'+verified),'URL:'+event_source,'END:VEVENT']
        return '\r\n'.join(fold(l) for l in lines+['END:VCALENDAR'])+'\r\n'
    for c,e in events: (target/(e['id']+'.ics')).write_bytes(calendar_text([(c,e)]).encode())
    (target/'mmifusion-calendar.ics').write_bytes(calendar_text(events).encode())
    for stem,p in entries:
        swatches=''.join(f'<rect x="{20+j*120}" y="65" width="120" height="110" fill="{color}"/><text x="{80+j*120}" y="205" text-anchor="middle" font-size="15" fill="#333">{color}</text>' for j,color in enumerate(p['colors']))
        svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="250" viewBox="0 0 640 250"><rect width="640" height="250" fill="white"/><g font-family="Arial,Microsoft YaHei,sans-serif"><text x="20" y="38" font-size="21" fill="#242b30">{E(p["name"])} · MMIFusion</text>{swatches}<text x="20" y="236" font-size="11" fill="#777">Original palette · CC BY 4.0 · 多模态信息融合</text></g></svg>'
        (target/f'{stem}.svg').write_text(svg)
        details=[color_detail(color,role) for color,role in zip(p['colors'],p['roles'])]
        (target/f'{stem}.json').write_text(json.dumps(dict(p,colorDetails=details,creator='多模态信息融合',license='CC BY 4.0'),ensure_ascii=False,indent=2)+'\n')
    write_archives(target,entries)
    (target/'fusion-diagram.svg').write_text('''<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="360" viewBox="0 0 1000 360"><defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0 8 4 0 8" fill="none" stroke="#52616a"/></marker></defs><rect width="1000" height="360" fill="white"/><g font-family="Arial,Microsoft YaHei,sans-serif" text-anchor="middle" fill="#253B53"><text x="500" y="38" font-size="22">Dual-modal fusion · Editable figure template</text><rect x="40" y="90" width="140" height="80" rx="8" fill="#B7CDD9"/><rect x="40" y="215" width="140" height="80" rx="8" fill="#E5B8A2"/><rect x="260" y="90" width="170" height="80" rx="8" fill="#dfe8ee" stroke="#6488A6"/><rect x="260" y="215" width="170" height="80" rx="8" fill="#f8e9e2" stroke="#BF5545"/><rect x="540" y="150" width="180" height="90" rx="8" fill="#edf0ec" stroke="#619282"/><rect x="800" y="150" width="160" height="90" rx="8" fill="#f3f0e8" stroke="#BD854B"/><g font-size="19"><text x="110" y="135">Visible input</text><text x="110" y="260">Infrared input</text><text x="345" y="135">Encoder A</text><text x="345" y="260">Encoder B</text><text x="630" y="202">Fusion module</text><text x="880" y="202">Fused image</text></g><text x="500" y="339" font-size="12" fill="#888">Illustrative architecture · Replace with your method · MMIFusion · CC BY 4.0</text></g><g fill="none" stroke="#52616a" stroke-width="2" marker-end="url(#arrow)"><path d="M180 130H255"/><path d="M180 255H255"/><path d="M430 130H480V177H535"/><path d="M430 255H480V213H535"/><path d="M720 195H795"/></g></svg>''')

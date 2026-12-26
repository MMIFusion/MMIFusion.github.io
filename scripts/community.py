"""Community navigation, source-based rankings and a playful research calendar."""
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
E = lambda value: html.escape(str(value), quote=True)

def daily_bar():
    # Run while the parser is still inside the bar, before the deferred application.
    initial_values = (ROOT / 'assets/live-bar.js').read_text()
    return '''<div class="daily-bar" data-live-ready="pending" role="region" aria-label="实时信息与快捷入口"><div class="wrap daily-inner"><div class="live-date"><span class="live-zone"><i class="live-dot" aria-hidden="true"></i>北京时间</span><time data-live-date>日期加载中</time><time data-live-clock>--:--:--</time></div><div class="visit-meter" data-visit-baseline="1100" data-visit-status="cached" title="本站页面访问次数（PV），不代表独立访客数。"><span class="visit-icon" aria-hidden="true">↗</span><span class="visit-label">本站访问</span><strong data-visit-count data-total="1100">1,100</strong><span data-visit-unit>次</span><span data-visit-state class="sr-only" role="status">当前显示确认保留的 1,100 次历史访问，尚未同步实时统计。</span></div><div class="daily-links"><a href="index.html#popular"><span>人气榜单</span><span class="daily-link-icon" aria-hidden="true">↗</span></a><a href="fortune.html"><span>投稿日历</span><span class="daily-link-icon" aria-hidden="true">↗</span></a><button type="button" data-luck-open><span>接好运</span><span class="daily-link-icon luck-star" aria-hidden="true">✦</span></button></div></div>''' + f'<script>{initial_values}</script></div>'

def luck_dialog():
    return '''<dialog id="luck-dialog" class="luck-dialog" aria-labelledby="luck-title"><button type="button" class="luck-close" data-luck-close aria-label="关闭好运签" autofocus>×</button><p class="eyebrow">A LITTLE LUCK FOR YOUR RESEARCH</p><div class="luck-seal" aria-hidden="true">好运</div><h2 id="luck-title">你的努力，值得好消息。</h2><p class="luck-message" data-luck-message role="status" aria-live="polite">点一下，把今天的好运收下。</p><button type="button" class="button luck-claim" data-luck-claim>接住好运 <span>✦</span></button><p class="luck-saved" data-luck-saved></p><a href="fortune.html" class="text-link">看看投稿日历 →</a><p class="luck-footnote">科研人的小仪式 · 祝福不预测录用结果</p><div class="luck-confetti" aria-hidden="true"></div></dialog>'''

# 四个榜共用一套矢量徽章，名次保留为可读文本，徽章本身只作装饰。
RANK_ART = '''<svg class="rank-art" width="0" height="0" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
<defs>
  <linearGradient id="rank-light" x1="0" y1="0" x2=".35" y2="1">
    <stop stop-color="#fff" stop-opacity=".9"/><stop offset=".47" stop-color="#fff" stop-opacity=".28"/>
    <stop offset=".51" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#fff" stop-opacity=".55"/>
  </linearGradient>
  <g id="rank-wing">
    <path d="M34 39 4 28Q5 40 16 44L10 43Q13 53 24 55L18 55Q24 64 36 65Z" fill="currentColor"/>
    <path d="M34 39 4 28Q6 35 15 38L34 45M33 48 10 43Q15 48 32 52M33 57 18 55 34 61" fill="#fff" opacity=".67"/>
  </g>
  <g id="rank-star"><path d="M0-6Q.8-.8 5 0Q.8.8 0 6Q-.8.8-5 0Q-.8-.8 0-6" fill="currentColor"/></g>
  <g id="rank-medal">
    <use href="#rank-wing"/><use href="#rank-wing" transform="translate(104) scale(-1 1)"/>
    <path d="M52 16 81 28 78 55Q76 68 52 79 28 68 26 55L23 28Z" fill="currentColor" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
    <path d="M52 16 81 28 78 55Q76 68 52 79 28 68 26 55L23 28Z" fill="url(#rank-light)"/>
    <path d="m52 23 22 9-2 22q-2 9-20 18-18-9-20-18l-2-22Z" fill="currentColor" stroke="#fff" stroke-width="1.7"/>
    <path d="m52 24 21 9-2 21q-2 9-19 17-17-8-19-17l-2-21Z" fill="url(#rank-light)"/>
    <path d="m47 66 5-2 5 2-5 3Z" fill="#fff"/>
    <use href="#rank-star" x="17" y="21"/><use href="#rank-star" x="87" y="14" transform="translate(22 5) scale(.75)"/>
  </g>
  <g id="rank-gold">
    <use href="#rank-medal"/>
    <path d="M41 20 37 5l9 6 6-10 6 10 9-6-4 15Z" fill="currentColor" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="m52 6 3 6-3 4-3-4Z" fill="#fff6c1"/>
    <use href="#rank-star" x="87" y="68"/><use href="#rank-star" x="11" y="72" transform="translate(8 18) scale(.7)"/>
  </g>
  <g id="rank-ribbon">
    <path d="M34 54 24 76l11-2 6 8 11-25 11 25 6-8 11 2-10-22Z" fill="currentColor"/>
    <path d="m43 59-7 15m25-15 7 15" stroke="#fff" stroke-width="2" opacity=".72"/>
    <circle cx="52" cy="45" r="27" fill="currentColor"/>
    <circle cx="52" cy="45" r="25.5" fill="url(#rank-light)"/>
    <circle cx="52" cy="45" r="21" fill="var(--wash)" stroke="#fff" stroke-width="1.5"/>
    <path d="M34 35Q52 19 70 35" fill="none" stroke="#fff" stroke-width="2"/>
    <path d="m52 58 4 3-4 3-4-3Z" fill="currentColor"/>
  </g>
  <g id="rank-step">
    <path d="M52 18 78 33v27L52 75 26 60V33Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="var(--wash)"/>
    <path d="m40 61 12 7 12-7-12 3Z" fill="currentColor"/>
  </g>
  <path id="rank-share" d="M21 10 12.5 3v4C6 7.6 3 12 3 20q3-7 9.5-6v4Z"/>
</defs></svg>'''


def ranking(articles):
    stats = json.loads((ROOT / 'data/article-stats.json').read_text())
    snapshot_dates = '、'.join(stats.get('snapshotDates', [stats['snapshotDate']]))
    by_id = {a['id']: a for a in articles}
    metrics = [('reads', '阅读榜', '阅读'), ('likes', '点赞榜', '点赞'), ('shares', '转发榜', '转发'), ('watching', '在看榜', '在看')]
    icons = {
        'reads': '<path d="M2 12q10-15 20 0-10 15-20 0Z"/><circle cx="12" cy="12" r="3"/>',
        'likes': '<path d="M7 10 12 3q4-1 2 6h6q2 0 1 4l-2 7H7ZM7 10H3v10h4"/>',
        'shares': '<use href="#rank-share"/>',
        'watching': '<path d="M12 21 3.5 12C-2 4 8 0 12 7c4-7 14-3 8.5 5Z"/>'
    }
    tabs = ''.join(f'<button type="button" data-rank-tab="{key}" aria-pressed="{str(i == 0).lower()}" aria-controls="rank-{key}"><svg viewBox="0 0 24 24" aria-hidden="true">{icons[key]}</svg>{label}</button>' for i, (key, label, _) in enumerate(metrics))
    groups = []
    for key, label, unit in metrics:
        selected = sorted((r for r in stats['records'] if r[key] is not None), key=lambda r: (-r[key], -r['reads'], r['id']))[:10]
        # 条长只比较同一指标，按本榜最高值归一化。同分时长度相同。
        peak = selected[0][key] if selected else 0
        rows = []
        for i, record in enumerate(selected, 1):
            a = by_id[record['id']]
            details = ''.join(f'<span>{name} <b>{record[field]:,}</b></span>' for field, _, name in metrics if field != key and record[field] is not None)
            if i <= 3:
                badge = 'gold' if i == 1 else 'medal'
            else:
                badge = 'ribbon' if i <= 6 else 'step'
            ratio = record[key] / peak if peak else 0
            snapshot = record.get('snapshotDate', stats['snapshotDate'])
            rows.append(f'''<li class="rank-card" data-rank-id="{a['id']}" data-rank-value="{record[key]}">
<div class="rank-number" role="img" aria-label="第 {i} 名"><div class="rank-badge"><svg viewBox="0 0 104 92" aria-hidden="true"><use href="#rank-{badge}"/></svg><span>{i}</span></div></div>
<div class="rank-body">
<div class="rank-meta"><span>{E(a['section'])}</span><time datetime="{a['date']}">{a['date'].replace('-', '.')}<span> 发布</span></time><time datetime="{snapshot}">统计 {snapshot.replace('-', '.')}</time></div>
<h3 id="rank-{key}-{i}-title"><a href="{E(a['url'])}" target="_blank" rel="noopener noreferrer">{E(a['title'])}</a></h3></div>
<div class="rank-counts"><strong>{record[key]:,}<small>{unit}</small></strong><div class="rank-track" aria-hidden="true"><i style="width:{ratio:.2%}"></i></div><div class="rank-details">{details}</div></div>
<div class="rank-actions" role="group" aria-labelledby="rank-{key}-{i}-title">
<button type="button" data-bookmark="{a['id']}" class="rank-save" aria-pressed="false" title="收藏在当前浏览器，与公众号收藏统计分开">☆<span>收藏</span></button>
<button type="button" data-share-url="{E(a['url'])}" data-share-title="{E(a['title'])}"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#rank-share"/></svg>转发</button>
<a href="{E(a['url'])}" target="_blank" rel="noopener noreferrer">阅读全文 <span aria-hidden="true">↗</span></a></div></li>''')
        size = len(f'{peak:,}')
        groups.append(f'<section class="rank-group" id="rank-{key}" data-rank-group="{key}" aria-label="{label}前十"><h3 class="rank-group-title">{label} · TOP 10</h3><ol class="rank-grid" role="list" style="--rank-size:{size}ch">{"".join(rows)}</ol></section>')
    return f'''<section class="wrap section popularity-section" id="popular" aria-labelledby="popular-title">{RANK_ART}
<div class="rank-toolbar"><div class="section-heading"><div><p class="eyebrow">COMMUNITY FAVORITES / TOP 10</p><h2 id="popular-title">公众号人气榜，先读这十篇。</h2><p>看看大家在读什么，收藏喜欢的文章。</p></div></div>
<span class="rank-snapshot">公众号数据更新<strong>{stats['snapshotDate'].replace('-', '.')}</strong></span>
<div class="rank-tabs" role="group" aria-label="排行榜排序方式">{tabs}</div><a href="papers.html?saved=1#article-results">我的收藏 ☆</a></div>
{''.join(groups)}
<p class="ranking-note">按公众号导出数据从高到低取前 10 名，横条长度以本榜第一名为准。同分时依次按阅读数、文章编号排序。<br>汇总 {snapshot_dates} 的导出数据，每篇只取最新记录。收藏仅保存在当前浏览器，站内转发不计入榜单。</p></section>'''

def fortune_teaser():
    return '''<section class="wrap fortune-teaser"><div class="fortune-orb" aria-hidden="true">宜</div><div><p class="eyebrow">A GOOD DAY TO BEGIN</p><h2>认真准备，也接一点好运。</h2><p>翻翻科研版投稿日历，给努力中的自己一个小小祝福。</p></div><div class="fortune-teaser-actions"><a href="fortune.html" class="button secondary">翻开投稿日历 →</a><button class="button luck-claim" type="button" data-luck-open>接个好运 ✦</button></div></section>'''

def fortune_page():
    return '''<div class="wrap fortune-page section compact-top"><div class="fortune-intro"><span>科研版黄历</span><p>好日子是个好心情，认真准备才是底气。这里是趣味日签，不是传统黄历或录用预测；实际提交以<a href="calendar.html">会议截止时间</a>为准。</p></div><div class="fortune-layout"><section class="fortune-calendar" aria-label="趣味投稿日历"><div class="fortune-calendar-top"><div><p class="eyebrow">PICK YOUR DAY</p><h2 data-fortune-month>投稿日历</h2></div><div class="month-controls"><button type="button" data-month-step="-1" aria-label="上个月">←</button><button type="button" data-month-today>今天</button><button type="button" data-month-step="1" aria-label="下个月">→</button></div></div><div class="fortune-weekdays" aria-hidden="true"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div><div class="fortune-days" data-fortune-days role="group" aria-label="选择日期"></div><p class="calendar-key"><span class="key-lucky"></span>大吉 / 宜投 · 点击日期或用方向键查看日签</p><noscript><p>启用 JavaScript 可翻阅趣味日历；真实会议日期可在会议日历中直接查看。</p></noscript></section><aside class="fortune-detail" aria-labelledby="fortune-detail-title"><div class="fortune-detail-top"><time data-fortune-date>选个好日子</time><span>科研日签</span></div><div class="fortune-verdict" data-fortune-verdict>宜投</div><h2 id="fortune-detail-title" data-fortune-title>认真准备的今天，就是好日子。</h2><p data-fortune-note>整理好文件，再按下提交键。</p><dl class="fortune-advice"><div><dt>宜</dt><dd data-fortune-do>检查格式 · 核对附件 · 从容提交</dd></div><div><dt>忌</dt><dd data-fortune-avoid>压哨赶稿 · 忘记匿名</dd></div></dl><button type="button" class="button luck-claim" data-luck-open>接住这份好运 ✦</button><p class="fortune-detail-note">同一天的日签保持一致 · 仅作趣味祝福</p></aside></div><section class="submission-checklist"><div><p class="eyebrow">GOOD PREPARATION, GOOD BEGINNING</p><h2>把好运，交给充分准备。</h2><p>提交前的小检查，勾选状态仅保存在当前浏览器。</p></div><div class="submission-checks"><label><input type="checkbox" data-submission-check="format">核对模板、页数与匿名要求</label><label><input type="checkbox" data-submission-check="files">检查主文、补充材料与附件</label><label><input type="checkbox" data-submission-check="authors">确认作者信息与投稿信息</label><label><input type="checkbox" data-submission-check="deadline">确认截止时区，预留上传时间</label></div></section><a class="text-link" href="calendar.html">查看真实会议截止日期 →</a></div>'''

# 每个方向一幅装饰线稿，头像仍直接引用原图。
ACCOUNT_SKETCHES = {
    'arxivdaily': '''<g transform="translate(19 17) rotate(-12 16 16)">
      <rect x="7" y="3" width="20" height="26" rx="2"/><path d="M4 8H2v24a2 2 0 0 0 2 2h18v-2M11 10h11M11 15h11M11 20h7"/></g>
      <path d="m185 32 31-13-9 28-8-10-5 5v-8l16-11-13 13Z" stroke-linejoin="round"/>
      <path d="M145 55q27 11 45-11" stroke-dasharray="2 5"/>''',
    'aerial': '''<g transform="translate(35 33) rotate(-30)"><rect x="-6" y="-9" width="12" height="18" rx="2"/>
      <path d="M-18-5h9V5h-9zM9-5h9V5H9zM-9 0h3M6 0h3M-4-12q4-5 8 0M-7-15q7-8 14 0M0 9v4"/></g>
      <path d="M177 40h39a6 6 0 0 0-3-11 11 11 0 0 0-21 2 6 6 0 0 0-9 5h-6M192 46h14M185 46h2"/>
      <path d="m20 62 52-27" stroke-dasharray="2 6"/>''',
    'rsdl': '''<path d="M-5 38Q13 40 18 24T48-3M-4 46q22 0 29-19T62-2M-4 54q27 1 36-22T81-3M-3 63q34 0 44-26T94 0"/>
      <path d="M189 51q-21 7-2 11t30-2q14-5-6-9M210 31a10 10 0 1 0-20 0q0 8 10 20 10-12 10-20Z"/><circle cx="200" cy="31" r="3.5"/>''',
    'lowlevelcv': '''<path d="M20 26v-7h8m13 0h8v7M20 40v7h8m13 0h8v-7M23 41l8-10 7 8 4-4 5 6"/><circle cx="39" cy="26" r="2.5"/>
      <path d="M186 27h8v8h-8zM198 39h8v8h-8zM198 15h8v8h-8zM210 27h8v8h-8z"/>
      <path d="M188 41h4v4h-4zM200 29h4v4h-4zM223 18h5v5h-5z" fill="currentColor" stroke="none"/>''',
    'xiaobai': '''<path d="m28 22-10 10 10 10m16-20 10 10-10 10m-4-23-8 26"/>
      <path d="m202 17 14 8v16l-14 8-14-8V25zm0 32V33l14-8m-14 8-14-8M181 52h10m4 4h15" stroke-linejoin="round"/>''',
}


def account_recommendations(accounts):
    cards = []
    for account in accounts:
        key, name = E(account['id']), E(account['name'])
        sketch = ACCOUNT_SKETCHES.get(account['id'], '')
        website = ''
        if url := account.get('website'):
            domain = url.removeprefix('https://').rstrip('/')
            website = f'<a class="account-website" href="{E(url)}" target="_blank" rel="noopener noreferrer" aria-label="{name}官网，{E(domain)}">{E(domain)} <span aria-hidden="true">↗</span></a>'
        cards.append(f'''<article class="account-card" id="account-{key}" aria-labelledby="account-{key}-name">
  <div class="account-art">
    <svg viewBox="0 0 240 78" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.6" aria-hidden="true">{sketch}</svg>
    <div class="account-avatar"><img src="assets/recommended-accounts/{E(account['avatar'])}" width="96" height="96" loading="lazy" alt=""></div>
  </div>
  <h3 id="account-{key}-name">{name}</h3>
  <p>{E(account['description'])}</p>
  <div class="account-actions">{website}
  <button type="button" class="account-copy" title="复制公众号名" data-copy="{name}" data-copy-feedback="已复制「{name}」，可在微信中搜索" aria-label="复制公众号名：{name}">
    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="8" y="8" width="13" height="13" rx="3"/><path d="M5 16a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3h8a2 2 0 0 1 2 2"/></svg><span>复制<span>公众号名</span></span>
  </button></div>
</article>''')
    return f'''<section class="account-recommendations" id="recommended-accounts" aria-labelledby="recommended-title">
  <div class="account-heading">
    <div><p class="eyebrow" lang="en">RECOMMENDED ACCOUNTS</p><h2 id="recommended-title">优质公众号推荐</h2></div>
    <p class="account-tip"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 15 4 17l1-4A7 7 0 0 1 3 8c0-4 4-6 8-6 3 0 6 2 7 5"/><path d="M22 15c0 2-1 3-2 4l1 3-4-1h-2c-4 0-7-3-7-6s3-6 7-6 7 3 7 6Z"/><path d="M13 15h.2m3.6 0h.2" stroke-width="2.4"/></svg>复制名称，在微信中搜索关注</p>
  </div>
  <div class="account-grid">{''.join(cards)}</div>
</section>'''


def advertising(accounts):
    return '''<div class="wrap section compact-top">
<section class="alliance" id="alliance" aria-labelledby="alliance-title">
  <div class="alliance-intro">
    <p class="eyebrow" lang="en">ACADEMIC ALLIANCE</p>
    <h2 id="alliance-title">学术公众号联盟</h2>
    <p>欢迎分享论文、开源项目与数据集，也欢迎来做一场线上学术 Talk。</p>
    <a class="alliance-submit" href="submission.html">我要投稿 <span aria-hidden="true">→</span></a>
  </div>
  <ul class="alliance-members" aria-label="联合发起公众号">
    <li><img src="assets/avatar.png" width="108" height="108" alt=""><strong><span>多模态</span>信息融合</strong></li>
    <li><img src="assets/alliance/xbotics.png" width="108" height="108" alt=""><strong><span lang="en">Xbotics</span><wbr>具身智能实验室</strong></li>
    <li><img src="assets/alliance/vln.jpg" width="108" height="108" alt=""><strong><span>视觉语言</span>导航</strong></li>
  </ul>
</section>
''' + account_recommendations(accounts) + '''
<div class="cooperation-grid"><article><span>01 / RESEARCH</span><h2>学术推广</h2><p>论文、开源项目与数据集介绍。请准备原始链接、研究亮点和可公开素材。</p><a href="contribute.html?type=论文推荐">先整理资源信息 →</a></article><article><span>02 / COMMUNITY</span><h2>活动宣传</h2><p>学术会议、研讨活动与公开招募。请提供主办方、时间、参与方式和官方来源。</p><a href="about.html#connect" data-qr-open>沟通宣传需求 →</a></article><article><span>03 / PARTNERSHIP</span><h2>品牌合作</h2><p>科研工具、学习资源与相关产品合作。请介绍产品、服务对象、合作形式与期望时间。</p><a href="about.html#connect" data-qr-open>联系合作咨询 →</a></article></div><section class="cooperation-contact"><div><h2>联系多模态信息融合</h2><p>添加微信 <strong>MMIFusion_</strong>，备注“合作咨询”。请附项目链接、合作目标和期望排期。品牌合作的具体形式与费用请单独咨询。</p><p class="small-note">合作内容将标注广告或合作属性；本站不承诺论文录用、阅读量或转化效果。</p></div><div><a class="button primary" href="about.html#connect" data-qr-open>扫码联系合作 ↗</a><button class="text-link" type="button" data-copy="MMIFusion_">复制微信号</button></div></section></div>'''

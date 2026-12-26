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

def ranking(articles):
    stats = json.loads((ROOT / 'data/article-stats.json').read_text())
    snapshot_dates = '、'.join(stats.get('snapshotDates', [stats['snapshotDate']]))
    by_id = {a['id']: a for a in articles}
    metrics = [('reads', '阅读榜', '阅读'), ('likes', '点赞榜', '点赞'), ('shares', '转发榜', '转发'), ('watching', '在看榜', '在看')]
    tabs = ''.join(f'<button type="button" data-rank-tab="{key}" aria-pressed="{str(i == 0).lower()}" aria-controls="rank-{key}">{label}</button>' for i, (key, label, _) in enumerate(metrics))
    groups = []
    for key, label, unit in metrics:
        selected = sorted((r for r in stats['records'] if r[key] is not None), key=lambda r: (-r[key], -r['reads'], r['id']))[:10]
        rows = []
        for i, record in enumerate(selected, 1):
            a = by_id[record['id']]
            details = ''.join(f'<span>{name} <b>{record[field]:,}</b></span>' for field, _, name in metrics if field != key)
            rows.append(f'''<li class="rank-card" data-rank-id="{a['id']}" data-rank-value="{record[key]}"><div class="rank-number rank-number-{i}">{i:02d}</div><div class="rank-body"><div class="rank-meta"><span>{E(a['section'])}</span><time datetime="{a['date']}">{a['date'].replace('-', '.')}</time><span>统计 {record.get('snapshotDate', stats['snapshotDate']).replace('-', '.')}</span></div><h3><a href="{E(a['url'])}" title="{E(a['title'])}" target="_blank" rel="noopener noreferrer">{E(a['title'])}</a></h3><div class="rank-counts"><strong>{record[key]:,}<small>{unit}</small></strong><div>{details}</div></div><div class="rank-actions"><button type="button" data-bookmark="{a['id']}" class="rank-save" aria-pressed="false" title="收藏在当前浏览器，与公众号收藏统计分开">☆<span>收藏</span></button><button type="button" data-share-url="{E(a['url'])}" data-share-title="{E(a['title'])}">↗ 转发</button><a href="{E(a['url'])}" target="_blank" rel="noopener noreferrer">阅读全文 ↗</a></div></div></li>''')
        groups.append(f'<section class="rank-group" id="rank-{key}" data-rank-group="{key}" aria-label="{label}前十"><h3 class="rank-group-title">{label} · TOP 10</h3><ol class="rank-grid">{"".join(rows)}</ol></section>')
    return f'''<section class="wrap section popularity-section" id="popular" aria-labelledby="popular-title"><div class="section-heading"><div><p class="eyebrow">COMMUNITY FAVORITES / TOP 10</p><h2 id="popular-title">公众号人气榜，先读这十篇。</h2><p>看看大家在读什么，把感兴趣的研究留给下一次阅读。</p></div><span class="rank-snapshot">公众号数据更新<br><strong>{stats['snapshotDate'].replace('-', '.')}</strong></span></div><div class="rank-toolbar"><div class="rank-tabs" role="group" aria-label="排行榜排序方式">{tabs}</div><a href="papers.html?saved=1#article-results">我的收藏 ☆</a></div>{''.join(groups)}<p class="ranking-note">榜单按 Excel 原始计数降序取前 10；同值按阅读数、文章编号排序。汇总 {snapshot_dates} 的导出数据，各篇统计日期见卡片；重复文章采用最新统计，不累加。榜单不是网站实时访问量。公众号收藏数据不完整，此处收藏仅保存在当前浏览器，转发不回写公众号统计。</p></section>'''

def fortune_teaser():
    return '''<section class="wrap fortune-teaser"><div class="fortune-orb" aria-hidden="true">宜</div><div><p class="eyebrow">A GOOD DAY TO BEGIN</p><h2>认真准备，也接一点好运。</h2><p>翻翻科研版投稿日历，给努力中的自己一个小小祝福。</p></div><div class="fortune-teaser-actions"><a href="fortune.html" class="button secondary">翻开投稿日历 →</a><button class="button luck-claim" type="button" data-luck-open>接个好运 ✦</button></div></section>'''

def fortune_page():
    return '''<div class="wrap fortune-page section compact-top"><div class="fortune-intro"><span>科研版黄历</span><p>好日子是个好心情，认真准备才是底气。这里是趣味日签，不是传统黄历或录用预测；实际提交以<a href="calendar.html">会议截止时间</a>为准。</p></div><div class="fortune-layout"><section class="fortune-calendar" aria-label="趣味投稿日历"><div class="fortune-calendar-top"><div><p class="eyebrow">PICK YOUR DAY</p><h2 data-fortune-month>投稿日历</h2></div><div class="month-controls"><button type="button" data-month-step="-1" aria-label="上个月">←</button><button type="button" data-month-today>今天</button><button type="button" data-month-step="1" aria-label="下个月">→</button></div></div><div class="fortune-weekdays" aria-hidden="true"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div><div class="fortune-days" data-fortune-days role="group" aria-label="选择日期"></div><p class="calendar-key"><span class="key-lucky"></span>大吉 / 宜投 · 点击日期或用方向键查看日签</p><noscript><p>启用 JavaScript 可翻阅趣味日历；真实会议日期可在会议日历中直接查看。</p></noscript></section><aside class="fortune-detail" aria-labelledby="fortune-detail-title"><div class="fortune-detail-top"><time data-fortune-date>选个好日子</time><span>科研日签</span></div><div class="fortune-verdict" data-fortune-verdict>宜投</div><h2 id="fortune-detail-title" data-fortune-title>认真准备的今天，就是好日子。</h2><p data-fortune-note>整理好文件，再按下提交键。</p><dl class="fortune-advice"><div><dt>宜</dt><dd data-fortune-do>检查格式 · 核对附件 · 从容提交</dd></div><div><dt>忌</dt><dd data-fortune-avoid>压哨赶稿 · 忘记匿名</dd></div></dl><button type="button" class="button luck-claim" data-luck-open>接住这份好运 ✦</button><p class="fortune-detail-note">同一天的日签保持一致 · 仅作趣味祝福</p></aside></div><section class="submission-checklist"><div><p class="eyebrow">GOOD PREPARATION, GOOD BEGINNING</p><h2>把好运，交给充分准备。</h2><p>提交前的小检查，勾选状态仅保存在当前浏览器。</p></div><div class="submission-checks"><label><input type="checkbox" data-submission-check="format">核对模板、页数与匿名要求</label><label><input type="checkbox" data-submission-check="files">检查主文、补充材料与附件</label><label><input type="checkbox" data-submission-check="authors">确认作者信息与投稿信息</label><label><input type="checkbox" data-submission-check="deadline">确认截止时区，预留上传时间</label></div></section><a class="text-link" href="calendar.html">查看真实会议截止日期 →</a></div>'''

def advertising():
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
<div class="cooperation-grid"><article><span>01 / RESEARCH</span><h2>学术推广</h2><p>论文、开源项目与数据集介绍。请准备原始链接、研究亮点和可公开素材。</p><a href="contribute.html?type=论文推荐">先整理资源信息 →</a></article><article><span>02 / COMMUNITY</span><h2>活动宣传</h2><p>学术会议、研讨活动与公开招募。请提供主办方、时间、参与方式和官方来源。</p><a href="about.html#connect" data-qr-open>沟通宣传需求 →</a></article><article><span>03 / PARTNERSHIP</span><h2>品牌合作</h2><p>科研工具、学习资源与相关产品合作。请介绍产品、服务对象、合作形式与期望时间。</p><a href="about.html#connect" data-qr-open>联系合作咨询 →</a></article></div><section class="cooperation-contact"><div><h2>联系多模态信息融合</h2><p>添加微信 <strong>MMIFusion_</strong>，备注“合作咨询”。请附项目链接、合作目标和期望排期。品牌合作的具体形式与费用请单独咨询。</p><p class="small-note">合作内容将标注广告或合作属性；本站不承诺论文录用、阅读量或转化效果。</p></div><div><a class="button primary" href="about.html#connect" data-qr-open>扫码联系合作 ↗</a><button class="text-link" type="button" data-copy="MMIFusion_">复制微信号</button></div></section></div>'''

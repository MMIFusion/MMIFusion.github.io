"""Generate the resource directory's on-demand search index from published records."""
import json

from metric_reading import BENCHMARK_NAMES
from site_links import check_search_destination


def write_index(path, articles, datasets, portal, community):
    rows = []

    def add(category, title, link, *keywords):
        check_search_destination(category, link)
        rows.append([category, title, link, ' '.join(str(k) for k in keywords if k)])

    for entry in articles:
        alias = 'Information Fusion INFFUS' if entry['venue'] in ('Information Fusion', 'INFFUS') else ''
        add('论文阅读', entry['title'], entry['url'], entry['section'], entry['venue'], alias, *entry['topics'])
    for entry in datasets:
        add('数据资源', entry['name'], 'datasets.html#dataset='+entry['id'],
            entry['title'], entry['category'], entry['task'], entry['paper'], entry['team'])
    for entry in portal['metrics']:
        add('评估指标', entry['id']+' · '+entry['name'], 'metrics.html#definition-'+entry['id'],
            entry['category'], entry['subcategory'], entry['description'], *BENCHMARK_NAMES.get(entry['id'], ()), '单图' if entry['group']=='single' else '融合 IR VIS')
    for entry in portal['teams']:
        add('融合团队', entry['name'], 'teams.html#'+entry['id'], entry['institution'],
            entry['city'], *entry['tags'], *entry.get('aliases',[]))
    for entry in portal['conferences']+portal['calendarNotes']:
        add('会议日历', entry['name'], 'calendar.html#'+entry['id'],
            entry['location'], entry['field'], 'CCF:'+entry['ccf'], *entry.get('aliases',[]))
    for entry in portal['venues']:
        areas = dict.fromkeys(row['area'] for row in entry.get('ccfListings', []))
        grades = dict.fromkeys(row['rank'] for row in entry.get('ccfListings', [])) or [entry['ccf']]
        add('期刊推荐', entry['name'], 'venues.html#venue-'+entry['id'], entry['fullName'],
            entry['type'], *('CCF:'+grade for grade in grades), *areas, entry.get('recommendation'),
            *entry['tags'], *entry.get('aliases',[]))
    for entry in portal['opportunities']:
        add('导师招生', entry['title'], 'opportunities.html#'+entry['id'],
            entry['institution'], entry['team'], *entry['tags'], *entry['types'])
    for entry in community['basicPalettes']:
        add('配色模板', entry['name'], 'palettes.html#palette-basic-'+entry['id'],
            entry['family'], entry['style'], *entry['colors'], *entry['uses'])
    for index,entry in enumerate(community['palettes'],1):
        add('配色模板', entry['name'], f'palettes.html#palette-{index}',
            entry['family'], entry['style'], *entry['colors'], *entry['uses'])
    # Index reader tasks alongside individual records so a search can open the tool directly.
    for title, link, keywords in [
        ('我要投稿', 'submission.html', '投稿系统 公众号投稿 Markdown HTML 排版 编辑 预览'),
        ('投稿包与编辑联系方式', 'submission.html#sub-deliver', '交稿 ZIP 编辑微信 MMIFusion_'),
        ('我的收藏', 'papers.html?saved=1', '收藏夹 保存的文章 已收藏论文'),
        ('公众号人气榜', 'index.html#popular', '排行榜 热门文章 阅读量 点赞 收藏 转发 前十'),
        ('关注公众号与加入交流群', 'about.html#connect', '微信交流群 二维码 添加好友 MMIFusion_'),
        ('团队成员', 'about.html#members', '关于我们 作者 编辑'),
        ('内容更新日志', 'about.html#updates', '更新记录 网站更新 历史版本'),
        ('推荐资源与内容勘误', 'contribute.html', '反馈问题 错误链接 纠错 补充资源 联系编辑'),
        ('趣味投稿日历', 'fortune.html', '接好运 投稿吉日'),
    ]:
        add('站内服务', title, link, keywords)
    add('配色模板', '论文配色图廊', 'palettes.html#palette-showcase', '配色海报 模型图 插图 论文配色分析')
    add('配色模板', '自定义色盘', 'palettes.html#palette-studio', '取色器 色轮 生成色阶 HEX 对比色')
    add('配色模板', '基础色系', 'palettes.html#basic-palettes', '单色色阶 从浅到深')
    add('配色模板', '组会配色', 'palettes.html#combined-palettes', '组合配色 汇报 幻灯片 科研图表')
    add('评估指标', '图像融合指标计算', 'metrics.html#metric-lab', '指标计算器 在线计算 单图统计 IR VIS 红外 可见光')
    add('评估指标', '指标公式与计算说明', 'metrics.html#metric-guide', '指标定义 计算公式 参考来源')
    add('广告合作', '广告合作与联系方式', 'advertising.html', '公众号 合作 推广')
    path.write_text(json.dumps(rows, ensure_ascii=False, separators=(',',':'))+'\n')

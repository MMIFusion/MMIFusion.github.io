"""Generate the resource directory's on-demand search index from published records."""
import json

from metric_reading import BENCHMARK_NAMES
from site_links import check_search_destination


# 只按标题或单位字段中明确出现的校名补检索词，不从作者姓名推断单位。
SCHOOLS = {
    '武大': '武汉大学', '浙大': '浙江大学', '北航': '北京航空航天大学',
    '合工大': '合肥工业大学', '哈工大': '哈尔滨工业大学', '北理工': '北京理工大学',
    '北邮': '北京邮电大学', '西工大': '西北工业大学', '西南科大': '西南科技大学',
    '大连理工': '大连理工大学', '昆明理工': '昆明理工大学', '厦大': '厦门大学',
    '北科大': '北京科技大学', '西电': '西安电子科技大学',
}


def school_aliases(text):
    aliases = []
    for short, full in SCHOOLS.items():
        if short in text and full not in text:
            aliases.append(full)
        elif full in text and short not in text:
            aliases.append(short)
    return ' '.join(aliases)


def article_venue_aliases(venues):
    """Keep the archive filter and the search index on the same published labels."""
    aliases = {}
    for venue in venues:
        name = venue.get('articleVenue')
        if not name:
            continue
        names = dict.fromkeys([venue['name'], *venue.get('aliases', [])])
        aliases[name] = [label for label in names if label != name]
    return aliases


def write_index(path, articles, datasets, portal, community, modules):
    rows = []

    def add(category, title, link, *keywords, names=()):
        check_search_destination(category, link)
        # Keep the four-string index format. After the first line, each line
        # is an exact lookup name rather than a word in the description.
        text = ' '.join(str(k).replace('\n', ' ') for k in keywords if k)
        rows.append([category, title, link, '\n'.join([text, *dict.fromkeys(names)])])

    for _, title, _, description, url, _ in modules:
        if url != 'advertising.html':
            add('站内服务', title, url, description, '投稿推荐' if url=='venues.html' else '')
    by_label = {}
    for name, aliases in article_venue_aliases(portal['venues']).items():
        for label in [name, *aliases]:
            by_label[label] = [name, *aliases]
    for entry in articles:
        labels = by_label.get(entry['venue'], [entry['venue']])
        add('论文阅读', entry['title'], entry['url'], entry['section'], *labels, *entry['topics'], school_aliases(entry['title']))
    for entry in datasets:
        add('数据资源', entry['name'], 'datasets.html#dataset='+entry['id'],
            entry['title'], entry['category'], entry['task'], entry['paper'], entry['team'], school_aliases(entry['team']))
    for entry in portal['metrics']:
        add('评估指标', entry['id']+' · '+entry['name'], 'metrics.html#definition-'+entry['id'],
            entry['category'], entry['subcategory'], entry['description'], *BENCHMARK_NAMES.get(entry['id'], ()), '单图' if entry['group']=='single' else '融合 IR VIS')
    for entry in portal['teams']:
        add('融合团队', entry['name'], 'teams.html#'+entry['id'], entry['institution'],
            school_aliases(entry['institution']), entry['city'], *entry['tags'], *entry.get('aliases',[]))
    for entry in portal['conferences']+portal['calendarNotes']:
        add('会议日历', entry['name'], 'calendar.html#'+entry['id'],
            entry['location'], entry['field'], 'CCF:'+entry['ccf'], *entry.get('aliases',[]))
        for event in entry['events']:
            add('会议日历', entry['name']+' · '+event['label'], 'calendar.html#'+event['id'],
                event['original'], *entry.get('aliases',[]))
    for entry in portal['venues']:
        areas = dict.fromkeys(row['area'] for row in entry.get('ccfListings', []))
        grades = dict.fromkeys(row['rank'] for row in entry.get('ccfListings', [])) or [entry['ccf']]
        add('期刊推荐', entry['name'], 'venues.html#venue-'+entry['id'],
            entry['type'], *('CCF:'+grade for grade in grades), *areas, entry.get('recommendation'),
            *entry['tags'], names=[entry['fullName'], *entry.get('aliases',[])])
    profiles = {team['id']:team['name'] for team in portal['teams']}
    for entry in portal['opportunities']:
        name = profiles.get(entry.get('teamId'),entry['team'].split(' · ')[0])
        title = ' · '.join((entry['institution'], name, entry['title']))
        add('导师招生', title, 'opportunities.html#'+entry['id'],
            school_aliases(entry['institution']), entry['team'], entry['city'], entry['listing'], entry['status'], *entry['tags'], *entry['types'])
    for entry in community['basicPalettes']:
        add('配色模板', entry['name'], 'palettes.html#palette-basic-'+entry['id'],
            entry['family'], entry['style'], *entry['colors'], *entry['uses'])
    for index,entry in enumerate(community['palettes'],1):
        add('配色模板', entry['name'], f'palettes.html#palette-{index}',
            entry['family'], entry['style'], *entry['colors'], *entry['uses'])
    # Index reader tasks alongside individual records so a search can open the tool directly.
    for title, link, keywords in [
        ('我要投稿', 'submission.html', '投稿台 投稿系统 公众号投稿 Markdown HTML 排版 编辑 预览'),
        ('浏览投稿模板', 'submission.html#sub-open-gallery', '图文预览 排版样式 试排 选择模板 公众号模板 模板收藏'),
        ('自定义排版样式', 'submission.html#sub-open-heading-styles', '我的样式 标题颜色 行距 段落 缩进 色号 字号 纸张 字体'),
        ('手机预览与交稿检查', 'submission.html#sub-proof-open', '投稿校对 稿件检查 文章目录 正文 插图 预览 AI检测 朱雀 复制为纯文本'),
        ('数据集对比', 'datasets.html#catalog', '数据资源对比 比较数据集 只看差异 复制 Markdown 对比表'),
        ('投稿包与编辑联系方式', 'submission.html#sub-deliver', '交稿 ZIP 编辑微信 MMIFusion_'),
        ('我的收藏', 'papers.html?saved=1', '收藏夹 保存的文章 已收藏论文 备份 迁移 导出清单'),
        ('近期日程', 'calendar.html#agenda', '时间线 会议节点 提醒 ICS 下载'),
        ('公众号人气榜', 'index.html#popular', '排行榜 热门文章 阅读量 点赞 收藏 转发 前十'),
        ('关注公众号与加入交流群', 'about.html#connect', '微信交流群 二维码 添加好友 MMIFusion_'),
        ('团队成员', 'about.html#members', '关于我们 作者 编辑'),
        ('内容更新日志', 'about.html#updates', '更新记录 网站更新 历史版本 查找更新 搜索更新 更新日期'),
        ('推荐资源与内容勘误', 'contribute.html', '反馈问题 错误链接 纠错 补充资源 联系编辑'),
        ('趣味投稿日历', 'fortune.html', '接好运 投稿吉日'),
    ]:
        add('站内服务', title, link, keywords)
    add('配色模板', '论文配色图廊', 'palettes.html#palette-showcase', '配色海报 模型图 插图 论文配色分析')
    add('配色模板', '论文字体试排', 'palettes.html#font-studio', '字体选择 字体对比 中文 英文 数字 字号 图表 标注 Times New Roman Arial 宋体 CMU Serif DejaVu Sans LaTeX Matplotlib 动漫体 漫画 手绘 霞鹜漫黑 小赖字体 Comic Sans MS Comic Neue')
    add('配色模板', '自定义色盘', 'palettes.html#palette-studio', '取色器 色轮 生成色阶 HEX 对比色')
    add('配色模板', '基础色系', 'palettes.html#basic-palettes', '单色色阶 从浅到深')
    add('配色模板', '组会配色', 'palettes.html#combined-palettes', '组合配色 汇报 幻灯片 科研图表')
    add('评估指标', '图像融合指标计算', 'metrics.html#metric-lab', '图像融合评估台 指标代码库 MMIF Metrics 下载 Python 实现 指标计算器 在线计算 单图统计 IR VIS 红外 可见光 查找结果 公式 CSV')
    add('评估指标', '指标公式与计算说明', 'metrics.html#metric-guide', '指标定义 计算公式 参考来源')
    add('广告合作', '学术公众号联盟', 'advertising.html#alliance', '多模态信息融合 Xbotics具身智能实验室 视觉语言导航 学术交流 投稿 Talk')
    add('广告合作', '优质公众号推荐', 'advertising.html#recommended-accounts', '学术公众号 微信')
    for account in community['recommendedAccounts']:
        name = account['name']
        add('广告合作', name, 'advertising.html#account-' + account['id'],
            '优质公众号推荐', account['description'], school_aliases(account['description']),
            account.get('website'), name.replace(' ', '') if ' ' in name else '')
    add('广告合作', '广告合作与联系方式', 'advertising.html', '公众号 合作 推广')
    path.write_text(json.dumps(rows, ensure_ascii=False, separators=(',',':'))+'\n')

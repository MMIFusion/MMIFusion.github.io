"""Generate the resource directory's on-demand search index from published records."""
import json


def write_index(path, articles, datasets, portal, community):
    rows = []

    def add(category, title, link, *keywords):
        rows.append([category, title, link, ' '.join(str(k) for k in keywords if k)])

    for entry in articles:
        alias = 'Information Fusion INFFUS' if entry['venue'] in ('Information Fusion', 'INFFUS') else ''
        add('论文阅读', entry['title'], entry['url'], entry['section'], entry['venue'], alias, *entry['topics'])
    for entry in datasets:
        add('数据资源', entry['name'], 'datasets.html#dataset='+entry['id'],
            entry['title'], entry['category'], entry['task'], entry['paper'], entry['team'])
    for entry in portal['metrics']:
        add('评估指标', entry['id']+' · '+entry['name'], 'metrics.html#definition-'+entry['id'],
            entry['category'], entry['subcategory'], entry['description'], '单图' if entry['group']=='single' else '融合 IR VIS')
    for entry in portal['teams']:
        add('融合团队', entry['name'], 'teams.html#'+entry['id'], entry['institution'],
            entry['city'], *entry['tags'], *entry.get('aliases',[]))
    for entry in portal['conferences']+portal['calendarNotes']:
        add('会议日历', entry['name'], 'calendar.html#'+entry['id'],
            entry['location'], entry['field'], *entry.get('aliases',[]))
    for entry in portal['venues']:
        areas = dict.fromkeys(row['area'] for row in entry.get('ccfListings', []))
        add('期刊推荐', entry['name'], 'venues.html#venue-'+entry['id'], entry['fullName'],
            entry['type'], 'CCF '+entry['ccf'], *areas, entry.get('recommendation'),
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
    add('广告合作', '广告合作与联系方式', 'advertising.html', '公众号 合作 推广')
    path.write_text(json.dumps(rows, ensure_ascii=False, separators=(',',':'))+'\n')

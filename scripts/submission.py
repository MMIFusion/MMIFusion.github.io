"""Reader manuscript workspace for the MMIFusion public account."""

from html import escape
import json
from pathlib import Path


def style_controls():
    groups = {
        'title': ('标题', ['h1','h2','h3']),
        'text': ('正文', ['body','emphasis','code']),
        'media': ('图文', ['image','caption','table']),
    }
    levels = [('h1', 'H1', '一级标题'), ('h2', 'H2', '二级标题'), ('h3', 'H3', '三级标题'),
              ('body', '', '段落'), ('emphasis', '', '强调'), ('code', '', '代码块'),
              ('image', '', '插图'), ('caption', '', '图表题注'), ('table', '', '表格'), ('quote', '引导', '引导'),
              ('divider', '分割', '分割'), ('paper', '背景', '背景'), ('qa', '问答', '问答')]
    modules = {
        'image': [('mat','留白画框'),('soft','柔和圆角'),('edge','细线图版'),('gallery','深色展台'),
                  ('film','上下胶片'),('offset','错位衬底'),('polaroid','拍立得'),('album','相册双线'),
                  ('rim','顶边标记'),('proof','校样虚线'),('ground','底部色条'),('slide','幻灯底片')],
        'quote': [('note','侧边引言'),('ticket','虚线便笺'),('bracket','左右夹注'),('lead','顶部导语'),
                  ('card','圆角提示'),('aside','右侧批注'),('rules','双线摘要'),('alert','重点提醒'),
                  ('fold','页角批注'),('memo','手记底纹'),('dash','上下虚线'),('outline','线框提要')],
        'divider': [('short','居中短线'),('dashed','细虚线'),('double','双道横线'),('points','间隔圆点'),
                    ('start','左侧短线'),('band','浅色宽带'),('end','右侧短线'),('stitch','缝线分隔'),
                    ('dotline','细点长线'),('rule','通栏实线'),('pair','粗细双线'),('block','居中色块')],
        'qa': [('bubble','对话气泡'),('rail','双色侧栏'),('underline','问题下划线'),('box','答疑卡片'),
               ('indent','递进问答'),('interview','访谈手记'),('brief','重点答复'),('thread','连续问答'),
               ('dialog','双侧对话'),('faq','读者答疑'),('reply','回信底线'),('seminar','研讨提纲')],
        'emphasis': [('accent','主题字色'),('wash','柔和衬底'),('pencil','细下划线'),('mark','荧光笔触'),
                     ('double','双下划线'),('dotted','点状强调'),('label','小标签'),('tag','描边重点')],
        'code': [('night','夜间终端'),('paper','白纸边框'),('stripe','左侧标记'),('soft','柔和底色'),
                 ('shell','墨绿窗口'),('top','顶部色条'),('dashed','虚线示例'),('lines','双横线')],
        'caption': [('center','居中小字'),('left','左侧说明'),('right','右侧图注'),('caption-rule','题注横线'),
                    ('ticket','左签图注'),('backdrop','衬底说明'),('bracket','双侧标记'),('serif','宋体图注')],
        'table': [('three-lines','学术三线'),('stripe','隔行底色'),('header','反白表头'),('grid','细框表格'),
                  ('first','首列标注'),('open','简洁横线'),('compact','紧凑数据'),('dash','虚线分行')],
    }
    names = dict(font='字体', size='字号', color='颜色', align='对齐方式', style='装饰样式',
                 numbering='标题编号', pattern='纸面纹理', leading='行距', gap='段后间距', indent='首行缩进',
                 tracking='字间距', look='模块样式')
    choices = {
        'font': [('sans', '黑体'), ('serif', '宋体'), ('kai', '楷体'), ('mono', '等宽'), ('optima', 'Optima')],
        'align': [('left', '左对齐'), ('center', '居中'), ('right', '右对齐')],
        'style': [('plain', '素标题'), ('underline', '下划线'), ('sidebar', '侧边线'), ('band', '色带'), ('badge', '标签'),
                  ('frame', '描边框'), ('rules', '上下横线'), ('corner', '左下折线'), ('index', '索引横线'),
                  ('stamp', '双线印章'), ('marker', '短下划线'), ('rail', '侧栏色签'), ('capsule', '圆角题签'), ('cap', '顶边色带'),
                  ('bookend', '两侧书挡'), ('docket', '虚线题签'), ('step', '阶梯下沿'), ('folio', '页眉双线'),
                  ('foot', '底部色带'), ('margin', '双线旁注'), ('reverse', '反白标题'), ('stitch', '缝线题头')],
        'numbering': [('none', '无编号'), ('decimal', '阿拉伯数字'), ('padded', '两位数字 01'), ('chinese', '中文序号')],
        'leading': [(v, v+' 倍') for v in ('1.5','1.6','1.7','1.75','1.8','1.85','1.9','1.95','2','2.1','2.2')],
        'gap': [(str(v), f'{v} px') for v in (0,6,9,12,15,18,21,24)],
        'tracking': [('0','标准'),('0.025','0.025 em'),('0.05','0.05 em'),('0.1','0.1 em')],
        'indent': [('0','不缩进'),('1','1 字符'),('2','2 字符')],
        'pattern': [('plain', '白纸'), ('tint', '浅色'), ('grid', '方格'), ('dots', '点阵'), ('ruled', '横线'),
                    ('diagonal', '斜纹纸'), ('squares', '细网纸'), ('margin', '左页线'), ('wash', '渐淡纸'),
                    ('cross', '交织纸'), ('notebook','双线纸'), ('edges','上下浅色')],
        'color': [('custom', '自定义')],
    }
    tabs, panels = {}, {}
    for level, code, name in levels:
        first = level in ('h1','body','image')
        tab_id = ('sub-level-' if level in ('body','image') else 'sub-tab-') + level
        panel_id = 'sub-settings-' + level
        tab_text = f'<b>{code}</b><span>{name}</span>' if level.startswith('h') else name
        tabs[level]=f'<button type="button" id="{tab_id}" role="tab" data-style-tab="{level}" aria-label="{name}" aria-selected="{str(first).lower()}" aria-controls="{panel_id}" tabindex="{0 if first else -1}">{tab_text}</button>'
        props = ('font', 'size', 'color', 'align', 'style', 'numbering')
        if level == 'body':
            props = ('font', 'size', 'color', 'leading', 'gap', 'tracking', 'align', 'indent')
        elif level == 'paper':
            props = ('pattern', 'color')
        elif level in modules:
            props = ('look', 'color')
            choices['look'] = [('plain','无装饰'), *modules[level]]
        fields = []
        for prop in props:
            label = ('纸面配色' if level == 'paper' else '装饰色') if prop == 'color' and level in (*modules,'paper') else names[prop]
            values = ([(str(n), f'{n} px') for n in range(12, 29 if level == 'body' else 49)]
                      if prop == 'size' else choices[prop])
            if level == 'body' and prop == 'align':
                values = [('justify','两端对齐')] + values
            options = ''.join(f'<option value="{v}">{text}</option>' for v, text in values)
            field_id = f'sub-setting-{level}-{prop}'
            select = f'<select id="{field_id}" data-heading-level="{level}" data-heading-property="{prop}" aria-label="{name}的{label}" aria-describedby="{field_id}-value"><option value="theme">跟随主题</option>{options}</select>'
            if prop == 'color':
                select = f'<div class="sub-color-setting">{select}<input type="color" data-color-for="{level}" aria-label="选择{name}的自定义颜色" title="选择自定义颜色"></div>'
            fields.append(f'<div class="sub-style-field"><div class="sub-setting-caption"><label for="{field_id}">{label}</label><span id="{field_id}-value"></span></div>{select}</div>')
        hidden = '' if first else ' hidden'
        if level == 'body':
            picks=[('standard','舒展阅读'),('compact','紧凑简报'),('book','宋体长文'),('letter','楷体手记'),('lecture','讲义留白'),('mono','代码笔记'),
                   ('phone','手机精读'),('abstract','摘要导读'),('large','大字阅读'),('quiet','清雅宋体'),('memo','组会纪要'),('column','专栏随笔')]
        elif level in modules:
            picks=modules[level]
        elif level=='paper':
            picks=choices['pattern']
        else:
            picks=[item for item in choices['style'] if item[0] in ('sidebar','band','marker','capsule','bookend','docket','step','folio','foot','margin','reverse','stitch')]
        buttons=''.join(f'<button type="button" data-piece="{value}" aria-pressed="false"><i aria-hidden="true"></i>{label}</button>' for value,label in picks)
        panels[level]=f'<section role="tabpanel" id="{panel_id}" aria-labelledby="{tab_id}" data-style-panel="{level}"{hidden}><div class="sub-pieces" role="group" aria-label="{name}常用样式">{buttons}</div><div class="sub-style-fields">{"".join(fields)}</div></section>'
    for key,(name,sections) in groups.items():
        first=key=='title'
        tab_id='sub-tab-'+(key if first else sections[0])
        tabs[key]=f'<button type="button" role="tab" id="{tab_id}" data-style-tab="{key}" aria-controls="sub-settings-{key}" aria-selected="{str(first).lower()}" tabindex="{0 if first else -1}">{name}</button>'
        hidden='' if first else ' hidden'
        panels[key]=(f'<section role="tabpanel" id="sub-settings-{key}" aria-labelledby="{tab_id}" data-style-group="{key}"{hidden}>'
                     f'<div class="sub-heading-levels" role="tablist" aria-label="{name}选项">' + ''.join(tabs[k] for k in sections) + '</div>'
                     + ''.join(panels[k] for k in sections) + '</section>')
    order=['title','text','media','quote','divider','paper','qa']
    return ('<div class="sub-style-tabs" role="tablist" aria-label="设置对象">' + ''.join(tabs[k] for k in order)
            + '</div><div class="sub-style-panels">' + ''.join(panels[k] for k in order) + '</div>')


def color_dock():
    data = json.loads((Path(__file__).resolve().parents[1] / 'data/community.json').read_text())
    library, palettes = data['paletteLibrary'], data['palettes']
    choices = ''.join(f'<option value="{escape(p["id"])}" data-colors="{escape(",".join(p["colors"]))}">{escape(p["name"])}</option>'
                      for p in palettes[:4])
    # 只收录色号，按色系读取，不在稿件编辑页重复加载全部色卡和图例。
    entries={(key,p['family'],p['style']):','.join(p['colors'])
             for key in ('basicPalettes','palettes') for p in data[key]}
    basic,meeting=library['basicStyles'],library['meetingStyles']
    families=[]
    for name in library['families']:
        rows=[entries['basicPalettes',name,style] for style in basic]+[entries['palettes',name,style] for style in meeting]
        families.append(f'<option value="{escape(name)}" data-rows="{escape(" ".join(rows))}">{escape(name)}</option>')
    labels=['基础 · '+style for style in basic]+['组会 · '+style for style in meeting]
    return f'''<section class="sub-color-dock" aria-labelledby="sub-color-title">
      <div class="sub-dock-title"><strong id="sub-color-title">配色</strong>
        <a href="palettes.html#palette-studio" target="_blank" rel="noopener noreferrer">配色模板 ↗</a></div>
      <div class="sub-color-library">
        <select id="sub-color-family" aria-label="选择参考色系" data-labels="{escape("|".join(labels))}"><option value="">常用配色</option>{''.join(families)}</select>
        <select id="sub-color-set" aria-label="切换参考色卡">{choices}<option value="pasted" hidden>粘贴的色卡</option></select>
      </div>
      <div id="sub-color-rack" role="group" aria-label="点击色块应用到当前选项"></div>
      <form id="sub-color-form">
        <input type="text" id="sub-color-code" maxlength="320" aria-label="输入一个色号或粘贴整组色值" placeholder="单个或整组色号" autocomplete="off" spellcheck="false">
        <button type="submit" class="sub-button">使用色值</button>
      </form>
      <p id="sub-color-message" role="status"></p>
      <div class="sub-contrast"><span id="sub-color-ratio" role="status"></span>
        <button type="button" id="sub-color-fix" class="sub-button" hidden>加深字色</button></div>
    </section>'''


def submission():
    root = Path(__file__).resolve().parents[1]
    ai_notice = '请先降重，再用腾讯朱雀检测正文纯文本。<strong>人工特征大于 80%</strong> 方可投稿。'
    fragment = (root / 'assets/submission-fragment.js').read_text()
    formulas = (root / 'scripts/templates/submission-formulas.json').read_text().strip().replace('<', r'\u003c')
    return '''<div class="wrap sub-studio" id="submission-studio" data-opening data-pane="edit" data-scroll-mode="page">
  <script>''' + fragment + '''</script>
  <script type="application/json" id="sub-example-formulas">''' + formulas + '''</script>
  <header class="sub-intro">
    <div class="sub-title-group"><span class="sub-mark" aria-hidden="true"><i></i></span>
      <div><h1>我要投稿</h1><p>向公众号「多模态信息融合」投稿论文解读、数据集介绍与研究笔记。</p></div>
    </div>
    <a class="sub-jump" href="#sub-deliver">联系编辑 <span aria-hidden="true">↘</span></a>
  </header>
  <noscript><style>.sub-workbench,.sub-delivery .sub-package-step{display:none!important}</style>
    <p class="sub-notice">在线编辑与预览需要启用 JavaScript。也可以直接通过下方的微信联系方式向编辑投稿。</p></noscript>
  <div class="sub-workbench">
    <section class="sub-actions" aria-labelledby="sub-export-heading">
      <div class="sub-export-copy"><h2 id="sub-export-heading">导出稿件</h2><p>投稿包内含 Markdown、HTML 和配套素材。</p></div>
      <div class="sub-export-buttons">
        <button type="button" class="sub-button sub-primary" data-sub-action="zip" aria-label="下载完整投稿包 ZIP" title="下载含 Markdown、排版 HTML、原图与公式的投稿包" disabled><span class="sub-filetype" aria-hidden="true">ZIP</span>完整投稿包</button>
        <button type="button" class="sub-button" data-sub-action="pdf" aria-label="保存 PDF" title="打开打印预览，可另存为 PDF" disabled><span class="sub-filetype" aria-hidden="true">PDF</span>保存 PDF</button>
      </div>
    </section>
    <p class="sub-feedback" id="sub-status" role="status" aria-live="polite"></p>
    <div class="sub-draft-tools" inert>
      <div class="sub-manuscript-fields">
        <label class="sub-filename" for="sub-title">文章标题<input type="text" id="sub-title" placeholder="输入稿件标题" autocomplete="off" disabled></label>
        <label class="sub-filename" for="sub-author"><span>署名<small aria-hidden="true">必填</small></span><input type="text" id="sub-author" value="汐萌" placeholder="姓名或笔名" autocomplete="off" required disabled></label>
        <label class="sub-filename" for="sub-affiliation"><span>单位<small aria-hidden="true">必填</small></span><input type="text" id="sub-affiliation" value="多模态信息融合" placeholder="学校或机构" autocomplete="organization" required disabled></label>
      </div>
      <div class="sub-document-actions" role="group" aria-label="稿件操作">
        <label class="sub-file-action" title="打开投稿 ZIP、Markdown、HTML 或文本文件">打开稿件
          <input id="sub-file" type="file" accept=".zip,.md,.markdown,.txt,.html,.htm,application/zip,text/plain,text/markdown,text/html"></label>
        <button class="sub-text-action" type="button" data-sub-action="example" title="查看排版及投稿步骤示例">载入示例</button>
        <button class="sub-text-action" type="button" data-sub-action="new">新建稿件</button>
      </div>
      <p class="sub-ai-note" id="sub-ai-note">''' + ai_notice + '''</p>
    </div>
    <div class="sub-mobile-switch" role="group" aria-label="切换工作区">
      <button type="button" data-editor-pane="edit" aria-controls="sub-edit-pane" aria-pressed="true">编辑原稿</button>
      <button type="button" data-editor-pane="preview" aria-controls="sub-preview-pane" aria-pressed="false">查看预览</button>
    </div>
    <div class="sub-panes" inert aria-busy="true">
      <section class="sub-panel sub-edit" id="sub-edit-pane" aria-labelledby="sub-edit-heading">
        <div class="sub-panel-bar">
          <header class="sub-panel-head">
            <h2 id="sub-edit-heading"><span class="sub-section-mark" aria-hidden="true"></span>原稿编辑</h2>
            <div class="sub-view-options" role="group" aria-label="编辑视图">
              <button class="sub-scroll-mode" id="sub-scroll-mode" type="button" data-mode="page" aria-label="整页滚动，切换为独立滚动" aria-controls="sub-source sub-preview" title="整页滚动，切换为独立滚动"><i aria-hidden="true"></i><span class="sub-scroll-label">整页滚动</span></button>
              <button class="sub-view-button" id="sub-expand-editor" type="button" aria-label="收起预览" aria-expanded="true" aria-controls="sub-preview-pane" title="收起预览，使用整栏编辑"><i aria-hidden="true"></i>收起<span class="sub-view-suffix">预览</span></button>
              <button class="sub-view-button sub-restore" id="sub-restore-preview" type="button" aria-controls="sub-preview-pane" aria-expanded="false" hidden><i aria-hidden="true"></i>恢复预览</button>
            </div>
            <a class="sub-view-button sub-ai-link" href="https://matrix.tencent.com/ai-detect/" target="_blank" rel="noopener noreferrer" aria-describedby="sub-ai-note" title="在新标签页打开腾讯 AI 检测">
              <svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6V3a1 1 0 0 1 1-1h3m4 0h3a1 1 0 0 1 1 1v3m0 4v3a1 1 0 0 1-1 1h-3m-4 0H3a1 1 0 0 1-1-1v-3M4.5 8h7"/></svg>AI检测</a>
            <button class="sub-storage-button" id="sub-open-storage" type="button" aria-haspopup="dialog" aria-controls="sub-storage-dialog" title="查看本机草稿保存说明"><span id="sub-draft-state" role="status">正在打开本机草稿…</span><i aria-hidden="true">i</i><span class="sub-visually-hidden">查看本机草稿保存说明</span></button>
          </header>
          <div class="sub-tool-row sub-toolbar-band">
            <div class="sub-editor-tools" id="sub-tool-strip" role="group" tabindex="0" aria-label="排版工具；窄屏可左右滑动或用方向键滚动">
              <div class="sub-segment" role="group" aria-label="原稿格式">
                <button type="button" data-source-mode="markdown" aria-label="Markdown" aria-pressed="true"><span class="sub-mode-full">Markdown</span><span class="sub-mode-short">MD</span></button>
                <button type="button" data-source-mode="html" aria-label="公众号 HTML" aria-pressed="false"><span class="sub-mode-full">公众号 HTML</span><span class="sub-mode-short">HTML</span></button>
              </div>
              <div class="sub-format" role="group" aria-label="插入标题">
                <button type="button" data-source-insert="h1" aria-label="插入一级标题" title="一级标题">H1</button>
                <button type="button" data-source-insert="h2" aria-label="插入二级标题" title="二级标题">H2</button>
                <button type="button" data-source-insert="h3" aria-label="插入三级标题" title="三级标题">H3</button>
              </div>
              <div class="sub-format sub-inline-format" role="group" aria-label="正文排版">
                <button type="button" data-source-insert="bold" title="插入粗体">粗体</button>
                <button type="button" data-source-insert="quote" title="插入引用">引用</button>
                <button type="button" data-source-insert="math" title="插入公式">公式</button>
                <button type="button" data-source-insert="link" aria-haspopup="dialog" aria-controls="sub-link-dialog" title="插入链接">链接</button>
                <button type="button" data-ink-tool="color" aria-haspopup="dialog" aria-controls="sub-ink-dialog" title="设置所选文字颜色">字色</button>
                <button type="button" data-ink-tool="background-color" aria-haspopup="dialog" aria-controls="sub-ink-dialog" title="设置所选文字背景色">高亮</button>
              </div>
              <button class="sub-material-button" id="sub-open-materials" type="button" aria-haspopup="dialog" aria-controls="sub-material-dialog" aria-label="打开图片与公式素材" title="打开图片与公式素材"><i aria-hidden="true"></i><span class="sub-material-long">图片与公式</span><span class="sub-material-short">素材</span></button>
            </div>
            <button class="sub-swipe-hint" aria-label="显示后面的工具" id="sub-tools-more" aria-controls="sub-tool-strip" type="button" hidden><b aria-hidden="true">›</b></button>
          </div>
        </div>
        <textarea class="sub-writing-surface" id="sub-source" aria-label="原稿正文" spellcheck="false" placeholder="从这里开始写正文，或粘贴已有原稿…"></textarea>
      </section>
      <section class="sub-panel sub-preview-pane" id="sub-preview-pane" aria-labelledby="sub-preview-heading">
        <div class="sub-panel-bar">
          <header class="sub-panel-head">
            <h2 id="sub-preview-heading"><span class="sub-section-mark" aria-hidden="true"></span>图文预览</h2>
            <div class="sub-preview-controls">
              <button type="button" class="sub-button sub-copy" data-sub-action="copy" aria-label="复制到公众号" disabled>复制<span class="sub-copy-suffix">到公众号</span></button>
              <button type="button" class="sub-button sub-copy sub-copy-text" data-sub-action="text" aria-label="复制为纯文本" title="将正文复制为纯文本，可粘贴到 AI 检测" disabled>复制为纯文本</button>
            </div>
          </header>
          <div class="sub-tool-row sub-read-info">
            <div class="sub-layout-tools" role="group" aria-label="排版样式">
              <button type="button" class="sub-gallery-trigger" id="sub-open-gallery" aria-haspopup="dialog" aria-controls="sub-gallery"><span class="sub-gallery-icon" aria-hidden="true">▦</span>浏览模板<span class="sub-current-template" id="sub-current-template">鸢尾手记</span></button>
              <button type="button" class="sub-view-button sub-heading-trigger" id="sub-open-heading-styles" aria-label="自定义样式" aria-haspopup="dialog" aria-controls="sub-gallery" title="设置三级标题、正文和纸张">自定义样式</button>
            </div>
            <button type="button" class="sub-proof-trigger" id="sub-proof-open" aria-haspopup="dialog" aria-controls="sub-proof" title="手机宽度预览、文章目录和交稿检查" aria-label="手机预览与交稿检查" disabled><i aria-hidden="true"></i><span>手机预览</span><b>校对</b></button>
            <span id="sub-word-count">0 字</span>
          </div>
        </div>
        <div class="sub-writing-surface sub-paper-bed sub-preview-paper" id="sub-preview" role="region" tabindex="0" aria-label="排版后的稿件"><p class="sub-empty-preview">写下正文后，在这里查看排版。</p></div>
      </section>
    </div>
    <div id="sub-warnings" class="sub-warnings" role="status" hidden></div>
  </div>
  <dialog class="sub-studio-dialog sub-gallery-dialog" id="sub-gallery" aria-labelledby="sub-gallery-title">
    <header><div class="sub-style-context"><h2 id="sub-gallery-title">排版样式</h2><span>当前模板 <strong id="sub-style-theme-name">鸢尾手记</strong></span></div><form method="dialog"><button type="submit" class="sub-button sub-primary">完成</button></form></header>
    <div class="sub-workspace-tabs" role="tablist" aria-label="模板与自定义">
      <button type="button" role="tab" id="sub-workspace-templates" aria-selected="true" aria-controls="sub-gallery-body">选择模板</button>
      <button type="button" role="tab" id="sub-workspace-settings" aria-selected="false" aria-controls="sub-heading-dialog" tabindex="-1">自定义样式</button>
      <button type="button" role="tab" id="sub-workspace-saved" aria-selected="false" aria-controls="sub-saved-styles" tabindex="-1">我的样式</button>
    </div>
    <select id="sub-theme" aria-label="基础模板" hidden>
                <optgroup label="汐萌DIY"><option value="ximengblue">汐萌·蓝</option><option value="ximengyellow">汐萌·黄</option></optgroup>
                <optgroup label="实验与表格">
                  <option value="cedar-table" data-example="table" data-note="三线表 · 靛青书眉">青杉三线</option>
                  <option value="quartz-table" data-example="table" data-note="隔行表 · 紫色侧栏">方格测评</option>
                  <option value="contrast-table" data-example="table" data-note="深红表头 · 居中图注">红蓝对照</option>
                  <option value="atlas-table" data-example="table" data-note="首列底色 · 数据索引">测绘档案</option>
                  <option value="delta-table" data-example="table" data-note="紧凑表格 · 暖色折角">残差清单</option>
                  <option value="coast-table" data-example="table" data-note="虚线分行 · 上下留白">海岸记录</option>
                </optgroup>
                <optgroup label="算法与代码">
                  <option value="torch-lab" data-example="code" data-note="暗底代码 · 反白题头">深蓝终端</option>
                  <option value="pine-lab" data-example="code" data-note="墨绿窗口 · 双线旁注">松林脚本</option>
                  <option value="orange-lab" data-example="code" data-note="色条代码 · 手记引导">橙色注释</option>
                  <option value="lilac-lab" data-example="code" data-note="柔紫代码 · 题签编号">丁香复现</option>
                  <option value="ash-lab" data-example="code" data-note="纸面代码 · 横线步骤">铅笔算法</option>
                  <option value="berry-lab" data-example="code" data-note="虚线样例 · 编号贴签">莓果实验</option>
                </optgroup>
                <optgroup label="精读与批注">
                  <option value="persimmon-note" data-example="emphasis" data-note="醒目词签 · 章末短线">柿红精读</option>
                  <option value="sage-note" data-example="emphasis" data-note="词语衬底 · 绿色方签">草木摘记</option>
                  <option value="night-note" data-example="emphasis" data-note="双下划线 · 章节书眉">藏蓝读本</option>
                  <option value="aurora-note" data-example="emphasis" data-note="低位高亮 · 双侧题头">极光批读</option>
                  <option value="ocean-note" data-example="emphasis" data-note="蓝色描边 · 分级编号">潮汐专栏</option>
                  <option value="petal-note" data-example="emphasis" data-note="粉色点线 · 细框提要">樱粉文摘</option>
                </optgroup>
                <optgroup label="影像与实验">
                  <option value="thermalgrid" data-example="image" data-note="暗底图版 · 双侧题头">红外图谱</option>
                  <option value="prismatics" data-example="image" data-note="虚线题签 · 留白画框">分光手册</option>
                  <option value="proofprint" data-example="image" data-note="宋体书眉 · 相册双线">样张校阅</option>
                  <option value="blueslate" data-example="image" data-note="网格背景 · 阶梯题头">实验图纸</option>
                  <option value="moonchart" data-example="image" data-note="软角图框 · 居中章签">月白图志</option>
                  <option value="fieldlens" data-example="image" data-note="相纸图框 · 边注引言">野外手记</option>
                  <option value="fieldstrip" data-example="image" data-note="胶片边线 · 罗列实验">影像长卷</option>
                  <option value="oceansection" data-example="image" data-note="蓝绿色带 · 图版描边">深海剖面</option>
                </optgroup>
                <optgroup label="问答与访谈">
                  <option value="replyroom" data-example="qa" data-note="问答气泡 · 圆角引导">圆桌答疑</option>
                  <option value="interlinear" data-example="qa" data-note="双栏标记 · 步骤编号">逐条释疑</option>
                  <option value="dialogue" data-example="qa" data-note="对谈分隔 · 宋体书签">师生对谈</option>
                  <option value="mailroom" data-example="qa" data-note="问答卡片 · 信纸纹理">读者来信</option>
                  <option value="footlights" data-example="qa" data-note="强调答复 · 顶栏标题">答辩速记</option>
                  <option value="pencilmark" data-example="qa" data-note="问题划线 · 双线提要">研读笔记</option>
                  <option value="mentorhour" data-example="qa" data-note="递进问答 · 章首留白">导师访谈</option>
                  <option value="logstream" data-example="qa" data-note="连续问答 · 点阵底纹">复现实录</option>
                </optgroup>
                <optgroup label="图像与测评"><option value="spectrum">光谱对照</option><option value="lightbox">影像灯箱</option><option value="benchmark">基准评测</option><option value="optics">镜头笔记</option>
                <option value="notebook">算法手帐</option><option value="annotation">图版批注</option><option value="mechanics">模块拆解</option><option value="fieldtest">场景实测</option></optgroup>
                <optgroup label="研究专栏"><option value="opening">卷首述评</option><option value="digest">本周精选</option><option value="marginalia">页边札记</option><option value="literature">文献脉络</option>
                <option value="roundtable">圆桌对谈</option><option value="seminar">组会研讨</option><option value="dispatch">会场速递</option><option value="postcard">同行来信</option></optgroup>
                <optgroup label="解读与辨析"><option value="derivation">原理推演</option><option value="failure">失效案例</option><option value="facing">方法对读</option>
                <option value="bilingual">双语摘译</option><option value="milestones">研究年表</option><option value="errata">论文勘误</option></optgroup>
                <optgroup label="实验与复现"><option value="ablation">消融对照</option><option value="replica">复现清单</option><option value="walkthrough">代码走读</option>
                <option value="datasheet">数据档案</option><option value="pipeline">方法拆解</option><option value="gallerynote">影像判读</option></optgroup>
                <optgroup label="专题与交流"><option value="synopsis">综述导读</option><option value="questions">问题卡片</option><option value="fieldbook">采集手记</option>
                <option value="rebuttal">审稿回复</option><option value="bulletin">会讯公告</option><option value="column">学者随笔</option></optgroup>
                <optgroup label="内容版式"><option value="databrief">数据报告</option><option value="interview">对话访谈</option><option value="logbook">实验日志</option>
                <option value="glossary">术语词典</option><option value="reference">文献索引</option><option value="lesson">专题讲义</option></optgroup>
                <optgroup label="专题版式"><option value="review">长文书评</option><option value="briefing">研究快报</option><option value="protocol">实验手册</option>
                <option value="atlas">图版专辑</option><option value="letter">编者来信</option><option value="proceedings">会议论文集</option></optgroup>
                <optgroup label="经典版式"><option value="journal">学术蓝</option><option value="ink">墨色</option><option value="forest">松绿</option>
                <option value="iris" selected>鸢尾手记</option><option value="vermilion">朱砂批注</option><option value="ocean">深海观测</option>
                <option value="amber">琥珀简报</option><option value="cobalt">钴蓝索引</option><option value="plum">梅紫书笺</option><option value="graphite">石墨年鉴</option>
                <option value="celadon">青瓷札记</option><option value="blueprint">经纬图纸</option><option value="terracotta">赭石图录</option><option value="berry">莓红述评</option></optgroup>
    </select>
    <template id="sub-gallery-diagram">''' + (Path(__file__).resolve().parents[1] / 'downloads' / 'fusion-diagram.svg').read_text(encoding='utf-8') + '''</template>
    <div class="sub-gallery-body" id="sub-gallery-body" role="tabpanel" aria-labelledby="sub-workspace-templates">
      <div class="sub-gallery-tools">
        <label class="sub-gallery-find"><i aria-hidden="true"></i><input id="sub-gallery-search" type="search" maxlength="80" autocomplete="off" aria-label="搜索模板" placeholder="搜名称、用途或颜色，如图表、蓝色"></label>
        <label class="sub-gallery-filter"><span class="sub-visually-hidden">模板分类</span><select id="sub-gallery-category"><option value="">全部模板</option></select></label>
        <button type="button" class="sub-button" id="sub-gallery-stars" aria-pressed="false" title="只看已收藏的模板"><span aria-hidden="true">☆</span> 收藏<span data-star-total>0</span></button>
        <button type="button" class="sub-text-action" id="sub-gallery-locate" title="显示当前模板">定位当前</button>
      </div>
      <p class="sub-gallery-summary" role="status" id="sub-gallery-total"></p>
      <div id="sub-gallery-empty" hidden><h3>没有匹配的模板</h3><p></p><button type="button" class="sub-button" id="sub-gallery-reset">查看全部模板</button></div>
    </div>
    <section class="sub-heading-dialog" id="sub-heading-dialog" role="tabpanel" aria-labelledby="sub-workspace-settings" aria-describedby="sub-heading-note" hidden>
    <div class="sub-heading-body">
      <p id="sub-heading-note">复制示例到 Markdown 原稿即可试用。<span>紫点标记已自定义的模块，选「跟随主题」可恢复。</span></p>
      ''' + style_controls() + '''
        <div class="sub-example">
          <section class="sub-example-source" aria-labelledby="sub-example-heading">
            <div class="sub-example-head">
              <h3 id="sub-example-heading"><span aria-hidden="true">&lt;/&gt;</span> Markdown 源码</h3>
              <button type="button" class="sub-example-action" id="sub-copy-example" title="复制示例，粘贴到 Markdown 原稿中使用">
                <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M5 16H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v1"/></svg>
                <span aria-live="polite">复制源码</span>
              </button>
            </div>
            <pre><code id="sub-example-code"></code></pre>
            <p id="sub-example-hint"></p>
            <p id="sub-example-status" role="status"></p>
          </section>
          <section class="sub-example-output" aria-labelledby="sub-output-heading">
            <div class="sub-example-head">
              <h3 id="sub-output-heading">排版效果<span id="sub-example-choice"></span></h3>
              <button type="button" class="sub-example-action" id="sub-piece-preview" aria-haspopup="dialog" aria-controls="sub-proof">试排全文 ↗</button>
            </div>
            <div id="sub-style-sample"></div>
          </section>
        </div>
        ''' + color_dock() + '''
    </div>
    <footer><button id="sub-reset-current-style" class="sub-button" type="button">重置一级标题</button><button id="sub-reset-heading-styles" class="sub-button" type="button">全部恢复默认</button></footer>
    </section>
    <section class="sub-saved-styles" id="sub-saved-styles" role="tabpanel" aria-labelledby="sub-workspace-saved" hidden>
      <div class="sub-style-save">
        <div><h3>把这套排版留给下一篇</h3><p id="sub-layout-summary"></p></div>
        <form id="sub-style-save-form"><label for="sub-style-name" class="sub-visually-hidden">样式名称</label><input type="text" id="sub-style-name" maxlength="32" placeholder="输入样式名" autocomplete="off">
        <button type="submit" class="sub-button sub-primary">保存样式</button></form>
      </div>
      <div class="sub-saved-head"><h3>已存样式</h3><label class="sub-file-action">导入样式<input type="file" id="sub-style-import" accept=".json,application/json"></label></div>
      <p class="sub-help">保存在当前浏览器。导出的 JSON 仅含样式名和排版设置，不包含稿件、署名或图片。</p>
      <p class="sub-local-status" role="status" id="sub-style-status"></p>
      <div id="sub-style-records" class="sub-style-records"></div>
    </section>
  </dialog>
  <dialog class="sub-studio-dialog sub-proof" id="sub-proof" aria-labelledby="sub-proof-title" data-view="read">
    <header>
      <div><h2 id="sub-proof-title">手机预览</h2><span id="sub-proof-theme"></span></div>
      <div class="sub-proof-actions"><button type="button" id="sub-proof-apply" class="sub-button sub-primary" hidden>应用模板</button>
        <form method="dialog"><button type="submit" class="sub-button" autofocus>关闭</button></form>
      </div>
    </header>
    <div class="sub-proof-controls" role="group" aria-label="查看校样">
      <button type="button" data-review="read" aria-pressed="true" aria-controls="sub-proof-paper">正文</button>
      <button type="button" data-review="audit" aria-pressed="false" aria-controls="sub-proof-check">交稿检查 <span id="sub-proof-n"></span></button>
      <button type="button" data-review="toc" aria-pressed="false" aria-controls="sub-proof-outline">文章目录 <span id="sub-proof-h"></span></button>
    </div>
    <div class="sub-proof-grid">
      <section class="sub-proof-main" id="sub-proof-paper" aria-label="稿件预览">
        <div class="sub-proof-sizes" role="group" aria-label="模拟屏幕宽度">
          <button type="button" data-preview-width="320" aria-pressed="false">320</button>
          <button type="button" data-preview-width="375" aria-pressed="true">375</button>
          <button type="button" data-preview-width="430" aria-pressed="false">430</button><small>px</small>
        </div>
        <div class="sub-proof-canvas" tabindex="0" role="region" aria-label="自然排版的文章">
          <div class="sub-proof-sheet sub-preview-paper" id="sub-proof-sheet"></div>
        </div>
      </section>
      <aside class="sub-proof-side">
        <div class="sub-proof-stats" id="sub-proof-stats" aria-live="polite"></div>
        <section id="sub-proof-check">
          <h3>交稿检查</h3>
          <div class="sub-check-ai">
            <strong>AI 率检测</strong>
            <p>''' + ai_notice + '''</p>
            <p>可用 <a href="https://github.com/blader/humanizer/blob/main/SKILL.md" target="_blank" rel="noopener noreferrer">Humanizer Skill <span aria-hidden="true">↗</span></a> 辅助降重。修改后请核对数据、原意和引用。</p>
            <button type="button" class="sub-button sub-primary" id="sub-proof-ai" disabled>复制纯文本并前往检测 <span aria-hidden="true">↗</span></button>
            <p>请在朱雀页面粘贴正文，本站不会自动提交。</p>
            <p role="status" id="sub-proof-ai-status"></p>
            <a id="sub-proof-ai-link" target="_blank" rel="noopener noreferrer" hidden>打开腾讯朱雀 ↗</a>
          </div>
          <p class="sub-help" id="sub-proof-note"></p><div id="sub-proof-issues"></div>
        </section>
        <section id="sub-proof-outline"><h3>文章目录</h3><div id="sub-proof-toc"></div></section>
      </aside>
    </div>
    <footer><span id="sub-proof-info" role="status"></span><button type="button" class="sub-button" id="sub-proof-edit" hidden>回到原稿</button></footer>
  </dialog>
  <dialog class="sub-studio-dialog sub-link-dialog" id="sub-link-dialog" aria-labelledby="sub-link-heading">
    <header><h2 id="sub-link-heading">插入链接</h2><form method="dialog"><button type="submit" class="sub-button">取消</button></form></header>
    <form id="sub-link-form">
      <label>链接地址<input type="text" id="sub-link-url" inputmode="url" placeholder="https://" autocomplete="off" spellcheck="false" maxlength="8192" required></label>
      <label>显示文字<input type="text" id="sub-link-label" placeholder="留空时显示网址" autocomplete="off" maxlength="512"></label>
      <p id="sub-link-note" role="status" class="sub-help">支持 HTTP、HTTPS 和 mailto 邮件链接。</p>
      <button class="sub-button sub-primary" type="submit">插入正文</button>
    </form>
  </dialog>
  <dialog class="sub-studio-dialog sub-ink-dialog" id="sub-ink-dialog" aria-labelledby="sub-ink-title">
    <header><h2 id="sub-ink-title">字色</h2><form method="dialog"><button type="submit" class="sub-button">取消</button></form></header>
    <div class="sub-ink-body">
      <div class="sub-ink-preview"><span id="sub-ink-sample"></span></div>
      <div class="sub-ink-swatches" role="group" aria-label="常用颜色"></div>
      <div class="sub-ink-actions"><label>自选颜色 <input type="color" id="sub-ink-value" value="#95334d"></label>
        <button type="button" class="sub-button sub-primary" id="sub-ink-apply">应用</button></div>
      <p id="sub-ink-status" class="sub-help" role="status" hidden></p>
    </div>
  </dialog>
  <dialog class="sub-studio-dialog sub-storage-dialog" id="sub-storage-dialog" aria-labelledby="sub-storage-heading">
    <header><h2 id="sub-storage-heading">本机草稿保存说明</h2><form method="dialog"><button class="sub-button" type="submit" autofocus>关闭</button></form></header>
    <div class="sub-storage-body">
      <p>草稿和添加的图片保存在这台设备的当前浏览器。下次用同一浏览器打开投稿台，可以继续编辑。保存到本机后，稿件仍未发送给编辑。</p>
      <p>自动保存只保留最后一份编辑稿。新建或打开其他稿件前，请先下载需要保留的版本。</p>
      <p>使用无痕或私密窗口时，关闭窗口可能清除草稿。清理本站数据也会删除本机草稿。若使用公用设备，请留意同一浏览器中的其他使用者也可打开它。</p>
      <p>需要备份或换设备时，先下载<strong>完整投稿包</strong>，之后可用「打开稿件」导入 ZIP。准备投稿时，把这个 ZIP 发给编辑微信 <strong>MMIFusion_</strong>。</p>
    </div>
  </dialog>
  <dialog class="sub-studio-dialog sub-materials" id="sub-material-dialog" aria-labelledby="sub-material-heading">
    <header><h2 id="sub-material-heading">稿件素材</h2><form method="dialog"><button class="sub-button" type="submit" autofocus>关闭</button></form></header>
    <div class="sub-materials-body">
      <section aria-labelledby="sub-images-heading">
        <div class="sub-material-section-head"><h3 id="sub-images-heading">图片</h3>
          <label class="sub-image-add"><span aria-hidden="true">＋</span>添加图片<input id="sub-images" type="file" accept="image/*" multiple></label></div>
        <p class="sub-help">原图会收入投稿包。</p>
        <div id="sub-assets" class="sub-assets" aria-label="已添加的图片"></div>
      </section>
      <details id="sub-wechat-images" hidden>
        <summary>微信外链图片</summary>
        <p class="sub-help">遇到“未经允许不可引用”时，点预览中的插图或在此选择本地原图。同一地址的插图和背景会一起替换，保留原排版。</p>
        <div id="sub-wechat-list" class="sub-assets"></div>
      </details>
      <details id="sub-formulas" class="sub-formulas" hidden><summary>公式素材</summary><div class="sub-assets" id="sub-formula-list"></div></details>
    </div>
  </dialog>
  <section class="sub-delivery" id="sub-deliver" aria-labelledby="sub-deliver-heading">
    <div class="sub-delivery-copy"><h2 id="sub-deliver-heading">把稿件交给编辑</h2>
      <p><span class="sub-package-step">填好署名和单位后下载完整投稿包，</span>添加编辑微信 <strong>MMIFusion_</strong>，将 ZIP 文件发给编辑。可以在消息中注明投稿方向。</p>
      <div class="sub-delivery-links"><button type="button" class="sub-button sub-primary sub-package-step" data-sub-action="zip" title="下载完整投稿包后发送给编辑" disabled>分享投稿包</button><button type="button" class="sub-button" data-copy="MMIFusion_">复制微信号</button>
        <a class="sub-text-action" data-qr-open href="about.html#connect">打开二维码原图</a></div></div>
    <a class="sub-qr-box" data-qr-open href="about.html#connect" aria-label="打开编辑微信二维码">
      <span class="sub-qr-viewport"><img src="assets/qr/wechat-contact.png" alt="编辑微信 MMIFusion_ 二维码" width="820" height="1219" loading="lazy"></span>
    </a>
  </section>
</div>'''

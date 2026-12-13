"""Reader manuscript workspace for the MMIFusion public account."""

from html import escape
import json
from pathlib import Path


def style_controls():
    levels = [('h1', 'H1', '一级标题'), ('h2', 'H2', '二级标题'), ('h3', 'H3', '三级标题'),
              ('body', '正文', '正文'), ('paper', '纸张', '纸张')]
    names = dict(font='字体', size='字号', color='颜色', align='对齐方式', style='装饰样式',
                 numbering='标题编号', pattern='纸面纹理', leading='行距', gap='段后间距', indent='首行缩进',
                 tracking='字间距')
    choices = {
        'font': [('sans', '黑体'), ('serif', '宋体'), ('kai', '楷体'), ('mono', '等宽')],
        'align': [('left', '左对齐'), ('center', '居中'), ('right', '右对齐')],
        'style': [('plain', '素标题'), ('underline', '下划线'), ('sidebar', '侧边线'), ('band', '色带'), ('badge', '标签'),
                  ('frame', '描边框'), ('rules', '上下横线'), ('corner', '左下折线'), ('index', '索引横线'),
                  ('stamp', '双线印章'), ('marker', '短下划线'), ('rail', '侧栏色签'), ('capsule', '圆角题签'), ('cap', '顶边色带')],
        'numbering': [('none', '无编号'), ('decimal', '阿拉伯数字'), ('padded', '两位数字 01'), ('chinese', '中文序号')],
        'leading': [(v, v+' 倍') for v in ('1.5','1.6','1.7','1.75','1.8','1.85','1.9','1.95','2','2.2')],
        'gap': [(str(v), f'{v} px') for v in (0,6,9,12,15,18,21,24)],
        'tracking': [('0','标准'),('0.025','0.025 em'),('0.05','0.05 em'),('0.1','0.1 em')],
        'indent': [('0','不缩进'),('1','1 字符'),('2','2 字符')],
        'pattern': [('plain', '白纸'), ('tint', '浅色'), ('grid', '方格'), ('dots', '点阵'), ('ruled', '横线')],
        'color': [('custom', '自定义')],
    }
    tabs, panels = [], []
    for level, code, name in levels:
        first = level == 'h1'
        tab_id, panel_id = 'sub-tab-' + level, 'sub-settings-' + level
        tab_text = f'<b>{code}</b><span>{name}</span>' if level.startswith('h') else name
        tabs.append(f'<button type="button" id="{tab_id}" role="tab" data-style-tab="{level}" aria-label="{name}" aria-selected="{str(first).lower()}" aria-controls="{panel_id}" tabindex="{0 if first else -1}">{tab_text}</button>')
        props = ('font', 'size', 'color', 'align', 'style', 'numbering')
        if level == 'body':
            props = ('font', 'size', 'color', 'leading', 'gap', 'tracking', 'align', 'indent')
        elif level == 'paper':
            props = ('pattern', 'color')
        fields = []
        for prop in props:
            label = '纸面配色' if level == 'paper' and prop == 'color' else names[prop]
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
        hint_text = {'paper': '纸面配色用于浅色背景和纹理线条。白纸选色后会切换为浅色纸面。',
                     'body': '间距与缩进只调整正文段落。文章信息保持左齐，图表、引用和公式沿用原排版。',
                     'h1': '跟随主题时，稿件顶部的文章标题为 27 px；自选字号同时应用到文章标题和正文中的一级标题。'}.get(level)
        hint = f'<p class="sub-style-hint">{hint_text}</p>' if hint_text else ''
        hidden = '' if first else ' hidden'
        panels.append(f'<section role="tabpanel" id="{panel_id}" aria-labelledby="{tab_id}" data-style-panel="{level}"{hidden}><div class="sub-style-fields">{"".join(fields)}</div>{hint}</section>')
    return ('<div class="sub-style-tabs" role="tablist" aria-label="设置对象">' + ''.join(tabs)
            + '</div><div class="sub-style-panels">' + ''.join(panels) + '</div>')


def color_dock():
    palettes = json.loads((Path(__file__).resolve().parents[1] / 'data/community.json').read_text())['palettes']
    choices = ''.join(f'<option value="{escape(p["id"])}" data-colors="{escape(",".join(p["colors"]))}">{escape(p["name"])}</option>'
                      for p in palettes[:4])
    return f'''<section class="sub-color-dock" aria-labelledby="sub-color-title">
      <div class="sub-dock-title"><strong id="sub-color-title">配色</strong>
        <a href="palettes.html#palette-studio" target="_blank" rel="noopener noreferrer">配色模板 ↗</a></div>
      <select id="sub-color-set" aria-label="切换参考色卡">{choices}<option value="pasted" hidden>粘贴的色卡</option></select>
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
  <noscript><p class="sub-notice">在线编辑与预览需要启用 JavaScript。也可以直接通过下方的微信联系方式向编辑投稿。</p></noscript>
  <div class="sub-workbench">
    <section class="sub-actions" aria-labelledby="sub-export-heading">
      <div class="sub-export-copy"><h2 id="sub-export-heading">导出稿件</h2><p>向编辑投稿时，请选完整投稿包。</p></div>
      <div class="sub-export-buttons">
        <button type="button" class="sub-button sub-primary" data-sub-action="zip" aria-label="下载完整投稿包 ZIP" title="下载含原稿、排版稿与图片的完整投稿包" disabled><span class="sub-filetype" aria-hidden="true">ZIP</span><span class="sub-export-long">完整投稿包</span><span class="sub-export-short" aria-hidden="true">投稿 ZIP</span></button>
        <button type="button" class="sub-button" data-sub-action="markdown" aria-label="下载 Markdown 版 ZIP" title="下载 Markdown 原稿和图片" disabled><span class="sub-filetype" aria-hidden="true">ZIP</span><span class="sub-export-long">Markdown 版</span><span class="sub-export-short" aria-hidden="true">MD ZIP</span></button>
        <button type="button" class="sub-button" data-sub-action="html" aria-label="下载 HTML 版 ZIP" title="下载 HTML 排版稿和图片" disabled><span class="sub-filetype" aria-hidden="true">ZIP</span><span class="sub-export-long">HTML 版</span><span class="sub-export-short" aria-hidden="true">HTML ZIP</span></button>
        <button type="button" class="sub-button" data-sub-action="pdf" aria-label="保存 PDF" title="打开打印预览，可另存为 PDF" disabled><span class="sub-filetype" aria-hidden="true">PDF</span><span class="sub-export-long">保存 PDF</span><span class="sub-export-short" aria-hidden="true">PDF</span></button>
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
        <button class="sub-text-action sub-archive-button" id="sub-vault-open" type="button" aria-haspopup="dialog" aria-controls="sub-vault">本机稿夹</button>
        <label class="sub-file-action" title="打开投稿 ZIP、Markdown、HTML 或文本文件">打开稿件
          <input id="sub-file" type="file" accept=".zip,.md,.markdown,.txt,.html,.htm,application/zip,text/plain,text/markdown,text/html"></label>
        <button class="sub-text-action" type="button" data-sub-action="example" title="查看排版及投稿步骤示例">载入示例</button>
        <button class="sub-text-action" type="button" data-sub-action="new">新建稿件</button>
      </div>
      <p class="sub-ai-note" id="sub-ai-note">所提供的稿件，建议<strong>人工特征大于80%</strong>，以纯文字检测结果为准。</p>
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
      <p id="sub-heading-note">勾选项是当前设置。选择「跟随主题」会随基础样式一起切换。</p>
      ''' + style_controls() + '''
      <div class="sub-specimen"><h3>排版示例</h3><div id="sub-style-sample"></div>''' + color_dock() + '''</div>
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
        <section id="sub-proof-check"><h3>交稿检查</h3><p class="sub-help" id="sub-proof-note"></p><div id="sub-proof-issues"></div></section>
        <section id="sub-proof-outline"><h3>文章目录</h3><div id="sub-proof-toc"></div></section>
      </aside>
    </div>
    <footer><span id="sub-proof-info" role="status"></span><button type="button" class="sub-button" id="sub-proof-edit" hidden>回到原稿</button></footer>
  </dialog>
  <dialog class="sub-studio-dialog sub-vault" id="sub-vault" aria-labelledby="sub-vault-title">
    <header><h2 id="sub-vault-title">本机稿夹</h2><form method="dialog"><button type="submit" autofocus class="sub-button">关闭</button></form></header>
    <div class="sub-vault-body">
      <p class="sub-help">把当前稿件连同图片和排版存一份。打开副本后，可继续编辑，已存的副本保持原样。</p>
      <form id="sub-vault-save"><input id="sub-vault-name" maxlength="90" autocomplete="off" aria-label="副本名称" placeholder="副本名称，可用标题或版本名"><button class="sub-button sub-primary" type="submit">保存副本</button></form>
      <p class="sub-local-status" id="sub-vault-status" role="status"></p>
      <div class="sub-saved-head"><h3>已存副本</h3><input type="search" id="sub-vault-filter" maxlength="100" placeholder="查找名称、标题或署名" aria-label="查找稿件副本"></div>
      <div id="sub-vault-items" class="sub-style-records"></div>
      <p class="sub-help sub-vault-note">仅保存在当前浏览器，清除站点数据会一并清除副本。公用设备上请留意隐私，重要稿件请另存完整投稿包。</p>
    </div>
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
      <p>自动保存只记录最后一份编辑稿。要同时保留多篇文章或不同版本，点顶部的「本机稿夹」保存副本。</p>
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
      <p>填好署名和单位后下载完整投稿包，添加编辑微信 <strong>MMIFusion_</strong>，将 ZIP 文件发给编辑。可以在消息中注明投稿方向。</p>
      <div class="sub-delivery-links"><button type="button" class="sub-button sub-primary" data-sub-action="zip" title="下载完整投稿包后发送给编辑" disabled>分享投稿包</button><button type="button" class="sub-button" data-copy="MMIFusion_">复制微信号</button>
        <a class="sub-text-action" data-qr-open href="about.html#connect">打开二维码原图</a></div></div>
    <a class="sub-qr-box" data-qr-open href="about.html#connect" aria-label="打开编辑微信二维码">
      <span class="sub-qr-viewport"><img src="assets/qr/wechat-contact.png" alt="编辑微信 MMIFusion_ 二维码" width="820" height="1219" loading="lazy"></span>
    </a>
  </section>
</div>'''

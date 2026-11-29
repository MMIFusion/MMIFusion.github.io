"""Reader manuscript workspace for the MMIFusion public account."""


def submission():
    return '''<div class="wrap sub-studio" id="submission-studio" data-pane="edit">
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
        <button type="button" class="sub-button sub-primary" data-sub-action="zip" aria-label="下载完整投稿包 ZIP" title="下载含原稿、排版稿与图片的完整投稿包" disabled><span class="sub-filetype" aria-hidden="true">ZIP</span>完整投稿包</button>
        <button type="button" class="sub-button" data-sub-action="markdown" aria-label="下载 Markdown 版 ZIP" title="下载 Markdown 原稿和图片" disabled><span class="sub-filetype" aria-hidden="true">ZIP</span>Markdown 版</button>
        <button type="button" class="sub-button" data-sub-action="html" aria-label="下载 HTML 版 ZIP" title="下载 HTML 排版稿和图片" disabled><span class="sub-filetype" aria-hidden="true">ZIP</span>HTML 版</button>
        <button type="button" class="sub-button" data-sub-action="pdf" title="打开打印预览，可另存为 PDF" disabled><span class="sub-filetype" aria-hidden="true">PDF</span>保存 PDF</button>
      </div>
    </section>
    <p class="sub-feedback" id="sub-status" role="status" aria-live="polite"></p>
    <div class="sub-mobile-switch" role="group" aria-label="切换工作区">
      <button type="button" data-editor-pane="edit" aria-controls="sub-edit-pane" aria-pressed="true">编辑原稿</button>
      <button type="button" data-editor-pane="preview" aria-controls="sub-preview-pane" aria-pressed="false">查看预览</button>
    </div>
    <div class="sub-panes" inert aria-busy="true">
      <section class="sub-panel sub-edit" id="sub-edit-pane" aria-labelledby="sub-edit-heading">
        <header class="sub-panel-head"><div><span class="sub-section-mark" aria-hidden="true"></span><h2 id="sub-edit-heading">原稿编辑</h2></div>
          <span class="sub-draft" id="sub-draft-state" role="status">正在打开本机草稿…</span></header>
        <div class="sub-edit-body" role="region" tabindex="0" aria-label="原稿与图片素材">
          <div class="sub-meta">
            <label for="sub-title">文章标题<input type="text" id="sub-title" placeholder="输入稿件标题" autocomplete="off"></label>
            <label for="sub-author">作者署名 <span>选填</span><input type="text" id="sub-author" placeholder="姓名或笔名" autocomplete="off"></label>
          </div>
          <div class="sub-source-head"><h3><label for="sub-source">正文</label></h3>
            <div class="sub-segment" role="group" aria-label="原稿格式">
              <button type="button" data-source-mode="markdown" aria-pressed="true">Markdown</button>
              <button type="button" data-source-mode="html" aria-pressed="false">公众号 HTML</button>
            </div></div>
          <div class="sub-editor-shell">
            <div class="sub-editor-tools">
              <div class="sub-format sub-heading-tools" role="group" aria-label="插入标题">
                <button type="button" data-source-insert="h1" aria-label="插入一级标题" title="一级标题">H1</button>
                <button type="button" data-source-insert="h2" aria-label="插入二级标题" title="二级标题">H2</button>
                <button type="button" data-source-insert="h3" aria-label="插入三级标题" title="三级标题">H3</button>
                <button type="button" data-source-insert="h4" aria-label="插入四级标题" title="四级标题">H4</button>
              </div>
              <div class="sub-format" role="group" aria-label="插入排版标记">
                <button type="button" data-source-insert="bold" aria-label="插入粗体" title="粗体"><b>B</b></button>
                <button type="button" data-source-insert="quote" aria-label="插入引用" title="引用">❝</button>
                <button type="button" data-source-insert="math" aria-label="插入公式" title="公式">∑</button>
                <button type="button" data-source-insert="link" aria-label="插入链接" title="链接">链接</button>
              </div>
            </div>
            <textarea id="sub-source" aria-describedby="sub-source-hint" spellcheck="false" placeholder="从这里开始写正文，或粘贴已有原稿…"></textarea>
            <div class="sub-editor-foot">
              <div><label class="sub-file-action" title="打开投稿 ZIP、Markdown、HTML 或文本文件">打开稿件
                  <input id="sub-file" type="file" accept=".zip,.md,.markdown,.txt,.html,.htm,application/zip,text/plain,text/markdown,text/html"></label>
                <button class="sub-text-action" type="button" data-sub-action="example">载入示例</button>
                <button class="sub-text-action" type="button" data-sub-action="new">新建稿件</button></div>
              <span id="sub-word-count">0 字</span>
            </div>
          </div>
          <p id="sub-source-hint" class="sub-help">第一次投稿？载入示例可查看标题、公式、图片的写法和投稿步骤。「打开稿件」支持 ZIP、Markdown、HTML 和纯文本。</p>
          <details class="sub-materials" open>
            <summary>图片素材</summary>
            <div class="sub-materials-body">
              <p class="sub-help">原图随投稿包保存。已有微信素材链接的图片，可在列表中关联地址。</p>
              <label class="sub-image-add"><span aria-hidden="true">＋</span>添加图片<input id="sub-images" type="file" accept="image/*" multiple></label>
              <div id="sub-assets" class="sub-assets" aria-label="已添加的图片"></div>
              <details id="sub-formulas" class="sub-formulas" hidden><summary>公式素材</summary><div class="sub-assets" id="sub-formula-list"></div></details>
            </div>
          </details>
        </div>
      </section>
      <section class="sub-panel sub-preview-pane" id="sub-preview-pane" aria-labelledby="sub-preview-heading">
        <header class="sub-panel-head"><div><span class="sub-section-mark" aria-hidden="true"></span><h2 id="sub-preview-heading">图文预览</h2></div>
          <button type="button" class="sub-button sub-copy" data-sub-action="copy" disabled>复制到公众号</button></header>
        <div class="sub-preview-controls"><div class="sub-control"><label for="sub-theme">排版样式</label><div class="sub-style-select"><i aria-hidden="true"></i>
          <select id="sub-theme"><option value="journal">学术蓝</option><option value="ink">墨色</option><option value="forest">松绿</option><option value="iris">鸢尾手记</option><option value="vermilion">朱砂批注</option><option value="ocean">深海观测</option><option value="amber">琥珀简报</option></select></div></div>
          <label class="sub-control" for="sub-copy-scope">复制范围<select id="sub-copy-scope"><option value="body">仅正文</option><option value="all">含标题与署名</option></select></label></div>
        <div class="sub-paper-bed" role="region" tabindex="0" aria-label="滚动查看图文预览"><div class="sub-preview-paper" id="sub-preview" aria-label="排版后的稿件"><p class="sub-empty-preview">写下正文后，在这里查看排版。</p></div></div>
        <div class="sub-preview-bottom">
          <div id="sub-warnings" class="sub-warnings" role="status" hidden></div>
          <p class="sub-help">复制后粘贴到公众号图文正文区。在微信内核对图片与公式，缺图可从投稿包补入。</p>
        </div>
      </section>
    </div>
  </div>
  <section class="sub-delivery" id="sub-deliver" aria-labelledby="sub-deliver-heading">
    <div class="sub-delivery-copy"><h2 id="sub-deliver-heading">把稿件交给编辑</h2>
      <p>下载完整投稿包，添加编辑微信 <strong>MMIFusion_</strong>，将 ZIP 文件发给编辑。可以在消息中附上你的署名与投稿方向，便于后续沟通。</p>
      <div class="sub-delivery-links"><button type="button" class="sub-button sub-primary" data-sub-action="share" hidden>分享投稿包</button><button type="button" class="sub-button" data-copy="MMIFusion_">复制微信号</button>
        <a class="sub-text-action" href="assets/qr/wechat-contact.png" target="_blank" rel="noopener noreferrer">打开二维码原图 ↗</a></div></div>
    <a class="sub-qr-box" href="assets/qr/wechat-contact.png" target="_blank" rel="noopener noreferrer" aria-label="打开编辑微信二维码">
      <span class="sub-qr-viewport"><img src="assets/qr/wechat-contact.png" alt="编辑微信 MMIFusion_ 二维码" width="820" height="1219" loading="lazy"></span>
    </a>
  </section>
</div>'''

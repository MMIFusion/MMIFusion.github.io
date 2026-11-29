"""Reader manuscript workspace for the MMIFusion public account."""


def submission():
    return '''<div class="wrap sub-studio" id="submission-studio" data-pane="edit" data-scroll-mode="page">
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
      <label class="sub-filename" for="sub-title">文章标题<input type="text" id="sub-title" placeholder="输入稿件标题" autocomplete="off" disabled></label>
      <div class="sub-document-actions" role="group" aria-label="稿件操作">
        <label class="sub-file-action" title="打开投稿 ZIP、Markdown、HTML 或文本文件">打开稿件
          <input id="sub-file" type="file" accept=".zip,.md,.markdown,.txt,.html,.htm,application/zip,text/plain,text/markdown,text/html"></label>
        <button class="sub-text-action" type="button" data-sub-action="example" title="查看排版及投稿步骤示例">载入示例</button>
        <button class="sub-text-action" type="button" data-sub-action="new">新建稿件</button>
      </div>
    </div>
    <div class="sub-mobile-switch" role="group" aria-label="切换工作区">
      <button type="button" data-editor-pane="edit" aria-controls="sub-edit-pane" aria-pressed="true">编辑原稿</button>
      <button type="button" data-editor-pane="preview" aria-controls="sub-preview-pane" aria-pressed="false">查看预览</button>
    </div>
    <div class="sub-panes" inert aria-busy="true">
      <section class="sub-panel sub-edit" id="sub-edit-pane" aria-labelledby="sub-edit-heading">
        <header class="sub-panel-head">
          <h2 id="sub-edit-heading"><span class="sub-section-mark" aria-hidden="true"></span>原稿编辑</h2>
          <select class="sub-scroll-mode" id="sub-scroll-mode" aria-label="原稿和预览的滚动方式" aria-controls="sub-source sub-preview" title="选择整页滚动，或让两栏独立、同步滚动">
            <option value="page">整页滚动</option><option value="independent">独立滚动</option><option value="linked">同步滚动</option>
          </select>
          <button class="sub-storage-button" id="sub-open-storage" type="button" aria-haspopup="dialog" aria-controls="sub-storage-dialog" title="查看本机草稿保存说明"><span id="sub-draft-state" role="status">正在打开本机草稿…</span><i aria-hidden="true">i</i><span class="sub-visually-hidden">查看本机草稿保存说明</span></button>
          <button class="sub-view-button sub-restore" id="sub-restore-preview" type="button" aria-controls="sub-preview-pane" aria-expanded="false" hidden><i aria-hidden="true"></i>恢复预览</button>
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
              <button type="button" data-source-insert="h4" aria-label="插入四级标题" title="四级标题">H4</button>
            </div>
            <div class="sub-format sub-inline-format" role="group" aria-label="正文排版">
              <button type="button" data-source-insert="bold" title="插入粗体">粗体</button>
              <button type="button" data-source-insert="quote" title="插入引用">引用</button>
              <button type="button" data-source-insert="math" title="插入公式">公式</button>
              <button type="button" data-source-insert="link" title="插入链接">链接</button>
            </div>
            <button class="sub-material-button" id="sub-open-materials" type="button" aria-haspopup="dialog" aria-controls="sub-material-dialog" aria-label="打开图片与公式素材" title="打开图片与公式素材"><i aria-hidden="true"></i><span class="sub-material-long">图片与公式</span><span class="sub-material-short">素材</span></button>
          </div>
          <span class="sub-swipe-hint" aria-hidden="true"><b>↔</b>滑动</span>
        </div>
        <textarea class="sub-writing-surface" id="sub-source" aria-label="原稿正文" spellcheck="false" placeholder="从这里开始写正文，或粘贴已有原稿…"></textarea>
      </section>
      <section class="sub-panel sub-preview-pane" id="sub-preview-pane" aria-labelledby="sub-preview-heading">
        <header class="sub-panel-head">
          <h2 id="sub-preview-heading"><span class="sub-section-mark" aria-hidden="true"></span>图文预览</h2>
          <div class="sub-preview-controls">
            <button class="sub-view-button" id="sub-expand-editor" type="button" aria-label="收起预览" aria-expanded="true" aria-controls="sub-preview-pane" title="收起预览，使用整栏编辑"><i aria-hidden="true"></i>收起<span class="sub-view-suffix">预览</span></button>
            <label for="sub-theme" class="sub-theme-label">排版样式</label>
            <div class="sub-style-select"><i aria-hidden="true"></i><select id="sub-theme"><option value="journal">学术蓝</option><option value="ink">墨色</option><option value="forest">松绿</option><option value="iris">鸢尾手记</option><option value="vermilion">朱砂批注</option><option value="ocean">深海观测</option><option value="amber">琥珀简报</option></select></div>
            <button type="button" class="sub-button sub-copy" data-sub-action="copy" disabled>复制到公众号</button>
          </div>
        </header>
        <div class="sub-tool-row sub-read-info"><span>整篇复制，含标题、图文和公式</span><span id="sub-word-count">0 字</span></div>
        <div class="sub-writing-surface sub-paper-bed sub-preview-paper" id="sub-preview" role="region" tabindex="0" aria-label="排版后的稿件"><p class="sub-empty-preview">写下正文后，在这里查看排版。</p></div>
      </section>
    </div>
    <div id="sub-warnings" class="sub-warnings" role="status" hidden></div>
  </div>
  <dialog class="sub-studio-dialog sub-storage-dialog" id="sub-storage-dialog" aria-labelledby="sub-storage-heading">
    <header><h2 id="sub-storage-heading">本机草稿保存说明</h2><form method="dialog"><button class="sub-button" type="submit" autofocus>关闭</button></form></header>
    <div class="sub-storage-body">
      <p>草稿和添加的图片保存在这台设备的当前浏览器。下次用同一浏览器打开投稿台，可以继续编辑。保存到本机后，稿件仍未发送给编辑。</p>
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
      <details id="sub-formulas" class="sub-formulas" hidden><summary>公式素材</summary><div class="sub-assets" id="sub-formula-list"></div></details>
    </div>
  </dialog>
  <section class="sub-delivery" id="sub-deliver" aria-labelledby="sub-deliver-heading">
    <div class="sub-delivery-copy"><h2 id="sub-deliver-heading">把稿件交给编辑</h2>
      <p>下载完整投稿包，添加编辑微信 <strong>MMIFusion_</strong>，将 ZIP 文件发给编辑。可以在消息中附上你的署名与投稿方向，便于后续沟通。</p>
      <div class="sub-delivery-links"><button type="button" class="sub-button sub-primary" data-sub-action="share" hidden>分享投稿包</button><button type="button" class="sub-button" data-copy="MMIFusion_">复制微信号</button>
        <a class="sub-text-action" data-qr-open href="about.html#connect">打开二维码原图</a></div></div>
    <a class="sub-qr-box" data-qr-open href="about.html#connect" aria-label="打开编辑微信二维码">
      <span class="sub-qr-viewport"><img src="assets/qr/wechat-contact.png" alt="编辑微信 MMIFusion_ 二维码" width="820" height="1219" loading="lazy"></span>
    </a>
  </section>
</div>'''

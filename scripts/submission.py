"""Reader manuscript workspace for the MMIFusion public account."""


def submission():
    return '''<div class="wrap sub-studio" id="submission-studio" data-pane="edit">
  <header class="sub-intro">
    <div class="sub-title-group"><span class="sub-mark" aria-hidden="true"><i></i></span>
      <div><h1>我要投稿</h1><p>向公众号「多模态信息融合」投稿论文解读、数据集介绍与研究笔记。</p></div>
    </div>
    <div class="sub-intro-actions"><a class="sub-button sub-jump" href="#sub-deliver">如何投递 <span aria-hidden="true">↘</span></a><a class="sub-text-action" href="#sub-draft-sync">同步到微信草稿箱</a></div>
  </header>
  <noscript><p class="sub-notice">在线编辑与预览需要启用 JavaScript。也可以直接通过下方的微信联系方式向编辑投稿。</p></noscript>
  <div class="sub-mobile-switch" role="group" aria-label="切换工作区">
    <button type="button" data-editor-pane="edit" aria-controls="sub-edit-pane" aria-pressed="true">编辑原稿</button>
    <button type="button" data-editor-pane="preview" aria-controls="sub-preview-pane" aria-pressed="false">查看预览</button>
  </div>
  <div class="sub-panes" inert aria-busy="true">
    <section class="sub-panel sub-edit" id="sub-edit-pane" aria-labelledby="sub-edit-heading">
      <header class="sub-panel-head"><div><span class="sub-section-mark" aria-hidden="true"></span><h2 id="sub-edit-heading">原稿编辑</h2></div>
        <span class="sub-draft" id="sub-draft-state" role="status">正在打开本机草稿…</span></header>
      <div class="sub-edit-body">
        <div class="sub-meta">
          <label for="sub-title">文章标题<input type="text" id="sub-title" placeholder="输入稿件标题" autocomplete="off"></label>
          <label for="sub-author">署名 <span>选填</span><input type="text" id="sub-author" placeholder="姓名或笔名" autocomplete="off"></label>
        </div>
        <div class="sub-source-head"><h3><label for="sub-source">正文</label></h3>
          <div class="sub-segment" role="group" aria-label="原稿格式">
            <button type="button" data-source-mode="markdown" aria-pressed="true">Markdown</button>
            <button type="button" data-source-mode="html" aria-pressed="false">公众号 HTML</button>
          </div></div>
        <div class="sub-editor-shell">
          <div class="sub-editor-tools">
            <div class="sub-format" role="group" aria-label="插入排版标记">
              <button type="button" data-source-insert="h2" aria-label="插入二级标题" title="插入二级标题">H₂</button>
              <button type="button" data-source-insert="bold" aria-label="插入粗体" title="插入粗体"><b>B</b></button>
              <button type="button" data-source-insert="quote" aria-label="插入引用" title="插入引用">❝</button>
              <button type="button" data-source-insert="math" aria-label="插入公式" title="插入公式">∑</button>
              <button type="button" data-source-insert="link" aria-label="插入链接" title="插入链接">链接</button>
            </div>
            <label class="sub-file-action" title="打开投稿 ZIP、Markdown、HTML 或文本文件">打开稿件
              <input id="sub-file" type="file" accept=".zip,.md,.markdown,.txt,.html,.htm,application/zip,text/plain,text/markdown,text/html"></label>
          </div>
          <textarea id="sub-source" aria-describedby="sub-source-hint" spellcheck="false" placeholder="从这里开始写正文，或粘贴已有原稿…"></textarea>
          <div class="sub-editor-foot">
            <div><button class="sub-text-action" type="button" data-sub-action="example">载入示例</button>
              <button class="sub-text-action" type="button" data-sub-action="new">新建稿件</button></div>
            <span id="sub-word-count">0 字</span>
          </div>
        </div>
        <p id="sub-source-hint" class="sub-help">可写 Markdown 和 LaTeX 公式，也可粘贴公众号 HTML。「打开稿件」支持重新导入投稿 ZIP 及其素材。</p>
        <details class="sub-materials" open>
          <summary>图片素材</summary>
          <div class="sub-materials-body">
            <p class="sub-help">图片将随投稿包交给编辑。已有微信素材地址的图片，可在列表中关联。</p>
            <label class="sub-image-add"><span aria-hidden="true">＋</span>添加图片<input id="sub-images" type="file" accept="image/*" multiple></label>
            <div id="sub-assets" class="sub-assets" aria-label="已添加的图片"></div>
            <div id="sub-formulas" class="sub-formulas" hidden><h4>公式图片</h4><div class="sub-assets" id="sub-formula-list"></div></div>
          </div>
        </details>
      </div>
    </section>
    <section class="sub-panel sub-preview-pane" id="sub-preview-pane" aria-labelledby="sub-preview-heading">
      <header class="sub-panel-head"><div><span class="sub-section-mark" aria-hidden="true"></span><h2 id="sub-preview-heading">图文预览</h2></div>
        <button type="button" class="sub-button sub-primary sub-copy" data-sub-action="copy" disabled>复制到公众号</button></header>
      <div class="sub-preview-controls"><label for="sub-theme">排版样式</label><div class="sub-style-select"><i aria-hidden="true"></i>
        <select id="sub-theme"><option value="journal">学术蓝</option><option value="ink">墨色</option><option value="forest">松绿</option></select></div>
        <label class="sub-copy-scope">复制范围<select id="sub-copy-scope"><option value="body">仅正文</option><option value="all">含标题与署名</option></select></label></div>
      <div class="sub-paper-bed"><div class="sub-preview-paper" id="sub-preview" aria-label="排版后的稿件"><p class="sub-empty-preview">写下正文后，在这里查看排版。</p></div></div>
      <div class="sub-preview-bottom">
        <div id="sub-warnings" class="sub-warnings" role="status" hidden></div>
        <p class="sub-help">复制后粘贴到公众号的图文正文区。请在微信内核对图片与公式，缺图可从投稿包补入，也可用<a href="#sub-draft-sync" class="sub-text-action">编辑助手</a>上传图片后再复制。</p>
      </div>
    </section>
  </div>
  <div class="sub-actions" aria-labelledby="sub-export-heading">
    <div class="sub-export-copy"><h2 id="sub-export-heading">导出稿件</h2><p>投稿包收齐正文、排版稿和本地图片。</p></div>
    <div class="sub-export-buttons"><button type="button" class="sub-button" data-sub-action="markdown" disabled>Markdown</button>
      <button type="button" class="sub-button" data-sub-action="html" disabled>HTML</button>
      <button type="button" class="sub-button" data-sub-action="pdf" disabled>保存 PDF</button>
      <button type="button" class="sub-button sub-primary" data-sub-action="zip" disabled>下载投稿包 <span aria-hidden="true">↓</span></button></div>
  </div>
  <p class="sub-feedback" id="sub-status" role="status" aria-live="polite"></p>
  <section class="sub-delivery" id="sub-deliver" aria-labelledby="sub-deliver-heading">
    <div class="sub-delivery-copy"><h2 id="sub-deliver-heading">把稿件交给编辑</h2>
      <p>下载投稿包，添加编辑微信 <strong>MMIFusion_</strong>，发送 ZIP 文件即可。稿件由编辑接收后与你联系。</p>
      <div class="sub-delivery-links"><button type="button" class="sub-button sub-primary" data-sub-action="share" hidden>分享投稿包</button><button type="button" class="sub-button" data-copy="MMIFusion_">复制微信号</button>
        <a class="sub-text-action" href="assets/qr/wechat-contact.png" target="_blank" rel="noopener noreferrer">打开二维码原图 ↗</a></div></div>
    <a class="sub-qr-box" href="assets/qr/wechat-contact.png" target="_blank" rel="noopener noreferrer" aria-label="打开编辑微信二维码">
      <span class="sub-qr-viewport"><img src="assets/qr/wechat-contact.png" alt="编辑微信 MMIFusion_ 二维码" width="820" height="1219" loading="lazy"></span>
    </a>
  </section>
  <section class="sub-official" id="sub-draft-sync" aria-labelledby="sub-sync-heading">
    <header><h2 id="sub-sync-heading">同步到微信草稿箱</h2><p>供持有公众号接口权限的编辑使用。助手运行在编辑电脑，把插图、公式和稿件直接送到微信。</p></header>
    <div class="sub-official-actions">
      <button class="sub-button sub-primary" type="button" data-sub-action="bridge" disabled>将当前稿件交给本机助手</button>
      <a class="sub-button" href="downloads/wechat-draft-assistant.py" download>下载编辑助手 ↓</a>
      <a class="sub-text-action" href="http://127.0.0.1:8765/" target="_blank" rel="noopener noreferrer">打开本机助手 ↗</a>
    </div>
    <details><summary>首次使用与账号配置</summary>
      <ol><li>在编辑电脑安装 Python 3.9 或更新版本，在助手文件所在目录运行以下两行。Windows 可将 <code>python3</code> 换为 <code>py</code>。
        <pre><code>python3 -m pip install "Pillow&gt;=9.1"
python3 wechat-draft-assistant.py</code></pre></li>
        <li>在微信开发者平台确认公众号具备素材与草稿接口权限，将编辑电脑的公网出口 IP 加入接口白名单。在本机助手填写 AppID、AppSecret，也可以通过进程环境变量 <code>WECHAT_APP_ID</code> 和 <code>WECHAT_APP_SECRET</code> 配置。</li>
        <li>将当前稿件交给已启动的助手，或在助手中手动打开投稿包。选择“仅上传图片并复制正文”，即可使用微信图片地址复制图文。选择“存入微信草稿箱”时，需再选一张封面，或填写本公众号已有的永久封面素材 ID。</li></ol>
      <p>助手收到微信返回的草稿编号后才会显示成功。稿件保存在后台草稿箱，供编辑预览、审核。<a class="sub-text-action" href="https://developers.weixin.qq.com/doc/subscription/api/draftbox/draftmanage/api_draft_add.html" target="_blank" rel="noopener noreferrer">微信草稿接口说明 ↗</a></p>
    </details>
  </section>
</div>'''

// Run after scripts/build.py with Playwright installed. BASE_URL may point at the published site.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const serve = require('./browser_test_server.cjs');
const path = require('node:path');
const {chromium} = require('playwright');
const testSubmissionView = require('./test_submission_view.cjs');
const {sourceField} = require('./submission_test_source.cjs');
const JSZip = require('../assets/submission-export-vendor/jszip-3.10.1.min.js');
const root = path.resolve(__dirname, '..');
const fixture = path.join(root, 'assets/favicon.png');
async function checkWechatReplacement(page){
  const imageUrl='https://mmecoa.qpic.cn/qa/art?key='+'a'.repeat(350);
  const bgUrl='https://mmbiz.qpic.cn/qa/decor.png';
  const smallGif=Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==','base64');
  for(const url of [imageUrl,bgUrl])await page.route(url,route=>route.fulfill({body:smallGif,contentType:'image/gif'}));
  const html='<section><h2>替换测试</h2><section style="width:27px"><img alt="小图" src="'+imageUrl+'"></section>'+
    '<img src="'+imageUrl+'"><section style="height:22px;background-image:url('+imageUrl+')"></section>'+
    '<section style="height:24px;background-image:url('+bgUrl+')"></section></section>';
  const upload=page.locator('#sub-file'),preview=page.locator('#sub-preview');
  await upload.setInputFiles({name:'example.html',mimeType:'text/html',buffer:Buffer.from(html)});
  const small=preview.getByAltText('小图');await small.waitFor();
  const picker=page.waitForEvent('filechooser');await small.click();await (await picker).setFiles(fixture);
  await page.waitForFunction(()=>document.querySelectorAll('#sub-preview img[src^="blob:"]').length===2);
  assert.equal(await small.evaluate(n=>getComputedStyle(n).width),'27px');
  assert.equal(await preview.locator('section[style*="blob:"]').count(),1);
  await page.locator('#sub-open-materials').click();
  const list=page.locator('#sub-wechat-images');await list.locator('summary').click();
  const rows=list.locator('.sub-asset-row');assert.equal(await rows.count(),2);
  assert.match(await rows.first().innerText(),/本地图片 · 稿内 3 处/);
  const pickBackground=page.waitForEvent('filechooser');
  await rows.last().getByRole('button',{name:'用本地原图替换'}).click();await (await pickBackground).setFiles(fixture);
  await page.waitForFunction(()=>document.querySelectorAll('#sub-preview section[style*="blob:"]').length===2);
  await page.keyboard.press('Escape');await page.locator('#sub-author').fill('测试作者');await page.locator('#sub-affiliation').fill('测试单位');
  await page.waitForFunction(()=>document.querySelector('#sub-draft-state').textContent==='已保存到本机');
  await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#sub-preview section[style*="blob:"]').length===2);
  await page.locator('[data-sub-action="copy"]').first().click();
  await page.waitForFunction(()=>document.querySelector('#sub-status').textContent.includes('已复制完整图文'));
  const hasOriginals=await page.evaluate(async()=>{
    const items=await navigator.clipboard.read(),text=await(await items.find(i=>i.types.includes('text/html')).getType('text/html')).text();
    const t=document.createElement('template');t.innerHTML=text;
    return !text.includes('qpic.cn') && t.content.querySelectorAll('img[src^="data:image/png"]').length===2 &&
      [...t.content.querySelectorAll('section')].filter(n=>n.style.backgroundImage.includes('data:image/png')).length===2;
  });
  assert(hasOriginals,'clipboard embeds replacement bytes for illustrations and backgrounds');
  const download=page.waitForEvent('download');await page.locator('[data-sub-action="zip"]').first().click();
  const data=await fs.readFile(await (await download).path()),zip=await JSZip.loadAsync(data);
  const out=await zip.file('article.html').async('string');assert.doesNotMatch(out,/qpic\.cn|blob:/);
  const manifest=JSON.parse(await zip.file('manifest.json').async('string'));assert.equal(manifest.assets.length,2);
  for(const asset of manifest.assets)assert.deepEqual(await zip.file(asset.path).async('nodebuffer'),await fs.readFile(fixture));
  // A freshly created draft must resolve both restored bindings, including long CDN URLs.
  await upload.setInputFiles({name:'reset.html',mimeType:'text/html',buffer:Buffer.from('<p>新草稿</p>')});await preview.getByText('新草稿').waitFor();
  await upload.setInputFiles({name:'reopen.zip',mimeType:'application/zip',buffer:data});
  await page.waitForFunction(()=>document.querySelectorAll('#sub-preview img[src^="blob:"]').length===2 &&
      document.querySelectorAll('#sub-preview section[style*="blob:"]').length===2);
}

async function check(base) {
  const origin = new URL(base).origin;
  const browser = await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
  try {
    const ctx=await browser.newContext({viewport:{width:1366,height:880},reducedMotion:'reduce',timezoneId:'America/Los_Angeles'});
    await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin});
    await ctx.route('https://bsz.saop.cc/**',route=>route.abort());
    await ctx.route('https://mmbiz.qpic.cn/qa/example.png',route=>route.fulfill({path:fixture,contentType:'image/png'}));
    await ctx.addInitScript(()=>{
      // Exercise the real print document without opening an OS dialog in CI.
      const open=window.open;
      window.open=function(...args){
        const win=open.apply(this,args);
        if(win)win.print=()=>{win.document.documentElement.dataset.printRequested='true';};
        return win;
      };
    });
    const p=await ctx.newPage(), errors=[], loaded=[];
    p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>loaded.push(r.url()));
    p.on('dialog',d=>d.accept());
    const loc=s=>p.locator(s), action=name=>loc('[data-sub-action="'+name+'"]');
    const ready=()=>p.waitForFunction(()=>document.querySelector('[data-sub-action="copy"]')?.disabled===false);
    const source=sourceField(p),preview=loc('#sub-preview'),title=loc('#sub-title');
    const docTitle='投稿系统回归 · 融合图像';
    const formulaEngineRequested=()=>loaded.some(u=>new URL(u).pathname.endsWith('/tex-svg-full.js'));
    const author=loc('#sub-author'),affiliation=loc('#sub-affiliation');
    const byline='汐萌',institution='视觉融合实验室';
    // In Beijing it is already June 2, while the reader's local date is June 1.
    await p.clock.setFixedTime(new Date('2030-06-01T16:05:00Z'));
    const exportBase='20300602-'+byline+'-'+institution+'-投稿包';
    await p.goto(new URL('index.html',base).href,{waitUntil:'domcontentloaded'});
    const nav=loc('header a[href="submission.html"]').first();
    assert.equal((await nav.innerText()).trim(),'我要投稿');
    assert.deepEqual(await loc('#primary-nav a').allTextContents(),['首页','我要投稿','学术资源','关于我们']);
    for(const label of ['论文阅读','数据资源']) assert.equal(await loc('.resource-nav').getByRole('link',{name:label,exact:true}).count(),1);
    assert.equal(loaded.some(url=>/\/assets\/submission(?:[.-]|\/)/.test(url)),false,'home must not fetch editor assets');
    const initialHTML=await (await ctx.request.get(new URL('submission.html',base).href)).text();
    assert.match(initialHTML,/<div class="sub-panes" inert/,'the static editor must be locked until the local draft has loaded');
    assert.match(initialHTML,/<button\b(?=[^>]*data-sub-action="copy")(?=[^>]*\bdisabled\b)[^>]*>/,'copy must wait for the first finished preview');
    await Promise.all([p.waitForURL(new URL('submission.html',base).href,{waitUntil:'domcontentloaded'}),nav.click()]);
    await ready();

    assert.equal(await loc('.site-navigation:has(.resource-nav-shell) + .daily-bar + main#main').count(),1,'the shared time and visits bar belongs above the manuscript');
    assert.equal(await loc('.daily-bar').count(),1);
    assert.equal(await loc('[data-sub-action="bridge"], #sub-draft-sync').count(),0);
    assert.equal(await preview.locator('[data-formula] svg path').count()>0,true);
    assert.equal(formulaEngineRequested(),false,'opening the default example should not download the full typesetter');
    const topPackage=p.getByRole('button',{name:'下载完整投稿包 ZIP',exact:true});
    const sharePackage=p.getByRole('button',{name:'分享投稿包',exact:true});
    assert.deepEqual(await loc('.sub-export-buttons button').evaluateAll(nodes=>nodes.map(el=>el.dataset.subAction)),['zip','pdf']);
    assert.equal(await action('pdf').locator('.sub-filetype').evaluate(el=>getComputedStyle(el).color),
      await topPackage.evaluate(el=>getComputedStyle(el).backgroundColor),'PDF badge uses the same purple as ZIP');
    assert.equal(await topPackage.evaluate(button=>Boolean(button.compareDocumentPosition(document.querySelector('.sub-panes'))&Node.DOCUMENT_POSITION_FOLLOWING)),true);
    assert.ok(await sharePackage.isVisible()&&await sharePackage.isEnabled(),'both package downloads are available on the first preview');
    const paneBoxes=await Promise.all([loc('#sub-edit-pane').boundingBox(),loc('#sub-preview-pane').boundingBox()]);
    assert.ok(Math.abs(paneBoxes[0].height-paneBoxes[1].height)<=2);
    assert.ok(Math.abs(paneBoxes[0].width-paneBoxes[1].width)<=2);
    assert.ok(Math.abs(paneBoxes[0].x+paneBoxes[0].width-paneBoxes[1].x)<=2);
    assert.equal(await loc('#sub-copy-scope').count(),0);
    for(const [input,defaultValue] of [[author,'汐萌'],[affiliation,'多模态信息融合']]){
      assert(await input.evaluate(el=>el.required));assert.equal(await input.inputValue(),defaultValue);
    }
    const [writingBox,readingBox,styleBox,customBox,copyBox,textBox]=await Promise.all(
      [source,preview,loc('#sub-open-gallery'),loc('#sub-open-heading-styles'),action('copy'),action('text')].map(el=>el.boundingBox()));
    for(const key of ['y','height','width']){
      assert.ok(Math.abs(writingBox[key]-readingBox[key])<=2,'source and preview align at '+key);
    }
    const centerY=box=>box.y+box.height/2;
    assert.ok(Math.abs(centerY(copyBox)-centerY(textBox))<4 && textBox.x>=copyBox.x+copyBox.width-1,'two copy formats side by side');
    assert.ok(Math.abs(centerY(styleBox)-centerY(customBox))<4 && styleBox.y>centerY(copyBox),'presets and customization share the lower bar');
    const openMaterials=loc('#sub-open-materials'), materials=loc('#sub-material-dialog');
    await openMaterials.click();assert.ok(await materials.isVisible());
    await p.keyboard.press('Escape');assert.equal(await materials.isVisible(),false);
    assert.equal(await openMaterials.evaluate(el=>document.activeElement===el),true);
    for(const part of ['一句话总结','文章信息','内容摘要','核心创新','主要方法','实验结果','总结']){
      assert.equal(await preview.getByRole('heading',{name:part,exact:true}).count(),1);
    }
    const info=preview.locator('p').filter({hasText:'标题：MMIFusion Research Resource Guide'});
    const information=await preview.getByRole('heading',{name:'文章信息',exact:true}).evaluate(heading=>{
      const lines=[];
      for(let row=heading.nextElementSibling;row && !/^H[1-6]$/.test(row.tagName);row=row.nextElementSibling)
        lines.push(...row.innerText.split(/\n+/).filter(Boolean));
      return lines;
    });
    assert.deepEqual(information.slice(0,4).map(line=>line.split('：')[0]),['标题','发表','作者','单位']);
    assert.equal(await info.locator('strong').first().innerText(),'标题');
    assert.ok(information.includes('作者：汐萌、囗〇、Warren@伟*（通讯作者）、March'));
    const innovations=preview.getByRole('heading',{name:'核心创新',exact:true}).locator('xpath=following-sibling::*[1]/li');
    assert.equal(await innovations.count(),3);
    for(const [i,text] of (await innovations.allTextContents()).entries())assert.ok(text.startsWith('创新'+(i+1)+'：'));
    assert.equal(await preview.getByRole('heading',{name:/^创新[123]/}).count(),0);
    assert.deepEqual(information.slice(4),['代码链接：','https://github.com/MMIFusion','下载链接：','https://mmifusion.github.io']);
    assert.equal(await preview.locator('a[href]').count(),0,'the sample must display its URLs as text');
    const sampleText=await preview.innerText();
    for(const name of ['论文阅读','数据资源','评估指标','配色模板','融合团队','导师招生','期刊推荐','会议日历','广告合作','我要投稿']){
      assert.ok(sampleText.includes('「'+name+'」'));
    }
    for(const label of ['(插入引言图)','(插入模型图)','（插入定性定量实验结果）']){
      assert.equal(await preview.getByText(label,{exact:true}).evaluate(n=>n.tagName),'STRONG');
    }
    const gallery=loc('#sub-gallery'),galleryOpener=loc('#sub-open-gallery');
    assert.equal(await gallery.locator('.sub-gallery-thumb article').count(),0,'render template thumbnails on demand');
    await galleryOpener.click();
    await p.waitForFunction(()=>document.querySelectorAll('.sub-gallery-thumb article').length===document.querySelector('#sub-theme').options.length);
    await gallery.locator('.sub-gallery-thumb img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
    assert.equal(await gallery.locator('[data-theme-choice][aria-pressed="true"]').getAttribute('data-theme-choice'),'iris');
    assert.equal(await loc('#sub-current-template').innerText(),'鸢尾手记');
    assert.equal(await preview.locator('article').evaluate(el=>JSON.parse(el.dataset.submissionLayout).theme),'iris');
    const diagrams=await gallery.locator('.sub-gallery-thumb svg').evaluateAll(svgs=>svgs.map(svg=>({
      arrow:svg.querySelector('marker').id,end:svg.querySelector('[marker-end]').getAttribute('marker-end')
    })));
    assert.equal(new Set(diagrams.map(d=>d.arrow)).size,diagrams.length);
    for(const diagram of diagrams)assert.equal(diagram.end,'url(#'+diagram.arrow+')');
    const category=loc('#sub-gallery-category');
    for(const label of ['解读与辨析','实验与复现','专题与交流']){
      await category.selectOption(label);
      assert.equal(await gallery.locator('[data-theme-choice]:visible').count(),6);
      assert.deepEqual(await gallery.locator('.sub-gallery-body > h3:visible').allTextContents(),[label]);
    }
    await category.selectOption('');
    assert.equal(await gallery.locator('[data-theme-choice]:visible').count(),await loc('#sub-theme option').count());
    const sampleSource=await source.inputValue();
    await gallery.getByRole('button',{name:'会议论文集',exact:true}).click();await gallery.waitFor({state:'hidden'});await ready();
    assert.equal(await loc('#sub-theme').inputValue(),'proceedings');assert.equal(await source.inputValue(),sampleSource);
    await galleryOpener.click();assert.equal(await gallery.locator('[data-theme-choice][aria-pressed="true"]').getAttribute('data-theme-choice'),'proceedings');
    await gallery.getByRole('button',{name:'学术蓝',exact:true}).click();await gallery.waitFor({state:'hidden'});await ready();
    assert.ok(await galleryOpener.evaluate(el=>document.activeElement===el));
    assert.equal(await preview.locator('img').count(),0,'the starter manuscript has no illustration');
    assert.ok(await preview.locator('[data-formula] svg').count()>0,'the sample equation is rendered');
    assert.equal(loaded.some(url=>url.includes('submission-model.png')),false);
    assert.equal(await loc('.sub-more-tools').count(),0);
    assert.equal(await loc('[data-source-insert]').count(),7);
    const storage=loc('#sub-storage-dialog'),openStorage=loc('#sub-open-storage');
    await openStorage.click();assert.ok(await storage.isVisible());
    assert.match(await storage.innerText(),/当前浏览器/);assert.match(await storage.innerText(),/MMIFusion_/);
    await p.keyboard.press('Escape');assert.ok(await openStorage.evaluate(el=>document.activeElement===el));
    const qrDialog=loc('#wechat-dialog');
    for(const trigger of [loc('header [data-qr-open]').first(),loc('.sub-delivery-links [data-qr-open]'),loc('.sub-qr-box')]){
      await trigger.click();assert.ok(await qrDialog.isVisible());
      const qrFiles=['assets/qr/wechat-official.png','assets/qr/wechat-contact.png'];
      assert.deepEqual(await qrDialog.locator('.qr-image > img').evaluateAll(images=>images.map(img=>img.dataset.originalSrc)),qrFiles);
      assert.deepEqual(await qrDialog.locator('a[download]').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),qrFiles);
      assert.ok(await qrDialog.locator('.qr-image > img').evaluateAll(async images=>{
        await Promise.all(images.map(img=>img.decode()));
        return images.every(img=>img.naturalWidth>0 && img.currentSrc.endsWith('.webp'));
      }));
      await p.keyboard.press('Escape');assert.ok(await trigger.evaluate(el=>document.activeElement===el));
    }
    assert.equal(await loc('[data-source-insert="h4"]').count(),0);
    for(const level of [1,2,3]){
      await source.fill('');const headingButton=loc('[data-source-insert="h'+level+'"]');
      await headingButton.click();
      await ready();assert.match(await source.inputValue(),new RegExp('^#{'+level+'} ','m'));
      assert.equal(await preview.locator('[data-submission-body] h'+level).count(),1);
    }

    // An imported Markdown title can be present in both the form and the source.
    await title.fill(docTitle);await source.fill('# '+docTitle+'\n\n论文作者列在正文。');await ready();
    assert.equal(await preview.locator('h1').count(),1);
    await action('copy').click();
    await p.waitForFunction(()=>document.querySelector('#sub-status').textContent.includes('已复制'));
    let blockedDownloads=0;
    const onBlockedDownload=()=>{blockedDownloads++;};
    p.on('download',onBlockedDownload);
    await affiliation.fill('');await author.fill('   ');await ready();
    for(const trigger of [topPackage,sharePackage,action('pdf')]){
      await trigger.click();assert(await author.evaluate(el=>el===document.activeElement));
    }
    assert.equal(ctx.pages().length,1,'missing metadata must not open a PDF window');
    await author.fill(byline);await ready();await sharePackage.click();
    assert(await affiliation.evaluate(el=>el===document.activeElement));
    await affiliation.fill(institution);await ready();
    p.off('download',onBlockedDownload);assert.equal(blockedDownloads,0);
    const plainDownload=p.waitForEvent('download');await topPackage.click();const simpleZip=await plainDownload;
    assert.equal(simpleZip.suggestedFilename(),exportBase+'.zip');
    const simple=await JSZip.loadAsync(await fs.readFile(await simpleZip.path()));
    const md=await simple.file('article.md').async('string');assert.equal(md,await source.inputValue());
    assert.deepEqual(Object.keys(simple.files).sort(),['README.txt','article.html','article.md','manifest.json']);

    const markdown=String.raw`## 实验设计

逐像素融合保留 $F$ 与 **边缘**。

### 均值对照

$$
\begin{aligned}
F &= \frac{I+V}{2} \\
L &= \sqrt{x^2+y^2}
\end{aligned}
$$

| 方法 | 场景 |
| --- | --- |
| 均值 | 行人 |
`;
    await title.fill(docTitle);await source.fill(markdown);await ready();
    assert.equal(await preview.locator('h1').innerText(),docTitle);
    assert.equal(await preview.locator('h2').innerText(),'实验设计');assert.equal(await preview.locator('h3').innerText(),'均值对照');
    assert.equal(await preview.locator('table tr').count(),2);
    assert.equal(await preview.locator('strong').innerText(),'边缘');
    const formula=preview.locator('[data-formula][display="true"]');
    assert.ok(await formula.locator('path').count());
    assert.match(await formula.getAttribute('data-formula'),/\\begin\{aligned\}/);
    assert.ok(formulaEngineRequested(),'custom equations still load the full typesetter');
    assert.equal(await preview.locator('[data-submission-body] p').first().evaluate(n=>getComputedStyle(n).textAlign),'justify');
    const old=await preview.locator('h2').evaluate(n=>getComputedStyle(n).color);
    const chosenTheme='berry';
    await galleryOpener.click();await gallery.locator('[data-theme-choice="'+chosenTheme+'"]').click();await gallery.waitFor({state:'hidden'});await ready();
    assert.notEqual(await preview.locator('h2').evaluate(n=>getComputedStyle(n).color),old);
    const presetHeading=await preview.locator('h2').innerText();
    const originalCount=await loc('#sub-word-count').textContent();
    const openHeading=loc('#sub-open-heading-styles'),headingDialog=loc('#sub-heading-dialog');
    const selector=(level,field)=>headingDialog.locator('select[data-heading-level="'+level+'"][data-heading-property="'+field+'"]');
    const section=async key=>{
      if(key.startsWith('h'))await headingDialog.locator('#sub-tab-title').click();
      if(key==='body'||key==='image')await headingDialog.locator('#sub-tab-'+key).click();
      await headingDialog.locator('[data-style-tab="'+key+'"]').click();
    };
    async function marked(select,value,label,caption){
      const state=await select.evaluate(n=>({
        selected:n.value,marked:[...n.options].filter(o=>o.label.startsWith('✓ ')).map(o=>o.value),
        label:n.selectedOptions[0]?.label,custom:n.closest('.sub-style-field')?.classList.contains('is-custom'),
        caption:document.getElementById(n.getAttribute('aria-describedby'))?.textContent
      }));
      assert.equal(state.selected,value);assert.deepEqual(state.marked,[value]);
      assert.match(state.label,label);
      if(caption!==undefined)assert.equal(state.caption,caption);
      if(state.custom!==undefined)assert.equal(state.custom,value!=='theme');
    }
    await marked(loc('#sub-theme'),chosenTheme,/莓红述评/);
    await openHeading.click();assert(await headingDialog.isVisible());
    assert.equal(await loc('#sub-style-theme-name').textContent(),'莓红述评');
    await section('h2');
    assert.equal(await headingDialog.locator('.sub-style-tabs [aria-selected=true]').getAttribute('data-style-tab'),'title');
    assert.equal(await headingDialog.locator('.sub-heading-levels [aria-selected=true]:visible').getAttribute('data-style-tab'),'h2');
    await marked(selector('h2','style'),'theme',/跟随主题/,'下划线');
    assert.equal(await headingDialog.locator('[data-heading-level="h4"]').count(),0);
    const customH2={style:'sidebar',align:'center',numbering:'chinese',font:'serif',size:'24'};
    for(const [field,value] of Object.entries(customH2))await selector('h2',field).selectOption(value);
    await marked(selector('h2','style'),'sidebar',/侧边线/,'已自选');
    await section('h3');await selector('h3','numbering').selectOption('decimal');
    await section('body');await selector('body','size').selectOption('18');
    await selector('body','color').selectOption('custom');
    await headingDialog.locator('[data-color-for="body"]').fill('#304862');
    await marked(selector('body','color'),'custom',/自定义/,'#304862');
    await section('paper');await selector('paper','pattern').selectOption('grid');
    await p.keyboard.press('Escape');await ready();
    assert.equal(await preview.locator('[data-submission-body] p').first().evaluate(n=>getComputedStyle(n).fontSize),'18px');
    assert.equal(await preview.locator('[data-submission-body] p').first().evaluate(n=>getComputedStyle(n).color),'rgb(48, 72, 98)');
    assert.match(await preview.evaluate(n=>getComputedStyle(n).backgroundImage),/^url\("data:image\/png;base64,/);
    assert.equal(await preview.evaluate(n=>getComputedStyle(n).backgroundSize),'20px 20px');
    assert.equal(await loc('#sub-word-count').textContent(),originalCount);
    assert.ok(await openHeading.evaluate(n=>n===document.activeElement));
    const label=await preview.locator('h2 [data-heading-number]').textContent();
    const headingText=await preview.locator('h2').innerText();
    assert(label.includes('一') && headingText.includes('实验设计'));
    assert.equal(await preview.locator('h2').evaluate(n=>n.style.textAlign),'center');
    assert.equal(await preview.locator('h3 [data-heading-number]').count(),1);
    assert(!markdown.includes(headingText),'generated label must not be in source');
    await p.evaluate(()=>{const end=document.querySelector('#sub-source').value.length;SubmissionSource.setSelection(end,end);});
    await openMaterials.click();
    await loc('#sub-images').setInputFiles({name:'实验图.png',mimeType:'image/png',buffer:await fs.readFile(fixture)});
    await preview.locator('img[data-asset-id]').waitFor();await ready();
    assert.equal(await materials.locator('input[type="url"],.sub-image-url').count(),0);
    if(await materials.isVisible())await p.keyboard.press('Escape');
    const original=await source.inputValue();
    await p.waitForFunction(()=>document.querySelector('#sub-draft-state').textContent.includes('已保存'));
    await p.reload({waitUntil:'domcontentloaded'});await ready();
    assert.equal(await source.inputValue(),original);assert.equal(await title.inputValue(),docTitle);
    assert.equal(await author.inputValue(),byline);assert.equal(await affiliation.inputValue(),institution);
    assert.equal(await loc('#sub-theme').inputValue(),chosenTheme);
    assert.equal(await preview.locator('h2').innerText(),headingText);
    await openHeading.click();await section('h2');
    await marked(selector('h2','style'),'sidebar',/侧边线/);
    for(const [field,value] of Object.entries(customH2))assert.equal(await selector('h2',field).inputValue(),value);
    await p.keyboard.press('Escape');
    await preview.locator('img[data-asset-id]').evaluate(img=>img.decode());

    await p.bringToFront();await p.evaluate(()=>SubmissionSource.setSelection(0,3));await action('copy').click();
    try {await p.waitForFunction(()=>document.querySelector('#sub-status').textContent.includes('已复制'),null,{timeout:8000});}
    catch(error){throw Error('复制正文未完成：'+await loc('#sub-status').textContent()+' · '+error.message);}
    const clipboard=await p.evaluate(async()=>{
      const item=(await navigator.clipboard.read()).find(i=>i.types.includes('text/html'));
      if(!item)return null;
      const html=await (await item.getType('text/html')).text();
      const template=document.createElement('template');template.innerHTML=html;
      return {images:[...template.content.querySelectorAll('img')].map(i=>i.getAttribute('src')),text:template.content.textContent,
        privateLayout:/--sub-align-offset|data-source-(start|end)/.test(html),plain:item.types.includes('text/plain')};
    });
    assert.equal(clipboard?.images.length,1);
    assert.ok(clipboard.images.every(x=>x.startsWith('data:image/png;base64,')));assert.ok(clipboard.plain);
    assert.equal(clipboard.privateLayout,false);
    assert.match(clipboard.text,/实验设计/);assert.equal(clipboard.text.split(docTitle).length,2,'full copy contains the title exactly once');
    assert(!clipboard.text.includes(byline)&&!clipboard.text.includes(institution),'editor submission metadata is separate from article text');
    await p.evaluate(()=>{
      const box=document.createElement('div');box.id='clipboard-test-target';box.contentEditable='true';
      document.body.append(box);box.focus();
    });
    await p.keyboard.press(process.platform==='darwin'?'Meta+v':'Control+v');
    const pasted=loc('#clipboard-test-target');
    await pasted.locator('[data-formula] svg').first().waitFor({state:'attached'});
    assert.equal(await pasted.locator('[data-formula] svg').count(),2);
    assert.equal(await pasted.locator('img').count(),1);
    assert.equal(await pasted.locator('img').getAttribute('data-w'),String(await preview.locator('img[data-asset-id]').evaluate(i=>i.naturalWidth)));
    assert.equal(await pasted.locator('[data-formula] svg').first().evaluate(el=>el.querySelectorAll('path').length>0),true);
    assert.equal(await pasted.locator('h1').innerText(),docTitle);
    assert.equal(await pasted.locator('h2').innerText(),headingText);
    assert.equal(await pasted.locator('h2').evaluate(n=>getComputedStyle(n).textAlign),'center');
    assert.ok(!(await pasted.innerText()).includes('图文预览'));
    await pasted.evaluate(el=>el.remove());
    {
      const promise=p.waitForEvent('download');await topPackage.click();const file=await promise;
      assert.equal(file.suggestedFilename(),exportBase+'.zip');
      const zipped=await fs.readFile(await file.path());
      const archive=await JSZip.loadAsync(zipped,{checkCRC32:true});
      const bundle=JSON.parse(await archive.file('manifest.json').async('string'));
      const names=Object.keys(archive.files);
      assert.deepEqual(names.filter(n=>n.endsWith('.md')),['article.md']);
      assert.deepEqual(await archive.file(bundle.assets[0].path).async('nodebuffer'),await fs.readFile(fixture));
      assert.equal(bundle.theme,chosenTheme);
      assert.deepEqual(bundle.headingStyles.h2,{...customH2,size:24,color:'theme'});
      assert.equal(bundle.headingStyles.body.size,18);
      assert.equal(bundle.headingStyles.body.color.toLowerCase(),'#304862');
      assert.equal(bundle.headingStyles.paper.pattern,'grid');
      const markdown=await archive.file('article.md').async('string'),html=await archive.file('article.html').async('string');
      for(const source of [markdown,html]){
        assert.match(source,/实验设计/);assert.ok(!source.includes('src="blob:'));
        assert.ok(source.includes(bundle.assets[0].path));
      }
      assert.ok(markdown.includes('\\begin{aligned}'));assert.ok(markdown.includes(label.trim()));
      assert.ok(html.includes('data-heading-number'));assert.doesNotMatch(html,/--sub-align-offset|data-source-(start|end)/);
      assert.ok(names.some(x=>x.startsWith('formulas/')));
    }
    const printEvent=p.waitForEvent('popup');await action('pdf').click();const print=await printEvent;
    const printButton=print.locator('button[data-print]');
    await print.waitForFunction(()=>{const btn=document.querySelector('button[data-print]');return btn&&!btn.disabled;});
    assert.equal(await print.title(),exportBase);assert.equal(await print.locator('article h1').first().innerText(),docTitle);
    assert.equal(await print.locator('article svg').count()>=2,true);assert.equal(await print.locator('article img').count(),1);
    assert.equal(await print.locator('h2').innerText(),headingText);
    assert.equal(await print.locator('h2').evaluate(n=>n.style.textAlign),'center');
    assert.doesNotMatch(await print.locator('article').innerHTML(),/--sub-align-offset|data-source-(start|end)/);
    assert.notEqual(await print.evaluate(()=>document.documentElement.dataset.printRequested),'true');
    await printButton.click();await print.waitForFunction(()=>document.documentElement.dataset.printRequested==='true');
    assert.equal((await print.pdf({format:'A4'})).subarray(0,4).toString(),'%PDF');await print.close();

    // With popups blocked, Chromium takes an iframe's suggested PDF name from its parent tab.
    const originalPageTitle=await p.title();
    await p.evaluate(()=>{const open=window.open;window.open=()=>{window.open=open;return null;};});
    await action('pdf').click();
    const frame=p.frameLocator('iframe[title="稿件打印预览"]'),framePrint=frame.locator('[data-print]:enabled');
    await framePrint.evaluate(button=>{
      const win=button.ownerDocument.defaultView;
      win.print=()=>{button.dataset.parentTitleAtPrint=win.parent.document.title;};
    });
    assert.equal(await p.title(),originalPageTitle);
    await framePrint.click();
    assert.equal(await framePrint.getAttribute('data-parent-title-at-print'),exportBase);
    await framePrint.evaluate(button=>button.ownerDocument.defaultView.dispatchEvent(new Event('afterprint')));
    assert.equal(await p.title(),originalPageTitle);
    await framePrint.click();await frame.locator('[data-close-print]').click();
    assert.equal(await p.title(),originalPageTitle,'closing the frame without afterprint restores the site title');
    assert(await p.evaluate(()=>document.getElementById('toast')?.isConnected),'closing the print preview preserves the shared notification');

    await p.emulateMedia({media:'print'});
    assert.equal(await loc('.experience-controls').isVisible(),false);
    assert.equal(await loc('.reading-progress').isVisible(),false);
    assert.equal(await preview.isVisible(),true);
    await p.emulateMedia({media:'screen'});

    const zipEvent=p.waitForEvent('download');await topPackage.click();const zip=await zipEvent;
    assert.equal(zip.suggestedFilename(),exportBase+'.zip');
    await p.waitForFunction(()=>document.querySelector('#toast')?.textContent.includes('已开始下载完整投稿包'));
    const zipData=await fs.readFile(await zip.path());
    const contents=await p.evaluate(async b64=>{
      const z=await JSZip.loadAsync(Uint8Array.from(atob(b64),s=>s.charCodeAt(0)));
      const manifest=JSON.parse(await z.file('manifest.json').async('string'));
      const img=await z.file(manifest.assets[0].path).async('base64');
      return {names:Object.keys(z.files),img,html:await z.file('article.html').async('string'),md:await z.file('article.md').async('string')};
    },zipData.toString('base64'));
    assert.equal(contents.img,(await fs.readFile(fixture)).toString('base64'));
    assert.equal(contents.names.filter(n=>n.startsWith('formulas/')).length,2);
    assert.ok(!contents.html.includes('src="blob:') && contents.html.includes('src="media/'));
    assert.ok(contents.md.includes('\\begin{aligned}') && contents.md.includes('media/'));
    await p.evaluate(()=>{
      // A browser policy may disallow system sharing while downloads remain available.
      window.shareAttempts=0;
      Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>false});
      Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{
        window.shareAttempts++;throw new DOMException('Permission denied','NotAllowedError');
      }});
    });
    const edited=original+'\n\n交稿前补充的结论。';
    await source.fill(edited);await ready();
    const shareEvent=p.waitForEvent('download');await sharePackage.click();const shared=await shareEvent;
    assert.equal(shared.suggestedFilename(),zip.suggestedFilename());
    const sharedZip=await JSZip.loadAsync(await fs.readFile(await shared.path()));
    const sharedManifest=JSON.parse(await sharedZip.file('manifest.json').async('string'));
    assert.equal(sharedManifest.bundle,'full');
    assert.deepEqual(Object.keys(sharedZip.files).sort(),contents.names.sort());
    assert.equal(await sharedZip.file(sharedManifest.source).async('string'),edited);
    assert.equal(await sharedZip.file(sharedManifest.assets[0].path).async('base64'),contents.img);
    assert.equal(await p.evaluate(()=>window.shareAttempts),0);
    await galleryOpener.click();await category.selectOption('解读与辨析');
    await p.keyboard.press('Escape');await gallery.waitFor({state:'hidden'});
    await action('new').click();await p.waitForFunction(()=>document.querySelector('#sub-source').value==='');
    assert.equal(await loc('#sub-theme').inputValue(),'iris','every new manuscript starts with 鸢尾手记');
    await galleryOpener.click();
    assert.equal(await gallery.locator('[aria-pressed="true"][data-theme-choice]:visible').getAttribute('data-theme-choice'),'iris');
    await p.keyboard.press('Escape');await gallery.waitFor({state:'hidden'});
    assert.equal(await author.inputValue(),'汐萌');assert.equal(await affiliation.inputValue(),'多模态信息融合');
    await loc('#sub-file').setInputFiles({name:zip.suggestedFilename(),mimeType:'application/zip',buffer:zipData});
    await p.waitForFunction(expected=>document.querySelector('#sub-preview h2')?.innerText===expected,headingText);await ready();
    assert.equal(await source.inputValue(),original);
    assert.equal(await author.inputValue(),byline);assert.equal(await affiliation.inputValue(),institution);
    assert.equal(await loc('#sub-theme').inputValue(),chosenTheme,'complete ZIP restores the chosen preset');
    await openHeading.click();await section('h2');assert.equal(await selector('h2','numbering').inputValue(),'chinese');
    await loc('#sub-reset-current-style').click();await marked(selector('h2','style'),'theme',/跟随主题/,'下划线');
    await section('body');await marked(selector('body','size'),'18',/18/);
    await loc('#sub-reset-heading-styles').click();assert.equal(await selector('h2','numbering').inputValue(),'theme');
    await marked(selector('body','size'),'theme',/跟随主题/,'16 px');
    await p.keyboard.press('Escape');await ready();assert.equal(await preview.locator('h2').innerText(),presetHeading);
    const legacy=await JSZip.loadAsync(zipData);
    const oldManifest=JSON.parse(await legacy.file('manifest.json').async('string'));
    assert.equal(oldManifest.author,byline);assert.equal(oldManifest.affiliation,institution);
    oldManifest.author='旧版单独填写的署名';
    delete oldManifest.affiliation;
    delete oldManifest.headingStyles;
    legacy.file('manifest.json',JSON.stringify(oldManifest));
    const legacyData=await legacy.generateAsync({type:'nodebuffer'});
    await loc('#sub-file').setInputFiles({name:zip.suggestedFilename(),mimeType:'application/zip',buffer:legacyData});
    await p.waitForFunction(()=>document.querySelector('#sub-author').value==='旧版单独填写的署名');
    await ready();assert.equal(await title.inputValue(),docTitle);assert.equal(await source.inputValue(),original);
    assert.equal(await affiliation.inputValue(),'');await topPackage.click();
    assert(await affiliation.evaluate(el=>el===document.activeElement));
    await affiliation.fill(institution);await ready();
    assert.equal(await preview.locator('img[data-asset-id]').count(),1);
    assert.ok(!(await preview.innerText()).includes(oldManifest.author));

    // WeChat supplies text/html on copy. The stripped workspace shell must never enter the manuscript.
    await p.bringToFront();
    await p.evaluate(async()=>{
      const vector='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="#285"/></svg>');
      const html='<section><p>网页外围</p><section id="js_content"><h2>公众号来稿</h2><p style="color:rgb(24, 66, 108)">格式<strong>保留</strong></p><p>\\(a+b\\)</p><img data-src="https://mmbiz.qpic.cn/qa/example.png" alt="远程插图"><img alt="内嵌矢量图" src="'+vector+'"></section></section>';
      await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([html],{type:'text/html'}),'text/plain':new Blob(['公众号来稿'],{type:'text/plain'})})]);
      SubmissionSource.setSelection(0,document.querySelector('#sub-source').value.length);
    });
    await p.keyboard.press(process.platform==='darwin'?'Meta+v':'Control+v');
    await p.waitForFunction(()=>document.querySelector('#sub-preview h2')?.textContent==='公众号来稿');
    assert.equal(await loc('[data-source-mode="html"]').getAttribute('aria-pressed'),'true');
    assert.ok(!(await preview.innerText()).includes('网页外围'));assert.equal(await preview.locator('strong').innerText(),'保留');
    assert.equal(await preview.locator('img[alt="远程插图"]').getAttribute('src'),'https://mmbiz.qpic.cn/qa/example.png');
    assert.equal(await preview.locator('[data-formula="a+b"]').count(),1);
    assert.ok((await preview.locator('img[alt="内嵌矢量图"]').getAttribute('src')).startsWith('data:image/png;base64,'));
    await loc('[data-source-mode="markdown"]').click();await ready();assert.match(await source.inputValue(),/## 公众号来稿/);
    assert.match(await source.inputValue(),/\$a\+b\$/);await loc('[data-source-mode="html"]').click();await ready();
    assert.ok((await source.inputValue()).includes('id="js_content"'));

    // Standalone HTML from this editor also reopens with its controls matching the manuscript.
    await loc('#sub-file').setInputFiles({name:'article.html',mimeType:'text/html',buffer:Buffer.from(contents.html)});
    await p.waitForFunction(expected=>document.querySelector('#sub-preview h2')?.innerText===expected,headingText);await ready();
    assert.equal(await loc('#sub-theme').inputValue(),chosenTheme);
    await openHeading.click();await section('paper');assert.equal(await selector('paper','pattern').inputValue(),'grid');
    await section('body');assert.equal(await selector('body','size').inputValue(),'18');await p.keyboard.press('Escape');

    const oldHtml='<main><article><section data-submission-meta><h1>旧 HTML 标题</h1><p>独立旧署名</p></section><section data-submission-body><p>论文作者写在正文中</p></section></article></main>';
    await loc('#sub-file').setInputFiles({name:'article.html',mimeType:'text/html',buffer:Buffer.from(oldHtml)});
    await p.waitForFunction(()=>document.querySelector('#sub-preview h1')?.textContent==='旧 HTML 标题');await ready();
    assert.ok(!(await preview.innerText()).includes('独立旧署名'));assert.ok((await preview.innerText()).includes('论文作者写在正文中'));

    for(const width of [320,390,768,1366]){
      await p.setViewportSize({width,height:830});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'no horizontal overflow at '+width);
      const toggle=loc('[data-editor-pane="preview"]');
      if(await toggle.isVisible()){await toggle.click();assert.ok(await preview.isVisible());await loc('[data-editor-pane="edit"]').click();assert.ok(await source.isVisible());}
    }
    await checkWechatReplacement(p);
    await require('./test_submission_local_images.cjs')(p);
    assert.deepEqual(errors,[]);
    await ctx.close();
    await testSubmissionView(browser,base);
    await require('./test_submission_edit_races.cjs')(browser,base);
    await require('./test_submission_marks.cjs')(browser,base);
    await require('./test_submission_plaintext.cjs')(browser,base);
    await require('./test_submission_gallery_scroll.cjs')(browser,base);
    await require('./test_submission_fonts.cjs')(browser,base);
    console.log('PASS: article rendering and import, clipboard images, PDF/HTML/Markdown/ZIP, original attachments, saved drafts, responsive layout and page-only assets.');
  } finally { await browser.close(); }
}

(async()=>{
  let local;try{
    if(!process.env.BASE_URL)local=await serve();
    const base=(process.env.BASE_URL||local.url).replace(/\/?$/,'/');
    await check(base);
  } finally { if(local)await new Promise(resolve=>local.server.close(resolve)); }
})().catch(error=>{
  console.error(error);
  if(process.env.GITHUB_ACTIONS){
    const message=String(error.stack||error).replaceAll('%','%25').replaceAll('\r','%0D').replaceAll('\n','%0A');
    console.error('::error title=Manuscript browser regression::'+message);
  }
  process.exitCode=1;
});

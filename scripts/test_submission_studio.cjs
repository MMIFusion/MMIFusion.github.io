// Integration coverage for template discovery, phone proofs, plain text checks and autosave.
// Run after scripts/build.py. Only the loopback site is used.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const serve=require('./browser_test_server.cjs');
const {sourceField}=require('./submission_test_source.cjs');
const JSZip=require('../assets/submission-export-vendor/jszip-3.10.1.min.js');

async function checkPhoneWidths(page,sample){
  // Render without changing the live draft. Use a second copy of the phone
  // sheet so that the UI's outline, selection and dimensions remain intact.
  const report=await page.evaluate(async sample=>{
    const original=document.querySelector('#sub-proof-sheet'),sheet=original.cloneNode(false);
    sheet.removeAttribute('id');sheet.inert=true;sheet.style.zoom=1;
    original.after(sheet);
    const formula=sample.slice(sample.indexOf('$$'),sample.lastIndexOf('$$')+2);
    const source=['## 新的特征交互和跨模态一致性学习','',
      '**标题**：AnImageFusionDatasetWithAnUnbrokenIdentifier0123456789 | 红外与可见光图像融合',
      '**发表**：Conference','**作者**：作者','**单位**：学校',
      '**代码链接**：','https://example.org/paper/long-identifier-for-the-supplement-of-a-long-paper',
      '', '### 配准与融合两个任务共享跨模态表示','',
      '保留**重点。**也支持行内公式 $x$ 和 [附件](https://example.org/supplement)。','',
      '> 对照互补的特征。','','1. 对齐','2. 融合','',
      '| 指标 | 基准 A | 当前 B | Δ (B − A) |','| --- | ---: | ---: | ---: |','| MS-SSIM | 0.7631 | 0.8580 | +0.0949 |',
      '',formula].join('\n');
    const issues=[];
    try{
      for(const {value:theme} of document.querySelector('#sub-theme').options){
        const {element}=await SubmissionRender.render({mode:'markdown',theme,source,title:'多模态融合 ｜ ComparativeExperimentsUsingTwoOrThreeVisualSensors'});
        sheet.replaceChildren(element);
        if(element.querySelectorAll('[data-formula] svg').length!==2||element.querySelectorAll('a').length!==2||
            element.querySelectorAll('table th').length!==4||element.querySelector('[data-invalid-formula]'))issues.push({theme,problem:'content'});
        for(const width of [320,375,430]){
          sheet.style.width=width+'px';
          const nodes=[element,...element.querySelectorAll('p,th,td,table,h1,h2,h3,ol,pre,figure,blockquote')];
          for(const node of nodes)if(node.scrollWidth>node.clientWidth+2)issues.push({theme,width,node:node.tagName});
        }
      }
    }finally{sheet.remove();}
    return issues;
  },sample);
  assert.deepEqual(report,[]);
  console.log('PASS: all templates at 320, 375 and 430px with long titles, URLs, formulas and a four-column comparison.');
}

async function studio(browser,base,width) {
  const mobile=width<=760;
  const context=await browser.newContext({viewport:{width,height:858},isMobile:mobile,hasTouch:mobile,
    locale:'zh-CN',timezoneId:'America/Los_Angeles',reducedMotion:'reduce',acceptDownloads:true});
  const p=await context.newPage(),loc=s=>p.locator(s),field=sourceField(p),errors=[];
  const click=s=>loc(s).first().click();
  const ready=()=>p.waitForFunction(()=>document.querySelector('#sub-preview')?.getAttribute('aria-busy')==='false' &&
    !document.querySelector('#sub-proof-open').disabled);
  const stored=()=>p.waitForFunction(()=>document.querySelector('#sub-draft-state').textContent==='已保存到本机');
  const preview=async()=>{if(mobile)await click('[data-editor-pane=preview]');};
  const editor=async()=>{if(mobile)await click('[data-editor-pane=edit]');};
  const close=async selector=>{await p.keyboard.press('Escape');await loc(selector).waitFor({state:'hidden'});};
  const download=async selector=>{
    const request=p.waitForEvent('download');await click(selector);const file=await request;
    return fs.readFile(await file.path());
  };
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(8000);
  p.on('dialog',dlg=>dlg.dismiss());
  const detector='https://matrix.tencent.com/ai-detect/',external=[];
  const skillUrl='https://github.com/blader/humanizer/blob/main/SKILL.md';
  // Intercept the popup's very first request, even with noopener. Never send
  // the test manuscript, browser metadata or a request to a real detector.
  await context.route('https://**/*',route=>{
    const req=route.request();
    if(req.url()!==skillUrl && !req.url().startsWith('https://matrix.tencent.com/'))return route.abort();
    external.push([req.url(),req.method(),req.postData(),req.headers().referer]);
    return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Local fixture</title>'});
  });
  await p.addInitScript(()=>{
    Object.defineProperty(navigator.clipboard,'writeText',{value:async text=>{
      if(window.blockCopy)throw Error('Clipboard denied');
      window.testPlainText=text;
    }});
    Object.defineProperty(navigator.clipboard,'write',{value:async entries=>{
      window.testCopiedHTML=await(await entries[0].getType('text/html')).text();
    }});
  });
  try{
    await p.goto(base+'submission.html');await ready();await preview();
    const sample=await field.inputValue();
    assert.equal(await loc('#sub-vault,#sub-vault-open').count(),0);
    assert.equal(await loc('#sub-edit-pane .sub-ai-link').getAttribute('href'),detector);
    assert.equal(await loc('#sub-proof-open').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(241, 236, 252)');
    await click('[data-sub-action=text]');
    const expected=await p.evaluate(()=>window.testPlainText);
    assert.ok(expected.includes('核心创新') && expected.includes('Humanizer Skill'));
    assert.ok(expected.includes('人工特征大于 80% 方可投稿。') && !expected.includes(skillUrl));
    await p.evaluate(()=>{window.testPlainText='';});
    await click('#sub-proof-open');
    assert.equal(await loc('#sub-proof-issues button').count(),4,'example and three image placeholders');
    assert.equal(await loc('#sub-proof-toc button').count(),9);
    assert.equal(await loc('#sub-proof-sheet [data-formula] svg').count(),4);
    assert.equal(await loc('#sub-proof-sheet [style*="--sub-align-offset"]').count(),0);
    if(mobile)await click('[data-review=audit]');
    const check=loc('#sub-proof-ai');
    assert.ok(await check.isEnabled());
    assert.ok(await loc('.sub-check-ai').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.equal(await loc('.sub-check-ai p').first().textContent(),await loc('#sub-ai-note').textContent());
    const skill=loc('.sub-check-ai').getByRole('link',{name:'Humanizer Skill',exact:true});
    assert.equal(await skill.getAttribute('href'),skillUrl);
    assert.deepEqual(external,[]);
    const [skillPage]=await Promise.all([context.waitForEvent('page'),skill.click()]);
    await skillPage.waitForURL(skillUrl);
    assert.equal(await skillPage.evaluate(()=>window.opener),null);
    await skillPage.close();
    assert.deepEqual(external.splice(0),[[skillUrl,'GET',null,undefined]]);
    assert.equal(await p.evaluate(()=>window.testPlainText),'');
    const [popup]=await Promise.all([context.waitForEvent('page'),check.click()]);
    await popup.waitForURL(detector);
    assert.equal(await popup.evaluate(()=>window.opener),null);
    await popup.close();
    assert.deepEqual(external,[[detector,'GET',null,undefined]]);
    assert.equal(await p.evaluate(()=>window.testPlainText),expected);
    assert.match(await loc('#sub-proof-ai-status').textContent(),/已复制纯文本/);
    assert.equal(await loc('#sub-proof-ai-link').getAttribute('href'),detector);
    assert.equal(await field.inputValue(),sample);
    if(mobile)await click('[data-review=read]');
    if(!mobile)await checkPhoneWidths(p,sample);
    for(const size of [320,430,375]){
      await click('[data-preview-width="'+size+'"]');
      assert.equal(await loc('#sub-proof-sheet').evaluate(n=>n.offsetWidth),size);
      assert.ok(await loc('#sub-proof .sub-proof-canvas').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
    }
    if(mobile)await click('[data-review=toc]');
    await click('#sub-proof-toc button:nth-child(5)');
    assert.ok(await loc('#sub-proof-sheet [data-review-target]').isVisible());
    await click('#sub-proof-edit');
    await p.waitForFunction(()=>document.querySelector('#sub-source').value.slice(SubmissionSource.selection().start,SubmissionSource.selection().end).includes('主要方法'));
    assert.equal(await field.inputValue(),sample);
    if(!mobile){
      const position=await p.evaluate(()=>{
        const source=SubmissionSource.getValue(),line=source.slice(0,SubmissionSource.selection().start).split('\n').length-1;
        return [SubmissionSource.lineTop(line),document.querySelector('.sub-panel-bar').getBoundingClientRect().bottom,innerHeight];
      });
      assert.ok(position[0]>=position[1]-2&&position[0]<position[2],JSON.stringify(position));
    }
    await preview();
    await click('#sub-open-gallery');
    await loc('#sub-gallery[open]').waitFor();
    assert.equal(await loc('#sub-theme option').count(),96);
    assert.equal(await loc('#sub-gallery-body > h3').first().textContent(),'汐萌DIY');
    assert.equal(await loc('#sub-gallery-category option').nth(1).textContent(),'汐萌DIY');
    const find=loc('#sub-gallery-search');
    await find.fill('汐萌DIY');
    assert.deepEqual(await loc('[data-theme-choice]:visible').allTextContents(),['汐萌·蓝','汐萌·黄']);
    await find.fill('蓝色 图表');assert.ok(await loc('.sub-gallery-card:visible').count()>=1);
    await find.fill('不存在的模板');assert.ok(await loc('#sub-gallery-empty').isVisible());
    await click('#sub-gallery-reset');
    await find.fill('光谱对照');assert.equal(await loc('.sub-gallery-card:visible').count(),1);
    await click('[data-star-theme=spectrum]');await click('#sub-gallery-stars');await find.fill('');
    assert.equal(await loc('.sub-gallery-card:visible').count(),1);
    assert.equal(await loc('#sub-theme').inputValue(),'iris');
    await click('[data-try-theme=spectrum]');await loc('#sub-proof article').waitFor();
    assert.match(await loc('#sub-proof h2[data-heading-layout]').first().textContent(),/^01/);
    assert.equal(await loc('#sub-theme').inputValue(),'iris');
    await close('#sub-proof');assert.ok(await loc('#sub-gallery').isVisible());
    assert.equal(await loc('#sub-theme').inputValue(),'iris','canceling a trial leaves the preset alone');
    await click('[data-try-theme=spectrum]');await click('#sub-proof-apply');await ready();
    assert.equal(await loc('#sub-theme').inputValue(),'spectrum');assert.equal(await field.inputValue(),sample);
    await click('#sub-open-heading-styles');
    assert.deepEqual(await loc('.sub-style-tabs button').allTextContents(),['标题','正文','图文','引导','分割','背景','问答']);
    for(const [key,choice] of [['image','album'],['quote','ticket'],['divider','points'],['paper','wash'],['qa','bubble'],['h2','bookend'],['body','lecture']]){
      if(key==='h2')await click('#sub-tab-title');
      await click('#sub-tab-'+key);
      const piece='#sub-settings-'+key+' [data-piece="'+choice+'"]';
      await click(piece);
      assert.equal(await loc(piece).getAttribute('aria-pressed'),'true',key);
      if(key==='image')await p.waitForFunction(()=>{const img=document.querySelector('#sub-style-sample img');return img?.naturalWidth && img.getBoundingClientRect().width>120;});
    }
    await ready();
    const mixed=await loc('#sub-preview article').evaluate(el=>JSON.parse(el.dataset.submissionLayout).headingStyles);
    assert.equal(mixed.h2.style,'bookend');assert.equal(mixed.body.leading,'2.1');
    assert.equal(mixed.paper.pattern,'wash');assert.equal(mixed.image.look,'album');
    assert.equal(mixed.qa.look,'bubble');assert.equal(mixed.divider.look,'points');assert.equal(mixed.quote.look,'ticket');
    for(const [group,key,look] of [['body','emphasis','wash'],['body','code','night'],['image','caption','ticket'],['image','table','three-lines']]){
      await click('#sub-tab-'+group);await click('#sub-tab-'+key);
      await click('#sub-settings-'+key+' [data-piece="'+look+'"]');
      await ready();
      assert.equal(await loc('#sub-preview article').evaluate((el,k)=>JSON.parse(el.dataset.submissionLayout).headingStyles[k]?.look,key),look);
    }
    await click('#sub-piece-preview');
    await loc('#sub-proof-sheet article').waitFor({state:'attached'});
    assert.ok(await loc('#sub-proof-apply').isHidden());
    assert.match(await loc('#sub-proof-sheet article').textContent(),/多模态信息融合/);
    await close('#sub-proof');
    assert.ok(await loc('#sub-settings-table').isVisible());
    await click('#sub-tab-body');await click('#sub-level-body');
    await click('#sub-reset-heading-styles');await ready();
    assert.equal(await field.inputValue(),sample);
    const color=loc('#sub-color-code'),swatches=loc('#sub-color-rack button');
    const before=await loc('[data-color-for=body]').inputValue();
    const families=loc('#sub-color-family');
    const {paletteLibrary,palettes}=require('../data/community.json');
    assert.equal(await families.locator('option').count(),paletteLibrary.families.length+1);
    await families.selectOption('鸢尾紫');
    await loc('#sub-color-set').selectOption({label:'组会 · 多组对比'});
    const iris=palettes.find(s=>s.family==='鸢尾紫'&&s.style==='多组对比');
    assert.deepEqual(await swatches.evaluateAll(ns=>ns.map(n=>n.value)),iris.colors);
    assert.equal(await loc('[data-color-for=body]').inputValue(),before,'browsing another family never changes manuscript ink');
    await families.selectOption('');
    assert.equal(await swatches.count(),5);
    await loc('#sub-color-set').selectOption('green-1');
    assert.equal(await loc('[data-color-for=body]').inputValue(),before);
    await color.fill('rgb(256,0,0)');await click('#sub-color-form button');
    assert.equal(await color.getAttribute('aria-invalid'),'true');
    assert.equal(await loc('[data-color-for=body]').inputValue(),before);
    const colors=['#fff, #AC1, #FFFDD1, #6D2544, #F8EE75','#786278, #00C, #677, #000, #A088ED','#496742, #e23, #DCF, #FFAABB, #55CCDD'];
    await color.evaluate((input,text)=>{
      const clipboardData=new DataTransfer();clipboardData.setData('text/plain',text);
      input.dispatchEvent(new ClipboardEvent('paste',{clipboardData,cancelable:true,bubbles:true}));
    },colors.join('\n'));
    await click('#sub-color-form button');assert.equal(await swatches.count(),15);
    assert.equal(await loc('[data-color-for=body]').inputValue(),before,'loading a palette does not recolor the article');
    await swatches.first().click();
    await loc('#sub-color-fix').waitFor();
    assert.match(await loc('#sub-color-ratio').textContent(),/1\.00∶1/);
    await click('#sub-color-fix');await loc('#sub-color-fix').waitFor({state:'hidden'});
    assert.notEqual(await loc('[data-color-for=body]').inputValue(),'#ffffff');
    for(const [value,expected] of [['100, 125, 210','#647dd2'],['rgb(55 66 77)','#37424d'],['RGB(32，55，71)','#203747']]){
      await color.fill(value);await color.press('Enter');
      assert.equal(await loc('[data-color-for=body]').inputValue(),expected);
    }
    await color.fill('255,255,999');await color.press('Enter');
    assert.equal(await color.getAttribute('aria-invalid'),'true');
    assert.equal(await loc('[data-color-for=body]').inputValue(),'#203747');
    await color.fill('');
    await click('#sub-tab-title');await click('#sub-tab-h2');
    assert.equal(await swatches.count(),15);
    await swatches.nth(3).click();assert.equal(await loc('[data-color-for=h2]').inputValue(),'#6d2544');
    await click('#sub-tab-body');
    assert.equal(await loc('[data-color-for=body]').inputValue(),'#203747');
    for(const [prop,v] of Object.entries({gap:'18',leading:'2',align:'left',tracking:'0.05',indent:'2'}))
      await loc('#sub-setting-body-'+prop).selectOption(v);
    await click('#sub-workspace-saved');
    await loc('#sub-style-name').fill('我的论文版式');await click('#sub-style-save-form button');
    const styleText=(await download('#sub-style-records .sub-saved-actions button:nth-child(2)')).toString();
    const style=JSON.parse(styleText);
    assert.deepEqual(Object.keys(style).sort(),['format','headingStyles','name','theme','version']);
    assert.equal(style.headingStyles.body.tracking,'0.05');
    assert.equal(style.headingStyles.h2.color,'#6d2544');
    assert.equal(style.headingStyles.body.color,'#203747');
    assert.doesNotMatch(styleText,/#55CCDD/i,'unused swatches should not be exported');
    assert.doesNotMatch(styleText,/汐萌|MMIFusion_|插入模型图|data:image/);
    await loc('#sub-style-import').setInputFiles({name:'broken.json',mimeType:'application/json',buffer:Buffer.from('{}')});
    await p.waitForFunction(()=>document.querySelector('#sub-style-status').textContent.includes('JSON'));
    assert.equal(await loc('#sub-style-records .sub-saved-row').count(),1);
    await loc('#sub-style-import').setInputFiles({name:'paper.json',mimeType:'application/json',buffer:Buffer.from(styleText)});
    await p.waitForFunction(()=>document.querySelectorAll('#sub-style-records .sub-saved-row').length===2);
    await close('#sub-gallery');await ready();await stored();
    await p.reload();await ready();await preview();
    await click('#sub-open-gallery');
    await click('#sub-gallery-stars');
    assert.equal(await loc('.sub-gallery-card:visible').count(),1);
    await click('#sub-gallery-locate');
    assert.ok(await loc('[data-theme-choice=spectrum]').evaluate(n=>{
      const y=n.getBoundingClientRect().top;
      return y>=document.querySelector('.sub-gallery-tools').getBoundingClientRect().bottom-1 &&
        y<document.querySelector('#sub-gallery-body').getBoundingClientRect().bottom;
    }));
    await click('#sub-workspace-settings');await click('#sub-reset-heading-styles');
    await click('#sub-workspace-saved');await click('#sub-style-records .sub-saved-actions button');
    await ready();await close('#sub-gallery');
    assert.equal(await loc('#sub-setting-body-leading').inputValue(),'2');
    await editor();
    await loc('#sub-title').fill('实测稿件');await loc('#sub-author').fill('测试作者');
    const original='## 研究设计\n\n**标题**：A\n**发表**：B\n**作者**：C\n**单位**：D\n\n**代码链接**：\n\nhttps://github.com/MMIFusion\n\n正文内容\n\n> 引用内容';
    await field.fill(original);await ready();
    const rows=await loc('#sub-preview [data-submission-body] p').evaluateAll(nodes=>nodes.map(n=>({
      text:n.textContent,indent:n.style.textIndent,height:n.style.lineHeight,gap:n.style.marginBottom,
      align:n.style.textAlign,tracking:n.style.letterSpacing
    })));
    const body=rows.find(r=>r.text==='正文内容');
    assert.deepEqual(body,{text:'正文内容',indent:'2em',height:'2',gap:'18px',align:'left',tracking:'0.05em'});
    const fields=rows.filter(r=>r.text.startsWith('标题')||r.text.startsWith('https')||r.text.startsWith('代码'));
    assert.ok(fields.length>=3&&fields.every(r=>parseFloat(r.indent)===0));
    assert.notEqual(rows.find(r=>r.text==='引用内容').height,'2');
    await preview();await click('[data-sub-action=copy]');await p.waitForFunction(()=>!!window.testCopiedHTML);
    const copied=await p.evaluate(()=>{
      const temp=document.createElement('template');temp.innerHTML=window.testCopiedHTML;
      return [...temp.content.querySelectorAll('p')].map(n=>[n.textContent,n.style.textIndent,n.style.lineHeight]);
    });
    for(const title of ['标题：A','发表：B','作者：C','单位：D','代码链接：','https://github.com/MMIFusion']){
      const row=copied.find(x=>x[0]===title);
      assert.ok(row && parseFloat(row[1])===0,'left alignment of '+title+' '+JSON.stringify(copied));
    }
    assert.equal(copied.find(r=>r[0]==='正文内容')[2],'2');
    await editor();await p.evaluate(()=>{const start=SubmissionSource.getValue().indexOf('正文内容');SubmissionSource.setSelection(start,start+4);});
    await click('[data-source-insert=link]');assert.equal(await loc('#sub-link-label').inputValue(),'正文内容');
    await loc('#sub-link-url').fill('无效地址');await click('#sub-link-form button');
    assert.ok(await loc('#sub-link-dialog').isVisible());assert.equal(await field.inputValue(),original);
    const dest='https://example.org/abc_(test)?p=2&x=1';
    await loc('#sub-link-url').fill(dest);await click('#sub-link-form button');await ready();
    assert.equal(await loc('#sub-preview a').count(),2);
    assert.equal(await loc('#sub-preview a').filter({hasText:'正文内容'}).getAttribute('href'),dest);
    assert.equal(await loc('#sub-preview a').filter({hasText:'github.com'}).getAttribute('href'),'https://github.com/MMIFusion');
    await p.evaluate(()=>SubmissionSource.setSelection(SubmissionSource.getValue().length));
    await loc('#sub-images').setInputFiles(path.join(__dirname,'../assets/favicon.png'));
    await p.waitForFunction(()=>document.querySelector('#sub-preview img[data-asset-id]')?.naturalWidth>0);await ready();
    const draft=await field.inputValue();
    await stored();
    await click('[data-sub-action=new]');assert.equal(await field.inputValue(),draft,'declining replacement preserves the manuscript');
    await p.reload();await ready();
    await p.waitForFunction(()=>document.querySelector('#sub-preview img[data-asset-id]')?.naturalWidth>0);
    assert.equal(await field.inputValue(),draft);assert.equal(await loc('#sub-setting-body-gap').inputValue(),'18');
    const zip=await JSZip.loadAsync(await download('[data-sub-action=zip]'));
    const manifest=JSON.parse(await zip.file('manifest.json').async('string'));
    assert.equal(manifest.assets.length,1);assert.equal(manifest.theme,'spectrum');assert.equal(manifest.headingStyles.body.indent,'2');
    assert.equal(await zip.file(manifest.source).async('string'),draft);
    assert.deepEqual(await zip.file(manifest.assets[0].path).async('nodebuffer'),await fs.readFile(path.join(__dirname,'../assets/favicon.png')));
    await field.fill('## 第二篇\n\n![不存在的图](missing.png)\n\n**（插入实验图）**\n\n[示例](https://example.org)');await ready();
    await preview();await click('#sub-proof-open');
    if(mobile)await click('[data-review=audit]');
    const messages=await loc('#sub-proof-issues').textContent();
    for(const msg of ['图片待补充','替换占位文字','示例网址','素材未在正文使用'])assert.ok(messages.includes(msg),msg);
    await p.evaluate(()=>{window.blockCopy=true;document.execCommand=()=>false;});
    await click('#sub-proof-ai');
    const manual=p.getByRole('dialog',{name:'手动复制为纯文本'});await manual.waitFor();
    assert.match(await manual.getByRole('textbox').inputValue(),/第二篇/);
    await manual.getByRole('button',{name:'关闭'}).click();
    assert.match(await loc('#sub-proof-ai-status').textContent(),/手动复制/);
    assert.ok(await loc('#sub-proof-ai-link').isVisible());
    assert.equal(external.length,1,'denied clipboard must not lead to pasting stale content');
    await close('#sub-proof');
    assert.match(await field.inputValue(),/第二篇/);
    assert.deepEqual(errors,[]);
    console.log('PASS '+width+'px: trials, outline, proof and AI copy (blocked + success), style import/export, links and autosave with PNG and ZIP.');
  }finally{await context.close();}
}
async function reviewEdges(browser,base,width){
  const mobile=width<=760;
  const context=await browser.newContext({viewport:{width,height:844},isMobile:mobile,hasTouch:mobile,
    locale:'zh-CN',reducedMotion:'reduce'});
  const page=await context.newPage(),loc=s=>page.locator(s),field=sourceField(page),errors=[];
  const click=s=>loc(s).first().click();
  const settle=async()=>{
    await page.waitForFunction(()=>document.querySelector('#sub-preview')?.getAttribute('aria-busy')==='false' &&
      !document.querySelector('#sub-proof-open').disabled);
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
  };
  const preview=async()=>{if(mobile)await click('[data-editor-pane=preview]');};
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8000);
  await page.route('https://**/*',route=>route.abort());
  await page.addInitScript(()=>{
    for(const key of ['localStorage','indexedDB'])Object.defineProperty(window,key,{
      get(){throw new DOMException('Storage is disabled','SecurityError');}
    });
  });
  try{
    await page.goto(base+'submission.html');await settle();
    assert.match(await loc('#sub-draft-state').textContent(),/不可用/);
    assert.equal(await loc('#sub-vault-open').count(),0);
    await preview();await click('#sub-open-gallery');
    await click('[data-star-theme=spectrum]');await click('#sub-gallery-stars');
    assert.equal(await loc('.sub-gallery-card:visible').count(),1);
    await click('#sub-workspace-saved');await loc('#sub-style-name').fill('本页临时样式');
    await click('#sub-style-save-form button');
    assert.match(await loc('#sub-style-status').textContent(),/当前页面/);
    await page.keyboard.press('Escape');
    if(mobile)await click('[data-editor-pane=edit]');
    if(await loc('#sub-tools-more').isVisible()){
      await click('#sub-tools-more');
      await loc('#sub-tools-more[data-return]').waitFor();
      await click('#sub-tools-more');
      await page.waitForFunction(()=>document.querySelector('#sub-tool-strip').scrollLeft<1);
      const strip=loc('#sub-tool-strip');
      await strip.focus();
      const buttons=strip.locator('button:visible');
      const count=await buttons.count();
      for(let i=0;i<count;i++){
        await page.keyboard.press('Tab');
        assert.ok(await buttons.nth(i).evaluate(n=>{
          const box=n.closest('#sub-tool-strip').getBoundingClientRect(),r=n.getBoundingClientRect();
          return n===document.activeElement && r.left>=box.left-1 && r.right<=box.right+1;
        }),'工具栏当前按钮应完整可见');
      }
    }
    const article=Array.from({length:65},(_,i)=>'## 实验记录 第 '+(i+1)+' 章\n\n'+'比较两组互补特征。'.repeat(20)).join('\n\n');
    await field.fill(article);await settle();
    async function chapter(index,expected){
      await preview();await click('#sub-proof-open');
      if(mobile)await click('[data-review=toc]');
      await click('#sub-proof-toc button:nth-child('+index+')');
      if(!expected){
        assert.equal(await loc('#sub-proof-edit').isVisible(),false);
        assert.ok(await loc('#sub-proof-sheet [data-review-target]').isVisible());
        await page.keyboard.press('Escape');return;
      }
      await click('#sub-proof-edit');
      await page.waitForFunction(match=>{
        const range=SubmissionSource.selection();return SubmissionSource.getValue().slice(range.start,range.end)===match;
      },expected);
      await settle();
      const pos=await page.evaluate(()=>{
        const bar=document.querySelector('#sub-edit-pane .sub-panel-bar').getBoundingClientRect().bottom;
        if(SubmissionSource.active()){
          const box=document.querySelector('.CodeMirror-selected')?.getBoundingClientRect();
          return {top:box?.top,bar,bottom:innerHeight};
        }
        const original=document.querySelector('#sub-source'),twin=original.cloneNode(false);
        twin.removeAttribute('id');twin.classList.add('sub-source-measure');
        const style=getComputedStyle(original);twin.style.width=style.width;
        twin.value=original.value.slice(0,original.selectionStart)+'x';original.parentElement.append(twin);
        const top=original.getBoundingClientRect().top+twin.scrollHeight-parseFloat(style.paddingBottom)-parseFloat(style.lineHeight);
        twin.remove();return {top,bar,bottom:innerHeight};
      });
      assert.ok(pos.top>=pos.bar-2&&pos.top<pos.bottom-18,JSON.stringify(pos));
    }
    await chapter(56,'## 实验记录 第 56 章');
    await chapter(1,'## 实验记录 第 1 章');
    if(!mobile){await click('#sub-scroll-mode');await chapter(44,'## 实验记录 第 44 章');await click('#sub-scroll-mode');}
    assert.equal(await field.inputValue(),article);
    const testLink=async(text,raw,start,length,label,url,emphasis=false)=>{
      await field.fill(raw);await settle();
      await page.evaluate(([a,b])=>SubmissionSource.setSelection(a,b),[start,start+length]);
      await click('[data-source-insert=link]');
      assert.equal(await loc('#sub-link-label').inputValue(),label);
      if(await loc('#sub-link-url').inputValue())assert.equal(await loc('#sub-link-url').inputValue(),url);
      else await loc('#sub-link-url').fill(url);
      await click('#sub-link-form button');await loc('#sub-link-dialog').waitFor({state:'hidden'});await settle();
      assert.equal(await loc('#sub-preview a').getAttribute('href'),url);
      assert.equal(await loc('#sub-preview a').textContent(),text);
      if(emphasis)assert.equal(await loc('#sub-preview a strong').textContent(),'重点');
    };
    const url='https://example.org/p?a=1&b=2';
    await testLink(url,url,0,url.length,'',url);
    await testLink('重点说明','**重点**说明',0,8,'重点说明',url,true);
    await click('[data-source-mode=html]');await settle();
    const raw=url.replace('&','&amp;');
    await testLink(url,'<p>'+raw+'</p>',3,raw.length,'',url);
    await testLink('A & B','<p>A &amp; B</p>',3,9,'A & B',url);
    // A minified document has one source line. Selecting this heading must
    // reveal its actual character offset, without aligning HTML paragraphs.
    const html='<h2>重复标题</h2>'+'<p>实际排版与源代码的行数往往不同。</p>'.repeat(130)+'<h2>只出现一次</h2><h2>重复标题</h2>';
    await field.fill(html);await settle();await chapter(2,'只出现一次');
    await chapter(3,null);
    assert.equal(await field.inputValue(),html);
    assert.equal(await loc('#sub-preview [style*="--sub-align-offset"]').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS '+width+'px: long draft and one-line HTML targets, duplicate headings, escaped labels, toolbar overflow and disabled storage.');
  }finally{await context.close();}
}
async function checkReadingPosition(browser,base){
  const page=await browser.newPage({viewport:{width:667,height:320},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  try{
    await page.goto(base+'submission.html');
    await page.waitForFunction(()=>!document.querySelector('[data-sub-action=copy]').disabled);
    for(const pane of ['edit','preview']){
      await page.locator('[data-editor-pane='+pane+']').tap();
      await page.locator('.sub-panes').evaluate(n=>scrollBy({top:n.getBoundingClientRect().top+90,behavior:'instant'}));
      await page.waitForFunction(()=>{
        const nav=document.querySelector('.navigation-surface').getBoundingClientRect();
        const tabs=document.querySelector('.sub-mobile-switch').getBoundingClientRect();
        const tools=[...document.querySelectorAll('.sub-panel-bar')].find(n=>n.offsetHeight).getBoundingClientRect();
        return Math.abs(nav.bottom-tabs.top)<1 && Math.abs(tabs.bottom-tools.top)<1 && innerHeight-tools.bottom>=80;
      },null,{timeout:4000});
    }
    // 真实的富文本源码可能比排版后的正文长几倍，不能沿用切换前的滚动像素。
    const html=Array.from({length:50},(_,i)=>
      '<section style="padding:4px"><h2 style="color:#555555;font-size:20px">第'+i+'节</h2>'+
      '<p style="margin:4px 0;line-height:1.75">主要内容。</p></section>').join('');
    await page.locator('#sub-file').setInputFiles({name:'long.html',mimeType:'text/html',buffer:Buffer.from(html)});
    await page.waitForFunction(()=>document.querySelectorAll('#sub-preview h2').length===50);
    for(const width of [390,1366]){
      await page.setViewportSize({width,height:810});
      if(width>760)await page.waitForFunction(()=>SubmissionSource.active());
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const initial=await page.locator('.sub-panes').evaluate(n=>{
        scrollBy({top:n.getBoundingClientRect().bottom-innerHeight-200,behavior:'instant'});
        return scrollY;
      });
      const pair=width===390?['[data-editor-pane=preview]','[data-editor-pane=edit]']:['#sub-expand-editor','#sub-restore-preview'];
      for(const selector of pair){
        const rect=await page.locator(selector).boundingBox();
        await page.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2);
        await page.waitForFunction(()=>!document.querySelector('#submission-studio').classList.contains('sub-switching-scroll'));
        assert.ok(await page.locator('.sub-panes').evaluate(n=>n.getBoundingClientRect().bottom>=innerHeight-1),
          '切换视图后仍应看到正文，不能跳到交稿区');
      }
      assert.ok(Math.abs(await page.evaluate(()=>scrollY)-initial)<65,'切回原稿应留在原来的阅读位置附近');
    }
  }finally{await page.close();}
}
(async()=>{
  const local=await serve();let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    await checkReadingPosition(browser,local.url);
    await require('./test_submission_consistency.cjs')(browser,local.url);
    await require('./test_submission_examples.cjs')(browser,local.url);
    for(const w of [1380,390])await studio(browser,local.url,w);
    for(const w of [1024,320])await reviewEdges(browser,local.url,w);
  }finally{await browser?.close();local.server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

// Browser layout and editing regression; no access to the system clipboard.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {sourceField}=require('./submission_test_source.cjs');

async function checkResponsiveEditor(ctx,base,phone,desktop){
  const page=await ctx.newPage();
  let release,requests=0;
  const held=new Promise(resolve=>{release=resolve;});
  await page.route('**/codemirror-*.min.js*',async r=>{requests++;await held;await r.continue();});
  try{
    await page.setViewportSize(phone);
    await page.goto(new URL('submission.html',base).href);
    await page.waitForFunction(()=>!document.querySelector('[data-sub-action=copy]').disabled);
    const field=page.locator('#sub-source');
    assert.equal(requests,0,'single-column mobile needs no desktop library');
    await field.fill('正在编辑中');
    await page.setViewportSize(desktop);
    await page.waitForFunction(()=>document.querySelector('script[src*="codemirror-"]'));
    await field.fill('旋转屏幕时保留这段文字');
    await field.evaluate(n=>n.setSelectionRange(2,6));
    release();await page.waitForFunction(()=>!!window.CodeMirror);
    assert.ok(await field.evaluate(n=>document.activeElement===n&&!n.hidden),'late library must not interrupt input');
    await field.blur();
    await page.waitForFunction(()=>window.SubmissionSource.active());
    assert.deepEqual(await page.evaluate(()=>SubmissionSource.selection()),{start:2,end:6});
    assert.equal(await sourceField(page).inputValue(),'旋转屏幕时保留这段文字');
    await page.setViewportSize(phone);await field.waitFor();
    assert.equal(await field.inputValue(),'旋转屏幕时保留这段文字');
    assert.equal(requests,1);
    await page.setViewportSize({width:320,height:780});
    await page.evaluate(()=>document.fonts.ready);
    assert.ok(await page.locator('.sub-manuscript-fields input').evaluateAll(nodes=>
      nodes.length===3 && nodes.every(input=>input.scrollWidth<=input.clientWidth+1)),
      'the initial title, signature and institution fit on narrow screens');
  }finally{release();await page.close();}
}

async function testSubmissionView(browser,base){
  const desktop={width:1440,height:900},phone={width:390,height:844};
  const ctx=await browser.newContext({viewport:desktop,reducedMotion:'reduce'});
  const imageUrl='https://mmbiz.qpic.cn/qa/mmifusion-view-delay.png';
  let release;
  const pending=new Promise(r=>{release=r;});
  try{
    await ctx.route('https://bsz.saop.cc/**',r=>r.abort());
    await ctx.route(imageUrl,async r=>{
      await pending;
      await r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="540" height="890"><rect width="540" height="890" fill="#485f8b"/></svg>'});
    });
    const p=await ctx.newPage(),source=sourceField(p),preview=p.locator('#sub-preview');
    const button=p.locator('#sub-scroll-mode'),expand=p.locator('#sub-expand-editor'),restore=p.locator('#sub-restore-preview');
    const detector=p.locator('#sub-edit-pane a[href="https://matrix.tencent.com/ai-detect/"]');
    const detectorNote=p.locator('#sub-ai-note');
    async function checkDetectorBeside(control){
      const [toggle,link]=await Promise.all([control.boundingBox(),detector.boundingBox()]);
      assert(toggle&&link,'AI detection and the preview toggle should both be visible');
      const gap=link.x-(toggle.x+toggle.width);
      assert(gap>=-1&&gap<40&&Math.abs(link.y+link.height/2-toggle.y-toggle.height/2)<8,
        'AI detection should sit next to the active preview toggle');
    }
    const studio=p.locator('#submission-studio'),input=p.locator('#sub-code-editor .CodeMirror textarea').first();
    p.on('dialog',d=>d.accept());
    const ready=()=>p.waitForFunction(()=>document.querySelector('[data-sub-action="copy"]')?.disabled===false);
    const frames=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
    const fill=async value=>{await source.fill(value);await ready();await frames();};
    async function aligned(minimum){
      // Compare rendered text boxes on both sides, including offscreen rows.
      // A caret estimate alone can hide widget rounding errors under zoom.
      const started=Date.now();
      function inspect({minimum,diagnostics}){
        const preview=document.querySelector('#sub-preview'),cm=document.querySelector('#sub-code-editor .CodeMirror')?.CodeMirror;
        const seen=new Set(),blocks=[...preview.querySelectorAll('[data-source-start]')].filter(el=>{
          const line=el.dataset.sourceStart;if(seen.has(line))return false;seen.add(line);return true;
        });
        const rows=[],lines=cm?.getWrapperElement().querySelectorAll('.CodeMirror-code pre.CodeMirror-line');
        for(const el of blocks){
          if(!cm)break;
          const line=Number(el.dataset.sourceStart),sourceY=lines[line-cm.getViewport().from]?.getBoundingClientRect().top;
          const previewY=el.getBoundingClientRect().top,delta=previewY-sourceY;
          if(!diagnostics&&(!Number.isFinite(delta)||Math.abs(delta)>=2))return false;
          if(diagnostics)rows.push({line:line+1,tag:el.tagName,sourceY,previewY,delta,caretY:cm.charCoords({line,ch:0},'window').top,offset:el.style.getPropertyValue('--sub-align-offset')});
        }
        if(!diagnostics)return Boolean(cm)&&preview.getAttribute('aria-busy')!=='true'&&blocks.length>=minimum;
        const font=el=>{if(!el)return null;const s=getComputedStyle(el);return {family:s.fontFamily,size:s.fontSize,lineHeight:s.lineHeight};};
        const scroller=cm?.getScrollerElement(), firstBad=rows.find(row=>!Number.isFinite(row.delta)||Math.abs(row.delta)>=2);
        return {msSinceNavigation:Math.round(performance.now()),minimum,markers:blocks.length,lines:cm?.lineCount(),
          busy:preview.getAttribute('aria-busy'),fonts:document.fonts.status,editorFont:font(cm?.getWrapperElement()),
          previewFont:font(preview.querySelector('[data-source-start]')),viewport:[innerWidth,innerHeight,devicePixelRatio],
          widths:[document.documentElement.clientWidth,scroller?.clientWidth,preview.clientWidth],scroll:[scrollY,scroller?.scrollTop,preview.scrollTop],
          imageStates:[...preview.querySelectorAll('img')].map(img=>[img.complete,img.naturalWidth,img.naturalHeight]),
          firstBad,worst:rows.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)).slice(0,6)};
      }
      try{await p.waitForFunction(inspect,{minimum,diagnostics:false},{timeout:10000});}
      catch(error){
        const diagnostics=await p.evaluate(inspect,{minimum,diagnostics:true});
        throw Error('Source/preview alignment after '+(Date.now()-started)+' ms: '+JSON.stringify(diagnostics),{cause:error});
      }
    }
    await p.goto(new URL('submission.html',base).href);await ready();
    assert.match(await detector.innerText(),/AI\s*检测/);
    assert(await detector.evaluate(link=>{
      const icon=link.querySelector(':scope > svg[aria-hidden="true"]:first-child');
      const text=[...link.childNodes].find(node=>node.nodeType===Node.TEXT_NODE&&/AI\s*检测/.test(node.textContent));
      if(!icon||!text)return false;
      const label=document.createRange();label.selectNodeContents(text);
      const box=icon.getBoundingClientRect();
      return box.width>0&&box.height>0&&box.right<=label.getBoundingClientRect().left+1;
    }),'the decorative AI detection icon should be visible to the left of its label');
    assert.equal(await detector.getAttribute('target'),'_blank');
    assert(await detectorNote.isVisible());
    assert.equal(await detectorNote.textContent(),'请先降重，再用腾讯朱雀检测正文纯文本。人工特征大于 80% 方可投稿。');
    assert.equal(await detector.getAttribute('aria-describedby'),await detectorNote.getAttribute('id'));
    assert.equal(await p.locator('a[href="https://matrix.tencent.com/ai-detect/"]').count(),1);
    await checkDetectorBeside(expand);
    assert.equal(await p.evaluate(()=>SubmissionSource.active()),true);
    assert.equal(await studio.getAttribute('data-scroll-mode'),'page');
    const paragraph='两路传感器经过对齐后，再比较局部纹理和全局结构。';
    const blocks=['# 行坐标验收','## 第一章','初始段落。','![延迟载入]('+imageUrl+')','## 图后标题',
      '$$\nF = \\frac{A+B}{2}\n$$','| 模型 | 结果 |\n| --- | --- |\n| A | 1 |\n| B | 2 |',
      '- 列表项一\n- 列表项二','```text\nraw line 1\nraw line 2\n```'];
    for(let i=0;i<28;i++)blocks.push('### 章节 '+i,paragraph.repeat(3+i%5));
    blocks.push('长稿尾段标记。');const manuscript=blocks.join('\n\n');
    await p.locator('#sub-title').fill('行坐标验收');await fill(manuscript);await aligned(60);
    await p.waitForFunction(()=>{
      const rows=document.querySelector('.CodeMirror-code');
      const prepared=rows.querySelectorAll(':scope > .sub-near-row').length;
      return prepared>0 && prepared<rows.childElementCount;
    });
    const before=await preview.locator('h2').last().evaluate(n=>n.getBoundingClientRect().top+scrollY);
    release();await preview.locator('img[alt="延迟载入"]').evaluate(n=>n.decode());
    await aligned(60);
    const after=await preview.locator('h2').last().evaluate(n=>n.getBoundingClientRect().top+scrollY);
    assert(after-before>350);
    for(const width of [1090,desktop.width]){
      await p.setViewportSize({width,height:900});await frames();await aligned(60);
    }
    for(const zoom of [.8,.9,1.25,1.5,1]){
      await p.evaluate(scale=>{document.documentElement.style.zoom=String(scale);},zoom);
      await frames();await aligned(60);
    }
    await p.evaluate(()=>SubmissionSource.setSelection(9,13,{focus:false}));
    await p.locator('#sub-open-gallery').click();await p.locator('[data-theme-choice="ink"]').click();await ready();await aligned(60);
    assert.deepEqual(await p.evaluate(()=>SubmissionSource.selection()),{start:9,end:13});
    const style=await p.addStyleTag({content:'#sub-code-editor .CodeMirror {font-size:21px!important} #sub-preview article {font-size:18px!important}'});
    await frames();await aligned(60);
    await style.evaluate(s=>s.remove());await frames();await aligned(60);
    const wheelStart=await p.locator('#sub-code-editor').evaluate(el=>{
      const rect=el.getBoundingClientRect();window.scrollTo({top:rect.top+scrollY-180,behavior:'instant'});
      return {x:rect.x+rect.width/2,y:Math.min(600,window.innerHeight-16),scrollY};
    });
    await p.mouse.move(wheelStart.x,wheelStart.y);await p.mouse.wheel(0,330);
    await p.waitForFunction(start=>scrollY>start+90,wheelStart.scrollY,{timeout:4000});
    await preview.getByText('长稿尾段标记。',{exact:true}).evaluate(el=>{
      window.scrollTo({top:el.getBoundingClientRect().bottom+scrollY-innerHeight+70,behavior:'instant'});
    });
    const endRect=await preview.getByText('长稿尾段标记。',{exact:true}).evaluate(el=>({bottom:el.getBoundingClientRect().bottom,viewport:innerHeight,scrollY,height:document.documentElement.scrollHeight, preview:document.querySelector('#sub-preview').getBoundingClientRect().bottom}));
    assert(endRect.bottom<=endRect.viewport,JSON.stringify(endRect));
    const sourceScroll=p.locator('#sub-code-editor .CodeMirror-scroll');
    assert(Math.abs(await sourceScroll.evaluate(n=>n.scrollTop))<1);assert.equal(await preview.evaluate(n=>n.scrollTop),0);
    assert.equal(await source.inputValue(),manuscript);

    async function checkReadingPosition(block){
      await block.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));await frames();
      const position=()=>block.evaluate(el=>el.getBoundingClientRect().top);
      const y=await position();
      for(const mode of ['independent','page']){
        await button.click();await frames();
        await p.waitForFunction(()=>!document.querySelector('#submission-studio').classList.contains('sub-switching-scroll'),null,{timeout:2500});
        await frames();
        assert.equal(await studio.getAttribute('data-scroll-mode'),mode);
        const actual=await position();
        assert(Math.abs(actual-y)<65,'Keep the same visible paragraph in '+mode+' at '+actual+' vs '+y);
      }
    }
    await checkReadingPosition(preview.locator('h3').nth(16));
    // Exercise the width loss from classic scrollbars on overlay-scrollbar systems too.
    const gutter=await p.addStyleTag({content:'.sub-studio[data-scroll-mode="independent"] #sub-preview{padding-right:39px!important}'});
    await checkReadingPosition(preview.locator('h3').nth(16));
    await gutter.evaluate(el=>el.remove());
    await aligned(60);
    await button.press('Space');await frames();assert.equal(await studio.getAttribute('data-scroll-mode'),'independent');
    assert.equal(await p.locator('.CodeMirror-code > .sub-near-row').count(),0);
    assert.equal(await preview.locator('[style*="--sub-align-offset"]').count(),0);assert.equal(await p.locator('.sub-source-gap').count(),0);
    const ranges=await Promise.all([sourceScroll,preview].map(n=>n.evaluate(el=>el.scrollHeight-el.clientHeight)));
    assert(ranges.every(h=>h>1200),String(ranges));
    const previewTop=await preview.evaluate(el=>el.scrollTop);
    assert(previewTop>1000 && await sourceScroll.evaluate(el=>el.scrollTop>1000),'Both panes follow the visible paragraph into split mode');
    await sourceScroll.evaluate(el=>{el.scrollTop=950;});await frames();assert.equal(await preview.evaluate(el=>el.scrollTop),previewTop);
    const y=await sourceScroll.evaluate(el=>el.scrollTop);
    await preview.evaluate(el=>{el.scrollTop=650;});await frames();assert(Math.abs(await sourceScroll.evaluate(el=>el.scrollTop)-y)<1);
    await button.click();await frames();assert.equal(await studio.getAttribute('data-scroll-mode'),'page');await aligned(60);

    await source.fill('键盘输入：');await ready();
    await p.evaluate(()=>{const length=SubmissionSource.getValue().length;SubmissionSource.setSelection(length,length);});
    await p.keyboard.insertText('中文');await p.keyboard.type('abc');await ready();
    assert.equal(await source.inputValue(),'键盘输入：中文abc');
    const modifier=process.platform==='darwin'?'Meta':'Control';
    await input.press(modifier+'+z');await ready();
    assert.notEqual(await source.inputValue(),'键盘输入：中文abc');
    await input.press(modifier+'+Shift+z');await ready();
    assert.equal(await source.inputValue(),'键盘输入：中文abc');
    const changes=await p.evaluate(()=>{
      const field=document.querySelector('#sub-source'),previous=field.maxLength;
      const value=SubmissionSource.getValue(),at=value.length;let events=0;
      const count=()=>events++;field.addEventListener('input',count);field.maxLength=at+2;
      SubmissionSource.setSelection(at,at);SubmissionSource.replaceSelection('123456');
      field.maxLength=previous;field.removeEventListener('input',count);
      return [events,SubmissionSource.getValue()===value+'12'];
    });
    assert.deepEqual(changes,[1,true]);
    await input.press('Tab');assert(await input.evaluate(n=>document.activeElement!==n),'Tab must leave the source editor');
    await p.evaluate(()=>{const length=SubmissionSource.getValue().length;SubmissionSource.setSelection(length,length);});
    await input.evaluate(n=>{
      const data=new DataTransfer();data.setData('text/plain','\n\n新增段落\n末行');
      n.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
    });
    await ready();assert((await source.inputValue()).endsWith('新增段落\n末行'));
    const png=(await fs.readFile(path.join(__dirname,'../assets/favicon.png'))).toString('base64');
    await input.evaluate((n,data)=>{
      const transfer=new DataTransfer();transfer.items.add(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'drop.png',{type:'image/png'}));
      n.dispatchEvent(new DragEvent('drop',{dataTransfer:transfer,bubbles:true,cancelable:true}));
    },png);
    await preview.locator('img[data-asset-id]').waitFor({state:'attached'});await ready();
    assert((await source.inputValue()).includes('media/'));
    await p.evaluate(()=>SubmissionSource.setSelection(1,4,{focus:false}));await expand.press('Enter');await frames();
    assert.equal(await studio.getAttribute('data-editor-expanded'),'true');assert(!await preview.isVisible());
    await checkDetectorBeside(restore);
    assert.deepEqual(await p.locator('#sub-source').evaluate(n=>[n===document.activeElement,n.selectionStart,n.selectionEnd]),[true,1,4]);
    await fill('全宽编辑结果。');await restore.click();await frames();assert.equal(await source.inputValue(),'全宽编辑结果。');
    assert(await p.evaluate(()=>SubmissionSource.active()));
    await p.setViewportSize(phone);await frames();assert(!await p.evaluate(()=>SubmissionSource.active()));
    assert(await detectorNote.isVisible());await detector.click({trial:true});
    await fill('手机编辑结果。');await p.locator('[data-editor-pane="preview"]').click();assert(await preview.isVisible());
    assert(await preview.getByText('手机编辑结果。',{exact:true}).isVisible());
    await p.setViewportSize(desktop);await frames();assert(await p.evaluate(()=>SubmissionSource.active()));assert.equal(await source.inputValue(),'手机编辑结果。');

    // Pretty-printed tags, comments and wrapped source lines add no layout
    // height to HTML. Both scroll modes must match a compact source fragment.
    const bodyStart='<h2 style="margin:0 0 12px">导入标题</h2>',bodyEnd='<p style="margin:0 0 24px">普通段落。</p><section><br></section><p style="margin:0">尾段内容。</p>';
    async function geometry(){
      await frames();
      return preview.evaluate(el=>{
        const h=el.querySelector('h2'),last=el.querySelector('p:last-child'),box=n=>n.getBoundingClientRect();
        return {span:Math.round(box(last).top-box(h).top),gap:Math.round(box(h.nextElementSibling).top-box(h).bottom),
          sourceOffsets:el.querySelectorAll('[style*="--sub-align-offset"]').length,trailing:el.style.getPropertyValue('--sub-preview-trailing-gap'),
          spacers:el.querySelectorAll('section > br').length};
      });
    }
    async function openHtml(fragment){
      await p.locator('#sub-file').setInputFiles({name:'sample.html',mimeType:'text/html',buffer:Buffer.from(fragment)});
      await p.waitForFunction(s=>document.querySelector('#sub-source').value===s && !document.querySelector('[data-sub-action="copy"]').disabled,fragment);
    }
    async function checkNaturalSheet(){
      const extra=await preview.evaluate(el=>el.clientHeight-el.querySelector('article').getBoundingClientRect().height);
      assert(extra>=0 && extra<180,`HTML editing surface leaves ${extra}px beyond its short article`);
    }
    await openHtml(Array.from({length:100},(_,i)=>'<p>HTML 第 '+i+' 段。</p>').join('\n'));await frames();
    await checkReadingPosition(preview.locator('p').nth(60));
    await openHtml(bodyStart+bodyEnd);const compact=await geometry();
    assert(compact.span<160 && compact.gap>0);assert.equal(compact.spacers,1);
    const wrapped=['<article><p>网页外围</p><section id="js_content"><section><div>',bodyStart,
      '<!--'+'\n'.repeat(150)+'-->',bodyEnd.replaceAll('><','>\n<'),'</div></section></section></article>'].join('\n');
    await openHtml(wrapped);
    assert.equal(await preview.getByText('网页外围').count(),0);assert.deepEqual(await geometry(),compact);
    await checkNaturalSheet();
    assert(await p.evaluate(()=>{
      const cm=document.querySelector('#sub-code-editor .CodeMirror').CodeMirror;
      cm.scrollTo(null,cm.getScrollInfo().height);
      return cm.getScrollInfo().top>100 && cm.getOption('viewportMargin')!==Infinity;
    }),'all of the longer source must still be reachable in the left pane');
    await button.click();await frames();assert.deepEqual(await geometry(),compact);
    await button.click();await frames();assert.deepEqual(await geometry(),compact);await checkNaturalSheet();
    await p.emulateMedia({media:'print'});assert(await preview.isVisible());assert(!(await p.locator('#sub-code-editor').isVisible()));
    await p.emulateMedia({media:'screen'});await frames();assert.deepEqual(await geometry(),compact);
    await p.setViewportSize(phone);await p.locator('[data-editor-pane="preview"]').click();
    const mobile=await geometry();assert(mobile.span<160);assert.equal(mobile.sourceOffsets,0);assert.equal(mobile.trailing,'');assert.equal(mobile.spacers,1);
    await checkNaturalSheet();
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    await p.setViewportSize(desktop);await frames();
    await p.evaluate(()=>{
      const el=document.querySelector('#sub-source');SubmissionSource.setSelection(0,el.value.length);
      const data=new DataTransfer();data.setData('text/plain','<ol><li>纯文本源码</li></ol>');
      el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}));
    });
    await preview.locator('ol > li').filter({hasText:'纯文本源码'}).waitFor();
    await p.evaluate(()=>{
      SubmissionSource.setSelection(4,4);
      const data=new DataTransfer();data.setData('text/plain','<!--分段-->\n');
      document.querySelector('#sub-source').dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}));
    });
    assert.equal(await source.inputValue(),'<ol><!--分段-->\n<li>纯文本源码</li></ol>');
    const fragment='<section><h1 style="text-align:center">文本文件</h1><p>正文</p></section>';
    await p.locator('#sub-file').setInputFiles({name:'draft.txt',mimeType:'text/plain',buffer:Buffer.from(fragment)});
    await preview.locator('h1').filter({hasText:'文本文件'}).waitFor();
    await ready();assert.equal(await p.locator('[data-source-mode="html"]').getAttribute('aria-pressed'),'true');
    assert.equal(await preview.locator('h1').count(),1);
    const mixed='<div>HTML 导语</div>\n\n**Markdown 正文**';
    await p.locator('#sub-file').setInputFiles({name:'draft.md',mimeType:'text/plain',buffer:Buffer.from(mixed)});
    await preview.locator('strong').filter({hasText:'Markdown 正文'}).waitFor();await ready();
    assert.equal(await p.locator('[data-source-mode="markdown"]').getAttribute('aria-pressed'),'true');
    // A second mode selection can occur while the first is awaiting formulas or images.
    await p.evaluate(async()=>{
      const original=SubmissionRender.render;let resume;
      const gate=new Promise(resolve=>{resume=resolve;});
      SubmissionRender.render=async opts=>{await gate;return original(opts);};
      SubmissionSource.setValue('慢速渲染后的正文');
      document.querySelector('[data-source-mode="html"]').click();
      document.querySelector('[data-source-mode="markdown"]').click();resume();
      SubmissionRender.render=original;
    });
    await preview.locator('p').filter({hasText:'慢速渲染后的正文'}).waitFor();await ready();
    assert.equal(await p.locator('[data-source-mode="markdown"]').getAttribute('aria-pressed'),'true');
    assert.equal(await source.inputValue(),'慢速渲染后的正文');
    await fill('## 返回 Markdown\n\n第一段\n\n## 继续编辑\n\n最后一段');await aligned(4);
    const fallback=await ctx.newPage();
    await fallback.route('**/codemirror-*.min.js*',r=>r.abort());
    await fallback.goto(new URL('submission.html',base).href);await fallback.waitForFunction(()=>document.querySelector('[data-sub-action="copy"]')?.disabled===false);
    assert(!await fallback.evaluate(()=>SubmissionSource.active()));
    await fallback.locator('#sub-source').fill('浏览器原生编辑后备。');
    await fallback.locator('#sub-preview').getByText('浏览器原生编辑后备。',{exact:true}).waitFor();
    fallback.on('dialog',d=>d.accept());
    await fallback.locator('#sub-file').setInputFiles({name:'fallback.html',mimeType:'text/html',buffer:Buffer.from(wrapped)});
    await fallback.locator('#sub-preview h2').filter({hasText:'导入标题'}).waitFor();
    assert(await fallback.locator('#sub-source').evaluate(el=>el.scrollHeight>el.clientHeight+100 && el.clientHeight<500),
      'native textarea also scrolls verbose HTML without lengthening the preview');
    await fallback.close();
    await checkResponsiveEditor(ctx,base,phone,desktop);
    console.log('PASS: actual source/preview positions for every mapped block, resizing and late images, two scroll modes, editing/paste/drop, mobile/full-width, HTML and print.');
  }finally{release();await ctx.close();}
}
module.exports=testSubmissionView;
if(require.main===module)(async()=>{
  const {chromium}=require('playwright');
  const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
  try{await testSubmissionView(browser,process.env.BASE_URL||'http://127.0.0.1:8775/');}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

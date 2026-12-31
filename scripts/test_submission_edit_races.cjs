const assert=require('node:assert/strict');
const path=require('node:path');
const {sourceField}=require('./submission_test_source.cjs');

// 用浏览器的粘贴、撤销和重做路径覆盖原生文本框和桌面编辑器。
async function checkExamplePaste(page,rendered){
  const title=page.locator('#sub-title'),source=page.locator('#sub-source');
  const original=await title.inputValue();
  const mod=process.platform==='darwin'?'Meta+':'Control+';
  async function paste(text) {
    await page.evaluate(async text=>{
      window.SubmissionSource.setSelection(0,document.querySelector('#sub-source').value.length);
      await navigator.clipboard.writeText(text);
    },text);
    await page.keyboard.press(mod+'v');
    await page.waitForFunction(text=>document.querySelector('#sub-source').value===text,text);
    await rendered();
  }
  await page.locator('#sub-author').fill('测试署名');
  await paste('# 新标题\n\n正文');
  assert.equal(await title.inputValue(),'新标题');
  assert.deepEqual(await page.locator('#sub-preview h1').allTextContents(),['新标题']);
  await page.keyboard.press(mod+'z');
  await page.waitForFunction(name=>document.querySelector('#sub-title').value===name,original);
  await page.keyboard.press(mod+'Shift+z');
  await page.waitForFunction(()=>document.querySelector('#sub-title').value==='新标题');
  await title.fill('自定标题');
  await paste('只替换正文');
  assert.equal(await title.inputValue(),'自定标题');
  assert.ok(await source.evaluate(el=>{
    const clip=new DataTransfer();
    clip.setData('text/plain','a'.repeat(el.maxLength+1));
    const event=new ClipboardEvent('paste',{clipboardData:clip,bubbles:true,cancelable:true});
    return !el.dispatchEvent(event);
  }),'超出编辑器容量的粘贴不应截断正文');
  await page.locator('[data-sub-action=example]').click();await rendered();
  await page.locator('[data-source-mode=html]').click();await rendered();
  await paste('<h1>新图文</h1><p>研究内容</p>');
  assert.deepEqual(await page.locator('#sub-preview h1').allTextContents(),['新图文']);
  assert.equal(await title.inputValue(),'新图文');
  assert.equal(await page.locator('#sub-preview h1').evaluate(n=>n.style.marginTop),'0px');

  const headings=()=>page.locator('#sub-preview h1').allTextContents();
  const switchTo=async mode=>{
    await page.locator('[data-source-mode='+mode+']').click();await rendered();
  };
  // 导入完整 HTML 后，题头位于正文以外。来回切换格式也要留住题目与外框。
  const full='<article><section data-submission-meta style="padding:6px;border-top:4px solid #174858">'+
    '<h1 style="font-size:23px;letter-spacing:1px">旧稿标题</h1></section><section data-submission-body style="padding:4px"><p>正文</p></section></article>';
  await paste(full);
  for(const mode of ['markdown','html']){
    await switchTo(mode);
    assert.equal(await title.inputValue(),'旧稿标题');
    assert.deepEqual(await headings(),['旧稿标题']);
    assert.equal(await page.locator('#sub-preview h1').evaluate(n=>n.parentElement.style.borderTopWidth),'4px');
  }
  await title.fill('新题头');await rendered();
  assert.deepEqual(await headings(),['新题头']);
  assert.deepEqual(await page.locator('#sub-preview h1').evaluate(n=>[n.style.fontSize,n.style.letterSpacing]),['23px','1px']);

  // 在粘贴和下一次排版之间改标题。原稿的第二个一级标题仍是独立章节。
  await page.locator('[data-sub-action=example]').click();await rendered();
  const md='# 旧题\n\n正文\n\n# 独立章节\n\n第二段';
  await page.evaluate(text=>{
    SubmissionSource.setSelection(0,document.querySelector('#sub-source').value.length);
    const clipboardData=new DataTransfer();
    clipboardData.setData('text/plain',text);
    const input=document.querySelector('#sub-source');
    input.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
    if(SubmissionSource.active())SubmissionSource.setValue(text);
    else {input.value=text;input.dispatchEvent(new Event('input',{bubbles:true}));}
    const title=document.querySelector('#sub-title');
    title.value='修订题目';title.dispatchEvent(new Event('input',{bubbles:true}));
  },md);
  await rendered();
  assert.deepEqual(await headings(),['修订题目','独立章节']);
  await switchTo('html');await switchTo('markdown');
  await title.fill('最终标题');await rendered();
  assert.deepEqual(await headings(),['最终标题','独立章节']);
  assert.equal(await source.inputValue(),md,'manual renaming must keep the original source');
  const download=page.waitForEvent('download');
  await page.locator('[data-sub-action=zip]').first().evaluate(n=>n.click());
  const buffer=await require('node:fs/promises').readFile(await (await download).path());
  const zip=await require('../assets/submission-export-vendor/jszip-3.10.1.min.js').loadAsync(buffer,{checkCRC32:true});
  for(const filename of ['article.html','article.md']){
    const text=await zip.file(filename).async('string');
    assert.ok(text.includes('最终标题') && text.includes('独立章节') && !text.includes('旧题'),filename);
  }
  await page.locator('[data-sub-action=example]').click();await rendered();
  await page.locator('#sub-file').setInputFiles({name:'投稿包.zip',mimeType:'application/zip',buffer});
  await page.waitForFunction(()=>document.querySelector('#sub-title').value==='最终标题');
  await rendered();
  assert.deepEqual(await headings(),['最终标题','独立章节']);
  assert.equal(await source.inputValue(),md);
}

// Hold real file reads and raster decodes at their async boundary so these
// editing sequences also run deterministically on machines with fast disks.
module.exports=async function testEditRaces(browser,base) {
  for(const width of [1320,390]){
    const ctx=await browser.newContext({viewport:{width,height:860}});
    try{
      await ctx.route('https://bsz.saop.cc/**',r=>r.abort());
      const p=await ctx.newPage();
      await p.addInitScript(()=>{
        const read=File.prototype.text,decode=HTMLImageElement.prototype.decode;
        File.prototype.text=async function(){
          const text=await read.call(this);
          if(this.name==='slow.md')await new Promise(resolve=>window.finishImport=resolve);
          return text;
        };
        HTMLImageElement.prototype.decode=async function(){
          await decode.call(this);
          if(this.src.startsWith('blob:') && window.holdImage)await new Promise(resolve=>window.finishImage=resolve);
        };
      });
      p.on('dialog',d=>d.accept());
      // Exercise the same failure even on browsers whose native scroll anchoring
      // happens to compensate for a restored draft on this particular machine.
      await p.route('**/assets/site.css*',async route=>{
        const response=await route.fetch();
        await route.fulfill({response,body:await response.text()+'\nhtml,body{overflow-anchor:none!important}'});
      });
      const contact=new URL('submission.html#sub-deliver',base).href;
      const rendered=()=>p.waitForFunction(()=>document.querySelector('#sub-preview article') &&
        document.querySelector('#sub-preview').getAttribute('aria-busy')==='false');
      async function contactVisible(phase) {
        await rendered();
        assert.equal(await p.evaluate(()=>getComputedStyle(document.body).overflowAnchor),'none');
        await p.evaluate(()=>document.fonts.ready);
        try {
          await p.waitForFunction(()=>{
            const heading=document.querySelector('#sub-deliver-heading').getBoundingClientRect();
            const nav=document.querySelector('.resource-nav-shell').getBoundingClientRect();
            return heading.top>=nav.bottom-1 && heading.bottom<=innerHeight;
          },null,{timeout:5000});
        } catch(error) {
          const state=await p.evaluate(()=>({
            scrollY,viewport:innerHeight,documentHeight:document.scrollingElement.scrollHeight,
            headingTop:document.querySelector('#sub-deliver-heading').getBoundingClientRect().top,
            navBottom:document.querySelector('.resource-nav-shell').getBoundingClientRect().bottom,
            opening:document.querySelector('#submission-studio').hasAttribute('data-opening'),
            previewBusy:document.querySelector('#sub-preview').getAttribute('aria-busy'),
            navigation:performance.getEntriesByType('navigation')[0]?.type,hash:location.hash,
          }));
          const detail=phase+' at '+width+'px: '+JSON.stringify(state);
          console.error('::error title=Contact fragment::'+detail);
          throw Error(detail,{cause:error});
        }
      }
      await p.goto(contact);
      await contactVisible('direct');
      await p.reload();
      await contactVisible('reload');
      // Hold IndexedDB restoration until the reader has already scrolled away.
      await p.route('**/assets/submission-draft.js*',async route=>{
        const response=await route.fetch();
        await route.fulfill({response,body:await response.text()+`
          const openDraftForTest=SubmissionDraft.open;
          SubmissionDraft.open=async()=>{
            await new Promise(resolve=>window.resumeDraftForTest=resolve);
            return openDraftForTest();
          };`});
      });
      await p.reload();
      await p.waitForFunction(()=>window.resumeDraftForTest && scrollY>100);
      await p.mouse.move(width-10,300);
      await p.mouse.wheel(0,-5000);
      await p.waitForFunction(()=>scrollY<2);
      await p.evaluate(()=>window.resumeDraftForTest());
      await rendered();
      assert.ok(await p.evaluate(()=>scrollY<2),'restoring a draft respects manual scrolling away from the fragment');
      await p.unroute('**/assets/submission-draft.js*');
      await p.unroute('**/assets/site.css*');
      await p.goto(new URL('submission.html',base).href,{waitUntil:'domcontentloaded'});
      await p.waitForFunction(()=>!document.querySelector('.sub-panes').inert);
      const file=p.locator('#sub-file'),source=sourceField(p),fresh=p.locator('[data-sub-action="new"]');
      await ctx.grantPermissions(['clipboard-write'],{origin:new URL(base).origin});
      await rendered();
      await checkExamplePaste(p,rendered);
      const load=(name,text)=>file.setInputFiles({name,mimeType:'text/markdown',buffer:Buffer.from(text)});
      async function slow(){
        await load('slow.md','旧稿迟到');
        await p.waitForFunction(()=>typeof window.finishImport==='function');
      }
      async function release(){
        await p.evaluate(async()=>{
          window.finishImport();delete window.finishImport;
          await new Promise(resolve=>setTimeout(resolve,0));
        });
      }
      await slow();await fresh.click();await release();
      assert.equal(await source.inputValue(),'','opening a new manuscript cancels an older import');
      await slow();await load('latest.md','第二篇稿件');
      await p.waitForFunction(()=>document.querySelector('#sub-source').value==='第二篇稿件');
      await release();assert.equal(await source.inputValue(),'第二篇稿件','the last chosen file wins');

      await p.evaluate(()=>{window.holdImage=true;window.SubmissionSource.setSelection(0);});
      await p.locator('#sub-images').setInputFiles(path.join(__dirname,'../assets/favicon.png'));
      await p.waitForFunction(()=>typeof window.finishImage==='function');
      await source.fill('图片读取期间补写的新段落');
      await p.evaluate(()=>{window.SubmissionSource.setSelection(0,document.querySelector('#sub-source').value.length);window.finishImage();});
      await p.locator('#sub-assets .sub-asset-row').waitFor({state:'attached'});
      assert.equal(await source.inputValue(),'图片读取期间补写的新段落','later text and selection survive an image upload');
      await p.waitForFunction(()=>document.querySelector('#sub-draft-state').textContent==='已保存到本机');
      await p.reload({waitUntil:'domcontentloaded'});
      await p.locator('#sub-assets .sub-asset-row').waitFor({state:'attached'});
      assert.equal(await source.inputValue(),'图片读取期间补写的新段落','both the image and latest edits are saved');
      await p.evaluate(()=>SubmissionSource.setSelection(0,2));
      await p.locator('[data-source-insert="bold"]').click();
      assert.equal(await source.inputValue(),'**图片**读取期间补写的新段落');
      const modifier=await p.evaluate(()=>navigator.platform.includes('Mac')?'Meta':'Control');
      await p.keyboard.press(modifier+'+z');
      assert.equal(await source.inputValue(),'图片读取期间补写的新段落','one undo reverses toolbar formatting');
      await p.keyboard.press(modifier+'+Shift+z');
      assert.equal(await source.inputValue(),'**图片**读取期间补写的新段落','one redo restores the formatting');
    }finally{await ctx.close();}
  }
  console.log('PASS: latest file selection, new draft and edits during image decoding on desktop and mobile.');
};

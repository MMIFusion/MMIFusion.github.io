const assert=require('node:assert/strict');
const path=require('node:path');
const {sourceField}=require('./submission_test_source.cjs');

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
      await p.route('**/assets/submission-workspace.css*',async route=>{
        const response=await route.fetch();
        await route.fulfill({response,body:await response.text()+'\nhtml,body{overflow-anchor:none!important}'});
      });
      const contact=new URL('submission.html#sub-deliver',base).href;
      const rendered=()=>p.waitForFunction(()=>document.querySelector('#sub-preview article') &&
        document.querySelector('#sub-preview').getAttribute('aria-busy')==='false');
      async function contactVisible(phase) {
        await rendered();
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
      await p.unroute('**/assets/submission-workspace.css*');
      await p.goto(new URL('submission.html',base).href,{waitUntil:'domcontentloaded'});
      await p.waitForFunction(()=>!document.querySelector('.sub-panes').inert);
      const file=p.locator('#sub-file'),source=sourceField(p),fresh=p.locator('[data-sub-action="new"]');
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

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
      await p.goto(new URL('submission.html',base).href,{waitUntil:'domcontentloaded'});
      await p.waitForFunction(()=>!document.querySelector('#submission-studio').inert);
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
    }finally{await ctx.close();}
  }
  console.log('PASS: latest file selection, new draft and edits during image decoding on desktop and mobile.');
};

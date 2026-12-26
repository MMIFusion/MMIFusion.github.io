// The displayed syntax, plain clipboard and editor must describe the same example.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const JSZip=require('../assets/submission-export-vendor/jszip-3.10.1.min.js');
const {sourceField}=require('./submission_test_source.cjs');

module.exports=async function checkExamples(browser,base){
  const cases=[
    ['title','h1',/^# /,'h1'],['title','h2',/^## /,'h2'],['title','h3',/^### /,'h3'],
    ['body','body',/\n\n/,'p+p'],['body','emphasis',/\*\*.+\*\*/,'p strong'],
    ['body','code',/^```python\n[\s\S]*\n```$/,'pre code'],
    ['image','image',/^!\[.+\]\(.+\)$/,'p img'],['image','caption',/\n\n图 1/,'p:has(img)+p'],
    ['image','table',/^\|.+\|\n\|.+---/,'table tbody td'],
    ['quote','quote',/^> /,'blockquote'],['divider','divider',/\n\n---\n\n/,'hr'],
    ['paper','paper',/^## /,'h2'],['qa','qa',/^问：.+\n\n答：/,'p+p']
  ];
  for(const width of [1280,320]){
    const page=await browser.newPage({viewport:{width,height:width===320?740:850},locale:'zh-CN',reducedMotion:'reduce'});
    const ctx=page.context(),errors=[],requests=[];
    await ctx.grantPermissions(['clipboard-write','clipboard-read'],{origin:new URL(base).origin});
    await page.route('**/*',r=>r.request().url().startsWith(base)&&r.request().method()==='GET'?r.continue():r.abort());
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(r.url().endsWith('/submission-model.png'))requests.push(r.url());});
    const q=sel=>page.locator(sel).first(),click=sel=>q(sel).click(),field=sourceField(page);
    const ready=()=>page.waitForFunction(()=>!document.querySelector('[data-sub-action=copy]').disabled);
    const source=q('#sub-example-code'),sample=q('#sub-style-sample');
    try{
      await page.goto(new URL('submission.html?ref=guide#sub-settings-divider',base).href);await ready();
      await page.waitForFunction(()=>document.querySelector('#sub-gallery').open &&
        document.querySelector('#sub-style-sample').dataset.level==='divider');
      assert.ok(await sample.locator('hr').isVisible());
      const original=await field.inputValue(),copied={};
      for(const [group,key,syntax,selector] of cases){
        await click('#sub-tab-'+group);
        if(key!==group)await click('#sub-tab-'+key);
        else if(['body','image'].includes(key))await click('#sub-level-'+key);
        await page.waitForFunction(k=>document.querySelector('#sub-style-sample').dataset.level===k,key);
        assert.equal(new URL(page.url()).hash,'#sub-settings-'+key);
        if(key==='code')assert.deepEqual(requests,[],'text examples do not fetch the model');
        if(key==='image'||key==='caption')await sample.locator('img').evaluate(i=>i.decode());
        assert.equal(await source.getAttribute('data-level'),key);
        const text=await source.textContent();
        assert.match(text,syntax,key);assert.ok(await sample.locator(selector).count(),key);
        assert.ok((await q('#sub-example-hint').innerText()).trim());
        assert.ok(await q('.sub-example').evaluate(n=>[n,...n.querySelectorAll('pre,.sub-example-head')].every(e=>e.scrollWidth<=e.clientWidth+1)));
        const src=await q('.sub-example-source').boundingBox(),out=await q('.sub-example-output').boundingBox();
        assert.ok(width===320?out.y>=src.y+src.height-1:out.x>=src.x+src.width-1,key+' comparison position');
        await click('#sub-copy-example');
        await page.waitForFunction(()=>document.querySelector('#sub-copy-example span').textContent==='已复制');
        copied[key]=await page.evaluate(()=>navigator.clipboard.readText());
        assert.equal(copied[key],text,key+' exact markdown');
        if(key==='divider'){
          for(const look of ['end','short','double']){
            await click('#sub-settings-divider [data-piece="'+look+'"]');
            assert.equal(await source.textContent(),text);
            assert.equal(await q('#sub-example-choice').innerText(),await q('#sub-settings-divider [data-piece="'+look+'"]').innerText());
            const rule=await sample.locator('hr').evaluate(e=>[e.style.marginRight,e.style.borderTopStyle]);
            if(look==='end')assert.equal(rule[0],'0px');
            if(look==='double')assert.equal(rule[1],'double');
          }
        }
      }
      assert.equal(await field.inputValue(),original,'examples never replace the manuscript');
      await page.evaluate(()=>{
        Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied');}}});
        document.execCommand=()=>false;
      });
      await click('#sub-copy-example');await q('#sub-example-status').waitFor();
      assert.equal(await page.evaluate(()=>getSelection().toString()),copied.qa);
      await click('#sub-tab-divider');assert.ok(await q('#sub-example-status').isHidden());
      await page.keyboard.press('Escape');await page.waitForURL(u=>!u.hash&&u.search==='?ref=guide');
      if(width===320)await click('[data-editor-pane=edit]');
      await field.fill(Object.values(copied).join('\n\n'));await ready();
      if(width===320)await click('[data-editor-pane=preview]');
      const body=page.locator('#sub-preview [data-submission-body]');
      for(const [,key,,selector] of cases)assert.ok(await body.locator(selector).count(),key+' renders in the editor');
      await body.locator('img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
      assert.equal(await body.locator('img').count(),2);
      assert.equal(await body.locator('[data-missing-image]').count(),0);
      assert.equal(await body.locator('hr').evaluate(n=>n.style.borderTopStyle),'double');
      const [file]=await Promise.all([page.waitForEvent('download'),click('[data-sub-action=zip]')]);
      const zip=await JSZip.loadAsync(await fs.readFile(await file.path()),{checkCRC32:true});
      const html=await zip.file('article.html').async('string');
      const paths=await page.evaluate(s=>[...new DOMParser().parseFromString(s,'text/html').querySelectorAll('article img')].map(i=>i.getAttribute('src')),html);
      assert.equal(paths.length,2);
      assert.equal(new Set(paths).size,1,'both examples use the same bundled model image');
      assert.ok(zip.file(paths[0]),'the sample image is available offline');
      assert.equal((await zip.file('article.md').async('string')).split(paths[0]).length-1,2);
      assert.deepEqual(errors,[]);
      console.log('PASS '+width+'px: all 13 Markdown examples, previews, exact copy, manual fallback and editor paste.');
    }finally{await ctx.close();}
  }
};

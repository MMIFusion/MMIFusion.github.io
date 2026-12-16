// Exercise the public catalog, including a real paste into our Markdown renderer.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const serve=require('./browser_test_server.cjs');
const {sourceField}=require('./submission_test_source.cjs');

async function test(browser,base,width){
  const mobile=width<=720;
  const ctx=await browser.newContext({viewport:{width,height:850},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',locale:'zh-CN'});
  const p=await ctx.newPage(),loc=s=>p.locator(s),click=s=>loc(s).first().click(),errors=[];
  const search=loc('#dataset-search'),compare=loc('#ds-dialog');
  const names=()=>new URL(p.url()).searchParams.get('compare');
  const select=id=>click('[data-ds-pick="'+id+'"]');
  const visit=tail=>p.goto(base+'datasets.html'+tail);
  p.setDefaultTimeout(7500);
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('https://**/*',route=>route.abort());
  await p.addInitScript(()=>Object.defineProperty(navigator.clipboard,'writeText',{value:async data=>{
    if(window.refuse)throw Error('permission denied');
    window.copied=data;
  }}));
  const fits=async()=>assert.ok(await p.evaluate(()=>['html','#ds-dialog','#ds-table','.ds-scroll','#ds-tray'].every(s=>{
    const n=document.querySelector(s);
    return n.scrollWidth<=n.clientWidth+1;
  })),width+'px overflow');
  try{
    await visit('#catalog');await select('tno');
    assert.equal(await loc('#ds-compare').isEnabled(),false);
    await search.fill('roadscene');await select('roadscene');await search.fill('MSRS');await select('msrs');
    await search.fill('LLVIP');await select('llvip');
    assert.equal(names(),'tno,roadscene,msrs');
    assert.equal(await loc('[data-ds-pick="llvip"]').getAttribute('aria-pressed'),'false');
    await loc('#dataset-sort').selectOption('year');await p.reload();
    await click('#ds-compare');await compare.waitFor();
    assert.deepEqual(await loc('#ds-table thead a').allTextContents(),['TNO','RoadScene','MSRS']);
    const pictures=await loc('#ds-table img').evaluateAll(images=>images.map(i=>[i.src,i.closest('a').href]));
    assert.equal(pictures.length,3);
    for(const [url,original] of pictures){
      assert.ok(url.includes('/assets/previews/'));assert.ok(original.includes('/assets/dataset-catalog/'));
    }
    await fits();await click('#ds-share');
    const url=new URL(await p.evaluate(()=>window.copied));
    assert.equal(url.hash,'#dataset-compare');
    assert.deepEqual([...url.searchParams],[['compare','tno,roadscene,msrs']]);
    await click('#ds-diff');
    assert.deepEqual(await loc('#ds-table tbody tr[hidden] th').allTextContents(),['研究方向','适用任务']);
    await click('#ds-markdown');
    const md=await p.evaluate(()=>window.copied);
    assert.doesNotMatch(md,/研究方向|适用任务/);
    assert.match(md,/RoadScene.*#dataset=roadscene/);assert.match(md,/发表信息.*Data Brief 2017.*TPAMI 2022/);
    await p.evaluate(()=>{window.refuse=true;});await click('#ds-markdown');
    const fallback=loc('.manual-copy textarea');
    assert.equal(await fallback.inputValue(),md);
    assert.ok(await fallback.evaluate(n=>n.selectionEnd===n.value.length));
    await p.keyboard.press('Escape');await fallback.waitFor({state:'detached'});
    assert.ok(await compare.isVisible());await click('#ds-diff');
    await p.goBack();await compare.waitFor({state:'hidden'});
    assert.equal(await search.inputValue(),'LLVIP');
    assert.equal(await loc('#dataset-sort').inputValue(),'year');
    for(const gesture of ['escape','double','escape']){
      await p.goForward();await compare.waitFor();
      if(gesture==='double'){
        assert.ok(await loc('#ds-close').evaluate(button=>{
          button.click();button.click();return button.closest('dialog').open;
        }),'the page must stay inert until Back has committed');
      }else await p.keyboard.press('Escape');
      await compare.waitFor({state:'hidden'});
      await p.waitForFunction(()=>location.hash==='#catalog');
      assert.equal(await search.inputValue(),'LLVIP');
      assert.equal(names(),'tno,roadscene,msrs');
    }
    await click('[data-dataset-id="llvip"] h3 a');await loc('#dataset-dialog').waitFor();
    await click('[data-dataset-close]');await loc('#dataset-dialog').waitFor({state:'hidden'});
    assert.equal(names(),'tno,roadscene,msrs');
    await click('[data-dataset-reset]');
    assert.equal(await loc('[data-ds-pick="tno"]').getAttribute('aria-pressed'),'true');
    if(mobile)await click('#ds-manage');
    await click('[data-ds-remove="tno"]');assert.equal(names(),'roadscene,msrs');
    await click('#ds-clear');assert.equal(names(),null);assert.equal(await loc('#ds-tray').isVisible(),false);
    if(mobile)await p.setViewportSize(width===320?{width,height:600}:{width:844,height:390});
    await p.goto(url.href);await compare.waitFor();await p.evaluate(()=>document.fonts.ready);
    await click('#ds-close');await p.waitForFunction(()=>location.hash==='#catalog');
    assert.equal(names(),'tno,roadscene,msrs');
    assert.ok(await search.evaluate(input=>{
      const r=input.getBoundingClientRect(),nav=document.querySelector('.navigation-surface').getBoundingClientRect();
      return document.activeElement===input && r.top>=nav.bottom && r.bottom<=innerHeight &&
        input.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
    }),'a shared comparison closes to the search input clear of the navigation and tray');
    if(mobile)await p.setViewportSize({width,height:850});
    await loc('#dataset-results').evaluate(node=>node.scrollIntoView({block:'start',behavior:'instant'}));
    const position=await p.evaluate(()=>scrollY);
    await click('#ds-compare');await compare.waitFor();
    await click('#ds-close');await compare.waitFor({state:'hidden'});
    await p.waitForFunction(y=>location.hash==='#catalog' &&
      document.activeElement.id==='ds-compare' && Math.abs(scrollY-y)<=1,position);
    await visit('?compare=missing,roadscene,roadscene#dataset-compare');
    assert.equal(names(),'roadscene');assert.equal(await compare.isVisible(),false);
    await visit('?compare=visible-infrared-weather-degradation,condition-embedded-visible-infrared,darkact,msrs#dataset-compare');
    await compare.waitFor();await fits();
    assert.equal(await loc('#ds-table thead th').count(),4);
    assert.match(await loc('#ds-table tbody').textContent(),/见资源档案/);
    await visit('?compare=miv,carlaocc#dataset-compare');await compare.waitFor();
    assert.equal(await loc('#ds-table .ds-placeholder').count(),2);
    await fits();
    await p.goto(base+'submission.html');
    await p.waitForFunction(()=>document.querySelector('#sub-preview')?.getAttribute('aria-busy')==='false');
    await sourceField(p).fill(md);
    await p.waitForFunction(()=>document.querySelector('#sub-preview table')&&document.querySelector('#sub-preview').getAttribute('aria-busy')==='false');
    assert.equal(await loc('#sub-preview table').count(),1);
    assert.ok(await loc('#sub-preview tr').evaluateAll(rows=>rows.every(r=>r.cells.length===4)));
    assert.equal(await loc('#sub-preview table thead a').count(),3);
    assert.match(await loc('#sub-preview table').textContent(),/1,444/);
    assert.deepEqual(errors,[]);
    console.log('PASS '+width+'px: cross-filter selection, sharing and browser history, differences, clipboard fallback, incomplete records and Markdown paste.');
  }finally{await ctx.close();}
}
(async()=>{
  const local=await serve();let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    for(const w of [1320,390,320])await test(browser,local.url,w);
  }finally{await browser?.close();await new Promise(resolve=>local.server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1;});

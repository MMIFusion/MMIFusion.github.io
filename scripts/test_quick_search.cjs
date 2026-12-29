// Run against the built pages. No real visit counter, account or external search.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
const serve=require('./browser_test_server.cjs');

async function run(browser,base,mobile) {
  const page=await browser.newPage({viewport:{width:mobile?390:1360,height:780},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'});
  const errors=[],requests=[];
  const dialog=page.locator('#quick-search');
  const open=async()=>{
    await page.evaluate(()=>document.activeElement?.blur());
    await page.keyboard.press(mobile?'Meta+k':'Control+k');
    await field.waitFor();
  };
  const field=dialog.locator('input'),results=dialog.locator('.quick-results a');
  const ctrl=selector=>page.waitForFunction(s=>document.activeElement.matches(s),selector,{timeout:4000});
  const search=async(value,href)=>{
    await field.fill(value);
    await page.waitForFunction(href=>document.querySelector('.quick-results a')?.getAttribute('href')===href,href,{timeout:4000});
  };
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url().includes('resource-index.json')) requests.push(r.url());});
  try {
    await page.goto(base+'index.html');await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.locator('.site-navigation :is(.quick-open,.motion-toggle)').count(),0);
    assert.equal(await page.locator('.site-footer :is(.quick-open,.motion-toggle,.reader-tools)').count(),0);
    for (const width of (mobile?[320,351,375,390,430,521,681,980]:[981,1024,1151,1280,1350,1440])) {
      await page.setViewportSize({width,height:790});
      const neighbour=page.locator(width<=980?'.menu-toggle':'#primary-nav a:first-child');
      await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
      const button=page.locator('.back-to-top');
      await button.waitFor({state:'hidden'});
      const initial=await neighbour.boundingBox();
      await page.evaluate(()=>scrollTo({top:920,behavior:'instant'}));
      await button.waitFor();
      const box=await button.boundingBox(),after=await neighbour.boundingBox();
      const gap=after.x-box.x-box.width;
      assert.deepEqual(after,initial,'return button must not move navigation at '+width);
      assert.ok(gap>=0 && gap<=26,'return control next to home or mobile menu at '+width);
      assert.ok(box.width>=40 && box.height>=40);
      assert.ok(await button.evaluate(el=>{
        const remaining=document.documentElement.scrollHeight-innerHeight;
        const bar=document.querySelector('.reading-progress>span');
        const ring=el.querySelector('circle.return-progress');
        const progress=Number(bar.style.getPropertyValue('--reading-progress'));
        return Math.abs(scrollY/remaining-progress)<.002 &&
          Math.abs(1-progress-Number(ring.getAttribute('stroke-dashoffset')))<.002;
      }),'ring and top bar follow the same reading progress at '+width);
      const check=await page.locator('.header-inner').evaluate(header=>{
        const controls=[...header.querySelectorAll('button,a')].filter(el=>el.getClientRects().length);
        return controls.every(el=>{
          const r=el.getBoundingClientRect();
          return r.top>=0 && r.left>=0 && r.right<=innerWidth && r.bottom<=header.getBoundingClientRect().bottom+1 &&
            el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        });
      });
      assert.ok(check,'Header actions remain inside the top row at '+width);
    }
    if(mobile){
      await page.setViewportSize({width:320,height:720});
    }
    const top=await page.evaluate(()=>scrollY);
    await open();
    await ctrl('#quick-search input');
    assert.equal(requests.length,0);
    let release,started;
    const incoming=new Promise(resolve=>{started=resolve;});
    const gate=new Promise(resolve=>{release=resolve;});
    await page.route('**/data/resource-index.json*',async route=>{
      started();await gate;await route.continue();
    },{times:1});
    try {
      await field.fill('尚未完成的输入');await incoming;
      await field.press('Enter');
      assert.ok(await dialog.isVisible(),'Enter during a delayed index request must not navigate away');
      assert.equal(new URL(page.url()).pathname,'/index.html');
      await field.fill('DDL12');
    } finally {release();}
    await results.first().waitFor({timeout:5000});
    await search('DDL12','datasets.html#dataset=ddl-12');
    await search('VIF','metrics.html#definition-VIF');
    for(const [term,id] of [['TPAMI','tpami'],['ＴＩＰ','tip'],['PR','pr'],['INFFUS','information-fusion'],['ACMMM','acmmm']]){
      await search(term,'venues.html#venue-'+id);
    }
    await search('IEEE Transactions on Image Processing','venues.html#venue-tip');
    await search('ACM MM 2027','calendar.html#acmmm2027');
    await search('ICML 摘要','calendar.html#icml2027-abstract');
    await search('我的收藏','papers.html?saved=1');
    await search('投稿模板','submission.html#sub-open-gallery');
    await search('投稿台','submission.html');
    await search('指标代码库','metrics.html#metric-lab');
    await search('MMIF Metrics','metrics.html#metric-lab');
    await search('投稿推荐','venues.html');
    await search('稿件检查','submission.html#sub-proof-open');
    await search('我的样式','submission.html#sub-open-heading-styles');
    await search('学术公众号联盟','advertising.html#alliance');
    await search('数据集对比','datasets.html#catalog');
    await search('CVPR 2027','calendar.html#cvpr2027');
    if(mobile){
      // Simulate an on-screen keyboard that changes the visible area only.
      const visible=await page.evaluate(()=>{
        const v=visualViewport,dlg=document.querySelector('#quick-search');
        Object.defineProperty(v,'height',{value:308,configurable:true});
        Object.defineProperty(v,'offsetTop',{value:12,configurable:true});
        v.dispatchEvent(new Event('resize'));
        const field=dlg.querySelector('input').getBoundingClientRect();
        const list=dlg.querySelector('.quick-body').getBoundingClientRect();
        const foot=dlg.querySelector('.quick-foot').getBoundingClientRect();
        const ok=field.top>=v.offsetTop && list.height>100 && foot.bottom<=v.offsetTop+v.height;
        delete v.height;delete v.offsetTop;
        v.dispatchEvent(new Event('resize'));
        return ok && !dlg.classList.contains('quick-keyboard');
      });
      assert.ok(visible,'search actions fit above the keyboard');
    }
    await field.dispatchEvent('compositionstart');
    await field.press('Enter');
    assert.ok(await dialog.isVisible(),'confirming an IME candidate is not a navigation action');
    await field.dispatchEvent('compositionend');
    await field.fill('ICML');
    await page.waitForFunction(()=>[...document.querySelectorAll('.quick-results a')].slice(0,2).some(a=>a.hash==='#icml2027'));
    assert.equal(requests.length,1);
    await page.keyboard.press('ArrowDown');await ctrl('.quick-results li:first-child a');
    await page.keyboard.press('ArrowUp');await ctrl('#quick-search input');
    await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>scrollY),top);
    assert.equal(new URL(page.url()).search,'','opening the dialog should not replace the host page query');
    await open();await search('ICML 摘要','calendar.html#icml2027-abstract');
    await page.keyboard.press('Enter');
    await page.waitForURL('**/calendar.html#icml2027-abstract');await ctrl('#icml2027-abstract');
    assert.ok(await page.locator('#icml2027 details').evaluate(d=>d.open));
    await open();await search('CVPR 2027','calendar.html#cvpr2027');
    await field.press('Enter');await ctrl('#cvpr2027');
    const schedule=page.locator('#cvpr2027 .conference-schedule');
    // 原生锚点先聚焦，稍后 hashchange 才展开日程。
    await page.waitForSelector('#cvpr2027 .conference-schedule[open]');
    await schedule.locator('summary').click();
    assert.equal(await schedule.evaluate(d=>d.open),false);
    const priorLength=await page.evaluate(()=>history.length);
    await open();await search('CVPR 2027','calendar.html#cvpr2027');
    await results.first().click();await ctrl('#cvpr2027');
    assert.ok(await schedule.evaluate(d=>d.open),'重复选择同一会议也应展开日程');
    assert.equal(await page.evaluate(()=>history.length),priorLength);
    const studioTool=async(value,id)=>{
      const destination='submission.html#'+id;
      await open();await search(value,destination);await results.first().click();
      await page.waitForURL('**/'+destination);
      await page.waitForFunction(id=>{
        const b=document.getElementById(id),r=b.getBoundingClientRect();
        return !b.disabled&&!document.querySelector('dialog[open]') && r.top>0 && r.bottom<innerHeight &&
          b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
      },id,{timeout:5000});
    };
    await studioTool('投稿模板','sub-open-gallery');
    await page.evaluate(()=>{window.sameDraft=true;});
    if(mobile)await page.locator('[data-editor-pane=edit]').click();
    else await page.locator('#sub-expand-editor').click();
    // The same fragment will not fire hashchange when the pane is hidden again.
    await studioTool('投稿模板','sub-open-gallery');
    await studioTool('稿件检查','sub-proof-open');
    await studioTool('我的样式','sub-open-heading-styles');
    assert.equal(await page.locator('#sub-vault-open,#sub-vault').count(),0);
    assert.ok(await page.evaluate(()=>window.sameDraft),'finding tools must preserve the active manuscript');
    await page.goto(base+'metrics.html?sample=entrance&method=max#metric-lab');
    await page.evaluate(()=>{window.keptExperiment=true;});
    await open();await search('VIF','metrics.html#definition-VIF');await results.first().click();
    await page.waitForFunction(()=>document.querySelector('#definition-VIF').open);
    await page.locator('#definition-VIF summary').first().click();
    assert.equal(await page.locator('#definition-VIF').evaluate(el=>el.open),false);
    const sameFormulaURL=page.url();
    await open();await search('VIF','metrics.html#definition-VIF');await field.press('Enter');
    await page.waitForFunction(()=>document.querySelector('#definition-VIF').open,null,{timeout:4000});
    assert.equal(page.url(),sameFormulaURL,'opening the same definition must not reset the current experiment');
    assert.ok(await page.evaluate(()=>window.keptExperiment));
    assert.equal(new URL(page.url()).searchParams.get('method'),'max');
    await page.goto(base+'papers.html');
    await page.keyboard.press('/');await ctrl('#article-search');
    await page.keyboard.press('Control+k');
    assert.ok(!(await dialog.isVisible()),'does not replace editor or search box shortcuts');
    await page.route('**/data/resource-index.json*',route=>route.abort(),{times:1});
    await open();await field.fill('VIF');
    await dialog.locator('[data-quick-retry]').click();
    await results.first().waitFor();assert.match(await results.first().innerText(),/VIF/);
    await field.fill('不存在的检索条目xyz');
    await dialog.getByRole('status').filter({hasText:/没有匹配/}).waitFor({timeout:3000});
    assert.equal(await results.count(),0);
    await field.fill('图像融合');await results.first().waitFor();
    await dialog.locator('[data-quick-all]').click();
    await page.waitForURL(u=>u.pathname==='/resources.html' && u.searchParams.get('q')==='图像融合');
    await page.locator('#resource-search li a').first().waitFor();
    const loaded=requests.length;
    await open();await search('VIF','metrics.html#definition-VIF');
    assert.equal(requests.length,loaded,'the directory and quick search share a single request');
    // A failed module (not just a failed JSON fetch) should not strand a
    // touch reader. Retrying must not require reloading the whole document.
    await page.goto('about:blank');
    const attempts=[];
    await page.route('**/assets/resource-search.js*',route=>{
      attempts.push(route.request().url());
      return attempts.length<=2 ? route.abort() : route.continue();
    });
    await page.goto(base+'resources.html?q=TPAMI&kind='+encodeURIComponent('期刊推荐')+'#resource-search');
    const moduleRetry=page.locator('#resource-search [data-retry]');
    await moduleRetry.waitFor();
    await page.evaluate(()=>{window.sameDirectory=true;});
    const reloadModule=()=>mobile ? moduleRetry.tap() : moduleRetry.click();
    await reloadModule();
    await page.waitForFunction(()=>!document.querySelector('#resource-search [data-retry]').disabled);
    assert.ok(await moduleRetry.isVisible(),'an unsuccessful retry remains repeatable');
    await reloadModule();
    await page.locator('#resource-search a[href="venues.html#venue-tpami"]').waitFor();
    assert.ok(await moduleRetry.isHidden());
    assert.ok(await page.evaluate(()=>window.sameDirectory));
    assert.equal(await page.locator('#resource-query').inputValue(),'TPAMI');
    assert.equal(await page.locator('#resource-kind').inputValue(),'期刊推荐');
    await open();await search('INFFUS','venues.html#venue-information-fusion');
    assert.equal(new Set(attempts).size,3,'avoid reusing a failed module URL');
    assert.equal(attempts.length,3,'the recovered directory and dialog reuse one module');
    assert.equal(requests.length,loaded+1);
    const missing=base+'archived/not-here';
    await page.route(missing,r=>r.fulfill({status:404,contentType:'text/html; charset=utf-8',path:path.resolve(__dirname,'../404.html')}));
    await page.goto(missing);await open();await search('VIF','/metrics.html#definition-VIF');
    assert.deepEqual(errors,[]);
  }finally{await page.close();}
}
(async()=>{
  const local=await serve();let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    for(const mobile of [false,true]) await run(browser,local.url,mobile);
    console.log('PASS: responsive reader controls, on-demand search, focus, deadline links, retry, same-document experiment and nested 404.');
  }finally{await browser?.close();await new Promise(r=>local.server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});

const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {chromium}=require('playwright');
const serve=require('./browser_test_server.cjs');
const {articles}=require('../data/articles.json');

async function exportFile(page,selector) {
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator(selector).click()]);
  return readFile(await file.path(),'utf8');
}
async function checkLiveFocus(browser,base,width) {
  const context=await browser.newContext({viewport:{width,height:780},reducedMotion:'reduce'});
  const reader=await context.newPage(),other=await context.newPage();
  const stars='#article-list [data-bookmark]';
  try {
    await other.goto(base+'papers.html');
    await other.locator(stars).evaluateAll(nodes=>nodes.slice(0,6).forEach(n=>n.click()));
    await reader.goto(base+'papers.html?saved=1');
    await reader.evaluate(()=>document.fonts.ready);
    const star=reader.locator(stars).nth(2);
    const id=await star.getAttribute('data-bookmark');
    const selected=reader.locator('[data-bookmark="'+id+'"]');
    const toggleFirst=async count=>{
      await other.locator(stars).first().evaluate(el=>el.click());
      await reader.waitForFunction(n=>document.querySelectorAll('#article-list [data-bookmark]').length===n,count);
    };
    await selected.evaluate(el=>{el.scrollIntoView({block:'start'});el.focus({preventScroll:true});});
    await toggleFirst(5);
    assert.ok(await selected.evaluate(el=>el===document.activeElement &&
      el.getBoundingClientRect().top>=document.querySelector('.navigation-surface').getBoundingClientRect().bottom-1),
      'removing an earlier bookmark in another tab keeps the current star focused and visible');
    const title=reader.locator('[data-article-id="'+id+'"] .article-title-link');
    await title.evaluate(el=>{el.scrollIntoView({block:'center'});el.focus({preventScroll:true});});
    await toggleFirst(6);
    assert.ok(await title.evaluate(el=>el===document.activeElement),'the title retains focus when a bookmark is added above it');
    const input=reader.locator('#article-search');
    await input.focus();
    await toggleFirst(5);
    assert.ok(await input.evaluate(el=>el===document.activeElement),'a list update must not steal search focus');
    await selected.focus();
    await selected.press('Enter');
    assert.ok(await reader.locator(stars).nth(1).evaluate(el=>el===document.activeElement),'removed item still hands focus to its neighbour');
  }finally {await context.close();}
}
async function check(browser,base,width) {
  const mobile=width<500;
  const options={viewport:{width,height:780},reducedMotion:'reduce',isMobile:mobile,hasTouch:mobile};
  const page=await browser.newPage(options),dest=await browser.newPage(options);
  const issues=[];
  try{
    for (const p of [page,dest]) {
      p.on('pageerror',e=>issues.push(e.message));
      p.on('request',r=>{if(r.method()!=='GET')issues.push('unexpected '+r.method());});
    }
    await page.goto(base+'papers.html');
    const star=page.locator('#article-list [data-bookmark]').first();
    await star.click();
    const first=await star.getAttribute('data-bookmark');
    const last=await page.locator('#page-info option').last().getAttribute('value');
    assert.ok(Number(last)>1);
    await page.locator('#page-info').selectOption(last);
    assert.equal(new URL(page.url()).searchParams.get('page'),last);
    const second=await star.getAttribute('data-bookmark');
    assert.notEqual(first,second);
    await star.click();
    await page.locator('#article-search').fill('查不到的标题xyz');
    assert.equal(await page.locator('#page-info option').count(),1);
    assert.equal(new URL(await page.locator('.archive-global').evaluate(a=>a.href)).searchParams.get('q'),'查不到的标题xyz');
    await page.locator('#reading-list-open').click();
    assert.equal(await page.locator('[data-shelf-total]').innerText(),'2');
    const backup=JSON.parse(await exportFile(page,'[data-shelf-backup]'));
    assert.deepEqual(backup,{format:'mmifusion-bookmarks',version:1,ids:[first,second]});
    const md=await exportFile(page,'[data-shelf-markdown]');
    for(const id of backup.ids) {
      const a=articles.find(a=>a.id===id);
      assert.ok(md.includes(a.date) && md.includes(a.url));
    }
    await page.locator('[data-shelf-view]').click();
    assert.equal(await page.locator('#article-list article').count(),2);
    assert.equal(await page.locator('#article-search').inputValue(),'');
    assert.equal(await page.locator('#saved-only').isChecked(),true);
    await dest.goto(base+'papers.html');
    await dest.locator('#article-list [data-bookmark]').nth(2).click();
    await dest.locator('#reading-list-open').click();
    const read=async data=>dest.locator('[data-shelf-file]').setInputFiles({
      name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))
    });
    const status=dest.locator('[data-shelf-status]');
    await read({format:'other',version:1,ids:[first]});
    await status.filter({hasText:'无法识别'}).waitFor();
    assert.ok(await dest.locator('[data-shelf-merge]').isHidden());
    await read({...backup,ids:[first,first,second,'000000000000']});
    await status.filter({hasText:'可新增 2 篇'}).waitFor();
    assert.ok(await dest.locator('[data-shelf-merge]').evaluate(button=>{
      const box=button.getBoundingClientRect(), panel=button.closest('dialog');
      return box.bottom<=panel.getBoundingClientRect().bottom+1 &&
        box.top>=panel.querySelector('.quick-heading').getBoundingClientRect().bottom;
    }),'the merge action should be visible after choosing a backup');
    assert.match(await status.innerText(),/1 篇不在当前目录/);
    assert.equal(await dest.locator('[data-shelf-total]').innerText(),'1','no changes until confirmed');
    await dest.keyboard.press('Escape');
    await dest.locator('#reading-list-open').click();
    assert.ok(await dest.locator('[data-shelf-merge]').isHidden());
    await read(backup);await dest.locator('[data-shelf-merge]').click();
    assert.equal(await dest.locator('[data-shelf-total]').innerText(),'3');
    await read(backup);await status.filter({hasText:'2 篇已收藏'}).waitFor();
    assert.ok(await dest.locator('[data-shelf-merge]').isHidden());
    await dest.reload();await dest.locator('#saved-only').check();
    assert.equal(await dest.locator('#article-list article').count(),3);
    assert.ok(await dest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await dest.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('quota','QuotaExceededError')};});
    await dest.locator('#reading-list-open').click();
    await read({...backup,ids:[articles[4].id]});await dest.locator('[data-shelf-merge]').click();
    assert.match(await status.innerText(),/关闭页面前请先备份/);
    assert.equal(JSON.parse(await exportFile(dest,'[data-shelf-backup]')).ids.length,4);
    assert.deepEqual(issues,[]);
  }finally{await page.close();await dest.close();}
}
(async()=>{
  const local=await serve();let browser;
  try {
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    for(const width of [320,1340]) {
      await checkLiveFocus(browser,local.url,width);
      await check(browser,local.url,width);
    }
    console.log('PASS: paper page jump, local Markdown and JSON, preview, cancel, deduplication, merge and memory-only backup.');
  }finally{await browser?.close();await new Promise(r=>local.server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});

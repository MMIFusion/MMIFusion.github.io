const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

async function exercise(browser, base, width) {
  const context = await browser.newContext({viewport:{width,height:800}, reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write']});
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const directory = base+'venues.html';
    const errors = [];
    page.on('pageerror', error=>errors.push(error.message));
    const chosen = () => page.locator('#compare-selection button').evaluateAll(chips=>chips.map(chip=>chip.dataset.removeVenue));
    const dialog = page.locator('#compare-dialog');
    const search = page.locator('[data-card-search]');
    await page.goto(directory);
    const cardsFit = cards => cards.every(card => card.scrollWidth <= card.clientWidth + 1 &&
      [...card.querySelectorAll('h2,.venue-fullname,.venue-areas,.tag-list,.card-actions,.source-line')]
        .every(node => node.scrollWidth <= node.clientWidth + 1));
    await page.evaluate(()=>document.fonts.ready);
    assert.ok(await page.locator('.venue-grid .venue-card:visible').evaluateAll(cardsFit));
    assert.ok(await page.locator('#venue-tpami .venue-areas').evaluate(el=>
      el.clientHeight < 2 * parseFloat(getComputedStyle(el).lineHeight)),
      'a short CCF subject must not reserve the space of an entire paragraph');
    assert.equal(await page.locator('#venue-information-fusion .venue-areas span').textContent(),'侧重');
    for (const id of ['tpami','tip','cvpr']) await page.locator('[data-compare="'+id+'"]').check();
    await page.locator('[data-compare="tmm"]').click();
    assert.deepEqual(await chosen(),['tpami','tip','cvpr']);
    assert.equal(await page.locator('[data-compare="tmm"]').isChecked(),false);
    const manage = page.locator('#compare-manage');
    if (await manage.isVisible()) {
      assert.ok((await page.locator('.comparison-bar').boundingBox()).height < 70);
      await manage.click();
    }
    await search.fill('IJCV');
    await page.getByRole('button',{name:'移除 IEEE TIP',exact:true}).click();
    assert.deepEqual(await chosen(),['tpami','cvpr']);
    await page.reload();
    assert.deepEqual(await chosen(),['tpami','cvpr']);
    assert.equal(await search.inputValue(),'IJCV');
    await page.locator('#compare-open').click();
    assert.deepEqual(await dialog.locator('article h2').allTextContents(),['IEEE TPAMI','CVPR']);
    assert.ok(await dialog.locator('article').evaluateAll(cardsFit));
    await page.getByRole('button',{name:'复制对比链接'}).click();
    const link = new URL(await page.evaluate(()=>navigator.clipboard.readText()));
    assert.equal(link.pathname,'/venues.html'); assert.equal(link.hash,'#compare-dialog');
    assert.deepEqual([...link.searchParams],[['compare','tpami,cvpr']]);
    const fresh = await context.newPage();
    await fresh.goto(link.href);
    assert.deepEqual(await fresh.locator('#compare-dialog[open] article h2').allTextContents(),['IEEE TPAMI','CVPR']);
    await fresh.keyboard.press('Escape');
    await fresh.waitForURL(url=>!url.hash);
    assert.equal(await fresh.locator('[data-compare]:checked').count(),2);
    await fresh.close();
    await page.goBack(); await dialog.waitFor({state:'hidden'});
    assert.deepEqual(await chosen(),['tpami','cvpr']);
    await page.goForward(); await dialog.waitFor();
    assert.ok(await dialog.getByRole('button',{name:'关闭对比'}).evaluate(button=>{
      button.click();button.click();return button.closest('dialog').open;
    }),'even two consecutive requests should traverse only one entry');
    await page.waitForURL(url=>url.hash==='' && url.searchParams.get('q')==='IJCV');
    await page.goForward();await dialog.waitFor();
    await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
    await page.waitForURL(url=>url.hash==='' && url.searchParams.get('q')==='IJCV');
    if (await manage.isVisible() && await manage.getAttribute('aria-expanded') === 'false') await manage.click();
    await page.locator('#compare-clear').click();
    await search.fill('加入对比');
    assert.equal(await page.locator('.venue-grid .venue-card:visible').count(),0);
    const allCards = page.locator('.venue-grid .venue-card');
    const grades = await allCards.evaluateAll(cards=>cards.map(card=>JSON.parse(card.dataset.ccf)));
    for (const [query,rank] of [['CCF A','A'],['ＣＣＦ－Ｂ类','B'],['ccfc','C']]) {
      await search.fill(query);
      const total = grades.filter(entry=>entry.includes(rank)).length;
      assert.equal(await page.locator('.directory-count').innerText(),`匹配 ${total} / ${grades.length} 项`);
      assert.equal(await page.locator('.venue-card:visible').count(),Math.min(12,total));
      assert.ok(await page.locator('.venue-card:visible').evaluateAll((cards,r)=>cards.every(card=>JSON.parse(card.dataset.ccf).includes(r)),rank));
    }
    await search.fill('CCF A ECCV');
    assert.equal(await page.locator('.venue-card:visible').count(),0);
    await search.fill('CCF B ECCV');
    assert.equal(await page.locator('.venue-card:visible').getAttribute('id'),'venue-eccv');
    await page.goto(directory+'?q=CCFA#venue-tpami');
    await page.waitForFunction(()=>document.activeElement.id==='venue-tpami');
    assert.equal(await search.inputValue(),'CCFA');
    await search.fill('');
    const next = page.locator('[data-venue-next]').first();
    const firstCard = page.locator('.venue-card:visible').first();
    await next.click();
    const pageTwoId = await firstCard.getAttribute('id');
    await next.click();
    const pageThreeId = await firstCard.getAttribute('id');
    assert.notEqual(pageTwoId,pageThreeId);
    await page.goBack();
    await page.waitForFunction(id=>document.querySelector('.venue-card:not([hidden])')?.id===id,pageTwoId);
    assert.equal(new URL(page.url()).searchParams.get('page'),'2');
    await page.goForward();
    await page.waitForFunction(id=>document.querySelector('.venue-card:not([hidden])')?.id===id,pageThreeId);
    assert.equal(new URL(page.url()).searchParams.get('page'),'3');
    await page.goto(directory+'?compare=unknown,tip,tip#compare-dialog');
    await page.waitForURL(url=>url.searchParams.get('compare')==='tip' && !url.hash);
    assert.deepEqual(await chosen(),['tip']);
    await page.goto(directory+'#venue-concurrency-and-computation-practice-and-experience');
    const longName = page.locator('#venue-concurrency-and-computation-practice-and-experience');
    await longName.waitFor();
    assert.ok(await longName.evaluateAll(cardsFit),'long journal names wrap without clipping');
    assert.equal(await longName.locator('.source-line .source-feedback').count(),1);
    await page.goto(directory+'#venue-%74pami');
    await page.waitForFunction(()=>document.activeElement.id==='venue-tpami');
    assert.deepEqual(errors,[]);
    console.log('PASS: venue comparisons, share, mobile removal, history and search at '+width+'px.');
  } finally {await context.close();}
}
(async()=>{
  const local = await serve();
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
    for(const width of [390,1280]) await exercise(browser,local.url,width);
  } finally {
    await browser?.close();
    await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

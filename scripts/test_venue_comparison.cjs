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
    await dialog.getByRole('button',{name:'关闭对比'}).click();
    await page.waitForURL(url=>url.hash==='' && url.searchParams.get('q')==='IJCV');
    if (await manage.isVisible() && await manage.getAttribute('aria-expanded') === 'false') await manage.click();
    await page.locator('#compare-clear').click();
    await search.fill('加入对比');
    assert.equal(await page.locator('.venue-grid .venue-card:visible').count(),0);
    await search.fill('CCF A');
    assert.ok(await page.locator('.venue-grid .venue-card:visible').count()>0);
    await page.goto(directory+'?compare=unknown,tip,tip#compare-dialog');
    await page.waitForURL(url=>url.searchParams.get('compare')==='tip' && !url.hash);
    assert.deepEqual(await chosen(),['tip']);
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

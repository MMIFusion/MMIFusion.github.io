// Run against a built, locally served site with BASE_URL and a Chromium installation.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

(async () => {
  const base = process.env.BASE_URL || 'http://127.0.0.1:8775/';
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}, reducedMotion:'reduce'});
    const goto = file=>page.goto(new URL(file,base).href);
    const errors = [];
    page.on('pageerror', error=>errors.push(error.message));
    await page.route('https://bsz.saop.cc/**', route=>route.abort());

    for (const [file,id] of [['teams','vlog'],['opportunities','vlog-open']]) {
      await goto(file+'.html?q=unmatched-keyword#'+id);
      await page.waitForFunction(id=>document.activeElement.id===id,id);
      assert.ok(await page.locator('#'+id).isVisible());
      assert.equal(await page.locator('[data-card-search]').inputValue(),'');
      assert.equal(new URL(page.url()).search,'');
      await page.locator('[data-card-search]').fill('missing-value');
      await page.waitForFunction(()=>location.hash==='' && location.search.includes('missing-value'));
      assert.ok(await page.locator('.directory-empty').isVisible());
      await page.evaluate(id=>{location.hash=id;},id);
      await page.waitForFunction(id=>document.activeElement.id===id,id);
      await page.goBack();
      await page.waitForFunction(()=>document.querySelector('[data-card-search]').value==='missing-value');
      assert.ok(await page.locator('.directory-empty').isVisible());
    }

    await page.clock.install({time:new Date('2026-12-02T02:00:00Z')});
    await goto('calendar.html');
    await page.locator('#agenda-month').selectOption('2026-11');
    assert.ok(await page.locator('.agenda-list a').count()>0);
    await page.locator('#calendar-upcoming').check();
    const linkedRows = await page.locator('.agenda-list a').evaluateAll(links=>
      links.map(a=>document.getElementById(a.hash.slice(1))).every(row=>row && !row.hidden));
    assert.ok(linkedRows,'all listed nodes must pass the active deadline filter');
    await page.locator('#calendar-upcoming').uncheck();
    assert.ok(await page.locator('.agenda-list a').count()>0);

    // Hold the first index request open, then let the retry read the real index.
    let firstRequest;
    const received = new Promise(resolve=>{firstRequest = resolve;});
    await page.route('**/data/resource-index.json*', route=>firstRequest(route),{times:1});
    await goto('resources.html?q=VIF');
    const held = await received;
    await page.clock.fastForward(16000);
    const retry = page.locator('#resource-search [data-retry]');
    await retry.waitFor();
    await held.abort().catch(()=>{});
    await retry.click();
    await page.locator('#resource-search a[href="metrics.html#definition-VIF"]').waitFor();
    assert.ok(await retry.isHidden());
    assert.deepEqual(errors,[]);
    console.log('PASS: team/admission anchors and browser history, calendar month filters, stalled resource search and retry.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});

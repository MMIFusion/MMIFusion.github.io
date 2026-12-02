// Run after scripts/build.py with Playwright and CHROME_PATH.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

async function checkChecklist(browser, url) {
  const context = await browser.newContext({viewport:{width:390,height:844}});
  try {
    const first = await context.newPage(), second = await context.newPage();
    const check = (page,name) => page.locator('[data-submission-check="'+name+'"]');
    await first.goto(url);
    await first.evaluate(()=>localStorage.setItem('mmifusion-submission-checks-v1',JSON.stringify({authors:true})));
    await Promise.all([first.reload(), second.goto(url)]);
    assert.ok(await check(first,'authors').isChecked());
    await Promise.all([check(first,'format').check(),check(second,'deadline').check()]);
    const matches = (page,expected) => page.waitForFunction(values=>Object.entries(values).every(([name,value])=>
      document.querySelector('[data-submission-check="'+name+'"]').checked===value),expected);
    for (const page of [first,second]) await matches(page,{authors:true,format:true,deadline:true});
    await check(second,'authors').uncheck();
    await matches(first,{authors:false});
    await first.reload();
    await matches(first,{authors:false,format:true,deadline:true});

    // Failed writes still leave the current form usable, including on a restored page.
    await first.evaluate(()=>{Storage.prototype.setItem=()=>{throw new Error('Storage denied');};});
    await check(first,'files').check();
    await first.evaluate(()=>dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
    assert.ok(await check(first,'files').isChecked());
    assert.equal(await check(second,'files').isChecked(),false);
  } finally {await context.close();}
}

async function checkBeijingMidnight(browser, url) {
  const context = await browser.newContext({timezoneId:'America/New_York',reducedMotion:'reduce'});
  try {
    const page = await context.newPage();
    await page.clock.install({time:new Date('2026-12-31T15:59:45Z')});
    await page.goto(url);
    const detail = page.locator('[data-fortune-date]');
    assert.equal(await detail.getAttribute('datetime'),'2026-12-31');
    const selectedDay = page.locator('[data-day][tabindex="0"]');
    assert.equal(await selectedDay.count(),1);
    await selectedDay.focus();
    for (const [key,expected] of [
      ['ArrowRight','2027-01-01'],['Home','2026-12-28'],['End','2027-01-03'],
      ['ArrowDown','2027-01-10'],['ArrowUp','2027-01-03'],['ArrowLeft','2027-01-02'],
    ]) {
      await page.keyboard.press(key);
      assert.equal(await page.locator('[data-day]:focus').getAttribute('data-day'),expected);
      assert.equal(await selectedDay.getAttribute('aria-pressed'),'true');
      assert.equal(await detail.getAttribute('datetime'),expected);
    }
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('[data-fortune-days] :focus').count(),0);
    await page.locator('[data-month-today]').click();
    await page.clock.fastForward(20000);
    assert.equal(await detail.getAttribute('datetime'),'2027-01-01');
    assert.equal(await page.locator('[data-day][aria-current=date]').getAttribute('aria-pressed'),'true');
    await page.locator('[data-day="2027-01-05"]').click();
    await page.clock.fastForward(86400000);
    assert.equal(await detail.getAttribute('datetime'),'2027-01-05');
    assert.equal(await page.locator('[data-day]:focus').getAttribute('data-day'),'2027-01-05');
    assert.equal(await page.locator('[data-day][aria-current=date]').getAttribute('data-day'),'2027-01-02');
    await page.locator('[data-month-today]').click();
    assert.equal(await detail.getAttribute('datetime'),'2027-01-02');
    for (const [step,expected] of [['-1','2026-12-01'],['1','2027-02-01']]) {
      await page.locator('[data-month-step="'+step+'"]').click();
      await page.clock.fastForward(86400000);
      assert.equal(await detail.getAttribute('datetime'),expected);
      await page.locator('[data-month-today]').click();
    }
  } finally {await context.close();}
}

(async()=>{
  const local = process.env.BASE_URL ? null : await serve();
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
    const url = new URL('fortune.html',process.env.BASE_URL || local.url).href;
    await checkChecklist(browser,url);
    await checkBeijingMidnight(browser,url);
    console.log('PASS: existing checklist migration, simultaneous tabs, denied storage, Beijing New Year, selected date and keyboard focus.');
  } finally {
    await browser?.close();
    if (local) await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

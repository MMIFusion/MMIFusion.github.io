const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

async function readArchive(browser, base, mobile) {
  const page = await browser.newPage({
    viewport: mobile ? {width:390,height:844} : {width:1360,height:850},
    isMobile:mobile, hasTouch:mobile, reducedMotion:'reduce',
  });
  const list = page.locator('#article-list');
  const firstId = () => list.locator('article').first().getAttribute('data-article-id');
  const summary = page.locator('#article-results');
  try {
    await page.goto(new URL('resources.html',base).href);
    await page.goto(new URL('papers.html',base).href);
    await page.locator('.archive-ready').waitFor();
    const first = await firstId();
    await list.locator('[data-bookmark]').first().click();
    const next = page.locator('#next-page');
    if (mobile) await next.tap();
    else {await next.focus();await page.keyboard.press('Enter');}
    await page.waitForURL(url=>url.searchParams.get('page')==='2' && url.hash==='#article-results');
    const second = await firstId();
    assert.notEqual(second,first);
    assert.match(await summary.innerText(),/第 2 \/ \d+ 页/);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'article-results');
    await page.keyboard.press('Tab');
    assert.ok(await list.locator('article').first().locator('.article-title-link').evaluate(a=>a===document.activeElement));

    const shared = page.url();
    await page.goBack();
    assert.equal(new URL(page.url()).pathname,'/papers.html');
    assert.equal(await firstId(),first);
    await page.goForward();
    assert.match(await page.locator('#page-info').innerText(),/^2 \/ \d+$/);
    assert.equal(await firstId(),second);
    await page.goto(new URL('resources.html',base).href);
    await page.goto(shared);
    assert.equal(await firstId(),second);
    await page.waitForFunction(()=>{
      const summary=document.querySelector('#article-results').getBoundingClientRect();
      const nav=document.querySelector('.navigation-surface').getBoundingClientRect();
      return summary.top>=nav.bottom-1 && summary.bottom<=innerHeight;
    });

    await page.locator('#saved-only').check();
    await page.locator('#article-search').fill('a-no-match-keyword');
    await page.getByRole('button',{name:'查看本栏收藏'}).click();
    assert.equal(await page.locator('#saved-only').isChecked(),true);
    assert.equal(await page.locator('#article-search').inputValue(),'');
    assert.equal(await list.locator('article').count(),1);
    assert.equal(await firstId(),first);
    await list.locator('[data-bookmark]').click();
    await page.getByRole('button',{name:'浏览本栏文章'}).click();
    assert.equal(await page.locator('#saved-only').isChecked(),false);
    assert.equal(await list.locator('article').count(),12);
    await page.locator('#saved-only').check();
    await page.locator('#reset-filters').click();
    assert.equal(await page.locator('#saved-only').isChecked(),false);
  } finally {await page.close();}
}

(async()=>{
  const local=await serve();
  let browser;
  try {
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    for (const mobile of [false,true]) await readArchive(browser,local.url,mobile);
    console.log('PASS: keyboard and touch pagination, back/forward, shared result position and bookmark recovery.');
  } finally {
    await browser?.close();
    await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

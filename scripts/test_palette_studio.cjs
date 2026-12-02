const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

async function checkStudio(browser, base, width) {
  const context = await browser.newContext({viewport:{width,height:800},reducedMotion:'reduce',
    permissions:['clipboard-read','clipboard-write']});
  try {
    const page = await context.newPage();
    const file = new URL('palettes.html',base).href;
    const field = page.locator('[data-studio-hex]');
    const share = page.getByRole('button',{name:'复制配色链接'});
    await page.goto(file+'?ref=library#palette-studio');
    await field.fill('#f8c');
    await field.press('Tab');
    assert.equal(await field.inputValue(),'#FF88CC');
    assert.equal(new URL(page.url()).searchParams.get('color'),'FF88CC');
    assert.equal(new URL(page.url()).searchParams.get('ref'),'library');
    await share.click();
    const shared = await page.evaluate(()=>navigator.clipboard.readText());
    assert.equal(shared,file+'?color=FF88CC#palette-studio');
    const count = await page.evaluate(()=>history.length);

    // Keyboard movement preserves the exact dial position, even at zero brightness.
    const ring = page.getByRole('slider',{name:'色盘，色相与饱和度'});
    const brightness = page.locator('[data-studio-l]');
    await ring.press('PageUp');
    await ring.press('ArrowDown');
    await brightness.press('End');
    const beforeBlack = await field.inputValue();
    await brightness.press('Home');
    assert.equal(await field.inputValue(),'#000000');
    assert.equal(await page.evaluate(()=>history.length),count,'dragging and editing do not add history entries');
    const position = await ring.getAttribute('aria-valuetext');
    await page.reload();
    assert.equal(await field.inputValue(),'#000000');
    assert.equal(await ring.getAttribute('aria-valuetext'),position);
    await share.click();
    const blackLink = await page.evaluate(()=>navigator.clipboard.readText());
    const fresh = await context.newPage();
    await fresh.goto(blackLink);
    assert.equal(await fresh.locator('[data-studio-ring]').getAttribute('aria-valuetext'),position);
    await fresh.locator('[data-studio-l]').press('End');
    assert.equal(await fresh.locator('[data-studio-hex]').inputValue(),beforeBlack);
    await fresh.close();

    await page.goto(shared);
    const colorData = await page.locator('[data-studio-copy]').getAttribute('data-copy');
    const colors = colorData.match(/#[\dA-F]{6}/g);
    assert.equal(colors.length,15);
    const downloading = page.waitForEvent('download');
    await page.locator('[data-studio-download]').click();
    const svg = await downloading;
    assert.equal(svg.suggestedFilename(),'mmifusion-FF88CC.svg');
    assert.deepEqual([...((await fs.readFile(await svg.path(),'utf8')).matchAll(/>(#[\dA-F]{6})<\/text>/g))].map(m=>m[1]),colors);
    await page.goBack();
    assert.equal(await field.inputValue(),'#000000');
    await page.goForward();
    assert.equal(await page.locator('[data-studio-copy]').getAttribute('data-copy'),colorData);
    await field.fill('badhex');
    assert.equal(await share.isDisabled(),true);
    assert.equal(new URL(page.url()).searchParams.get('color'),'FF88CC');
    await page.goto(file+'?color=badhex&hsv=wh%2Co%2Cps#palette-studio');
    assert.equal(await field.inputValue(),'#4978AE');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    console.log('PASS: '+width+'px custom palette editing, refresh, clipboard links, black dial position, history and all 15 SVG colors.');
  } finally {await context.close();}
}
(async()=>{
  const local = process.env.BASE_URL ? null : await serve();
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
    for (const width of [390,1280]) await checkStudio(browser,process.env.BASE_URL || local.url,width);
  } finally {
    await browser?.close();
    if (local) await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

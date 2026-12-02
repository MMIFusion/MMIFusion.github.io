// Check shared dataset profiles, keyboard/touch returns and recoverable image errors.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

async function check(browser, base, mobile) {
  const context = await browser.newContext({
    viewport:mobile ? {width:390,height:844} : {width:1280,height:850},
    isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'
  });
  const page = await context.newPage();
  const visit = suffix=>page.goto(new URL('datasets.html'+suffix,base).href);
  const close = page.locator('[data-dataset-close]');
  const dialog = page.locator('#dataset-dialog');
  const focusOn = selector=>page.waitForFunction(s=>document.activeElement?.matches(s),selector);
  const title = id=>'[data-dataset-id="'+id+'"] h3 a';
  try {
    await visit('#dataset=mfnet');await dialog.waitFor();
    if (mobile) await close.tap(); else await page.keyboard.press('Escape');
    await focusOn(title('mfnet'));
    assert.equal(new URL(page.url()).hash,'#dataset-card-mfnet');
    assert.equal(new URL(page.url()).searchParams.get('page'),'4');
    assert.ok(await page.locator(title('mfnet')).evaluate(el=>{
      const rect=el.getBoundingClientRect(),nav=document.querySelector('.navigation-surface').getBoundingClientRect();
      return rect.top>=nav.bottom && rect.bottom<=innerHeight;
    }));
    await page.reload();await focusOn(title('mfnet'));
    const link = page.locator(title('mfnet'));
    await link.click();await dialog.waitFor();await page.goBack();
    await dialog.waitFor({state:'hidden'});await focusOn(title('mfnet'));
    await page.goForward();await dialog.waitFor();
    // Consecutive close requests must traverse just one entry, with underlying cards
    // still inert until the navigation commits.
    assert.ok(await close.evaluate(button=>{
      button.click();button.click();return button.closest('dialog').open;
    }));
    await page.waitForURL(url=>url.hash==='#dataset-card-mfnet');await focusOn(title('mfnet'));

    const adjacent=page.locator(title('vista'));
    await adjacent.click();await dialog.waitFor();
    assert.equal(await page.locator('#dataset-dialog-title').innerText(),'VISTA');
    await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
    await page.waitForURL(url=>url.hash==='#dataset-card-vista');
    await focusOn(title('vista'));

    // Open from a later batch in a sorted list, then refresh inside the dialog.
    // Escape/Back should resume at the original link, including an image trigger.
    await visit('?sort=name#catalog');await page.locator('#dataset-more').click();
    const later=page.locator('#dataset-results > article').nth(17);
    const laterId=await later.getAttribute('data-dataset-id');
    const imageTrigger='[data-dataset-id="'+laterId+'"] .catalog-card-image';
    await page.locator(imageTrigger).click();await dialog.waitFor();await page.reload();await dialog.waitFor();
    if (mobile) await close.tap(); else await page.goBack();
    await dialog.waitFor({state:'hidden'});await focusOn(imageTrigger);
    assert.equal(new URL(page.url()).searchParams.get('page'),'2');
    assert.equal(await page.locator('#dataset-sort').inputValue(),'name');
    await page.keyboard.press('Tab');
    const nextId=await page.locator('#dataset-results > article').nth(18).getAttribute('data-dataset-id');
    await focusOn(title(nextId));

    await visit('?q=TNO#dataset=rgbd1k');await dialog.waitFor();
    await close.click();await focusOn('#dataset-result-count');
    assert.equal(await page.locator('#dataset-search').inputValue(),'TNO');
    assert.equal(await page.locator('[data-dataset-id="rgbd1k"]').count(),0);
    assert.equal(new URL(page.url()).hash,'#dataset-result-count');

    // Only break the lightweight DDL-12 preview. The full-resolution link stays available.
    const previews=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../data/image-previews.json'),'utf8'));
    const original='assets/dataset-catalog/ddl-12.png',previewPath=previews[original].src;
    let offline=true,fullSize=0,holdRequest;
    const loaded=[];
    page.on('request',req=>{
      const target=new URL(req.url());
      if(target.pathname.endsWith('/'+previewPath)) loaded.push(target);
      if(target.pathname.endsWith('/'+original)) fullSize++;
    });
    await page.route('**/'+previewPath+'*',route=>{
      if (holdRequest) {holdRequest(route);holdRequest=null;return;}
      return offline?route.abort():route.continue();
    });
    await visit('#dataset=ddl-12');await dialog.waitFor();
    const figure=dialog.locator('figure').first();
    await figure.scrollIntoViewIfNeeded();
    const retry=figure.getByRole('button',{name:/重新加载/});
    await retry.waitFor();
    assert.equal(await figure.locator('a').first().getAttribute('href'),original);
    offline=false;
    await retry.click();
    const image=figure.locator('img');
    await image.waitFor();await image.evaluate(img=>img.decode());
    assert.equal(await figure.locator('.dataset-image-error').count(),0);
    assert.equal(await retry.count(),0);
    assert.ok(loaded.some(url=>url.searchParams.get('retry')==='1'));
    assert.equal(fullSize,0);

    offline=true;
    const pending=new Promise(resolve=>{holdRequest=resolve;});
    await visit('?q=DDL-12#catalog');
    const card=page.locator('[data-dataset-id="ddl-12"]');
    await card.locator('.catalog-card-image').scrollIntoViewIfNeeded();
    const route=await pending;
    await card.locator('img').evaluate(image=>{
      window.datasetPreviewFailed=new Promise(resolve=>image.addEventListener('error',()=>resolve(image.isConnected),{once:true}));
    });
    await page.locator('#dataset-search').fill('MFNet');await card.waitFor({state:'detached'});
    await route.abort();
    assert.equal(await page.evaluate(()=>window.datasetPreviewFailed),false);
    await page.locator('#dataset-search').fill('DDL-12');
    const retryCard=card.getByRole('button',{name:/重新加载/});
    await retryCard.waitFor();
    await retryCard.click();
    await page.waitForFunction(()=>document.querySelector('.catalog-card .dataset-image-retry')?.getAttribute('aria-disabled')===null);
    offline=false;
    await retryCard.click();
    const thumbnail=card.locator('.catalog-card-image img');
    await thumbnail.waitFor();await thumbnail.evaluate(img=>img.decode());
    assert.equal(await retryCard.count(),0);
    assert.ok(loaded.some(url=>url.searchParams.get('retry')==='2'));
    assert.equal(fullSize,0);

    await visit('#dataset=missing-reader-test');await focusOn('#dataset-message');
    assert.ok(await page.locator('#dataset-message').evaluate(el=>{
      const r=el.getBoundingClientRect();return r.top>=0 && r.bottom<=innerHeight;
    }));
    console.log('PASS: dataset profile returns, filters and image retry at '+(mobile?'390':'1280')+'px.');
  } finally {await context.close();}
}

(async()=>{
  const local=await serve();
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    for(const mobile of [true,false]) await check(browser,local.url,mobile);
  } finally {
    await browser?.close();
    await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

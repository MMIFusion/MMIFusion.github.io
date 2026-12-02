// Exercise document anchors in a short viewport and the custom Pages 404 at a nested URL.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

const targets = [
  ['teams', 'yu-liu'], ['opportunities', 'mifp-admissions'], ['datasets', 'catalog'],
  ['calendar', 'iccv2027'], ['metrics', 'definition-VIF'], ['resources', 'resource-search'],
  ['index', 'popular'], ['about', 'updates'], ['palettes', 'basic-palettes'],
];

async function checkAnchors(browser, base) {
  const page = await browser.newPage({viewport:{width:844,height:390}, reducedMotion:'reduce'});
  try {
    for (const [file,id] of targets) {
      await page.goto(new URL(file+'.html#'+id,base).href);
      await page.evaluate(()=>document.fonts.ready);
      await page.waitForFunction(target=>{
        const top=document.getElementById(target).getBoundingClientRect().top;
        const nav=document.querySelector('.navigation-surface').getBoundingClientRect();
        return top >= nav.bottom-1 && top <= nav.bottom+30;
      },id,{timeout:5000}).catch(err=>{throw Error(file+'#'+id+': '+err.message);});
    }
  } finally {await page.close();}
}

async function checkMissingPage(browser, base, javaScriptEnabled) {
  const page = await browser.newPage({javaScriptEnabled, viewport:{width:390,height:844}});
  try {
    const missing = new URL('archive/old-resource?from=history',base).href;
    await page.route(missing,route=>route.fulfill({status:404,contentType:'text/html; charset=utf-8',
      path:path.resolve(__dirname,'../404.html')}));
    assert.equal((await page.goto(missing)).status(),404);
    const skip=page.locator('.skip-link');
    assert.equal(await skip.evaluate(link=>link.href),missing+'#main');
    await skip.focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(missing+'#main');
    assert.ok(await page.getByRole('heading',{name:'这一页暂时没有找到。'}).isVisible());
    const directory=page.getByRole('link',{name:'搜索学术资源'});
    assert.equal(await directory.evaluate(link=>link.href),new URL('resources.html#resource-search',base).href);
    if (javaScriptEnabled) {
      await page.getByRole('link',{name:'反馈问题'}).click();
      assert.equal(await page.locator('input[name="source"]').inputValue(),'https://mmifusion.github.io/archive/old-resource');
    }
  } finally {await page.close();}
}

(async()=>{
  const local=await serve();
  let browser;
  try {
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    await checkAnchors(browser,local.url);
    await checkMissingPage(browser,local.url,true);
    await checkMissingPage(browser,local.url,false);
    console.log('PASS: nine short-screen document anchors and nested 404 navigation, search and feedback.');
  } finally {
    await browser?.close();
    await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(err=>{console.error(err);process.exitCode=1;});

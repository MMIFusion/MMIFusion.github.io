// Exercise private, per-tab resource recommendations and corrections without submitting to GitHub.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

async function checkPreviewPosition(browser,base) {
  const page=await browser.newPage({reducedMotion:'reduce'});
  try {
    await page.goto(new URL('contribute.html',base).href);
    await page.evaluate(()=>document.fonts.ready);
    const form=page.locator('#contribution-form'),submit=form.locator('[type=submit]');
    await form.locator('[name=title]').fill('TNO');
    await form.locator('[name=source]').fill('https://example.org/paper');
    for(const [width,height] of [[1280,720],[1024,540],[844,390],[768,390],[761,360],[390,844],[320,640]]) {
      await page.setViewportSize({width,height});
      await form.locator('[name=description]').fill('请核对资源名称。'.repeat(height<500?1:60));
      await submit.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      await submit.click();
      const pos=await page.evaluate(()=>{
        const field=document.getElementById('submission-text');
        const rect=s=>document.querySelector(s).getBoundingClientRect();
        return {nav:rect('.navigation-surface').bottom,help:rect('#submission-help').top,
          text:field.getBoundingClientRect().top,scroll:field.scrollTop,actions:rect('#submission-actions').bottom};
      });
      assert.ok(pos.help>=pos.nav-1 && pos.text<height-64,'readable preview start at '+width+'×'+height);
      assert.equal(pos.scroll,0,'show the first line of the generated content');
      assert.ok(pos.actions<=height+1,'copy and handoff buttons visible at '+width);
    }
  } finally {await page.close();}
}

(async()=>{
  const local = process.env.BASE_URL ? null : await serve();
  const base = process.env.BASE_URL || local.url;
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    await checkPreviewPosition(browser,base);
    for (const width of [390, 1440]) {
      const context = await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'});
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', e=>errors.push(e.message));
      const form = page.locator('#contribution-form');
      const title = form.locator('[name=title]'), type = form.locator('[name=type]');
      const source = form.locator('[name=source]'), body = form.locator('[name=description]');
      const output = page.locator('#submission-text'), github = page.locator('#submission-github');
      const submit = form.getByRole('button',{name:'生成投稿内容'});
      const open = (name,link) => {
        const url = new URL('contribute.html',base);
        url.search = new URLSearchParams({source:link,title:name,type:'内容勘误'});
        return page.goto(url.href);
      };
      await open('MFNet','https://example.org/mfnet');
      await type.selectOption('数据集');
      assert.match(await body.getAttribute('placeholder'),/作者/);
      await type.selectOption('内容勘误');
      assert.match(await body.getAttribute('placeholder'),/哪里有误/);
      await body.fill('链接失效，建议更新。\n附项目公开说明。');
      await page.reload();
      assert.equal(await body.inputValue(),'链接失效，建议更新。\n附项目公开说明。');
      const otherTab = await context.newPage();
      await otherTab.goto(page.url());
      assert.equal(await otherTab.locator('#contribution-form textarea').inputValue(),'');
      await otherTab.close();
      await open('TNO','https://example.org/tno');
      assert.equal(await body.inputValue(),'');
      assert.equal(await title.inputValue(),'TNO');
      await page.goBack();
      assert.equal(await source.inputValue(),'https://example.org/mfnet');
      assert.match(await body.inputValue(),/附项目公开说明/);
      await source.fill('ftp://example.org/mfnet');
      await submit.click();
      assert.equal(await source.evaluate(e=>e.validity.customError),true);
      await source.fill('https://example.org/new');
      await submit.click();
      await output.waitFor();
      assert.equal(new URL(await github.getAttribute('href')).searchParams.get('body'),await output.inputValue());
      await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{
        configurable:true,value:{writeText:async()=>{throw Error('denied');}}
      }));
      await page.locator('#submission-copy').click();
      assert.ok(await output.evaluate(e=>e===document.activeElement && e.selectionStart===0 && e.selectionEnd===e.value.length));
      await body.fill('中文资源'.repeat(950));
      assert.equal(await output.isVisible(),false);
      await submit.click();
      assert.equal(new URL(await github.getAttribute('href')).searchParams.has('body'),false);
      assert.match(await page.locator('#submission-help').innerText(),/复制/);
      assert.ok((await output.inputValue()).includes('中文资源'.repeat(950)));
      await form.getByRole('button',{name:'清除本次填写'}).click();
      assert.equal(await body.inputValue(),'');
      assert.equal(await source.inputValue(),'https://example.org/mfnet');
      await page.reload();
      assert.equal(await body.inputValue(),'');
      assert.deepEqual(errors,[]);
      await context.close();
    }
    const blocked = await browser.newPage();
    await blocked.addInitScript(()=>Object.defineProperty(window,'sessionStorage',{get(){throw Error('blocked');}}));
    await blocked.goto(new URL('contribute.html',base).href);
    await blocked.locator('[name=title]').fill('无存储');
    await blocked.locator('[name=source]').fill('https://example.org/new');
    await blocked.locator('textarea[name=description]').fill('仍可生成草稿。');
    await blocked.locator('#contribution-form button[type=submit]').click();
    assert.match(await blocked.locator('#submission-text').inputValue(),/仍可生成草稿/);
    assert.match(await blocked.locator('#contribution-save-note').innerText(),/无法暂存/);
    await blocked.close();
    const missing = await browser.newPage();
    await missing.route('**/assets/contribution.js*',route=>route.abort());
    await missing.goto(new URL('contribute.html',base).href);
    assert.ok(await missing.locator('#contribution-form button[type=submit]').isDisabled());
    const fallback = missing.locator('#contribution-fallback a');
    assert.ok(await fallback.isVisible());
    assert.equal(await fallback.getAttribute('href'),'https://github.com/MMIFusion/MMIFusion.github.io/issues/new');
    await missing.close();
    console.log('PASS: tab-scoped recommendations, independent correction drafts, hints, source validation, manual copy and long GitHub drafts on desktop and mobile.');
  } finally {
    await browser.close();
    if (local) await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

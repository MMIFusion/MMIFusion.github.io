// Check shared dataset profiles, keyboard/touch returns and recoverable image errors.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

async function checkCopyWithoutSite(browser,base) {
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  try{
    await page.route('**/assets/site.js*',r=>r.abort());
    await page.addInitScript(()=>{
      window.copied=[];window.manual=[];
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{
        if(window.denied)throw new Error('denied');
        window.copied.push(value);
      }}});
      window.prompt=(_,value)=>window.manual.push(value);
    });
    const entry=new URL('datasets.html#dataset=tno',base).href;
    await page.goto(entry);
    const copy=page.locator('[data-dataset-copy]');
    await copy.click();
    assert.deepEqual(await page.evaluate(()=>[window.copied,window.manual]),[[entry],[]]);
    await page.evaluate(()=>{window.denied=true;});
    await copy.click();
    assert.deepEqual(await page.evaluate(()=>[window.copied,window.manual]),[[entry],[entry]]);
  }finally{await page.close();}
}

async function checkReadingDestinations(browser,base) {
  // With scripts disabled all 111 profiles are present and their links must
  // already point to a usable destination in the actual paper archive.
  const page=await browser.newPage({javaScriptEnabled:false});
  try {
    await page.goto(new URL('datasets.html',base).href);
    const entries=await page.locator('[data-dataset-id]').evaluateAll(cards=>cards.map(card=>{
      const a=card.querySelector('.dataset-profile-footer a');
      return {name:card.dataset.name,url:a.href,label:a.textContent};
    }));
    const {articles}=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../data/articles.json'),'utf8'));
    const norm=value=>value.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');
    for(const {name,url,label} of entries){
      const target=new URL(url),q=target.searchParams.get('q'),topic=target.searchParams.get('topic');
      assert.equal(target.pathname,'/papers.html');assert.equal(target.hash,'#article-results');
      if(q){
        assert.equal(q,name);assert.ok(label.includes(name));
        assert.ok(articles.some(a=>norm(a.title).includes(norm(name))),name+' should match a real article');
      }else if(topic){
        assert.ok(label.includes(topic) && label.includes('方向'));
        assert.ok(articles.some(a=>a.topics.includes(topic)),name+' should lead to a nonempty topic');
      }else assert.ok(articles.length && label.includes('全部'));
    }
  } finally {await page.close();}
}

async function checkSidebar(browser,base) {
  const page=await browser.newPage({viewport:{width:1024,height:540},reducedMotion:'reduce'});
  try {
    await page.goto(new URL('datasets.html#catalog',base).href);
    await page.evaluate(()=>document.fonts.ready);
    const visible=el=>{
      const r=el.getBoundingClientRect(),nav=document.querySelector('.navigation-surface').getBoundingClientRect();
      return r.top>=nav.bottom && r.bottom<=innerHeight && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    };
    const last=page.locator('[data-dataset-category]').last();
    const metrics=page.locator('.catalog-sidebar-note a');
    for(const [width,height] of [[1024,540],[1280,720]]) {
      await page.setViewportSize({width,height});
      for(const target of [last,metrics]) {
        await target.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
        assert.ok(await target.evaluate(visible),'lower sidebar action within reach at '+height+'px');
      }
    }
    await page.setViewportSize({width:1440,height:900});
    await page.evaluate(()=>scrollBy({top:1400,behavior:'instant'}));
    assert.ok(await page.locator('[data-dataset-category]').first().evaluate(visible),'tall desktop keeps filters pinned');
    assert.ok(await metrics.evaluate(visible),'the pinned sidebar fits entirely');
    const medical=page.locator('[data-dataset-category="4"]');
    await medical.click();
    const title=page.locator('#dataset-results h3 a').first();
    assert.ok(await title.evaluate(visible),'a short category should not leave the reader below the first result');
    const before=await page.evaluate(()=>scrollY);
    await page.locator('[data-dataset-category="0"]').click();
    assert.equal(await page.evaluate(()=>scrollY),before,'switching with results already visible must not move the page');
    await page.evaluate(()=>scrollBy({top:1800,behavior:'instant'}));
    await medical.press('Enter');
    assert.ok(await title.evaluate(visible),'keyboard selection also reveals the first result');
    assert.ok(await page.locator(':focus').evaluate(visible),'keyboard focus stays in view');
  } finally {await page.close();}
}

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
    if(mobile) {
      await visit('#catalog');
      await page.evaluate(()=>document.fonts.ready);
      await page.locator('[data-dataset-category="4"]').tap();
      assert.ok(await page.locator('#dataset-results h3 a').first().evaluate(el=>{
        const r=el.getBoundingClientRect();
        return r.top>=document.querySelector('.navigation-surface').getBoundingClientRect().bottom && r.bottom<=innerHeight;
      }),'the first result should be visible after tapping a category on mobile');
      await page.evaluate(()=>scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
      await page.keyboard.press('/');
      await focusOn('#dataset-search');
      assert.ok(await page.locator('#dataset-search').evaluate(input=>{
        const rect=input.getBoundingClientRect();
        return rect.top>=document.querySelector('.navigation-surface').getBoundingClientRect().bottom && rect.bottom<=innerHeight;
      }),'the search shortcut reveals the entire input below the navigation');
    }
    // Names printed with hyphens should also work after typing them on a phone
    // or pasting Unicode punctuation. The same queries work in the site index.
    const aliases=[['DDL12','ddl-12'],['ＡＷＭＭ‑１００ｋ','awmm-100k'],['M4_SAR','m4-sar'],['MFNet','mfnet']];
    await visit('#catalog');
    const first=page.locator('#dataset-results article').first();
    for(const [q,id] of aliases){
      await page.locator('#dataset-search').fill(q);
      assert.equal(await first.getAttribute('data-dataset-id'),id);
    }
    await page.locator('#dataset-sort').selectOption('name');
    assert.equal(await first.getAttribute('data-name'),'EMS','an explicit A–Z sort overrides relevance');
    await page.locator('#dataset-search').fill('awmm100k 佛山');
    assert.equal(await first.getAttribute('data-dataset-id'),'awmm-100k');
    // Clearing all search terms keeps the original source order.
    await page.locator('[data-dataset-reset]').first().click();
    assert.equal(await first.getAttribute('data-order'),'0');
    await page.goto(new URL('resources.html#resource-search',base).href);
    await page.locator('#resource-search select').selectOption('数据资源');
    for(const [q,id] of aliases){
      await page.locator('#resource-query').fill(q);
      const href='datasets.html#dataset='+id;
      await page.waitForFunction(target=>document.querySelector('#resource-search li a')?.getAttribute('href')===target,href);
    }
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
    await visit('?sort=name#catalog');
    const removals=await page.locator('#dataset-results').evaluateHandle(list=>{
      let removed=0;
      const observer=new MutationObserver(rows=>rows.forEach(row=>{removed+=row.removedNodes.length;}));
      observer.observe(list,{childList:true});
      return ()=>{observer.disconnect();return removed;};
    });
    await page.locator('#dataset-more').click();
    assert.equal(await removals.evaluate(stop=>stop()),0,'loading more datasets must not detach the existing images');
    await removals.dispose();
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

    // Follow actual profile links in both directions: a topic fallback and
    // an indexed name. History should reopen the profile, even on a phone.
    for(const id of ['tno','expomotion']){
      await visit('#dataset='+id);await dialog.waitFor();
      const related=dialog.locator('.dataset-profile-footer a').first();
      const destination=await related.getAttribute('href');
      await related.click();
      await page.waitForURL(new URL(destination,base).href);
      await page.locator('.archive-ready').waitFor();
      assert.ok(await page.locator('#article-list article').count()>0);
      await page.waitForFunction(()=>{
        const rect=document.querySelector('#article-results').getBoundingClientRect();
        return rect.top>=document.querySelector('.navigation-surface').getBoundingClientRect().bottom-1 && rect.bottom<=innerHeight;
      });
      await page.goBack();await dialog.waitFor();
      assert.equal(new URL(page.url()).hash,'#dataset='+id);
    }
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
    await checkCopyWithoutSite(browser,local.url);
    await checkReadingDestinations(browser,local.url);
    await checkSidebar(browser,local.url);
    for(const mobile of [true,false]) await check(browser,local.url,mobile);
  } finally {
    await browser?.close();
    await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

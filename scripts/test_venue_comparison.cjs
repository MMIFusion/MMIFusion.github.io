const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

const pageSize = 30;
const visibleCards = '.venue-grid .venue-card:visible';

// Detail links and the comparison dialog should use the badge color even on
// devices where a Unicode arrow would otherwise use a multicolor emoji font.
function gradeColorsMatch(cards) {
  return cards.length > 0 && cards.every(card=>{
    const ink = getComputedStyle(card.querySelector('.ccf-badge')).backgroundColor;
    const selected = card.querySelector('[data-compare]:checked');
    if (selected && (getComputedStyle(selected).backgroundColor !== ink ||
        getComputedStyle(card).borderTopColor !== ink)) return false;
    return [...card.querySelectorAll('.venue-type,.fit-note strong,a')].every(el=>
      getComputedStyle(el).color===ink &&
      (!el.matches('a') || getComputedStyle(el,'::after').backgroundColor===ink));
  });
}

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
    const ids = await page.locator('.venue-grid .venue-card').evaluateAll(cards=>cards.map(c=>c.id));
    const visibleIds = () => page.locator(visibleCards).evaluateAll(cards=>cards.map(c=>c.id));
    const last = Math.ceil(ids.length/pageSize);
    assert.deepEqual(await visibleIds(),ids.slice(0,pageSize));
    assert.equal(await page.locator('[data-venue-jump]').first().locator('option').count(),last);
    assert.deepEqual(await page.locator('[data-venue-page-label]').allTextContents(),Array(2).fill(`每页 ${pageSize} 项`));
    if(width>=1280)assert.equal(await page.locator(visibleCards).evaluateAll(cards=>
      new Set(cards.map(card=>card.offsetTop)).size),10,'ten rows on the three-column desktop grid');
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
    await fresh.locator('#compare-dialog').evaluate(el=>{el.scrollTop=el.scrollHeight;});
    await fresh.keyboard.press('Escape');
    await fresh.waitForURL(url=>!url.hash);
    assert.equal(await fresh.locator('[data-compare]:checked').count(),2);
    assert.ok(await fresh.locator('[data-card-search]').evaluate(input=>{
      const rect=input.getBoundingClientRect();
      return document.activeElement===input && rect.top>=document.querySelector('.navigation-surface').getBoundingClientRect().bottom &&
        rect.bottom<=innerHeight;
    }),'a shared comparison closes to the visible venue filters');
    await fresh.locator('[data-compare="tip"]').check();
    await fresh.locator('#compare-open').click();
    const reopened=fresh.locator('#compare-dialog[open]');
    assert.equal(await reopened.locator('article').count(),3);
    assert.equal(await reopened.evaluate(el=>el.scrollTop),0,'a new comparison starts at the first card');
    await reopened.evaluate(el=>{el.scrollTop=el.scrollHeight;});
    await fresh.keyboard.press('Escape');
    await reopened.waitFor({state:'hidden'});
    await fresh.locator('#compare-open').click();
    assert.equal(await reopened.evaluate(el=>el.scrollTop),0,'the same comparison also reopens at the top');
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
      assert.equal(await page.locator('.venue-card:visible').count(),Math.min(pageSize,total));
      assert.ok(await page.locator('.venue-card:visible').evaluateAll((cards,r)=>cards.every(card=>JSON.parse(card.dataset.ccf).includes(r)),rank));
      await page.locator(visibleCards).first().locator('.card-actions a').first().hover();
      assert.ok(await page.locator(visibleCards).evaluateAll(gradeColorsMatch),rank+' themed card links');
    }
    for(const [q,id] of [['IEEE‑TIP','tip'],['T-PAMI','tpami'],['T_CSVT','tcsvt']]){
      await search.fill(q);
      assert.deepEqual(await visibleIds(),['venue-'+id],q);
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
    await firstCard.locator('[data-compare]').check();
    await next.click();
    assert.deepEqual(await visibleIds(),ids.slice(pageSize,2*pageSize));
    const pageTwoId = await firstCard.getAttribute('id');
    await firstCard.locator('[data-compare]').check();
    assert.deepEqual(await chosen(),[ids[0],pageTwoId].map(id=>id.slice('venue-'.length)));
    assert.ok(await page.locator(visibleCards).evaluateAll(gradeColorsMatch));
    await page.locator('#compare-open').click();
    await dialog.waitFor();
    assert.ok(await dialog.locator('article').evaluateAll(gradeColorsMatch));
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    assert.equal(new URL(page.url()).searchParams.get('page'),'2');
    await next.click();
    const pageThreeId = await firstCard.getAttribute('id');
    assert.notEqual(pageTwoId,pageThreeId);
    await page.goBack();
    await page.waitForFunction(id=>document.querySelector('.venue-card:not([hidden])')?.id===id,pageTwoId);
    assert.equal(new URL(page.url()).searchParams.get('page'),'2');
    await page.goForward();
    await page.waitForFunction(id=>document.querySelector('.venue-card:not([hidden])')?.id===id,pageThreeId);
    assert.equal(new URL(page.url()).searchParams.get('page'),'3');
    await page.locator('[data-venue-jump]').last().selectOption(String(last));
    assert.deepEqual(await visibleIds(),ids.slice((last-1)*pageSize));
    assert.equal(await next.isDisabled(),true);
    // Page numbers from the old 18-card layout must not override the target venue.
    const linked = ids[pageSize * 3 + 1], oldPage = Math.floor(ids.indexOf(linked)/18) + 1;
    await page.goto(directory+'?page='+oldPage+'#'+linked);
    await page.waitForFunction(id=>document.activeElement.id===id,linked);
    assert.equal(new URL(page.url()).searchParams.get('page'),'4');
    assert.deepEqual(await visibleIds(),ids.slice(3*pageSize,4*pageSize));
    await page.goto(directory+'?page=38');
    assert.equal(new URL(page.url()).searchParams.get('page'),String(last));
    assert.deepEqual(await visibleIds(),ids.slice((last-1)*pageSize));
    await page.goto(directory+'?page=57&compare=eccv,prcv,information-fusion#compare-dialog');
    await dialog.waitFor();
    assert.equal(new URL(page.url()).searchParams.get('page'),String(last));
    assert.ok(await dialog.locator('article').evaluateAll(gradeColorsMatch));
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    assert.deepEqual(await visibleIds(),ids.slice((last-1)*pageSize));
    await search.fill('CCF B');
    assert.equal(new URL(page.url()).searchParams.get('page'),null);
    assert.deepEqual(await visibleIds(),ids.filter((_,i)=>grades[i].includes('B')).slice(0,pageSize));
    assert.deepEqual(await chosen(),['eccv','prcv','information-fusion']);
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
    // Open a comparison after scrolling well past the original card anchor.
    await page.goto(directory+'?compare=tip,cvpr,tpami#venue-tip');
    await page.waitForFunction(()=>document.activeElement.id==='venue-tip');
    await page.evaluate(()=>document.fonts.ready);
    await page.evaluate(()=>scrollBy({top:1200,behavior:'instant'}));
    const beforeCompare=await page.evaluate(()=>scrollY);
    await page.locator('#compare-open').click();
    await dialog.waitFor();
    await page.keyboard.press('Escape');
    await page.waitForFunction(y=>location.hash==='#venue-tip' &&
      document.activeElement.id==='compare-open' && Math.abs(scrollY-y)<=1,beforeCompare);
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
    const landscape=await browser.newPage({viewport:{width:568,height:320},reducedMotion:'reduce',hasTouch:true,isMobile:true});
    await landscape.goto(local.url+'venues.html?compare=tip,cvpr,tpami');
    await landscape.evaluate(()=>document.fonts.ready);
    for(const width of [568,744,844]){
      await landscape.setViewportSize({width,height:320});
      await landscape.evaluate(()=>scrollTo({top:2100,behavior:'instant'}));
      const manage=landscape.locator('#compare-manage');
      await manage.tap();
      for(const selector of ['#compare-manage','#compare-open','#compare-clear']){
        assert.ok(await landscape.locator(selector).evaluate(el=>{
          const r=el.getBoundingClientRect(),top=document.querySelector('.navigation-surface').getBoundingClientRect().bottom;
          return r.top>=top && r.bottom<=innerHeight && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }),selector+' reachable when expanded at '+width);
      }
      await manage.tap();
    }
    await landscape.close();
  } finally {
    await browser?.close();
    await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

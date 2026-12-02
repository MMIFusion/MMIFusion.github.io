// Run after scripts/build.py; BASE_URL and CHROME_PATH may override the local defaults.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

(async () => {
  const local = process.env.BASE_URL ? null : await serve();
  let browser;
  try {
    const base = process.env.BASE_URL || local.url;
    browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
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

    // Traversing an in-document anchor restores the query, category and results together.
    await goto('resources.html?q=VIF&kind='+encodeURIComponent('评估指标'));
    const vifLink = page.locator('#resource-search a[href="metrics.html#definition-VIF"]');
    await vifLink.waitFor();
    await page.locator('.skip-link').focus();
    await page.keyboard.press('Enter');
    await page.locator('#resource-search select').selectOption('数据资源');
    await page.locator('#resource-query').fill('MFNet');
    const datasetLink = page.locator('#resource-search a[href="datasets.html#dataset=mfnet"]');
    await datasetLink.waitFor();
    await page.goBack();
    await vifLink.waitFor();
    assert.equal(await page.locator('#resource-query').inputValue(),'VIF');
    assert.equal(await page.locator('#resource-search select').inputValue(),'评估指标');
    await page.goForward();
    await datasetLink.waitFor();
    assert.equal(await page.locator('#resource-query').inputValue(),'MFNet');

    // Two same-origin documents click in one turn, before either receives a
    // storage event. Both article IDs and both sets of stars must survive.
    await page.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
    await goto('papers.html');
    await page.evaluate(()=>{
      const other = document.createElement('iframe');
      other.id = 'other-papers';
      other.src = 'papers.html';
      other.hidden = true;
      document.body.append(other);
    });
    const other = page.frameLocator('#other-papers');
    await other.locator('#page-info').filter({hasText:'1 /'}).waitFor({state:'attached'});
    const ids = await page.evaluate(()=>{
      const first = document.querySelector('[data-bookmark]');
      const second = document.querySelector('#other-papers').contentDocument.querySelectorAll('[data-bookmark]')[1];
      first.click();second.click();
      return [first.dataset.bookmark,second.dataset.bookmark];
    });
    await page.waitForFunction(ids=>{
      const documents = [document,document.querySelector('#other-papers').contentDocument];
      return ids.every(id=>documents.every(doc=>
        doc.querySelector('[data-bookmark="'+id+'"]').getAttribute('aria-pressed')==='true'));
    },ids);
    await page.locator('#saved-only').check();
    assert.equal(await page.locator('#article-list > article').count(),2);
    await other.locator('[data-bookmark="'+ids[0]+'"]').evaluate(button=>button.click());
    await page.waitForFunction(()=>document.querySelectorAll('#article-list > article').length===1);
    assert.equal(await page.locator('#article-list [data-bookmark]').getAttribute('data-bookmark'),ids[1]);

    await page.reload();
    assert.equal(await page.locator('#article-list [data-bookmark]').getAttribute('data-bookmark'),ids[1]);
    await goto('index.html');
    const homeStar = page.locator('[data-bookmark]:visible').first();
    const homeId = await homeStar.getAttribute('data-bookmark');
    await page.evaluate(id=>{
      localStorage.clear();
      localStorage.setItem('mmifusion-bookmarks-v1',JSON.stringify([id]));
    },homeId);
    await page.reload();
    assert.equal(await homeStar.getAttribute('aria-pressed'),'true','existing bookmarks still appear on the homepage');
    await homeStar.click();
    await goto('papers.html?saved=1');
    assert.equal(await page.locator('#article-list > article').count(),0,'cancelling a legacy bookmark survives navigation');
    await goto('index.html');
    await homeStar.click();
    await goto('papers.html?saved=1');
    assert.equal(await page.locator('#article-list [data-bookmark]').getAttribute('data-bookmark'),homeId);

    // A restored page can have missed storage events while it was frozen.
    const restoredId = ids.find(id=>id!==homeId);
    await page.evaluate(id=>{
      localStorage.setItem('mmifusion-bookmarks-v1',JSON.stringify([id]));
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    },restoredId);
    assert.deepEqual((await page.locator('#article-list [data-bookmark]').evaluateAll(
      buttons=>buttons.map(button=>button.dataset.bookmark))).sort(),[homeId,restoredId].sort());

    const privatePage = await browser.newPage();
    try {
      await privatePage.addInitScript(()=>Object.defineProperty(window,'localStorage',{
        get(){throw new DOMException('Storage disabled','SecurityError');}
      }));
      await privatePage.goto(new URL('papers.html',base).href);
      await privatePage.locator('#article-list [data-bookmark]').first().click();
      await privatePage.locator('#saved-only').check();
      const sessionStar = privatePage.locator('#article-list [data-bookmark]');
      assert.equal(await sessionStar.count(),1);
      await sessionStar.click();
      await privatePage.locator('#empty-results').waitFor();
    } finally { await privatePage.close(); }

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
    await page.locator('#resource-query').fill('');
    await page.locator('#resource-query').fill('VIF');
    assert.match(await page.locator('#resource-search [role=status]').innerText(),/正在加载/);
    await page.clock.fastForward(16000);
    const retry = page.locator('#resource-search [data-retry]');
    await retry.waitFor();
    await held.abort().catch(()=>{});
    await retry.click();
    await page.locator('#resource-search a[href="metrics.html#definition-VIF"]').waitFor();
    assert.ok(await retry.isHidden());
    assert.deepEqual(errors,[]);
    console.log('PASS: team/admission anchors and browser history, calendar month filters, resource search history and retry, concurrent saves and removals.');
  } finally {
    await browser?.close();
    if (local) await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

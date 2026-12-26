const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');
const {syncedAt,articles} = require('../data/articles.json');
const {records} = require('../data/article-stats.json');

// The archive sync time belongs to the dataset. Changing the visible articles
// or the reader's time zone must leave this Beijing time unchanged.
async function checkSyncTime(summary, expected) {
  const time=summary.locator('time[data-article-sync]');
  assert.equal(await time.count(),1);
  assert.ok(await time.isVisible(),'The results summary displays the sync time');
  const iso=await time.getAttribute('datetime'), text=await time.innerText();
  assert.match(iso,/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?\+08:00$/);
  assert.ok(Number.isFinite(Date.parse(iso)));
  assert.equal(Date.parse(iso),Date.parse(syncedAt),'The displayed time comes from the published archive');
  assert.match(await summary.innerText(),/北京时间/);
  assert.ok(await time.evaluate(t=>!t.closest('[aria-live], [role="status"]')),
    'Pagination should only announce the changed count, not repeat the sync time');
  const [date,clock]=iso.split('T'), [y,m,d]=date.split('-');
  assert.match(text,new RegExp(y+'(?:年|[./-])\\s*0?'+Number(m)+'(?:月|[./-])\\s*0?'+Number(d)+'(?:日)?\\s+'+clock.slice(0,5)),
    'The date and minute shown agree with the +08:00 time');
  const stamp={iso,text};
  if (expected) assert.deepEqual(stamp,expected);
  return stamp;
}

// Use real text rectangles so an element that merely wraps an overflowing
// line or overlaps the pager does not pass just because its outer box fits.
async function checkSummaryLayout(summary) {
  const layout=await summary.evaluate(el=>{
    const lines=[], walker=document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while(walker.nextNode()) {
      if(!walker.currentNode.textContent.trim()) continue;
      const range=document.createRange(); range.selectNodeContents(walker.currentNode);
      for(const r of range.getClientRects()) {
        if(r.width && r.height) lines.push([r.left,r.top,r.right,r.bottom]);
      }
    }
    const row=el.getBoundingClientRect();
    return {lines, left:Math.max(0,row.left),right:Math.min(innerWidth,row.right)};
  });
  for(const [i,[l,t,r,b]] of layout.lines.entries()) {
    assert.ok(l>=layout.left-1 && r<=layout.right+1,'Summary text fits within the result row');
    for(const [ll,tt,rr,bb] of layout.lines.slice(i+1))
      assert.ok(Math.min(r,rr)-Math.max(l,ll)<1 || Math.min(b,bb)-Math.max(t,tt)<1,'Summary text does not overlap');
  }
}

async function checkStaticSummary(browser,base) {
  const page=await browser.newPage({javaScriptEnabled:false,viewport:{width:320,height:740},timezoneId:'America/Los_Angeles'});
  try {
    await page.goto(new URL('papers.html',base).href);
    const summary=page.locator('#article-results');
    const stamp=await checkSyncTime(summary);
    for(const width of [320,768,1024,1440]) {
      await page.setViewportSize({width,height:740});
      await checkSyncTime(summary,stamp);
      await checkSummaryLayout(summary);
    }
  } finally {await page.close();}
}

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
    const stamp=await checkSyncTime(summary);
    await checkSummaryLayout(summary);
    const first = await firstId();
    const stats = list.locator('.article-stat-wrap').nth(5);
    const panel=stats.locator('.article-stat-panel');
    if(mobile){
      const toggle=stats.locator('.article-stat-toggle');
      await toggle.tap();assert.ok(await panel.isVisible());
      await toggle.tap();assert.ok(await panel.isHidden());
    }else{
      // 底部的题目向上显示数据，移开时立即消失，不推移列表。
      const title=stats.locator('.article-title-link');
      await title.evaluate(el=>scrollBy({top:el.getBoundingClientRect().bottom-innerHeight+28,behavior:'instant'}));
      const rect=await title.evaluate(el=>el.getClientRects()[0].toJSON());
      await page.mouse.move(rect.left+8,rect.top+8);
      await panel.waitFor({state:'visible'});
      const box=await panel.boundingBox();
      assert.ok(box.y>=await page.locator('.navigation-surface').evaluate(el=>el.getBoundingClientRect().bottom));
      assert.ok(box.y+box.height<=rect.top);
      await page.mouse.move(2,rect.top);
      await panel.waitFor({state:'hidden'});
      assert.equal(await title.evaluate(el=>el.getClientRects()[0].top),rect.top);
    }
    await list.locator('[data-bookmark]').first().click();
    const next = page.locator('#next-page');
    if (mobile) await next.tap();
    else {await next.focus();await page.keyboard.press('Enter');}
    await page.waitForURL(url=>url.searchParams.get('page')==='2' && url.hash==='#article-results');
    const second = await firstId();
    await checkSyncTime(summary,stamp);
    assert.notEqual(second,first);
    assert.match(await summary.innerText(),/第 2 \/ \d+ 页/);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'article-results');
    await page.keyboard.press('Tab');
    assert.ok(await list.locator('article').first().locator('.article-title-link').evaluate(a=>a===document.activeElement));

    const shared = page.url();
    await page.goBack();
    assert.equal(new URL(page.url()).pathname,'/papers.html');
    assert.equal(await firstId(),first);
    await checkSyncTime(summary,stamp);
    await page.goForward();
    assert.equal(await page.locator('#page-info').inputValue(),'2');
    assert.match(await page.locator('#page-info option:checked').textContent(),/^2 \/ \d+$/);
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
    await checkSyncTime(summary,stamp);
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
    await checkSyncTime(summary,stamp);
    assert.equal(await page.locator('#saved-only').isChecked(),false);
  } finally {await page.close();}
}

// 以导出记录为准，核对名次、横条和文章链接。桌面和手机都应是一篇一行。
async function checkRankings(page) {
  const byId=new Map(articles.map(article=>[article.id,article]));
  let colors;
  for (const key of ['reads','likes','shares','watching']) {
    await page.locator('[data-rank-tab="'+key+'"]').click();
    const expected=records.filter(r=>r[key]!=null).sort((a,b)=>
      b[key]-a[key] || b.reads-a.reads || (a.id<b.id?-1:a.id>b.id?1:0)).slice(0,10);
    const rows=await page.locator('#rank-'+key+' .rank-card:visible').evaluateAll(cards=>cards.map(row=>{
      const find=selector=>row.querySelector(selector);
      const box=row.getBoundingClientRect(), title=find('h3 a'), badge=find('.rank-badge');
      const track=find('.rank-track').getBoundingClientRect();
      return {
        id:row.dataset.rankId, rank:Number(badge.textContent), value:Number(row.dataset.rankValue),
        badge:badge.querySelector('use').getAttribute('href'),wrap:getComputedStyle(title).textWrapStyle,
        medal:getComputedStyle(badge.querySelector('use')).color,
        bar:getComputedStyle(find('.rank-track i')).backgroundImage,
        number:getComputedStyle(find('.rank-badge span')).color,
        statistic:getComputedStyle(find('.rank-counts strong')).color,
        title:title.textContent, urls:[title.href,find('.rank-actions a').href,find('[data-share-url]').dataset.shareUrl],
        top:box.top, bottom:box.bottom, left:track.left, width:track.width,
        fill:find('.rank-track i').getBoundingClientRect().width,
        fits:[row,find('h3'),find('.rank-actions')].every(n=>n.scrollWidth<=n.clientWidth+1 && n.scrollHeight<=n.clientHeight+1)
      };
    }));
    assert.equal(rows.length,expected.length,key);
    const palette=rows.map(row=>row.medal);
    assert.equal(new Set(palette).size,rows.length,'不同名次使用不同颜色');
    if(colors)assert.deepEqual(palette,colors,'切换榜单时保持名次配色');
    colors=palette;
    rows.forEach((row,i)=>{
      const record=expected[i], article=byId.get(record.id);
      assert.equal(row.rank,i+1);
      const expectedBadge=i===0?'gold':i<3?'medal':i<6?'ribbon':'step';
      assert.equal(row.badge,'#rank-'+expectedBadge);
      assert.ok(row.bar.includes(row.medal),'进度条与徽章同色');
      assert.equal(row.number,row.statistic,'名次与主数值同色');
      assert.equal(row.wrap,'auto',key+' titles fill the current line before wrapping');
      assert.equal(row.id,article.id);
      assert.equal(row.title,article.title);
      assert.ok(row.urls.every(url=>url===article.url));
      assert.equal(row.value,record[key]);
      assert.ok(row.fits && (!i || row.top>=rows[i-1].bottom-1),key+' single column');
      assert.ok(row.width>0 && Math.abs(row.left-rows[0].left)<1 && Math.abs(row.width-rows[0].width)<1);
      assert.ok(Math.abs(row.fill-row.width*row.value/(expected[0][key]||1))<1,key+' proportional bar');
    });
  }
}

async function checkHomeReading(browser, base, mobile) {
  const context = await browser.newContext({viewport:mobile ? {width:390,height:844} : {width:1360,height:850}, isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
  try {
    const page = await context.newPage();
    await page.goto(base);
    assert.ok(await page.locator('main a[href^="papers.html?"]').evaluateAll(links=>
      links.length>0 && links.every(a=>a.hash==='#article-results')));
    await page.locator('#home-search').fill('武汉大学 AD‑SRF');
    await page.locator('#home-search').press('Enter');
    await page.waitForURL(url=>url.pathname.endsWith('/papers.html') && url.hash==='#article-results');
    const found=page.locator('#article-list .article-title-link').filter({hasText:'AD-SRF'}).first();
    await found.waitFor();
    await page.evaluate(()=>document.fonts.ready);
    assert.ok(await found.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return r.top>=document.querySelector('.navigation-surface').getBoundingClientRect().bottom-1 && r.bottom<=innerHeight;
    }),'a search from home puts the matching headline in view');
    for(const q of ['AD_SRF','adsrf','ＡＤ－ＳＲＦ']){
      await page.locator('#article-search').fill(q);
      assert.ok(await found.isVisible(),q);
    }
    await page.locator('#article-search').fill('HyCycleAlign');
    assert.match(await page.locator('#article-list').innerText(),/Hy-CycleAlign/i);
    await page.goto(new URL('index.html#reading',base).href);
    const tab = page.locator('[data-reading-tab="fusion"]');
    if (mobile) await tab.tap();
    else {await page.locator('[data-reading-tab="latest"]').focus();await page.keyboard.press('ArrowRight');}
    const group = page.locator('#reading-fusion');
    await group.waitFor();
    const save = group.locator('.reading-save').first(), id = await save.getAttribute('data-bookmark');
    await save.click();
    assert.ok(await page.locator('[data-bookmark="'+id+'"]').evaluateAll(buttons=>buttons.every(b=>b.getAttribute('aria-pressed')==='true')));
    const share = page.url();
    assert.equal(new URL(share).searchParams.get('reading'),'fusion');
    const expected = Number(await tab.locator('span').innerText());
    await page.reload();
    assert.equal(await tab.getAttribute('aria-pressed'),'true');
    assert.equal(await save.getAttribute('aria-pressed'),'true');
    await group.locator('.reading-archive').click();
    await page.waitForURL(url=>url.pathname.endsWith('/papers.html') && url.hash==='#article-results');
    assert.equal(await page.locator('#topic-filter').inputValue(),'图像融合');
    assert.equal(await page.locator('[data-section="论文解读"]').getAttribute('aria-pressed'),'true');
    assert.ok((await page.locator('#result-count').innerText()).includes('共 '+expected+' 篇'));
    await page.goBack();await group.waitFor();
    const saved = await context.newPage();
    await saved.goto(new URL('papers.html?saved=1#article-results',base).href);
    await saved.locator('#article-list [data-bookmark="'+id+'"]').click();
    await page.waitForFunction(id=>document.querySelector('[data-bookmark="'+id+'"]').getAttribute('aria-pressed')==='false',id);
    await saved.close();
    await checkRankings(page);
    await page.locator('[data-rank-tab="likes"]').click();
    await page.reload();
    assert.equal(await page.locator('[data-rank-tab="likes"]').getAttribute('aria-pressed'),'true');
    assert.equal(await tab.getAttribute('aria-pressed'),'true');
    assert.equal(new URL(page.url()).hash,'#popular');
    await page.locator('[data-rank-tab="reads"]').click();
    assert.equal(new URL(page.url()).searchParams.has('rank'),false);
    await page.goto(new URL('index.html?reading=unknown#reading',base).href);
    assert.equal(await page.locator('[data-reading-tab="latest"]').getAttribute('aria-pressed'),'true');
    await page.goto(new URL('index.html#reading-benchmark',base).href);
    assert.ok(await page.locator('#reading-benchmark').isVisible());
  } finally {await context.close();}
}

(async()=>{
  const local=await serve();
  let browser;
  try {
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    await checkStaticSummary(browser,local.url);
    for (const mobile of [false,true]) {
      await readArchive(browser,local.url,mobile);
      await checkHomeReading(browser,local.url,mobile);
    }
    console.log('PASS: keyboard and touch pagination, back/forward, shared result position and bookmark recovery; stable sync timestamp with/without JavaScript and narrow-screen layout.');
  } finally {
    await browser?.close();
    await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

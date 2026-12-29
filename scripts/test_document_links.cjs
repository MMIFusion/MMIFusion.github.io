// Exercise document anchors in a short viewport and the custom Pages 404 at a nested URL.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

const targets = [
  ['teams', 'yu-liu'], ['opportunities', 'mifp-admissions'], ['datasets', 'catalog'],
  ['calendar', 'iccv2027'], ['calendar', 'conference-directory'], ['metrics', 'definition-VIF'], ['resources', 'resource-search'],
  ['index', 'popular'], ['about', 'updates'], ['palettes', 'basic-palettes'], ['advertising','alliance'],
  ['advertising','recommended-accounts'],
];

async function checkLongPageTurns(browser,base) {
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'no-preference'});
  try {
    for(const [file,control,first] of [
      ['venues','[data-venue-next]','[data-venue-pagination]'],
      ['palettes','#basic-palettes [data-palette-next]','#basic-palettes [data-palette-pagination]'],
      ['palettes','#combined-palettes [data-palette-next]','#combined-palettes [data-palette-pagination]'],
      ['papers','#next-page','#article-results']
    ]){
      await page.goto(new URL(file+'.html',base).href);
      await page.evaluate(()=>document.fonts.ready);
      const bottom=page.locator(control).last();
      await bottom.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      assert.ok(await page.locator(first).first().evaluate(el=>el.getBoundingClientRect().top < -innerHeight));
      await bottom.click();
      const arrived=await page.locator(first).first().evaluate(async el=>{
        await new Promise(requestAnimationFrame);
        const box=el.getBoundingClientRect();
        return el===document.activeElement && box.top>=document.querySelector('.navigation-surface').getBoundingClientRect().bottom-1 &&
          box.bottom<=innerHeight;
      });
      assert.ok(arrived,control+' should land below the fixed header without animating through the new page');
    }
  }finally{await page.close();}
}

async function checkAnchors(browser, base) {
  const page = await browser.newPage({viewport:{width:844,height:390}, reducedMotion:'reduce'});
  let returnIcon;
  try {
    for (const [file,id] of targets) {
      await page.goto(new URL(file+'.html#'+id,base).href);
      await page.evaluate(()=>document.fonts.ready);
      await page.waitForFunction(target=>{
        const top=document.getElementById(target).getBoundingClientRect().top;
        const nav=document.querySelector('.navigation-surface').getBoundingClientRect();
        return top >= nav.bottom-1 && top <= nav.bottom+30;
      },id,{timeout:5000}).catch(err=>{throw Error(file+'#'+id+': '+err.message);});
      const icon=await page.locator('.back-to-top svg').evaluate(svg=>{
        const disc=getComputedStyle(svg.querySelector('.return-disc'));
        // Each anchor has a different reading position. Compare only the static drawing.
        const drawing=svg.cloneNode(true);
        drawing.querySelector('.return-progress').removeAttribute('stroke-dashoffset');
        return [drawing.outerHTML,disc.fill,disc.stroke,getComputedStyle(svg.querySelector('.return-arrow')).stroke,
          getComputedStyle(svg.querySelector('.return-progress')).stroke];
      });
      returnIcon ??= icon;
      assert.deepEqual(icon,returnIcon,'same return icon at '+file+'#'+id);
    }
  } finally {await page.close();}
}

async function checkDirectory(browser, base) {
  const page = await browser.newPage({viewport:{width:390,height:844}, reducedMotion:'reduce'});
  try {
    await page.goto(new URL('resources.html#resource-search',base).href);
    const input = page.locator('#resource-query');
    const first = page.locator('#resource-search li a').first();
    for (const [query, target] of [
      ['VIF','metrics.html#definition-VIF'], ['MI','metrics.html#definition-MI'],
      ['我要投稿','submission.html'], ['自定义色盘','palettes.html#palette-studio'],
      ['组会配色','palettes.html#combined-palettes'], ['保存的文章','papers.html?saved=1'],
      ['优质公众号推荐','advertising.html#recommended-accounts'],
      ['arXiv每日学术速递','advertising.html#account-arxivdaily'], ['空天视觉智能','advertising.html#account-aerial'],
      ['遥感与深度学习','advertising.html#account-rsdl'], ['底层视觉社区','advertising.html#account-lowlevelcv'],
      ['小白学视觉','advertising.html#account-xiaobai'],
    ]) {
      await input.fill(query);
      await page.waitForFunction(href=>document.querySelector('#resource-search li a')?.getAttribute('href')===href,target);
    }
    await page.locator('#resource-kind').selectOption('站内服务');
    await input.fill('内容更新日志');
    await first.click();
    await page.waitForURL(new URL('about.html#updates',base).href);
    await page.goBack();
    assert.equal(await input.inputValue(),'内容更新日志');
    assert.equal(await page.locator('#resource-kind').inputValue(),'站内服务');
    await page.goto(new URL('advertising.html#alliance',base).href);
    const names=page.locator('#alliance .alliance-members strong');
    assert.deepEqual(await names.allTextContents(),['多模态信息融合','Xbotics具身智能实验室','视觉语言导航']);
    await page.evaluate(()=>document.fonts.ready);
    assert.ok(await page.locator('#alliance img').evaluateAll(images=>
      images.length===3 && images.every(i=>i.complete && i.naturalWidth>0 && i.naturalWidth===i.naturalHeight)));
    const cards=page.locator('#alliance + #recommended-accounts .account-card');
    const accounts=require('../data/community.json').recommendedAccounts;
    assert.deepEqual(await cards.locator('h3').allTextContents(),
      ['arXiv 每日学术速递','空天视觉智能','遥感与深度学习','底层视觉社区','小白学视觉']);
    assert.equal(await page.locator('#recommended-accounts + .cooperation-grid').count(),1);
    await cards.locator('img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
    for(const [i,account] of accounts.entries()){
      const card=cards.nth(i);
      assert.equal(await card.locator('img').evaluate(img=>img.dataset.originalSrc||img.getAttribute('src')),
        'assets/recommended-accounts/'+account.avatar);
      assert.equal(await card.locator('p').textContent(),account.description);
      assert.equal(await card.locator('button').getAttribute('data-copy'),account.name);
      assert.deepEqual(await card.locator('a').evaluateAll(links=>links.map(a=>a.href)),account.website?[account.website]:[]);
    }
    for(const width of [320,375,376,390,420,421,620,621,768,820,821,980,1160,1161,1440]){
      await page.setViewportSize({width,height:840});
      assert.ok(await cards.evaluateAll(items=>{
        const baseline=items[0].querySelector('button').getBoundingClientRect().bottom;
        return items.every(card=>{
          const rect=card.getBoundingClientRect(),image=card.querySelector('img');
          const heading=card.querySelector('h3').getBoundingClientRect();
          const link=card.querySelector('a')?.getBoundingClientRect(),copy=card.querySelector('button').getBoundingClientRect();
          const separate=box=>box.right<=copy.left+1 || box.bottom<=copy.top+1 || box.top>=copy.bottom-1;
          return image.naturalWidth>0 && image.naturalWidth===image.naturalHeight &&
            rect.left>=0 && rect.right<=innerWidth && card.scrollWidth<=card.clientWidth+1 &&
            copy.width>=40 && copy.height>=40 && separate(heading) && (!link || separate(link)) &&
            (innerWidth<=1160 || Math.abs(copy.bottom-baseline)<1);
        });
      }),'推荐卡片头像可见，名称、官网与复制按钮互不遮挡，宽屏操作区对齐 '+width);
      assert.ok(await names.evaluateAll(items=>{
        const rects=items.map(i=>i.getBoundingClientRect());
        return rects.every((r,i)=>r.width>0 && r.left>=0 && r.right<=innerWidth &&
          (!i || r.left>=rects[i-1].right) && r.height<=parseFloat(getComputedStyle(items[i]).lineHeight)*2+1);
      }),'three readable, separate account labels at '+width);
    }
    await page.goto(new URL('palettes.html#palette-showcase',base).href);
    assert.equal((await page.locator('.studio-native-trigger').textContent()).trim(),'取色');
    assert.equal(await page.locator('[data-studio-picker]').getAttribute('type'),'color');
    const track = page.locator('#palette-gallery-track');
    await track.focus();
    const top = await page.evaluate(()=>window.scrollY);
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(()=>document.querySelector('#palette-gallery-track').scrollLeft > 0);
    assert.equal(await page.evaluate(()=>window.scrollY),top);
    await page.goto(new URL('about.html#updates',base).href);
    for (const width of [1440,390]) {
      await page.setViewportSize({width,height:844});
      await page.evaluate(()=>scrollTo({top:1050,behavior:'instant'}));
      await page.locator('.back-to-top').waitFor({state:'visible'});
      const checkProgress=()=>page.waitForFunction(()=>{
        const value=scrollY/(document.documentElement.scrollHeight-innerHeight);
        const ring=document.querySelector('.return-progress');
        const bar=document.querySelector('.reading-progress>span');
        return Math.abs(Number(ring.getAttribute('stroke-dashoffset'))+value-1)<.002 &&
          Math.abs(Number(bar.style.getPropertyValue('--reading-progress'))-value)<.002;
      },null,{timeout:3000});
      await checkProgress();
      const archive=page.locator('#updates details').first();
      await archive.evaluate(el=>{el.open=true;});
      await checkProgress();
      await archive.evaluate(el=>{el.open=false;});
      await page.evaluate(()=>scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
      await checkProgress();
      assert.ok(Number(await page.locator('.return-progress').getAttribute('stroke-dashoffset'))<.002);
      await page.locator('.back-to-top').focus();
      await page.keyboard.press('Enter');
      await page.waitForFunction(()=>scrollY === 0 && document.activeElement.matches('.site-header .brand'));
      await page.keyboard.press('Tab');
      const expected=width===390?'.menu-toggle':'#primary-nav a:first-child';
      assert.ok(await page.locator(expected).evaluate(el=>el===document.activeElement),
        'Tab moves past the disappearing return button at '+width);
    }
  } finally {await page.close();}
}

// Exercise the painted, usable document before deferred scripts finish loading.
// Request arrival, rather than response time, distinguishes a lost click from a slow host.
async function checkEarlyNavigation(browser,base,mobile) {
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:850},
    isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
  let release;
  const gate=new Promise(resolve=>{release=resolve});
  try {
    await page.route('https://**/*',r=>r.abort());
    await page.route('**/assets/site.js*',async route=>{await gate;await route.continue().catch(()=>{});});
    await page.goto(base+'index.html',{waitUntil:'commit'});
    await page.locator('#site-footer').waitFor({state:'attached'});
    assert.equal(await page.locator('.reading-group:visible').count(),1);
    assert.equal(await page.locator('.rank-group:visible').count(),1);
    const menu=page.locator('.menu-toggle'),nav=page.locator('#primary-nav');
    if(mobile) {
      await page.locator('.column-step[data-step="1"]').tap();
      await page.waitForFunction(()=>document.querySelector('#resource-nav').scrollLeft>0);
      assert.equal(await page.evaluate(()=>scrollY),0);
      await page.locator('.column-step[data-step="-1"]').tap();
      await page.waitForFunction(()=>document.querySelector('#resource-nav').scrollLeft===0);
      await menu.tap();
      assert.ok(await nav.isVisible(),'The first tap opens the painted menu before the common script loads');
      await page.keyboard.press('Escape');
      assert.equal(await menu.getAttribute('aria-expanded'),'false');
      await menu.tap();
    }
    const target=nav.locator('a[href="about.html"]');
    const request=page.waitForRequest(r=>r.isNavigationRequest() && r.url()===base+'about.html');
    const action=mobile?target.tap({noWaitAfter:true}):target.click({noWaitAfter:true});
    await request;
    release();
    await action;
    await page.waitForURL(base+'about.html');
    // This footer link targets an anchor on the same page. It should not issue
    // another document request or depend on a navigation menu click handler.
    const updates=page.locator('footer a[href="about.html#updates"]');
    if(mobile)await updates.tap();else await updates.click();
    await page.waitForURL(base+'about.html#updates');
    await page.waitForFunction(()=>{
      const r=document.getElementById('updates').getBoundingClientRect();
      return r.top>=document.querySelector('.navigation-surface').getBoundingClientRect().bottom-1 && r.top<innerHeight;
    });
    // Taking over with the common script must not install a second toggler.
    if(mobile){
      await menu.tap();assert.equal(await menu.getAttribute('aria-expanded'),'true');
      await menu.tap();assert.equal(await menu.getAttribute('aria-expanded'),'false');
    }
  } finally {release();await page.close();}
}

async function checkResponsiveNavigation(browser, base) {
  const page = await browser.newPage({viewport:{width:1440,height:900}, reducedMotion:'reduce'});
  try {
    await page.goto(new URL('advertising.html',base).href);
    await page.evaluate(()=>document.fonts.ready);
    const rail=page.locator('.resource-nav');
    const settled=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const visible=selector=>rail.evaluate((nav,selector)=>{
      const item=nav.querySelector(selector).getBoundingClientRect(),bounds=nav.getBoundingClientRect();
      return item.left >= bounds.left-1 && item.right <= bounds.right+1;
    },selector);
    await page.setViewportSize({width:390,height:844});await settled();
    assert.ok(await visible('[aria-current]'),'current column remains visible after narrowing the viewport');

    await page.evaluate(()=>scrollTo({top:460,behavior:'instant'}));
    const previous=page.locator('.column-step[data-step="-1"]'),next=page.locator('.column-step[data-step="1"]');
    for (const w of [320,390,480,568,640,768,850,884,980,1151,1280,1440]){
      await page.setViewportSize({width:w,height:844});await settled();
      // 检查数字本身，避免容器没溢出而数字挤住单位。
      const meter=await page.locator('.visit-meter').evaluate(el=>{
        const count=el.querySelector('strong'),unit=el.querySelector('[data-visit-unit]');
        const box=el.getBoundingClientRect();
        return ['16,820','888,888','1,000,000'].every(s=>{
          count.textContent=s;
          const r=count.getBoundingClientRect(),u=unit.getBoundingClientRect();
          return count.scrollWidth<=count.clientWidth+1 && r.right<=u.left && u.right<=box.right;
        });
      });
      assert.ok(meter,'访问量数字与单位应保持分离 '+w);
      await rail.evaluate(nav=>nav.scrollLeft=0);await settled();
      const seen=new Set();
      for(let group=0;group<4;group++){
        const state=await rail.evaluate(nav=>{
          const box=nav.getBoundingClientRect(),full=[],partial=[];
          for(const a of nav.querySelectorAll('.resource-item')){
            const r=a.getBoundingClientRect();
            if(r.right<=box.left+1 || r.left>=box.right-1)continue;
            const fits=r.left>=box.left-1 && r.right<=box.right+1 && a.scrollWidth<=a.clientWidth+1;
            (fits?full:partial).push(a.textContent);
          }
          return {full,partial};
        });
        assert.deepEqual(state.partial,[],'whole column labels at '+w);
        state.full.forEach(label=>seen.add(label));
        if(!await next.isVisible() || await next.getAttribute('aria-disabled')==='true')break;
        await next.click();await settled();
      }
      assert.equal(seen.size,await rail.locator('.resource-item').count(),'all columns reachable at '+w);
    }
    await page.setViewportSize({width:390,height:844});await settled();
    await rail.evaluate(nav=>nav.scrollLeft=0);await settled();
    const before=await page.evaluate(()=>scrollY);
    await next.click();await settled();await previous.click();await settled();
    assert.equal(await rail.evaluate(nav=>nav.scrollLeft),0);
    assert.equal(await page.evaluate(()=>scrollY),before,'horizontal controls leave the document alone');

    // Swiping away from the current column should not snap the user back on resize.
    await rail.evaluate(nav=>nav.scrollLeft=0);await settled();
    assert.equal(await visible('[aria-current]'),false);
    await page.setViewportSize({width:350,height:844});await settled();
    assert.equal(await rail.evaluate(nav=>nav.scrollLeft),0);

    await page.setViewportSize({width:1440,height:900});await settled();
    const focus='a[href="venues.html"]';
    await rail.locator(focus).focus();await settled();
    await page.setViewportSize({width:320,height:700});await settled();
    assert.ok(await visible(focus),'the keyboard-focused column takes priority');
    assert.equal(await rail.locator(':focus').getAttribute('href'),'venues.html');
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
      await page.locator('main').getByRole('link',{name:'反馈问题'}).click();
      await page.waitForURL(url=>url.pathname==='/contribute.html');
      await page.waitForFunction(()=>document.querySelector('input[name="source"]')?.value==='https://mmifusion.github.io/archive/old-resource');
    }
  } finally {await page.close();}
}

async function checkHeaderFocus(browser, base) {
  const page=await browser.newPage({viewport:{width:1440,height:850},reducedMotion:'reduce'});
  try {
    await page.goto(new URL('resources.html',base).href);
    const current='#primary-nav [aria-current]';
    const focused=selector=>page.waitForFunction(s=>document.activeElement.matches(s),selector,{timeout:4000});
    const size=width=>page.setViewportSize({width,height:850});
    await page.locator(current).focus();
    await size(390);await focused('.menu-toggle');
    await page.keyboard.press('Enter');await page.keyboard.press('Tab');
    await focused('#primary-nav a:first-child');
    await page.keyboard.press('Escape');await focused('.menu-toggle');
    await size(1440);await focused(current);

    const qr=page.locator('.site-header [data-qr-open]');
    await qr.focus();await size(1050);await focused(current);
    await size(1440);await qr.click();await focused('#wechat-dialog [data-qr-close]');
    await size(1050);await page.keyboard.press('Escape');await focused(current);
    const footerLink=page.locator('footer [data-qr-open]');
    await size(390);await footerLink.click();await focused('#wechat-dialog [data-qr-close]');
    const qrDialog=page.locator('#wechat-dialog');
    await qrDialog.evaluate(el=>{el.scrollTop=el.scrollHeight;});
    assert.ok(await qrDialog.evaluate(el=>el.scrollTop>0),'contact QR requires a scroll');
    await page.keyboard.press('Escape');await focused('footer [data-qr-open]');
    for(const [width,height] of [[390,844],[568,320]]){
      await page.setViewportSize({width,height});
      await footerLink.click();await qrDialog.waitFor();
      assert.ok(await qrDialog.evaluate(el=>{
        const code=el.querySelector('.qr-official').getBoundingClientRect();
        const header=el.querySelector('.qr-dialog-heading').getBoundingClientRect();
        return el.scrollTop===0 && code.top>=header.bottom && code.bottom<=el.getBoundingClientRect().bottom;
      }),'reopening shows the whole official QR at '+width);
      await qrDialog.evaluate(el=>{el.scrollTop=el.scrollHeight;});
      await page.keyboard.press('Escape');await focused('footer [data-qr-open]');
    }
    await size(390);
    // Resizing should never steal focus when the reader is working in another control.
    await page.locator('#resource-query').focus();
    await size(1440);await focused('#resource-query');
    await size(390);await focused('#resource-query');
    for(const [trigger,modal,close,lock] of [
      ['footer [data-qr-open]','#wechat-dialog','[data-qr-close]','qr-modal-open'],
      ['[data-luck-open]','#luck-dialog','[data-luck-close]','luck-modal-open'],
    ]){
      // A delayed close must not take focus from the reader's next input, or
      // unlock the document underneath a dialog that has already reopened.
      for(const reopen of [false,true]){
        await page.locator(trigger).first().click();
        const state=await page.evaluate(async({trigger,modal,close,lock,reopen})=>{
          const dlg=document.querySelector(modal),input=document.querySelector('#resource-query');
          const closed=new Promise(resolve=>dlg.addEventListener('close',resolve,{once:true}));
          dlg.querySelector(close).click();
          if(reopen)document.querySelector(trigger).click();else input.focus();
          await closed;
          return {open:dlg.open,locked:document.documentElement.classList.contains(lock),focus:input===document.activeElement};
        },{trigger,modal,close,lock,reopen});
        assert.deepEqual(state,{open:reopen,locked:reopen,focus:!reopen});
      }
      await page.keyboard.press('Escape');await page.waitForFunction(c=>!document.documentElement.classList.contains(c),lock);
    }
  } finally {await page.close();}
}

async function checkLog(browser,base,width){
  const mobile=width<=500;
  const page=await browser.newPage({viewport:{width,height:780},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
  page.setDefaultTimeout(6000);
  const all=page.locator('#updates'),query=all.locator('#update-query'),scope=all.locator('#update-group');
  const archive=all.locator('.dataset-update-history'),old=all.locator('.update-history');
  const results=all.locator('.update-entry:visible'),initial=all.locator(':scope > .update-list .update-entry').first();
  const firstDetails=initial.locator('.update-more');
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.goto(base+'about.html#updates');
    await query.waitFor();
    if(await firstDetails.count())assert.equal(await initial.locator('ul li:visible').count(),3);
    assert.equal(await results.count(),3);
    await old.locator('summary').first().click();
    const byDate=await old.locator('.update-day').first().getAttribute('id');
    await scope.selectOption('archive');
    assert.equal(await results.count(),36);
    assert.ok(await archive.isVisible());
    await query.fill('2026/11/11 旧数据站链接');
    const normalized=await results.count();assert.equal(normalized,1);
    await query.fill('2026-11-11 旧数据站链接');assert.equal(await results.count(),normalized);
    await query.fill('20261111 旧数据站链接');assert.equal(await results.count(),1);
    await query.fill('没有此版本 2999');assert.equal(await results.count(),0);
    assert.match(await all.locator('#update-status').textContent(),/没有/);
    await scope.selectOption('site');await query.fill('本机稿夹');
    assert.ok(await results.count()>=1);
    if(await firstDetails.count() && (await firstDetails.textContent()).includes('本机稿夹'))
      assert.ok(await firstDetails.evaluate(d=>d.open));
    await all.locator('#update-clear').click();
    assert.ok(await old.evaluate(d=>d.open));
    assert.ok(!await archive.evaluate(d=>d.open));
    if(await firstDetails.count())assert.ok(!await firstDetails.evaluate(d=>d.open));
    await scope.selectOption('archive');
    await page.evaluate(id=>{location.hash=id;},byDate);
    await page.locator('#'+byDate).waitFor();
    assert.equal(await scope.inputValue(),'');
    assert.equal(await query.inputValue(),'');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
  }finally{await page.close();}
}

(async()=>{
  const local=await serve();
  let browser;
  try {
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    await checkLongPageTurns(browser,local.url);
    await checkAnchors(browser,local.url);
    await checkDirectory(browser,local.url);
    for(const width of [320,1280])await checkLog(browser,local.url,width);
    for(const mobile of [false,true])await checkEarlyNavigation(browser,local.url,mobile);
    await checkResponsiveNavigation(browser,local.url);
    await checkHeaderFocus(browser,local.url);
    await checkMissingPage(browser,local.url,true);
    await checkMissingPage(browser,local.url,false);
    console.log('PASS: short-screen anchors, local log search and restoring archive days, directory searches and history, keyboard gallery, responsive header/dialog focus and nested 404 navigation.');
  } finally {
    await browser?.close();
    await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(err=>{console.error(err);process.exitCode=1;});

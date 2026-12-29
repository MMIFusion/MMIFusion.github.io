// Respect the current system setting, even with a legacy pause preference or a restored page.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

async function checkCardEntry(page,base) {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(base+'teams.html');
  await page.evaluate(()=>document.fonts.ready);
  const cards=page.locator('.profile-card');
  await cards.nth(6).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await cards.nth(6).evaluate(el=>getComputedStyle(el).opacity),'1',
    'a card already in the middle of the screen must not fade out and re-enter');
  // 逐步浏览时，下一张卡片靠近屏幕下沿仍播放原有入场动画。
  await cards.nth(10).evaluate(el=>scrollBy({top:el.getBoundingClientRect().top-innerHeight+6,behavior:'instant'}));
  await page.waitForFunction(()=>document.querySelectorAll('.profile-card')[10].getAnimations()
    .some(a=>a.effect.getKeyframes().some(k=>Number(k.opacity)<1)),null,{timeout:3000});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>document.documentElement.dataset.motion==='off');
  assert.equal(await cards.nth(10).evaluate(el=>getComputedStyle(el).opacity),'1');
}

(async()=>{
  const local=await serve();
  let browser;
  try {
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH,ignoreDefaultArgs:['--disable-back-forward-cache']});
    const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'no-preference'});
    await context.addInitScript(()=>localStorage.setItem('mmifusion-motion','off'));
    const first=await context.newPage();
    const motion=async on=>first.waitForFunction(on=>
      document.documentElement.dataset.motion===(on?'on':'off'),on);
    await first.goto(local.url+'index.html');
    await motion(true);
    assert.equal(await first.locator('.motion-toggle,.quick-open').count(),0);
    await first.emulateMedia({reducedMotion:'reduce'});await motion(false);
    await first.evaluate(()=>localStorage.setItem('mmifusion-motion','on'));
    await first.emulateMedia({reducedMotion:'no-preference'});await motion(true);

    const menu=first.locator('.menu-toggle'),link=first.locator('#primary-nav a[href="about.html"]');
    await menu.click();await link.focus();
    // Exercise the lifecycle even on platforms that opt to reload on Back.
    await first.evaluate(()=>{
      dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
      dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    });
    assert.equal(await menu.getAttribute('aria-expanded'),'false');
    assert.equal(await first.locator('#primary-nav').isVisible(),false);
    await first.waitForFunction(()=>document.activeElement.matches('.menu-toggle'));
    await menu.click();await link.click();await first.waitForURL('**/about.html');
    // An older explicit preference must not override the system in either direction.
    await first.evaluate(()=>localStorage.setItem('mmifusion-motion','on'));
    await first.emulateMedia({reducedMotion:'reduce'});
    await motion(false);
    await first.goBack({waitUntil:'commit'});
    await first.waitForFunction(()=>location.pathname.endsWith('/index.html') &&
      document.querySelector('.menu-toggle')?.getAttribute('aria-expanded')==='false');
    await motion(false);assert.equal(await first.locator('#primary-nav').isVisible(),false);
    await menu.click();assert.equal(await link.isVisible(),true);
    await checkCardEntry(first,local.url);
    console.log('PASS: motion preferences, mobile navigation after Back and card entry on quick jumps.');
  } finally {await browser?.close();await new Promise(r=>local.server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;});

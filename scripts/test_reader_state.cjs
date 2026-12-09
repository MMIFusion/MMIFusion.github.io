// Reader preferences across tabs and the mobile menu after native Back.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

(async()=>{
  const local=await serve();
  let browser;
  try {
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH,ignoreDefaultArgs:['--disable-back-forward-cache']});
    const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'no-preference'});
    const first=await context.newPage(),other=await context.newPage();
    const motion=(page,on)=>page.waitForFunction(on=>
      document.documentElement.dataset.motion===(on?'on':'off') &&
      document.querySelector('.motion-toggle')?.getAttribute('aria-pressed')===String(!on),on);
    await first.goto(local.url+'index.html');await other.goto(local.url+'about.html');
    await other.locator('.motion-toggle').click();await motion(first,false);
    await first.locator('.motion-toggle').click();await motion(other,true);
    await first.emulateMedia({reducedMotion:'reduce'});await motion(first,true); // Explicit choice wins.
    await other.evaluate(()=>localStorage.removeItem('mmifusion-motion'));await motion(first,false);
    await first.emulateMedia({reducedMotion:'no-preference'});await motion(first,true);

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
    await other.locator('.motion-toggle').click();
    // Changing the setting in another tab while the homepage is frozen.
    await motion(first,false);
    await first.goBack({waitUntil:'commit'});
    await first.waitForFunction(()=>location.pathname.endsWith('/index.html') &&
      document.querySelector('.menu-toggle')?.getAttribute('aria-expanded')==='false');
    await motion(first,false);assert.equal(await first.locator('#primary-nav').isVisible(),false);
    await menu.click();assert.equal(await link.isVisible(),true);
    console.log('PASS: motion preferences across tabs, system preference fallback, and mobile navigation after Back.');
  } finally {await browser?.close();await new Promise(r=>local.server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;});

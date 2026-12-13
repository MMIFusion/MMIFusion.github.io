// Respect the current system setting, even with a legacy pause preference or a restored page.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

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
    console.log('PASS: legacy motion preferences ignored, system preference changes, and mobile navigation after Back.');
  } finally {await browser?.close();await new Promise(r=>local.server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;});

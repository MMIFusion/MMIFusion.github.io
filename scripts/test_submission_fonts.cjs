// A delayed webfont must not resize the navigation or clock on an idle page.
const assert = require('node:assert/strict');
const path = require('node:path');

module.exports = async function checkLateFonts(browser, base) {
  const ctx = await browser.newContext({viewport:{width:1280,height:850}});
  let release;
  const gate = new Promise(resolve=>{release=resolve;});
  try {
    const requested = new Set();
    await ctx.route('**/assets/fonts/*.woff2*',async route=>{
      const name=path.basename(new URL(route.request().url()).pathname);
      requested.add(name);
      await gate;
      await route.fulfill({path:path.join(__dirname,'../assets/fonts',name),contentType:'font/woff2'});
    });
    await ctx.route('https://bsz.saop.cc/**',route=>route.abort());
    const page=await ctx.newPage();
    await page.goto(new URL('submission.html',base).href,{waitUntil:'domcontentloaded'});
    const clock=page.locator('[data-live-clock]');
    await clock.locator('.clock-digit').first().waitFor();
    // Let at least two fallback frames paint and the first clock tick finish.
    const tick=await clock.textContent();
    await page.waitForFunction(old=>document.querySelector('[data-live-clock]').textContent!==old,tick);
    const geometry=()=>page.evaluate(()=>['.brand strong','.resource-nav-shell','.daily-bar',
      '[data-live-clock]','[data-live-date]','#submission-studio'].map(selector=>{
        const box=document.querySelector(selector).getBoundingClientRect();
        return [selector,box.x,box.y,box.width];
      }));
    const before=await geometry();
    release();
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);});
    const after=await geometry();
    assert.equal(requested.size,2,'the fixture must exercise both real website fonts');
    for(let i=0;i<before.length;i++){
      for(let j=1;j<=3;j++)assert(Math.abs(before[i][j]-after[i][j])<=0.5,
        before[i][0]+' moved while fonts arrived: '+JSON.stringify([before[i],after[i]]));
    }
    const sweep=await page.locator('.daily-links button').evaluate(el=>{
      const animation=el.getAnimations({subtree:true}).find(a=>a.animationName?.endsWith('luck-sheen'));
      if(!animation)return null;
      animation.pause();
      const at=fraction=>{
        animation.currentTime=animation.effect.getTiming().duration*fraction;
        const style=getComputedStyle(el,'::before');
        return [style.left,style.transform];
      };
      return [at(0.2),at(0.8)];
    });
    assert(sweep && sweep[0][0]===sweep[1][0] && sweep[0][1]!==sweep[1][1],
      'the moving clock-strip decoration must animate without modifying layout');
    console.log('PASS: delayed UI fonts preserve the idle header, clock and workspace positions.');
  } finally {release();await ctx.close();}
};

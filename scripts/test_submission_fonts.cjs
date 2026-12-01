// The editor shares its surrounding chrome with the other site pages.
const assert=require('node:assert/strict');

module.exports=async function checkSharedChrome(browser,base){
  const context=await browser.newContext({viewport:{width:1280,height:850}});
  try{
    await context.route('https://bsz.saop.cc/**',route=>route.abort());
    const page=await context.newPage(),snapshots=[];
    for(const file of ['about.html','submission.html']){
      await page.goto(new URL(file,base).href,{waitUntil:'domcontentloaded'});
      await page.locator('[data-live-clock] .clock-digit').first().waitFor();
      snapshots.push(await page.evaluate(async()=>{
        await document.fonts.ready;
        const styles=el=>getComputedStyle(document.querySelector(el));
        const rect=el=>{const r=document.querySelector(el).getBoundingClientRect();return [r.left,r.top,r.width,r.height];};
        return {
          font:styles('.brand strong').fontFamily,clockFont:styles('[data-live-clock]').fontFamily,
          rootScroll:[styles('html').scrollbarGutter,styles('html').scrollBehavior,styles('html').overflowY],
          clockDecoration:getComputedStyle(document.querySelector('.daily-links button'),'::before').animationName,
          header:rect('.site-header'),clock:rect('[data-live-clock]')
        };
      }));
    }
    assert.deepEqual(snapshots[1],snapshots[0],'the closed submission editor must use the same header, fonts, clock and native root-scroll styles as About');
    for (const width of [1280,820,390]) {
      await page.setViewportSize({width,height:850});
      for (const file of ['papers.html','submission.html']) {
        await page.goto(new URL(file,base).href);
        const firstScreen = await page.evaluate(()=>{
          const surface=document.querySelector('.navigation-surface').getBoundingClientRect();
          const slot=document.querySelector('.site-navigation').getBoundingClientRect();
          const clock=document.querySelector('.daily-bar').getBoundingClientRect();
          return {top:surface.top, gap:Math.abs(clock.top+scrollY-surface.height),
            heightError:Math.abs(slot.height-surface.height)};
        });
        assert.equal(firstScreen.top,0);
        assert.ok(firstScreen.gap<1 && firstScreen.heightError<1,'reserved navigation height at '+width+'px');
        await page.evaluate(()=>window.scrollTo({top:1600,behavior:'instant'}));
        await page.waitForFunction(()=>window.scrollY>100);
        const geometry=await page.evaluate(()=>{
          const header=document.querySelector('.site-header'), sections=document.querySelector('.resource-nav-shell');
          const a=header.getBoundingClientRect(), b=sections.getBoundingClientRect();
          const hits=box=>document.elementFromPoint(innerWidth/2,box.top+box.height/2);
          return [a.top, b.top-a.bottom, header.contains(hits(a)), sections.contains(hits(b))];
        });
        assert.deepEqual(geometry,[0,0,true,true],file+' pinned navigation at '+width+'px');
      }
    }
    await page.route('**/assets/site.js*',route=>route.abort());
    await page.goto(new URL('venues.html',base).href);
    assert.equal(await page.locator('#primary-nav a:visible').count(),4,'mobile navigation remains usable on a script failure');
    assert.equal(await page.locator('.venue-card:visible').count(),await page.locator('.venue-card').count(),'every static venue is accessible');
    console.log('PASS: shared header and clock styles, native root scrolling and both pinned navigation rows.');
  }finally{await context.close();}
};

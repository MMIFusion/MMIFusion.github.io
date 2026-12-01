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
    console.log('PASS: submission header, clock, fonts and root scroll settings match the rest of the site.');
  }finally{await context.close();}
};

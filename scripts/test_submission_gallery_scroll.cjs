const assert=require('node:assert/strict');
const {sourceField}=require('./submission_test_source.cjs');

async function swipeUp(page,box){
  const cdp=await page.context().newCDPSession(page);
  const x=Math.round(box.x+box.width/2), y=Math.round(box.y+box.height*.75);
  try{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let step=1;step<=6;step++){
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-30*step}]});
      await page.waitForTimeout(30);
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }finally{await cdp.detach();}
}

module.exports=async function testGalleryScroll(browser,base){
  for(const width of [1440,390]){
    const phone=width===390;
    const ctx=await browser.newContext({viewport:{width,height:820},isMobile:phone,hasTouch:phone,reducedMotion:'no-preference'});
    try{
      await ctx.route('https://bsz.saop.cc/**',r=>r.abort());
      const p=await ctx.newPage();
      await p.goto(new URL('submission.html',base).href,{waitUntil:'domcontentloaded'});
      await p.waitForFunction(()=>document.querySelector('[data-sub-action="copy"]')?.disabled===false);
      const manuscript=Array.from({length:25},(_,i)=>'## 栏目 '+i+'\n\n'+'稿件中的研究进展。'.repeat(36)).join('\n\n');
      await sourceField(p).fill(manuscript);
      if(phone)await p.locator('[data-editor-pane="preview"]').click();
      await p.waitForFunction(()=>document.querySelectorAll('#sub-preview h2').length===25);
      await p.evaluate(()=>document.fonts.ready);
      await p.evaluate(()=>scrollTo({top:1700,behavior:'instant'}));
      const gallery=p.locator('#sub-gallery-body'),dialog=p.locator('#sub-gallery'),opener=p.locator('#sub-open-gallery');
      const tab=p.locator('#sub-workspace-templates');
      const snapshot=()=>p.evaluate(()=>({y:scrollY,width:document.documentElement.clientWidth}));
      const before=await snapshot();
      assert.equal(before.y,1700,'test must begin in the middle of a long manuscript');
      // Observe the very first visible frame. Waiting for thumbnails after
      // opening would miss a flash while panels or images are being replaced.
      const firstFrame = dialog.evaluate(d=>new Promise(resolve=>{
        const observer = new MutationObserver(()=>{
          if (!d.open) return;
          observer.disconnect();
          requestAnimationFrame(()=>{
            const panel = d.querySelector('#sub-gallery-body');
            const thumbs = [...panel.querySelectorAll('.sub-gallery-thumb')];
            resolve({
              complete: thumbs.length === d.querySelector('#sub-theme').options.length &&
                thumbs.every(thumb=>thumb.querySelector('article')),
              diagram: !!panel.querySelector('.sub-gallery-thumb svg'),
              fits: thumbs.every(thumb=>thumb.scrollWidth <= thumb.clientWidth+1)
            });
          });
        });
        observer.observe(d,{attributes:true,attributeFilter:['open']});
      }));
      await opener.click();
      assert.deepEqual(await firstFrame,{complete:true,diagram:true,fits:true});
      const changes = await gallery.evaluateHandle(panel=>{
        const observer = new MutationObserver(records=>result.count+=records.length);
        const result = {count:0,observer};
        observer.observe(panel,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-pressed','style','src']});
        return result;
      });
      const bounds=await dialog.boundingBox(),grid=await gallery.boundingBox();
      assert(bounds&&grid);
      if(phone)await swipeUp(p,grid);
      else{await p.mouse.move(grid.x+grid.width/2,grid.y+grid.height/2);await p.mouse.wheel(0,350);}
      await p.waitForFunction(()=>document.querySelector('#sub-gallery-body').scrollTop>100);
      assert.deepEqual(await snapshot(),before,`scrolling the template gallery moved the manuscript at ${width}px`);
      await gallery.evaluate(el=>el.scrollTop=el.scrollHeight);
      await p.mouse.move(grid.x+grid.width/2,grid.y+grid.height/2);await p.mouse.wheel(0,400);
      await p.mouse.move(bounds.x+bounds.width/2,bounds.y+12);await p.mouse.wheel(0,620);
      await p.mouse.move(2,18);await p.mouse.wheel(0,450);
      await p.waitForTimeout(150);
      assert.deepEqual(await snapshot(),before,'wheel over the frame, backdrop or end of the gallery must leave the page still');
      await p.locator('#sub-workspace-settings').click();
      assert.deepEqual(await dialog.boundingBox(),bounds,'template and custom-settings tabs must share a stable frame');
      await tab.click();
      await gallery.evaluate(el=>el.scrollTop=0);
      await p.keyboard.press('PageDown');
      await p.waitForFunction(()=>document.querySelector('#sub-gallery-body').scrollTop>100);
      await p.keyboard.press('PageUp');
      await p.waitForFunction(()=>document.querySelector('#sub-gallery-body').scrollTop<2);
      assert.deepEqual(await snapshot(),before,'paging the focused workspace tab must scroll its content');
      assert.equal(await changes.evaluate(result=>{result.observer.disconnect();return result.count;}),0,
        'scrolling and revisiting the gallery should reuse painted cards');
      await p.keyboard.press('Escape');
      await dialog.waitFor({state:'hidden'});
      assert.deepEqual(await snapshot(),before,'closing the gallery must return to the same manuscript position');
      assert(await opener.evaluate(el=>document.activeElement===el));
      await p.mouse.move(2,120);await p.mouse.wheel(0,250);
      await p.waitForFunction(y=>scrollY>y+10,before.y,{timeout:4000});
    }finally{await ctx.close();}
  }
  console.log('PASS: complete template gallery on its first frame, stable cards, wheel, touch, keyboard and manuscript position.');
  await require('./test_submission_template_apply.cjs')(browser,base);
};

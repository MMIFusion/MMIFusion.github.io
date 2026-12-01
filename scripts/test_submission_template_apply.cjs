// Reader input must stay in control of the document while a template is being
// applied. Native scroll anchoring may move the content when typography changes.
const assert=require('node:assert/strict');
const path=require('node:path');

const sections=Array.from({length:32},(_,i)=>({
  heading:'实验记录 '+i,
  text:'以红外图像与可见光为例，在不同场景检查目标边缘与背景纹理。'.repeat(i%3+1)
}));

async function gesture(page,phone,distance) {
  const {width,height}=page.viewportSize();
  const x=Math.round(width*.74),y=Math.round(height*.78);
  if(!phone){
    await page.mouse.move(x,y);
    await page.mouse.wheel(0,distance);
    return;
  }
  const cdp=await page.context().newCDPSession(page);
  try{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let step=1;step<=6;step++){
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-distance*step/6}]});
      await page.waitForTimeout(30);
    }
    // End at rest so inertial scrolling does not overlap the next input.
    await page.waitForTimeout(150);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }finally{await cdp.detach();}
}

async function checkScroll(page,perform,direction) {
  const start=await page.evaluate(()=>scrollY);
  await perform();
  await page.waitForFunction(({start,direction})=>(scrollY-start)*direction>45,{start,direction},{timeout:5000});
  await page.waitForFunction(()=>new Promise(resolve=>{
    let previous=scrollY,stillSince=performance.now();
    function tick(now){
      if(scrollY!==previous){previous=scrollY;stillSince=now;}
      if(now-stillSince>=140)resolve(true);else requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }));
  const end=await page.evaluate(()=>scrollY);
  assert((end-start)*direction>45,'the page reversed the reader’s scroll after accepting input');
}

module.exports=async function testTemplateApply(browser,base){
  for(const width of [1440,390]){
    const phone=width===390;
    const context=await browser.newContext({viewport:{width,height:820},isMobile:phone,hasTouch:phone});
    try{
      await context.route('https://bsz.saop.cc/**',r=>r.abort());
      const imageUrl='https://mmbiz.qpic.cn/qa/retained-figure.png';
      let imageRequests=0;
      await context.route(imageUrl,route=>{
        imageRequests++;
        return route.fulfill({path:path.join(__dirname,'../assets/favicon.png'),
          contentType:'image/png',headers:{'Cache-Control':'no-store'}});
      });
      const page=await context.newPage();
      page.on('dialog',d=>d.accept());
      await page.goto(new URL('submission.html',base).href,{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>document.querySelector('[data-sub-action="copy"]')?.disabled===false);
      for(const mode of ['markdown','html']){
        const source=sections.map(({heading,text})=>mode==='markdown'
          ? '## '+heading+'\n\n'+text : '<h2>'+heading+'</h2><p>'+text+'</p>').join('\n\n')+
          (mode==='markdown'?'\n\n![实验图]('+imageUrl+')':'<p><img src="'+imageUrl+'" alt="实验图" style="width:87px"></p>');
        await page.locator('#sub-file').setInputFiles({name:mode==='markdown'?'long.md':'long.html',mimeType:'text/plain',buffer:Buffer.from(source)});
        if(phone)await page.locator('[data-editor-pane="preview"]').click();
        await page.waitForFunction(source=>document.querySelector('#sub-source').value===source&&
          document.querySelectorAll('#sub-preview h2').length===32&&!document.querySelector('[data-sub-action="copy"]').disabled,source);
        const image=await page.locator('#sub-preview img[alt="实验图"]').elementHandle();
        await image.evaluate(el=>el.decode());
        const loaded=imageRequests;
        await page.evaluate(async()=>{
          await document.fonts.ready;
          const target=document.querySelectorAll('#sub-preview h2')[16];
          scrollTo({top:target.getBoundingClientRect().top+scrollY-300,behavior:'instant'});
          for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);
        });
        const next=(await page.locator('#sub-theme').inputValue())==='letter'?'protocol':'letter';
        const gallery=page.locator('#sub-gallery');
        await page.locator('#sub-open-gallery').click();
        await gallery.waitFor({state:'visible'});
        // Observe programmatic document scrolling without altering native
        // wheel, keyboard, touch, or browser scroll-anchoring behavior.
        await page.evaluate(()=>{
          window.pageScrollWrites=[];
          window.originalPageScroll={scrollBy,scrollTo};
          for(const method of ['scrollBy','scrollTo']){
            const original=window[method];
            window[method]=function(...args){window.pageScrollWrites.push(method);return original.apply(this,args);};
          }
        });
        try{
          const choice=gallery.locator('[data-theme-choice="'+next+'"]');
          if(phone)await choice.tap();else await choice.click();
          await gallery.waitFor({state:'hidden'});
          await checkScroll(page,()=>gesture(page,phone,210),1);
          await page.waitForFunction(id=>JSON.parse(document.querySelector('#sub-preview article').dataset.submissionLayout).theme===id,next);
          await checkScroll(page,()=>gesture(page,phone,-126),-1);
          if(!phone)await checkScroll(page,()=>page.keyboard.press('PageDown'),1);
          assert.deepEqual(await page.evaluate(()=>window.pageScrollWrites),[],'a template or background layout wrote the document scroll position');
          assert.equal(imageRequests,loaded,'switching templates must not reload a no-store image');
          assert(await image.evaluate(el=>el.isConnected&&el.naturalWidth>0));
        }finally{
          await image.dispose();
          await page.evaluate(()=>{Object.assign(window,window.originalPageScroll);delete window.originalPageScroll;});
        }
      }
    }finally{await context.close();}
  }
  console.log('PASS: native wheel, touch and keyboard scrolling after template selection in Markdown and HTML; no document scroll overrides.');
};

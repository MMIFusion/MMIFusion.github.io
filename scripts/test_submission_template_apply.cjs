// Follow a real chapter through template selection. Reading scrollY on its own
// misses content that jumps while the browser stays at the same scroll offset.
const assert = require('node:assert/strict');

const sections = Array.from({length:32}, (_,index) => ({
  heading: '实验记录 '+index,
  text: '以红外图像与可见光为例，在不同场景检查目标边缘与背景纹理。'.repeat(index%3+1)
}));
const anchorIndex = 19;
const toolbar = '#sub-preview-pane .sub-panel-bar';

async function positionChapter(page) {
  return page.evaluate(async ({anchorIndex,toolbar}) => {
    const chapter=document.querySelectorAll('#sub-preview h2')[anchorIndex];
    const bar=document.querySelector(toolbar);
    // First reach the sticky section, then place a whole heading just under it.
    scrollBy({top:chapter.getBoundingClientRect().top-300,behavior:'instant'});
    await new Promise(requestAnimationFrame);
    scrollBy({top:chapter.getBoundingClientRect().top-bar.getBoundingClientRect().bottom-4,behavior:'instant'});
    await new Promise(requestAnimationFrame);
    const {left,width}=bar.getBoundingClientRect();
    return {left,width,top:chapter.getBoundingClientRect().top};
  },{anchorIndex,toolbar});
}

async function checkIdle(page,initial,inChooser) {
  const samples=await page.evaluate(async ({anchorIndex,toolbar,inChooser})=>{
    const bar=document.querySelector(toolbar),dialog=document.querySelector('#sub-gallery');
    const card=dialog.querySelector('.sub-gallery-card'),clock=document.querySelector('[data-live-clock]');
    const chapter=document.querySelectorAll('#sub-preview h2')[anchorIndex];
    const readings=new Set(),geometry=new Set();
    const tracked=inChooser?[dialog,card,bar,chapter]:[bar,chapter];
    const start=performance.now();
    do {
      await new Promise(requestAnimationFrame);
      readings.add(clock.textContent);
      const rect=el=>{const b=el.getBoundingClientRect();return [b.left,b.top,b.width,b.height,getComputedStyle(el).opacity];};
      geometry.add(JSON.stringify([tracked.map(rect),scrollY]));
    }while(performance.now()-start<2350);
    const {left,width}=bar.getBoundingClientRect();
    return {readings:readings.size,layouts:geometry.size,left,width,top:chapter.getBoundingClientRect().top};
  },{anchorIndex,toolbar,inChooser});
  assert(samples.readings>1,'observe the idle page through at least one live clock update');
  assert.equal(samples.layouts,1,'the stationary chooser, toolbar and chapter must not move between frames');
  for(const key of ['left','width','top']) assert(Math.abs(samples[key]-initial[key])<=2,
    'opening the chooser shifted the underlying '+key+': '+JSON.stringify({initial,samples}));
}

async function checkSelection(page,phone,theme,initial) {
  const choice=page.locator('[data-theme-choice="'+theme+'"]');
  await choice.scrollIntoViewIfNeeded();
  const recording=await choice.evaluateHandle((button,{anchorIndex,toolbar})=>{
    const frames=[];
    const record={frames,stop:false};
    function observe(){
      if(record.stop)return;
      const dialog=document.querySelector('#sub-gallery');
      if(!dialog.open){
        const article=document.querySelector('#sub-preview article');
        const heading=article?.querySelectorAll('h2')[anchorIndex],bar=document.querySelector(toolbar);
        frames.push({theme:article?JSON.parse(article.dataset.submissionLayout).theme:null,
          y:heading?.getBoundingClientRect().top,width:bar.getBoundingClientRect().width});
      }
      requestAnimationFrame(observe);
    }
    button.addEventListener('click',()=>requestAnimationFrame(observe),{capture:true,once:true});
    return record;
  },{anchorIndex,toolbar});
  if(phone) await choice.tap(); else await choice.click();
  await page.waitForFunction(theme=>{
    const article=document.querySelector('#sub-preview article');
    return !document.querySelector('#sub-gallery').open && article &&
      JSON.parse(article.dataset.submissionLayout).theme===theme && !document.querySelector('[data-sub-action="copy"]').disabled;
  },theme);
  const frames=await recording.evaluate(async record=>{
    for(let n=0;n<8;n++)await new Promise(requestAnimationFrame);
    record.stop=true;
    return record.frames;
  });
  await recording.dispose();
  assert(frames.length>0&&frames.every(f=>f.theme===theme),'exposed the old layout after dismissing the chooser: '+JSON.stringify(frames));
  const largestShift=Math.max(...frames.map(f=>Math.abs(f.y-initial.top)));
  assert(largestShift<=3,'active chapter moved '+largestShift.toFixed(1)+' CSS px: '+JSON.stringify({initial,frames}));
  assert(frames.every(f=>Math.abs(f.width-initial.width)<=2),'page width changed while applying '+theme);
}

module.exports=async function testTemplateApply(browser,base){
  for(const width of [1440,390]){
    const phone=width===390;
    const context=await browser.newContext({viewport:{width,height:820},isMobile:phone,hasTouch:phone,reducedMotion:'no-preference'});
    try{
      await context.route('https://bsz.saop.cc/**',r=>r.abort());
      const imageUrl='https://mmbiz.qpic.cn/qa/retained-figure.png';
      let imageRequests=0;
      await context.route(imageUrl,route=>{
        imageRequests++;
        return route.fulfill({path:require('node:path').join(__dirname,'../assets/favicon.png'),
          contentType:'image/png',headers:{'Cache-Control':'no-store'}});
      });
      const page=await context.newPage();
      await page.goto(new URL('submission.html',base).href,{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>document.querySelector('[data-sub-action="copy"]')?.disabled===false);
      if(!phone) await page.addStyleTag({content:'::-webkit-scrollbar{width:17px;height:17px}'});
      page.on('dialog',d=>d.accept());
      for(const mode of ['markdown','html']){
        const source=sections.map(({heading,text})=>mode==='markdown'
          ? '## '+heading+'\n\n'+text : '<h2>'+heading+'</h2><p>'+text+'</p>').join('\n\n')+
          (mode==='markdown'?'\n\n![实验图]('+imageUrl+')':'<p><img src="'+imageUrl+'" alt="实验图" style="width:87px"></p>');
        await page.locator('#sub-file').setInputFiles({name:mode==='markdown'?'long.md':'long.html',mimeType:'text/plain',buffer:Buffer.from(source)});
        if(phone) await page.locator('[data-editor-pane="preview"]').click();
        await page.waitForFunction(({mode,source})=>document.querySelector('#sub-source').value===source &&
          document.querySelector('#submission-studio').dataset.sourceFormat===mode &&
          document.querySelectorAll('#sub-preview h2').length===32&&!document.querySelector('[data-sub-action="copy"]').disabled,{mode,source});
        await page.evaluate(async()=>{await document.fonts.ready;for(let n=0;n<5;n++)await new Promise(requestAnimationFrame);});
        const image=await page.locator('#sub-preview img[alt="实验图"]').elementHandle();
        await image.evaluate(el=>el.decode());
        const loaded=imageRequests;
        const initial=await positionChapter(page);
        const active=await page.locator('#sub-theme').inputValue(),next=active==='letter'?'protocol':'letter';
        const opener=page.locator('#sub-open-gallery');
        if(mode==='markdown')await checkIdle(page,initial,false);
        await opener.click();
        await page.locator('#sub-gallery').waitFor({state:'visible'});
        if(mode==='markdown')await checkIdle(page,initial,true);
        await checkSelection(page,phone,next,initial);
        await opener.click();
        await checkSelection(page,phone,next,initial);
        assert.equal(imageRequests,loaded,'switching templates must not reload a no-store image');
        assert(await image.evaluate(el=>el.isConnected && el.naturalWidth>0),'the decoded image must stay in the new manuscript');
        await image.dispose();
      }
    }finally{await context.close();}
  }
  console.log('PASS: idle gallery across clock ticks and actual template selection keep the same visible chapter and page width on desktop and mobile.');
};

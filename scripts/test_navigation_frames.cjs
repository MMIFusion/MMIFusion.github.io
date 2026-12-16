// Run after scripts/build.py. BASE_URL and CHROME_PATH can override the local defaults.
// Compare the pixels of both navigation rows in every captured compositor frame.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

const desktop = {width:1476, height:482};  // 2952 × 964 at DPR 2, as in the recording
const phone = {width:390, height:844};
const cases = [
  ['palettes.html', desktop], ['index.html', desktop], ['papers.html', desktop],
  ['submission.html', desktop], ['palettes.html', phone], ['submission.html', phone],
];

// This runs in a separate document after recording; sampling never delays the scroll.
function installDetector({rows, viewport}) {
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = Math.ceil(Math.max(...rows.flat().map(box=>box.y+box.height)))+2;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  let signatures;
  async function pixels(encoded) {
    const bytes = Uint8Array.from(atob(encoded), c=>c.charCodeAt(0));
    const frame = await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}));
    // Capture surfaces may be cropped vertically. Stretching them to the
    // nominal height would sample the wrong rows of the fixed header.
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const ratio=frame.width===viewport.width*2?2:1;
    ctx.drawImage(frame,0,0,frame.width/ratio,frame.height/ratio);
    frame.close();
    return ctx.getImageData(0,0,canvas.width,canvas.height).data;
  }
  const luminance = (rgba,i) => (rgba[i]*.299+rgba[i+1]*.587+rgba[i+2]*.114);
  function signature(box, rgba) {
    const indices=[];
    for(let y=Math.ceil(box.y); y<Math.floor(box.y+box.height); y++) {
      for(let x=Math.ceil(box.x); x<Math.floor(box.x+box.width); x++) indices.push(4*(y*canvas.width+x));
    }
    indices.sort((a,b)=>luminance(rgba,a)-luminance(rgba,b));
    const dark=indices[Math.floor(indices.length*.08)],light=indices[Math.floor(indices.length*.85)];
    const lo=luminance(rgba,dark),hi=luminance(rgba,light);
    if(hi-lo<40)throw Error('Insufficient text contrast for '+box.label);
    const points=[indices.slice(0,Math.ceil(indices.length*.08)),indices.slice(Math.floor(indices.length*.85))];
    return {threshold:(lo+hi)/2,points:points.map(list=>Array.from({length:80},(_,i)=>list[Math.floor(list.length*i/80)]))};
  }
  window.calibrate = async encoded=>{
    const rgba=await pixels(encoded);
    signatures=rows.map(row=>row.map(box=>signature(box,rgba)));
  };
  window.visibleRows = async encoded=>{
    const rgba=await pixels(encoded);
    const labels=signatures.map(row=>row.every(({threshold,points})=>{
      const hits=points.flatMap((list,tone)=>list.map(i=>(luminance(rgba,i)>threshold)===Boolean(tone)));
      return hits.filter(Boolean).length/hits.length>=.84;
    }));
    // The gradient bar runs along the top edge. A few JPEG edge pixels can
    // desaturate, so look for a short continuous gap to locate its endpoint.
    let end=0;
    for(let x=0;x<canvas.width;x++) {
      const i=(canvas.width+x)*4;
      const hi=Math.max(rgba[i],rgba[i+1],rgba[i+2]),lo=Math.min(rgba[i],rgba[i+1],rgba[i+2]);
      if(hi-lo>17 && lo<225)end=x+1;
      if(x-end>=4)break;
    }
    return {labels,bar:end};
  };
}

function visibleLabels() {
  const textBox = el=>{
    const r=document.createRange(); r.selectNodeContents(el);
    const box=r.getBoundingClientRect();
    return {x:box.x,y:box.y,width:box.width,height:box.height,label:el.textContent.trim()};
  };
  const all = selector=>Array.from(document.querySelectorAll(selector),textBox)
    .filter(b=>b.width>15 && b.height>6 && b.x>=0 && b.x+b.width<=innerWidth && b.y>=0 && b.y+b.height<=innerHeight);
  // The active link animates. Use fixed text in the same row, also on narrow screens.
  return [all('.site-header .brand strong'), all('.resource-nav a:not([aria-current])').slice(0,2)];
}

async function verify(browser, base, path, viewport) {
  const context=await browser.newContext({viewport,deviceScaleFactor:2});
  try {
    await context.route('https://bsz.saop.cc/**',r=>r.abort());
    const page=await context.newPage();
    const decoder=await context.newPage();
    await page.bringToFront();
    await page.goto(new URL(path,base).href,{waitUntil:'load'});
    await page.evaluate(async()=>{await document.fonts.ready;});
    // First use the actual heading loaded on this page. Then visit the middle, where
    // scrolling page content would be visible if the header were absent for one frame.
    const maximum=await page.evaluate(()=>document.scrollingElement.scrollHeight-innerHeight);
    assert(maximum>500,'page must actually scroll');
    await page.evaluate(y=>scrollTo({top:y,behavior:'instant'}),Math.min(700,Math.floor(maximum*.22)));
    await page.mouse.move(viewport.width-12,viewport.height-22);
    await page.evaluate(async()=>{
      // Narrow screens scroll the active resource link into view on font load.
      // Calibrate only once that independent horizontal movement has finished.
      const nav=document.querySelector('.resource-nav');
      let previous=nav.scrollLeft, stable=0;
      for(let i=0;i<150 && stable<12;i++){
        await new Promise(requestAnimationFrame);
        stable=nav.scrollLeft===previous?stable+1:0; previous=nav.scrollLeft;
      }
    });
    const rows=await page.evaluate(visibleLabels);
    assert(rows.every(row=>row.length),path+' needs identifiable text on both navigation rows');
    await decoder.evaluate(installDetector,{rows,viewport});
    const cdp=await context.newCDPSession(page);
    const screenshot=async()=>(await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:85})).data;
    const ref=await screenshot();
    await decoder.evaluate(data=>window.calibrate(data),ref);
    const inspect=data=>decoder.evaluate(d=>window.visibleRows(d),data);
    const initial=await inspect(ref);
    assert.deepEqual(initial.labels,[true,true],'reference must show both rows');
    assert(initial.bar>4,'the reference must show the reading progress');
    for(const [selector,expected] of [
      ['.site-header',[false,true]],['.resource-nav-shell',[true,false]],['.site-navigation',[false,false]]
    ]) {
      const style=await page.addStyleTag({content:selector+'{visibility:hidden!important}'});
      assert.deepEqual((await inspect(await screenshot())).labels,expected,'hidden control '+selector);
      await style.evaluate(node=>node.remove());
    }
    const hideProgress=await page.addStyleTag({content:'.reading-progress{visibility:hidden!important}'});
    const noProgress=await inspect(await screenshot());
    assert.deepEqual(noProgress.labels,[true,true]);
    assert(noProgress.bar<=3,'progress detector must catch a missing progress bar');
    await hideProgress.evaluate(node=>node.remove());
    // A screencast may start with the last committed surface. Ensure the
    // intentionally hidden control frame has been replaced before recording.
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.deepEqual((await inspect(await screenshot())).labels,[true,true],'restored control');
    const frames=[], cap=28*1024*1024;
    let bytes=0,phase='down',overflow=false;
    cdp.on('Page.screencastFrame',event=>{
      cdp.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});
      bytes+=event.data.length;
      if(bytes>cap){overflow=true;return;}
      frames.push({phase,y:event.metadata.scrollOffsetY,data:event.data});
    });
    // Keep the phone surface unscaled. Older headless desktop builds pad
    // narrow viewports horizontally, outside the CSS page.
    const factor=viewport.width===phone.width?2:1;
    await cdp.send('Page.startScreencast',{format:'jpeg',quality:75,maxWidth:factor*viewport.width,maxHeight:factor*viewport.height,everyNthFrame:1});
    try {
      for(const direction of [1,-1]) {
        phase=direction===1?'down':'up';
        const stride=Math.max(42,Math.min(310,Math.floor(maximum*.034)));
        for(let i=0;i<15;i++){
          await page.mouse.wheel(0,direction*stride);
          await page.waitForTimeout(12);
        }
        await page.waitForTimeout(220);
        const fraction=await page.evaluate(()=>scrollY/(document.scrollingElement.scrollHeight-innerHeight));
        const expected=viewport.width*fraction;
        const {bar}=await inspect(await screenshot());
        assert(Math.abs(bar-expected)<Math.max(7,expected*.04),path+' progress width at rest: '+bar+' vs '+expected);
      }
    } finally {await cdp.send('Page.stopScreencast');await cdp.detach();}
    assert(!overflow,'recording exceeded memory budget');
    for(const [name,sign] of [['down',1],['up',-1]]) {
      const ys=frames.filter(f=>f.phase===name).map(f=>f.y);
      assert(ys.length>=5 && (ys[ys.length-1]-ys[0])*sign>250,'insufficient '+name+' wheel movement in '+path);
    }
    let failures=[];
    for(let i=0;i<frames.length;i++){
      const f=frames[i];
      const {labels:[main,resources],bar}=await inspect(f.data);
      f.data=null;
      if(!main || !resources || bar<=3)failures.push({i,y:f.y,phase:f.phase,main,resources,bar});
    }
    assert.deepEqual(failures,[],path+' '+viewport.width+'px painted navigation disappeared');
    console.log('PASS',path,viewport.width+'px @2x',frames.length,'navigation frames, progress widths and four dropout controls');
  } finally {await context.close();}
}

(async()=>{
  const local=process.env.BASE_URL?null:await serve();
  let browser;
  try {
    const base=new URL(process.env.BASE_URL || local.url);
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
    for(const [path,viewport] of cases)await verify(browser,base,path,viewport);
  } finally {
    await browser?.close();
    if(local)await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

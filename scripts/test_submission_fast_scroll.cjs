// Manual Chromium compositor test. Start a server at the site root, then run:
// BASE_URL=http://127.0.0.1:8775/ node scripts/test_submission_fast_scroll.cjs
// CHROME_PATH may select installed Chrome or Edge; SCROLL_CPU_RATE=3 adds CPU pressure.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

const viewport = {width:1440, height:820};
const paragraph = '红外图像保留目标轮廓，可见光图像补充纹理细节。逐行对照输入与融合结果，观察边缘和背景的差异。';
const manuscript = Array.from({length:52}, (_, i) =>
  '## 对照实验 ' + (i + 1) + '\n\n' + [1, 2, 3].map(n => n + '．' + paragraph.repeat(2)).join('\n\n')
).join('\n\n');

// Runs in a separate page after capture, so Canvas reads cannot slow down the scroll.
function prepareDetector({labels, panes, viewport}) {
  const scale = .5, width = viewport.width * scale, height = viewport.height * scale;
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  function region(box) {
    return {x:Math.round(box.x*scale), y:Math.round(box.y*scale),
      w:Math.round(box.width*scale), h:Math.round(box.height*scale)};
  }
  const boxes = labels.map(region), columns = panes.map(region);
  let templates, reference;
  async function draw(data) {
    const raw = Uint8Array.from(atob(data), c => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([raw], {type:'image/jpeg'}));
    // Some headless Chromium builds deliver a shorter surface than the
    // requested viewport. Preserve text coordinates and clear uncovered pixels.
    ctx.fillStyle='white';ctx.fillRect(0,0,width,height);
    ctx.drawImage(bitmap, 0, 0, width, bitmap.height*width/bitmap.width); bitmap.close();
  }
  function pixels() {
    const rgba = ctx.getImageData(0, 0, width, height).data, gray = new Uint8Array(width*height);
    for (let i = 0; i < gray.length; i++) gray[i] = (rgba[i*4]*3+rgba[i*4+1]*6+rgba[i*4+2])/10;
    return gray;
  }
  function read(gray) {
    const blank = columns.map(({x,y,w,h}) => {
      let ink = 0;
      for (let j=y; j<y+h; j++) for (let i=x; i<x+w; i++) if (gray[j*width+i]<180) ink++;
      return ink/(w*h) < .001;
    });
    // Look for two static text labels at their known x positions and the same
    // vertical displacement. The clock digits and animated decoration vary.
    function matches({points, threshold}, dy) {
      let hits = 0;
      for (const [offset, dark] of points) if ((gray[offset+dy*width]<threshold)===dark) hits++;
      return hits / points.length >= .84;
    }
    const low = -Math.min(...boxes.map(b=>b.y)), high = height-Math.max(...boxes.map(b=>b.y+b.h));
    let timeBar = false;
    for (let dy=low; dy<=high && !timeBar; dy++) timeBar = templates.every(points=>matches(points,dy));
    return {timeBar, blankBoth:blank.every(Boolean)};
  }
  window.calibrate = async (top, middle) => {
    await draw(top); reference = ctx.getImageData(0,0,width,height);
    const gray = pixels();
    templates = boxes.map(({x,y,w,h}) => {
      const values=[],dark=[],light=[];
      for(let j=y; j<y+h; j++)for(let i=x; i<x+w; i++)values.push(gray[j*width+i]);
      values.sort((a,b)=>a-b);
      const low=values[Math.floor(values.length*.1)],high=values[Math.floor(values.length*.93)];
      if(high-low<35)throw Error('Clock reference lacks text contrast at '+JSON.stringify({x,y,w,h,low,high}));
      const threshold=(low+high)/2;
      for (let j=y; j<y+h; j++) for (let i=x; i<x+w; i++) {
        const index=j*width+i;
        if (gray[index]<(low+threshold)/2) dark.push([index,true]);
        if (gray[index]>(high+threshold)/2) light.push([index,false]);
      }
      if (dark.length<12 || light.length<12) throw Error('Clock reference did not contain legible dark and light pixels');
      const count=Math.min(70,dark.length,light.length);
      return {threshold,points:[dark,light].flatMap(group=>Array.from({length:count},(_,i)=>group[Math.floor(i*group.length/count)]))};
    });
    const topPresent=read(gray).timeBar;
    ctx.fillStyle='white'; for (const b of boxes) ctx.fillRect(b.x,b.y,b.w,b.h);
    const missingTop=read(pixels()).timeBar;
    await draw(middle);
    const normal=read(pixels());
    for (const b of boxes) ctx.putImageData(reference,0,50,b.x,b.y,b.w,b.h);
    const misplaced=read(pixels()).timeBar;
    const wipe=b=>ctx.fillRect(b.x,b.y,b.w,b.h);
    wipe(columns[0]); const oneBlank=read(pixels()).blankBoth;
    wipe(columns[1]); const bothBlank=read(pixels()).blankBoth;
    return {topPresent,missingTop,normal,misplaced,oneBlank,bothBlank};
  };
  window.inspect = async data => {await draw(data);return read(pixels());};
}

async function main() {
  const base=(process.env.BASE_URL || 'http://127.0.0.1:8775/').replace(/\/?$/,'/');
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  try {
    const context=await browser.newContext({viewport,deviceScaleFactor:1});
    await context.route('https://bsz.saop.cc/**',route=>route.abort());
    const page=await context.newPage();
    await page.goto(new URL('submission.html',base).href);
    await page.waitForFunction(()=>!document.querySelector('[data-sub-action="copy"]').disabled);
    await page.locator('#sub-file').setInputFiles({name:'双栏滚动.md',mimeType:'text/markdown',buffer:Buffer.from(manuscript)});
    await page.waitForFunction(()=>document.querySelectorAll('#sub-preview h2').length===52);
    // A transient import toast spans both columns and can mask a blank frame.
    await page.waitForFunction(()=>!document.querySelector('#toast')?.classList.contains('visible'));
    await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo({top:0,behavior:'instant'});});
    const labels=await page.evaluate(()=>['.live-zone','.visit-label'].map(selector=>{
      const el=document.querySelector(selector),range=document.createRange();
      const text=[...el.childNodes].find(n=>n.nodeType===3 && n.textContent.trim());range.selectNodeContents(text);
      return range.getBoundingClientRect().toJSON();
    }));
    const cdp=await context.newCDPSession(page);
    const cpuRate=Number(process.env.SCROLL_CPU_RATE || 1);
    assert(Number.isFinite(cpuRate) && cpuRate>=1,'SCROLL_CPU_RATE must be at least 1');
    const capture=async()=> (await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:80})).data;
    const top=await capture();
    await page.evaluate(()=>window.scrollTo({top:Math.round(document.querySelector('#sub-preview').offsetHeight*.35),behavior:'instant'}));
    await page.waitForTimeout(250);
    const panes=await page.evaluate(()=>['#sub-code-editor','#sub-preview'].map(selector=>{
      const rect=document.querySelector(selector).getBoundingClientRect();
      const y=Math.ceil(document.querySelector('.sub-panel-bar').getBoundingClientRect().bottom)+18;
      return {x:rect.x+32,y,width:rect.width-64,height:innerHeight-y-38};
    }));
    assert(panes.every(b=>b.height>200 && b.width>200),'expected visible desktop writing panes');
    const frames=[], maxBytes=32*1024*1024;
    let bytes=0,overflow=false,phase='middle',active=true;
    cdp.on('Page.screencastFrame',event=>{
      cdp.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});
      if (!active) return;
      bytes+=event.data.length;
      if(bytes>maxBytes){overflow=true;return;}
      frames.push({phase,y:event.metadata.scrollOffsetY,data:event.data});
    });
    // Keep a short, bounded recording, at full resolution for small clock text.
    const middle=await capture();
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpuRate});
    await cdp.send('Page.startScreencast',{format:'jpeg',quality:65,everyNthFrame:1,maxWidth:viewport.width,maxHeight:viewport.height});
    try {
      for (const [index,pane] of panes.entries()) {
        phase=index===0?'editor':'preview';
        const x=pane.x+pane.width/2,y=pane.y+pane.height/2;
        await page.mouse.move(x,y);
        if(!index)await page.mouse.click(x,y);
        for(let repeat=0;repeat<2;repeat++) {
          for(const dy of [1000,880,740,500,300,-1000,-880,-740,-500,-300,1050,-1050]) {
            await page.mouse.wheel(0,dy);await page.waitForTimeout(6);
          }
        }
        await page.waitForTimeout(140);
      }
      phase='transition';await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await page.waitForTimeout(200);
      phase='top';await page.mouse.move(viewport.width-20,350);
      for(const dy of [6,-6,8,-8,4,-4]){await page.mouse.wheel(0,dy);await page.waitForTimeout(60);}
    } finally {await cdp.send('Page.stopScreencast');active=false;await cdp.detach();}
    assert(!overflow,'recording exceeded the frame buffer; reduce the recording duration');
    const decoder=await context.newPage();
    await decoder.evaluate(prepareDetector,{labels,panes,viewport});
    const controls=await decoder.evaluate(([a,b])=>window.calibrate(a,b),[top,middle]);
    assert.deepEqual(controls,{topPresent:true,missingTop:false,normal:{timeBar:false,blankBoth:false},
      misplaced:true,oneBlank:false,bothBlank:true},'pixel detector controls');
    const failures=[],samples={editor:[],preview:[],top:[]};
    for(const [i,frame] of frames.entries()) {
      if(!Object.hasOwn(samples,frame.phase))continue;
      const result=await decoder.evaluate(data=>window.inspect(data),frame.data);
      frame.data=null;samples[frame.phase].push(frame.y);
      const topFrame=frame.phase==='top';
      if(topFrame?!result.timeBar:(result.timeBar || result.blankBoth))failures.push({frame:i,phase:frame.phase,y:frame.y,...result});
    }
    for(const side of ['editor','preview']) {
      const ys=samples[side];
      assert(ys.length>=8 && Math.min(...ys)>viewport.height && Math.max(...ys)-Math.min(...ys)>1500 &&
        ys.some((y,i)=>y<ys[i-1]-100) && ys.some((y,i)=>y>ys[i-1]+100),
      'insufficient genuine bidirectional middle-page frames over '+side);
    }
    assert(samples.top.length>=2 && samples.top.every(y=>y<=10),'missing exposed time-bar frames');
    console.log('Captured frames',Object.fromEntries(Object.entries(samples).map(([k,v])=>[k,v.length])));
    assert.equal(failures.length,0,'unexpected painted frames: '+JSON.stringify(failures.slice(0,12)));
    console.log('PASS: dense two-column frames and clock visibility during fast scrolling.');
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});

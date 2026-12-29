// Exercise the theme controls and the actual drawings shown on both input cards.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

const inputs = {
  vision: ['红外', '可见光', '互补信息，融合表达'],
  perception: ['图像', '三维', '跨越模态，理解场景'],
  research: ['论文', '实验', '连接知识，探索新可能']
};

async function checkCoverSpacing(browser,base) {
  const page=await browser.newPage({viewport:{width:641,height:844},reducedMotion:'reduce'});
  try{
    await page.goto(new URL('index.html#reading',base).href);
    const tabs=page.locator('[data-reading-tab]');
    for(const width of [320,390,641,760,981,1101,1440]){
      await page.setViewportSize({width,height:844});
      for(const tab of await tabs.all()){
        await tab.click();
        const cards=page.locator('[data-reading-group]:visible .reading-cover');
        assert.ok(await cards.count());
        const bad=await cards.evaluateAll(async links=>{
          await document.fonts.ready;
          return links.filter(link=>{
            const box=link.querySelector('.cover-engagement');
            if(!box)return false;
            link.classList.add('stats-in-view');
            const panel=box.getBoundingClientRect();
            const title=link.querySelector('.cover-identity strong').getBoundingClientRect();
            const cells=Array.from(box.querySelectorAll('.cover-counts>span'),cell=>{
              const text=Array.from(cell.children,el=>el.getBoundingClientRect());
              return {left:Math.min(...text.map(r=>r.left)),right:Math.max(...text.map(r=>r.right))};
            });
            link.classList.remove('stats-in-view');
            return title.bottom>panel.top || cells.some((c,i)=>c.right>panel.right ||
              (i>0 && c.left<cells[i-1].right+4));
          }).map(link=>link.dataset.coverArticle);
        });
        assert.deepEqual(bad,[],width+'px cover title and counts must not overlap');
      }
    }
    console.log('PASS: reading cover spacing in every tab and narrow tablet layouts.');
  }finally{await page.close();}
}

async function checkMode(page, mode) {
  const scene = page.locator('.fusion-scene');
  assert.equal(await scene.getAttribute('data-mode'), mode);
  assert.deepEqual(await scene.locator('[data-signal-mode][aria-pressed="true"]').evaluateAll(
    buttons => buttons.map(button => button.dataset.signalMode)), [mode]);
  const labels = await Promise.all(['left','right','result'].map(key => scene.locator('[data-scene-'+key+']').innerText()));
  assert.deepEqual(labels, inputs[mode]);
  const drawings = await scene.locator('.modality-node').evaluateAll(cards => cards.map(card => {
    const visible = [...card.querySelectorAll('svg[data-signal-art]')].filter(svg =>
      svg.checkVisibility({opacityProperty:true,visibilityProperty:true}) && svg.getBoundingClientRect().width > 0);
    return visible.map(svg => {
      // Compare figure geometry independently of the theme's colors, IDs and text.
      const attributes = ['d','points','x','y','x1','y1','x2','y2','cx','cy','r','rx','ry','width','height','transform','href'];
      const shapes = [...svg.querySelectorAll('path,polygon,polyline,circle,rect,line,ellipse,use')]
        .filter(shape => !shape.closest('defs,clipPath,mask'))
        .map(shape => [shape.localName, ...attributes.map(name => shape.getAttribute(name))]);
      return {mode:svg.dataset.signalArt, shapes};
    });
  }));
  assert.deepEqual(drawings.map(card => card.map(art => art.mode)), [[mode],[mode]]);
  assert.ok(drawings.every(([art]) => art.shapes.length > 0));
  return drawings.map(([art]) => JSON.stringify(art.shapes));
}

// Both views depict the same subject in the same part of the image. The
// ordinary static SVG must paint without script, external images or fonts.
async function checkVisionPair(page) {
  const subject = await page.locator('.signal-window svg[data-signal-art="vision"]').evaluateAll(views => views.map(svg => {
    const targets = [...svg.querySelectorAll('.signal-cat-outline')].filter(el => !el.closest('defs'));
    const view = svg.viewBox.baseVal;
    const shapes = targets.map(el => el.getBoundingClientRect()).filter(r => r.width && r.height);
    const frame = svg.getBoundingClientRect();
    const axes=[['left','right','width'],['top','bottom','height']];
    const center=axes.map(([lo,hi,size])=>
      ((Math.min(...shapes.map(r=>r[lo]))+Math.max(...shapes.map(r=>r[hi])))/2-frame[lo])/frame[size]);
    const paintRefs = [...svg.querySelectorAll('*')].flatMap(el => [...el.attributes].flatMap(a =>
      a.name === 'href' || a.name === 'xlink:href' ? [a.value] :
      [...a.value.matchAll(/url\(\s*["']?([^)'"]+)["']?\s*\)/g)].map(match => match[1])));
    return {view:[view.width,view.height], ink:shapes.length>0, center,
      decoration:svg.closest('.signal-window').getAttribute('aria-hidden'),
      external:svg.querySelectorAll('image,foreignObject,script').length,
      invalidRefs:paintRefs.filter(ref=>!ref.startsWith('#') || !document.getElementById(ref.slice(1)))};
  }));
  assert.equal(subject.length,2);
  for(const art of subject) {
    assert.deepEqual(art.view,[144,80]);assert.equal(art.ink,true,'The paired subject is visible inside each SVG');
    assert.equal(art.decoration,'true');assert.equal(art.external,0);assert.deepEqual(art.invalidRefs,[]);
  }
  for(let axis=0;axis<2;axis++) assert.ok(Math.abs(subject[0].center[axis]-subject[1].center[axis])<.13,
    'The subject should line up when comparing infrared and visible light');
}

// Seek the shared pose in SVG coordinates so viewport size and card tilt do
// not affect the checks. A stretch should articulate the cat within its frame.
async function checkCatStretch(page) {
  const metrics = await page.locator('[data-signal-art="vision"]').evaluateAll(views => views.map(svg => {
    const cat = svg.querySelector('.signal-cat-outline');
    const parts = ['body','head','foreleg','forepaw'].map(name => cat.querySelector('.cat-'+name));
    const outlines = parts.map(group => group.querySelector('path'));
    const eyes=cat.querySelector('.cat-eyes'), lids=cat.querySelector('.cat-lids');
    const loops = cat.getAnimations({subtree:true});
    const frame = svg.closest('.signal-window').getBoundingClientRect();
    function pose(t) {
      loops.forEach(a => { a.currentTime=a.effect.getTiming().duration*t; });
      const matrices = outlines.map(path => svg.getScreenCTM().inverse().multiply(path.getScreenCTM()));
      const landmarks = [[84,28],[37,28],[69,60],[47,63]].map(([x,y],i) => {
        const point=new DOMPoint(x,y).matrixTransform(matrices[i]); return [point.x,point.y];
      });
      const inverses=matrices.map(m=>m.inverse());
      let neckJoined=false,legJoined=false,pawJoined=false;
      for(let y=44;y<68;y+=1.4) for(let x=19;x<77;x+=1.4) {
        const point=new DOMPoint(x,y);
        const [body,head,leg,paw]=outlines.map((p,i)=>p.isPointInFill(point.matrixTransform(inverses[i])));
        neckJoined ||= body && head;
        legJoined ||= leg && (head || body);
        pawJoined ||= leg && paw;
      }
      const open=Number(getComputedStyle(eyes).opacity), shut=Number(getComputedStyle(lids).opacity);
      const aperture=Math.abs(eyes.getScreenCTM().d / cat.querySelector('.cat-head').getScreenCTM().d);
      return {landmarks,joined:neckJoined && legJoined && pawJoined,open,shut,aperture};
    }
    const poses=[0,.2,.38,.53,.8].map(pose);
    loops.forEach(a => { a.currentTime=0; });
    const after=svg.closest('.signal-window').getBoundingClientRect();
    return {poses,frameStable:Math.abs(frame.width-after.width)<.01 && Math.abs(frame.height-after.height)<.01};
  }));
  for(const {poses,frameStable} of metrics) {
    assert.ok(frameStable && poses.every(p => p.joined),'The cat stays connected within its frame throughout the stretch');
    const [body,head,shoulder,paw]=poses[2].landmarks, rest=poses[0].landmarks;
    assert.ok(rest[0][1]-body[1]>5 && head[1]-rest[1][1]>3 && rest[3][0]-paw[0]>21 && paw[0]<head[0]-5,
      'The arched back and paw extending past the face visibly change the silhouette');
    assert.ok(Math.abs(rest[2][0]-shoulder[0])<1,'The shoulder remains anchored');
    assert.ok([poses[1],poses[2]].every(p=>p.open>.98 && p.shut<.02 && p.aperture>.96),
      'The sleeping lids disappear and full-height eyes stay open through the stretch');
    assert.ok([poses[0],poses[4]].every(p=>p.open<.02 && p.shut>.98),'Closed lids return at rest');
    for(const [i,point] of poses[4].landmarks.entries()) assert.ok(point.every((v,j)=>Math.abs(v-rest[i][j])<.01),'Each cycle returns to rest');
  }
  metrics[0].poses.forEach((p,t)=>p.landmarks.forEach((point,i)=>
    point.forEach((v,j)=>assert.ok(Math.abs(v-metrics[1].poses[t].landmarks[i][j])<.01,'The two views stay registered'))));
}

async function checkControls(browser, base, width) {
  const mobile = width < 500;
  const page = await browser.newPage({viewport:{width,height:820},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'});
  try {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL('index.html',base).href);
    await page.evaluate(() => document.fonts.ready);
    const scene = page.locator('.fusion-scene');
    await scene.scrollIntoViewIfNeeded();
    const theme = name => scene.locator('[data-signal-mode="'+name+'"]');
    const drawings = [new Set(),new Set()];
    const originalHeight = await scene.evaluate(el => el.offsetHeight);
    await checkVisionPair(page);
    assert.ok(await scene.locator('.signal-cat-outline').evaluateAll(subjects => subjects.every(s =>
      s.getAnimations({subtree:true}).length === 0 && +getComputedStyle(s.querySelector('.cat-eyes')).opacity === 0 &&
      +getComputedStyle(s.querySelector('.cat-lids')).opacity === 1)), 'Reduced motion keeps the cats asleep');
    for (const mode of Object.keys(inputs)) {
      if (mobile) await theme(mode).tap(); else await theme(mode).click();
      (await checkMode(page,mode)).forEach((art, i) => drawings[i].add(art));
      assert.equal(await scene.evaluate(el => el.offsetHeight),originalHeight,'Switching themes should preserve the space reserved for the scene');
      assert.ok(await scene.evaluate(el => {
        const cards = [...el.querySelectorAll('.modality-node')].map(n => n.getBoundingClientRect());
        return cards[0].left >= 0 && cards[0].right < cards[1].left && cards[1].right <= document.documentElement.clientWidth &&
          document.documentElement.scrollWidth <= document.documentElement.clientWidth+1;
      }), 'Both input cards should fit at '+width+'px');
    }
    assert.deepEqual(drawings.map(set => set.size),[3,3],'Both cards need a different drawing for each theme');
    await theme('research').focus();
    for (const [key,mode] of [['ArrowRight','vision'],['ArrowLeft','research'],['Home','vision'],['End','research']]) {
      await page.keyboard.press(key);
      assert.equal(await theme(mode).evaluate(button => button === document.activeElement),true);
      await checkMode(page,mode);
    }
    for (const [key,mode] of [['Enter','perception'],['Space','vision']]) {
      await theme(mode).focus();
      await page.keyboard.press(key);
      await checkMode(page,mode);
    }
    assert.deepEqual(errors,[]);
  } finally {await page.close();}
}

async function checkWorkbench(browser,base,width) {
  const touch=width<500;
  const page=await browser.newPage({viewport:{width,height:820},hasTouch:touch,isMobile:touch,reducedMotion:'no-preference'});
  try {
    await page.goto(new URL('index.html',base).href);
    await page.evaluate(()=>document.fonts.ready);
    const card=page.locator('.workbench-metrics'),chart=card.locator('.chart-sticks');
    assert.equal(await card.getAttribute('href'),'metrics.html#metric-lab');
    if(width>760) {
      const links=await page.locator('.workbench-copy .text-link').evaluateAll(els=>els.map(e=>e.offsetTop));
      assert.equal(links[0],links[1],'workbench actions align at '+width);
    }
    const pulse=()=>page.waitForFunction(()=>{
      const bars=[...document.querySelectorAll('.chart-sticks i')];
      const animations=bars.map(bar=>bar.getAnimations());
      if(bars.length!==9 || animations.some(a=>a.length!==1))return false;
      animations.forEach(([a])=>a.pause());
      return true;
    },null,{timeout:5000});
    const stopped=()=>page.waitForFunction(()=>!document.querySelector('.chart-sticks').getAnimations({subtree:true}).length,null,{timeout:3000});
    const show=()=>card.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await show();await pulse();
    if(width>760){
      const active=await page.evaluate(()=>['.chart-sticks','.palette-fan'].map(sel=>{
        const items=document.querySelector(sel).getAnimations({subtree:true});
        return Math.round(Math.max(...items.map(m=>m.effect.getComputedTiming().endTime)));
      }));
      assert.deepEqual(active,[920,920],'both drawings play together');
    }
    const metrics=await chart.evaluate(el=>{
      const art=el.parentElement, bars=[...el.children],motion=bars.map(b=>b.getAnimations()[0]);
      const timings=motion.map(a=>a.effect.getTiming());
      const frame=position=>{
        motion.forEach((a,i)=>{a.currentTime=timings[i].delay+position*timings[i].duration;});
        const floor=art.getBoundingClientRect().bottom;
        return bars.map(b=>floor-b.getBoundingClientRect().top);
      };
      const height=art.parentElement.offsetHeight;
      const start=frame(0),peak=frame(.42),end=frame(.999);
      const labelBottom=Math.max(...[...art.querySelectorAll('span')].map(n=>n.getBoundingClientRect().bottom));
      return {
        staggered:timings.every((t,i)=>t.iterations===1 && t.delay+t.duration<=1000 && (!i||t.delay>timings[i-1].delay)),
        bounce:start.every((h,i)=>h>6 && peak[i]>h+1 && Math.abs(end[i]-h)<.1),
        clear:art.getBoundingClientRect().bottom-labelBottom>Math.max(...peak),
        stable:height===art.parentElement.offsetHeight && document.documentElement.scrollWidth<=innerWidth+1
      };
    });
    assert.deepEqual(metrics,{staggered:true,bounce:true,clear:true,stable:true},'chart at '+width);
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await stopped();
    await show();await pulse();
    if(!touch){
      await chart.evaluate(el=>el.getAnimations({subtree:true}).forEach(a=>a.finish()));
      await stopped();await card.hover();await pulse();
    }
    const fan=page.locator('.palette-fan');
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    await page.waitForFunction(()=>!document.querySelector('.palette-fan').getAnimations({subtree:true}).length);
    await fan.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
    await page.waitForFunction(()=>document.querySelector('.palette-fan').getAnimations({subtree:true}).length===5,null,{timeout:3000});
    const timing=await fan.evaluate(el=>[...el.children].map(n=>{
      const animation=n.getAnimations()[0],t=animation.effect.getTiming();
      return [t.duration,t.delay,animation.effect.getKeyframes().some(k=>k.translate==='0px -9px'||k.translate==='0 -9px')];
    }));
    assert.deepEqual(timing,Array.from({length:5},(_,i)=>[600,i*80,true]));
    await page.emulateMedia({reducedMotion:'reduce'});await stopped();
    assert.equal(await fan.evaluate(n=>n.getAnimations({subtree:true}).length),0);
    await page.locator('.workbench-colors').focus();await page.keyboard.press('Shift+Tab');
    assert.ok(await card.evaluate(el=>el===document.activeElement),'keyboard access');
    await stopped();
  } finally {await page.close();}
}

async function checkPlayback(browser, base, width=1440) {
  const page = await browser.newPage({viewport:{width,height:900},reducedMotion:'no-preference'});
  try {
    await page.goto(new URL('index.html',base).href);
    const scene = page.locator('.fusion-scene');
    await scene.scrollIntoViewIfNeeded();
    const playback = active => page.waitForFunction(on => {
      const scene=document.querySelector('.fusion-scene');
      const drawings=[...scene.querySelectorAll('[data-signal-art="'+scene.dataset.mode+'"]')];
      return drawings.length===2 && drawings.every(art => art.getAnimations({subtree:true})
        .some(a => a.effect.getTiming().iterations === Infinity && a.playState === 'running') === on);
    },active,{timeout:5000});
    const keyframes=[new Set(),new Set()];
    for(const mode of Object.keys(inputs)){
      await scene.locator('[data-signal-mode="'+mode+'"]').click();
      await playback(true);
      const byCard=await scene.locator('.modality-node').evaluateAll((cards,selected)=>cards.map(card=>{
        const drawings=[...card.querySelectorAll('[data-signal-art]')];
        const loops=art=>art.getAnimations({subtree:true}).filter(a=>a.playState==='running' && a.effect.getTiming().iterations===Infinity);
        const visible=drawings.find(art=>art.dataset.signalArt===selected);
        return {
          frames:loops(visible).map(a=>a.effect.getKeyframes()),
          inactive:drawings.filter(art=>art!==visible).flatMap(loops).length
        };
      }),mode);
      byCard.forEach((card,i)=>{
        assert.equal(card.inactive,0,'Hidden drawings should have no background loop');
        keyframes[i].add(JSON.stringify(card.frames));
      });
    }
    assert.deepEqual(keyframes.map(set=>set.size),[3,3],'Each drawing should have its own motion');
    await scene.locator('[data-signal-mode]').evaluateAll(buttons => {
      for (const i of [1,2,0,2,1]) buttons[i].click();
    });
    // Wait for the real theme transition; no fixed timeout or assumed fade duration.
    await scene.evaluate(el => Promise.allSettled(el.getAnimations({subtree:true})
      .filter(a => Number.isFinite(a.effect.getComputedTiming().endTime)).map(a => a.finished)));
    await checkMode(page,'perception');
    await scene.locator('[data-signal-mode="vision"]').click();
    await playback(true);
    await checkCatStretch(page);
    await page.evaluate(() => window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
    await playback(false);
    // 装饰图层、时间栏和 SVG 封面本身都可能有独立的循环动画。
    await page.waitForFunction(()=>!document.getAnimations().some(a=>
      a.playState==='running' && a.effect.getTiming().iterations===Infinity &&
      a.effect.target?.closest('.fusion-hero,.daily-bar,.reading-cover')
    ),null,{timeout:4000});
    await scene.scrollIntoViewIfNeeded();
    await playback(true);
    await page.waitForFunction(()=>document.querySelector('.hero-haze').getAnimations()
      .some(a=>a.playState==='running'),null,{timeout:4000});
    await page.emulateMedia({reducedMotion:'reduce'});
    await playback(false);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await playback(true);
    await page.emulateMedia({reducedMotion:'reduce'});
    await scene.scrollIntoViewIfNeeded();
    await playback(false);
    await scene.locator('[data-signal-mode="research"]').click();
    await checkMode(page,'research');
    await playback(false);
  } finally {await page.close();}
}

(async()=>{
  const local = process.env.BASE_URL ? null : await serve();
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
    const base = process.env.BASE_URL || local.url;
    await checkCoverSpacing(browser,base);
    for (const width of [320,390,1440]) await checkControls(browser,base,width);
    for (const width of [320,1440]) await checkPlayback(browser,base,width);
    for (const width of [390,700,920,1440]) await checkWorkbench(browser,base,width);
    console.log('PASS: all nine chart bars, aligned actions, re-entry, hover, keyboard and reduced motion.');
    const fallback=await browser.newPage({javaScriptEnabled:false});
    try {
      await fallback.goto(new URL('index.html',base).href);
      await checkMode(fallback,'vision');
      await checkVisionPair(fallback);
      assert.ok(await fallback.locator('.signal-modes').isHidden(),'No-JavaScript readers should see the default diagram without inactive buttons');
    } finally {await fallback.close();}
    console.log('PASS: paired local SVG subjects, six distinct input drawings, keyboard and touch themes, rapid switching, stable layout, offscreen and reduced-motion playback.');
  } finally {
    await browser?.close();
    if (local) await new Promise(resolve => local.server.close(resolve));
  }
})().catch(error => {console.error(error);process.exitCode=1;});

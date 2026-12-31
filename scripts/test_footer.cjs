// Site-wide footer, including a GitHub Pages 404 served from an arbitrary path.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const serve=require('./browser_test_server.cjs');
const updates=require('../data/updates.json');
const years=[...new Set([updates.at(-1).time.slice(0,4),updates[0].time.slice(0,4)])].join('-');

const indexLinks=[
  ['文章目录','papers.html'],['学术资源','resources.html'],['我要投稿','submission.html'],
  ['更新日志','about.html#updates'],['关于我们','about.html']
];
async function checkIndex(footer,base){
  const actual=await footer.locator('.footer-index a[href]').evaluateAll(links=>links.map(a=>[a.innerText.trim(),a.href]));
  assert.deepEqual(actual,indexLinks.map(([name,url])=>[name,new URL(url,base).href]),
    'site index order and resolved URLs');
}
function luminance(color) {
  const rgb=color.match(/[\d.]+/g)?.map(Number);
  assert.ok(rgb && rgb.length>=3 && (rgb.length===3 || rgb[3]===1),'opaque computed CSS color: '+color);
  return rgb.slice(0,3).reduce((l,v,i)=>{
    const s=v/255;return l+[.2126,.7152,.0722][i]*(s<=.04045?s/12.92:((s+.055)/1.055)**2.4);
  },0);
}

// Look at the drawn label separately from the anchor. Enlarging the anchor can
// make a link lose hover at its edges or move adjacent click targets.
async function linkView(link) {
  return link.evaluate(async a=>{
    const label=a.querySelector('.nav-label');
    // Flush the new pointer state, then settle only this control's transitions.
    label.getBoundingClientRect();
    await Promise.allSettled(a.getAnimations({subtree:true})
      .filter(x=>Number.isFinite(x.effect.getComputedTiming().endTime)).map(x=>x.finished));
    const rect=e=>{const {x,y,width,height}=e.getBoundingClientRect();return [x,y,width,height]};
    const painted=e=>{const s=getComputedStyle(e);return [s.color,s.textDecorationLine,s.outlineStyle]};
    return {links:[...a.parentElement.querySelectorAll('a')].map(rect),label:rect(label),paint:[...painted(a),...painted(label)]};
  });
}

async function checkPrimaryNavigation(page,mobile){
  const nav=page.locator('#primary-nav'), header=page.locator('.menu-toggle');
  for(const name of ['我要投稿','学术资源','关于我们','首页']){
    if(mobile) await header.tap();
    const link=nav.getByRole('link',{name,exact:true}),href=await link.getAttribute('href');
    if(!mobile){
      await page.mouse.move(1,1);
      const measure=()=>link.evaluate(a=>{
        const range=document.createRange();range.selectNodeContents(a);
        const {x,y,width,height}=range.getBoundingClientRect();
        return [x,y,width,height,getComputedStyle(a).fontSize,getComputedStyle(a).transform];
      });
      await page.evaluate(()=>document.fonts.ready);
      const rest=await measure();
      await link.hover();assert.deepEqual(await measure(),rest,'Top navigation remains still on hover');
      await page.mouse.down();assert.deepEqual(await measure(),rest,'Top navigation remains still on press');
      await Promise.all([page.waitForURL(u=>u.pathname==='/'+href),page.mouse.up()]);
    }else{
      await Promise.all([page.waitForURL(u=>u.pathname==='/'+href),link.tap()]);
    }
    assert.equal(await nav.locator('[aria-current="page"]').textContent(),name);
  }
}

async function checkPointerFeedback(browser,base) {
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  try {
    await page.route('https://**/*',r=>r.abort());
    await page.goto(base+'index.html');
    await page.evaluate(()=>document.fonts.ready);
    await checkPrimaryNavigation(page,false);
    const all=page.locator('.footer-navigation a,.footer-brand');
    assert.ok(await all.evaluateAll(links=>links.length>10 && links.every(a=>a.querySelector('.nav-label'))));
    // Set keyboard modality and tab from the first link to the second.
    const first=page.locator('#primary-nav a').first();
    await first.focus();await page.keyboard.press('Tab');
    assert.ok(await page.locator('#primary-nav a').nth(1).evaluate(a=>{
      const s=getComputedStyle(a);
      return a.matches(':focus-visible') && s.outlineStyle!=='none' && parseFloat(s.outlineWidth)>0;
    }), 'Keyboard navigation keeps a visible focus ring on the anchor');
    await page.evaluate(()=>document.activeElement.blur());
    const targetGroups=['.footer-index a[href="about.html"]','.footer-social [data-qr-open]','.footer-brand'];
    for (const selector of targetGroups) {
      const link=page.locator(selector);
      await link.scrollIntoViewIfNeeded();
      await page.mouse.move(1,1);
      const rest=await linkView(link);
      await link.hover();
      const hover=await linkView(link);
      assert.deepEqual(hover.links,rest.links,'Hover leaves the anchor and neighbouring links in place: '+selector);
      assert.ok(hover.label[2]>rest.label[2] && hover.label[1]<rest.label[1], 'Hover enlarges and lifts the label: '+selector);
      await page.mouse.down();const press=await linkView(link);
      assert.deepEqual(press.links,rest.links,'Press leaves the hit area in place: '+selector);
      assert.ok(press.label[2]<hover.label[2],'Press responds to the pointer: '+selector);
      // Release away from the link; this check does not need to navigate.
      await page.mouse.move(1,1);await page.mouse.up();
      assert.deepEqual((await linkView(link)).label,rest.label,'Label returns to its resting position: '+selector);
    }
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForFunction(()=>document.documentElement.dataset.motion==='off');
    for(const selector of targetGroups) {
      const link=page.locator(selector);await link.scrollIntoViewIfNeeded();
      await page.mouse.move(1,1);const rest=await linkView(link);
      await link.hover();const hover=await linkView(link);
      assert.deepEqual(hover.label,rest.label,'Reduced motion leaves the label still: '+selector);
      assert.notDeepEqual(hover.paint,rest.paint,'Reduced motion retains a visible hover indication: '+selector);
    }
  } finally {await page.close();}
}

async function checkTouchFeedback(browser,base) {
  const page=await browser.newPage({viewport:{width:320,height:740},isMobile:true,hasTouch:true,reducedMotion:'no-preference'});
  try {
    await page.route('https://**/*',r=>r.abort());
    await page.goto(base+'index.html');await page.evaluate(()=>document.fonts.ready);
    await checkPrimaryNavigation(page,true);
    const opener=page.locator('.footer-social [data-qr-open]');
    await opener.scrollIntoViewIfNeeded();const rest=await linkView(opener);
    await opener.tap();assert.ok(await page.locator('#wechat-dialog[open]').isVisible());
    await page.locator('#wechat-dialog [data-qr-close]').tap();
    // Chromium retains :active briefly after a tap. Wait for the natural
    // release and its return transition rather than sampling the pressed frame.
    await page.waitForFunction(width=>{
      const a=document.querySelector('.footer-social [data-qr-open]');
      return !a.matches(':active') && Math.abs(a.querySelector('.nav-label').getBoundingClientRect().width-width)<.01;
    },rest.label[2],{timeout:4000});
  } finally {await page.close();}
}
async function run(){
  const local=await serve(),root=path.resolve(__dirname,'..');
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    await checkPointerFeedback(browser,local.url);await checkTouchFeedback(browser,local.url);
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    await page.route('https://**/*',r=>r.abort());
    await page.goto(local.url+'index.html');
    const footer=page.locator('footer.site-footer');
    await page.evaluate(()=>document.fonts.ready);
    await checkIndex(footer,local.url);
    assert.equal(await footer.locator('.quick-open,.motion-toggle,.reader-tools').count(),0);
    const socials=footer.locator('.footer-social');
    for(const label of ['知乎','抖音','小红书']){
      const link=socials.getByRole('link',{name:new RegExp(label)});
      assert.equal(await link.count(),1,label);
      const href=new URL(await link.getAttribute('href'),local.url);
      assert.equal(href.protocol,'https:',label);
    }
    for(const width of [1440,1280,1024,1023,921,768,390,360,320]){
      await page.setViewportSize({width,height:900});
      await page.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
      const layout=await footer.evaluate(el=>{
        const rect=n=>{const {left,top,right,bottom,width,height}=n.getBoundingClientRect();return {left,top,right,bottom,width,height}};
        const controls=[...el.querySelectorAll('a[href],button')].filter(e=>e.getClientRects().length);
        const hit=e=>{const r=rect(e);return e.contains(document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2));};
        const box=sel=>rect(el.querySelector(sel));
        const brand=el.querySelector('.footer-brand'),watermark=el.querySelector('.footer-copyright');
        return {nav:box('.footer-navigation'),identity:box('.footer-identity'),brand:rect(brand),copyright:rect(watermark),copyrightClear:hit(watermark),
          background:getComputedStyle(el).backgroundColor,foreground:[...controls,watermark].map(n=>getComputedStyle(n).color),
          avatar:box('.footer-brand img'),text:brand.textContent,rights:watermark.textContent,viewport:document.documentElement.clientWidth,
          links:controls.map(e=>{
            const r=rect(e); const top=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);
            return {...r,text:e.innerText.trim(),hit:!!top && e.contains(top),cover:top?.outerHTML.slice(0,100)};
          }),
          linkRows:[...el.querySelectorAll('.footer-navigation a[href],.footer-navigation button')].map(rect),
          groups:['.footer-index','.footer-social'].map(s=>[...el.querySelectorAll(s+' a[href]')].map(rect))};
      });
      assert.match(layout.text,/多模态信息融合/);assert.ok(layout.rights.startsWith('© '+years+' '),layout.rights);
      const back=luminance(layout.background);
      assert.ok(back<.12,'footer has a dark background at '+width);
      for(const color of new Set(layout.foreground)){
        const front=luminance(color);
        assert.ok((front+.05)/(back+.05)>=4.5,'readable footer link/copyright contrast at '+width+'px: '+color);
      }
      assert.ok(layout.nav.bottom<=layout.identity.top+1,'navigation precedes the identity row at '+width);
      assert.ok(layout.avatar.width>0 && layout.avatar.height>0);
      assert.ok(Math.abs(layout.brand.left + layout.copyright.right - layout.viewport)<2,
        'footer brand, text and copyright stay centered at '+width+'px');
      for(const box of [layout.nav,layout.identity,...layout.links,layout.copyright])
        assert.ok(box.width>0 && box.height>0 && box.left>=-1 && box.right<=layout.viewport+1,
          (box.text||'footer')+' fits at '+width+'px: '+JSON.stringify(box));
      for(const link of layout.links) assert.ok(link.hit,link.text+' is obscured at '+width+'px by '+link.cover);
      for(let i=0;i<layout.links.length;i++)for(const b of layout.links.slice(i+1)){
        const a=layout.links[i];
        assert.ok(Math.min(a.right,b.right)-Math.max(a.left,b.left)<=1 || Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)<=1,
          a.text+' overlaps '+b.text+' at '+width+'px');
      }
      assert.ok(Math.max(layout.brand.top,layout.copyright.top)<Math.min(layout.brand.bottom,layout.copyright.bottom),
        'brand and copyright share a row at '+width);
      assert.ok(layout.copyrightClear,'copyright is covered at '+width+'px');
      if(width<=390){
        for(const row of layout.groups) assert.ok(Math.max(...row.map(r=>r.top))<Math.min(...row.map(r=>r.bottom)),
          'each mobile navigation group fits on one line at '+width+'px');
      }
      if(width>=1280){
        // Previous compact desktop bands measured 64 + 72 CSS pixels.
        assert.ok(layout.nav.height+layout.identity.height>136,'desktop footer gains vertical space at '+width);
        assert.ok(layout.linkRows.length>=5 && Math.max(...layout.linkRows.map(r=>r.top))<Math.min(...layout.linkRows.map(r=>r.bottom)),
          'site index and social links occupy one row at '+width);
      }
    }
    const opener=footer.locator('[data-qr-open]');
    await opener.click();
    assert.ok(await page.locator('#wechat-dialog[open]').isVisible());
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>document.activeElement===document.querySelector('.site-footer [data-qr-open]'));
    const missing=new URL('missing/deep/footer-check',local.url).href;
    await page.route(missing,r=>r.fulfill({status:404,contentType:'text/html; charset=utf-8',path:path.join(root,'404.html')}));
    assert.equal((await page.goto(missing)).status(),404);
    await checkIndex(footer,local.url);
    const nested=await footer.locator('a').evaluateAll(links=>links.map(a=>a.href));
    assert.ok(nested.includes(new URL('index.html',local.url).href));
    assert.ok(nested.includes(new URL('about.html#updates',local.url).href));
    assert.ok(nested.includes(new URL('about.html#connect',local.url).href));
    assert.ok(nested.every(u=>!new URL(u).pathname.startsWith('/missing/')));
    for(const file of (await fs.readdir(root)).filter(n=>n.endsWith('.html'))){
      const raw=(await fs.readFile(path.join(root,file),'utf8')).match(/<footer\b[^>]*class="site-footer"[^>]*>[\s\S]*?<\/footer>/)?.[0];
      assert.ok(raw,file+' missing site footer');
      for(const name of ['footer-navigation','footer-index','footer-social','footer-identity','footer-brand','footer-copyright'])
        assert.ok(raw.match(new RegExp('class="[^"]*\\b'+name+'\\b')),file+' missing '+name);
    }
    console.log('PASS: native top navigation, stable footer hover and press, reduced motion, touch, dark footer, readable contrast, five ordered index links, desktop/mobile layout, QR focus and nested 404.');
  }finally{await browser?.close();await new Promise(resolve=>local.server.close(resolve));}
}
run().catch(e=>{console.error(e);process.exitCode=1});

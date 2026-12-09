// Site-wide footer, including a GitHub Pages 404 served from an arbitrary path.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const serve=require('./browser_test_server.cjs');

async function run(){
  const local=await serve(),root=path.resolve(__dirname,'..');
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    await page.route('https://**/*',r=>r.abort());
    await page.goto(local.url+'index.html');
    const footer=page.locator('footer.site-footer');
    await page.evaluate(()=>document.fonts.ready);
    const targets=await footer.locator('a').evaluateAll(links=>links.map(a=>({text:a.innerText.trim(),href:a.href})));
    assert.ok(targets.some(a=>a.href.endsWith('about.html#updates')),'update log remains accessible');
    assert.ok(targets.some(a=>a.href.endsWith('papers.html')),'paper index remains accessible');
    assert.ok(targets.some(a=>a.href.endsWith('resources.html')),'resource index remains accessible');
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
          avatar:box('.footer-brand img'),text:brand.textContent,rights:watermark.textContent,viewport:document.documentElement.clientWidth,
          links:controls.map(e=>{
            const r=rect(e); const top=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);
            return {...r,text:e.innerText.trim(),hit:!!top && e.contains(top),cover:top?.outerHTML.slice(0,100)};
          }),
          linkRows:[...el.querySelectorAll('.footer-navigation a[href],.footer-navigation button')].map(rect),
          groups:['.footer-index','.footer-social'].map(s=>[...el.querySelectorAll(s+' a[href]')].map(rect))};
      });
      assert.match(layout.text,/多模态信息融合/);assert.match(layout.rights,/©/);assert.match(layout.rights,/\b20\d{2}\b/);
      assert.ok(layout.nav.bottom<=layout.identity.top+1,'navigation precedes the identity row at '+width);
      assert.ok(layout.avatar.width>0 && layout.avatar.height>0);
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
    console.log('PASS: shared two-row footer, desktop/mobile layout, platform links, QR keyboard focus, and nested 404.');
  }finally{await browser?.close();await new Promise(resolve=>local.server.close(resolve));}
}
run().catch(e=>{console.error(e);process.exitCode=1});

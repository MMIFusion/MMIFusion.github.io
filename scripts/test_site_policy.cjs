// Verify emitted policies and exercise only ordinary, supported reader actions.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto'),{chromium}=require('playwright'),serve=require('./browser_test_server.cjs');
const root=path.resolve(__dirname,'..');
const hash=text=>"'sha256-"+createHash('sha256').update(text).digest('base64')+"'";
async function test(){
  const local=await serve();let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    const context=await browser.newContext({reducedMotion:'reduce'});
    await context.addInitScript(()=>{window.policyNotices=[];document.addEventListener('securitypolicyviolation',e=>window.policyNotices.push([e.effectiveDirective,e.blockedURI]));});
    const page=await context.newPage(),source=name=>fs.readFileSync(path.join(root,'assets',name),'utf8');
    const loadErrors=[];
    page.on('pageerror',err=>loadErrors.push(String(err)));
    page.on('response',r=>{if(r.url().startsWith(local.url) && r.status()>=400)loadErrors.push(r.status()+' '+r.url());});
    const basics=['page-bootstrap.js','live-bar.js'].map(name=>hash(source(name)));
    const prefetch=source('navigation-prefetch.json').trim();
    const ruleHashes=[prefetch,prefetch.replace('"moderate"','"conservative"')].map(hash);
    for(const name of fs.readdirSync(root).filter(file=>file.endsWith('.html')).sort()){
      const studio=name==='submission.html';
      await page.goto(local.url+name);
      if(studio){
        // The sample formula exercises the local MathJax loader.
        await page.locator('#sub-preview article [data-formula],#sub-preview article [data-tex]').first().waitFor({state:'attached'});
        assert.ok(await page.locator('#sub-preview article svg').count()>0,'formula SVG is present');
      }
      if(name==='metrics.html')await page.waitForFunction(()=>!document.querySelector('#metric-export').disabled);
      if(name==='resources.html'){await page.locator('#resource-query').fill('VIF');await page.locator('#resource-search li a').first().waitFor();}
      const state=await page.evaluate(()=>{
        const policy=document.querySelector('meta[http-equiv="Content-Security-Policy"]');
        const directives=Object.fromEntries(policy.content.split(/;\s*/).map(s=>{const [key,...values]=s.trim().split(/\s+/);return [key,values.join(' ')];}));
        return {before:[...document.head.querySelectorAll('script,link,style')].every(n=>Boolean(policy.compareDocumentPosition(n)&Node.DOCUMENT_POSITION_FOLLOWING)),directives,
          js:document.documentElement.classList.contains('js'),referrer:document.querySelector('meta[name=referrer]')?.content,
          handlers:[...document.querySelectorAll('*')].some(n=>n.getAttributeNames().some(a=>/^on/i.test(a))),
          inline:[...document.querySelectorAll('script:not([src])')].filter(s=>!s.type || s.type==='text/javascript').map(s=>s.textContent),
          notices:window.policyNotices};
      });
      assert.equal(state.before,true,name);assert.equal(state.js,true,name);assert.equal(state.referrer,'no-referrer',name);
      const d=state.directives,expected=studio?[...basics,hash(source('submission-fragment.js'))]:basics;
      assert.deepEqual(state.inline.map(hash).sort(),[...expected].sort(),name);
      assert.deepEqual(new Set(d['script-src'].split(' ')),new Set(["'self'",...ruleHashes,...expected]),name);
      for(const key of ['object-src','base-uri','script-src-attr'])assert.equal(d[key],"'none'",name);
      assert.equal(d['form-action'],"'self'",name);
      assert.equal(state.handlers,false,name);assert.deepEqual(state.notices,[],name);
      // Do not count a horizontally scrollable tool as document overflow.
      for(const width of [320,1280]){
        await page.setViewportSize({width,height:820});
        await page.evaluate(()=>document.fonts.ready);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),
          name+' overflows the viewport at '+width+'px');
      }
      assert.deepEqual(loadErrors,[],name+' should load without script errors or missing local assets');
    }
    // 慢网时先显示首批条目，目录脚本加载失败时恢复全部静态档案。
    let failCatalog;
    const gate=new Promise(resolve=>{failCatalog=resolve;});
    await page.route('**/assets/dataset-reader.js*',async r=>{await gate;await r.abort();});
    await page.goto(local.url+'datasets.html',{waitUntil:'commit'});
    await page.locator('#site-footer').waitFor({state:'attached'});
    const catalog=page.locator('#dataset-results .catalog-card');
    const seen=()=>page.locator('#dataset-results .catalog-card:visible').count();
    const firstBatch=await seen();
    failCatalog();
    await page.waitForLoadState('load');
    assert.equal(firstBatch,12);
    assert.equal(await seen(),await catalog.count());
    await page.route('**/assets/site.js*',r=>r.abort());
    await page.goto(local.url+'index.html');
    assert.equal(await page.locator('.reading-group:visible').count(),await page.locator('.reading-group').count());
    assert.equal(await page.locator('.rank-group:visible').count(),await page.locator('.rank-group').count());
    await page.route('**/assets/palette-gallery.js*',r=>r.abort());
    await page.route('**/assets/palettes.js*',r=>r.abort());
    await page.goto(local.url+'palettes.html');
    assert.ok(await page.locator('html').evaluate(n=>n.classList.contains('no-js')));
    assert.ok(await page.locator('#palette-studio').isHidden());
    assert.ok(await page.locator('.palette-gallery-stage img').count()>0);
    assert.ok(await page.locator('[data-palette-library] [data-palette-card]').count()>=500);
    assert.deepEqual(await page.evaluate(()=>window.policyNotices),[]);
    console.log('PASS: 16 pages, trusted scripts, math and search, static fallbacks, and no policy violations in tested flows.');
  }finally{await browser?.close();await new Promise(r=>local.server.close(r));}
}
test().catch(e=>{console.error(e);process.exitCode=1});

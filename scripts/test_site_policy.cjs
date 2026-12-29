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
    const navLinks=JSON.parse(prefetch).prefetch[0].where.and.find(rule=>rule.selector_matches).selector_matches;
    const ruleHashes=[prefetch,prefetch.replace('"moderate"','"conservative"')].map(hash);
    let helpers=0;
    page.on('request',r=>{if(r.url().includes('/reader-actions.js?'))helpers++;});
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
      const brands=await page.locator('.site-header .brand, .footer-brand').evaluateAll(
        (links,selector)=>links.map(link=>link.matches(selector)),navLinks);
      assert.deepEqual(brands,[name!=='index.html',name!=='index.html'],name+' home link prefetch scope');
      const d=state.directives,expected=[...basics];
      if(studio)expected.push(hash(source('submission-fragment.js')));
      if(name==='metrics.html')expected.push(hash(source('metric-preload.js')));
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
    // 中断投稿台的单个脚本，确认失败提示、联系方式和已保存的原稿。
    await page.goto(local.url+'submission.html');
    await page.locator('#sub-title').fill('加载中断前的测试稿');
    await page.waitForFunction(()=>document.getElementById('sub-draft-state').textContent==='已保存到本机');
    const draft=await page.locator('#sub-source').inputValue();
    assert.ok(draft.length);
    for(const part of ['render','workspace','export']){
      await page.route('**/assets/submission-'+part+'.js*',route=>route.abort(),{times:1});
      await page.reload();
      if(part==='export'){
        await page.locator('[data-sub-action="zip"]').first().click();
        assert.match(await page.locator('#sub-status').innerText(),/导出组件未加载/);
        assert.equal(await page.locator('#sub-source').inputValue(),draft);
      }else{
        assert.match(await page.locator('.sub-notice').innerText(),/未能加载/);
        assert.ok(await page.locator('.sub-workbench').isHidden());
        assert.ok(await page.locator('#sub-deliver a[data-qr-open]').first().isVisible());
      }
    }
    await page.reload();
    await page.waitForFunction(()=>!document.querySelector('[data-sub-action="copy"]').disabled);
    assert.equal(await page.locator('#sub-title').inputValue(),'加载中断前的测试稿');
    assert.equal(await page.locator('#sub-source').inputValue(),draft);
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
    await page.setViewportSize({width:390,height:844});
    for(const name of ['teams','venues','calendar']){
      await page.goto(local.url+name+'.html');
      assert.ok(await page.locator('.directory-toolbar').isHidden());
      assert.equal(await page.locator('.calendar-tools label:visible,#calendar-upcoming:visible').count(),0);
      const firstCard=page.locator('[data-directory-card]').first();
      assert.ok(await firstCard.isVisible(),name);
      assert.ok(await firstCard.locator('a[href^="https:"]:visible').count()>0,name+' first card has a public source');
    }
    // 公共脚本中断时，配色页本身仍能检索、翻页和复制。正常访问不额外请求工具脚本。
    assert.equal(helpers,0);
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copiedColor=text;}}});
    });
    await page.goto(local.url+'palettes.html');
    const basic=page.locator('#basic-palettes');
    await basic.locator('[data-palette-next]').first().click();
    assert.equal(helpers,1);
    assert.equal(new URL(page.url()).searchParams.get('basic-page'),'2');
    await basic.locator('[data-palette-search-input]').fill('rgb(249,233,231)');
    const red=basic.locator('[data-match-color="相同色"]').first();
    await red.click();
    assert.equal(await page.evaluate(()=>window.copiedColor),'#F9E9E7');
    const whole=basic.locator('.palette-actions [data-copy]').first();
    await whole.click();
    assert.equal(await page.evaluate(()=>window.copiedColor),await whole.getAttribute('data-copy'));
    await page.route('**/assets/reader-actions.js*',r=>r.abort(),{times:1});
    await page.goto(local.url+'palettes.html');
    assert.equal(await page.locator('[data-palette-card]').count(),require('../data/community.json').palettes.length*2);
    assert.ok(await basic.locator('.swatches button').first().isDisabled());
    await page.route('**/assets/palette-gallery.js*',r=>r.abort());
    await page.route('**/assets/palettes.js*',r=>r.abort());
    await page.goto(local.url+'palettes.html');
    assert.ok(await page.locator('html').evaluate(n=>n.classList.contains('no-js')));
    assert.ok(await page.locator('#palette-studio').isHidden());
    assert.ok(await page.locator('.palette-gallery-stage img').count()>0);
    assert.ok(await page.locator('[data-palette-library] [data-palette-card]').count()>=500);
    // 禁用脚本时，栏目样式也不能把不可操作的搜索和筛选控件重新显示出来。
    const staticPage=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:844}});
    await staticPage.goto(local.url+'index.html');
    assert.ok(await staticPage.locator('.hero-search').isHidden());
    assert.ok(await staticPage.locator('.reading-group').first().isVisible());
    await staticPage.goto(local.url+'calendar.html');
    assert.ok(await staticPage.locator('.calendar-view-options').isHidden());
    assert.ok(await staticPage.locator('.conference-card').first().isVisible());
    await staticPage.goto(local.url+'metrics.html');
    assert.ok(await staticPage.locator('.measure-content').isHidden());
    assert.ok(await staticPage.locator('.measure-library').isVisible());
    assert.ok(await staticPage.locator('#definition-VIF summary').isVisible());
    await staticPage.close();
    assert.deepEqual(loadErrors,[]);
    assert.deepEqual(await page.evaluate(()=>window.policyNotices),[]);
    console.log('PASS: 16 pages, trusted scripts, math and search, static fallbacks, and no policy violations in tested flows.');
  }finally{await browser?.close();await new Promise(r=>local.server.close(r));}
}
test().catch(e=>{console.error(e);process.exitCode=1});

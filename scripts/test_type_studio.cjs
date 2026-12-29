// 走真实渲染和复制流程。另测没有常用本机字体时的站内字库，避免 CI 依赖系统字形。
const assert = require('node:assert/strict');

async function checkSlowResources(browser,base){
  const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  try{
    await p.route('https://bsz.saop.cc/**',r=>r.abort());
    await p.clock.install();
    let attempts=0;
    await p.route('**/typefaces/catalog.json*',route=>{
      if(++attempts>1)return route.continue();
      // 第一份目录不响应，模拟连上服务器后一直收不到内容。
    });
    const pending=p.waitForRequest('**/typefaces/catalog.json*');
    await p.goto(new URL('palettes.html#font-studio',base).href);
    await pending;
    await p.clock.fastForward(16000);
    await p.locator('.type-status button').click({timeout:4000});
    await p.waitForSelector('#font-studio.is-ready');
    assert.equal(attempts,2);

    // 手选一个未使用过的站内字体，超时后只重试这张字卡。
    const font='**/typefaces/jetbrainsmono-0.woff2*';
    await p.route(font,()=>{},{times:1});
    const loading=p.waitForRequest(font);
    const card=p.locator('.type-card').first();
    const pick=card.locator('[data-type-face=en]');
    await pick.selectOption('jetbrainsmono');
    await loading;
    await p.clock.fastForward(16000);
    await card.locator('.type-retry').click({timeout:4000});
    await p.waitForFunction(()=>document.querySelector('.type-card [data-type-line=en]').dataset.preview==='jetbrainsmono');
    assert.equal(await pick.inputValue(),'jetbrainsmono');
    assert.ok(await card.locator('.type-retry').isHidden());
  }finally{await p.close();}
}

module.exports=async function checkTypeStudio(browser,base){
  await checkSlowResources(browser,base);
  for(const mobile of [false,true]){
    const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:924},
      reducedMotion:'reduce',hasTouch:mobile,isMobile:mobile,locale:'zh-CN',serviceWorkers:'block'});
    const page=await ctx.newPage(),requests=[],errors=[];
    const one=selector=>page.locator(selector).first();
    const pick=(index,key)=>page.locator('.type-card').nth(index).locator('[data-type-face="'+key+'"]');
    const choose=mode=>one('[data-type-mode="'+mode+'"]').click();
    const values=()=>page.locator('.type-card:visible').evaluateAll(cards=>cards.map(c=>[...c.querySelectorAll('select')].map(n=>n.value)));
    const ready=async()=>{
      await page.waitForFunction(()=>document.querySelector('#font-studio.is-ready')&&!document.querySelector('.type-card[aria-busy]'));
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
    };
    try{
      await page.route('**/*',route=>route.request().url().startsWith(base)&&route.request().method()==='GET'?route.continue():route.abort());
      page.on('request',r=>{if(r.url().includes('/typefaces/'))requests.push(r.url())});
      page.on('pageerror',e=>errors.push(e.message));
      await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(base).origin});
      if(mobile)await page.addInitScript(()=>{
        window.FontFace=class extends FontFace{
          constructor(name,...args){super(name,...args);this.isLocal=name.startsWith('MMITypeLocal');}
          load(){return this.isLocal?Promise.reject(new Error('no device font')):super.load();}
        };
      });
      await page.goto(base+'palettes.html');
      await page.evaluate(()=>document.fonts.ready);
      assert.equal(requests.length,0,'试排区离开首屏时不下载试排字体');
      await one('#font-studio').scrollIntoViewIfNeeded();await ready();
      const original=await values();
      assert.equal(original.length,mobile?2:4);
      if(mobile)assert.deepEqual(original[0],['notoserifsc','tinos','']);
      else assert.deepEqual(original.slice(2).map(row=>row[1]),['cmuserif','dejavusans']);
      const defaults=['多模态信息融合','MMIFusion','5201314'];
      const comicAvailable=await pick(1,'en').locator('option[value="Comic Sans MS"]:enabled').count();
      const bFont=comicAvailable?'Comic Sans MS':'comicrelief';
      assert.equal(original[1][1],bFont);
      const checkDefaults=async()=>{
        assert.deepEqual(await page.locator('[data-type-input]').evaluateAll(nodes=>nodes.map(n=>n.value)),defaults);
        assert.deepEqual(await page.locator('.type-card:visible .type-lines span').allTextContents(),original.flatMap(()=>defaults));
        const b=page.locator('.type-card').nth(1);
        assert.equal(await b.locator('[data-type-line=en]').getAttribute('data-preview'),bFont);
        const name=comicAvailable?'Comic Sans MS':'Comic Relief';
        assert.ok((await b.locator('[data-type-copy]').getAttribute('data-copy')).includes('英文：'+name));
      };
      await checkDefaults();
      assert.equal(await page.locator('.type-retry:visible').count(),0);
      const next=one('[data-type-step="1"]'),pin=one('[data-type-pin]');
      const pager=one('[data-type-page]');
      await choose('comic');await ready();
      const cartoon=await values();
      assert.equal(cartoon[0][0],'lxgwmarkergothic');
      assert.ok(['Comic Sans MS','comicrelief'].includes(cartoon[0][1]));
      if(mobile)assert.equal(cartoon[0][1],'comicrelief');
      assert.deepEqual(cartoon[1],['xiaolai','comicneue','']);
      assert.equal(await page.locator('.type-retry:visible').count(),0);
      await one('[data-type-step="-1"]').click();await ready();
      const last=await pager.innerText();
      await pick(0,'num').selectOption('jetbrainsmono');
      assert.equal(await pager.innerText(),last,'末页手动选字体不会回退');
      await next.click();await ready();assert.deepEqual(await values(),cartoon);
      if(!mobile){
        await choose('en');await next.click();await next.click();await ready();
        for(const i of [2,3])await page.locator('[data-type-pin]').nth(i).click();
        await pick(2,'en').selectOption('comicneue');await ready();
        const pinned=await values(),group=await pager.innerText();
        await one('[data-type-view]').click();
        for(const width of [390,1024,1440]){
          await page.setViewportSize({width,height:900});await ready();
        }
        assert.equal(await one('.type-proof').isVisible(),false);
        assert.deepEqual(await values(),pinned,'缩放往返保留自选和固定的组合');
        assert.equal(await pager.innerText(),group);
        assert.equal(await page.locator('[data-type-pin][aria-pressed=true]:visible').count(),2);
      }
      await one('[data-type-reset]').click();await ready();
      await pin.click();await next.click();await ready();
      assert.deepEqual((await values())[0],original[0]);
      assert.notDeepEqual((await values())[1],original[1]);
      await pin.click();
      for(const [i,key] of ['zh','en','num'].entries()){
        await choose(key);await ready();
        const shown=await values();
        for(let j=0;j<3;j++){
          const distinct=new Set(shown.map(row=>row[j]));
          assert.equal(distinct.size,i===j?shown.length:1,key+' 只切换选中的文字类型');
        }
      }
      await pick(0,'en').selectOption('inter');
      assert.equal(await one('[data-type-mode=pair]').getAttribute('aria-pressed'),'true');
      await pick(0,'zh').selectOption('notoserifsc');await pick(0,'num').selectOption('jetbrainsmono');
      const example=['红外图像与可见光','Fusion <T> & RGB','31.68 ± 0.42'];
      for(const [i,key] of ['zh','en','num'].entries())await one('[data-type-input="'+key+'"]').fill(example[i]);
      await ready();
      assert.equal(await page.locator('.type-retry:visible').count(),0);
      assert.deepEqual(await page.locator('.type-card:visible .type-lines span').allTextContents(),original.flatMap(()=>example));
      assert.ok(await one('.type-card').evaluate(el=>[...el.querySelectorAll('.type-lines span')].every(n=>getComputedStyle(n).fontFamily.includes('MMIType_'))));
      await one('[data-type-bold]').click();await one('[data-type-italic]').click();
      await one('[data-type-size]').selectOption('24');await ready();
      await one('[data-type-view]').click();
      const proof=one('.type-proof');
      await proof.waitFor();
      assert.deepEqual(await proof.locator('.type-proof-list span').allTextContents(),original.flatMap(()=>example));
      assert.deepEqual(await proof.locator('.type-proof-list span').first().evaluate(n=>{
        const s=getComputedStyle(n);return [s.fontSize,s.fontWeight,s.fontStyle,s.transform];
      }),['32px','700','italic','none']);
      await proof.locator('select').selectOption('12');await page.keyboard.press('Escape');
      assert.equal(await one('[data-type-size]').inputValue(),'12');
      await one('[data-type-copy]').click();
      const copied=await page.evaluate(()=>navigator.clipboard.readText());
      for(const text of ['Noto Serif SC','Inter','JetBrains Mono','12 pt','模拟粗体','模拟斜体'])assert.ok(copied.includes(text));
      await one('[data-type-reset]').click();await ready();assert.deepEqual(await values(),original);
      await checkDefaults();
      await one('[data-type-size]').selectOption('10.5');
      for(const width of mobile?[320,375,390,600]:[1440,1111,1110,1024,921,920,768,761,760,601]){
        await page.setViewportSize({width,height:890});await ready();
        const fits=await page.evaluate(()=>{
          const rect=selector=>document.querySelector(selector).getBoundingClientRect();
          const gallery=rect('#palette-showcase'),font=rect('#font-studio');
          // 比较完整的输入框边沿（包含文字标签），而非文字输入区自身。
          const boxes=selector=>Array.from(document.querySelectorAll(selector),n=>n.getBoundingClientRect()).filter(r=>r.width);
          const cards=boxes('.type-card'), fields=boxes('.type-inputs label');
          const [tools]=boxes('.type-format,.type-adjust');
          const aligned=(a,b)=>Math.abs(a.left-b.left)<=1 && Math.abs(a.right-b.right)<=1;
          const matches=cards.length===4 ? [...fields,tools].every((field,i)=>aligned(field,cards[i])) :
            cards.length===3 ? fields.every((field,i)=>aligned(field,cards[i])) :
            innerWidth<=600 ? [...fields,tools].every((field,i)=>aligned(field,cards[i%2])) :
            aligned({left:fields[0].left,right:fields[1].right},cards[0]) &&
            aligned({left:fields[2].left,right:tools.right},cards[1]);
          if(!matches || fields.some(r=>r.bottom>cards[0].top) || tools.bottom>cards[0].top)return false;
          return Math.abs(font.width-gallery.width)<1&&Math.abs(font.height-gallery.height)<=1&&
            rect('.type-deck').bottom<=rect('.type-foot').top+1&&
            [...document.querySelectorAll('#font-studio,.type-card,.type-faces label,.type-format,.type-adjust,.type-modes,.type-foot,.type-inputs input')].every(n=>n.scrollWidth<=n.clientWidth+1);
        });
        assert.ok(fits,'字卡与上方控件对齐、无溢出且与图廊等高 '+width);
      }
      assert.deepEqual(errors,[]);
      console.log('PASS type studio: '+(mobile?'phone without local fonts':'desktop')+', aligned preview, pin, comparison, proof, copy and reset.');
    }finally{await ctx.close();}
  }
};

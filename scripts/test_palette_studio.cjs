const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

// 延迟色盘脚本，验证初始化不会推移已经排好的图廊。
async function checkStudioSpace(browser,base) {
  const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  try {
    await page.route('**/assets/palettes.js*',async route=>{await gate;await route.continue();});
    await page.goto(new URL('palettes.html',base).href,{waitUntil:'commit'});
    await page.locator('#site-footer').waitFor({state:'attached'});
    await page.evaluate(()=>document.fonts.ready);
    const studio=page.locator('#palette-studio');
    const galleryTop=async width=>{
      await page.setViewportSize({width,height:900});
      return page.locator('#palette-showcase').evaluate(n=>n.getBoundingClientRect().top+scrollY);
    };
    const positions=new Map();
    for(const width of [1280,768,390,320])positions.set(width,await galleryTop(width));
    assert.ok(await studio.evaluate(n=>n.inert));
    release();
    await page.waitForLoadState('load');
    assert.ok(await studio.evaluate(n=>!n.inert));
    assert.equal(await studio.locator('.studio-swatches button[data-copy]').count(),15);
    for(const [width,top] of positions)assert.ok(Math.abs(await galleryTop(width)-top)<2,'色盘占位 '+width);
    for(const width of [320,375,641,700,768,820,1024]){
      await page.setViewportSize({width,height:820});
      const cropped=await page.locator('.palette-card .swatches button').evaluateAll(buttons=>buttons.filter(button=>{
        const box=button.getBoundingClientRect(),label=button.querySelector('span').getBoundingClientRect();
        return label.left<box.left-.5 || label.right>box.right+.5;
      }).map(button=>button.textContent));
      assert.deepEqual(cropped,[],'色号超出色块 '+width);
    }
  }finally{release();await page.close();}
}

async function checkStudio(browser, base, width) {
  const context = await browser.newContext({viewport:{width,height:800},reducedMotion:'reduce',
    permissions:['clipboard-read','clipboard-write']});
  try {
    const page = await context.newPage();
    const file = new URL('palettes.html',base).href;
    const field = page.locator('[data-studio-hex]');
    const share = page.getByRole('button',{name:'复制配色链接'});
    await page.goto(file+'?ref=library#palette-studio');
    // 色值相同时，「原色」标记也会随色阶位置变化。
    const last=page.locator('.studio-swatches').first().locator('button').last();
    for(const hex of ['#202020','#070707','#202020']){
      await field.fill(hex);
      assert.equal(await last.getAttribute('data-copy'),'#070707');
      assert.equal((await last.getAttribute('aria-label')).includes('，原色，'),hex==='#070707');
    }
    await field.fill('#f8c');
    await field.press('Tab');
    assert.equal(await field.inputValue(),'#FF88CC');
    assert.equal(new URL(page.url()).searchParams.get('color'),'FF88CC');
    assert.equal(new URL(page.url()).searchParams.get('ref'),'library');
    await share.click();
    const shared = await page.evaluate(()=>navigator.clipboard.readText());
    assert.equal(shared,file+'?color=FF88CC#palette-studio');
    const count = await page.evaluate(()=>history.length);

    // Keyboard movement preserves the exact dial position, even at zero brightness.
    const ring = page.getByRole('slider',{name:'色盘，色相与饱和度'});
    const brightness = page.locator('[data-studio-l]');
    await ring.press('PageUp');
    await ring.press('ArrowDown');
    await brightness.press('End');
    const beforeBlack = await field.inputValue();
    await brightness.press('Home');
    assert.equal(await field.inputValue(),'#000000');
    assert.equal(await page.evaluate(()=>history.length),count,'dragging and editing do not add history entries');
    const position = await ring.getAttribute('aria-valuetext');
    await page.reload();
    assert.equal(await field.inputValue(),'#000000');
    assert.equal(await ring.getAttribute('aria-valuetext'),position);
    await share.click();
    const blackLink = await page.evaluate(()=>navigator.clipboard.readText());
    const fresh = await context.newPage();
    await fresh.goto(blackLink);
    assert.equal(await fresh.locator('[data-studio-ring]').getAttribute('aria-valuetext'),position);
    await fresh.locator('[data-studio-l]').press('End');
    assert.equal(await fresh.locator('[data-studio-hex]').inputValue(),beforeBlack);
    await fresh.close();

    await page.goto(shared);
    const colorData = await page.locator('[data-studio-copy]').getAttribute('data-copy');
    const colors = colorData.match(/#[\dA-F]{6}/g);
    assert.equal(colors.length,15);
    const downloading = page.waitForEvent('download');
    await page.locator('[data-studio-download]').click();
    const svg = await downloading;
    assert.equal(svg.suggestedFilename(),'mmifusion-FF88CC.svg');
    assert.deepEqual([...((await fs.readFile(await svg.path(),'utf8')).matchAll(/>(#[\dA-F]{6})<\/text>/g))].map(m=>m[1]),colors);
    await page.goBack();
    assert.equal(await field.inputValue(),'#000000');
    await page.goForward();
    assert.equal(await page.locator('[data-studio-copy]').getAttribute('data-copy'),colorData);
    await field.fill('badhex');
    assert.equal(await share.isDisabled(),true);
    assert.equal(new URL(page.url()).searchParams.get('color'),'FF88CC');
    for(const s of ['100, 125, 210','RGB(100，125，210)','rgb(100 125 210)']){
      await field.fill(s);await field.blur();
      assert.equal(await field.inputValue(),'#647DD2');
      assert.equal(new URL(page.url()).searchParams.get('color'),'647DD2');
    }
    await field.fill('255,255,999');
    assert.ok(await share.isDisabled());
    assert.equal(new URL(page.url()).searchParams.get('color'),'647DD2');
    await field.fill('#777777');
    assert.ok(await share.isEnabled());
    assert.equal(await page.locator('.studio-group h3').nth(1).textContent(),'明度对比');
    await field.fill('#FF88CC');
    assert.equal(await page.locator('.studio-group h3').nth(1).textContent(),'对比色阶');
    assert.equal(await page.locator('[data-studio-copy]').getAttribute('data-copy'),colorData);
    await page.goto(file+'?color=badhex&hsv=wh%2Co%2Cps#palette-studio');
    assert.equal(await field.inputValue(),'#4978AE');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    console.log('PASS: '+width+'px custom palette editing, refresh, clipboard links, black dial position, history and all 15 SVG colors.');
  } finally {await context.close();}
}
async function checkLibraryReset(browser,base) {
  const page=await browser.newPage({reducedMotion:'reduce'});
  try {
    await page.goto(new URL('palettes.html',base).href);
    await page.evaluate(()=>document.fonts.ready);
    for(const [width,height] of [[390,844],[844,390],[1280,720]]) {
      await page.setViewportSize({width,height});
      for(const id of ['basic-palettes','combined-palettes']) {
        const section=page.locator('#'+id);
        const input=section.locator('[data-palette-search-input]');
        await input.fill('no-such-palette');
        const clear=section.locator('[data-palette-empty] [data-palette-reset]');
        await clear.click();
        assert.equal(await input.inputValue(),'');
        assert.ok(await input.evaluate(el=>{
          const rect=el.getBoundingClientRect(),nav=document.querySelector('.navigation-surface').getBoundingClientRect();
          return document.activeElement===el && rect.top>=nav.bottom && rect.bottom<=innerHeight &&
            el.contains(document.elementFromPoint(rect.left+10,rect.top+10));
        }),id+' search is focused and visible after clearing empty results at '+width);
        if(width===1280){
          await input.evaluate(el=>{el.scrollIntoView({block:'center',behavior:'instant'});scrollBy({top:50,behavior:'instant'});});
          const y=await page.evaluate(()=>scrollY);
          await section.locator('[data-palette-controls] [data-palette-reset]').click();
          assert.equal(await page.evaluate(()=>scrollY),y,'visible search should stay in place');
        }
      }
    }
    console.log('PASS: empty palette results and visible reset focus in both libraries.');
  } finally {await page.close();}
}
async function checkPaletteCards(browser, base) {
  const data = require('../data/community.json');
  for (const [kind,records] of [['basic',data.basicPalettes],['combined',data.palettes]]) {
    const page = await browser.newPage({reducedMotion:'reduce'});
    try {
      await page.goto(new URL('palettes.html',base).href);
      const cards = await page.locator('#'+kind+'-palettes').evaluate((section,count)=>{
        const rows = [], next = section.querySelector('[data-palette-next]');
        while(rows.length<count){
          const current = section.querySelectorAll('[data-palette-card]');
          if(!current.length)break;
          for(const card of current){
            rows.push({
              id:card.id, name:card.querySelector('h3').textContent,
              colors:Array.from(card.querySelectorAll('.swatches button'),b=>b.dataset.copy),
              copy:card.querySelector('.palette-actions [data-copy]').dataset.copy,
              files:Array.from(card.querySelectorAll('.palette-actions a'),a=>a.getAttribute('href'))
            });
          }
          if(next.disabled)break;
          next.click();
        }
        return rows;
      },records.length);
      assert.equal(cards.length,records.length);
      records.forEach(({id,name,colors},index)=>{
        const stem = kind==='basic'?'palette-basic-'+id:'palette-'+(index+1);
        const files = ['svg','json'].map(ext=>'downloads/'+stem+'.'+ext);
        assert.deepEqual(cards[index],{id:stem,name,colors,copy:colors.join(', '),files},stem);
      });
    } finally {await page.close();}
  }
  console.log('PASS: all palette pages match the original names, colors, copy values and download links.');
}
async function checkLibraryHistory(browser, base, width) {
  const context = await browser.newContext({viewport:{width,height:800},reducedMotion:'reduce'});
  try {
    const page = await context.newPage();
    const file = new URL('palettes.html',base).href;
    await page.goto(file+'?color=FF88CC&ref=reading#basic-palettes');
    const basic = page.locator('#basic-palettes');
    const combined = page.locator('#combined-palettes');
    const firstId = region => region.locator('[data-palette-card]').first().getAttribute('id');
    const style = basic.locator('[data-palette-filter="style"]');
    const [selected] = await style.selectOption({index:1});
    const first = await firstId(basic);
    await basic.locator('.palette-card details summary').first().click();
    await basic.locator('.palette-card details[open] p').first().waitFor();
    await basic.locator('[data-palette-next]').first().click();
    const second = await firstId(basic);
    assert.notEqual(second, first);
    await page.goBack();
    await page.waitForFunction(id=>document.querySelector('#basic-palettes [data-palette-card]').id===id,first);
    assert.equal(await style.inputValue(),selected);
    assert.ok(await basic.locator('.palette-card details[open] p').first().isVisible(),'restore the details on the previous page');
    await page.goForward();
    await page.waitForFunction(id=>document.querySelector('#basic-palettes [data-palette-card]').id===id,second);
    await combined.locator('[data-palette-search-input]').fill('#123456');
    const matched = await firstId(combined);
    const shared = page.url();
    assert.equal(new URL(shared).hash,'#combined-palettes');
    await page.reload();
    for (const target of [page,await context.newPage()]) {
      if (target!==page) await target.goto(shared);
      assert.equal(await firstId(target.locator('#basic-palettes')),second);
      assert.equal(await target.locator('#combined-palettes [data-palette-search-input]').inputValue(),'#123456');
      assert.equal(await firstId(target.locator('#combined-palettes')),matched);
      assert.equal(await target.locator('[data-studio-hex]').inputValue(),'#FF88CC');
      assert.equal(new URL(target.url()).searchParams.get('ref'),'reading');
    }
    await page.locator('[data-studio-hex]').fill('#123');
    await page.waitForURL(url=>url.searchParams.get('color')==='112233' && url.hash==='#palette-studio');
    const studioLink = page.url();
    await page.locator('[data-studio-match]').click();
    assert.equal(new URL(page.url()).hash,'#basic-palettes');
    assert.equal(await basic.locator('[data-palette-search-input]').inputValue(),'#112233');
    await page.goBack();
    await page.waitForFunction(id=>document.querySelector('#basic-palettes [data-palette-card]').id===id,second);
    assert.equal(page.url(),studioLink);
    assert.equal(await page.locator('[data-studio-hex]').inputValue(),'#112233');
    // A legacy link to a specific card still works if the URL also contains incompatible filters.
    await page.goto(shared.split('#')[0]+'#palette-288');
    await page.locator('#palette-288').waitFor();
    assert.equal(await firstId(basic),second);
    const resolved=new URL(page.url());
    assert.equal(resolved.hash,'#palette-288');
    assert.equal(resolved.searchParams.get('combined-q'),null,'incompatible search cannot survive in the URL');
    assert.equal(resolved.searchParams.get('combined-page'),'24');
    assert.equal(resolved.searchParams.get('ref'),'reading');
    // Changing the other library must not reinstate the discarded search on refresh.
    await basic.locator('[data-palette-search-input]').fill('蓝色');
    await page.reload();
    assert.equal(await combined.locator('[data-palette-search-input]').inputValue(),'');
    await page.locator('#palette-288').waitFor();
    await page.goto(file+'?combined-page=999&color=FF88CC#combined-palettes');
    const last=require('../data/community.json').palettes.length;
    assert.equal(new URL(page.url()).searchParams.get('combined-page'),String(Math.ceil(last/12)));
    assert.ok(await page.locator('#palette-'+last).isVisible());
    const curves=combined.locator('[data-palette-style="白底曲线"]');
    await curves.click();
    assert.equal(await combined.locator('[data-palette-filter=style]').inputValue(),'白底曲线');
    assert.equal(await curves.getAttribute('aria-pressed'),'true');
    await combined.locator('[data-palette-filter=family]').selectOption('群青');
    assert.equal(await combined.locator('.palette-card').count(),1);
    await page.reload();
    assert.equal(await curves.getAttribute('aria-pressed'),'true');
    const swatch=await combined.locator('.swatches span').first().innerText();
    const channels=swatch.slice(1).match(/../g).map(pair=>parseInt(pair,16));
    await combined.locator('[data-palette-search-input]').fill('rgb('+channels.join(', ')+')');
    assert.match(await combined.locator('[data-palette-count]').innerText(),/匹配 1/);
    assert.equal(await combined.locator('[data-match-color="相同色"]').getAttribute('data-copy'),swatch);
    await curves.click();
    assert.equal(await curves.getAttribute('aria-pressed'),'false');
    assert.equal(await combined.locator('[data-palette-filter=family]').inputValue(),'群青');
    await combined.locator('[data-palette-search-input]').fill('#123456');
    assert.match(await combined.locator('[data-palette-count]').innerText(),/感知色差/);
    await combined.locator('[data-palette-search-input]').fill('1,2,30');
    assert.match(await combined.locator('[data-palette-count]').innerText(),/感知色差/);
    assert.equal(await combined.locator('[data-match-color="最近色"]').count(),await combined.locator('.palette-card').count());
    await combined.locator('[data-palette-search-input]').fill('');
    assert.equal(await combined.locator('[data-match-color]').count(),0);
    assert.equal(await page.locator('[data-studio-hex]').inputValue(),'#FF88CC');
    // 一次检索可同时命中色卡名称、共用的用途说明和色号。
    const red = require('../data/community.json').basicPalettes.find(p=>p.id==='red');
    await basic.locator('[data-palette-controls] [data-palette-reset]').click();
    await basic.locator('[data-palette-search-input]').fill(red.name+' '+red.uses[0]+' '+red.colors[0].toLowerCase());
    await basic.locator('#palette-basic-red').waitFor();
    assert.equal(await basic.locator('[data-palette-card]').count(),1);
    console.log('PASS '+width+'px palette filters, paging, shared links, studio match and legacy card anchors.');
  } finally {await context.close();}
}
(async()=>{
  const local = process.env.BASE_URL ? null : await serve();
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
    if(local)await checkStudioSpace(browser,local.url);
    if(local)await checkPaletteCards(browser,local.url);
    if(local)await require('./test_type_studio.cjs')(browser,local.url);
    await checkLibraryReset(browser,process.env.BASE_URL || local.url);
    for (const width of [390,1280]) {
      await checkStudio(browser,process.env.BASE_URL || local.url,width);
      await checkLibraryHistory(browser,process.env.BASE_URL || local.url,width);
    }
  } finally {
    await browser?.close();
    if (local) await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

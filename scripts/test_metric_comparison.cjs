const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {chromium}=require('playwright');
const serve=require('./browser_test_server.cjs');
const {samples}=require('./fixtures/metric-samples.json');
const {sourceField}=require('./submission_test_source.cjs');

async function csv(page,selector) {
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator(selector).click()]);
  const text=await readFile(await file.path(),'utf8');
  return text.replace(/^\uFEFF/,'').split('\r\n').map(line=>line.slice(1,-1).split('","'));
}
async function check(browser,url,width) {
  const page=await browser.newPage({viewport:{width,height:830},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce',
    permissions:['clipboard-read','clipboard-write']});
  const p=selector=>page.locator(selector);
  const ready=()=>page.waitForFunction(()=>!document.querySelector('#metric-export').disabled);
  const score=async id=>Number(await p('#metric-'+id).getAttribute('title'));
  const pin=p('#metric-pin'), find=p('#metric-find'), status=p('#metric-diff-state');
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  try {
    let engine=0;
    page.on('request',r=>{if(r.url().includes('/metrics-core.js'))engine++;});
    await page.goto(url+'metrics.html#metric-lab');await ready();
    for(const [sample,method,key] of [['farm','max','tno-max'],['entrance','mean','entrance-mean'],['entrance','max','entrance-max']]){
      if(await p('#metric-example').inputValue()!==sample) await p('#metric-example').selectOption(sample);
      await p('#metric-fusion-method').selectOption(method);await ready();
      const values=await p('.measure-value:visible').evaluateAll(cards=>Object.fromEntries(cards.map(card=>{
        const el=card.querySelector('strong');
        return [card.dataset.metricId.toLowerCase(), el.title ? Number(el.title) : ({'+∞':'Infinity','−∞':'-Infinity','无定义':null})[el.textContent]];
      })));
      assert.deepEqual(values,samples[key+'/fusion'],key+' actual browser values');
    }
    assert.equal(engine,0,'every TNO method has its own verified sample without a worker download');
    await page.goto(url+'metrics.html?sample=gradient#metric-lab');await ready();
    const mean=await score('fused-sd');
    await pin.click();assert.ok(await pin.isDisabled());
    await p('#metric-alternatives [value=max]').click();await ready();
    const max=await score('fused-sd');
    assert.ok(Math.abs(max-mean)>.1);
    assert.equal(await p('.measure-change').count(),77);
    const openTable=p('#metric-table-open'),table=p('#metric-table');
    assert.equal(await table.locator('tbody tr').count(),0,'rows built only on demand');
    await openTable.click();
    assert.equal(await table.locator('tbody tr').count(),77);
    assert.ok(await table.evaluate(el=>el.scrollWidth<=el.clientWidth &&
      el.querySelector('.measurement-grid').scrollWidth<=el.querySelector('.measurement-grid').clientWidth));
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>document.activeElement.id==='metric-table-open');
    // Broad terms, short codes and the four auxiliary metrics should all
    // resolve to the same definitions as the exact results a reader sees.
    for(const term of ['','VIF','MI','EN','信息','AG、VIF、SSIM']){
      await find.fill(term);
      const cards=await p('.measure-value:visible').evaluateAll(els=>els.map(el=>el.dataset.metricId).sort());
      await p('.measure-result-tools a').click();
      const ids=await p('.measure-definition:visible').evaluateAll(els=>els.map(el=>el.id.slice(11)).sort());
      assert.deepEqual(ids,cards,'guide mismatch for '+term);
      await page.goBack();await ready();
      assert.equal(await find.inputValue(),term);
    }
    await find.fill('MI、SD，Q^{AB/F}');
    assert.equal(await p('.measure-value:visible').count(),3);
    assert.equal(await p('#metric-found').innerText(),'显示 3 项');
    const rows=await csv(page,'#metric-compare-export');
    assert.equal(rows.length,4);assert.ok(rows.every(row=>row.length===rows[0].length));
    assert.deepEqual(rows.slice(1).map(row=>row[0]).sort(),['MI','Qabf','SD']);
    assert.deepEqual(rows.find(row=>row[0]==='SD').slice(3,6).map(Number),[mean,max,max-mean]);
    await openTable.click();
    assert.equal(await table.locator('tbody tr').count(),3);
    await p('#metric-copy-table').click();
    const copied=(await page.evaluate(()=>navigator.clipboard.readText())).split(/\r?\n/).map(row=>row.split('\t'));
    assert.deepEqual(copied,rows.map(row=>row.slice(0,7)),'the clipboard matches the CSV without file names');
    await p('#metric-copy-markdown').click();
    const markdown=(await page.evaluate(()=>navigator.clipboard.readText())).replace(/\r\n/g,'\n');
    assert.equal(markdown.split('\n').length,5);
    assert.match(markdown,/MI · ↑ 越大越好 · bit/);
    assert.ok(markdown.includes('| '+mean.toFixed(4)+' | '+max.toFixed(4)+' |'));
    assert.doesNotMatch(markdown,/gradient|\.png/);
    await table.locator('.quick-close').click();
    assert.equal((await csv(page,'#metric-export'))[0].length,83,'standard CSV still has all 77 scores');
    await p('.measure-result-tools a').click();
    await page.waitForFunction(()=>document.querySelectorAll('.measure-definition:not([hidden])').length===3);
    await page.goBack();await ready();
    assert.equal(await find.inputValue(),'MI、SD，Q^{AB/F}');
    await find.fill('no-such-metric-123');
    assert.ok(await p('#metric-compare-export').isHidden());
    await p('.measure-quick a[href="#result-VIF"]').click();
    assert.ok(await p('#result-VIF').isVisible());assert.equal(await find.inputValue(),'');
    await p('#metric-example').selectOption('checker');await ready();
    assert.match(await status.innerText(),/输入已更换/);
    assert.ok(await openTable.isHidden());
    assert.ok(await p('#metric-compare-export').isHidden());
    await p('#metric-example').selectOption('gradient');await ready();
    assert.equal(await p('.measure-change').count(),77);
    await p('[data-metric-mode=single]').click();await ready();
    assert.ok(await p('.measure-comparison').isHidden());
    await p('#metric-example').selectOption('black');await ready();await pin.click();
    await p('#metric-example').selectOption('white');await ready();
    assert.equal(await p('.measure-change').count(),128);
    const mono=await csv(page,'#metric-compare-export');
    assert.deepEqual(mono.find(row=>row[0]==='MEAN').slice(3,6),['0','255','255']);
    assert.ok(mono.slice(1).some(row=>row[5]==='NA'),'undefined results stay unavailable');
    assert.ok(!mono.flat().includes('NaN'));
    await openTable.click();
    assert.equal(await table.locator('tbody tr').count(),128);
    assert.ok((await table.innerText()).includes('—'));
    await p('#metric-copy-markdown').click();
    const monoMarkdown=await page.evaluate(()=>navigator.clipboard.readText());
    assert.match(monoMarkdown,/MEAN · ◇ 无固定优劣 · 灰度 \| 0\.0000 \| 255\.0000 \| \+255\.0000/);
    assert.match(monoMarkdown,/\| — \|/);
    assert.doesNotMatch(monoMarkdown,/NaN/);
    await page.keyboard.press('Escape');
    await p('#metric-example').selectOption('entrance');await ready();
    assert.match(await status.innerText(),/尺寸与基准不同/);
    await p('[data-metric-mode=fusion]').click();await ready();
    assert.equal(await p('.measure-change').count(),77);
    await p('#metric-unpin').click();assert.equal(await p('.measure-change').count(),0);
    const images=await page.evaluate(()=>{
      const canvas=document.createElement('canvas');canvas.width=canvas.height=24;
      const ctx=canvas.getContext('2d');
      return [0,6,16].map(x=>{
        ctx.fillStyle='#fff';ctx.fillRect(0,0,24,24);ctx.fillStyle='#111';ctx.fillRect(0,0,x,24);
        return canvas.toDataURL().split(',')[1];
      });
    });
    const upload=(key,i)=>p('[data-metric-file="'+key+'"]').setInputFiles({
      name:key==='fused'?'=test.png':key+'.png',mimeType:'image/png',buffer:Buffer.from(images[i],'base64')
    });
    for(const [key,i] of [['ir',0],['vis',1],['fused',1]]) await upload(key,i);
    await ready();await pin.click();await upload('fused',2);await ready();
    assert.equal(await p('.measure-change').count(),77);
    assert.ok((await csv(page,'#metric-compare-export'))[1][8].startsWith("'="));
    await openTable.click();await p('#metric-copy-markdown').click();
    assert.doesNotMatch(await page.evaluate(()=>navigator.clipboard.readText()),/test\.png/);
    await page.keyboard.press('Escape');
    await upload('ir',1);await ready();
    assert.equal(await p('.measure-change').count(),0,'changing IR with the same file name must block comparison');
    assert.equal(await p('#metric-compare-export').isVisible(),false);
    assert.ok(!page.url().includes('test.png'));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.goto(url+'submission.html');
    await page.waitForFunction(()=>document.querySelector('#sub-preview')?.getAttribute('aria-busy')==='false');
    await sourceField(page).fill(markdown);
    await page.waitForFunction(()=>document.querySelectorAll('#sub-preview table tr').length===4);
    assert.ok(await p('#sub-preview table tr').evaluateAll(rows=>rows.every(r=>r.cells.length===4)));
    assert.match(await p('#sub-preview table').textContent(),/MI · ↑ 越大越好 · bit/);
    assert.deepEqual(errors,[]);
  }finally{await page.close();}
}
(async()=>{
  const local=await serve();let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    for(const width of [320,1350]) await check(browser,local.url,width);
    console.log('PASS: 231 TNO variant values, baseline by mode, 77 fusion and 128 single scores, exact formula links, Excel, CSV, Markdown submission tables, NA and custom input identity.');
  }finally{await browser?.close();await new Promise(r=>local.server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});

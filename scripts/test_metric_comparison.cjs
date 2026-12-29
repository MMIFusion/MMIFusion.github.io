const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {chromium}=require('playwright');
const serve=require('./browser_test_server.cjs');
const {samples,sources}=require('./fixtures/metric-samples.json');

async function csv(page,selector) {
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator(selector).click()]);
  const text=await readFile(await file.path(),'utf8');
  return text.replace(/^\uFEFF/,'').split('\r\n').map(line=>line.slice(1,-1).split('","'));
}
async function check(browser,url,width) {
  const page=await browser.newPage({viewport:{width,height:830},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce'});
  const p=selector=>page.locator(selector);
  const ready=()=>page.waitForFunction(()=>!document.querySelector('#metric-export').disabled);
  const score=async id=>Number(await p('#metric-'+id).getAttribute('title'));
  const find=p('#metric-find');
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  try {
    let engine=0;
    page.on('request',r=>{if(r.url().includes('/metrics-core.js'))engine++;});
    await page.goto(url+'metrics.html#metric-lab');await ready();
    assert.equal(await p('#metric-pin, #metric-table, .measure-comparison, #metric-compare-export').count(),0);
    assert.deepEqual(await p('.measure-result-head button:visible').allTextContents(),['导出结果 CSV ↓']);
    const pairs=p('#metric-source-pairs');
    await pairs.locator('summary').click();
    assert.equal(await pairs.locator('tbody tr').count(),12);
    assert.ok(await pairs.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    const pairCSV=async()=>{
      const [header,...rows]=await csv(page,'#metric-pair-export');
      assert.deepEqual(header.slice(0,4),['metric','IR_F','VIS_F','combined']);
      assert.equal(rows.length,12);
      assert.ok(rows.every(row=>row.length===header.length));
      return Object.fromEntries(rows.map(([id,...row])=>[id.toLowerCase(),row]));
    };
    for(const [sample,method,key] of [['farm','max','tno-max'],['entrance','mean','entrance-mean'],['entrance','max','entrance-max']]){
      if(await p('#metric-example').inputValue()!==sample) await p('#metric-example').selectOption(sample);
      await p('#metric-fusion-method').selectOption(method);await ready();
      const values=await p('.measure-value:visible').evaluateAll(cards=>Object.fromEntries(cards.map(card=>{
        const el=card.querySelector('strong');
        return [card.dataset.metricId.toLowerCase(), el.title ? Number(el.title) : ({'+∞':'Infinity','−∞':'-Infinity','无定义':null})[el.textContent]];
      })));
      assert.deepEqual(values,samples[key+'/fusion'],key+' actual browser values');
      const results=await pairCSV();
      for(const [id,row] of Object.entries(results)){
        const parts=sources[key+'/fusion'][id==='vifp'?'vif':id];
        assert.deepEqual(row.slice(0,3).map(Number),[...parts,values[id]],key+' '+id);
      }
    }
    assert.equal(engine,0,'every TNO method has its own verified sample without a worker download');
    await page.goto(url+'metrics.html?sample=gradient#metric-lab');await ready();
    const mean=await score('fused-sd');
    await p('#metric-fusion-method').selectOption('max');await ready();
    const max=await score('fused-sd');
    assert.ok(Math.abs(max-mean)>.1);
    await pairs.locator('summary').click();
    const breakdown=await pairCSV();
    assert.equal(+breakdown.mse[2],(+breakdown.mse[0]+ +breakdown.mse[1])/2);
    assert.ok(Math.abs(+breakdown.psnr[2]-10*Math.log10(255**2/+breakdown.mse[2]))<1e-10);
    await pairs.locator('summary').click();
    assert.equal(await p('.measure-value:visible').count(),77);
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
    for(const term of ['EN MI SSIM','EN\tMI\tSSIM','EN / MI / SSIM','EN、MI，SSIM']){
      await find.fill(term);
      const ids=await p('.measure-value:visible').evaluateAll(cards=>cards.map(c=>c.dataset.metricId).sort());
      assert.deepEqual(ids,['EN','MI','SSIM'],term);
    }
    await find.fill('MI、SD，Q^{AB/F}');
    assert.equal(await p('.measure-value:visible').count(),3);
    assert.equal(await p('#metric-found').innerText(),'显示 3 项');
    const [headers,values]=await csv(page,'#metric-export');
    assert.equal(headers.length,83,'filtered view still exports all 77 scores');
    assert.equal(values.length,headers.length);
    assert.equal(Number(values[headers.indexOf('SD')]),max);
    assert.deepEqual(values.slice(0,6),['fusion','渐变','渐变','渐变 · 逐像素最大值','256','192']);
    await p('.measure-result-tools a').click();
    await page.waitForFunction(()=>document.querySelectorAll('.measure-definition:not([hidden])').length===3);
    await page.goBack();await ready();
    assert.equal(await find.inputValue(),'MI、SD，Q^{AB/F}');
    await find.fill('no-such-metric-123');
    assert.equal(await p('.measure-value:visible').count(),0);
    assert.match(await p('#metric-found').innerText(),/没有匹配的结果/);
    await p('.measure-quick a[href="#result-VIF"]').click();
    assert.ok(await p('#result-VIF').isVisible());assert.equal(await find.inputValue(),'');
    await p('#metric-example').selectOption('checker');await ready();
    assert.equal(await p('.measure-value:visible').count(),77);
    await p('#metric-example').selectOption('gradient');await ready();
    assert.equal(await score('fused-sd'),max,'remember the last method for this sample');
    await p('[data-metric-mode=single]').click();await ready();
    assert.ok(await pairs.isHidden());
    assert.ok(await p('#metric-pair-export').isDisabled());
    assert.equal(await p('.measure-value:visible').count(),128);
    await p('#metric-example').selectOption('black');await ready();
    assert.equal(await score('mean'),0);
    await p('#metric-example').selectOption('white');await ready();
    assert.equal(await score('mean'),255);
    await find.fill('MEAN、SD');
    assert.equal(await p('.measure-value:visible').count(),2);
    const [monoHeaders,monoValues]=await csv(page,'#metric-export');
    assert.equal(monoHeaders.length,134);
    assert.equal(monoValues.length,monoHeaders.length);
    assert.equal(monoValues[monoHeaders.indexOf('MEAN')],'255');
    assert.ok(monoValues.includes('NA'),'undefined results stay unavailable');
    assert.ok(!monoValues.includes('NaN'));
    await p('#metric-show-all').click();
    assert.equal(await p('.measure-value:visible').count(),128);
    await p('#metric-example').selectOption('entrance');await ready();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await p('[data-metric-mode=fusion]').click();await ready();
    assert.equal(await score('fused-sd'),max);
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
    await ready();
    await pairs.locator('summary').click();
    const uploaded=await pairCSV();
    assert.equal(uploaded.psnr[1],'Infinity','VIS is identical to F');
    assert.equal(uploaded.cc[0],'NA','IR is constant');
    assert.equal(uploaded.qabf[0],'NA','IR has no edges');
    assert.equal(uploaded.qabf[1],uploaded.qabf[2],'only VIS contributes');
    assert.equal(uploaded.mse[6],"'=test.png");
    assert.ok(await pairs.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    const firstSD=await score('fused-sd');
    await upload('fused',2);await ready();
    assert.notEqual((await pairCSV()).psnr[1],'Infinity');
    const nextSD=await score('fused-sd');
    assert.notEqual(firstSD,nextSD,'update after replacing F with a file of the same name');
    const [customHeaders,customValues]=await csv(page,'#metric-export');
    assert.deepEqual(customValues.slice(0,6),['fusion','ir.png','vis.png',"'=test.png",'24','24']);
    assert.equal(Number(customValues[customHeaders.indexOf('SD')]),nextSD);
    const beforeMSE=await score('mse');
    await upload('ir',1);await ready();
    assert.notEqual(await score('mse'),beforeMSE,'refresh when the IR image changes but its name does not');
    assert.equal(await score('fused-sd'),nextSD,'IR does not affect the four extra single-image scores');
    assert.ok(!page.url().includes('test.png'));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
  }finally{await page.close();}
}
(async()=>{
  const local=await serve();let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    for(const width of [320,1350]) await check(browser,local.url,width);
    console.log('PASS: 231 TNO variant values, 77 fusion and 128 single scores, exact formula links, full CSV under filters, NA and same-name uploads.');
  }finally{await browser?.close();await new Promise(r=>local.server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});

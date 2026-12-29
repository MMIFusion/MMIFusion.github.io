// Run after scripts/build.py. BASE_URL and CHROME_PATH can override the local defaults.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

async function checkLabStartup(browser,base){
  const page=await browser.newPage({viewport:{width:320,height:700},reducedMotion:'reduce'});
  const path='**/assets/metric-lab.js*';
  const ready=()=>page.waitForFunction(()=>!document.querySelector('#metric-export').disabled);
  try{
    // 默认入口在计算脚本到达前准备两张原图，随后计算时不得再次下载。
    const images=[];
    page.on('request',r=>{if(r.url().includes('/metric-samples/'))images.push(r.url());});
    let resume;
    const paused=new Promise(resolve=>{resume=resolve;});
    await page.route(path,async r=>{await paused;await r.continue();},{times:1});
    try{
      await page.goto(base,{waitUntil:'commit'});
      await page.waitForFunction(()=>performance.getEntriesByType('resource')
        .filter(r=>r.name.includes('/metric-samples/')).length===2);
      assert.ok(await page.locator('#metric-export').isDisabled());
    }finally{resume();}
    await ready();
    assert.deepEqual(images.map(v=>new URL(v).pathname.split('/').pop()).sort(),['tno-ir.png','tno-vis.png']);
    for(const upload of [false,true]){
      let release;
      const held=new Promise(resolve=>{release=resolve;});
      await page.route(path,async route=>{await held;await route.continue();},{times:1});
      try{
        await page.goto(base+'?ref=reader',{waitUntil:'commit'});
        await page.locator('#site-footer').waitFor({state:'attached'});
        assert.ok(await page.locator('[data-metric-mode=single]').isDisabled());
        await page.selectOption('#metric-example','entrance');
        await page.selectOption('#metric-fusion-method','max');
        if(upload){
          const png=await page.evaluate(()=>{
            const c=document.createElement('canvas');c.width=c.height=32;
            c.getContext('2d').fillRect(0,0,16,32);
            return c.toDataURL().split(',')[1];
          });
          for(const key of ['ir','vis','fused'])await page.locator('[data-metric-file="'+key+'"]').setInputFiles({
            name:'early-'+key+'.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')
          });
        }
      }finally{release();}
      await ready();
      const params=new URL(page.url()).searchParams;
      assert.equal(params.get('ref'),'reader');
      assert.equal(params.get('sample'),upload?'custom':'entrance');
      if(upload){
        assert.match(await page.innerText('#metric-image-info'),/early-fused\.png/);
        assert.equal(await page.innerText('#metric-fused-sd'),'127.5000');
      }else{
        assert.equal(params.get('method'),'max');
        await page.reload();await ready();
        assert.equal(await page.inputValue('#metric-example'),'entrance');
        assert.equal(await page.inputValue('#metric-fusion-method'),'max');
      }
    }
    const formulaCount=await page.locator('.measure-definition').count();
    await page.route(path,route=>route.abort());
    await page.goto(base);
    assert.ok(await page.locator('.measure-content').isHidden());
    assert.match(await page.locator('.measure-head').innerText(),/加载失败/);
    assert.ok(await page.locator('.measure-library').isVisible());
    assert.equal(await page.locator('.measure-definition:visible').count(),formulaCount);
    await page.locator('#definition-GCF summary').click();
    assert.equal(await page.locator('.measure-definition p').evaluateAll(nodes=>
      nodes.filter(n=>n.clientWidth && n.scrollWidth>n.clientWidth+1).length),0);
  }finally{await page.close();}
  console.log('PASS: delayed sample, method, upload, reload and static formula access.');
}

async function checkWeakNetwork(browser,base){
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  page.setDefaultTimeout(15000);
  try{
    let engineRequests=0, stalledEngine;
    const samples=[];
    page.on('request',request=>{if(request.url().includes('/metric-samples/')) samples.push(request.url());});
    await page.route('**/assets/metrics-core.js*',route=>{
      if(++engineRequests===1){stalledEngine=route;return;}
      return route.continue();
    });
    await page.goto(base+'#metric-guide');
    await page.locator('#metric-formula-query').waitFor();
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.deepEqual([engineRequests,samples.length],[0,0],'the lab behind the fixed header is not visible');
    await page.goto('about:blank');
    await page.goto(base+'#definition-VIF');
    await page.waitForFunction(()=>document.querySelector('#definition-VIF').open);
    await page.locator('#metric-formula-query').fill('Q^{AB/F}');
    assert.ok(await page.locator('#definition-Qabf').isVisible());
    await page.reload();
    assert.equal(await page.locator('#metric-formula-query').inputValue(),'Q^{AB/F}');
    assert.equal(await page.locator('#metric-formula-count').innerText(),'共 1 项');
    assert.ok(await page.locator('#definition-Qabf').isVisible());
    await page.locator('#metric-formula-query').fill('Cross entropy');
    assert.ok(await page.locator('#definition-CE').isVisible());
    for(const [alias,id] of [['FMIedge','FMI-EDGE'],['SSIMa','SSIM'],['DenseFuse MS_SSIM','MEF-SSIM'],['NestFuse VIF','VIFF']]){
      await page.locator('#metric-formula-query').fill(alias);
      assert.ok(await page.locator('#definition-'+id).isVisible(),alias);
    }
    await page.locator('#metric-formula-query').fill('EN MI SSIM');
    assert.equal(await page.locator('#metric-formula-count').innerText(),'共 3 项');
    await page.locator('#metric-formula-query').fill('SSIM');
    assert.ok(await page.locator('#definition-SSIM').isVisible());
    assert.deepEqual([engineRequests,samples.length],[0,0],'formula readers do not load example images or the engine');

    await page.clock.install();
    await page.locator('#metric-example').scrollIntoViewIfNeeded();
    const ready=()=>page.waitForFunction(()=>!document.querySelector('#metric-export').disabled);
    await ready();
    assert.equal(engineRequests,0,'the verified farm preview and scores do not need the calculation engine');
    assert.equal(await page.locator('#metric-vif').innerText(),'0.4400');
    assert.equal(await page.locator('#metric-fmi-edge').innerText(),'0.8889');
    const farmImages=samples.filter(url=>url.includes('/tno-'));
    assert.equal(farmImages.length,2,'derive the farm preview from the two source PNGs without a third download');
    const identical=await page.evaluate(async source=>{
      const mean=document.querySelector('[data-source="fused"] canvas'), image=new Image();
      image.src=source.replace(/tno-(?:ir|vis)\.png/,'tno-fused.png');await image.decode();
      if(mean.width!==image.naturalWidth || mean.height!==image.naturalHeight)return false;
      const reference=document.createElement('canvas');reference.width=mean.width;reference.height=mean.height;
      const ctx=reference.getContext('2d');ctx.drawImage(image,0,0);
      const original=ctx.getImageData(0,0,mean.width,mean.height).data;
      return mean.getContext('2d').getImageData(0,0,mean.width,mean.height).data.every((v,i)=>v===original[i]);
    },farmImages[0]);
    assert.ok(identical,'each displayed farm pixel matches the verified full-resolution mean');
    await page.locator('[data-metric-mode="single"]').click();
    await ready();assert.equal(engineRequests,0);
    await page.locator('[data-metric-mode="fusion"]').click();await ready();

    const pending=page.waitForRequest('**/assets/metrics-core.js*');
    await page.locator('#metric-example').selectOption('black');
    await pending;
    await page.clock.fastForward(21000);
    await page.locator('#metric-retry').waitFor();
    assert.match(await page.locator('#metric-message').innerText(),/指标计算组件加载失败/);
    assert.ok(await page.locator('#metric-export').isDisabled());
    await page.locator('#metric-retry').click();
    await ready();
    assert.ok(engineRequests>=2,'a fresh calculation retries after the timeout');
    await stalledEngine.abort().catch(()=>{});
    assert.equal(await page.locator('#metric-fused-en').innerText(),'0.0000');

    let stalledImage;
    const pattern='**/metric-samples/entrance-ir.png*';
    await page.route(pattern,route=>{stalledImage=route;},{times:1});
    const image=page.waitForRequest(pattern);
    await page.locator('#metric-example').selectOption('entrance');
    await image;
    // Network and decoding use real time. Advance only after both unaffected
    // images have finished, so the simulated timeout applies to IR alone.
    await page.waitForFunction(()=>['vis','fused'].every(role=>{
      const card=document.querySelector('[data-source="'+role+'"]');
      return !card.querySelector('[data-enlarge]').disabled && card.querySelector('[data-image-name]').textContent.includes('行人');
    }));
    await page.clock.fastForward(21000);
    await page.locator('#metric-retry').waitFor();
    assert.match(await page.locator('#metric-message').innerText(),/样例暂未加载成功/);
    assert.ok(await page.locator('#metric-export').isDisabled());
    await page.locator('#metric-retry').click();
    await ready();
    assert.equal(await page.locator('#metric-example').inputValue(),'entrance');
    assert.match(await page.locator('#metric-image-info').innerText(),/行人/);
    await stalledImage.abort().catch(()=>{});
    assert.equal(samples.filter(url=>url.includes('entrance-ir.png')).length,2);
    assert.equal(samples.filter(url=>url.includes('entrance-vis.png')).length,1);
  }finally{await page.close();}
}

(async () => {
  const local=process.env.BASE_URL?null:await serve();
  let browser;
  try {
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
    const page = await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('pageerror', error=>errors.push(error.message));
    const base = new URL('metrics.html',process.env.BASE_URL || local.url).href;
    await checkLabStartup(browser,base);
    await checkWeakNetwork(browser,base);
    await page.goto(base,{waitUntil:'domcontentloaded'});
    // 指标库独立打开，避免丢失评估台内尚未导出的结果和上传图片。
    const library = page.locator('.measure-head a.measure-library');
    assert.equal(await library.getAttribute('href'),'https://mmifusion.github.io/Metrics/');
    assert.equal(await library.getAttribute('target'),'_blank');
    assert.match(await library.getAttribute('rel'),/\bnoopener\b/);
    await library.locator('img').evaluate(image=>image.decode());
    assert.match(await library.innerText(),/指标代码库/);
    assert.equal(await page.locator('.measure-head a, .measure-head button, .measure-head summary').count(),1);
    assert.equal(await library.locator('.measure-code-release').innerText(),'下载 Python 实现');
    assert.equal(await library.getAttribute('download'),null);
    const links = page.locator('.measure-quick-grid a');
    const targets = await links.evaluateAll(items=>items.map(item=>item.hash));
    assert.equal(new Set(targets).size,32);
    const geometry=()=>links.evaluateAll(items=>{
      const boxes=items.map(item=>item.getBoundingClientRect());
      return [new Set(boxes.map(r=>Math.round(r.left))).size,new Set(boxes.map(r=>Math.round(r.top))).size];
    });
    assert.deepEqual(await geometry(),[8,4]);
    const p = selector=>page.locator(selector);
    const ready = ()=>page.waitForFunction(()=>!document.querySelector('#metric-export').disabled,null,{timeout:120000});
    await p('#metric-example').selectOption('black-white');
    await p('#metric-fusion-method').selectOption('max');
    await ready();
    await p('.measure-quick a[href="#result-fused-EN"]').click();
    await page.reload();
    await ready();
    assert.equal(await p('#metric-example').inputValue(),'black-white');
    assert.equal(await p('#metric-fusion-method').inputValue(),'max');
    assert.equal(await p('#metric-fused-en').innerText(),'0.0000');
    assert.equal(await p('#metric-vif').innerText(),'无定义');

    const metadata=await p('.measure-definition').evaluateAll(items=>items.map(def=>{
      const id=def.id.slice('definition-'.length);
      const card=document.getElementById('result-'+id);
      return Boolean(card && def.querySelector('a[href^="https://"]') &&
        card.querySelector('.measure-direction').textContent===def.querySelector('.measure-direction').textContent);
    }));
    assert.ok(metadata.length>=200 && metadata.every(Boolean));
    await p('#metric-category').selectOption({label:'像素误差'});
    const formulaLink=new URL(await p('.measure-result-tools a').getAttribute('href'));
    assert.equal(formulaLink.searchParams.get('formulaCategory'),'像素误差');
    assert.equal(formulaLink.searchParams.get('method'),'max');
    assert.equal(new URL(page.url()).hash,'#metric-category','changing the results must retire the previous shortcut target');
    await page.reload();
    await ready();
    assert.equal(await p('#metric-category').inputValue(),'像素误差');
    await p('.measure-result-tools a').click();
    assert.equal(await p('#metric-formula-category').inputValue(),'像素误差');
    await p('#metric-formula-query').fill('MSE');
    assert.ok(await p('#definition-MSE').isVisible());
    await page.goBack();
    assert.equal(await p('#metric-formula-category').inputValue(),'');
    assert.equal(await p('#metric-category').inputValue(),'像素误差');
    await page.goForward();
    assert.equal(await p('#metric-formula-category').inputValue(),'像素误差');
    assert.equal(await p('#metric-formula-query').inputValue(),'MSE');
    await page.goBack();
    assert.equal(await p('#metric-category').inputValue(),'像素误差');
    await p('[data-metric-mode="fusion"]').click();
    assert.equal(await p('#metric-category').inputValue(),'像素误差');
    assert.ok(await p('#result-Qabf').isHidden());
    for (const target of targets) {
      await p('.measure-quick a[href="'+target+'"]').evaluate(el=>el.click());
      await page.waitForFunction(hash=>location.hash===hash && !document.querySelector(hash).closest('[hidden]'),target);
      assert.ok(await p(target+' strong').innerText()!=='—');
    }
    await p('#metric-category').selectOption({label:'像素误差'});
    await p('.measure-quick a[href="#result-fused-EN"]').click();
    assert.equal(await p('#metric-category').inputValue(),'');
    await p('#result-fused-EN a').click();
    await page.waitForFunction(()=>document.querySelector('#definition-EN').open);
    await page.goBack();
    assert.equal(new URL(page.url()).hash,'#result-fused-EN');
    const download=page.waitForEvent('download');
    await p('#metric-export').click();
    const csv=await fs.readFile(await (await download).path(),'utf8');
    const rows=csv.trim().replace(/^\uFEFF/,'').split(/\r?\n/).map(line=>line.slice(1,-1).split('","'));
    assert.equal(rows[0].length,rows[1].length);
    assert.equal(new Set(rows[0]).size, rows[0].length);
    for(const [key,value] of Object.entries({EN:'0',SD:'0',SF:'0',AG:'0',VIF:'NA'})){
      assert.equal(rows[1][rows[0].indexOf(key)],value,key);
    }
    await p('#metric-example').selectOption('gradient');
    await ready();
    const meanSD=Number(await p('#metric-fused-sd').innerText());
    await p('#metric-fusion-method').selectOption('max');
    await ready();
    assert.notEqual(Number(await p('#metric-fused-sd').innerText()),meanSD);
    await p('[data-metric-mode="single"]').click();
    assert.ok(await p('.measure-quick').isHidden());
    assert.ok(await p('.measure-fused-stats').isHidden());
    await page.evaluate(()=>{location.hash='result-VIF'});
    await page.waitForFunction(()=>document.querySelector('#metric-lab').dataset.mode==='fusion');
    await ready();
    await page.setViewportSize({width:390,height:844});
    assert.equal((await geometry())[0],3);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
    await p('.measure-quick a[href="#result-Qabf"]').click();
    await page.waitForFunction(()=>{
      const card=document.querySelector('#result-Qabf').getBoundingClientRect();
      const nav=document.querySelector('.resource-nav-shell').getBoundingClientRect();
      return card.top>=nav.bottom-1 && card.top+32<=innerHeight;
    });
    // Custom uploads and browsers without Workers must evaluate the actual F
    // plane as well, even when both source planes have zero variance.
    await page.evaluate(()=>{window.Worker=undefined;});
    await p('#metric-example').selectOption('custom');
    const images=await page.evaluate(()=>{
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=16;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='black';ctx.fillRect(0,0,16,16);
      const black=canvas.toDataURL().split(',')[1];
      ctx.fillStyle='white';ctx.fillRect(0,0,8,16);
      return [black,canvas.toDataURL().split(',')[1]];
    });
    await page.evaluate(()=>{
      const decode=HTMLImageElement.prototype.decode;
      window.uploadDecodeCount=0;
      HTMLImageElement.prototype.decode=async function(){
        if(this.src.startsWith('blob:')){
          window.uploadDecodeCount++;
          if(window.holdOneDecode){
            window.holdOneDecode=false;
            await new Promise(resolve=>{window.resumeDecode=resolve;});
          }
        }
        return decode.call(this);
      };
    });
    for(const role of ['ir','vis','fused']){
      await p('[data-metric-file="'+role+'"]').setInputFiles({
        name:role+'.png',mimeType:'image/png',buffer:Buffer.from(images[role==='fused'?1:0],'base64'),
      });
    }
    await ready();
    assert.equal(await p('#metric-fused-en').innerText(),'1.0000');
    assert.equal(await p('#metric-fused-sd').innerText(),'127.5000');
    assert.equal(await page.evaluate(()=>window.uploadDecodeCount),3,'decode each uploaded File once');
    await page.evaluate(()=>{window.holdOneDecode=true;});
    const f=p('[data-metric-file="fused"]');
    await f.setInputFiles({name:'slow.png',mimeType:'image/png',buffer:Buffer.from(images[1],'base64')});
    await page.waitForFunction(()=>Boolean(window.resumeDecode));
    await f.setInputFiles({name:'latest.png',mimeType:'image/png',buffer:Buffer.from(images[0],'base64')});
    await ready();await page.evaluate(()=>window.resumeDecode());
    assert.equal(await p('#metric-fused-en').innerText(),'0.0000');
    assert.match(await p('#metric-image-info').innerText(),/latest\.png/);
    await p('[data-metric-mode="single"]').click();
    await f.setInputFiles({name:'single-checker.png',mimeType:'image/png',buffer:Buffer.from(images[1],'base64')});
    await ready();
    assert.match(await p('#metric-image-info').innerText(),/single-checker\.png/);
    await p('[data-metric-mode="fusion"]').click();
    await ready();
    assert.equal(await p('#metric-fused-en').innerText(),'0.0000','single-image measurements preserve the fusion experiment');
    const previousCsv=page.waitForEvent('download');
    await p('#metric-export').click();
    const exported=await fs.readFile(await (await previousCsv).path(),'utf8');
    assert.ok(exported.split(/\r?\n/)[0].includes('FMI-EDGE'));
    assert.ok(exported.includes('"ir.png","vis.png","latest.png"') && !exported.includes('single-checker'));
    await p('[data-metric-mode="single"]').click();
    await ready();
    assert.match(await p('#metric-image-info').innerText(),/single-checker\.png/);
    const transparent=await page.evaluate(()=>{
      const canvas=document.createElement('canvas');canvas.width=canvas.height=16;
      canvas.getContext('2d').fillRect(0,0,8,16);
      return canvas.toDataURL().split(',')[1];
    });
    await f.setInputFiles({name:'transparent.png',mimeType:'image/png',buffer:Buffer.from(transparent,'base64')});
    await ready();
    assert.equal(await p('#metric-sd').innerText(),'127.5000');
    const samplePixel=selector=>p(selector).evaluate(canvas=>Array.from(canvas.getContext('2d').getImageData(12,8,1,1).data));
    assert.deepEqual(await samplePixel('[data-enlarge="fused"] canvas'),[255,255,255,255]);
    await p('[data-enlarge="fused"]').click();
    assert.deepEqual(await samplePixel('#metric-preview canvas'),[255,255,255,255]);
    await page.keyboard.press('Escape');
    await p('#metric-preview').waitFor({state:'hidden'});
    const uploadLink=new URL(page.url());
    assert.equal(uploadLink.searchParams.get('mode'),'single');
    assert.equal(uploadLink.searchParams.get('sample'),'custom');
    assert.ok(!uploadLink.href.includes('transparent'));
    await page.reload();
    await page.waitForFunction(()=>document.querySelector('#metric-message').textContent.includes('请选择一张图'));
    assert.ok(await p('#metric-export').isDisabled());
    // A wide, two-row frame has too few rows for a 3×3 FMI window but
    // also exceeds several transform limits. Keep the two reasons distinct.
    await p('[data-metric-mode="fusion"]').click();
    const strip=await page.evaluate(()=>{
      const c=document.createElement('canvas');c.width=8193;c.height=2;
      const ctx=c.getContext('2d');ctx.fillStyle='#bbb';ctx.fillRect(0,0,c.width,c.height);
      return c.toDataURL().split(',')[1];
    });
    for(const key of ['ir','vis','fused']) await p('[data-metric-file="'+key+'"]').setInputFiles({
      name:key+'-strip.png',mimeType:'image/png',buffer:Buffer.from(strip,'base64')
    });
    await ready();
    assert.equal(await p('#metric-fmi-dct').innerText(),'无定义');
    assert.equal(await p('#metric-qp').innerText(),'尺寸超限');
    const stripped=page.waitForEvent('download');await p('#metric-export').click();
    const lines=(await fs.readFile(await (await stripped).path(),'utf8')).trim().split(/\r?\n/).map(line=>line.replace(/^\uFEFF/,'').slice(1,-1).split('","'));
    assert.equal(lines[1][lines[0].indexOf('FMI-DCT')],'NA');
    assert.equal(lines[1][lines[0].indexOf('QP')],'size-limit');
    assert.equal(lines[1][lines[0].indexOf('PSNR')],'Infinity');
    const vals=lines[1].slice(6), numeric=vals.filter(v=>!Number.isNaN(Number(v))).length;
    assert.ok((await p('#metric-message').innerText()).includes('共 '+vals.length+' 项，'+numeric+' 项有数值'));
    assert.deepEqual(errors,[]);
    console.log('PASS 32 shortcuts, 8×4 desktop / 3-column mobile, all sources/directions, filters, history, CSV, uploads and main-thread fallback.');
  } finally {
    await browser?.close();
    if(local)await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

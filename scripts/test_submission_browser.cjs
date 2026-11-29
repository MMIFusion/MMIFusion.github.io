// Run after scripts/build.py with Playwright installed. BASE_URL may point at the published site.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
const fixture = path.join(root, 'assets/favicon.png');
const mime = {'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json',
  '.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml'};

async function serve() {
  const server = http.createServer(async (req,res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      const name = path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
      if (!name.startsWith(root+path.sep)) { res.writeHead(403).end(); return; }
      const data = await fs.readFile(name);
      res.writeHead(200,{'Content-Type':mime[path.extname(name)]||'application/octet-stream'}).end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  return {server,url:'http://127.0.0.1:'+server.address().port+'/'};
}

async function check(base) {
  const origin = new URL(base).origin;
  const browser = await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
  try {
    const ctx=await browser.newContext({viewport:{width:1366,height:880},reducedMotion:'reduce'});
    await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin});
    await ctx.route('https://bsz.saop.cc/**',route=>route.abort());
    await ctx.route('https://mmbiz.qpic.cn/qa/example.png',route=>route.fulfill({path:fixture,contentType:'image/png'}));
    await ctx.addInitScript(()=>{
      // Exercise the real print document without opening an OS dialog in CI.
      const open=window.open;
      window.open=function(...args){
        const win=open.apply(this,args);
        if(win)win.print=()=>{win.document.documentElement.dataset.printRequested='true';};
        return win;
      };
    });
    const p=await ctx.newPage(), errors=[], loaded=[];
    p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>loaded.push(r.url()));
    p.on('dialog',d=>d.accept());
    const loc=s=>p.locator(s), action=name=>loc('[data-sub-action="'+name+'"]');
    const ready=()=>p.waitForFunction(()=>!document.querySelector('[data-sub-action="copy"]').disabled);
    const source=loc('#sub-source'), preview=loc('#sub-preview'), title=loc('#sub-title');
    const docTitle='投稿系统回归 · 融合图像';
    await p.goto(new URL('index.html',base).href,{waitUntil:'load'});
    const nav=loc('header a[href="submission.html"]').first();
    assert.equal((await nav.innerText()).trim(),'我要投稿');
    assert.match(await nav.evaluate(a=>a.previousElementSibling?.textContent||''),/关于我们/);
    assert.equal(loaded.some(url=>/\/assets\/submission(?:[.-]|\/)/.test(url)),false,'home must not fetch editor assets');
    const initialHTML=await (await ctx.request.get(new URL('submission.html',base).href)).text();
    assert.match(initialHTML,/<div class="sub-panes" inert/,'the static editor must be locked until the local draft has loaded');
    assert.match(initialHTML,/data-sub-action="copy" disabled/,'copy must wait for the first finished preview');
    await nav.click();await ready();

    const markdown=String.raw`## 实验设计

逐像素融合保留 $F$ 与 **边缘**。

### 均值对照

$$
\begin{aligned}
F &= \frac{I+V}{2} \\
L &= \sqrt{x^2+y^2}
\end{aligned}
$$

| 方法 | 场景 |
| --- | --- |
| 均值 | 行人 |
`;
    await title.fill(docTitle);await loc('#sub-author').fill('测试署名');await source.fill(markdown);await ready();
    assert.equal(await preview.locator('h1').innerText(),docTitle);
    assert.equal(await preview.locator('h2').innerText(),'实验设计');assert.equal(await preview.locator('h3').innerText(),'均值对照');
    assert.equal(await preview.locator('table tr').count(),2);
    assert.equal(await preview.locator('strong').innerText(),'边缘');
    const formula=preview.locator('img[data-display="block"]');
    assert.ok((await formula.getAttribute('src')).startsWith('data:image/png;base64,'));
    assert.match(await formula.getAttribute('data-tex'),/\\begin\{aligned\}/);
    assert.equal(await preview.locator('[data-submission-body] p').first().evaluate(n=>getComputedStyle(n).textAlign),'justify');
    const old=await preview.locator('h2').evaluate(n=>getComputedStyle(n).color);
    await loc('#sub-theme').selectOption('forest');await ready();
    assert.notEqual(await preview.locator('h2').evaluate(n=>getComputedStyle(n).color),old);
    await source.evaluate(n=>n.setSelectionRange(n.value.length,n.value.length));
    await loc('#sub-images').setInputFiles({name:'实验图.png',mimeType:'image/png',buffer:await fs.readFile(fixture)});
    await preview.locator('img[data-asset-id]').waitFor();await ready();
    const original=await source.inputValue();
    await p.waitForFunction(()=>document.querySelector('#sub-draft-state').textContent.includes('已保存'));
    await p.reload();await ready();
    assert.equal(await source.inputValue(),original);assert.equal(await title.inputValue(),docTitle);
    assert.equal(await loc('#sub-theme').inputValue(),'forest');
    assert.equal(await preview.locator('img[data-asset-id]').evaluate(img=>img.complete&&img.naturalWidth>0),true);

    await p.bringToFront();await action('copy').click();
    try {await p.waitForFunction(()=>document.querySelector('#sub-status').textContent.includes('已复制'),null,{timeout:8000});}
    catch(error){throw Error('复制正文未完成：'+await loc('#sub-status').textContent()+' · '+error.message);}
    const clipboard=await p.evaluate(async()=>{
      const item=(await navigator.clipboard.read()).find(i=>i.types.includes('text/html'));
      if(!item)return null;
      const html=await (await item.getType('text/html')).text();
      const template=document.createElement('template');template.innerHTML=html;
      return {images:[...template.content.querySelectorAll('img')].map(i=>i.getAttribute('src')),text:template.content.textContent,plain:item.types.includes('text/plain')};
    });
    assert.equal(clipboard?.images.length,3);
    assert.ok(clipboard.images.every(x=>x.startsWith('data:image/png;base64,')));assert.ok(clipboard.plain);
    assert.match(clipboard.text,/实验设计/);assert.ok(!clipboard.text.includes(docTitle),'body-only copy omits the separate title field');
    await loc('#sub-copy-scope').selectOption('all');await action('copy').click();
    const copiedScope=includeTitle=>p.waitForFunction(async ({title,includeTitle})=>{
      const item=(await navigator.clipboard.read()).find(i=>i.types.includes('text/html'));
      if(!item)return false;
      const html=await (await item.getType('text/html')).text(),t=document.createElement('template');
      t.innerHTML=html;const text=t.content.textContent;
      return text.includes('实验设计') && text.includes(title)===includeTitle && text.includes('测试署名')===includeTitle;
    },{title:docTitle,includeTitle});
    await copiedScope(true);
    await loc('#sub-copy-scope').selectOption('body');await action('copy').click();await copiedScope(false);
    for(const name of ['markdown','html']){
      const promise=p.waitForEvent('download');await action(name).click();const file=await promise;
      const content=await fs.readFile(await file.path(),'utf8');
      assert.match(content,/实验设计/);assert.ok(content.includes(name==='html'?'data:image/png;base64,':'\\begin{aligned}'));
    }
    const printEvent=p.waitForEvent('popup');await action('pdf').click();const print=await printEvent;
    await print.waitForFunction(()=>document.documentElement.dataset.printRequested==='true');
    assert.equal(await print.title(),docTitle);assert.equal(await print.locator('article img').count(),3);
    assert.equal((await print.pdf({format:'A4'})).subarray(0,4).toString(),'%PDF');await print.close();

    const zipEvent=p.waitForEvent('download');await action('zip').click();const zip=await zipEvent;
    const zipData=await fs.readFile(await zip.path());
    const contents=await p.evaluate(async b64=>{
      const z=await JSZip.loadAsync(Uint8Array.from(atob(b64),s=>s.charCodeAt(0)));
      const manifest=JSON.parse(await z.file('manifest.json').async('string'));
      const img=await z.file(manifest.assets[0].path).async('base64');
      return {names:Object.keys(z.files),img,html:await z.file('article.html').async('string'),md:await z.file('article.md').async('string')};
    },zipData.toString('base64'));
    assert.equal(contents.img,(await fs.readFile(fixture)).toString('base64'));
    assert.equal(contents.names.filter(n=>n.startsWith('formulas/')).length,2);
    assert.ok(!contents.html.includes('src="blob:') && contents.html.includes('src="media/'));
    assert.ok(contents.md.includes('\\begin{aligned}') && contents.md.includes('media/'));
    await action('new').click();await p.waitForFunction(()=>document.querySelector('#sub-source').value==='');
    await loc('#sub-file').setInputFiles({name:zip.suggestedFilename(),mimeType:'application/zip',buffer:zipData});
    await ready();assert.equal(await title.inputValue(),docTitle);assert.equal(await source.inputValue(),original);
    assert.equal(await preview.locator('img[data-asset-id]').count(),1);

    // WeChat supplies text/html on copy. The stripped workspace shell must never enter the manuscript.
    await source.evaluate(n=>{
      n.focus();n.select();const data=new DataTransfer();
      const vector='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="#285"/></svg>');
      data.setData('text/html','<section><p>网页外围</p><section id="js_content"><h2>公众号来稿</h2><p style="color:rgb(24, 66, 108)">格式<strong>保留</strong></p><p>\\(a+b\\)</p><img data-src="https://mmbiz.qpic.cn/qa/example.png" alt="远程插图"><img alt="内嵌矢量图" src="'+vector+'"></section></section>');
      data.setData('text/plain','公众号来稿');n.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}));
    });
    await p.waitForFunction(()=>document.querySelector('#sub-preview h2')?.textContent==='公众号来稿');
    assert.equal(await loc('[data-source-mode="html"]').getAttribute('aria-pressed'),'true');
    assert.ok(!(await preview.innerText()).includes('网页外围'));assert.equal(await preview.locator('strong').innerText(),'保留');
    assert.equal(await preview.locator('img[alt="远程插图"]').getAttribute('src'),'https://mmbiz.qpic.cn/qa/example.png');
    assert.equal(await preview.locator('img[data-tex="a+b"]').count(),1);
    assert.ok((await preview.locator('img[alt="内嵌矢量图"]').getAttribute('src')).startsWith('data:image/png;base64,'));
    await loc('[data-source-mode="markdown"]').click();await ready();assert.match(await source.inputValue(),/## 公众号来稿/);
    assert.match(await source.inputValue(),/\$a\+b\$/);await loc('[data-source-mode="html"]').click();await ready();
    assert.ok((await source.inputValue()).includes('id="js_content"'));

    for(const width of [320,390,768,1366]){
      await p.setViewportSize({width,height:830});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'no horizontal overflow at '+width);
      const toggle=loc('[data-editor-pane="preview"]');
      if(await toggle.isVisible()){await toggle.click();assert.ok(await preview.isVisible());await loc('[data-editor-pane="edit"]').click();assert.ok(await source.isVisible());}
    }
    assert.deepEqual(errors,[]);
    console.log('PASS: article rendering and import, clipboard images, PDF/HTML/Markdown/ZIP, original attachments, saved drafts, responsive layout and page-only assets.');
  } finally { await browser.close(); }
}

(async()=>{
  let local;try{
    if(!process.env.BASE_URL)local=await serve();
    const base=(process.env.BASE_URL||local.url).replace(/\/?$/,'/');
    await check(base);
  } finally { if(local)await new Promise(resolve=>local.server.close(resolve)); }
})().catch(error=>{
  console.error(error);
  if(process.env.GITHUB_ACTIONS){
    const message=String(error.stack||error).replaceAll('%','%25').replaceAll('\r','%0D').replaceAll('\n','%0A');
    console.error('::error title=Manuscript browser regression::'+message);
  }
  process.exitCode=1;
});

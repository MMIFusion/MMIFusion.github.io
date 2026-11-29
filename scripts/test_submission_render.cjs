// Standalone browser coverage for the manuscript renderer. No running server needed.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

async function test() {
  const url = 'http://127.0.0.1:8138/';
  const root = path.resolve(__dirname,'..');
  const browser = await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
  try {
    const context = await browser.newContext({viewport:{width:375,height:820}});
    await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(url).origin});
    const page = await context.newPage();
    await page.route('**/*',route=>{
      const dest = new URL(route.request().url());
      if (dest.origin!==new URL(url).origin) return route.abort();
      if (dest.pathname==='/') return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/assets/site.css"><script src="/assets/submission-vendor/markdown-it.min.js"></script><script src="/assets/submission-render.js"></script><div id="sink" contenteditable="true"></div>'});
      return route.fulfill({path:path.join(root,dest.pathname)});
    });
    await page.goto(url);
    const source = String.raw`# 稿件

## 实验

输入 $I_1$ 与 $V$。

$$
\begin{aligned} F &= \frac{I_1+V}{2} \\ L &= \sqrt{x^2+y^2} \end{aligned}
$$

# 另一节`;
    const figures = await page.evaluate(async source=>{
      const r = await SubmissionRender.render({source,title:'稿件'});
      const article=r.element;
      document.body.append(article);
      const nodes=[...article.querySelectorAll('[data-formula]')];
      const mapped=article.cloneNode(true);
      await SubmissionRender.prepareFormulas(mapped,{format:'wechat',imageUrls:{V:'https://mmbiz.qpic.cn/example.png'}});
      const offline=article.cloneNode(true);
      await SubmissionRender.prepareFormulas(offline,{format:'png'});
      const images=[...offline.querySelectorAll('img[data-tex]')];
      const alpha=[];
      for(const img of images){
        await img.decode();
        const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
        const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
        const rgba=ctx.getImageData(0,0,c.width,c.height).data;
        alpha.push(rgba.some((n,i)=>i%4===3&&n>80) && img.naturalWidth===Number(img.dataset.w));
      }
      const copied=article.cloneNode(true);await SubmissionRender.prepareFormulas(copied,{format:'wechat'});
      await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([copied.outerHTML],{type:'text/html'})})]);
      const fromCopy=await SubmissionRender.render({mode:'html',source:copied.querySelector('[data-submission-body]').innerHTML});
      return {warnings:r.warnings,titles:[...article.querySelectorAll('h1')].map(n=>n.textContent),
        formulas:nodes.map(n=>({tex:n.dataset.formula,block:n.getAttribute('display'),
          named:n.querySelector('svg[aria-label] title')?.textContent,paths:n.querySelectorAll('path').length})),
        md:SubmissionRender.toMarkdown(fromCopy.element),alpha,mapped:mapped.querySelector('img')?.getAttribute('src')};
    },source);
    assert.deepEqual(figures.warnings,[]);assert.deepEqual(figures.titles,['稿件','另一节']);
    assert.deepEqual(figures.formulas.map(n=>n.block),[null,null,'true']);
    assert.ok(figures.formulas.every(n=>n.tex===n.named&&n.paths>0));
    assert.ok(figures.md.includes('输入 $I_1$ 与 $V$'));assert.match(figures.md,/\$\$\n\\begin\{aligned\}/);
    assert.deepEqual(figures.alpha,[true,true,true]);assert.match(figures.mapped,/mmbiz\.qpic\.cn/);
    await page.locator('#sink').focus();await page.keyboard.press('ControlOrMeta+v');
    await page.waitForFunction(()=>document.querySelectorAll('#sink [data-formula] svg path').length>0);
    assert.equal(await page.locator('#sink [data-formula] svg').count(),3);

    const checks=await page.evaluate(async()=>{
      const svg='<svg width="50" height="20"><path d="M0 0H2"/></svg>';
      const plugin='<span><mjx-container display="true" data-formula="a+b">'+svg+'</mjx-container></span>';
      const mml='<math display="block"><mfrac><mi>u</mi><mn>2</mn></mfrac></math>';
      const src='<section><div><h1>同名</h1></div></section>'+plugin+mml+'<h1>同名</h1><p><img data-w="1080" style="width:1080px" src="https://example.invalid/image.png"></p>';
      const r=await SubmissionRender.render({mode:'html',source:src,title:'同名'});
      const broken=await SubmissionRender.render({source:'错误 $\\notAMathJaxCommand$，另有 ![缺失图片](missing.png)'});
      const currency=await SubmissionRender.render({source:'价格 $3.50 到 $7.00，代码 `$x$` 和 \\$y，变量 $x$。'});
      const numbered=await SubmissionRender.render({source:String.raw`$$\begin{equation}F=\frac{I_1+I_2}{2}\tag{17}\end{equation}$$`});
      document.body.append(numbered.element);
      const numberedCanvases=[...numbered.element.querySelectorAll('svg svg')];
      const themes=[];
      for(const theme of ['journal','ink','forest','iris','vermilion','ocean','amber']){
        const v=await SubmissionRender.render({source:'## 章节',theme});themes.push(v.element.querySelector('h2').style.color);
      }
      return {mml:r.element.querySelectorAll('[data-mathml] svg').length,editor:r.element.querySelector('[data-formula]')?.dataset.formula,
        headings:r.element.querySelectorAll('h1').length,imageWidth:r.element.querySelector('img')?.style.width,original:r.element.querySelector('img')?.dataset.w,
        md:SubmissionRender.toMarkdown(r.element),invalid:broken.element.querySelectorAll('[data-invalid-formula]').length,missing:broken.element.querySelectorAll('[data-missing-image]').length,
        currency:[...currency.element.querySelectorAll('[data-formula]')].map(n=>n.dataset.formula),
        numbered:numberedCanvases.map(n=>getComputedStyle(n).width),themes};
    });
    assert.equal(checks.mml,1);assert.equal(checks.editor,'a+b');assert.equal(checks.headings,2);
    assert.equal(checks.imageWidth,'100%');assert.equal(checks.original,'1080');assert.match(checks.md,/<mfrac>/);
    assert.equal(checks.invalid,1);assert.equal(checks.missing,1);assert.deepEqual(checks.currency,['x']);
    assert.equal(checks.numbered.length,2);assert.ok(checks.numbered.every(w=>w!=='24px'));
    assert.equal(new Set(checks.themes).size,7);
    console.log('Submission rendering, editable SVG clipboard, PNG fallback, theme and WeChat import checks passed.');
  } finally {await browser.close();}
}
test().catch(err=>{console.error(err);process.exitCode=1;});

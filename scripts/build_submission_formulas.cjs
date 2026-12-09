// Refresh the default manuscript's vector formulas after changing its example
// or the bundled typesetter. Run after building the page, with Playwright.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright'),serve=require('./browser_test_server.cjs');
(async()=>{
  const root=path.resolve(__dirname,'..'),dst=path.join(root,'scripts/templates/submission-formulas.json');
  const local=await serve();let browser;
  try {
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    const page=await browser.newPage({reducedMotion:'reduce'});
    await page.route('**/*',route=>{
      const req=new URL(route.request().url());
      if(req.origin!==new URL(local.url).origin)return route.abort();
      if(req.pathname!=='/submission.html')return route.continue();
      return fs.readFile(path.join(root,'submission.html'),'utf8').then(body=>route.fulfill({
        contentType:'text/html; charset=utf-8',
        body:body.replace(/<script type="application\/json" id="sub-example-formulas">[^<]*<\/script>/,'')
      }));
    });
    await page.goto(local.url+'submission.html');
    await page.waitForFunction(()=>document.querySelector('#sub-preview [data-submission-body]') &&
      !document.querySelector('#submission-studio')?.hasAttribute('data-opening'));
    const formulas=await page.locator('#sub-preview').evaluate(preview=>{
      if(preview.querySelector('[data-invalid-formula]'))throw Error('The example contains a formula that did not render');
      return [...preview.querySelectorAll('[data-formula]')].map(holder=>{
        const svg=holder.querySelector('svg').cloneNode(true);
        // The renderer adds the accessible name and title again for each use.
        svg.removeAttribute('aria-label');svg.querySelector(':scope > title')?.remove();
        return [holder.dataset.formula,holder.getAttribute('display')==='true',new XMLSerializer().serializeToString(svg)];
      });
    });
    assert.ok(formulas.length && await page.evaluate(()=>typeof window.MathJax?.tex2svgPromise==='function'));
    const output=JSON.stringify(formulas)+'\n';
    if(process.argv.includes('--check'))assert.equal(await fs.readFile(dst,'utf8'),output,'Rebuild the example formula cache');
    else await fs.writeFile(dst,output);
    console.log(formulas.length+' default TeX formulas verified against the bundled MathJax renderer.');
  } finally {await browser?.close();await new Promise(resolve=>local.server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});

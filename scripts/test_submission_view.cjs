// Also called by test_submission_browser.cjs. Standalone: serve the built site,
// set BASE_URL to its root, and optionally use CHROME_PATH for the Chrome binary.
const assert = require('node:assert/strict');

async function testSubmissionView(browser, base) {
  const context = await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  try {
    const page = await context.newPage();
    await context.route('https://bsz.saop.cc/**', route=>route.abort());
    const studio=page.locator('#submission-studio'), source=page.locator('#sub-source'), preview=page.locator('#sub-preview');
    const sync=page.locator('#sub-sync-scroll'), expand=page.locator('#sub-expand-editor'), restore=page.locator('#sub-restore-preview');
    const range=n=>n.scrollHeight-n.clientHeight;
    const progress=panel=>panel.evaluate(n=>n.scrollTop/Math.max(1,n.scrollHeight-n.clientHeight));
    const scroll=(panel,ratio)=>panel.evaluate((n,p)=>{n.scrollTop=p*(n.scrollHeight-n.clientHeight);},ratio);
    const waitProgress=(id,expected)=>page.waitForFunction(({id,expected})=>{
      const n=document.getElementById(id), max=n.scrollHeight-n.clientHeight;
      return max>0 && Math.abs(n.scrollTop/max-expected)<0.007;
    },{id,expected},{timeout:3000});
    const frames=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(done)))));
    const ready=()=>page.waitForFunction(()=>document.querySelector('[data-sub-action="copy"]')?.disabled===false);

    await page.goto(new URL('submission.html',base).href,{waitUntil:'domcontentloaded'});await ready();
    const prose='两路传感器经过对齐后，再比较局部纹理和全局结构。';
    const manuscript=Array.from({length:90},(_,i)=>'## 第 '+(i+1)+' 节\n\n'+prose.repeat(8+i%5)).join('\n\n')+'\n\n验收稿结尾。';
    await source.fill(manuscript);await ready();
    assert.ok(await source.evaluate(range)>2000 && await preview.evaluate(range)>2000);
    assert.equal(await sync.getAttribute('aria-pressed'),'false');
    await scroll(source,.27);await frames();assert.equal(await progress(preview),0);
    await sync.press('Space');await waitProgress('sub-preview',.27);
    await scroll(preview,.72);await waitProgress('sub-source',.72);
    await scroll(source,1);await waitProgress('sub-preview',1);
    await scroll(preview,0);await waitProgress('sub-source',0);
    await scroll(source,.4);await waitProgress('sub-preview',.4);
    await page.locator('#sub-theme').selectOption('iris');await ready();await frames();
    await waitProgress('sub-source',.4);await waitProgress('sub-preview',.4);

    await sync.click();assert.equal(await sync.getAttribute('aria-pressed'),'false');
    await source.evaluate(n=>n.setSelectionRange(10,20));await scroll(source,.21);await scroll(preview,.76);await frames();
    const splitWidth=(await source.boundingBox()).width;
    await expand.press('Enter');await frames();
    assert.equal(await studio.getAttribute('data-editor-expanded'),'true');
    assert.equal(await preview.isVisible(),false);assert.ok((await source.boundingBox()).width>splitWidth*1.8);
    assert.equal(await restore.isVisible(),true);assert.equal(await sync.isDisabled(),true);
    assert.deepEqual(await source.evaluate(n=>[document.activeElement===n,n.selectionStart,n.selectionEnd]),[true,10,20]);
    await waitProgress('sub-source',.21);

    await page.emulateMedia({media:'print'});await frames();
    assert.equal(await preview.isVisible(),true,'a collapsed preview must still print the manuscript');
    assert.ok((await preview.innerText()).includes('验收稿结尾。'));assert.equal(await source.isVisible(),false);
    await page.emulateMedia({media:'screen'});await frames();
    await scroll(source,.55);await frames();await restore.press('Space');await frames();
    assert.equal(await studio.getAttribute('data-editor-expanded'),null);
    assert.equal(await expand.evaluate(n=>document.activeElement===n),true);
    await waitProgress('sub-source',.55);await waitProgress('sub-preview',.76);
    assert.equal(await source.inputValue(),manuscript);

    await sync.click();await expand.click();await scroll(source,.62);await frames();
    await restore.click();await waitProgress('sub-source',.62);await waitProgress('sub-preview',.62);
    await expand.click();await page.setViewportSize({width:390,height:844});await frames();
    assert.equal(await studio.getAttribute('data-editor-expanded'),null);
    assert.equal(await sync.isVisible(),false);assert.equal(await preview.isVisible(),false);
    await scroll(source,.18);await frames();
    await page.locator('[data-editor-pane="preview"]').click();
    // The hidden panel retains its own place: mobile scrolling does not drive it.
    assert.ok(Math.abs(await progress(preview)-.18)>.05);
    await scroll(preview,.8);await frames();await page.setViewportSize({width:1440,height:900});await frames();
    await waitProgress('sub-source',.8);await waitProgress('sub-preview',.8);
    await sync.click();await scroll(source,.12);await frames();await waitProgress('sub-preview',.8);
    console.log('PASS: independent and linked scrolling, redraws, editor-only mode, keyboard focus, mobile and print.');
  } finally {await context.close();}
}
module.exports = testSubmissionView;
if (require.main===module) {
  (async()=>{
    const {chromium}=require('playwright');
    const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
    try {await testSubmissionView(browser,process.env.BASE_URL||'http://127.0.0.1:8775/');} finally {await browser.close();}
  })().catch(error=>{console.error(error);process.exitCode=1;});
}

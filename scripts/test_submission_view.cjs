// Also called by test_submission_browser.cjs. To test a deployment, set BASE_URL
// to its root. CHROME_PATH can select an installed Chrome binary.
const assert = require('node:assert/strict');

async function testSubmissionView(browser, base) {
  const desktop = {width: 1440, height: 900};
  const mobile = {width: 390, height: 844};
  const context = await browser.newContext({viewport: desktop, reducedMotion: 'reduce'});
  const delayedImage = 'https://mmbiz.qpic.cn/qa/mmifusion-view-delay.png';
  let releaseImage;
  const imageGate = new Promise(resolve => { releaseImage = resolve; });
  try {
    await context.route('https://bsz.saop.cc/**', route => route.abort());
    // A real browser image load, delayed until after the first layout. Both local
    // and production runs get the same intrinsic size without a network fixture.
    await context.route(delayedImage, async route => {
      await imageGate;
      await route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="1440"><rect width="240" height="1440" fill="#47758b"/></svg>'
      });
    });
    const page = await context.newPage();
    const source = page.locator('#sub-source'), preview = page.locator('#sub-preview');
    const studio = page.locator('#submission-studio'), mode = page.locator('#sub-scroll-mode');
    const expand = page.locator('#sub-expand-editor'), restore = page.locator('#sub-restore-preview');
    const ready = () => page.waitForFunction(() => document.querySelector('[data-sub-action="copy"]')?.disabled === false);
    const frames = () => page.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
    const setText = async (text, marker) => {
      await source.fill(text);
      await preview.getByText(marker, {exact: true}).waitFor({state: 'attached'});
      await ready();
    };
    // Check only visible panels: the inactive mobile tab intentionally has no box.
    async function waitForPageFit({min = 1, max = Number.MAX_SAFE_INTEGER} = {}) {
      await page.waitForFunction(({min,max}) => {
        const visible = ['sub-source','sub-preview'].map(id => document.getElementById(id)).filter(n => n?.clientHeight);
        return visible.length > 0 && visible.every(n => {
          const h = n.getBoundingClientRect().height;
          return n.scrollHeight - n.clientHeight <= 3 && h >= min && h <= max;
        }) && (visible.length === 1 || Math.abs(visible[0].clientHeight - visible[1].clientHeight) <= 2);
      }, {min,max}, {timeout: 10000});
      await frames();
    }
    const scroll = (panel, ratio) => panel.evaluate((n, r) => { n.scrollTop = r * (n.scrollHeight - n.clientHeight); }, ratio);
    const progress = panel => panel.evaluate(n => n.scrollTop / Math.max(1,n.scrollHeight - n.clientHeight));
    const waitProgress = (id, ratio) => page.waitForFunction(({id,ratio}) => {
      const node = document.getElementById(id), range = node.scrollHeight - node.clientHeight;
      return range > 0 && Math.abs(node.scrollTop / range - ratio) < .012;
    }, {id,ratio}, {timeout: 8000});
    async function selectMode(value) {
      await mode.selectOption(value);
      await frames();
      assert.equal(await mode.inputValue(),value);
    }
    async function wheelOver(panel) {
      const pointer = await panel.evaluate(n => {
        const top = n.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({top: top + 100, behavior: 'instant'});
        const rect = n.getBoundingClientRect();
        return {x: rect.left + rect.width/2, y: window.innerHeight/2, start: window.scrollY};
      });
      await page.mouse.move(pointer.x,pointer.y);
      await page.mouse.wheel(0,260);
      await page.waitForFunction(start => window.scrollY > start + 100,pointer.start,{timeout:8000});
      assert.ok(await panel.evaluate(n => n.scrollTop <= 2), 'a wheel over the manuscript should move the document');
    }
    async function reachEndWithDocument(marker) {
      // Move only the document. scrollIntoView() would silently scroll nested
      // panes as well and could incorrectly pass with a clipped reading surface.
      const observed = await preview.getByText(marker, {exact: true}).evaluate(n => {
        const bottom = n.getBoundingClientRect().bottom + window.scrollY;
        window.scrollTo({top: bottom - window.innerHeight + 65, behavior: 'instant'});
        const rect = n.getBoundingClientRect();
        return {
          pageTop: window.scrollY, top: rect.top, bottom: rect.bottom, viewport: window.innerHeight,
          innerOffset: document.getElementById('sub-preview').scrollTop
        };
      });
      assert.ok(observed.pageTop > 1000, 'the browser page should carry a long manuscript');
      assert.ok(observed.top >= 0 && observed.bottom <= observed.viewport, 'the manuscript ending should enter the viewport');
      assert.ok(observed.innerOffset <= 2, 'reading the ending must not require scrolling inside the preview');
    }

    const manuscriptUrl = new URL('submission.html',base.replace(/\/?$/, '/'));
    await page.goto(manuscriptUrl.href,{waitUntil:'domcontentloaded'});
    await ready();
    assert.equal(await mode.inputValue(),'page');
    assert.deepEqual((await mode.locator('option').evaluateAll(ns => ns.map(n => n.value))).sort(), ['independent','linked','page']);
    await setText('短稿基线。','短稿基线。');
    await waitForPageFit();
    const shortHeight = (await source.boundingBox()).height;
    // At 1440 × 900 the former desktop writing area was about 594 CSS pixels.
    assert.ok(shortHeight > 1000, 'the empty writing area should retain the enlarged baseline');

    const prose = '两路传感器经过对齐后，再比较局部纹理和全局结构。';
    const marker = '全文最后一段。';
    const manuscript = Array.from({length: 48}, (_,i) =>
      '## 第 '+(i+1)+' 节\n\n'+prose.repeat(8+i%5)).join('\n\n')+'\n\n'+marker;
    await setText(manuscript,marker);
    await waitForPageFit({min: shortHeight + 1500});
    const longHeight = (await source.boundingBox()).height;
    const longPageHeight = await page.evaluate(() => document.scrollingElement.scrollHeight);
    await wheelOver(source);await wheelOver(preview);
    await reachEndWithDocument(marker);
    await page.setViewportSize({width: 1000, height: desktop.height});
    await waitForPageFit({min: longHeight * 1.15});
    await page.setViewportSize(desktop);
    await waitForPageFit({max: longHeight + 100});

    // Many Markdown blank lines expand only the raw manuscript. Measuring the
    // preview alone would leave the textarea's ending on an internal scrollbar.
    await setText('空行起点。'+'\n'.repeat(125)+'原稿空行结尾。','原稿空行结尾。');
    await waitForPageFit({min: shortHeight + 1000});
    await setText('删减后的短稿。','删减后的短稿。');
    await waitForPageFit({max: shortHeight + 12});
    assert.ok(await page.evaluate(() => document.scrollingElement.scrollHeight) < longPageHeight - 1000,
      'deletion should shorten the whole page without leaving a manuscript-sized blank area');

    const imageMarker = '图片后的正文。';
    const requestedImage = page.waitForRequest(request => request.url() === delayedImage);
    await setText('![延迟载入的长图]('+delayedImage+')\n\n'+imageMarker,imageMarker);
    await requestedImage;
    await waitForPageFit({max: shortHeight + 12});
    const image = preview.locator('img[alt="延迟载入的长图"]');
    assert.equal(await image.evaluate(n => n.naturalWidth),0);
    releaseImage();
    await page.waitForFunction(() => document.querySelector('#sub-preview img[alt="延迟载入的长图"]')?.naturalWidth === 240);
    await waitForPageFit({min: shortHeight + 500});
    await reachEndWithDocument(imageMarker);

    await setText(manuscript,marker);
    await waitForPageFit({min: shortHeight + 1500});
    // macOS and Linux use different key sequences for native select popups.
    // Confirm keyboard focus, then choose by value through the native control.
    await mode.focus();
    assert.ok(await mode.evaluate(n => n.tagName === 'SELECT' && n === document.activeElement));
    await selectMode('independent');
    const ranges = await Promise.all([source,preview].map(p => p.evaluate(n => n.scrollHeight - n.clientHeight)));
    assert.ok(ranges.every(v => v > 1000), 'both manual views must gain independent scroll ranges');
    await scroll(preview,0);await frames();
    await scroll(source,.27);await frames();
    assert.ok((await progress(preview)) < .012, 'independent scrolling should leave the opposite view in place');
    await selectMode('linked');
    await scroll(source,.38);await waitProgress('sub-preview',.38);
    await scroll(preview,.71);await waitProgress('sub-source',.71);
    await scroll(source,1);await waitProgress('sub-preview',1);
    await scroll(preview,.41);await waitProgress('sub-source',.41);
    await page.locator('#sub-theme').selectOption('iris');await ready();
    await waitProgress('sub-source',.41);await waitProgress('sub-preview',.41);

    await selectMode('independent');
    await source.evaluate(n => n.setSelectionRange(10,20));
    const splitWidth = (await source.boundingBox()).width;
    await expand.press('Enter');
    await waitForPageFit({min: shortHeight + 1000});
    assert.equal(await studio.getAttribute('data-editor-expanded'),'true');
    assert.equal(await preview.isVisible(),false);
    assert.ok((await source.boundingBox()).width > splitWidth * 1.8);
    assert.deepEqual(await source.evaluate(n => [document.activeElement === n,n.selectionStart,n.selectionEnd]), [true,10,20]);
    await page.emulateMedia({media:'print'});await frames();
    assert.equal(await preview.isVisible(),true, 'a collapsed preview must still print the whole manuscript');
    assert.ok((await preview.innerText()).includes(marker));assert.equal(await source.isVisible(),false);
    await page.emulateMedia({media:'screen'});await frames();
    await restore.press('Space');await frames();
    assert.equal(await studio.getAttribute('data-editor-expanded'),null);
    assert.equal(await mode.inputValue(),'independent');
    assert.equal(await expand.evaluate(n => document.activeElement === n),true);
    assert.equal(await source.inputValue(),manuscript);
    assert.ok(await source.evaluate(n => n.scrollHeight-n.clientHeight) > 1000);

    await selectMode('linked');
    await expand.click();await page.setViewportSize(mobile);
    await waitForPageFit({min: shortHeight + 1500});
    assert.equal(await studio.getAttribute('data-editor-expanded'),null);
    assert.equal(await preview.isVisible(),false);
    await page.locator('[data-editor-pane="preview"]').click();
    await waitForPageFit({min: shortHeight + 1500});
    await reachEndWithDocument(marker);
    await page.setViewportSize(desktop);
    await page.waitForFunction(() => document.querySelector('#sub-scroll-mode')?.value === 'linked'
      && document.querySelector('#sub-preview').scrollHeight - document.querySelector('#sub-preview').clientHeight > 1000);
    await scroll(source,.58);await waitProgress('sub-preview',.58);
    await selectMode('page');
    await setText('移动端短稿。','移动端短稿。');
    await page.setViewportSize(mobile);await page.locator('[data-editor-pane="edit"]').click();
    await waitForPageFit({min: 750, max: shortHeight * 1.2});
    await page.locator('[data-editor-pane="preview"]').click();await waitForPageFit({min:750, max:shortHeight * 1.2});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false);

    console.log('PASS: growing and shrinking page views, delayed image reflow, width changes, independent/linked panes, keyboard, mobile and print.');
  } finally {
    releaseImage();
    await context.close();
  }
}

module.exports = testSubmissionView;
if (require.main === module) {
  (async () => {
    const {chromium} = require('playwright');
    const browser = await chromium.launch({headless:true,...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {})});
    try { await testSubmissionView(browser,process.env.BASE_URL || 'http://127.0.0.1:8775/'); }
    finally { await browser.close(); }
  })().catch(error => { console.error(error); process.exitCode=1; });
}

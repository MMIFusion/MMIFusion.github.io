const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

// The showcase must be the section immediately above the reading room.
const showcase = '#palette-showcase';
const trackSelector = showcase + ' .palette-gallery-track';
const cardSelector = 'a.palette-gallery-card';

async function checkStructure(page) {
  const section = page.locator(showcase);
  await section.scrollIntoViewIfNeeded();
  assert.match(await section.innerText(), /配色模板/);
  assert.equal(await section.evaluate(el => el.nextElementSibling?.id), 'reading');
  const art = [];
  for (const link of await section.locator(cardSelector).all()) {
    await link.scrollIntoViewIfNeeded();
    art.push(await link.evaluate(async link => {
      const image = link.querySelector('img');
      await image.decode();
      return {
        title: image.alt.trim(),
        src: image.currentSrc,
        width: image.naturalWidth,
        height: image.naturalHeight,
        href: new URL(link.href).pathname
      };
    }));
  }
  await page.locator(trackSelector).evaluate(track => track.scrollTo({left:0,behavior:'instant'}));
  assert(art.length >= 4, 'Four distinct cards must fit in the desktop gallery');
  assert.equal(new Set(art.map(cover => cover.src)).size, art.length, 'Each card needs its own image');
  for (const cover of art) {
    assert(cover.title && cover.width > 0 && cover.height > 0, 'Cover must load and have a description');
    assert.equal(cover.href, '/palettes.html');
  }
  return section;
}

async function checkViewport(page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    page: document.documentElement.scrollWidth,
    section: document.querySelector('#palette-showcase').getBoundingClientRect().toJSON()
  }));
  assert(dimensions.page <= dimensions.viewport + 1, 'Cards should not widen the page');
  assert(dimensions.section.left >= 0 && dimensions.section.right <= dimensions.viewport + 1);
}

const offset = page => page.locator(trackSelector).evaluate(el => el.scrollLeft);
const waitToMove = (page, original) => page.waitForFunction(([selector, previous]) => {
  return Math.abs(document.querySelector(selector).scrollLeft - previous) > 12;
}, [trackSelector, original], {timeout: 3500});

async function checkCardsInView(page, expected, peek) {
  const ratios = await page.locator(trackSelector).evaluate(track => {
    const bounds = track.getBoundingClientRect();
    return Array.from(track.querySelectorAll('a.palette-gallery-card'), card => {
      const rect = card.getBoundingClientRect();
      return Math.max(0, Math.min(rect.right, bounds.right) - Math.max(rect.left, bounds.left)) / rect.width;
    });
  });
  assert.equal(ratios.filter(ratio => ratio >= .97).length, expected,
    'Unexpected number of complete covers in the gallery');
  if (peek) assert(ratios.some(ratio => ratio > .03 && ratio < .95), 'The next mobile card should peek into view');
}

async function hoverFirst(page) {
  const card = page.locator(trackSelector).locator(cardSelector).first();
  await card.hover();
}

async function verifyPointer(page) {
  await checkCardsInView(page, 4);
  const start = await offset(page);
  const scrollY = await page.evaluate(() => window.scrollY);
  await hoverFirst(page);
  await waitToMove(page, start);
  await page.mouse.move(1, 2);
  const stopped = await offset(page);
  await page.waitForTimeout(350);
  assert(Math.abs(await offset(page) - stopped) <= 2, 'Leaving the cards must pause at the current position');
  assert.equal(await page.evaluate(() => window.scrollY), scrollY, 'Hover must not scroll the document');
  const next = page.locator('[data-gallery-next]');
  await next.click();
  await waitToMove(page, stopped);
  const point = await page.locator(trackSelector).evaluate(track => {
    const box = track.getBoundingClientRect();
    const cards = Array.from(track.querySelectorAll('a.palette-gallery-card'), card => card.getBoundingClientRect());
    const card = cards.find(rect => rect.left >= box.left && rect.right <= box.right);
    return {x:card.x + card.width / 2, y:card.y + card.height / 2};
  });
  await page.mouse.move(point.x, point.y);
  await waitToMove(page, await offset(page));
  assert(await page.evaluate(({x,y}) => !!document.elementFromPoint(x,y)?.closest('a.palette-gallery-card'), point),
    'A rotating card must remain the pointer target');
  await page.mouse.click(point.x, point.y);
  await page.waitForURL(/\/palettes\.html(?:#.*)?$/);
}

async function verifyDisabledMotion(page, section) {
  const start = await offset(page);
  await hoverFirst(page);
  await page.waitForTimeout(400);
  assert.equal(await offset(page), start, 'Reduced motion must keep the strip still during hover');
  await page.mouse.move(1, 2);
  const next = section.locator('[data-gallery-next]');
  await next.focus();
  await page.keyboard.press('Enter');
  await waitToMove(page, start);
  const prev = section.locator('[data-gallery-prev]:enabled');
  await prev.focus();
  await page.keyboard.press('Space');
  await page.waitForFunction(([selector, initial]) => Math.abs(document.querySelector(selector).scrollLeft - initial) < 2,
    [trackSelector, start]);
  await section.locator(cardSelector).first().focus();
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/palettes\.html(?:#.*)?$/);
}

async function swipe(page) {
  const track = page.locator(trackSelector);
  await track.scrollIntoViewIfNeeded();
  const bounds = await track.boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const y = Math.round(bounds.y + bounds.height / 2);
  try {
    for (let step = 0; step <= 8; step++) {
      const x = Math.round(bounds.x + bounds.width * (.85 - step * .08));
      await cdp.send('Input.dispatchTouchEvent', {type: step === 0 ? 'touchStart' : 'touchMove', touchPoints: [{x, y}]});
      await page.waitForTimeout(18);
    }
    await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
  } finally {
    await cdp.detach();
  }
}

async function verifyTouch(page) {
  await checkCardsInView(page, 1, true);
  const start = await offset(page);
  await swipe(page);
  await waitToMove(page, start);
  assert(!page.url().includes('palettes.html'), 'Swiping must not open a card');
  await checkViewport(page);
  await page.locator(trackSelector).locator(cardSelector).nth(2).tap();
  await page.waitForURL(/\/palettes\.html(?:#.*)?$/);
}

async function checkPage(browser, base, options, verify) {
  const context = await browser.newContext(options);
  try {
    await context.route('https://**/*', route => route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base);
    await page.evaluate(() => document.fonts.ready);
    const section = await checkStructure(page);
    await checkViewport(page);
    await verify(page, section);
    assert.deepEqual(errors, [], 'The showcase should not trigger browser errors');
  } finally {
    await context.close();
  }
}

(async () => {
  const local = await serve();
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
    const desktop = {viewport:{width:1440,height:900}};
    await checkPage(browser, local.url, desktop, verifyPointer);
    await checkPage(browser, local.url, {...desktop,reducedMotion:'reduce'}, verifyDisabledMotion);
    await checkPage(browser, local.url, desktop, async (page, section) => {
      await page.locator('.motion-toggle').click();
      assert.equal(await page.locator('html').getAttribute('data-motion'), 'off');
      await verifyDisabledMotion(page, section);
    });
    for (const width of [320,390]) {
      await checkPage(browser, local.url, {viewport:{width,height:844},isMobile:true,hasTouch:true}, verifyTouch);
    }
    console.log('PASS: gallery placement, artwork, four-card desktop layout, hover pause, palette links, reduced motion, keyboard and phone swipes.');
  } finally {
    await browser?.close();
    await new Promise(resolve => local.server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

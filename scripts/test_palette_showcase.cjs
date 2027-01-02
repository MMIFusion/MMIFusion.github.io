const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

const showcase = '#palette-showcase';
const trackSelector = showcase + ' .palette-gallery-track';
const cardSelector = '.palette-gallery-card';

async function checkStructure(page, library) {
  const section = page.locator(showcase);
  await section.scrollIntoViewIfNeeded();
  await section.locator(cardSelector).first().locator('img').waitFor();
  const following = library ? '#font-studio' : '#reading';
  assert(await section.evaluate((el, selector) => el.nextElementSibling?.matches(selector), following),
    'Gallery should directly precede ' + following);
  if (library) {
    assert.equal(await page.locator('#font-studio + .palette-library-intro').count(),1);
    assert.equal(await section.locator('a').count(), 0, 'The library gallery should not link back to itself');
  }
  const art = [];
  for (const card of await section.locator(cardSelector).all()) {
    await card.scrollIntoViewIfNeeded();
    await card.locator('img').waitFor();
    art.push(await card.evaluate(async card => {
      const image = card.querySelector('img');
      await image.decode();
      return {
        title: image.alt.trim(),
        src: image.currentSrc,
        width: image.naturalWidth,
        height: image.naturalHeight,
        tag: card.tagName,
        href: card.href && new URL(card.href).pathname,
        hex: Array.from(card.querySelectorAll('figcaption code'), code => code.textContent.trim())
      };
    }));
  }
  await page.locator(trackSelector).evaluate(track => track.scrollTo({left:0,behavior:'instant'}));
  assert.equal(art.length, 12, 'The gallery should include every published poster');
  assert.match(art.at(-1).title, /^浅紫与杏橙/);
  if (library) assert.deepEqual(art.at(-1).hex, ['#B9B5FA', '#0CB8E2', '#FFBD7A']);
  assert.equal(new Set(art.map(cover => cover.src)).size, art.length, 'Each card needs its own image');
  for (const cover of art) {
    assert(cover.title && cover.width > 0 && cover.height > 0, 'Cover must load and have a description');
    if (library) {
      assert.equal(cover.tag, 'FIGURE');
      assert.equal(cover.hex.length, 3, 'Each library example should expose its three colors');
      cover.hex.forEach(code => assert.match(code, /^#[0-9a-f]{6}$/i));
    } else {
      assert.equal(cover.href, '/palettes.html');
    }
  }
  return {section, sources: art.map(cover => cover.src)};
}

async function checkDeferredPosters(browser, base) {
  for (const file of ['index.html', 'palettes.html']) {
    const page = await browser.newPage({viewport:{width:1440,height:720},reducedMotion:'reduce'});
    try {
      const requests = [];
      page.on('request', request => {
        if (request.url().includes('/assets/palette-gallery/')) requests.push(request.url());
      });
      await page.route('https://**/*', route => route.abort());
      await page.goto(new URL(file, base).href);
      await page.evaluate(() => document.fonts.ready);
      const rail = page.locator(trackSelector);
      await page.waitForFunction(selector => document.querySelector(selector).getBoundingClientRect().top > innerHeight + 320, trackSelector);
      assert.equal(requests.length, 0, 'Reading the top of the page should not download gallery posters');
      const reads=await rail.evaluate(el=>{
        const offset=Object.getOwnPropertyDescriptor(Element.prototype,'scrollLeft');
        let count=0;
        Object.defineProperty(el,'scrollLeft',{configurable:true,get(){count++;return offset.get.call(el);}});
        try{
          window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
          return count;
        }finally{
          delete el.scrollLeft;
          window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
        }
      });
      assert.equal(reads,0,'Leaving an idle gallery must not force layout to read its scroll offset');
      const stage = rail.locator('.palette-gallery-stage').first();
      const reserved = await stage.evaluate(el => [el.clientWidth, el.clientHeight]);
      await rail.scrollIntoViewIfNeeded();
      await rail.locator('img').first().waitFor();
      await rail.locator('img').first().evaluate(image => image.decode());
      const visibleCards = await rail.evaluate(el => {
        const bounds = el.getBoundingClientRect();
        return [...el.querySelectorAll('.palette-gallery-card')].filter(card => {
          const rect = card.getBoundingClientRect();
          return rect.right > bounds.left + 1 && rect.left < bounds.right - 1;
        }).length;
      });
      assert.equal(requests.length, visibleCards, 'Only the posters visible in the initial strip should load');
      assert(requests.every(url => url.endsWith('-208.webp')), 'Desktop at 1× should load card-sized artwork');
      assert.deepEqual(await stage.evaluate(el => [el.clientWidth, el.clientHeight]), reserved,
        'Loading a poster must keep the space reserved for it');
      await rail.evaluate(el => el.scrollTo({left:el.scrollWidth,behavior:'instant'}));
      const last = rail.locator(cardSelector).last().locator('img');
      await last.waitFor();
      await last.evaluate(image => image.decode());
    } finally {
      await page.close();
    }
  }
  for (const javaScriptEnabled of [false, true]) {
    const page = await browser.newPage({javaScriptEnabled,viewport:{width:1280,height:800},reducedMotion:'reduce'});
    try {
      await page.route('https://**/*', route => route.abort());
      if (javaScriptEnabled) await page.route('**/assets/palette-gallery.js*', route => route.abort());
      await page.goto(new URL('palettes.html#palette-showcase', base).href);
      const rail = page.locator(trackSelector);
      const images = rail.locator('img');
      assert.equal(await images.count(), 12, 'All posters should be available with scripting disabled or the gallery script offline');
      await rail.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
      await images.first().evaluate(image => image.decode());
      assert(await images.first().isVisible());
    } finally {
      await page.close();
    }
  }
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

async function checkPosterRetry(browser, base) {
  for (const file of ['index.html','palettes.html']) {
    const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
    try {
      let attempts = 0;
      await page.route('**/assets/palette-gallery/01-208.webp*', route =>
        ++attempts <= 2 ? route.abort('failed') : route.continue());
      await page.goto(new URL(file+'#palette-showcase',base).href);
      const rail = page.locator(trackSelector), retry = page.locator('[data-gallery-retry]');
      await rail.scrollIntoViewIfNeeded();
      await retry.waitFor();
      await retry.click();
      await page.waitForFunction(() =>
        document.querySelector('[data-gallery-retry]')?.textContent.includes('未加载'));
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await rail.locator('img').first().evaluate(image => image.decode());
      assert.equal(attempts,3);
      assert.ok(await retry.isHidden());
      assert.equal(new URL(page.url()).pathname,'/'+file);
    } finally { await page.close(); }
  }
}

// Read the visible card position for both compositor motion and native scrolling.
const offset = page => page.locator(trackSelector).evaluate(rail =>
  rail.getBoundingClientRect().left - rail.querySelector('.palette-gallery-card').getBoundingClientRect().left);
const waitToMove = (page, original, direction = 0) => page.waitForFunction(([selector, previous, direction]) => {
  const rail = document.querySelector(selector);
  const delta = rail.getBoundingClientRect().left - rail.querySelector('.palette-gallery-card').getBoundingClientRect().left - previous;
  return (direction ? delta * direction : Math.abs(delta)) > 12;
}, [trackSelector, original, direction], {timeout: 3500});

async function checkCardsInView(page, expected, peek) {
  const ratios = await page.locator(trackSelector).evaluate(track => {
    const bounds = track.getBoundingClientRect();
    return Array.from(track.querySelectorAll('.palette-gallery-card'), card => {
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

async function checkContinuousHover(browser, base) {
  const context = await browser.newContext({viewport:{width:1440,height:900}});
  try {
    await context.route('https://**/*', route => route.abort());
    const page = await context.newPage();
    const rail = page.locator(trackSelector);
    await page.goto(new URL('index.html#palette-showcase',base).href);
    await rail.scrollIntoViewIfNeeded();
    await rail.evaluate(el => {
      window.posterStyleWrites = 0;
      const observer = new MutationObserver(records => {window.posterStyleWrites += records.length;});
      for (const card of el.querySelectorAll('.palette-gallery-card')) {
        observer.observe(card,{attributes:true,attributeFilter:['style'],subtree:true});
      }
    });
    const fullWidth = await rail.evaluate(el => el.scrollWidth);
    await hoverFirst(page);
    await waitToMove(page,0);
    const samples = await rail.evaluate(rail => new Promise(resolve => {
      const card = rail.querySelector('.palette-gallery-card');
      const samples = [];
      function sample(now) {
        samples.push({x:card.getBoundingClientRect().left,time:now,width:rail.scrollWidth});
        if (now - samples[0].time < 500) requestAnimationFrame(sample);
        else resolve(samples);
      }
      requestAnimationFrame(sample);
    }));
    const distance = samples[0].x - samples.at(-1).x;
    const elapsed = samples.at(-1).time - samples[0].time;
    assert(Math.abs(1000*distance/elapsed - 60) < 4, 'Hover should cruise at 60 CSS pixels per second');
    assert(samples.every(sample => sample.width === fullWidth), 'Gliding must preserve the full row width');
    // At 60 Hz the new speed gives an intentionally even one-pixel cadence.
    // Seek between ticks to verify subpixel motion even on an exact 60 Hz clock.
    const betweenTicks = await rail.evaluate(el => {
      const strip = el.querySelector('.palette-gallery-strip');
      const glide = strip.getAnimations().find(animation => animation.effect.target === strip);
      const time = glide.currentTime;
      const x = strip.getBoundingClientRect().left;
      glide.currentTime = time + 7.5;
      const travelled = x - strip.getBoundingClientRect().left;
      glide.currentTime = time;
      return travelled;
    });
    assert(Math.abs(betweenTicks - .45) < .07, 'The glide should keep subpixel precision between ticks');
    // Vertical trackpad input scrolls the document without latching the rail.
    await page.mouse.wheel(0,5);
    await waitToMove(page,await offset(page),1);
    // Capture the first painted steps, before hover can resume. At a zero
    // native origin browsers used to discard the first leftward wheel delta.
    for (const delta of [60,-60]) {
      await rail.evaluate(el => {
        window.firstWheelPosition = null;
        el.addEventListener('wheel',() => requestAnimationFrame(() => requestAnimationFrame(() => {
          window.firstWheelPosition = el.getBoundingClientRect().left-el.querySelector('.palette-gallery-card').getBoundingClientRect().left;
        })),{once:true,passive:true});
      });
      const beforeWheel = await offset(page);
      await page.mouse.wheel(delta,0);
      await page.waitForFunction(() => window.firstWheelPosition !== null);
      const afterWheel = await page.evaluate(() => window.firstWheelPosition);
      assert((afterWheel-beforeWheel)*Math.sign(delta) > 35,'The first horizontal wheel delta should move the displayed strip in either direction');
      await waitToMove(page,afterWheel,Math.sign(delta));
    }

    // Re-entering the rail during an arrow animation must keep its destination.
    await page.mouse.move(1,2);
    const destination = await rail.evaluate(el => {
      el.scrollTo({left:0,behavior:'instant'});
      const target = el.querySelectorAll('.palette-gallery-card')[1].offsetLeft;
      window.reachedGalleryStop = false;
      el.addEventListener('scroll',() => {
        if (Math.abs(el.scrollLeft-target) <= 1) window.reachedGalleryStop = true;
      });
      return target;
    });
    const box = await rail.boundingBox();
    await page.locator('[data-gallery-next]').click();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.waitForFunction(() => window.reachedGalleryStop,null,{timeout:3500});
    await waitToMove(page,destination,1);
    // A touch on a hybrid device must take over at the displayed position.
    const handoff = await rail.evaluate(async el => {
      const card = el.querySelector('.palette-gallery-card');
      const start = card.getBoundingClientRect().left;
      el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch',isPrimary:true}));
      const touchStart = card.getBoundingClientRect().left;
      await new Promise(resolve => setTimeout(resolve,120));
      const held = card.getBoundingClientRect().left;
      el.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerType:'touch',isPrimary:true}));
      return [start,touchStart,held];
    });
    assert(Math.abs(handoff[0]-handoff[1]) <= 1,'Giving control to touch must not jump to the old native scroll position');
    assert(Math.abs(handoff[1]-handoff[2]) <= 1,'A held touch should pause automatic motion');
    await page.mouse.move(1,2);
    const end = await rail.evaluate(el => {
      el.scrollTo({left:el.scrollWidth,behavior:'instant'}); return el.scrollLeft;
    });
    await rail.hover();
    await waitToMove(page,end,-1);
    assert.equal(await rail.evaluate(el => el.scrollWidth),fullWidth,'The far end must keep the same scroll range');
    await page.mouse.move(1,2);
    assert.equal(await page.evaluate(() => window.posterStyleWrites),0,'Gliding must not rewrite individual poster styles');
    const secondStop = await rail.evaluate(el => {
      el.scrollTo({left:0,behavior:'instant'});
      const cards = el.querySelectorAll('.palette-gallery-card');
      return cards[2].getBoundingClientRect().left - cards[0].getBoundingClientRect().left;
    });
    await page.locator('[data-gallery-next]').dblclick({delay:20});
    await page.waitForFunction(([selector,target]) => Math.abs(document.querySelector(selector).scrollLeft-target) <= 2,
      [trackSelector,secondStop],{timeout:3500});
  } finally {
    await context.close();
  }
}

async function activateCard(page, library, action) {
  const address = page.url();
  const origin = await page.evaluate(() => performance.timeOrigin);
  await action();
  if (library) {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(page.url(), address, 'A library card should keep the current address, including its anchor');
    assert.equal(await page.evaluate(() => performance.timeOrigin), origin, 'A library card should not reload');
    assert.equal(page.context().pages().length, 1, 'A library card should not open another tab');
  } else {
    await page.waitForURL(/\/palettes\.html(?:#.*)?$/);
  }
}

async function verifyPointer(page, section, library) {
  await checkCardsInView(page, 4);
  const start = await offset(page);
  const scrollY = await page.evaluate(() => window.scrollY);
  await hoverFirst(page);
  await waitToMove(page, start);
  const rail = page.locator(trackSelector);
  await rail.evaluate(el => el.addEventListener('pointerleave',() => {
    window.galleryOffsetAtLeave = el.getBoundingClientRect().left -
      el.querySelector('.palette-gallery-card').getBoundingClientRect().left;
  },{once:true,capture:true}));
  await page.mouse.move(1, 2);
  const stopped = await offset(page);
  assert(Math.abs(stopped - await page.evaluate(() => window.galleryOffsetAtLeave)) <= 1,
    'Leaving the rail must not change the displayed position');
  await page.waitForTimeout(350);
  assert(Math.abs(await offset(page) - stopped) <= 2, 'Leaving the cards must pause at the current position');
  assert.equal(await page.evaluate(() => window.scrollY), scrollY, 'Hover must not scroll the document');
  const next = page.locator('[data-gallery-next]');
  await next.click();
  await waitToMove(page, stopped);
  const point = await rail.evaluate(track => {
    const box = track.getBoundingClientRect();
    const cards = Array.from(track.querySelectorAll('.palette-gallery-card'), card => card.getBoundingClientRect());
    const card = cards.find(rect => rect.left >= box.left && rect.right <= box.right);
    return {x:card.x + card.width / 2, y:card.y + card.height / 2};
  });
  await page.mouse.move(point.x, point.y);
  await waitToMove(page, await offset(page));
  assert(await page.evaluate(({x,y}) => !!document.elementFromPoint(x,y)?.closest('.palette-gallery-card'), point),
    'A rotating card must remain the pointer target');
  await activateCard(page, library, () => page.mouse.click(point.x, point.y));
  if (library) await waitToMove(page,await offset(page));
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
  const prev = section.locator('[data-gallery-prev]');
  await prev.focus();
  await page.keyboard.press('Space');
  await page.waitForFunction(([selector, initial]) => Math.abs(document.querySelector(selector).scrollLeft - initial) < 2,
    [trackSelector, start]);
  await page.waitForFunction(()=>document.querySelector('[data-gallery-prev]').getAttribute('aria-disabled') === 'true');
  assert.equal(await prev.evaluate(button=>button===document.activeElement),true,'The first stop keeps keyboard focus on its arrow');
  await page.keyboard.press('Enter');
  assert.equal(await offset(page),start);
  await page.keyboard.press('Tab');
  assert.equal(await next.evaluate(button=>button===document.activeElement),true,'Tab reaches the available arrow');
  const cards=section.locator(cardSelector);
  await cards.first().focus();
  const top=await page.evaluate(()=>scrollY);
  for(let i=1;i<await cards.count();i++){
    await page.keyboard.press('Tab');
    assert.ok(await cards.nth(i).evaluate(card=>{
      const track=card.closest('.palette-gallery-track').getBoundingClientRect(),rect=card.getBoundingClientRect();
      return card===document.activeElement && rect.left>=track.left-1 && rect.right<=track.right+1;
    }),'Tab 应完整显示第 '+(i+1)+' 张海报');
    assert.equal(await page.evaluate(()=>scrollY),top);
  }
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/palettes\.html(?:#.*)?$/);
}

async function checkLibraryKeys(browser,base) {
  const page = await browser.newPage({viewport:{width:1024,height:780},reducedMotion:'reduce'});
  try {
    await page.goto(new URL('palettes.html#palette-showcase',base).href);
    const rail = page.locator(trackSelector);
    await rail.scrollIntoViewIfNeeded();
    await rail.focus();
    const y = await page.evaluate(()=>scrollY);
    const step = await rail.locator(cardSelector).nth(1).evaluate(card=>card.offsetLeft);
    const limit = await rail.evaluate(el=>el.scrollWidth-el.clientWidth);
    for (const [key,left] of [['ArrowRight',step],['End',limit],['Home',0],['ArrowRight',step],['ArrowLeft',0]]) {
      await page.keyboard.press(key);
      await page.waitForFunction(([s,x])=>Math.abs(document.querySelector(s).scrollLeft-x) <= 1,[trackSelector,left]);
      assert.equal(await rail.evaluate(el=>el===document.activeElement),true);
      assert.equal(await page.evaluate(()=>scrollY),y,'Gallery keys must not jump the document');
    }
    // Platforms bind modified navigation keys differently. Leave their default intact.
    await page.keyboard.down('Control');
    await page.evaluate(()=>window.addEventListener('keydown',e=>{window.galleryHandledModifiedKey=e.defaultPrevented;},{once:true}));
    await page.keyboard.press('End');
    await page.keyboard.up('Control');
    assert.equal(await page.evaluate(()=>window.galleryHandledModifiedKey),false);
  } finally {await page.close();}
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

async function checkReadingPosition(browser, base) {
  const page = await browser.newPage({viewport:{width:1100,height:850},reducedMotion:'reduce'});
  try {
    await page.goto(new URL('palettes.html#palette-showcase',base).href);
    const rail = page.locator(trackSelector);
    await rail.scrollIntoViewIfNeeded();
    // Start a quarter of the way through the seventh card, rather than exactly at a stop.
    await rail.evaluate(el => new Promise(resolve => {
      const cards = el.querySelectorAll('.palette-gallery-card');
      const stride = cards[7].offsetLeft-cards[6].offsetLeft;
      el.addEventListener('scroll',() => resolve(),{once:true});
      el.scrollLeft = cards[6].offsetLeft+stride/4;
    }));
    for (const width of [899,390,1100]) {
      await page.setViewportSize({width,height:850});
      await page.waitForFunction(selector => {
        const el = document.querySelector(selector), cards = el.querySelectorAll('.palette-gallery-card');
        const stride = cards[7].offsetLeft-cards[6].offsetLeft;
        return Math.abs(el.scrollLeft-cards[6].offsetLeft-stride/4) < 2;
      },trackSelector);
    }
    await rail.evaluate(el => new Promise(resolve => {
      el.addEventListener('scroll',() => resolve(),{once:true});
      el.scrollLeft = el.scrollWidth;
    }));
    for (const width of [390,1100]) {
      await page.setViewportSize({width,height:850});
      await page.waitForFunction(selector => {
        const el=document.querySelector(selector);
        return Math.abs(el.scrollWidth-el.clientWidth-el.scrollLeft) < 2;
      },trackSelector);
    }
  } finally { await page.close(); }
}

async function verifyTouch(page, section, library) {
  await checkCardsInView(page, 1, true);
  const start = await offset(page);
  const initialURL = page.url();
  await swipe(page);
  await waitToMove(page, start);
  assert.equal(page.url(), initialURL, 'Swiping must not open a card');
  await checkViewport(page);
  await activateCard(page, library, () => section.locator(cardSelector).nth(2).tap());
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
    const library = new URL(base).pathname === '/palettes.html';
    const {section, sources} = await checkStructure(page, library);
    await checkViewport(page);
    await verify(page, section, library);
    assert.deepEqual(errors, [], 'The showcase should not trigger browser errors');
    return sources;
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
    await checkLibraryKeys(browser, local.url);
    await checkReadingPosition(browser, local.url);
    await checkDeferredPosters(browser, local.url);
    await checkPosterRetry(browser, local.url);
    await checkContinuousHover(browser, local.url);
    const homePosters = await checkPage(browser, local.url, desktop, verifyPointer);
    const library = new URL('palettes.html#palette-showcase', local.url).href;
    assert.deepEqual(await checkPage(browser, library, desktop, verifyPointer), homePosters,
      'The palette page should show the same posters in the same order as the homepage');
    await checkPage(browser, local.url, {...desktop,reducedMotion:'reduce'}, verifyDisabledMotion);
    await checkPage(browser, local.url, desktop, async (page, section) => {
      await page.emulateMedia({reducedMotion:'reduce'});
      await page.waitForFunction(() => document.documentElement.dataset.motion === 'off');
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.waitForFunction(() => document.documentElement.dataset.motion === 'on');
      await page.emulateMedia({reducedMotion:'reduce'});
      await page.waitForFunction(() => document.documentElement.dataset.motion === 'off');
      await verifyDisabledMotion(page, section);
    });
    for (const width of [320,390]) {
      const phone = {viewport:{width,height:844},isMobile:true,hasTouch:true};
      await checkPage(browser, local.url, phone, verifyTouch);
      await checkPage(browser, library, phone, verifyTouch);
    }
    console.log('PASS: both galleries, poster loading, subpixel hover, pause and touch handoff, repeated arrow clicks, card links, keyboard and phone swipes.');
  } finally {
    await browser?.close();
    await new Promise(resolve => local.server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

// Compare files saved through the timeline with the same official events in the full calendar.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

async function exercise(browser, base, width) {
  const page = await browser.newPage({viewport:{width,height:844}, timezoneId:'America/Los_Angeles', reducedMotion:'reduce'});
  page.setDefaultTimeout(12000);
  try {
    const fullPath = '**/downloads/mmifusion-calendar.ics';
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.clock.setFixedTime(new Date('2026-12-02T04:00:00Z'));
    await page.goto(base+'calendar.html?q=IEEE+VR&month=2027-01&kind=submission#agenda');
    const download = page.locator('#agenda-export');
    const note = page.locator('#agenda-export-note');
    const zone = page.locator('#calendar-timezone');
    const row = page.locator('.agenda-list a[href="#ieee-vr2027-revision"]');
    const official = page.locator('#ieee-vr2027-revision time');
    async function expectTime(expected) {
      assert.equal(await row.locator(':scope > small').innerText(),expected);
      assert.ok((await official.textContent()).includes(expected));
    }
    await expectTime('19:59:59');
    await zone.selectOption('UTC');
    await expectTime('11:59:59');
    await zone.selectOption('local');
    await expectTime('03:59:59');

    const fullText = await (await page.request.get(base+'downloads/mmifusion-calendar.ics')).text();
    const blocks = text=>text.match(/^BEGIN:VEVENT\r\n[\s\S]*?^END:VEVENT\r\n/gm) || [];
    const master = new Map(blocks(fullText).map(event=>[/^UID:([^@]+)@/m.exec(event)[1],event]));
    async function savedCalendar() {
      const pending = page.waitForEvent('download');
      await download.click();
      const file = await pending;
      const text = await fs.readFile(await file.path(),'utf8');
      assert.ok(text.startsWith('BEGIN:VCALENDAR\r\n') && text.endsWith('END:VCALENDAR\r\n'));
      return blocks(text);
    }

    // A failed first request leaves the button usable for the same two selected items.
    await page.route(fullPath,route=>route.abort(),{times:1});
    await download.click();
    await page.waitForFunction(()=>document.querySelector('#agenda-export-note').textContent.includes('请重试'));
    assert.ok(await download.isEnabled());
    let requests = 0;
    await page.route(fullPath,route=>{requests++;return route.continue();});
    assert.deepEqual(await savedCalendar(),[master.get('ieee-vr2027-revision'),master.get('ieee-vr2027-camera')]);
    assert.equal(requests,1);

    const query = page.locator('[data-card-search]');
    const month = page.locator('#agenda-month');
    await query.fill('UIST');
    await month.selectOption('2027-04');
    assert.deepEqual(await page.locator('.agenda-list a > small').allTextContents(),['仅日期','仅日期']);
    assert.deepEqual(await savedCalendar(),[master.get('uist2027-paper'),master.get('uist2027-supp')]);
    // A conference crossing February and March appears in the March download with its original boundaries.
    await query.fill('IEEE VR');await month.selectOption('2027-03');
    await page.locator('.agenda-filters [value="meeting"]').click();
    assert.deepEqual(await savedCalendar(),[master.get('ieee-vr2027-main')]);
    await query.fill('');
    await month.selectOption('2027-01');
    await page.locator('.agenda-filters [value="all"]').click();
    const count = Number((await page.locator('.agenda-count').innerText()).match(/\/\s*(\d+)/)[1]);
    assert.ok(count>6);
    assert.equal(await page.locator('.agenda-list li').count(),6);
    assert.equal((await savedCalendar()).length,count);
    assert.equal(requests,1);
    await query.fill('no-conference-matches-this');
    assert.ok(await download.isDisabled());assert.equal(await note.textContent(),'');
    await query.fill('');
    const columns = await page.locator('.conference-grid').evaluate(grid => getComputedStyle(grid).gridTemplateColumns.split(' ').length);
    assert.equal(columns, width < 900 ? 1 : 2);
    assert.match(await page.locator('#cvpr2027 .conference-facts').innerText(), /06\.22.*06\.24/);
    assert.match(await page.locator('#neurips2027 .conference-facts').innerText(), /待官方确认/);
    assert.equal(await page.locator('#eccv .conference-facts').count(), 0);
    const identities = await page.locator('[data-conference-jump]').evaluateAll(links => links.map(link => {
      const card = document.getElementById(link.hash.slice(1));
      return [link.style.getPropertyValue('--meeting-ink'),card.style.getPropertyValue('--meeting-ink'),
        link.querySelector('path').getAttribute('d'),card.querySelector('.conference-mark path').getAttribute('d')];
    }));
    assert.equal(identities.length,17);
    assert.equal(new Set(identities.map(([ink])=>ink)).size,identities.length);
    assert.equal(new Set(identities.map(([, , mark])=>mark)).size,identities.length);
    assert.ok(identities.every(([ink,cardInk,mark,cardMark])=>ink === cardInk && mark === cardMark));
    const badges = await page.locator('.conference-card').evaluateAll(cards => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const paint = canvas.getContext('2d',{willReadFrequently:true});
      // Read both rgb() and color-mix() as sRGB pixel values.
      function luminance(color) {
        paint.fillStyle = color;
        paint.fillRect(0,0,1,1);
        const channels = Array.from(paint.getImageData(0,0,1,1).data.slice(0,3),value => {
          const c = value / 255;
          return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
        });
        return .2126*channels[0] + .7152*channels[1] + .0722*channels[2];
      }
      return cards.map(card => {
        const badge = getComputedStyle(card.querySelector('.ccf-badge'));
        const ink = getComputedStyle(card.querySelector('.conference-title')).borderTopColor;
        const fg = luminance(badge.color), bg = luminance(badge.backgroundColor);
        return {id:card.id,ink,text:badge.color,fill:badge.backgroundColor,contrast:(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05)};
      });
    });
    for (const badge of badges) {
      assert.equal(badge.text,badge.ink,badge.id+' badge must match its conference header');
      assert.ok(badge.contrast >= 4.5,badge.id+' badge contrast '+badge.contrast.toFixed(2));
    }
    assert.equal(new Set(badges.map(badge=>badge.fill)).size,badges.length,'Each conference has its own tinted badge');
    const next = page.locator('#cvpr2027 .conference-next a');
    const href = await next.getAttribute('href');
    assert.ok(href?.startsWith('#cvpr2027-'));
    await next.click();
    assert.equal(new URL(page.url()).hash, href);
    assert.equal(await page.locator('#cvpr2027 details').evaluate(el=>el.open),true);
    await page.locator('#cvpr2027 a[href="#jump-cvpr2027"]').click();
    assert.equal(new URL(page.url()).hash,'#jump-cvpr2027');
    await page.locator('#jump-eccv').click();
    assert.equal(await page.locator('#jump-eccv').getAttribute('aria-current'),'location');
    // A reader can return to an item beyond the first page or reload the expanded list.
    await page.goto(base+'calendar.html?month=2027-01#agenda');
    await page.locator('.agenda-more').click();
    const expanded = page.locator('.agenda-list a');
    const shown = await expanded.count();
    assert.ok(shown>6);
    await page.reload();
    assert.equal(await expanded.count(),shown);
    const origin = expanded.nth(shown-1);
    const originHash = await origin.getAttribute('href');
    await origin.click();
    await page.goBack();
    await page.waitForFunction(hash=>document.activeElement?.closest('.agenda-list a')?.hash === hash,originHash);
    assert.equal(await expanded.count(),shown);
    await page.goForward();
    assert.equal(new URL(page.url()).hash,originHash);

    // Official date-only values stay floating; the reader's current calendar date does not.
    await page.clock.setFixedTime(new Date('2027-04-07T17:00:00Z'));
    await page.goto(base+'index.html');
    const home = await page.locator('.deadline-teaser:visible').evaluateAll(links=>links.map(link=>link.hash));
    assert.equal(home[0],'#uist2027-supp');
    await page.goto(base+'calendar.html#agenda');
    assert.deepEqual(await expanded.evaluateAll(links=>links.slice(0,3).map(link=>link.hash)),home);
    await page.goto(base+'calendar.html?q=UIST#agenda');
    const nextNode = page.locator('#uist2027 .conference-next');
    const nextLink = nextNode.locator('a');
    assert.equal(await nextLink.getAttribute('href'),'#uist2027-supp');
    assert.equal(await expanded.first().getAttribute('href'),'#uist2027-supp');
    const uist = page.locator('#uist2027 .conference-schedule');
    const uistRows = uist.locator('[data-calendar-event]');
    const totalRows = await uistRows.count();
    await page.locator('#calendar-upcoming').check();
    assert.ok(await page.locator('#uist2027-paper').evaluate(row=>!row.hidden));
    const keptRows = await uist.locator('[data-calendar-event]:not([hidden])').count();
    assert.ok(keptRows > 0 && keptRows < totalRows);
    assert.equal(await uist.locator('summary').innerText(),'查看 '+keptRows+' 个日程节点');
    await query.fill('AAAI');
    const aaai = page.locator('#aaai2027 .conference-schedule');
    assert.equal(await aaai.locator('[data-calendar-event]:not([hidden])').count(),0);
    assert.equal(await aaai.locator('summary').innerText(),'查看待更新说明');
    await aaai.locator('summary').click();
    assert.ok(await aaai.locator('.conference-pending').isVisible());
    await query.fill('UIST');
    await page.locator('#calendar-upcoming').uncheck();
    assert.equal(await uist.locator('summary').innerText(),'查看 '+totalRows+' 个日程节点');
    await zone.selectOption('local');  // Still April 7 in Los Angeles.
    assert.equal(await nextLink.getAttribute('href'),'#uist2027-paper');
    assert.equal(await nextNode.locator('dt').textContent(),'今日');
    assert.match(await expanded.first().innerText(), /全文提交截止 · 今日/);
    await zone.selectOption('Asia/Shanghai');
    await month.selectOption('2027-04');
    assert.deepEqual(await savedCalendar(),[master.get('uist2027-paper'),master.get('uist2027-supp')]);
    await page.clock.setFixedTime(new Date('2027-10-27T02:00:00Z'));
    await page.goto(base+'calendar.html?q=UIST#agenda');
    assert.match(await expanded.first().innerText(), /主会举办 · 进行中/);
    assert.equal(await nextNode.locator('dt').textContent(),'进行中');
    // Relative ranges include ongoing events, end at local midnight and survive timezone changes and reload.
    await page.clock.setFixedTime(new Date('2027-03-30T08:00:00Z'));
    await page.goto(base+'calendar.html?q=KDD&month=week#agenda');
    assert.deepEqual(await expanded.evaluateAll(links=>links.map(a=>a.hash)),['#kdd2027-cycle2-rebuttal']);
    assert.match(await expanded.first().innerText(),/进行中/);
    assert.deepEqual(await savedCalendar(),[master.get('kdd2027-cycle2-rebuttal')]);
    await zone.selectOption('UTC');
    assert.equal(await month.inputValue(),'week');
    await month.selectOption('next30');await page.reload();
    assert.equal(await month.inputValue(),'next30');
    assert.deepEqual(await expanded.evaluateAll(links=>links.map(a=>a.hash)),['#kdd2027-cycle2-rebuttal']);
    await page.clock.setFixedTime(new Date('2027-01-19T11:59:59Z'));
    await page.goto(base+'calendar.html?q=KDD&month=week#agenda');
    assert.deepEqual(await expanded.evaluateAll(links=>links.map(a=>a.hash)),['#kdd2027-cycle2-abstract']); // Jan 26 in Beijing is outside Jan 19–25.
    await page.clock.setFixedTime(new Date('2027-01-19T12:00:00Z'));await page.reload();
    assert.equal(await expanded.count(),0);assert.ok(await download.isDisabled());
    await month.selectOption('next30');
    assert.deepEqual(await savedCalendar(),[master.get('kdd2027-cycle2-paper')]);
    await page.goto(base+'calendar.html#sigir2027-tutorials'); // Previously published tutorial day now explicitly pending.
    await page.waitForFunction(()=>document.activeElement.id==='sigir2027-tutorials');
    assert.match(await page.locator('#sigir2027-tutorials').innerText(),/待定/);
    assert.ok(!master.has('sigir2027-tutorials'));
    // Prior downloads keep their UID and explicitly withdraw the old slot. The new date remains unknown.
    const withdrawal = await page.request.get(base+'downloads/sigir2027-tutorials.ics');
    assert.ok(withdrawal.ok());
    assert.match(await withdrawal.text(),/UID:sigir2027-tutorials@mmifusion\.github\.io\r?\nDTSTAMP:[^\n]+\nSEQUENCE:1\r?\nSTATUS:CANCELLED/);
    assert.deepEqual(errors,[]);
    const lowest = badges.reduce((low,badge)=>badge.contrast < low.contrast ? badge : low);
    console.log('PASS '+width+'px conference badge contrast (minimum '+lowest.contrast.toFixed(2)+':1, '+lowest.id+'), filtered schedules, calendar dates and ICS.');
  } finally {await page.close();}
}

(async()=>{
  const local=await serve();
  let browser;
  try {
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    for (const width of [390,1280]) await exercise(browser,local.url,width);
  } finally {
    await browser?.close();
    await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

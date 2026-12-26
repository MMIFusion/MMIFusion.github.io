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
    assert.match(await page.locator('#iccv2027-paper time').innerText(),/2027.03.12.*19:59:59/);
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

    // A failed first request leaves the button usable for the same selected items.
    await page.route(fullPath,route=>route.abort(),{times:1});
    await download.click();
    await page.waitForFunction(()=>document.querySelector('#agenda-export-note').textContent.includes('请重试'));
    assert.ok(await download.isEnabled());
    // Old files can have the right UID but a different time. Don't export a
    // misleading reminder if the two public caches updated at different times.
    const obsolete=fullText.replace('DTSTART:20270101T115959Z','DTSTART:20270101T015959Z');
    assert.notEqual(obsolete,fullText);
    await page.route(fullPath,r=>r.fulfill({contentType:'text/calendar',body:obsolete}),{times:1});
    await download.click();
    await page.waitForFunction(()=>document.querySelector('#agenda-export-note').textContent.includes('时间不一致'));
    assert.ok(await download.isEnabled());
    let requests = 0;
    await page.route(fullPath,route=>{requests++;return route.continue();});
    assert.deepEqual(await savedCalendar(),['revision','doctoral-camera','student-volunteer','3dui-camera','early','standard',
      'camera','posters-camera','demos-camera'].map(id=>master.get('ieee-vr2027-'+id)));
    assert.equal(requests,1);

    const query = page.locator('[data-card-search]');
    const month = page.locator('#agenda-month');
    await query.fill('UIST');
    await month.selectOption('2027-04');
    assert.deepEqual(await page.locator('.agenda-list a > small').allTextContents(),['08:00','08:00']);
    await zone.selectOption('Asia/Shanghai');
    assert.deepEqual(await page.locator('.agenda-list a > small').allTextContents(),['23:00','23:00']);
    await zone.selectOption('local');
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
    // Multiple meetings share a URL but adding notifications to a personal
    // calendar is always opt-in. No reminders for date-only or elapsed events.
    const meetings=page.locator('.agenda-meetings');
    const alarm=page.locator('#agenda-alarm');
    await meetings.locator('summary').click();
    const toggle=async id=>meetings.locator('input[value="'+id+'"]').check();
    await toggle('icml2027');await toggle('cvpr2027');
    const names=await page.locator('.agenda-list a > div > strong').allTextContents();
    assert.deepEqual([...new Set(names)].sort(),['CVPR 2027','ICML 2027']);
    const selected=await savedCalendar();
    assert.ok(selected.length>2 && selected.every(block=>/^UID:(cvpr|icml)2027-/m.test(block)));
    assert.ok(selected.every(block=>!block.includes('VALARM')));
    await alarm.selectOption('3');
    const reminders=await savedCalendar();
    assert.equal(reminders.length,selected.length);
    assert.ok(reminders.some(block=>block.includes('BEGIN:VALARM')));
    assert.ok(reminders.some(block=>block.includes('DTSTART;VALUE=DATE')));
    for (const [index,block] of reminders.entries()) {
      const timed=block.includes('DTSTART:');
      const alarms=block.match(/BEGIN:VALARM\r\n[\s\S]*?END:VALARM\r\n/g) || [];
      assert.equal(alarms.length,timed?1:0);
      if(timed){
        assert.ok(alarms[0].includes('TRIGGER:-P3D\r\n') && alarms[0].includes('ACTION:DISPLAY\r\n'));
        const unfolded=block.replace(/\r\n /g,'');
        assert.ok(unfolded.includes('DESCRIPTION:'+unfolded.match(/^SUMMARY:(.+)$/m)[1]+'\r\n'));
      }
      assert.ok(block.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
      assert.equal(block.replace(/BEGIN:VALARM\r\n[\s\S]*?END:VALARM\r\n/g,''),selected[index]);
    }
    await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async s=>{window.agendaCopy=s;}}}));
    await page.locator('#agenda-share').click();
    const copy=new URL(await page.evaluate(()=>window.agendaCopy));
    assert.equal(copy.hash,'#agenda');assert.equal(copy.searchParams.get('meet'),'cvpr2027,icml2027');
    assert.equal(copy.searchParams.get('month'),'2027-01');assert.equal(copy.searchParams.get('tz'),'local');
    await page.clock.setFixedTime(new Date('2027-01-14T12:00:00Z'));
    await page.goto('about:blank');
    await page.goto(copy.href);
    assert.equal(await alarm.inputValue(),'0');
    assert.equal(await meetings.locator('input:checked').count(),2);
    await alarm.selectOption('3');
    const near=await savedCalendar();
    assert.ok(!near.find(e=>e.includes('UID:icml2027-abstract@')).includes('VALARM'),'do not import an expired reminder');
    assert.ok(near.find(e=>e.includes('UID:icml2027-paper@')).includes('VALARM'));
    await meetings.locator('summary').click();
    await page.locator('#agenda-clear').click();
    assert.equal(await meetings.locator('input:checked').count(),0);
    assert.equal(new URL(page.url()).searchParams.has('meet'),false);
    assert.ok(await meetings.locator('summary').evaluate(el=>{
      const r=el.getBoundingClientRect();
      return el===document.activeElement && r.top>=document.querySelector('.navigation-surface').getBoundingClientRect().bottom-1 &&
        r.bottom<=innerHeight+1;
    }),'reset must leave the meeting filter visible below the header');
    await alarm.selectOption('0');
    await page.clock.setFixedTime(new Date('2026-12-02T04:00:00Z'));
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
    assert.equal(identities.length,22);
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
    // 先按领域排除目标会议，直达时仅清除冲突的筛选项。
    for(const query of ['CVPR','ICML']){
      await page.goto(base+'calendar.html?field=多媒体');
      const search=page.locator('[data-card-search]');
      await search.fill(query);
      assert.ok(await page.locator('#cvpr2027').isHidden());
      await page.locator('#jump-cvpr2027').click();
      assert.ok(await page.locator('#cvpr2027').isVisible());
      assert.ok(await page.locator('#cvpr2027 details').evaluate(el=>el.open));
      assert.equal(await search.inputValue(),query==='CVPR'?query:'');
      assert.equal(await page.locator('[data-card-filter=field]').inputValue(),'');
    }
    for(const [q,id] of [['ＣＶＰＲ２０２７ CCF‑A','cvpr2027'],['ACM-MM2027','acmmm2027'],['ICCV2027 香港','iccv2027']]){
      await page.locator('[data-card-search]').fill(q);
      assert.deepEqual(await page.locator('.conference-card:visible').evaluateAll(cards=>cards.map(c=>c.id)),[id],q);
    }
    // A reader can return to an item beyond the first page or reload the expanded list.
    await page.goto(base+'calendar.html?month=2027-01#agenda');
    const more=page.locator('.agenda-more');
    await more.evaluate(el=>el.scrollIntoView({block:'end',behavior:'instant'}));
    const firstEvent=await page.locator('.agenda-list a').first().elementHandle();
    await more.click();
    assert.ok(await firstEvent.evaluate(el=>el.isConnected),'loading later dates keeps earlier rows');
    const expanded = page.locator('.agenda-list a');
    const shown = await expanded.count();
    assert.ok(shown>6);
    assert.ok(await expanded.nth(6).evaluate(el=>{
      const r=el.getBoundingClientRect();
      return document.activeElement===el && r.bottom<=innerHeight+1 && r.top>=document.querySelector('.navigation-surface').getBoundingClientRect().bottom-1;
    }),'the first new meeting should be visible and focused');
    await page.locator('#agenda-keyword').evaluate(input=>{
      input.dispatchEvent(new CompositionEvent('compositionstart'));
      input.value='lun';
      input.dispatchEvent(new InputEvent('input',{isComposing:true,bubbles:true}));
      input.value='';
      input.dispatchEvent(new CompositionEvent('compositionend'));
    });
    assert.equal(await expanded.count(),shown,'cancelled input keeps the expanded timeline');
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

    // The search inside the timeline narrows the file and the share link,
    // not the cards below it. Only filters, never unrelated URL values, travel.
    await page.goto(base+'calendar.html?ref=test-only&month=2027-03&meet=acl2027#agenda');
    const keyword=page.locator('#agenda-keyword');
    await keyword.fill('ＡＣＬ Commitment');
    assert.deepEqual(await expanded.evaluateAll(links=>links.map(a=>a.hash)),['#acl2027-commitment']);
    assert.deepEqual(await savedCalendar(),[master.get('acl2027-commitment')]);
    assert.ok(await page.locator('#cvpr2027').isVisible());
    await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async s=>{window.agendaLink=s;}}}));
    await page.locator('#agenda-share').click();
    const filteredLink=new URL(await page.evaluate(()=>window.agendaLink));
    assert.equal(filteredLink.searchParams.has('ref'),false);
    assert.equal(filteredLink.searchParams.get('node'),'ＡＣＬ Commitment');
    await page.goto('about:blank');await page.goto(filteredLink.href);
    assert.equal(await keyword.inputValue(),'ＡＣＬ Commitment');
    assert.deepEqual(await savedCalendar(),[master.get('acl2027-commitment')]);
    await keyword.fill('not-a-calendar-item');
    assert.ok(await download.isDisabled());
    await page.goto(base+'calendar.html?month=2027-01&kind=meeting&meet=cvpr2027&node=not-a-calendar-item#agenda');
    const emptyMessage=page.locator('.agenda-count');
    assert.match(await emptyMessage.innerText(),/未找到匹配节点/);
    await keyword.fill('');
    assert.match(await emptyMessage.innerText(),/当前范围没有已公布的节点/);
    await page.goto(base+'calendar.html?month=2027-11&meet=ieee-vis2027#agenda');
    assert.deepEqual(await savedCalendar(),[master.get('ieee-vis2027-main')]);

    // Official date-only values stay floating; the reader's current calendar date does not.
    await page.clock.setFixedTime(new Date('2027-04-07T17:00:00Z'));
    await page.goto(base+'index.html');
    const home = await page.locator('.deadline-teaser:visible').evaluateAll(links=>links.map(link=>link.hash));
    assert.equal(home[0],'#ieee-vis2027-supp');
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
    assert.ok(await page.locator('#uist2027-paper').evaluate(row=>row.hidden));
    const keptRows = await uist.locator('[data-calendar-event]:not([hidden])').count();
    assert.ok(keptRows > 0 && keptRows < totalRows);
    assert.equal(await uist.locator('summary').innerText(),'查看 '+keptRows+' 个日程节点');
    await query.fill('AAAI');
    const aaai = page.locator('#aaai2027 .conference-schedule');
    assert.equal(await aaai.locator('[data-calendar-event]:not([hidden])').count(),0);
    assert.ok(await page.locator('#aaai2027').isHidden(),'all AAAI events have ended');
    assert.ok(master.get('aaai2027-camera').includes('DTSTART;VALUE=DATE:20261214'));
    await query.fill('NeurIPS');
    assert.ok(await page.locator('#neurips2027 .conference-pending').isVisible());
    await query.fill('UIST');
    await page.locator('#calendar-upcoming').uncheck();
    assert.equal(await uist.locator('summary').innerText(),'查看 '+totalRows+' 个日程节点');
    await zone.selectOption('local');  // Still April 7 in Los Angeles.
    assert.equal(await nextLink.getAttribute('href'),'#uist2027-supp');
    assert.match(await expanded.first().innerText(), /补充材料截止/);
    assert.equal(await expanded.first().locator(':scope > small').innerText(),'08:00');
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
    assert.deepEqual(await expanded.evaluateAll(links=>links.map(a=>a.hash)),
      ['#kdd2027-cycle2-rebuttal','#kdd2027-workshop-paper','#kdd2027-undergrad']);
    await page.clock.setFixedTime(new Date('2027-01-19T11:59:59Z'));
    await page.goto(base+'calendar.html?q=KDD&month=week#agenda');
    assert.deepEqual(await expanded.evaluateAll(links=>links.map(a=>a.hash)),['#kdd2027-cycle2-abstract']); // Jan 26 in Beijing is outside Jan 19–25.
    await page.clock.setFixedTime(new Date('2027-01-19T12:00:00Z'));await page.reload();
    assert.equal(await expanded.count(),0);assert.ok(await download.isDisabled());
    await month.selectOption('next30');
    assert.deepEqual(await savedCalendar(),[master.get('kdd2027-cycle2-paper'),master.get('kdd2027-workshop-proposal')]);
    await page.locator('.agenda-filters [value="primary"]').click();
    assert.deepEqual(await savedCalendar(),[master.get('kdd2027-cycle2-paper')]);
    await page.reload();
    assert.equal(await page.locator('.agenda-filters [value="primary"]').getAttribute('aria-pressed'),'true');
    await page.goto(base+'calendar.html?q=VLDB&month=2027-02&kind=primary#agenda');
    assert.deepEqual(await savedCalendar(),[master.get('vldb2027-202702-paper'),master.get('vldb2027-202703-abstract')]);
    assert.equal(await page.locator('#vldb2027-202702-paper time').textContent().then(s=>s.split(' · ')[0]),'2027/02/02 09:00');
    await page.goto(base+'calendar.html?q=CHI&month=2027-01&kind=submission&node=专题讨论#agenda');
    assert.deepEqual(await savedCalendar(),[master.get('chi2027-panel-rights'),master.get('chi2027-panel-taps')]);
    await page.locator('.agenda-filters [value="review"]').click();
    assert.deepEqual(await savedCalendar(),[master.get('chi2027-panel-notice')]);
    await page.goto(base+'calendar.html?q=ICLR&month=2026-12&kind=submission&node=注册#agenda');
    assert.deepEqual(await savedCalendar(),[master.get('iclr2027-registration-open')]);
    assert.match(await page.locator('#iclr2027-registration-open time').textContent(),/2026.12.24 02:00/);
    assert.equal(await page.locator('#iclr2027-registration-open .countdown').count(),0);
    await page.goto(base+'calendar.html?q=VLDB&month=2027-05&kind=review&node=演示#agenda');
    await alarm.selectOption('1');
    assert.deepEqual(await savedCalendar(),[master.get('vldb2027-demo-notice')]);
    assert.match(await page.locator('#vldb2027-demo-notice time').textContent(),/2027.05.04 19:59/);
    await page.goto(base+'calendar.html?month=2027-02&node=ICCV+Workshop#agenda');
    for(const phrase of ['ICCV Workshop','ICCV 工作坊','ICCV 研讨会']){
      await keyword.fill(phrase);
      assert.deepEqual(await savedCalendar(),[master.get('iccv2027-workshop-proposal')]);
    }
    await keyword.fill('CVPR Rebuttal');
    assert.deepEqual(await savedCalendar(),[master.get('cvpr2027-rebuttal'),master.get('cvpr2027-rebuttal-end')]);
    await month.selectOption('2027-07');await keyword.fill('ICCV Camera-Ready');
    assert.deepEqual(await savedCalendar(),[master.get('iccv2027-camera')]);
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

// Manual and shortcut disclosures both close when the reader leaves the card.
async function checkShortcutDismissal(browser,base) {
  const page = await browser.newPage({viewport:{width:1280,height:844},reducedMotion:'reduce'});
  const card = page.locator('#cvpr2027'), details = card.locator('details');
  const shortcut = page.locator('#jump-cvpr2027');
  const open = el => el.open;
  try {
    await page.goto(base+'calendar.html');
    await shortcut.click();
    assert.ok(await details.evaluate(open));
    await card.locator('h2').hover();
    await card.locator('summary').hover();
    const file = card.locator('details .event-row a[download]').first();
    await file.hover();
    assert.ok(await details.evaluate(open),'Crossing schedule children stays inside the same conference');
    const saved = page.waitForEvent('download');
    await file.click(); await saved;
    assert.ok(await details.evaluate(open),'Using a date download leaves the open card readable');
    await page.mouse.move(2,420);
    await page.waitForFunction(()=>!document.querySelector('#cvpr2027 details').open);

    // Reusing the same hash opens the card again. Keyboard activation can switch
    // to another conference without the pointer ever entering the previous card.
    await shortcut.press('Enter');
    assert.ok(await details.evaluate(open));
    const iccv = page.locator('#iccv2027 details');
    await page.locator('#jump-iccv2027').press('Enter');
    assert.ok(await iccv.evaluate(open));
    assert.equal(await details.evaluate(open),false,'Switching shortcuts dismisses the preceding temporary schedule');

    // A schedule opened manually follows the same leave rule, including with motion off.
    await iccv.locator('summary').click();
    assert.equal(await iccv.evaluate(open),false);
    await iccv.locator('summary').click();
    assert.ok(await iccv.evaluate(open));
    await page.locator('#iccv2027 h2').hover();
    await page.mouse.move(2,420);
    assert.equal(await iccv.evaluate(open),false,'With reduced motion the manual schedule closes immediately on leave');
    await shortcut.press('Enter');
    assert.ok(await details.evaluate(open));

    // Background tabs in headless Chromium may remain "visible". Exercise the
    // Page Visibility notification explicitly in addition to the real navigation below.
    await page.evaluate(()=>{
      Object.defineProperties(document,{
        hidden:{configurable:true,value:true},visibilityState:{configurable:true,value:'hidden'}
      });
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;delete document.visibilityState;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.equal(await details.evaluate(open),false,'Returning to the tab does not reopen the temporary schedule');
    await shortcut.press('Enter');
    assert.ok(await details.evaluate(open));

    // Capture the state as the real document leaves (also runs for the history cache).
    await page.evaluate(()=>addEventListener('pagehide',()=>{
      sessionStorage.setItem('schedule-at-exit',JSON.stringify(document.querySelector('#cvpr2027 details').open));
    },{once:true}));
    await page.goto(base+'about.html');
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('schedule-at-exit')),'false');
    // Chromium in this suite disables bfcache. A reconstructed document must also
    // remember that its old hash no longer requests an expanded schedule.
    await page.goBack();
    await page.waitForFunction(()=>document.querySelector('#agenda')?.hidden===false);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await details.evaluate(open),false,'History return keeps the navigation-opened card closed');
    await shortcut.press('Enter');
    assert.ok(await details.evaluate(open));
    await card.locator('a[href="#jump-cvpr2027"]').click();
    assert.equal(new URL(page.url()).hash,'#jump-cvpr2027');
    assert.equal(await details.evaluate(open),false,'Returning to the shortcuts dismisses the conference');

    // A freshly opened event bookmark must still reveal its enclosing schedule.
    const bookmark = await browser.newPage({reducedMotion:'reduce'});
    try {
      await bookmark.goto(base+'calendar.html#cvpr2027-paper');
      await bookmark.waitForFunction(()=>document.activeElement?.id==='cvpr2027-paper');
      assert.ok(await bookmark.locator('#cvpr2027 details').evaluate(open));
      await bookmark.goto(base+'resources.html');
      await bookmark.goBack({waitUntil:'commit'});
      await bookmark.waitForFunction(()=>document.querySelector('#jump-cvpr2027')?.getAttribute('aria-current')==='location'
        && !document.querySelector('#cvpr2027 details').open);
    } finally {await bookmark.close();}
  } finally {await page.close();}

  const touch = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  try {
    await touch.goto(base+'calendar.html');
    await touch.locator('#jump-cvpr2027').tap();
    const schedule = touch.locator('#cvpr2027 details');
    await touch.locator('#cvpr2027 h2').tap();
    assert.ok(await schedule.evaluate(open),'Touching a child does not dismiss the schedule on pointer release');
    await schedule.locator('summary').tap();
    assert.equal(await schedule.evaluate(open),false,'The native touch disclosure continues to work');
    await touch.locator('#jump-cvpr2027').tap();
    await touch.locator('#iccv2027 summary').tap();
    assert.equal(await schedule.evaluate(open),false,'A touch outside dismisses the temporary card');
    assert.ok(await touch.locator('#iccv2027 details').evaluate(open),'The touch also activates the intended next card');
  } finally {await touch.close();}
  console.log('PASS: manual and shortcut dismissal, motion off, phone touch, calendar links and history.');
}

// Verify a visible height transition, independent of whether the implementation
// uses CSS or Web Animations and of when the native open attribute is changed.
async function checkAnimatedFold(browser,base) {
  const page=await browser.newPage({viewport:{width:1280,height:844},reducedMotion:'no-preference'});
  try {
    await page.goto(base+'calendar.html');
    await page.evaluate(()=>document.fonts.ready);
    const details=page.locator('#cvpr2027 .conference-schedule'), summary=details.locator('summary');
    await summary.scrollIntoViewIfNeeded();
    const low=await details.evaluate(d=>d.getBoundingClientRect().height);
    await summary.click();
    // Read the settled full size, including when the opening itself is animated.
    await page.waitForFunction(low=>{
      const d=document.querySelector('#cvpr2027 details');
      return d.open && d.getBoundingClientRect().height>low+20 &&
        !d.getAnimations({subtree:true}).some(a=>Number.isFinite(a.effect.getComputedTiming().endTime) && a.playState==='running');
    },low);
    const high=await details.evaluate(d=>d.getBoundingClientRect().height);
    async function sample(reopen='') {
      await details.evaluate((d,{low,high,reopen})=>{
        window.conferenceFoldSample=new Promise((resolve,reject)=>{
          const levels=[],start=performance.now();let interrupted=false;
          const frame=t=>{
            const height=d.getBoundingClientRect().height;
            if(height<high-1 && height>low+1) {
              levels.push([t,height]);
              if(reopen && !interrupted){
                interrupted=true;
                if(reopen==='leave'){
                  Object.defineProperty(document,'hidden',{configurable:true,value:true});
                  document.dispatchEvent(new Event('visibilitychange'));
                  const folded=!d.open && Math.abs(d.getBoundingClientRect().height-low)<1;
                  delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));
                  return folded ? resolve(levels) : reject(Error('Leaving the page must finish an in-progress fold immediately'));
                }
                (reopen==='summary'?d.querySelector('summary'):document.querySelector('#jump-cvpr2027')).click();
              }
            }
            if(reopen ? interrupted && Math.abs(height-high)<1 && d.open : Math.abs(height-low)<1 && !d.open)
              return resolve(levels);
            if(t-start>3500)return reject(Error('The conference did not reach the requested height'));
            requestAnimationFrame(frame);
          };
          requestAnimationFrame(frame);
        });
        // Let the caller choose the user gesture before awaiting the recorded samples.
        window.conferenceFoldSample.catch(()=>{});
      },{low,high,reopen});
    }
    async function readSamples(){return page.evaluate(()=>window.conferenceFoldSample);}
    await summary.hover();await sample();await page.mouse.move(2,420);
    const levels=await readSamples();
    assert.ok(new Set(levels.map(([,h])=>Math.round(h))).size>=3,'The manual schedule visibly shrinks through multiple intermediate heights');
    assert.ok(levels.at(-1)[0]-levels[0][0]>120,'The gradual collapse lasts long enough to perceive');
    assert.ok(levels.every(([,h],i)=>!i || h<=levels[i-1][1]+1),'The fold moves in one direction');
    for(const reopen of ['summary','shortcut']){
      if(!await details.evaluate(d=>d.open))await summary.click();
      await page.waitForFunction(high=>Math.abs(document.querySelector('#cvpr2027 details').getBoundingClientRect().height-high)<1,high);
      await sample(reopen);await summary.click();await readSamples();
      await page.waitForTimeout(650); // An obsolete closing callback must not fold it again.
      assert.ok(await details.evaluate(d=>d.open && d.getBoundingClientRect().height>100),'A mid-fold '+reopen+' activation remains open');
    }
    // Background tabs may stop delivering animation frames.
    await sample('leave');await summary.click();await readSamples();
    console.log('PASS: visible gradual schedule collapse, manual and shortcut reversal, instant background cleanup.');
  } finally {await page.close();}
}

(async()=>{
  const local=await serve();
  let browser;
  try {
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
    await checkShortcutDismissal(browser,local.url);
    await checkAnimatedFold(browser,local.url);
    for (const width of [390,1280]) await exercise(browser,local.url,width);
  } finally {
    await browser?.close();
    await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

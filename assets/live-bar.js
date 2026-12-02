/* Inlined after the live bar so its first visible values need no network response. */
(() => {
  'use strict';
  if (window.MMIFusionLiveBar) return;
  const zone = 'Asia/Shanghai';
  const dateFormat = new Intl.DateTimeFormat('zh-CN',{timeZone:zone,year:'numeric',month:'long',day:'numeric',weekday:'long'});
  const clockFormat = new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  const cacheKey = 'mmifusion-site-pv-v2', legacyKey = 'mmifusion-site-pv-v1', provider = 'bsz-saop-20261117';
  function readCache(baseline) {
    function read(key) {
      try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
    }
    const current = read(cacheKey), legacy = read(legacyKey), now = Date.now();
    return [current?.provider === provider ? current : null, legacy]
      .filter(record => record && Number.isSafeInteger(record.total) && record.total >= baseline &&
        Number.isSafeInteger(record.at) && record.at > 0 && record.at <= now)
      .sort((a,b) => b.total-a.total || b.at-a.at)[0] || null;
  }
  function paintClock(clock, value, animateDigit) {
    if (clock.children.length !== value.length + 1) {
      const reading = document.createElement('span');
      reading.className = 'sr-only';
      clock.replaceChildren(...[...value].map(char => {
        const digit = document.createElement('span');
        digit.className = char === ':' ? 'clock-separator' : 'clock-digit';
        digit.textContent = char;digit.setAttribute('aria-hidden','true');return digit;
      }), reading);
    } else {
      [...value].forEach((char,index) => {
        const digit = clock.children[index];
        if (digit.textContent === char) return;
        digit.textContent = char;
        if (animateDigit) animateDigit(digit);
      });
    }
    const reading = clock.children[value.length];
    if (reading.textContent !== value) reading.textContent = value;
  }
  window.MMIFusionLiveBar = {dateFormat,clockFormat,paintClock,cacheKey,legacyKey,provider,readCache};
  const bar = document.querySelector('.daily-bar');
  if (!bar) return;
  const now = new Date(), date = bar.querySelector('[data-live-date]'), clock = bar.querySelector('[data-live-clock]');
  date.textContent = dateFormat.format(now).replace('星期',' 星期');
  clock.dateTime = now.toISOString();
  paintClock(clock,clockFormat.format(now));
  const count = bar.querySelector('[data-visit-count]'), status = bar.querySelector('[data-visit-state]');
  if (location.hostname.toLowerCase() === 'mmifusion.github.io') {
    const cached = readCache(Number(bar.querySelector('.visit-meter').dataset.visitBaseline));
    if (cached) {
      count.dataset.total = String(cached.total);
      count.textContent = cached.total.toLocaleString('en-US');
      status.textContent = '当前显示上次同步的本站访问次数。';
    }
  } else {
    count.textContent = '—';
    status.textContent = '本地预览不计入网站访问量';
  }
  bar.dataset.liveReady = '';
})();

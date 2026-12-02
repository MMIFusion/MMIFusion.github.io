(() => {
  'use strict';
  const section = document.querySelector('#palette-showcase');
  if (!section) return;
  const rail = section.querySelector('.palette-gallery-track');
  const cards = Array.from(rail.children);
  const previous = section.querySelector('[data-gallery-prev]');
  const next = section.querySelector('[data-gallery-next]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hover = matchMedia('(any-hover: hover)');
  const motionAllowed = () => !reduced.matches && document.documentElement.dataset.motion !== 'off';
  let active = false, nearby = false, inside = false, direction = 1;
  let stops = [], limit = 0;
  let frame = 0, lastTime = 0, position = 0;

  function mount(card) {
    const template = card.querySelector('template');
    if (template) template.replaceWith(template.content);
  }
  function boundaries() {
    const left = rail.scrollLeft;
    const atStart = left <= 1, atEnd = left >= limit - 1;
    if (previous.disabled !== atStart) previous.disabled = atStart;
    if (next.disabled !== atEnd) next.disabled = atEnd;
  }
  function measure() {
    limit = Math.max(0,rail.scrollWidth - rail.clientWidth);
    stops = cards.map(card => Math.min(card.offsetLeft,limit));
    position = rail.scrollLeft;
    boundaries();
  }
  function move(sign) {
    const left = rail.scrollLeft;
    const target = sign > 0 ? stops.find(n => n > left + 2) : stops.slice().reverse().find(n => n < left - 2);
    if (target !== undefined) rail.scrollTo({left:target,behavior:motionAllowed() ? 'smooth' : 'instant'});
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = lastTime = 0;
  }
  function glide(time) {
    if (lastTime) {
      // Keep the original 72 CSS pixels/second. Only the native rail moves here.
      position = Math.max(0,Math.min(limit,position + direction * Math.min(time - lastTime,50) * .072));
      rail.scrollLeft = position;
      if (position >= limit) direction = -1;
      else if (position <= 0) direction = 1;
    }
    lastTime = time;
    frame = requestAnimationFrame(glide);
  }
  function syncPlayback() {
    if (!nearby || !inside || !hover.matches || !motionAllowed() || !limit || document.hidden) { stop(); return; }
    if (frame) return;
    position = rail.scrollLeft;
    rail.scrollTo({left:position,behavior:'instant'});
    frame = requestAnimationFrame(glide);
  }
  function activate() {
    if (active) return;
    active = true;
    measure();
    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(rail);
    else addEventListener('resize',measure);
    if ('IntersectionObserver' in window) {
      const posters = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.intersectionRatio <= 0) continue;
          mount(entry.target); posters.unobserve(entry.target);
        }
      },{root:rail, threshold:.001});
      cards.forEach(card=>posters.observe(card));
    } else cards.forEach(mount);
  }
  rail.addEventListener('pointerenter', event => {
    inside = event.pointerType === 'mouse' || event.pointerType === 'pen';
    syncPlayback();
  });
  rail.addEventListener('pointerleave', () => { inside = false; stop(); });
  rail.addEventListener('pointerdown', stop);
  rail.addEventListener('keydown', stop);
  rail.addEventListener('wheel', stop, {passive:true});
  rail.addEventListener('scroll', boundaries, {passive:true});
  previous.addEventListener('click', () => {activate();stop();move(-1);});
  next.addEventListener('click', () => {activate();stop();move(1);});
  reduced.addEventListener('change', syncPlayback);
  hover.addEventListener('change', syncPlayback);
  document.addEventListener('visibilitychange', syncPlayback);
  window.addEventListener('pagehide', () => {inside=false;stop();});
  new MutationObserver(syncPlayback).observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});
  section.classList.add('is-ready');
  section.querySelector('.palette-gallery-controls').hidden = false;
  if ('IntersectionObserver' in window) {
    const visibility = new IntersectionObserver(([entry]) => {
      nearby = entry.isIntersecting;
      if (nearby) activate();
      syncPlayback();
    },{rootMargin:'160px 0px'});
    visibility.observe(rail);
  } else { nearby=true; activate(); }
  window.addEventListener('beforeprint', () => cards.forEach(mount), {once:true});
})();

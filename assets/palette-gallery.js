(() => {
  'use strict';
  const section = document.querySelector('#palette-showcase');
  if (!section) return;
  const rail = section.querySelector('.palette-gallery-track');
  const strip = rail.querySelector('.palette-gallery-strip');
  const cards = Array.from(strip.children);
  const previous = section.querySelector('[data-gallery-prev]');
  const next = section.querySelector('[data-gallery-next]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hover = matchMedia('(any-hover: hover)');
  const viewTurns = CSS.supports('animation-timeline: view(inline)') && matchMedia('(hover: hover)').matches;
  const motionAllowed = () => !reduced.matches && document.documentElement.dataset.motion !== 'off';
  const speed = .072; // CSS pixels per millisecond in the straight part of the glide.
  let active = false, nearby = false, inside = false, direction = 1;
  let width = 0, limit = 0, stops = [], arrowTarget = null;
  let posters, lookingAhead = false, pressed = null;
  let glide = null, turns = [], ramp, duration, positions;

  // Each end uses a short, constant-acceleration turn. Between them distance
  // and elapsed time are proportional, irrespective of display refresh rate.
  function timeAt(x) {
    const bend = 2*ramp/speed;
    if (x < ramp) return bend*Math.sqrt(x/ramp);
    if (x > limit-ramp) return duration-bend*Math.sqrt((limit-x)/ramp);
    return bend+(x-ramp)/speed;
  }
  function animate(element, points, transform) {
    return element.animate(points.map(x => ({
      transform:transform(x), offset:timeAt(x)/duration,
      easing:x === 0 ? 'cubic-bezier(.333333,0,.666667,.333333)'
            : x === limit-ramp ? 'cubic-bezier(.333333,.666667,.666667,1)' : 'linear'
    })),{duration,iterations:Infinity,direction:'alternate',fill:'both'});
  }
  function turnPoster(card) {
    if (!glide || !viewTurns) return;
    const image = card.querySelector('img');
    if (!image) return;
    // Match the native view timeline at handoff. The image crosses the rail
    // between these two offsets; its angle is constant outside that range.
    const start = card.offsetLeft-width, end = card.offsetLeft+card.offsetWidth;
    const points = [...positions, ...[start,end].filter(x => x > ramp && x < limit-ramp)].sort((a,b) => a-b);
    const turn = animate(image,points,x => {
      const progress = Math.max(0,Math.min(1,(x-start)/(end-start)));
      return 'perspective(650px) rotateY('+(-11.25+22.5*progress)+'deg) rotateZ('+(3-6*progress)+'deg)';
    });
    if (glide.startTime !== null) turn.startTime = glide.startTime;
    else turn.currentTime = glide.currentTime;
    turns.push(turn);
  }
  function mount(card) {
    const template = card.querySelector('template');
    if (!template) return;
    if (lookingAhead) template.content.querySelector('img').loading = 'eager';
    template.replaceWith(template.content);
    posters?.unobserve(card);
    turnPoster(card);
  }
  function observePosters(ahead) {
    lookingAhead = ahead;
    posters?.disconnect();
    if (!('IntersectionObserver' in window)) { cards.forEach(mount); return; }
    posters = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) mount(entry.target);
    },{root:rail, rootMargin:ahead ? '0px 160px' : '0px', threshold:.001});
    cards.filter(card => card.querySelector('template')).forEach(card => posters.observe(card));
  }
  function prepareBrowse() {
    if (!lookingAhead) observePosters(true);
  }
  function boundaries() {
    if (glide) return;
    const left = rail.scrollLeft;
    const atStart = left <= 1, atEnd = left >= limit-1;
    if (previous.disabled !== atStart) previous.disabled = atStart;
    if (next.disabled !== atEnd) next.disabled = atEnd;
  }
  function stop() {
    if (!glide) return;
    // Commit the painted subpixel position before native input takes over.
    const left = rail.getBoundingClientRect().left-strip.getBoundingClientRect().left;
    direction = glide.effect.getComputedTiming().currentIteration % 2 ? -1 : 1;
    glide.cancel(); glide = null;
    for (const turn of turns) turn.cancel();
    turns = [];
    rail.scrollTo({left,behavior:'instant'});
    boundaries();
  }
  function syncPlayback() {
    if (!nearby || !inside || !hover.matches || !motionAllowed() || !limit || document.hidden) { stop(); return; }
    if (glide || typeof strip.animate !== 'function') return;
    const left = Math.max(0,Math.min(limit,rail.scrollLeft));
    if (left === limit) direction = -1;
    if (!left) direction = 1;
    arrowTarget = null;
    prepareBrowse();
    // Native scroll offsets are rounded by some browsers. A single transform
    // moves the strip with subpixel precision without a main-thread frame loop.
    rail.scrollTo({left:0,behavior:'instant'});
    glide = animate(strip,positions,x => 'translate3d('+(-x)+'px,0,0)');
    glide.currentTime = direction > 0 ? timeAt(left) : 2*duration-timeAt(left);
    cards.forEach(turnPoster);
    previous.disabled = next.disabled = false;
  }
  function measure() {
    const newWidth = rail.clientWidth;
    if (newWidth === width) return;
    stop(); arrowTarget = null;
    width = newWidth;
    limit = Math.max(0,rail.scrollWidth-width);
    stops = cards.map(card => Math.min(card.offsetLeft,limit));
    ramp = Math.min(6,limit/4);
    duration = (limit+2*ramp)/speed;
    positions = [0,ramp,limit-ramp,limit];
    boundaries(); syncPlayback();
  }
  function move(sign) {
    activate(); stop();
    const left = arrowTarget ?? rail.scrollLeft;
    const target = sign > 0 ? stops.find(x => x > left+2) : stops.slice().reverse().find(x => x < left-2);
    if (target === undefined) return;
    arrowTarget = target;
    prepareBrowse();
    for (const card of cards) {
      if (card.offsetLeft < target+width && card.offsetLeft+card.offsetWidth > target) mount(card);
    }
    rail.scrollTo({left:target,behavior:motionAllowed() ? 'smooth' : 'instant'});
  }
  function activate() {
    if (active) return;
    active = true;
    observePosters(false); measure();
    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(rail);
    else addEventListener('resize',measure);
  }
  function yieldToReader() {
    inside = false; arrowTarget = null; stop();
  }
  rail.addEventListener('pointerenter', event => {
    inside = !event.buttons && (event.pointerType === 'mouse' || event.pointerType === 'pen');
    syncPlayback();
  });
  rail.addEventListener('pointerleave', () => { inside = false; stop(); });
  rail.addEventListener('pointerdown', event => {
    pressed = event.pointerId;
    yieldToReader(); prepareBrowse();
  });
  window.addEventListener('pointerup', event => {
    if (event.pointerId !== pressed) return;
    pressed = null;
    if (event.pointerType === 'touch' || !rail.contains(event.target) || !window.getSelection()?.isCollapsed) return;
    inside = true; syncPlayback();
  });
  rail.addEventListener('pointercancel', () => { pressed = null; yieldToReader(); });
  rail.addEventListener('focusin', event => {
    if (event.target.matches(':focus-visible')) yieldToReader();
  });
  rail.addEventListener('keydown', yieldToReader);
  rail.addEventListener('wheel', () => { yieldToReader(); prepareBrowse(); }, {passive:true});
  rail.addEventListener('scroll', boundaries, {passive:true});
  rail.addEventListener('scrollend', () => {
    if (arrowTarget !== null && Math.abs(rail.scrollLeft-arrowTarget) < 1) arrowTarget = null;
  });
  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  const controls = section.querySelector('.palette-gallery-controls');
  controls.addEventListener('pointerenter', prepareBrowse);
  controls.addEventListener('focusin', prepareBrowse);
  reduced.addEventListener('change', syncPlayback);
  hover.addEventListener('change', syncPlayback);
  document.addEventListener('visibilitychange', syncPlayback);
  window.addEventListener('pagehide', yieldToReader);
  new MutationObserver(syncPlayback).observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});
  section.classList.add('is-ready');
  controls.hidden = false;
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

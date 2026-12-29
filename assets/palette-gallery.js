(() => {
  'use strict';
  const section = document.querySelector('#palette-showcase');
  if (!section) return;
  const rail = section.querySelector('.palette-gallery-track');
  const keyboardRail = rail.matches('[tabindex="0"][role="group"]');
  if (keyboardRail) rail.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight Home End');
  const strip = rail.querySelector('.palette-gallery-strip');
  const cards = Array.from(strip.children);
  const previous = section.querySelector('[data-gallery-prev]');
  const next = section.querySelector('[data-gallery-next]');
  const retry = section.querySelector('[data-gallery-retry]');
  const failedPosters = new Set();
  const retryingPosters = new Set();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hover = matchMedia('(any-hover: hover)');
  const canGlide = typeof strip.animate === 'function';
  const fixedRunway = CSS.supports('width','1cqi') && CSS.supports('overflow','clip');
  const viewTurns = CSS.supports('animation-timeline: view(inline)') && matchMedia('(hover: hover)').matches;
  const motionAllowed = () => !reduced.matches && document.documentElement.dataset.motion !== 'off';
  // At 60 Hz, move one CSS pixel per frame so fine caption strokes stay consistent.
  const speed = .060;
  let active = false, nearby = false, inside = false, direction = 1;
  let width = 0, limit = 0, stops = [], arrowTarget = null;
  let wheeling = false, scrollIdle = 0;
  let posters, lookingAhead = false, gestureAhead = false, pressed = null;
  let nativeLeft = 0, cardStep = 0;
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
  function observePosters(ahead, gesture = false) {
    lookingAhead = ahead;
    gestureAhead = gesture;
    posters?.disconnect();
    if (!('IntersectionObserver' in window)) { cards.forEach(mount); return; }
    const connection = navigator.connection;
    let margin = ahead ? 160 : 0;
    if (gesture && !['slow-2g','2g','3g'].includes(connection?.effectiveType)) {
      // A flick can cross several cards before a new thumbnail finishes loading.
      margin = Math.round(Math.min(rail.clientWidth*2.5, (cardStep || rail.clientWidth)*3));
    }
    if (connection?.saveData || matchMedia('(prefers-reduced-data: reduce)').matches) margin = 0;
    posters = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) mount(entry.target);
    },{root:rail, rootMargin:'0px '+margin+'px', threshold:.001});
    cards.filter(card => card.querySelector('template')).forEach(card => posters.observe(card));
  }
  function prepareBrowse(manual = false) {
    if (!lookingAhead || (manual === true && !gestureAhead)) observePosters(true,manual === true);
  }
  function setBoundary(button, reached) {
    if (button.getAttribute('aria-disabled') === String(reached)) return;
    // Native disabled evicts keyboard focus as soon as a smooth step finishes.
    // Keep that focus, but skip an unavailable arrow when entering by Tab.
    button.setAttribute('aria-disabled',String(reached));
    button.tabIndex = reached ? -1 : 0;
  }
  function boundaries() {
    if (glide) return;
    const left = rail.scrollLeft;
    // A narrower layout may already have clamped the DOM offset before resize is delivered.
    if (rail.clientWidth === width) nativeLeft = left;
    const destination = arrowTarget ?? left;
    const atStart = destination <= 1, atEnd = destination >= limit-1;
    setBoundary(previous,atStart);
    setBoundary(next,atEnd);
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
    strip.classList.remove('is-gliding');
    boundaries();
  }
  function syncPlayback() {
    if (!nearby || !inside || !hover.matches || !motionAllowed() || !limit || document.hidden) { stop(); return; }
    if (glide || wheeling || arrowTarget !== null || !canGlide) return;
    const left = Math.max(0,Math.min(limit,rail.scrollLeft));
    if (left === limit) direction = -1;
    if (!left) direction = 1;
    prepareBrowse();
    // Native scroll offsets are rounded by some browsers. A single transform
    // moves the strip with subpixel precision without a main-thread frame loop.
    // Native input can start in either direction even after gliding from zero.
    // The clipped runway preserves the true scroll extent throughout the trip.
    const origin = fixedRunway ? Math.round(limit/2) : 0;
    rail.scrollTo({left:origin,behavior:'instant'});
    strip.classList.add('is-gliding');
    glide = animate(strip,positions,x => 'translate3d('+(origin-x)+'px,0,0)');
    glide.currentTime = direction > 0 ? timeAt(left) : 2*duration-timeAt(left);
    cards.forEach(turnPoster);
    setBoundary(previous,false);
    setBoundary(next,false);
  }
  function measure() {
    const newWidth = rail.clientWidth;
    if (!newWidth || newWidth === width) return;
    const currentLeft = rail.scrollLeft;
    const resizedLimit = Math.max(0,rail.scrollWidth-newWidth);
    const clamped = resizedLimit < limit && currentLeft >= resizedLimit-1;
    const oldLeft = glide ? rail.getBoundingClientRect().left-strip.getBoundingClientRect().left
                         : clamped ? Math.max(nativeLeft,currentLeft) : currentLeft;
    const oldStep = cardStep;
    const atEnd = limit > 0 && oldLeft >= limit-1;
    stop(); arrowTarget = null;
    width = newWidth;
    limit = Math.max(0,rail.scrollWidth-width);
    stops = cards.map(card => Math.min(card.offsetLeft,limit));
    cardStep = cards.length > 1 ? cards.at(-1).offsetLeft/(cards.length-1) : 0;
    if (oldStep) {
      // The reader keeps the same leading card, including how far it was already clipped.
      const left = atEnd ? limit : oldLeft/oldStep*cardStep;
      rail.scrollTo({left,behavior:'instant'});
      if (gestureAhead) observePosters(true,true);
    }
    ramp = Math.min(6,limit/4);
    duration = (limit+2*ramp)/speed;
    positions = [0,ramp,limit-ramp,limit];
    boundaries(); syncPlayback();
  }
  function move(sign, edge = false) {
    activate(); stop();
    const left = arrowTarget ?? rail.scrollLeft;
    const target = edge ? (sign > 0 ? limit : 0)
      : sign > 0 ? stops.find(x => x > left+2) : stops.slice().reverse().find(x => x < left-2);
    if (target === undefined || target === left) return;
    wheeling = false;
    arrowTarget = target;
    direction = sign;
    prepareBrowse();
    for (const card of cards) {
      if (card.offsetLeft < target+width && card.offsetLeft+card.offsetWidth > target) mount(card);
    }
    rail.scrollTo({left:target,behavior:motionAllowed() ? 'smooth' : 'instant'});
    // A second key can arrive before the first native scroll event.
    boundaries();
    waitForNativeScroll();
  }
  function activate() {
    if (active) return;
    active = true;
    observePosters(false); measure();
    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(rail);
    else addEventListener('resize',measure);
  }
  function yieldToReader() {
    clearTimeout(scrollIdle);
    wheeling = false; inside = false;
    // 切换页面时，静止的图廊无需读取滚动位置，否则会强制浏览器重排即将离开的页面。
    if (arrowTarget !== null) {
      rail.scrollTo({left:rail.scrollLeft,behavior:'instant'});
      arrowTarget = null;
      boundaries();
    }
    stop();
  }
  function finishNativeScroll() {
    clearTimeout(scrollIdle);
    if (arrowTarget !== null && Math.abs(rail.scrollLeft-arrowTarget) > 1) {
      // A browser focus/scroll-into-view adjustment may interrupt a smooth
      // step before its destination. User input clears the target explicitly.
      rail.scrollTo({left:arrowTarget,behavior:motionAllowed() ? 'smooth' : 'instant'});
      waitForNativeScroll();
      return;
    }
    wheeling = false; arrowTarget = null;
    syncPlayback();
  }
  // Wheel momentum also emits scroll events. Wait until both streams go quiet;
  // this covers a gesture at the boundary where the offset never changes.
  function waitForNativeScroll() {
    clearTimeout(scrollIdle);
    scrollIdle = setTimeout(finishNativeScroll,180);
  }
  rail.addEventListener('pointerenter', event => {
    inside = !event.buttons && (event.pointerType === 'mouse' || event.pointerType === 'pen');
    syncPlayback();
  });
  rail.addEventListener('pointerleave', () => { inside = false; stop(); });
  rail.addEventListener('pointerdown', event => {
    pressed = event.pointerId;
    yieldToReader(); prepareBrowse(event.pointerType === 'touch');
  });
  window.addEventListener('pointerup', event => {
    if (event.pointerId !== pressed) return;
    pressed = null;
    if (event.pointerType === 'touch' || !rail.contains(event.target) || !window.getSelection()?.isCollapsed) return;
    inside = true; syncPlayback();
  });
  rail.addEventListener('pointercancel', () => { pressed = null; yieldToReader(); });
  rail.addEventListener('focusin', event => {
    if (!event.target.matches(':focus-visible')) return;
    yieldToReader();
    // 浏览器会把露出一角的海报视作可见。键盘逐张浏览时只补齐横向被裁掉的部分。
    const card=event.target.closest('.palette-gallery-card');
    if (!card) return;
    activate();
    mount(card);
    const view=rail.getBoundingClientRect(), box=card.getBoundingClientRect();
    const delta=Math.min(0,box.left-view.left)+Math.max(0,box.right-view.right);
    if (Math.abs(delta)>.5) rail.scrollBy({left:delta,behavior:'instant'});
  });
  rail.addEventListener('keydown', event => {
    // Only the library's focusable strip owns these keys. Keep normal document
    // shortcuts and the homepage poster links' activation and Tab behavior.
    if (keyboardRail && event.target === rail && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey &&
        ['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) {
      event.preventDefault();
      inside = false;
      move(event.key === 'ArrowRight' || event.key === 'End' ? 1 : -1,
        event.key === 'Home' || event.key === 'End');
    } else yieldToReader();
  });
  rail.addEventListener('wheel', event => {
    const horizontal = event.deltaX || (event.shiftKey ? event.deltaY : 0);
    if (!horizontal || event.ctrlKey) return;
    stop();
    arrowTarget = null; wheeling = true;
    direction = Math.sign(horizontal);
    prepareBrowse(true); waitForNativeScroll();
  }, {passive:true});
  rail.addEventListener('scroll', () => {
    boundaries();
    if (wheeling || arrowTarget !== null) waitForNativeScroll();
  }, {passive:true});
  rail.addEventListener('scrollend', () => {
    if (arrowTarget !== null && Math.abs(rail.scrollLeft-arrowTarget) <= 1) finishNativeScroll();
  });
  previous.addEventListener('click', () => { if (previous.getAttribute('aria-disabled') !== 'true') move(-1); });
  next.addEventListener('click', () => { if (next.getAttribute('aria-disabled') !== 'true') move(1); });
  const controls = section.querySelector('.palette-gallery-controls');
  controls.addEventListener('pointerenter', prepareBrowse);
  controls.addEventListener('focusin', prepareBrowse);
  reduced.addEventListener('change', syncPlayback);
  hover.addEventListener('change', syncPlayback);
  document.addEventListener('visibilitychange', syncPlayback);
  window.addEventListener('pagehide', yieldToReader);
  new MutationObserver(syncPlayback).observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});
  section.classList.toggle('is-ready',canGlide);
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
  function showFailures() {
    const busy = retryingPosters.size > 0;
    const visible = busy || failedPosters.size > 0;
    if (!visible && document.activeElement === retry) {
      if (!rail.hasAttribute('tabindex')) rail.tabIndex = -1;
      rail.focus({preventScroll:true});
    }
    retry.hidden = !visible;
    retry.setAttribute('aria-disabled',String(busy));
    if (visible) retry.textContent = busy ? '正在重载海报…' : '重试 '+failedPosters.size+' 张未加载的海报';
  }
  rail.addEventListener('error', event => {
    if (!(event.target instanceof HTMLImageElement)) return;
    retryingPosters.delete(event.target);
    failedPosters.add(event.target);
    showFailures();
  },true);
  rail.addEventListener('load', event => {
    if (retryingPosters.delete(event.target) || failedPosters.delete(event.target)) showFailures();
  },true);
  function retryPosters() {
    if (retryingPosters.size || !failedPosters.size) return;
    for (const image of failedPosters) {
      // Reassign the responsive source set to restart the failed image request
      // at the current screen density without replacing the animated image.
      retryingPosters.add(image);
      image.srcset = image.srcset;
    }
    failedPosters.clear();
    showFailures();
  }
  retry.addEventListener('click',retryPosters);
  window.addEventListener('online',retryPosters);
})();

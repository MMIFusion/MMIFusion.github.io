(() => {
  'use strict';
  const section = document.querySelector('#palette-showcase');
  if (!section) return;
  const rail = section.querySelector('.palette-gallery-track');
  const cards = Array.from(rail.children);
  const pending = cards.map(card => card.querySelector('template'));
  const previous = section.querySelector('[data-gallery-prev]');
  const next = section.querySelector('[data-gallery-next]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hover = matchMedia('(any-hover: hover)');
  const motionAllowed = () => !reduced.matches && document.documentElement.dataset.motion !== 'off';
  let step = 0, limit = 0, width = 0, cardWidth = 0, direction = 1;
  let frame = 0, lastTime = 0, position = 0, inside = false;

  function mountPosters(start, end) {
    for (let i = start; i < end; i++) {
      if (!pending[i]) continue;
      pending[i].replaceWith(pending[i].content);
      pending[i] = null;
    }
  }
  function draw() {
    const left = rail.scrollLeft;
    previous.disabled = left <= 1;
    next.disabled = left >= limit - 1;
    if (!step) return;
    const first = Math.max(0, Math.floor(left / step));
    const end = Math.min(cards.length, Math.ceil((left + width) / step));
    mountPosters(Math.max(0, first - 1), Math.min(cards.length, end + 1));
    if (!motionAllowed()) return;
    for (let i = first; i < end; i++) {
      const center = i * step + cardWidth / 2;
      const distance = (center - left - width / 2) / (width / 2);
      cards[i].style.setProperty('--yaw', (-9 * distance).toFixed(2) + 'deg');
      cards[i].style.setProperty('--roll', (2.4 * distance).toFixed(2) + 'deg');
    }
  }
  function measure() {
    width = rail.clientWidth;
    cardWidth = cards[0].getBoundingClientRect().width;
    step = cards.length > 1 ? cards[1].getBoundingClientRect().left - cards[0].getBoundingClientRect().left : 0;
    limit = rail.scrollWidth - width;
    position = rail.scrollLeft;
    draw();
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
  }
  function advance(time) {
    if (lastTime) {
      position += direction * Math.min(time - lastTime, 50) * .072;
      position = Math.max(0, Math.min(position, limit));
      rail.scrollLeft = position;
      if (position === limit) direction = -1;
      if (position === 0) direction = 1;
    }
    lastTime = time;
    frame = requestAnimationFrame(advance);
  }
  function playIfHovered() {
    stop();
    if (!inside || !motionAllowed() || !hover.matches || !limit || document.hidden) return;
    position = rail.scrollLeft;
    // A pointer returning from the buttons takes over an in-progress manual scroll.
    rail.scrollTo({left: position, behavior: 'instant'});
    frame = requestAnimationFrame(advance);
  }
  function move(sign) {
    stop();
    const current = rail.scrollLeft;
    const targets = cards.map(card => Math.min(card.offsetLeft, limit));
    const target = sign > 0 ? targets.find(n => n > current + 2) : targets.reverse().find(n => n < current - 2);
    if (target !== undefined) rail.scrollTo({left: target, behavior: motionAllowed() ? 'smooth' : 'instant'});
  }

  rail.addEventListener('pointerenter', event => {
    inside = event.pointerType === 'mouse' || event.pointerType === 'pen';
    playIfHovered();
  });
  rail.addEventListener('pointerleave', () => { inside = false; stop(); });
  rail.addEventListener('pointerdown', stop);
  rail.addEventListener('keydown', stop);
  rail.addEventListener('wheel', stop, {passive: true});
  rail.addEventListener('scroll', draw, {passive: true});
  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  reduced.addEventListener('change', playIfHovered);
  hover.addEventListener('change', playIfHovered);
  document.addEventListener('visibilitychange', playIfHovered);
  new MutationObserver(playIfHovered).observe(document.documentElement, {attributes: true, attributeFilter: ['data-motion']});
  function activate() {
    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(rail);
    else window.addEventListener('resize', measure);
    measure();
    if (inside) playIfHovered();
  }
  // Native lazy loading alone can fetch horizontal neighbors while the entire
  // gallery is below the fold. Fill its current window shortly before arrival.
  section.classList.add('is-ready');
  section.querySelector('.palette-gallery-controls').hidden = false;
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        activate();
      }
    }, {rootMargin: '320px 0px'});
    observer.observe(rail);
  } else {
    activate();
  }
  window.addEventListener('beforeprint', () => mountPosters(0, cards.length), {once: true});
})();

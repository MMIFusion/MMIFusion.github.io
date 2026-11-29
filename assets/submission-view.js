/* Optional view controls for the two independently scrollable manuscript panes. */
(() => {
  'use strict';

  function init(studio) {
    if (!studio) return;
    const find = selector => studio.querySelector(selector);
    const source = find('#sub-source'), preview = find('#sub-preview');
    const syncButton = find('#sub-sync-scroll'), expandButton = find('#sub-expand-editor');
    const restoreButton = find('#sub-restore-preview');
    if (!source || !preview || !syncButton || !expandButton || !restoreButton) return;

    const mobile = matchMedia('(max-width: 760px)');
    const printing = matchMedia('print');
    const range = node => Math.max(0, node.scrollHeight - node.clientHeight);
    const fraction = node => Math.max(0, Math.min(1, node.scrollTop / (range(node) || 1)));
    const splitView = () => !expanded && !mobile.matches && !printing.matches && source.clientHeight > 0 && preview.clientHeight > 0;
    const dimensions = node => [node.clientWidth,node.clientHeight,node.scrollHeight].join('/');
    const measured = new Map([[source,dimensions(source)],[preview,dimensions(preview)]]);
    const written = new Map();
    let linked = false, expanded = false, leader = source, position = 0;
    let storedPreview = 0, resizedFrame = 0, observedArticle;

    // Native scroll events from writing the follower must never take ownership
    // or bounce back to the reader. A different position is a new reader scroll.
    function scrollToFraction(node, progress) {
      if (!node.clientHeight) return;
      const top = progress * range(node);
      if (Math.abs(node.scrollTop - top) > 0.5) node.scrollTop = top;
      written.set(node, node.scrollTop);
      measured.set(node, dimensions(node));
    }
    function follow() {
      if (!linked || !splitView()) return;
      scrollToFraction(leader === source ? preview : source, position);
    }
    function scrolled(node) {
      const now = dimensions(node), changedLayout = measured.get(node) !== now;
      measured.set(node, now);
      const expected = written.get(node);
      written.delete(node);
      if (expected !== undefined && Math.abs(node.scrollTop - expected) <= 1) return;
      if (!node.clientHeight || printing.matches || !range(node)) return;
      // Browsers may clamp the old pixel offset before ResizeObserver runs,
      // especially on rotation. That scroll is not a new reading position.
      if (changedLayout && linked && splitView()) {reflow();return;}
      leader = node;
      position = fraction(node);
      follow();
    }
    function controls() {
      syncButton.disabled = expanded || mobile.matches;
      syncButton.setAttribute('aria-pressed', String(linked));
      expandButton.setAttribute('aria-expanded', String(!expanded));
      restoreButton.setAttribute('aria-expanded', String(!expanded));
      restoreButton.hidden = !expanded;
    }
    syncButton.addEventListener('click', () => {
      if (!splitView()) return;
      linked = !linked;
      position = fraction(leader);
      follow();
      controls();
    });
    for (const panel of [source, preview]) {
      panel.addEventListener('scroll', () => scrolled(panel), {passive:true});
    }
    source.addEventListener('input', () => {
      if (splitView()) {leader = source; position = fraction(source); follow();}
    });

    function expand() {
      if (!splitView()) return;
      const editorPosition = fraction(source);
      storedPreview = fraction(preview);
      expanded = true;
      studio.dataset.editorExpanded = 'true';
      controls();
      source.focus({preventScroll:true});
      scrollToFraction(source, editorPosition);
    }
    function restore() {
      if (!expanded) return;
      const editorPosition = fraction(source);
      expanded = false;
      delete studio.dataset.editorExpanded;
      controls();
      if (mobile.matches) {
        // Use the existing mobile tab controller when a widened editor rotates.
        find('[data-editor-pane="edit"]')?.click();
        return;
      }
      expandButton.focus({preventScroll:true});
      scrollToFraction(source, editorPosition);
      scrollToFraction(preview, linked ? editorPosition : storedPreview);
      leader = source;
      position = editorPosition;
    }
    expandButton.addEventListener('click', expand);
    restoreButton.addEventListener('click', restore);

    // A rerender replaces the preview article. Its images may resize afterwards;
    // preserve the last reading position even when the browser clamps scrollTop.
    function reflow() {
      if (!linked || !splitView()) {
        measured.set(source, dimensions(source)); measured.set(preview, dimensions(preview));
        return;
      }
      if (resizedFrame) return;
      resizedFrame = requestAnimationFrame(() => {
        resizedFrame = 0;
        if (!linked || !splitView()) return;
        scrollToFraction(leader, position);
        follow();
      });
    }
    const resize = new ResizeObserver(reflow);
    resize.observe(source); resize.observe(preview);
    function watchArticle() {
      if (observedArticle) resize.unobserve(observedArticle);
      observedArticle = preview.firstElementChild;
      if (observedArticle) resize.observe(observedArticle);
      reflow();
    }
    const content = new MutationObserver(watchArticle);
    content.observe(preview, {childList:true});
    watchArticle();
    mobile.addEventListener('change', () => {
      if (expanded && mobile.matches) restore();
      controls();
      reflow();
    });
    controls();
  }
  window.SubmissionView = {init};
})();

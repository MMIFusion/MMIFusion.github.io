/* Manuscript workspace layout and scroll controls. */
(() => {
  'use strict';

  function init(studio) {
    if (!studio) return;
    const find = selector => studio.querySelector(selector);
    const source = find('#sub-source'), preview = find('#sub-preview');
    const selector = find('#sub-scroll-mode'), expandButton = find('#sub-expand-editor');
    const restoreButton = find('#sub-restore-preview');
    if (!source || !preview || !selector || !expandButton || !restoreButton) return;

    const mobile = matchMedia('(max-width: 760px)'), printing = matchMedia('print');
    let preference = 'page', mode = 'page', expanded = false;
    let frame = 0, observedArticle, observedTextWidth = -1, measuredText, measuredHeight = 0;
    let leader = source;
    const positions = new Map([[source,0],[preview,0]]), written = new Map(), geometry = new Map();
    const range = node => Math.max(0,node.scrollHeight-node.clientHeight);
    const fraction = node => Math.max(0,Math.min(1,node.scrollTop/(range(node)||1)));
    const dimensions = node => [node.clientWidth,node.clientHeight,node.scrollHeight].join('/');

    // An out-of-flow native textarea uses exactly the same wrapping, padding and
    // font as the editor. Measuring it never collapses or scrolls the live field,
    // even while a selection, an IME composition or the on-screen keyboard is active.
    const mirror = document.createElement('textarea');
    mirror.className = 'sub-writing-surface sub-source-measure';
    mirror.tabIndex = -1; mirror.readOnly = true; mirror.inert = true;
    mirror.wrap = source.wrap; mirror.setAttribute('aria-hidden','true');
    source.after(mirror);
    function sizeSource() {
      if (!source.clientWidth || printing.matches) return;
      if (measuredText !== source.value) {mirror.value = source.value; measuredText = source.value;}
      const height = Math.ceil(mirror.scrollHeight)+2;
      if (height !== measuredHeight) {
        measuredHeight = height;
        source.style.setProperty('--sub-source-height',height+'px');
      }
    }
    function writePosition(node, value) {
      if (!node.clientHeight) return;
      const top = value*range(node);
      if (Math.abs(node.scrollTop-top)>0.5) node.scrollTop=top;
      written.set(node,node.scrollTop);geometry.set(node,dimensions(node));positions.set(node,value);
    }
    function follow() {
      writePosition(leader===source?preview:source,positions.get(leader));
    }
    function updateLayout() {
      frame = 0;
      if (printing.matches) return;
      if (mode==='page') sizeSource();
      else if (mode==='linked') {writePosition(leader,positions.get(leader));follow();}
    }
    function schedule() {if (!frame) frame=requestAnimationFrame(updateLayout);}
    function scrolled(node) {
      // Page mode has only document scrolling and does no per-scroll layout work.
      if (mode==='page' || printing.matches || !node.clientHeight) return;
      const now=dimensions(node), changed=geometry.get(node)!==now;
      geometry.set(node,now);
      const expected=written.get(node); written.delete(node);
      if ((expected!==undefined && Math.abs(node.scrollTop-expected)<=1) || !range(node)) return;
      // A browser may clamp its old pixel offset before a resize notification.
      if (changed && mode==='linked') {schedule();return;}
      leader=node;positions.set(node,fraction(node));
      if (mode==='linked') follow();
    }
    for (const panel of [source,preview]) panel.addEventListener('scroll',()=>scrolled(panel),{passive:true});
    source.addEventListener('input',()=>{
      if (mode==='page') schedule();
      else {leader=source;positions.set(source,fraction(source));if(mode==='linked')follow();}
    });

    function applyMode() {
      const single=mobile.matches||expanded;
      const next=single?'page':preference;
      selector.disabled=single;selector.value=next;
      expandButton.setAttribute('aria-expanded',String(!expanded));
      restoreButton.setAttribute('aria-expanded',String(!expanded));restoreButton.hidden=!expanded;
      const changed=mode!==next;
      mode=next;studio.dataset.scrollMode=next;
      if (mode==='page') {schedule();return;}
      if (!changed) return;
      if (mode==='linked') {writePosition(leader,positions.get(leader));follow();}
      else for(const panel of [source,preview]) writePosition(panel,positions.get(panel));
    }
    selector.addEventListener('change',()=>{preference=selector.value;applyMode();});
    expandButton.addEventListener('click',()=>{
      if (mobile.matches||expanded) return;
      expanded=true;studio.dataset.editorExpanded='true';applyMode();
      source.focus({preventScroll:true});
    });
    function restore() {
      if (!expanded) return;
      expanded=false;delete studio.dataset.editorExpanded;
      if (mobile.matches) find('[data-editor-pane="edit"]')?.click();
      applyMode();
      if (!mobile.matches) expandButton.focus({preventScroll:true});
    }
    restoreButton.addEventListener('click',restore);
    function refreshViewport() {
      if (printing.matches) return;
      if (expanded && mobile.matches) restore();else applyMode();
      schedule();
    }
    mobile.addEventListener('change',refreshViewport);
    printing.addEventListener('change',refreshViewport);

    // CSS Grid immediately follows the preview article's intrinsic height in
    // page mode. Recompute source wrapping only for width, text or font changes.
    const resize = new ResizeObserver(entries=>{
      if (mode==='linked') {schedule();return;}
      const field=entries.find(entry=>entry.target===source);
      if (mode==='page' && field && field.contentRect.width!==observedTextWidth) {
        observedTextWidth=field.contentRect.width;schedule();
      }
    });
    resize.observe(source);resize.observe(preview);
    function watchArticle() {
      if (preview.firstElementChild!==observedArticle) {
        if (observedArticle) resize.unobserve(observedArticle);
        observedArticle=preview.firstElementChild;
        if (observedArticle) resize.observe(observedArticle);
      }
      // File import, restore, insert commands and format switching can set the
      // value without an input event; all of them notify the preview renderer.
      schedule();
    }
    new MutationObserver(watchArticle).observe(preview,{childList:true,attributes:true,attributeFilter:['aria-busy']});
    document.fonts?.addEventListener('loadingdone',schedule);
    watchArticle();applyMode();
  }
  window.SubmissionView={init};
})();

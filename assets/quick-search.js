/* A native link remains usable while the search code is still on its way. */
(() => {
  const trigger=document.querySelector('.quick-open'), dialog=document.getElementById('quick-search');
  if (!trigger || !dialog?.showModal) return;
  const input=dialog.querySelector('input'), list=dialog.querySelector('.quick-results');
  const paths=dialog.querySelector('.quick-start'), state=dialog.querySelector('.quick-state');
  const all=dialog.querySelector('[data-quick-all]'), retry=dialog.querySelector('[data-quick-retry]');
  const script=new URL(dialog.dataset.searchSrc,document.baseURI);
  let generation=0, composing=false, loading=false, openedFromFooter=false;

  // Mobile keyboards can cover a dialog without changing CSS viewport units.
  // Keep the search field and the end of the list inside the visible area,
  // without resizing the page behind it or trying to counteract pinch zoom.
  const view=window.visualViewport;
  function fitKeyboard(){
    const compact=dialog.open && Math.abs(view.scale-1)<.02 && innerHeight-view.height>80;
    dialog.classList.toggle('quick-keyboard',compact);
    if (compact){
      dialog.style.setProperty('--quick-height',Math.floor(view.height)+'px');
      dialog.style.setProperty('--quick-top',Math.max(0,Math.round(view.offsetTop))+'px');
    }
  }
  const update=async()=>{
    const key=++generation, term=input.value.trim();
    const destination=new URL(trigger.href);
    if (term) destination.searchParams.set('q',term);
    all.href=destination.href;
    all.textContent=term?'查看全部结果 →':'进入学术资源 →';
    paths.hidden=Boolean(term);list.replaceChildren();retry.hidden=true;loading=Boolean(term);
    state.textContent='';
    if (!term) return;
    const pending=setTimeout(()=>{if (key===generation) state.textContent='正在加载检索目录…';},160);
    try {
      // Only the public index is requested. A partial query is never sent to a search service.
      const api=await import(script.href).catch(error=>{
        script.searchParams.set('retry',String(key));throw error;
      });
      if (key!==generation) return;
      await api.loadIndex();
      if (key!==generation || !dialog.open) return;
      const hits=api.findResources(term);
      state.textContent=hits.length ? '找到 '+hits.length+' 项'+(hits.length>8?'，显示前 8 项':'') :
        '没有匹配结果。试试简称或更短的关键词。';
      list.replaceChildren(...hits.slice(0,8).map(item=>{
        const li=document.createElement('li');
        li.append(api.resultLink(item));return li;
      }));
      dialog.querySelector('.quick-body').scrollTop=0;
    } catch {
      if (key!==generation) return;
      state.textContent='检索暂时不可用，请重试或进入学术资源。';
      paths.hidden=false;retry.hidden=false;
    } finally {if (key===generation) loading=false;clearTimeout(pending);}
  };
  function show(fromFooter=false) {
    if (document.querySelector('dialog[open]')) return;
    openedFromFooter=fromFooter;
    const menu=document.querySelector('.menu-toggle[aria-expanded=true]');
    if (menu) menu.click();
    dialog.showModal();
    if(view){
      view.addEventListener('resize',fitKeyboard);
      view.addEventListener('scroll',fitKeyboard);
      fitKeyboard();
    }
    input.focus({preventScroll:true});input.select();
    update();
  }
  trigger.setAttribute('aria-haspopup','dialog');
  trigger.setAttribute('aria-controls',dialog.id);
  trigger.setAttribute('aria-keyshortcuts','Control+k Meta+k');
  if (/Mac|iPhone|iPad/.test(navigator.platform)) trigger.querySelector('kbd').textContent='⌘ K';
  trigger.addEventListener('click',event=>{
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();show(true);
  });
  document.addEventListener('keydown',event=>{
    if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey || event.shiftKey ||
        !event.key || event.key.toLowerCase()!=='k' || !(event.metaKey || event.ctrlKey) ||
        event.target.isContentEditable || event.target.closest?.('input,textarea,select,dialog')) return;
    event.preventDefault();show();
  });
  dialog.addEventListener('keydown',event=>{
    if (event.isComposing || composing || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (event.key==='Escape') {event.preventDefault();dialog.close();return;}
    if (event.key==='Enter' && event.target===input && input.value.trim()) {
      event.preventDefault();
      // A cold fetch must not send the reader away from an open draft/lab.
      // Only an already displayed result can be opened with Enter.
      if (loading) state.textContent='正在检索，结果显示后可按回车打开首项。';
      else if (paths.hidden) list.querySelector('a')?.click();
      return;
    }
    if (event.key!=='ArrowUp' && event.key!=='ArrowDown') return;
    const links=[...dialog.querySelectorAll('.quick-body a')].filter(a=>a.getClientRects().length);
    if (event.target!==input && !links.includes(event.target)) return;
    event.preventDefault();
    const i=links.indexOf(event.target), step=event.key==='ArrowUp'?-1:1;
    const next=i<0 && step<0 ? links.length-1 : i+step;
    (links[next] || input).focus();
  });
  input.addEventListener('compositionstart',()=>{composing=true;});
  input.addEventListener('compositionend',()=>{composing=false;update();});
  input.addEventListener('input',event=>{if (!event.isComposing && !composing) update();});
  retry.addEventListener('click',()=>{input.focus();update();});
  dialog.querySelector('.quick-close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',event=>{
    if (event.target===dialog) {
      const b=dialog.getBoundingClientRect();
      if (event.clientX<b.left || event.clientX>b.right || event.clientY<b.top || event.clientY>b.bottom) dialog.close();
    }
    const link=event.target.closest('a');
    if (link && !link.target && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      // Formula lookups must not reload a lab containing a reader's own files.
      if (link.pathname===location.pathname && link.hash && !link.search && link!==all) link.search=location.search;
      dialog.close();
    }
  });
  dialog.addEventListener('close',()=>{
    if (dialog.open) return;
    view?.removeEventListener('resize',fitKeyboard);
    view?.removeEventListener('scroll',fitKeyboard);
    dialog.classList.remove('quick-keyboard');
    ++generation;loading=composing=false;
    // A keyboard search from mid-article should never move tab focus to the footer.
    if (openedFromFooter && document.activeElement===document.body) trigger.focus({preventScroll:true});
  });
  addEventListener('pagehide',()=>{if (dialog.open) dialog.close();});
})();

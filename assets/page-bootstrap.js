// This source is inlined and authorized by its build-time digest.
(() => {
  const root=document.documentElement;
  root.classList.replace('no-js','js');
  let saved;
  try {saved=localStorage.getItem('mmifusion-motion');} catch {}
  root.dataset.motion=saved==='on' || (saved!=='off' && !matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'on' : 'off';

  // The header can already be painted while the shared bundle is in flight.
  // The button's own state also works if its following nav is still being parsed.
  const openMenu=()=>document.querySelector('.menu-toggle[aria-expanded="true"]');
  function setMenu(button,open){
    button.setAttribute('aria-expanded',String(open));
    button.setAttribute('aria-label',open?'关闭导航':'打开导航');
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest?.('.menu-toggle');
    if(button)setMenu(button,button.getAttribute('aria-expanded')!=='true');
  });
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    const button=openMenu();
    if(button){setMenu(button,false);button.focus({preventScroll:true});}
  });
  document.addEventListener('pointerdown',event=>{
    if(event.target.closest?.('.site-header'))return;
    const button=openMenu();if(button)setMenu(button,false);
  });
  // The back/forward cache restores the same DOM, including an open menu.
  // Close it before freezing so the returning page shows the reader's content.
  let restoreMenuFocus=false;
  addEventListener('pagehide',()=>{
    const button=openMenu();
    restoreMenuFocus=Boolean(button && (document.activeElement===document.body ||
      document.getElementById('primary-nav')?.contains(document.activeElement)));
    if(button)setMenu(button,false);
  });
  addEventListener('pageshow',event=>{
    if(event.persisted && restoreMenuFocus)requestAnimationFrame(()=>{
      const button=document.querySelector('.menu-toggle'),focus=document.activeElement;
      if(button?.getClientRects().length && !openMenu() &&
         (focus===document.body || document.getElementById('primary-nav')?.contains(focus)))
        button.focus({preventScroll:true});
    });
    restoreMenuFocus=false;
  });

  // Network errors can arrive before the gallery markup has been parsed.
  document.addEventListener('error', event => {
    const tag=event.target;
    if(tag?.tagName!=='SCRIPT')return;
    const fallback=tag.dataset.fallback;
    if(fallback==='site'){root.classList.replace('js','no-js');return;}
    if(fallback!=='gallery' && fallback!=='palettes')return;
    const restore=()=>{
      if(fallback==='gallery'){
        document.querySelectorAll('.palette-gallery-stage template').forEach(t=>t.replaceWith(t.content));return;
      }
      for(const section of document.querySelectorAll('[data-palette-library]')){
        section.querySelector('[data-palette-controls]').hidden=true;
        for(const archive of section.querySelectorAll('noscript')){
          const content=document.createElement('template');
          content.innerHTML=archive.textContent;
          archive.replaceWith(content.content);
        }
      }
      let id;
      try {id=decodeURIComponent(location.hash.slice(1));} catch {return;}
      const target=document.getElementById(id);
      if(target?.matches('[data-palette-card]') && !window.scrollY)target.scrollIntoView({behavior:'instant'});
    };
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',restore,{once:true});
    else restore();
  },true);
})();

// This source is inlined and authorized by its build-time digest.
(() => {
  const root=document.documentElement;
  root.classList.replace('no-js','js');
  let saved;
  try {saved=localStorage.getItem('mmifusion-motion');} catch {}
  root.dataset.motion=saved==='on' || (saved!=='off' && !matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'on' : 'off';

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

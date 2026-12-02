// Install while parsing so an interaction during a slow draft load also wins.
(() => {
  'use strict';
  if(location.hash!=='#sub-deliver' ||
      performance.getEntriesByType('navigation')[0]?.type==='back_forward')return;

  const studio=document.currentScript.parentElement;
  const scope=new AbortController(), signal=scope.signal;
  const cancel=()=>scope.abort();
  for(const type of ['wheel','touchstart','pointerdown','keydown','input','hashchange','pagehide']){
    window.addEventListener(type,cancel,{capture:true,passive:true,signal});
  }

  studio.addEventListener('submission-opened',async()=>{
    // Native history restoration can happen at load. CodeMirror and the preview
    // then align asynchronously over up to three frames, including font changes.
    if(document.readyState!=='complete')await new Promise(resolve=>{
      window.addEventListener('load',resolve,{once:true,signal});
      signal.addEventListener('abort',resolve,{once:true});
    });
    if(signal.aborted)return;
    await document.fonts?.ready;
    const target=document.getElementById('sub-deliver');
    let previous,stable=0;
    for(let frame=0;frame<32 && !signal.aborted && stable<4;frame++){
      await new Promise(requestAnimationFrame);
      const top=target.getBoundingClientRect().top+window.scrollY;
      stable=Math.abs(previous-top)<0.5?stable+1:0;
      previous=top;
    }
    if(signal.aborted)return;
    if(location.hash==='#sub-deliver'){
      const heading=document.getElementById('sub-deliver-heading').getBoundingClientRect();
      const nav=document.querySelector('.resource-nav-shell').getBoundingClientRect();
      if(heading.top<nav.bottom-1 || heading.bottom>window.innerHeight){
        target.scrollIntoView({block:'start',behavior:'instant'});
      }
    }
    cancel();
  },{once:true,signal});
})();

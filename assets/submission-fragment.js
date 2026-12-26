// Install while parsing so an interaction during a slow draft load also wins.
(() => {
  'use strict';
  const studio=document.currentScript.parentElement;
  // 所有 defer 脚本在此时已经执行或加载失败。草稿可能仍在读取，不能按耗时判断。
  document.addEventListener('DOMContentLoaded',()=>{
    if(window.SubmissionSource && window.SubmissionRender)return;
    const notice=document.createElement('p');
    notice.className='sub-notice';
    notice.textContent='投稿编辑器未能加载，请刷新页面重试。也可以通过下方微信联系编辑。';
    studio.querySelector('.sub-workbench').replaceWith(notice);
    studio.querySelectorAll('.sub-delivery .sub-package-step').forEach(el=>el.hidden=true);
    studio.removeAttribute('data-opening');
  },{once:true});
  if(location.hash!=='#sub-deliver' ||
      performance.getEntriesByType('navigation')[0]?.type==='back_forward')return;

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

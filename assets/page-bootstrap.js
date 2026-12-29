// This source is inlined and authorized by its build-time digest.
(() => {
  const root=document.documentElement;
  root.classList.replace('no-js','js');
  root.dataset.motion=matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on';

  // 慢网下表单会先于脚本显示。只标记读者已经改过的筛选项，未操作的仍按链接恢复。
  const markEdit=event=>{
    const field=event.target;
    if(field.matches?.('#metric-example,#metric-fusion-method,[data-metric-file]')){
      const lab=field.closest('#metric-lab');
      if(lab && !lab.dataset.mode){
        field.setAttribute('data-early-edit','');
        lab.dataset.lastInput=field.id;
      }
    }
    if(field.closest?.('.collection-controls,.directory-toolbar,.palette-toolbar,#calendar-upcoming'))
      field.setAttribute('data-early-edit','');
  };
  document.addEventListener('input',markEdit);
  document.addEventListener('DOMContentLoaded',()=>document.removeEventListener('input',markEdit),{once:true});

  // 页面结构就绪后即可切换栏目，慢网下不用等待共用脚本。
  document.addEventListener('readystatechange',()=>{
    const nav=document.querySelector('.resource-nav'),indicator=nav?.querySelector('.resource-indicator');
    if (!indicator || !root.classList.contains('js')) return;
    const links = [...nav.querySelectorAll('.resource-item')];
    const steps = [...nav.parentElement.querySelectorAll('.column-step')];
    const active = links.find(a => a.hasAttribute('aria-current')) || null;
    let displayed = active;
    const selected = () => nav.querySelector('.resource-item:focus') || active;
    // Only move the rail. A click or swipe must never scroll the document.
    let destination = null;
    const syncSteps = () => {
      const x=nav.scrollLeft, end=nav.scrollWidth-nav.clientWidth;
      if(destination!==null && Math.abs(x-destination)<1.5) destination=null;
      for (const btn of steps) {
        const disabled=btn.dataset.step==='1' ? x>=end-1 : x<=1;
        if((btn.getAttribute('aria-disabled')==='true')!==disabled)
          btn.setAttribute('aria-disabled', String(disabled));
      }
    };
    const release = () => {destination=null;};
    for(const name of ['pointerdown','wheel','keydown','scrollend'])
      nav.addEventListener(name,release,{passive:true});
    steps.forEach(btn=>btn.addEventListener('click',()=>{
      const width=nav.clientWidth, end=nav.scrollWidth-width;
      const from=destination ?? nav.scrollLeft;
      destination=Math.max(0,Math.min(end,from+Number(btn.dataset.step)*(width+2)));
      nav.scrollTo({left:destination,behavior:root.dataset.motion==='off'?'instant':'smooth'});
      syncSteps();
    }));
    const center = link => {
      if (link && nav.scrollWidth > nav.clientWidth)
        nav.scrollTo({left:link.offsetLeft - (nav.clientWidth-link.offsetWidth)/2, behavior:'instant'});
    };
    let lastWidth = 0, followSelection = true;
    const rememberPosition = () => {
      syncSteps();
      const link = selected();
      if (link && nav.clientWidth === lastWidth) {
        followSelection = link.offsetLeft + link.offsetWidth > nav.scrollLeft + 1 &&
          link.offsetLeft < nav.scrollLeft + nav.clientWidth - 1;
      }
    };
    nav.addEventListener('scroll', rememberPosition, {passive:true});
    const move = target => {
      const width=target?.offsetWidth, left=target?.offsetLeft;
      displayed = target;
      links.forEach(a => a.classList.toggle('indicator-selected',a === target));
      indicator.style.opacity = target ? '1' : '0';
      if (!target) return;
      indicator.style.width = `${width}px`;
      indicator.style.transform = `translateX(${left}px)`;
    };
    links.forEach(link => {
      link.addEventListener('pointerenter', () => move(link));
      link.addEventListener('focus', () => {followSelection = true;move(link);});
    });
    nav.addEventListener('pointerleave', () => move(selected()));
    nav.addEventListener('focusout', event => {if (!nav.contains(event.relatedTarget)) {move(active);rememberPosition();}});
    // 首次布局时只定位栏目栏，字体到齐后更新高亮位置。
    const measure = () => {
      const width=nav.clientWidth;
      release();
      if (!lastWidth) {
        if (!nav.scrollLeft) center(selected());
        lastWidth=width;
        document.fonts.ready.then(() => {
          syncSteps();
          move(displayed);
        });
        requestAnimationFrame(() => nav.classList.add('indicator-ready'));
      } else if (width !== lastWidth) {
        lastWidth = width;
        const link = selected();
        if (followSelection && link && (link.offsetLeft < nav.scrollLeft - 1 ||
          link.offsetLeft + link.offsetWidth > nav.scrollLeft + lastWidth + 1)) center(link);
      }
      syncSteps();
      move(displayed);
    };
    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(nav);
    else {requestAnimationFrame(measure);addEventListener('resize',measure);}
  },{once:true});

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
    if(fallback==='catalog'){root.classList.add('catalog-static');return;}
    if(fallback!=='gallery' && fallback!=='palettes' && fallback!=='metrics')return;
    const restore=()=>{
      if(fallback==='metrics'){
        const lab=document.getElementById('metric-lab');
        if(!lab)return;
        lab.querySelector('.measure-content').hidden=true;
        lab.querySelector('.measure-head p:last-child').textContent='评估工具加载失败，请刷新页面重试。下方仍可查阅指标公式与计算说明。';
        return;
      }
      if(fallback==='gallery'){
        document.querySelectorAll('.palette-gallery-stage template').forEach(t=>t.replaceWith(t.content));return;
      }
      const studio=document.querySelector('[data-palette-studio]');
      if(studio)studio.hidden=true;
      for(const section of document.querySelectorAll('[data-palette-library]')){
        section.querySelector('[data-palette-controls]').hidden=true;
        if(!window.MMIFusionUI){
          for(const button of section.querySelectorAll('.swatches button'))button.disabled=true;
        }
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

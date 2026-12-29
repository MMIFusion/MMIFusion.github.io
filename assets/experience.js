/* Original motion and reading UI. Content remains available without JavaScript. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const root = document.documentElement, reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let motion;
  const running = new Set();
  function syncMotion() {
    motion = !reduced.matches;
    root.dataset.motion = motion ? 'on' : 'off';
    if (!motion) {
      running.forEach(animation => animation.finish()); running.clear();
      $('.fusion-core')?.style.removeProperty('--scene-x'); $('.fusion-core')?.style.removeProperty('--scene-y');
    }
  }
  syncMotion();
  reduced.addEventListener('change',syncMotion);
  addEventListener('pageshow',event=>{if(event.persisted)syncMotion();});

  const scenes = {
    vision:['红外',['热辐射','目标线索'],'可见光',['纹理','颜色信息'],'互补信息，融合表达'],
    perception:['图像',['场景','语义信息'],'三维',['几何','空间结构'],'跨越模态，理解场景'],
    research:['论文',['方法','研究问题'],'实验',['数据','评估证据'],'连接知识，探索新可能']
  };
  const scene = $('.fusion-scene');
  if (scene) {
    const buttons = [...scene.querySelectorAll('[data-signal-mode]')];
    const fields = ['left','left-note','right','right-note','result'].map(key => scene.querySelector('[data-scene-'+key+']'));
    function select(button) {
      const name = button.dataset.signalMode;
      if (name === scene.dataset.mode) return;
      scene.dataset.mode = name;
      scenes[name].forEach((value,index) => {
        const field=fields[index];
        if (Array.isArray(value) && field.children.length===2) {
          value.forEach((term,i) => {field.children[i].textContent=term;});
        } else field.textContent=Array.isArray(value) ? value.join(' · ') : value;
      });
      buttons.forEach(item => item.setAttribute('aria-pressed',String(item === button)));
    }
    buttons.forEach((button,index) => {
      button.addEventListener('click', () => select(button));
      button.addEventListener('keydown', event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const target = {ArrowLeft:(index+buttons.length-1)%buttons.length,ArrowRight:(index+1)%buttons.length,
          Home:0,End:buttons.length-1}[event.key];
        if (!Number.isInteger(target)) return;
        event.preventDefault();buttons[target].focus({preventScroll:true});select(buttons[target]);
      });
    });
    let visible = true;
    const syncVisibility = () => scene.classList.toggle('scene-paused', !visible || document.hidden);
    document.addEventListener('visibilitychange',syncVisibility);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {visible = entry.isIntersecting;syncVisibility();}).observe(scene);
    }
    syncVisibility();
    if (matchMedia('(hover:hover) and (pointer:fine)').matches) {
      const stage = scene.querySelector('.fusion-stage'), core = scene.querySelector('.fusion-core');
      let frame;
      stage.addEventListener('pointermove', event => {
        if (!motion || event.pointerType !== 'mouse') return;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          if (!motion || !visible || document.hidden) return;
          const rect = stage.getBoundingClientRect();
          core.style.setProperty('--scene-y', ((event.clientX - rect.left) / rect.width - .5) * 10 + 'deg');
          core.style.setProperty('--scene-x', ((event.clientY - rect.top) / rect.height - .5) * -8 + 'deg');
        });
      });
      stage.addEventListener('pointerleave', () => {
        cancelAnimationFrame(frame);core.style.removeProperty('--scene-x');core.style.removeProperty('--scene-y');
      });
    }
  }

  // 首屏装饰和时间栏滑出视口后，暂停其余循环动效，回来时从原进度继续。
  if ('IntersectionObserver' in window) {
    const decorationVisibility=new IntersectionObserver(entries=>{
      for(const entry of entries)entry.target.classList.toggle('motion-offscreen',!entry.isIntersecting);
    });
    $$('.fusion-hero,.daily-bar').forEach(node=>decorationVisibility.observe(node));
  }
  const covers = $$('.editorial-cover');
  const touchCovers = matchMedia('(hover:none), (pointer:coarse)');
  if (covers.length && 'IntersectionObserver' in window) {
    const coverVisibility = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        entry.target.classList.toggle('cover-offscreen', !entry.isIntersecting);
        entry.target.classList.toggle('stats-in-view', touchCovers.matches && entry.intersectionRatio >= .55);
      });
    }, {threshold:[0,.55],rootMargin:'-140px 0px 0px 0px'});
    covers.forEach(cover => coverVisibility.observe(cover));
    touchCovers.addEventListener('change', () => {
      covers.forEach(cover => { cover.classList.remove('stats-in-view'); coverVisibility.unobserve(cover); coverVisibility.observe(cover); });
    });
  } else if (touchCovers.matches) {
    covers.forEach(cover => cover.classList.add('stats-in-view'));
  }
  // Both home selectors have native links in their panels. Keep the active
  // panel in the URL so returning from a link or reloading restores it.
  function enableHomeTabs(sectionId, key, duration, offset) {
    const section = document.getElementById(sectionId);
    if (!section) return;
    const attr = 'data-' + key + '-tab';
    const tabs = [...section.querySelectorAll('['+attr+']')];
    const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
    if (!tabs.length || panels.some(panel => !panel)) return;

    function select(index, remember) {
      const button = tabs[index];
      const changed = button.getAttribute('aria-pressed') !== 'true';
      tabs.forEach((tab,i) => {
        tab.setAttribute('aria-pressed', String(i === index));
        panels[i].hidden = i !== index;
      });
      if (!remember) return;
      const url = new URL(location.href);
      if (index === 0) url.searchParams.delete(key);
      else url.searchParams.set(key,button.getAttribute(attr));
      url.hash = sectionId;
      if (url.href !== location.href) history.replaceState(history.state,'',url);
      if (changed && motion && panels[index].animate) {
        const animation = panels[index].animate([{opacity:.3,transform:'translateY('+offset+'px)'},{opacity:1,transform:'translateY(0)'}],{duration,easing:'ease-out'});
        running.add(animation); animation.onfinish = () => running.delete(animation);
      }
    }
    function restore() {
      const fragment = panels.findIndex(panel => '#'+panel.id === location.hash);
      const value = new URLSearchParams(location.search).get(key);
      const fromQuery = tabs.findIndex(tab => tab.getAttribute(attr) === value);
      select(fragment >= 0 ? fragment : Math.max(0,fromQuery),false);
    }
    restore();
    section.classList.add('tabs-ready');
    addEventListener('pageshow',event => {if (event.persisted) restore();});
    addEventListener('popstate',restore);
    addEventListener('hashchange',restore);
    tabs.forEach((button,index) => {
      button.addEventListener('click', () => select(index,true));
      button.addEventListener('keydown', event => {
        let target;
        if (event.key === 'ArrowRight') target = (index+1)%tabs.length;
        if (event.key === 'ArrowLeft') target = (index+tabs.length-1)%tabs.length;
        if (event.key === 'Home') target = 0;
        if (event.key === 'End') target = tabs.length-1;
        if (target === undefined) return;
        event.preventDefault(); tabs[target].focus(); select(target,true);
      });
    });
  }
  enableHomeTabs('reading','reading',280,10);
  enableHomeTabs('popular','rank',350,12);

  // 并排时两张图共用相同的可见区域，避免高矮不同导致色卡先动。
  const pairedArt=matchMedia('(min-width:761px)');
  const sticks=$('.chart-sticks');
  for (const chart of $$('.chart-sticks, .palette-fan')) {
    if (!chart.animate) continue;
    const card=chart.closest('.workbench-card'), fan=chart.classList.contains('palette-fan');
    const parts=[...chart.children];
    let inView = !('IntersectionObserver' in window);
    const pulse = () => {
      if (!motion || !inView || document.hidden || chart.getAnimations({subtree:true}).length) return;
      parts.forEach((part,index) => {
        const tilt=(index-(parts.length-1)/2)*5;
        const animation = part.animate(fan ? [
          {rotate:'0deg',translate:'0 0',easing:'ease-in-out'},
          {rotate:-tilt*.3+'deg',translate:'0 2px',offset:.14,easing:'cubic-bezier(.18,.72,.32,1)'},
          {rotate:tilt+'deg',translate:'0 -9px',offset:.42,easing:'ease-in-out'},
          {rotate:-tilt*.12+'deg',translate:'0 1px',offset:.69,easing:'ease-out'},
          {rotate:tilt*.09+'deg',translate:'0 -2px',offset:.84,easing:'ease-in-out'},
          {rotate:'0deg',translate:'0 0'}
        ] : [
          {scale:'1 1', opacity:.78, easing:'ease-in-out'},
          {scale:'1 .91', offset:.14, easing:'cubic-bezier(.18,.72,.32,1)'},
          {scale:'1 1.22', opacity:1, offset:.42, easing:'ease-in-out'},
          {scale:'1 .96', offset:.69, easing:'ease-out'},
          {scale:'1 1.04', offset:.84, easing:'ease-in-out'},
          {scale:'1 1', opacity:.78}
        ], {duration:600,delay:320*index/Math.max(1,parts.length-1)});
        running.add(animation);
        animation.onfinish = animation.oncancel = () => running.delete(animation);
      });
    };
    if ('IntersectionObserver' in window) {
      // 竖排时跟随色卡中央的色片，短横屏也无需看到整个图框才触发。
      const visibility=new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            inView = false;
            chart.getAnimations({subtree:true}).forEach(animation => animation.cancel());
          } else if (!inView && entry.intersectionRatio >= .8) {
            inView = true;
            pulse();
          }
        }
      }, {threshold:[0,.8],rootMargin:'-140px 0px 0px 0px'});
      const observeArt=()=>{
        visibility.disconnect();
        inView=false;
        visibility.observe(fan && !pairedArt.matches?parts[Math.floor(parts.length/2)]:sticks||chart);
      };
      observeArt();
      if(fan)pairedArt.addEventListener('change',observeArt);
    }
    card.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') pulse();
    });
    card.addEventListener('focus', () => { if (card.matches(':focus-visible')) pulse(); });
  }

  // Native content is never hidden waiting for an animation library or observer.
  if ('IntersectionObserver' in window) {
    const revealed = new WeakSet();
    // 在卡片即将进入屏幕时开始动画。快速滑动或直达链接时，已经露出的正文保持清晰。
    const lead = 24;
    const reveal = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting || entry.target.hidden || revealed.has(entry.target)) return;
        reveal.unobserve(entry.target);
        revealed.add(entry.target);
        const edge = entry.rootBounds ? entry.rootBounds.bottom - lead : innerHeight;
        if (!motion || !entry.target.animate || document.hidden ||
            entry.boundingClientRect.top < edge - lead || entry.target.contains(document.activeElement)) return;
        const animation = entry.target.animate([{opacity:.12,transform:'translateY(24px)'},{opacity:1,transform:'translateY(0)'}],{duration:600,easing:'cubic-bezier(.16,1,.3,1)'});
        running.add(animation); animation.onfinish = animation.oncancel = () => running.delete(animation);
      });
    }, {rootMargin:'0px 0px '+lead+'px 0px'});
    $$('.section-heading,.path-card,.dataset-preview,.dataset-overview,.catalog-card,.dataset-about,.venue-overview,.venue-spotlight,.team-overview,.community-members,.workbench-card,.module,.conference-card,.profile-card,.venue-card:not([hidden]),.opportunity-card,.metric-definition,.download-card,.qr-card').filter(e => !e.closest('dialog')).forEach(e => reveal.observe(e));
    $('[data-directory="venues"]')?.addEventListener('venue-page-change',({detail})=>{
      detail.leaving.forEach(card=>reveal.unobserve(card));
      detail.entering.forEach(card=>{if(!revealed.has(card)) reveal.observe(card);});
    });
  }

  const progressBar = $('.reading-progress>span'), backToTop = $('.back-to-top');
  const returnRing = backToTop?.querySelector('.return-progress');
  let scrollFrame, lastProgress;
  const progress = () => {
    const remaining = document.documentElement.scrollHeight - innerHeight;
    const value = remaining > 0 ? Math.max(0, Math.min(1,scrollY / remaining)) : 0;
    // Keep this inherited property off <html>: updating it there invalidates
    // styles across every card and detail in the document on every scroll frame.
    const showReturn = remaining > 0 && scrollY >= Math.min(650,remaining);
    if (backToTop && backToTop.hidden === showReturn) backToTop.hidden = !showReturn;
    if (value !== lastProgress) {
      progressBar?.style.setProperty('--reading-progress',String(value));
      returnRing?.setAttribute('stroke-dashoffset',String(1-value));
      lastProgress = value;
    }
    scrollFrame = null;
  };
  const scheduleProgress = () => {
    if (!scrollFrame) scrollFrame = requestAnimationFrame(progress);
  };
  addEventListener('scroll', scheduleProgress, {passive:true});
  addEventListener('resize', scheduleProgress);
  if ('ResizeObserver' in window) new ResizeObserver(scheduleProgress).observe(document.body);
  scheduleProgress();
  backToTop?.addEventListener('click', event => {
    const keyboard = event.detail === 0;
    if (keyboard) {
      // Remove the next tab stop synchronously. The scroll frame may arrive
      // after Tab and would hide the button while it has focus again.
      $('.site-header .brand')?.focus({preventScroll:true});
      backToTop.hidden=true;
    }
    scrollTo({top:0,behavior:motion && !keyboard?'smooth':'instant'});
  });
  $$('.resource-nav a').forEach(link => {
    if (new URL(link.href).pathname === location.pathname && !link.hash) link.setAttribute('aria-current','page');
  });
})();

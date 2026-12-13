/* Original motion and reading UI. Content remains available without JavaScript. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const root = document.documentElement, reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let motion = root.dataset.motion !== 'off';
  const motionKey = 'mmifusion-motion';
  let followsSystem = true, localChoice = false;
  const running = new Set();
  const syncMotion = () => {
    root.dataset.motion = motion ? 'on' : 'off';
    const button = $('.motion-toggle');
    button?.setAttribute('aria-pressed', String(!motion));
    button?.setAttribute('aria-label', motion ? '暂停装饰动画' : '开启装饰动画');
    if (button) button.title = button.getAttribute('aria-label');
    if ($('[data-motion-label]')) $('[data-motion-label]').textContent = motion ? '动效开启' : '动效暂停';
    if (!motion) {
      running.forEach(animation => animation.finish()); running.clear();
      $('.fusion-core')?.style.removeProperty('--scene-x'); $('.fusion-core')?.style.removeProperty('--scene-y');
    }
  };
  function restoreMotion() {
    if (localChoice) return; // A storage write failed; keep this tab's choice.
    try {
      const value = localStorage.getItem(motionKey);
      followsSystem = value !== 'on' && value !== 'off';
      motion = followsSystem ? !reduced.matches : value === 'on';
    } catch { if (followsSystem) motion = !reduced.matches; }
    syncMotion();
  }
  restoreMotion();
  addEventListener('storage', event => {
    if (event.key === motionKey || event.key === null) restoreMotion();
  });
  addEventListener('pageshow', event => { if (event.persisted) restoreMotion(); });
  $('.motion-toggle')?.addEventListener('click', () => {
    followsSystem = false;
    motion = !motion;
    try { localStorage.setItem(motionKey, motion ? 'on' : 'off'); localChoice = false; }
    catch { localChoice = true; }
    syncMotion();
  });
  reduced.addEventListener('change', event => {
    if (followsSystem) {
      motion = !event.matches;
      syncMotion();
    }
  });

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

  // Native content is never hidden waiting for an animation library or observer.
  if ('IntersectionObserver' in window) {
    const revealed = new WeakSet();
    const reveal = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting || entry.target.hidden || revealed.has(entry.target)) return;
        reveal.unobserve(entry.target);
        revealed.add(entry.target);
        if (!motion || !entry.target.animate) return;
        const animation = entry.target.animate([{opacity:.12,transform:'translateY(24px)'},{opacity:1,transform:'translateY(0)'}],{duration:600,easing:'cubic-bezier(.16,1,.3,1)'});
        running.add(animation); animation.onfinish = () => running.delete(animation);
      });
    }, {threshold:.08});
    $$('.section-heading,.path-card,.dataset-preview,.dataset-overview,.catalog-card,.dataset-about,.venue-overview,.venue-spotlight,.team-overview,.community-members,.workbench-card,.module,.conference-card,.profile-card,.venue-card:not([hidden]),.opportunity-card,.metric-definition,.download-card,.qr-card').filter(e => !e.closest('dialog')).forEach(e => reveal.observe(e));
    $('[data-directory="venues"]')?.addEventListener('venue-page-change',({detail})=>{
      detail.leaving.forEach(card=>reveal.unobserve(card));
      detail.entering.forEach(card=>{if(!revealed.has(card)) reveal.observe(card);});
    });
  }

  const progressBar = $('.reading-progress>span'), backToTop = $('.back-to-top');
  let scrollFrame, lastProgress;
  const progress = () => {
    const remaining = document.documentElement.scrollHeight - innerHeight;
    const value = remaining > 0 ? String(Math.max(0, Math.min(1,scrollY / remaining))) : '0';
    // Keep this inherited property off <html>: updating it there invalidates
    // styles across every card and detail in the document on every scroll frame.
    if (progressBar && value !== lastProgress) {
      progressBar.style.setProperty('--reading-progress',value);lastProgress = value;
    }
    if (backToTop && backToTop.hidden !== (scrollY < 650)) backToTop.hidden = scrollY < 650;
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

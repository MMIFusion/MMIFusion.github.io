/* Live navigation, real PV integration, source-based rankings and playful rituals. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const root = document.documentElement, Core = window.MMIFusionCommunity;
  const motion = () => root.dataset.motion !== 'off';
  const store = {read(key, fallback) {try {return JSON.parse(localStorage.getItem(key)) ?? fallback;} catch {return fallback;}},
    write(key, value) {try {localStorage.setItem(key,JSON.stringify(value)); return true;} catch {return false;}}};
  const announce = text => window.MMIFusionUI.notify(text);
  const running = new Set();
  const animate = (element, frames, options) => {
    if (!motion() || !element?.animate) return null;
    const animation = element.animate(frames,options);running.add(animation);
    animation.onfinish = () => running.delete(animation);return animation;
  };
  new MutationObserver(() => {if (!motion()) {running.forEach(a => a.finish());running.clear();}}).observe(root,{attributes:true,attributeFilter:['data-motion']});

  // A single pill follows both pointer and keyboard selection. Links stay native.
  const nav = $('.resource-nav'), indicator = $('.resource-indicator');
  if (nav && indicator) {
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
      nav.scrollTo({left:destination,behavior:motion()?'smooth':'instant'});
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
    // Measure after layout. Reading the width synchronously in the shared
    // script can force the entire document to lay out before page setup ends.
    const measure = () => {
      const width=nav.clientWidth;
      release();
      if (!lastWidth) {
        lastWidth=width;
        document.fonts.ready.then(() => {
          if (followSelection) center(selected());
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
  }

  const {dateFormat,clockFormat,paintClock} = window.MMIFusionLiveBar;
  const date = $('[data-live-date]'), clock = $('[data-live-clock]');
  const trackMidnight = Boolean($('[data-fortune-days]'));
  let knownDay, clockTimer, clockVisible = true;
  const animateDigit = digit => animate(digit,[{opacity:.4,transform:'translateY(-5px)'},{opacity:1,transform:'translateY(0)'}],
    {duration:360,easing:'cubic-bezier(.2,.8,.2,1)'});
  function updateClock() {
    clearTimeout(clockTimer);
    if (document.hidden || (!clockVisible && !trackMidnight)) return;
    const now = new Date(), day = Core.dateKey(now);
    if (date && day !== knownDay) {date.textContent = dateFormat.format(now).replace('星期',' 星期');date.dateTime = day;}
    if (clock && clockVisible) {paintClock(clock,clockFormat.format(now),animateDigit);clock.dateTime = now.toISOString();}
    if (knownDay && knownDay !== day) document.dispatchEvent(new CustomEvent('mmi-date-change',{detail:day}));
    knownDay = day;
    // Only the fortune calendar needs a midnight notification while the clock is offscreen.
    const nextTick = clockVisible ? 1000 - now.getMilliseconds()
      : Date.parse(day+'T00:00:00+08:00') + 86400000 - now.getTime();
    clockTimer = setTimeout(updateClock, nextTick);
  }
  if (clock) {
    updateClock();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        if (clockVisible === entry.isIntersecting) return;
        clockVisible = entry.isIntersecting;updateClock();
      }).observe(clock.closest('.live-date') || clock);
    }
    document.addEventListener('visibilitychange', updateClock);
  }

  // Keep the confirmed history; only the provider can increment new visits.
  const count = $('[data-visit-count]'), status = $('[data-visit-state]');
  if (count && status) {
    const meter = $('.visit-meter');
    const baseline = Number(meter.dataset.visitBaseline);
    const setState = (state, text) => {
      // Keep connection/cache details available to assistive technology only.
      meter.dataset.visitStatus = state;status.textContent = text;
    };
    if (location.hostname.toLowerCase() !== 'mmifusion.github.io') {
      count.textContent = '—';
      setState('preview','本地预览不计入网站访问量');
    } else if (Number.isSafeInteger(baseline) && baseline >= 0) {
      const liveBar = window.MMIFusionLiveBar;
      const {cacheKey,legacyKey,provider} = liveBar;
      const readCache = () => liveBar.readCache(baseline);
      let cached = readCache();
      const stamp = at => new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(at));
      const retain = (reason, latest = readCache()) => {
        if (latest && (!cached || latest.total >= cached.total)) cached = latest;
        const total = cached ? cached.total : baseline;
        count.textContent = total.toLocaleString('en-US');count.dataset.total = String(total);
        const detail = cached ? `${stamp(cached.at)} 上次同步的 PV` : `迁移时确认保留的 ${baseline.toLocaleString('en-US')} 次历史访问`;
        setState('cached',`${reason}；当前显示${detail}，不是实时数据。`);
      };
      retain('访问统计将在页面加载完成后后台更新');
      const refreshFromCache = () => {
        const latest = readCache();
        if (latest && latest.total > Number(count.dataset.total)) retain('其他页面已同步访问次数', latest);
      };
      window.addEventListener('storage', event => {
        if (event.key === cacheKey || event.key === legacyKey) refreshFromCache();
      });
      let started = false, controller, timeout, leaving = false;
      window.addEventListener('pagehide',() => {
        leaving = true;clearTimeout(timeout);controller?.abort();
      });
      const sync = async () => {
        if (started || leaving) return;
        started = true;
        // Fetch never delays window.load; abort cancels a stalled request/body.
        controller = new AbortController();
        timeout = setTimeout(() => controller.abort(),8000);
        try {
          const response = await fetch('https://bsz.saop.cc/api',{
            method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
            headers:{'x-bsz-referer':'https://mmifusion.github.io/'},signal:controller.signal
          });
          if (!response.ok) throw new Error('统计服务暂不可用');
          const result = await response.json(), raw = result?.data?.site_pv;
          if (result?.success !== true || !Number.isSafeInteger(raw) || raw < 0 || raw > Number.MAX_SAFE_INTEGER-baseline) throw new Error('统计服务返回的数据无效');
          if (controller.signal.aborted) throw new Error('统计请求已取消');
          const total = baseline+raw, latest = readCache();
          if (latest && (!cached || latest.total >= cached.total)) cached = latest;
          if (total < (cached?.total ?? baseline)) {
            retain('新统计结果尚未超过已保存次数');return;
          }
          const previous = Number(count.dataset.total) || baseline;
          cached = {total,at:Date.now(),provider};store.write(cacheKey,cached);
          count.dataset.total = String(total);
          setState('live',`本站页面访问次数（PV），保留 ${baseline.toLocaleString('en-US')} 次历史基数，加上 BSZ 服务自 2026-11-17 起累计的新增访问；不代表独立人数。`);
          meter.classList.add('visit-connected');
          if (!motion()) {count.textContent = total.toLocaleString('en-US');return;}
          const start = performance.now();
          const tick = time => {
            if (Number(count.dataset.total) !== total) return;
            const progress = motion() ? Math.min(1,(time-start)/1100) : 1;
            count.textContent = Math.round(previous+(total-previous)*(1-Math.pow(1-progress,3))).toLocaleString('en-US');
            if (progress < 1) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        } catch {
          retain(controller.signal.aborted ? '访问统计响应超时，已停止等待' : '访问统计暂时无法连接');
        } finally {
          clearTimeout(timeout);
        }
        // No increment retry: an interrupted request may already have counted.
      };
      const schedule = () => setTimeout(sync,0);
      window.addEventListener('pageshow', event => {
        if (!event.persisted) return;
        leaving = false;refreshFromCache();
        if (!started) schedule();
      });
      if (document.readyState === 'complete') schedule();
      else window.addEventListener('load',schedule,{once:true});
    }
  }

  $$('[data-share-url]').forEach(button => button.addEventListener('click', async () => {
    const url = button.dataset.shareUrl, title = button.dataset.shareTitle;
    try {
      if (navigator.share) {await navigator.share({title,url});return;}
      await navigator.clipboard.writeText(`${title}\n${url}`);announce('标题和原文链接已复制，可以粘贴转发。');
    } catch (error) {
      if (error.name !== 'AbortError') window.prompt('复制原文链接后转发：',url);
    }
  }));

  const luck = $('#luck-dialog');
  if (luck && typeof luck.showModal === 'function') {
    let opener, previousFocus, busy = false;
    const dayState = () => {
      const day = Core.dateKey(), saved = store.read('mmifusion-luck-v1',{});
      return {date:day,count:saved && saved.date === day && Number.isSafeInteger(saved.count) ? Math.max(0,saved.count) : 0};
    };
    const syncLuck = () => {
      const state = dayState();
      $('[data-luck-saved]').textContent = state.count ? `今天已接住 ${state.count} 份好心情 · 本机记录` : '送给正在认真努力的你';
      $('[data-luck-message]').textContent = state.count ? Core.messages[(Core.hash(state.date)+state.count-1)%Core.messages.length] : '点一下，把今天的好运收下。';
    };
    $$('[data-luck-open]').forEach(button => button.addEventListener('click', () => {
      opener = button;previousFocus = document.activeElement;syncLuck();luck.showModal();root.classList.add('luck-modal-open');
    }));
    $('[data-luck-close]').addEventListener('click', () => luck.close());
    luck.addEventListener('close', () => {
      if (luck.open) return;
      root.classList.remove('luck-modal-open');
      window.MMIFusionUI.restoreDialogFocus(luck,opener,previousFocus);
    });
    luck.addEventListener('click', event => {
      if (event.target !== luck) return;
      const r = luck.getBoundingClientRect();
      if (event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) luck.close();
    });
    $('[data-luck-claim]').addEventListener('click', () => {
      if (busy) return;busy = true;setTimeout(() => {busy=false;},350);
      const state = dayState();state.count = Math.min(99999,state.count+1);
      const saved = store.write('mmifusion-luck-v1',state);
      $('[data-luck-message]').textContent = Core.messages[(Core.hash(state.date)+state.count-1)%Core.messages.length];
      $('[data-luck-saved]').textContent = saved ? `今天已接住 ${state.count} 份好心情 · 本机记录` : '好运已收到，本次祝福不保存到浏览器';
      animate($('.luck-seal'),[{transform:'scale(1) rotate(0)'},{transform:'scale(1.18) rotate(-8deg)'},{transform:'scale(1) rotate(0)'}],{duration:600,easing:'ease-out'});
      const confetti = $('.luck-confetti');confetti.replaceChildren();
      if (motion()) {
        for(let i=0;i<22;i++) {
          const dot = document.createElement('i');dot.style.setProperty('--x',`${(i%11-5)*27}px`);dot.style.setProperty('--y',`${-80-(i%5)*31}px`);dot.style.setProperty('--turn',`${i*31}deg`);dot.style.background=['#bd9cff','#f7bd78','#91ddd0','#ef8fbb'][i%4];confetti.append(dot);
        }
        setTimeout(() => confetti.replaceChildren(),1400);
      }
    });
  }

  const calendar = $('[data-fortune-days]');
  if (calendar) {
    let selected = Core.dateKey(), viewYear = Number(selected.slice(0,4)), viewMonth = Number(selected.slice(5,7));
    let followToday = true;
    const detail = () => {
      const sign = Core.fortune(selected);
      $('[data-fortune-date]').textContent = dateFormat.format(new Date(selected+'T04:00:00Z'));
      $('[data-fortune-date]').dateTime = selected;
      $('[data-fortune-verdict]').textContent = sign.label;$('[data-fortune-title]').textContent = sign.title;
      $('[data-fortune-note]').textContent = sign.note;$('[data-fortune-do]').textContent = sign.yes;$('[data-fortune-avoid]').textContent = sign.avoid;
      calendar.querySelectorAll('[data-day]').forEach(button => {
        const active = button.dataset.day === selected;
        button.setAttribute('aria-pressed',String(active));
        button.tabIndex = active ? 0 : -1;
      });
    };
    const render = () => {
      const {offset,days} = Core.monthDays(viewYear,viewMonth), today = Core.dateKey();
      $('[data-fortune-month]').textContent = `${viewYear} 年 ${viewMonth} 月`;
      calendar.replaceChildren();
      for(let i=0;i<offset;i++){const blank=document.createElement('span');blank.className='fortune-blank';blank.setAttribute('aria-hidden','true');calendar.append(blank);}
      days.forEach(day => {
        const sign=Core.fortune(day),button=document.createElement('button'),number=document.createElement('strong'),label=document.createElement('span');
        button.type='button';button.dataset.day=day;button.className='fortune-day';
        if(sign.label==='大吉'||sign.label==='宜投')button.classList.add('day-lucky');
        if(day===today){button.classList.add('day-today');button.setAttribute('aria-current','date');}
        button.setAttribute('aria-label',`${day}${day===today?' 今天':''}，趣味日签：${sign.label}`);
        number.textContent=String(Number(day.slice(8)));label.textContent=sign.label;button.append(number,label);
        button.addEventListener('click',()=>{selected=day;followToday=day===Core.dateKey();detail();animate($('.fortune-detail'),[{opacity:.5,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:280});});
        calendar.append(button);
      });
      $('[data-month-step="-1"]').disabled=viewYear===1900&&viewMonth===1;
      $('[data-month-step="1"]').disabled=viewYear===2200&&viewMonth===12;detail();
    };
    calendar.addEventListener('keydown', event => {
      const day = event.target.closest('button[data-day]')?.dataset.day;
      if (!day || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const date = new Date(day+'T12:00:00Z');
      const weekday = (date.getUTCDay()+6)%7;
      const offset = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-weekday,End:6-weekday}[event.key];
      if (offset === undefined) return;
      event.preventDefault();
      date.setUTCDate(date.getUTCDate()+offset);
      const year = date.getUTCFullYear(), month = date.getUTCMonth()+1;
      if (year < 1900 || year > 2200) return;
      selected = date.toISOString().slice(0,10);
      followToday = selected === Core.dateKey();
      if (year !== viewYear || month !== viewMonth) {
        viewYear = year; viewMonth = month;
        render();
      } else detail();
      calendar.querySelector('[data-day="'+selected+'"]').focus();
    });
    $$('[data-month-step]').forEach(button => button.addEventListener('click', () => {
      followToday = false;
      const next=new Date(Date.UTC(viewYear,viewMonth-1+Number(button.dataset.monthStep),1));viewYear=next.getUTCFullYear();viewMonth=next.getUTCMonth()+1;
      selected=`${viewYear}-${String(viewMonth).padStart(2,'0')}-01`;render();
    }));
    const selectToday = () => {
      followToday = true;
      selected = Core.dateKey();
      viewYear = Number(selected.slice(0,4));
      viewMonth = Number(selected.slice(5,7));
      render();
    };
    $('[data-month-today]').addEventListener('click', selectToday);
    document.addEventListener('mmi-date-change', () => {
      const focusedDay = calendar.contains(document.activeElement) && document.activeElement.dataset.day;
      if (followToday) selectToday(); else render();
      if (focusedDay) calendar.querySelector('[data-day="'+(followToday ? selected : focusedDay)+'"]')?.focus({preventScroll:true});
    });
    render();
  }
  const checklist = $$('[data-submission-check]');
  if (checklist.length) {
    const legacyKey = 'mmifusion-submission-checks-v1', prefix = 'mmifusion-submission-check-v2:';
    const unsaved = new Map();
    const restore = () => {
      const legacy = store.read(legacyKey,{});
      for (const input of checklist) {
        const name = input.dataset.submissionCheck;
        // Separate keys allow two tabs to change different items at the same time.
        const value = store.read(prefix+name,legacy?.[name] === true);
        input.checked = unsaved.has(name) ? unsaved.get(name) : value === true;
      }
    };
    restore();
    for (const input of checklist) {
      input.addEventListener('change', () => {
        const name = input.dataset.submissionCheck;
        if (store.write(prefix+name,input.checked)) unsaved.delete(name);
        else {
          unsaved.set(name,input.checked);
          announce('当前浏览器无法保存勾选，本次打开期间仍然可用。');
        }
      });
    }
    window.addEventListener('storage', event => {
      if (event.key === null || event.key === legacyKey || event.key.startsWith(prefix)) restore();
    });
    window.addEventListener('pageshow', event => { if (event.persisted) restore(); });
  }
})();

/* Browser-only tools: directories, calendar, image statistics, contribution drafts. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const norm = s => String(s).normalize('NFKC').toLowerCase().trim();
  const notify = message => window.MMIFusionUI.notify(message);
  const copy = async text => { try { await navigator.clipboard.writeText(text); notify('已复制'); } catch { window.prompt('请复制以下内容：', text); } };
  $$('[data-copy-link]').forEach(el => el.addEventListener('click', () => copy(new URL(el.dataset.copyLink, location.href).href)));

  $$('[data-admission-expires]').forEach(label => {
    const deadline = Date.parse(label.dataset.admissionExpires);
    if (!Number.isFinite(deadline)) return;
    const original = label.textContent;
    const card = label.closest('[data-directory-card]');
    const listing = card.dataset.listing;
    let timer;
    const update = () => {
      clearTimeout(timer);
      const remaining = deadline - Date.now();
      const closed = remaining <= 0;
      label.textContent = closed ? '本批次已截止' : original;
      label.classList.toggle('expired', closed);
      const nextListing = closed ? '["已截止"]' : listing;
      if (card.dataset.listing!==nextListing) {
        card.dataset.listing=nextListing;
        card.dispatchEvent(new Event('admission-status-change',{bubbles:true}));
      }
      if (!closed) timer = setTimeout(update, Math.min(remaining, 2147483647));
    };
    update();
    window.addEventListener('pageshow', update);
  });

  const upcoming = $('#calendar-upcoming'), refreshDirectories = [];
  if ($('[data-directory]')) window.MMIFusionUI.applyEarlyFilters([
    ['q',$('[data-card-search]')],['upcoming',upcoming],
    ...$$('[data-card-filter]').map(field=>[field.dataset.cardFilter,field])
  ],'','');
  if (upcoming) upcoming.checked = new URLSearchParams(location.search).get('upcoming') === '1';
  const calendarEvents = $$('[data-calendar-event]').map(node => ({node,event:JSON.parse(node.dataset.calendarEvent)}));
  const teaserCards = $$('.deadline-teaser');
  const teaserData = $('#calendar-teasers');
  const beijingTime = teaserData && window.MMIFusionCalendar.deadlineFormatter('Asia/Shanghai');
  const teaserEvents = teaserData ? JSON.parse(teaserData.textContent)
    .map(event=>({event,...window.MMIFusionCalendar.timelineStart(event,beijingTime)}))
    .sort(window.MMIFusionCalendar.compareStarts) : [];
  const countdown = status => {
    if (status.ended) return '已截止';
    const minutes = Math.floor(status.remaining / 60000);
    if (minutes === 0) return '不足 1 分钟';
    const hours = Math.floor(minutes / 60);
    return `${Math.floor(hours / 24)} 天 ${hours % 24} 时 ${minutes % 60} 分`;
  };
  const setText = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  const refreshEvents = () => {
    const now = new Date();
    calendarEvents.forEach(record => {
      record.status = window.MMIFusionCalendar.status(record.event,now);
      const {node,status} = record;
      node.classList.toggle('event-ended',status.ended);
      node.classList.toggle('event-imminent',status.imminent);
      const hide = !!upcoming?.checked && status.ended;
      if (node.hidden!==hide) node.hidden=hide;
      const counter = node.querySelector('[data-countdown]');
      if (counter) {
        setText(counter, countdown(status));
        counter.classList.toggle('expired',status.ended);
      }
      const dateLabel = node.querySelector('.date-only');
      if (dateLabel) setText(dateLabel, status.ended ? '日期已过' :
        record.event.kind==='instant' ? '官方公布时刻' : '按官方日期显示');
    });
    if (!teaserData) return;
    const today = beijingTime(now).date;
    const selected = teaserEvents.filter(({event})=>window.MMIFusionCalendar.isUpcoming(event,now,today)).slice(0,teaserCards.length);
    teaserCards.forEach((card,index) => {
      const record = selected[index];
      card.hidden = !record;
      if (!record) return;
      const {event} = record;
      const status = window.MMIFusionCalendar.status(event,now);
      const href = 'calendar.html#' + event.id;
      if (card.getAttribute('href') !== href) card.setAttribute('href', href);
      card.classList.toggle('event-imminent',status.imminent);
      setText(card.querySelector('span'),event.title);
      const deadline = event.kind === 'deadline';
      if(event.kind==='instant'){
        setText(card.querySelector('strong'),record.start.replaceAll('-','.'));
        setText(card.querySelector('small'),record.clock+' · 北京时间');
        return;
      }
      setText(card.querySelector('strong'),deadline ? countdown(status) : event.start.replaceAll('-','.'));
      const dateNote = event.start < today ? '进行中 · 官方日期' : (event.start === today ? '今日 · 官方日期' : '官方日期 · 具体时刻未列明');
      const note = deadline ? (status.imminent ? '72 小时内截止 · 请留足上传时间' : '距离截止 · 实时更新') : dateNote;
      setText(card.querySelector('small'),note);
    });
    $('.deadline-empty').hidden = selected.length > 0;
  };
  refreshEvents();

  $$('[data-directory]').forEach(directory => {
    const cards = [...directory.querySelectorAll('[data-directory-card]')];
    const search = directory.querySelector('[data-card-search]');
    const selects = [...directory.querySelectorAll('[data-card-filter]')];
    const paginated = directory.dataset.directory === 'venues';
    const isCalendar = directory.dataset.directory === 'calendar';
    const termsFor = value => {
      const text = window.MMIFusionUI.modalityQuery(norm(value));
      // A CCF grade is one catalog field, even when written with spaces or a hyphen.
      return (paginated || isCalendar ? text.replace(/\bccf[\s:_\p{Dash_Punctuation}−]*([abc])(?![a-z0-9])(?:\s*类)?/gu,' ccf:$1 ') : text)
        .trim().split(/\s+/).filter(Boolean).map(term=>[term,term.replace(/[_\p{Dash_Punctuation}−]+/gu,'')]);
    };
    const pageSize = 30; // Match the pre-pagination rule in research.css.
    let page;
    const readLocation = () => {
      const params = new URLSearchParams(location.search);
      page = Math.max(1, Math.floor(Number(params.get('page')) || 1));
      search.value = params.get('q') || '';
      selects.forEach(select => { select.value = params.get(select.dataset.cardFilter) || ''; });
    };
    readLocation();
    // Keep the expanded profiles with this history entry. Shared links and
    // new visits still open the default, collapsed directory.
    if (['teams','opportunities'].includes(directory.dataset.directory)) {
      const opened = history.state?.openProfiles;
      if (Array.isArray(opened) && performance.getEntriesByType('navigation')[0]?.type === 'back_forward') {
        for (const card of cards) {
          if (opened.includes(card.id)) card.querySelector('details').open=true;
        }
      }
      directory.addEventListener('toggle',event=>{
        if (!event.target.matches('[data-directory-card] > details')) return;
        const ids=cards.filter(card=>card.querySelector('details[open]')).map(card=>card.id);
        if (ids.join() !== (history.state?.openProfiles || []).join()) {
          history.replaceState({...history.state,openProfiles:ids},'');
        }
      },true);
    }
    // The full catalog is readable without JS. Browsing the first page or
    // turning a page needs neither a search index nor 678 sets of JSON fields.
    const records = new Map();
    function recordFor(card) {
      if (records.has(card)) return records.get(card);
      const values = Object.fromEntries(selects.map(select => {
        const key = select.dataset.cardFilter;
        return [key, JSON.parse(card.dataset[key])];
      }));
      const record = {values, pairs:JSON.parse(card.dataset.venueClassifications || '[]')};
      records.set(card,record);
      return record;
    }
    function matchesText(card,record,terms) {
      if (!terms.length) return true;
      // Cache once on first text match, excluding controls and link captions.
      const {values}=record;
      if (values.listing) record.words ??= norm([card.dataset.search, ...values.listing, card.querySelector('.status-label').textContent].join(' '));
      record.words ??= norm(paginated ? [card.dataset.search, ...values.ccf.map(grade=>'CCF:'+grade), ...Object.values(values).flat(),
        ...Array.from(card.querySelectorAll('.venue-fullname,.venue-scope,.fit-note p,.venue-guide-note'), el=>el.textContent)
      ].join(' ') : card.dataset.search);
      if (paginated || isCalendar) record.nameKey ??= norm(card.querySelector('h2').textContent).replace(/[\s_\p{Dash_Punctuation}−]+/gu,'');
      return terms.every(([term,key]) => record.words.includes(term) || (key && record.nameKey?.includes(key)));
    }
    const matchesFilters = (card, record, terms, filters, activeFilters) =>
      activeFilters.every(([key,value]) => record.values[key].includes(value))
      && (!filters.area || !filters.ccf || !record.pairs.length ||
        record.pairs.some(([area,rank]) => area === filters.area && rank === filters.ccf))
      && matchesText(card,record,terms);
    let visiblePage;
    const render = (historyAction = 'replace', hash = '', target = null) => {
      const terms = termsFor(search.value);
      const activeFilters = selects.filter(s => s.value).map(s => [s.dataset.cardFilter,s.value]);
      const filters = Object.fromEntries(activeFilters);
      const unfiltered = !activeFilters.length && !terms.length;
      const matches = paginated && unfiltered ? cards : cards.filter(card => {
        const available = !upcoming?.checked || directory.dataset.directory !== 'calendar' || card.dataset.reference === 'true' || card.dataset.pending === 'true' || [...card.querySelectorAll('.event-row')].some(row => !row.hidden);
        const show = available && (unfiltered || matchesFilters(card,recordFor(card), terms, filters, activeFilters));
        if (!paginated && card.hidden === show) card.hidden = !show;
        return show;
      });
      const count = matches.length;
      if (paginated) {
        const targetIndex = target ? matches.indexOf(target) : -1;
        if (targetIndex >= 0) page = Math.floor(targetIndex / pageSize) + 1;
        const pages = Math.max(1, Math.ceil(count / pageSize));
        page = Math.min(page, pages);
        // Old bookmarks may point beyond the new final page. Preserve a
        // comparison and its fragment when normalizing a restored URL.
        if (!historyAction) {
          const url = new URL(location.href);
          if (url.searchParams.has('page') && url.searchParams.get('page') !== String(page)) {
            if (page > 1) url.searchParams.set('page', String(page));
            else url.searchParams.delete('page');
            history.replaceState(history.state,'',url);
          }
        }
        const visible = new Set(matches.slice((page-1)*pageSize,page*pageSize));
        const leaving=[];
        for (const card of visiblePage || cards) {
          if (visible.has(card)) continue;
          card.hidden=true;
          if (visiblePage) leaving.push(card);
        }
        const entering=[];
        for (const card of visible) {
          if (visiblePage?.has(card)) continue;
          card.hidden=false;
          if (visiblePage) entering.push(card);
        }
        visiblePage=visible;
        if (entering.length || leaving.length) {
          directory.dispatchEvent(new CustomEvent('venue-page-change',{detail:{entering,leaving}}));
        }
        directory.querySelector('.venue-grid').classList.add('venue-paged');
        directory.querySelectorAll('[data-venue-pagination]').forEach(nav => {
          nav.hidden = count <= pageSize;
          const jump = nav.querySelector('[data-venue-jump]');
          if (jump.options.length !== pages) {
            jump.replaceChildren(...Array.from({length:pages}, (_, i) => new Option(`第 ${i+1} / ${pages} 页`,String(i+1))));
          }
          jump.value = String(page);
          setText(nav.querySelector('[data-venue-page-label]'), `每页 ${pageSize} 项`);
          nav.querySelector('[data-venue-prev]').disabled = page <= 1;
          nav.querySelector('[data-venue-next]').disabled = page >= pages;
        });
      }
      const countLabel = directory.querySelector('.directory-count'), countText = `${paginated?'匹配':'显示'} ${count} / ${cards.length} 项`;
      if (countLabel.textContent !== countText) countLabel.textContent = countText;
      directory.querySelector('.directory-empty').hidden = count > 0;
      if (directory.dataset.directory === 'calendar') {
        const visible = calendarEvents.filter(({node}) => !node.hidden && !node.closest('.conference-card').hidden);
        const pending = cards.filter(card => !card.hidden && card.dataset.pending === 'true').length;
        const summary = `显示 ${visible.length} 个已公布节点 · ${visible.filter(r => !r.status.ended).length} 个未归档${pending ? ` · ${pending} 场待补充日程` : ''}`;
        if ($('#calendar-event-summary').textContent !== summary) $('#calendar-event-summary').textContent = summary;
        directory.dispatchEvent(new Event('calendar-filter-change'));
      }
      if (historyAction) {
        const query = new URLSearchParams(location.search);
        const setFilter = (key, value) => {
          if (value) query.set(key, value); else query.delete(key);
        };
        setFilter('q', search.value);
        selects.forEach(select => setFilter(select.dataset.cardFilter, select.value));
        if (upcoming) setFilter('upcoming', upcoming.checked ? '1' : '');
        if (paginated) setFilter('page', page > 1 ? String(page) : '');
        const url = location.pathname + (query.size ? '?' + query : '') + hash;
        if (url !== location.pathname + location.search + location.hash) {
          if (historyAction === 'push') history.pushState(null,'',url);
          else history.replaceState(history.state,'',url);
        }
        if (isCalendar && !hash) {
          directory.querySelector('[data-conference-jump][aria-current]')?.removeAttribute('aria-current');
          directory.querySelector('.conference-current')?.classList.remove('conference-current');
        }
      }
    };
    window.MMIFusionUI.bindSearchInput(search, () => {page = 1; render();});
    if(directory.dataset.directory==='opportunities'){
      directory.addEventListener('admission-status-change',event=>{records.delete(event.target);render(false);});
    }
    selects.forEach(s => s.addEventListener('change', () => {page = 1; render();}));
    directory.querySelectorAll('[data-card-reset]').forEach(button => button.addEventListener('click', () => {
      page = 1;
      search.value = '';
      selects.forEach(s => s.value = '');
      if (upcoming) {upcoming.checked=false;refreshEvents();}
      render();
      // The empty-state button disappears below the restored cards. Keep
      // focus and the next Tab at the filters instead of the directory end.
      if (button.closest('.directory-empty')) {
        search.focus({preventScroll:true});
        search.scrollIntoView({block:'center',behavior:'instant'});
      }
    }));
    if (paginated) {
      const turn = next => {
        page = next;
        render('push');
        const top = directory.querySelector('[data-venue-pagination]');
        top.focus({preventScroll:true});
        top.scrollIntoView({block:'start',behavior:document.documentElement.dataset.motion === 'off' ? 'instant' : 'smooth'});
      };
      directory.querySelectorAll('[data-venue-prev], [data-venue-next]').forEach(button =>
        button.addEventListener('click', () => turn(page + (button.hasAttribute('data-venue-next') ? 1 : -1))));
      directory.querySelectorAll('[data-venue-jump]').forEach(select =>
        select.addEventListener('change', () => turn(Number(select.value))));
    }
    if (directory.dataset.directory === 'calendar') {
      upcoming.addEventListener('change', () => {refreshEvents();render();});
      refreshDirectories.push(() => render(false));
    }
    // 直达时，目标卡片可能已被筛掉，尚未生成检索文本。
    function keepMatchingFilters(card) {
      const record=recordFor(card);
      if (!matchesText(card,record,termsFor(search.value))) search.value='';
      for (const select of selects) {
        if (select.value && !record.values[select.dataset.cardFilter].includes(select.value)) select.value='';
      }
      return record;
    }
    if (!isCalendar) {
      const restoreCard = () => {
        readLocation();
        let target;
        try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch { /* Ignore malformed bookmarks. */ }
        if (!target || !cards.includes(target)) { render(false); return; }
        const record = keepMatchingFilters(target);
        if (paginated) {
          const area = directory.querySelector('[data-card-filter="area"]').value;
          const ccf = directory.querySelector('[data-card-filter="ccf"]');
          if (area && ccf.value && record.pairs.length &&
              !record.pairs.some(pair => pair[0] === area && pair[1] === ccf.value)) ccf.value = '';
        }
        render('replace', location.hash, target);
        target.tabIndex = -1;
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'start',behavior:'instant'});
      };
      // One frame handles the popstate + hashchange pair for in-page links.
      let restoreFrame = 0;
      const scheduleRestore = () => {
        cancelAnimationFrame(restoreFrame);
        restoreFrame = requestAnimationFrame(restoreCard);
      };
      addEventListener('hashchange',scheduleRestore);
      addEventListener('popstate',scheduleRestore);
      restoreCard();
    } else render(false);
    if (directory.dataset.directory === 'calendar') {
      const shortcuts = [...directory.querySelectorAll('[data-conference-jump]')];
      const folds = new Map();
      const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
      const reduceMotion = () => document.documentElement.dataset.motion === 'off' || motionPreference.matches;
      let preview = null;

      // Keep <details> open while its date rows shrink. Its summary and footer
      // stay usable, and the browser interpolates height without a script per frame.
      function settle(schedule, open) {
        const run = folds.get(schedule);
        schedule.open = open;
        if (!run) return;
        folds.delete(schedule);
        run.animation.onfinish = null;
        run.animation.cancel();
        run.body.inert = false;
        run.body.removeAttribute('data-animating');
        schedule.removeAttribute('data-collapsing');
      }
      function setOpen(schedule, open, instant = false) {
        let run = folds.get(schedule);
        if (!run && (open || !schedule.open)) { schedule.open = open; return; }
        if (instant || document.hidden || reduceMotion() || !schedule.animate) {
          settle(schedule,open);return;
        }
        if (run) {
          if (run.open === open) return;
          // Reopening before the first painted frame is already at full height.
          if (open && !(run.animation.currentTime > 0)) { settle(schedule,true);return; }
          run.open = open;
          run.body.inert = !open;
          schedule.toggleAttribute('data-collapsing',!open);
          run.animation.playbackRate = open ? -1 : 1;
          run.animation.play();
          return;
        }
        const body = schedule.querySelector('.conference-nodes');
        const height = body?.getBoundingClientRect().height;
        if (!height) { settle(schedule,open);return; }
        body.inert = true;
        body.setAttribute('data-animating','');
        schedule.setAttribute('data-collapsing','');
        const animation = body.animate([{height:height+'px'},{height:'0px'}],
          {duration:480,easing:'ease-in-out',fill:'both'});
        run = {body,animation,open:false};
        folds.set(schedule,run);
        animation.onfinish = () => { if (folds.get(schedule) === run) settle(schedule,run.open); };
      }
      function foldPreview(restoreFocus = true, instant = false) {
        if (!preview) return;
        const {schedule} = preview;
        preview = null;
        const summary = schedule.querySelector('summary');
        if (restoreFocus && schedule.contains(document.activeElement) && !summary.contains(document.activeElement))
          summary.focus({preventScroll:true});
        setOpen(schedule,false,instant);
      }
      function openPreview(schedule,hash,jumpPoint,instant = false) {
        if (preview && preview.schedule !== schedule) foldPreview();
        preview = {card:schedule.closest('.conference-card'),schedule,hash,jumpPoint};
        setOpen(schedule,true,instant);
      }
      function leavePage() {
        foldPreview(false,true);
        for (const schedule of folds.keys()) settle(schedule,false);
      }
      // Observe the whole article. Moving between a date and its ICS link stays inside.
      directory.addEventListener('pointerout', event => {
        if (event.pointerType !== 'mouse' || !preview || !preview.card.contains(event.target) ||
            preview.card.contains(event.relatedTarget)) return;
        // Smooth scrolling can slide a card past the stationary navigation cursor.
        const point = preview.jumpPoint;
        if (point && event.clientX === point.x && event.clientY === point.y) return;
        foldPreview();
      });
      directory.addEventListener('pointermove', event => {
        if (preview?.jumpPoint && event.pointerType === 'mouse' && preview.card.contains(event.target) &&
            (event.clientX !== preview.jumpPoint.x || event.clientY !== preview.jumpPoint.y))
          preview.jumpPoint = null;
      },{passive:true});
      document.addEventListener('scrollend', () => { if (preview) preview.jumpPoint = null; });
      document.documentElement.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') foldPreview(); });
      // On touch, finish the tap before a collapse can move the next target.
      document.addEventListener('click', event => {
        // 收起后地址仍指向原会议。再次选择同一搜索结果不会触发 hashchange。
        const link=event.target.closest('#quick-search a[href]');
        if (link && !link.target && !event.defaultPrevented && event.button===0 &&
            !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey &&
            link.hash && link.href===location.href && document.getElementById(link.hash.slice(1))?.closest('.conference-card')) {
          event.preventDefault();
          revealConference(link.hash,event);
          return;
        }
        if (preview && !preview.card.contains(event.target) && !event.target.closest('[data-conference-jump], .agenda-list a'))
          foldPreview();
      });
      directory.addEventListener('focusout', event => {
        if (preview?.card.contains(event.target) && event.relatedTarget && !preview.card.contains(event.relatedTarget))
          foldPreview(false);
      });
      directory.addEventListener('calendar-filter-change', () => {
        if (preview && (preview.card.hidden || location.hash !== preview.hash)) foldPreview();
      });
      addEventListener('pagehide', leavePage);
      document.addEventListener('visibilitychange', () => { if (document.hidden) leavePage(); });
      const finishIfReduced = () => {
        if (reduceMotion()) for (const [schedule,run] of folds) settle(schedule,run.open);
      };
      motionPreference.addEventListener('change',finishIfReduced);
      new MutationObserver(finishIfReduced).observe(document.documentElement,
        {attributes:true,attributeFilter:['data-motion']});

      const revealConference = (hash, event, returningFolded = false) => {
        let target;
        try { target = document.getElementById(decodeURIComponent(hash.slice(1))); } catch { /* Ignore malformed fragments. */ }
        const card = target?.closest('.conference-card');
        if (preview && preview.card !== card) foldPreview();
        if (!card || !directory.contains(card)) return;
        // Keep applicable filters, even when some other event in this card has ended.
        keepMatchingFilters(card);
        render(false);
        if (upcoming.checked && (target.hidden || card.hidden)) {
          upcoming.checked = false;
          refreshEvents();
        }
        render('replace',hash);
        shortcuts.forEach(link => {
          if (link.hash === '#' + card.id) link.setAttribute('aria-current','location');
          else link.removeAttribute('aria-current');
        });
        cards.forEach(item => item.classList.toggle('conference-current',item === card));
        const schedule = card.querySelector('.conference-schedule');
        if (returningFolded) {
          // The browser itself may have opened a <details> to find a nested fragment.
          // Restore its selection above, but keep the reader's saved scroll position.
          if (schedule) schedule.open = false;
          return;
        }
        const reducedMotion = reduceMotion();
        if (schedule) {
          openPreview(schedule,hash,!reducedMotion && event?.detail ? {x:event.clientX,y:event.clientY} : null,true);
          // A full Back navigation can recreate this document on the old fragment.
          // Mark this entry only; opening the same share URL afresh still reveals the event.
          if (history.state?.calendarPreview !== hash)
            history.replaceState({...history.state,calendarPreview:hash},'');
        }
        target.tabIndex = -1;
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'start',behavior:reducedMotion ? 'instant' : 'smooth'});
      };
      directory.addEventListener('click', event => {
        const summary = event.target.closest('.conference-schedule > summary');
        if (summary && !event.defaultPrevented) {
          event.preventDefault();
          const schedule = summary.parentElement;
          if (!schedule.open || folds.get(schedule)?.open === false)
            openPreview(schedule,location.hash,null);
          else if (preview?.schedule === schedule) foldPreview();
          else setOpen(schedule,false);
          return;
        }
        const link = event.target.closest('[data-conference-jump], .agenda-list a, .conference-next a');
        if (!link) return;
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (location.hash !== link.hash) history.pushState(null,'',location.pathname + location.search + link.hash);
        revealConference(link.hash,event);
      });
      addEventListener('popstate', () => {
        const restored = new URLSearchParams(location.search);
        search.value = restored.get('q') || '';
        selects.forEach(select => { select.value = restored.get(select.dataset.cardFilter) || ''; });
        upcoming.checked = restored.get('upcoming') === '1';
        refreshEvents();
        render(false);
        if (!location.hash) {
          shortcuts.forEach(link => link.removeAttribute('aria-current'));
          cards.forEach(card => card.classList.remove('conference-current'));
        }
      });
      addEventListener('hashchange', () => revealConference(location.hash));
      if (location.hash) {
        const returning = performance.getEntriesByType('navigation')[0]?.type === 'back_forward' &&
          history.state?.calendarPreview === location.hash;
        requestAnimationFrame(() => revealConference(location.hash,null,returning));
      }
    }
  });

  const refreshCalendar = () => {refreshEvents();refreshDirectories.forEach(render => render());};
  if (calendarEvents.length || teaserEvents.length) {
    let timer;
    const syncRefresh=()=>{
      clearInterval(timer);
      if(document.hidden)return;
      refreshCalendar();
      timer=setInterval(refreshCalendar,30000);
    };
    if(!document.hidden)timer=setInterval(refreshCalendar,30000);
    document.addEventListener('visibilitychange',syncRefresh);
    addEventListener('pageshow',event=>{if(event.persisted)syncRefresh();});
  }
  const timezone = $('#calendar-timezone');
  if (timezone) {
    const times = $$('[data-local-time]');
    const renderTimes = () => {
      const zone = timezone.value === 'local' ? Intl.DateTimeFormat().resolvedOptions().timeZone : timezone.value;
      const format = window.MMIFusionCalendar.deadlineFormatter(zone);
      for (const el of times) {
        el.dateTime = el.dataset.localTime;
        const local = format(el.dataset.localTime);
        el.textContent = local.date.replaceAll('-','/') + ' ' + local.clock + ' · ' + zone;
      }
    };
    const restoreZone = () => {
      const requested = new URLSearchParams(location.search).get('tz');
      timezone.value = [...timezone.options].some(option => option.value === requested) ? requested : 'Asia/Shanghai';
      renderTimes();
    };
    timezone.addEventListener('change', () => {
      const url = new URL(location.href);
      if (timezone.value === 'Asia/Shanghai') url.searchParams.delete('tz');
      else url.searchParams.set('tz', timezone.value);
      history.replaceState(history.state, '', url);
      renderTimes();
    });
    addEventListener('popstate', restoreZone);
    restoreZone();
  }
})();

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
    let timer;
    const update = () => {
      clearTimeout(timer);
      const remaining = deadline - Date.now();
      const closed = remaining <= 0;
      label.textContent = closed ? '本批次已截止' : original;
      label.classList.toggle('expired', closed);
      if (!closed) timer = setTimeout(update, Math.min(remaining, 2147483647));
    };
    update();
    window.addEventListener('pageshow', update);
  });

  const upcoming = $('#calendar-upcoming'), refreshDirectories = [];
  if (upcoming) upcoming.checked = new URLSearchParams(location.search).get('upcoming') === '1';
  const calendarEvents = $$('[data-calendar-event]').map(node => ({node,event:JSON.parse(node.dataset.calendarEvent)}));
  const teaserCards = $$('.deadline-teaser');
  const teaserData = $('#calendar-teasers');
  const teaserEvents = teaserData ? JSON.parse(teaserData.textContent) : [];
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
      node.hidden = !!upcoming?.checked && status.ended;
      const counter = node.querySelector('[data-countdown]');
      if (counter) {
        setText(counter, countdown(status));
        counter.classList.toggle('expired',status.ended);
      }
      const dateLabel = node.querySelector('.date-only');
      if (dateLabel) setText(dateLabel, status.ended ? '日期已过' : '按官方日期显示');
    });
    if (!teaserData) return;
    const selected = teaserEvents.map(event => ({event, status:window.MMIFusionCalendar.status(event, now)}))
      .filter(({status}) => !status.ended)
      .sort((a,b) => a.status.order - b.status.order).slice(0,teaserCards.length);
    teaserCards.forEach((card,index) => {
      const record = selected[index];
      card.hidden = !record;
      if (!record) return;
      const {event,status} = record;
      const href = 'calendar.html#' + event.id;
      if (card.getAttribute('href') !== href) card.setAttribute('href', href);
      card.classList.toggle('event-imminent',status.imminent);
      setText(card.querySelector('span'),event.title);
      const deadline = event.kind === 'deadline';
      setText(card.querySelector('strong'),deadline ? countdown(status) : event.start.replaceAll('-','.'));
      const note = deadline ? (status.imminent ? '72 小时内截止 · 请留足上传时间' : '距离截止 · 实时更新') : '官方日期 · 具体时刻未列明';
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
    const pageSize = 12;
    let page;
    const readLocation = () => {
      const params = new URLSearchParams(location.search);
      page = Math.max(1, Math.floor(Number(params.get('page')) || 1));
      search.value = params.get('q') || '';
      selects.forEach(select => { select.value = params.get(select.dataset.cardFilter) || ''; });
    };
    readLocation();
    const isCalendar = directory.dataset.directory === 'calendar';
    // Index card text and filter values once. Paging only changes the cards
    // that enter or leave the visible twelve; comparison selections stay live.
    const records = new Map(cards.map(card => {
      const values = Object.fromEntries(selects.map(select => {
        const key = select.dataset.cardFilter;
        return [key, JSON.parse(card.dataset[key])];
      }));
      const searchText = paginated ? [card.dataset.search, card.textContent, ...values.focus].join(' ') : card.dataset.search;
      return [card, {words:norm(searchText), values, pairs:JSON.parse(card.dataset.venueClassifications || '[]')}];
    }));
    const matchesFilters = (record, terms, filters, activeFilters) => terms.every(term => record.words.includes(term))
      && activeFilters.every(([key,value]) => record.values[key].includes(value))
      && (!filters.area || !filters.ccf || !record.pairs.length ||
        record.pairs.some(([area,rank]) => area === filters.area && rank === filters.ccf));
    const render = (save = true, hash = '', target = null) => {
      const terms = norm(search.value).split(/\s+/).filter(Boolean);
      const activeFilters = selects.filter(s => s.value).map(s => [s.dataset.cardFilter,s.value]);
      const filters = Object.fromEntries(activeFilters);
      const matches = [];
      cards.forEach(card => {
        const available = !upcoming?.checked || directory.dataset.directory !== 'calendar' || card.dataset.reference === 'true' || card.dataset.pending === 'true' || [...card.querySelectorAll('.event-row')].some(row => !row.hidden);
        const show = available && matchesFilters(records.get(card), terms, filters, activeFilters);
        if (!paginated && card.hidden === show) card.hidden = !show;
        if (show) matches.push(card);
      });
      const count = matches.length;
      if (paginated) {
        const targetIndex = target ? matches.indexOf(target) : -1;
        if (targetIndex >= 0) page = Math.floor(targetIndex / pageSize) + 1;
        const pages = Math.max(1, Math.ceil(count / pageSize));
        page = Math.min(page, pages);
        const visible = new Set(matches.slice((page-1)*pageSize,page*pageSize));
        cards.forEach(card => { if (card.hidden === visible.has(card)) card.hidden = !card.hidden; });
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
        const summary = `显示 ${visible.length} 个已公布节点 · ${visible.filter(r => !r.status.ended).length} 个未结束${pending ? ` · ${pending} 场待补充日程` : ''}`;
        if ($('#calendar-event-summary').textContent !== summary) $('#calendar-event-summary').textContent = summary;
        directory.dispatchEvent(new Event('calendar-filter-change'));
      }
      if (save) {
        const query = new URLSearchParams(location.search);
        const setFilter = (key, value) => {
          if (value) query.set(key, value); else query.delete(key);
        };
        setFilter('q', search.value);
        selects.forEach(select => setFilter(select.dataset.cardFilter, select.value));
        if (upcoming) setFilter('upcoming', upcoming.checked ? '1' : '');
        if (paginated) setFilter('page', page > 1 ? String(page) : '');
        const url = location.pathname + (query.size ? '?' + query : '') + hash;
        if (url !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', url);
        if (isCalendar && !hash) {
          directory.querySelector('[data-conference-jump][aria-current]')?.removeAttribute('aria-current');
          directory.querySelector('.conference-current')?.classList.remove('conference-current');
        }
      }
    };
    search.addEventListener('input', () => {page = 1; render();});
    selects.forEach(s => s.addEventListener('change', () => {page = 1; render();}));
    directory.querySelectorAll('[data-card-reset]').forEach(b => b.addEventListener('click', () => { page = 1; search.value = ''; selects.forEach(s => s.value = ''); if (upcoming) {upcoming.checked=false;refreshEvents();} render(); }));
    if (paginated) {
      const turn = next => {
        page = next;
        render();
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
    if (!isCalendar) {
      const restoreCard = () => {
        readLocation();
        const target = document.getElementById(location.hash.slice(1));
        const record = records.get(target);
        if (!record) { render(false); return; }
        if (!norm(search.value).split(/\s+/).every(term => record.words.includes(term))) search.value = '';
        selects.forEach(s => { if (s.value && !record.values[s.dataset.cardFilter].includes(s.value)) s.value = ''; });
        if (paginated) {
          const area = directory.querySelector('[data-card-filter="area"]').value;
          const ccf = directory.querySelector('[data-card-filter="ccf"]');
          if (area && ccf.value && record.pairs.length &&
              !record.pairs.some(pair => pair[0] === area && pair[1] === ccf.value)) ccf.value = '';
        }
        render(true, location.hash, target);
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
      const revealConference = (hash, scroll = true) => {
        let target;
        try { target = document.getElementById(decodeURIComponent(hash.slice(1))); } catch { return; }
        const card = target?.closest('.conference-card');
        if (!card || !directory.contains(card)) return;
        // Keep applicable filters, even when some other event in this card has ended.
        if (!norm(search.value).split(/\s+/).every(term => norm(card.dataset.search).includes(term))) search.value = '';
        selects.forEach(select => {
          if (select.value && !JSON.parse(card.dataset[select.dataset.cardFilter]).includes(select.value)) select.value = '';
        });
        render(false);
        if (upcoming.checked && (target.hidden || card.hidden)) {
          upcoming.checked = false;
          refreshEvents();
        }
        render(true,hash);
        shortcuts.forEach(link => {
          if (link.hash === '#' + card.id) link.setAttribute('aria-current','location');
          else link.removeAttribute('aria-current');
        });
        cards.forEach(item => item.classList.toggle('conference-current',item === card));
        const schedule = card.querySelector('.conference-schedule');
        if (schedule) schedule.open = true;
        if (scroll) {
          target.tabIndex = -1;
          target.focus({preventScroll:true});
          target.scrollIntoView({block:'start',behavior:document.documentElement.dataset.motion === 'off' ? 'instant' : 'smooth'});
        }
      };
      directory.addEventListener('click', event => {
        const link = event.target.closest('[data-conference-jump], .agenda-list a');
        if (!link) return;
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (location.hash !== link.hash) history.pushState(null,'',location.pathname + location.search + link.hash);
        revealConference(link.hash);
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
      if (location.hash) requestAnimationFrame(() => revealConference(location.hash));
    }
  });

  const refreshCalendar = () => {refreshEvents();refreshDirectories.forEach(render => render());};
  if (calendarEvents.length || teaserEvents.length) {
    setInterval(refreshCalendar,30000);
    document.addEventListener('visibilitychange', () => {if (!document.hidden) refreshCalendar();});
  }
  const timezone = $('#calendar-timezone');
  if (timezone) {
    const times = $$('[data-local-time]');
    const renderTimes = () => {
      const zone = timezone.value === 'local' ? Intl.DateTimeFormat().resolvedOptions().timeZone : timezone.value;
      const format = new Intl.DateTimeFormat('zh-CN', {timeZone:zone, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
      for (const el of times) {
        el.dateTime = el.dataset.localTime;
        el.textContent = format.format(new Date(el.dataset.localTime)) + ' · ' + zone;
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

  const compare = $$('[data-compare]');
  if (compare.length) {
    const dialog = $('#compare-dialog'), selected = () => compare.filter(c => c.checked);
    const syncCompare = () => {
      $('.comparison-bar').classList.toggle('has-selection', selected().length > 0);
      $('#compare-open').disabled = selected().length < 2;
      $('#compare-clear').disabled = selected().length === 0;
      $('#compare-count').textContent = selected().length ? `已选择 ${selected().length} 项 · 可对比 2–3 项` : '选择 2–3 个期刊或会议进行对比';
      $('#compare-selection').textContent = selected().map(c => c.closest('.venue-card').querySelector('h2').textContent).join(' / ');
    };
    compare.forEach(c => c.addEventListener('change', () => {
      if (selected().length > 3) {c.checked=false;notify('一次最多对比 3 项，请先取消已选项目。');}
      syncCompare();
    }));
    $('#compare-clear').addEventListener('click', () => {compare.forEach(c => {c.checked=false;});syncCompare();});
    syncCompare();
    $('#compare-open').addEventListener('click', () => {
      const container = $('#compare-content'); container.replaceChildren();
      selected().forEach(c => {
        const original = c.closest('.venue-card'), clone = original.cloneNode(true);
        clone.hidden = false; clone.removeAttribute('id'); clone.removeAttribute('data-directory-card'); clone.querySelector('.compare-check').remove();
        container.append(clone);
      });
      dialog.showModal();
      document.documentElement.classList.add('compare-modal-open');
    });
    dialog.addEventListener('close', () => {
      document.documentElement.classList.remove('compare-modal-open');
      $('#compare-open').focus({preventScroll:true});
    });
    dialog.querySelector('[data-close-dialog]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });
  }

  const form = $('#contribution-form');
  if (form) {
    const params = new URLSearchParams(location.search);
    const type = form.elements.type, initial = params.get('type');
    if ([...type.options].some(o => o.value === initial)) type.value = initial;
    const source = form.elements.source;
    const descriptionHint = form.elements.description.placeholder;
    const syncResourceHint = () => {
      form.elements.description.placeholder = type.value === '数据集'
        ? '请附全部论文作者（按原文顺序）、团队与机构、输入模态、任务、规模、划分、开放状态、使用许可及示例图来源。'
        : descriptionHint;
    };
    type.addEventListener('change',syncResourceHint);syncResourceHint();
    for (const key of ['title','source']) {
      if (params.has(key)) form.elements[key].value = params.get(key).slice(0,form.elements[key].maxLength);
    }
    if (initial === '内容勘误' && params.has('source')) {
      form.elements.description.placeholder = '请说明哪里有误、建议如何修改；如有新的官方说明，请一并附上链接。';
      $('#submission-help').textContent = '已带入反馈页面或原始来源，请补充需要更正的内容。';
    }
    source.addEventListener('input', () => source.setCustomValidity(''));
    form.addEventListener('input', () => {
      $('#submission-text').hidden = true;
      $('#submission-actions').hidden = true;
      $('#submission-help').textContent = '内容已修改，请重新生成投稿预览。';
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      let url; try { url = new URL(source.value); } catch { return; }
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) { source.setCustomValidity('请输入不含账号密码的 http 或 https 官方链接'); source.reportValidity(); return; }
      const title = form.elements.title.value.trim(), description = form.elements.description.value.trim();
      if (!title || !description) { notify('请填写名称与简介'); return; }
      const text = `资源类型：${type.value}\n名称：${title}\n官方来源：${url.href}\n\n简介与补充信息：\n${description}\n\n通过多模态信息融合主站整理`;
      $('#submission-text').value = text; $('#submission-text').hidden = false; $('#submission-actions').hidden = false;
      $('#submission-help').textContent = '草稿已生成。请检查来源与内容，再复制或继续提交。';
      $('#submission-github').href = 'https://github.com/MMIFusion/MMIFusion.github.io/issues/new?' + new URLSearchParams({title:`[${type.value}] ${title}`, body:text});
      const preview = $('#submission-text');
      if (matchMedia('(max-width: 900px)').matches) {
        preview.scrollIntoView({behavior:document.documentElement.dataset.motion === 'off' ? 'instant' : 'smooth',block:'center'});
      }
      preview.focus({preventScroll:true});
    });
    $('#submission-copy').addEventListener('click', () => copy($('#submission-text').value));
  }
})();

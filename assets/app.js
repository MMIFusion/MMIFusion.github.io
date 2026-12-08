/* MMIFusion: progressive enhancement. Article links work without JavaScript. */
(() => {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  const missingPageFeedback = $('[data-missing-page-feedback]');
  if (missingPageFeedback) {
    const link = new URL(missingPageFeedback.href);
    const source = new URL(link.searchParams.get('source'));
    source.pathname = location.pathname;
    link.searchParams.set('source', source.href);
    missingPageFeedback.href = link.href;
  }
  const menu = $('.menu-toggle');
  const header = $('.site-header');
  const primaryNav = $('#primary-nav'), headerQR = header?.querySelector('[data-qr-open]');
  const visible = el => Boolean(el?.getClientRects().length);
  const headerLayout = () => visible(menu) ? 'compact' : visible(headerQR) ? 'full' : 'medium';
  const focusHeader = () => [menu,primaryNav?.querySelector('[aria-current]'),primaryNav?.querySelector('a'),header?.querySelector('.brand')]
    .find(visible)?.focus({preventScroll:true});
  // Warm only the HTML of a likely navigation. Normal links still own navigation,
  // history and focus, and a preview does not execute the destination's visit counter.
  if (header && window.HTMLScriptElement?.supports?.('speculationrules') && !navigator.connection?.saveData) {
    const rules = document.createElement('script');
    rules.type = 'speculationrules';
    rules.textContent = JSON.stringify({prefetch: [{
      where: {and: [
        {href_matches: '/*.html'},
        {selector_matches: '.site-navigation nav a:not([aria-current]):not([target])'}
      ]},
      eagerness: matchMedia('(hover: hover) and (pointer: fine)').matches ? 'moderate' : 'conservative'
    }]});
    document.head.append(rules);
  }
  const setMenuOpen = open => {
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? '关闭导航' : '打开导航');
    primaryNav.classList.toggle('open', open);
  };
  const menuIsOpen = () => menu?.getAttribute('aria-expanded') === 'true';
  menu?.addEventListener('click', () => setMenuOpen(!menuIsOpen()));
  let focusedLayout;
  header?.addEventListener('focusin', () => {focusedLayout=headerLayout();});
  header?.addEventListener('focusout', event => {
    if (menuIsOpen() && event.relatedTarget && !header.contains(event.relatedTarget)) setMenuOpen(false);
    // CSS can hide a focused desktop link, the menu button or the QR opener
    // when the window is resized or zoomed. Browsers then leave focus on body.
    if (!event.relatedTarget && !visible(event.target) && focusedLayout !== headerLayout()) {
      requestAnimationFrame(() => {
        if (document.hasFocus() && document.activeElement === document.body &&
            !visible(event.target) && !document.querySelector('dialog[open]')) focusHeader();
      });
    }
  });
  matchMedia('(max-width: 980px)').addEventListener('change', event => {
    if (!event.matches && menuIsOpen()) setMenuOpen(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menuIsOpen()) {
      setMenuOpen(false);
      menu.focus({preventScroll:true});
    }
  });
  document.addEventListener('pointerdown', event => {
    if (menuIsOpen() && !header.contains(event.target)) setMenuOpen(false);
  });
  let toastTimer;
  const toast = (message) => {
    (document.querySelector('dialog[open]') || document.body).append($('#toast'));
    $('#toast').textContent = message;
    $('#toast').classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 2800);
  };
  // The native close event is queued after the dialog has been dismissed.
  // Keep the browser's return focus and any newer choice made in the meantime.
  function restoreDialogFocus(dialog,opener,previous,fallback) {
    const current=document.activeElement;
    if (dialog.open || current===opener || (current && current!==document.body &&
        current!==previous && !dialog.contains(current))) return;
    if (visible(opener)) opener.focus({preventScroll:true});
    else fallback?.();
  }
  // One live region and timer across features, including modal dialogs.
  window.MMIFusionUI = {notify: toast, restoreDialogFocus};
  document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('close', () => {
    if (!dialog.open && dialog.contains($('#toast'))) {
      clearTimeout(toastTimer);
      $('#toast').classList.remove('visible');
      document.body.append($('#toast'));
    }
  }));
  document.addEventListener('click', async event => {
      const button = event.target.closest('button[data-copy]');
      if (!button) return;
      const text = button.dataset.copy;
      try {
        await navigator.clipboard.writeText(text);
        toast(button.dataset.copyFeedback || `已复制：${text}`);
      } catch {
        // Keep the exact value accessible when clipboard permission is unavailable.
        window.prompt('请复制以下内容：', text);
      }
  });

  const qrDialog = $('#wechat-dialog');
  if (qrDialog && typeof qrDialog.showModal === 'function') {
    let qrOpener, previousFocus;
    const closeQR = () => qrDialog.close();
    document.querySelectorAll('[data-qr-open]').forEach(link => {
      link.setAttribute('aria-haspopup', 'dialog');
      link.setAttribute('aria-controls', 'wechat-dialog');
      link.addEventListener('click', event => {
        // Keep normal link behavior for opening in another tab or without JS.
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        qrOpener = link;
        previousFocus = document.activeElement;
        if (menuIsOpen()) setMenuOpen(false);
        qrDialog.showModal();
        document.documentElement.classList.add('qr-modal-open');
      });
    });
    qrDialog.querySelector('[data-qr-close]').addEventListener('click', closeQR);
    qrDialog.addEventListener('close', () => {
      if (qrDialog.open) return;
      document.documentElement.classList.remove('qr-modal-open');
      restoreDialogFocus(qrDialog,qrOpener,previousFocus,focusHeader);
    });
    qrDialog.addEventListener('click', event => {
      if (event.target !== qrDialog) return;
      const bounds = qrDialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeQR();
    });
  }

  const legacyBookmarks = 'mmifusion-bookmarks-v1';
  const bookmarkPrefix = 'mmifusion-bookmark-v2:';
  let saved = new Set();
  const bookmarkButtons = new Map();
  for (const button of document.querySelectorAll('[data-bookmark]')) {
    const id = button.dataset.bookmark;
    if (!bookmarkButtons.has(id)) bookmarkButtons.set(id, []);
    bookmarkButtons.get(id).push(button);
  }
  const syncBookmark = (buttons, id) => {
    const active = saved.has(id);
    for (const button of buttons) {
      if (button.getAttribute('aria-pressed') === String(active) && button.hasAttribute('aria-label')) continue;
      button.setAttribute('aria-pressed', String(active));
      button.setAttribute('aria-label', active ? '取消收藏文章' : '收藏文章');
      button.innerHTML = active ? '★<span>已收藏</span>' : '☆<span>收藏</span>';
    }
  };
  let onBookmarkChange = () => {};
  if (bookmarkButtons.size) {
    const sessionOnly = new Map();
    const setChoice = (selection,id,active) => {
      if (active) selection.add(id); else selection.delete(id);
    };
    const restoreBookmarks = () => {
      const next = new Set();
      try {
        const stored = localStorage.getItem(legacyBookmarks);
        if (stored) {
          let ids;
          try { ids = JSON.parse(stored); } catch { /* Ignore damaged legacy data. */ }
          if (Array.isArray(ids)) {
            for (const id of ids) if (typeof id === 'string') next.add(id);
          }
        }
        for (const key of Object.keys(localStorage)) {
          if (!key.startsWith(bookmarkPrefix)) continue;
          const value = localStorage.getItem(key);
          if (value === '0' || value === '1') setChoice(next,key.slice(bookmarkPrefix.length),value === '1');
        }
      } catch { return; }
      for (const [id,active] of sessionOnly) setChoice(next,id,active);
      const previous = saved;
      saved = next;
      let changed = false;
      for (const id of new Set([...previous, ...next])) {
        if (previous.has(id) === next.has(id)) continue;
        if (bookmarkButtons.has(id)) syncBookmark(bookmarkButtons.get(id), id);
        changed = true;
      }
      if (changed) onBookmarkChange();
    };
    restoreBookmarks();
    bookmarkButtons.forEach(syncBookmark);
    document.addEventListener('click', event => {
      const button = event.target.closest('[data-bookmark]');
      if (!button) return;
      const id = button.dataset.bookmark, active = !saved.has(id);
      setChoice(saved,id,active);
      // One synchronous write per article lets independent tabs save different
      // articles safely. A zero also overrides a bookmark from the old array.
      try {
        localStorage.setItem(bookmarkPrefix+id,active ? '1' : '0');
        sessionOnly.delete(id);
      } catch {
        sessionOnly.set(id,active);
        toast('浏览器无法保存收藏，本次打开期间仍然可用');
      }
      syncBookmark(bookmarkButtons.get(id),id);
      onBookmarkChange();
    });
    addEventListener('storage', event => {
      if (event.key === null || event.key === legacyBookmarks || event.key.startsWith(bookmarkPrefix)) restoreBookmarks();
    });
    addEventListener('pageshow', event => { if (event.persisted) restoreBookmarks(); });
  }

  const collection = $('.collection');
  if (!collection) return;
  const rows = [...collection.querySelectorAll('[data-article-id]')];
  // The same list owns the controls on every page of the archive.
  collection.addEventListener('click', event => {
    const button = event.target.closest('.article-stat-toggle');
    if (!button) return;
    const open = button.closest('.article-stat-wrap').classList.toggle('stats-open');
    button.setAttribute('aria-expanded', String(open));
  });
  collection.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const wrap = event.target.closest('.article-stat-wrap');
    if (!wrap) return;
    wrap.classList.add('stats-dismissed');
    wrap.classList.remove('stats-open');
    wrap.querySelector('.article-stat-toggle')?.setAttribute('aria-expanded', 'false');
  });
  collection.addEventListener('mouseout', event => {
    const title = event.target.closest('.article-title-link');
    if (title && !title.contains(event.relatedTarget)) title.closest('.article-stat-wrap').classList.remove('stats-dismissed');
  });
  collection.addEventListener('focusout', event => {
    const wrap = event.target.closest('.article-stat-wrap');
    if (wrap && !wrap.contains(event.relatedTarget)) wrap.classList.remove('stats-dismissed');
  });
  const search = $('#article-search');
  const topic = $('#topic-filter');
  const venue = $('#venue-filter');
  const venueByLabel = new Map();
  for (const option of venue?.options || []) {
    const labels = [option.value, ...(option.dataset.aliases || '').split(',')].filter(Boolean);
    for (const label of labels) venueByLabel.set(label.toLowerCase(), {name:option.value, labels});
  }
  const sort = $('#sort-order');
  const savedOnly = $('#saved-only');
  const buttons = [...collection.querySelectorAll('[data-section]')];
  let records, state, filtered;
  const pageSize = Number(collection.dataset.pageSize);
  const norm = (text) => String(text).normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, ' ').trim();

  const loadState = () => {
    const params = new URLSearchParams(location.search);
    const validSection = buttons.some(button => button.dataset.section === params.get('section'));
    const validOption = (select, value) => select && [...select.options].some(option => option.value === value);
    return {
      query: params.get('q') || '',
      saved: params.get('saved') === '1',
      section: validSection ? params.get('section') : '',
      topic: validOption(topic, params.get('topic')) ? params.get('topic') : '',
      venue: venueByLabel.get((params.get('venue') || '').toLowerCase())?.name || '',
      sort: params.get('sort') === 'oldest' ? 'oldest' : 'newest',
      page: Math.max(1, Number.parseInt(params.get('page'), 10) || 1),
    };
  };
  const syncControls = () => {
    if (search) search.value = state.query;
    if (savedOnly) savedOnly.checked = state.saved;
    if (topic) topic.value = state.topic;
    if (venue) venue.value = state.venue;
    if (sort) sort.value = state.sort;
    buttons.forEach(button => {
      const active = button.dataset.section === state.section;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  };
  const summary = collection.querySelector('.result-summary');
  const hasSavedInCollection = () => records.some(({article}) => saved.has(article.id));
  const saveState = action => {
    const params = new URLSearchParams(location.search);
    for (const [key, value] of Object.entries({
      q:state.query, section:state.section, topic:state.topic, venue:state.venue,
      saved:state.saved ? '1' : '', sort:state.sort === 'newest' ? '' : state.sort,
      page:state.page > 1 ? String(state.page) : '',
    })) {
      if (value) params.set(key,value); else params.delete(key);
    }
    const suffix = params.toString();
    const fragment = action === 'push' ? '#'+summary.id : location.hash;
    const target = location.pathname + (suffix ? `?${suffix}` : '') + fragment;
    if (target !== location.pathname + location.search + location.hash) {
      if (action === 'push') history.pushState(null, '', target);
      else history.replaceState(history.state, '', target);
    }
  };
  const render = (historyAction = 'replace') => {
    const terms = norm(state.query).split(' ').filter(Boolean);
    filtered = records.filter(({article, searchable}) =>
      (!state.saved || saved.has(article.id)) &&
      (!state.section || article.section === state.section) &&
      (!state.topic || article.topics.includes(state.topic)) &&
      (!state.venue || article.venue === state.venue) &&
      terms.every(term => searchable.includes(term))
    ).sort((a, b) => state.sort === 'oldest' ? a.article.date.localeCompare(b.article.date) : b.article.date.localeCompare(a.article.date));
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    state.page = Math.min(state.page, totalPages);
    const selected = filtered.slice((state.page - 1) * pageSize, state.page * pageSize);
    const list = $('#article-list'), displayed = [...list.children];
    if (displayed.length !== selected.length || displayed.some((node,index) => node !== selected[index].node)) list.replaceChildren(...selected.map(record => record.node));
    $('#empty-results').hidden = filtered.length > 0;
    if (!filtered.length) {
      const [title, hint, action] = !state.saved
        ? ['没有找到匹配的文章', '试试方法名、研究方向，或缩短关键词。', '清除筛选']
        : hasSavedInCollection()
          ? ['当前筛选下暂无收藏', '清除其他筛选条件，即可查看本栏已收藏的文章。', '查看本栏收藏']
          : ['本栏还没有收藏的文章', '浏览文章时，点击旁边的星标即可加入收藏。收藏保存在当前浏览器。', '浏览本栏文章'];
      $('#empty-results h3').textContent = title;
      $('#empty-results p').textContent = hint;
      $('#empty-results [data-reset]').textContent = action;
    }
    $('#result-count').textContent = totalPages > 1
      ? `共 ${filtered.length} 篇文章 · 第 ${state.page} / ${totalPages} 页` : `共 ${filtered.length} 篇文章`;
    $('#pagination').hidden = filtered.length <= pageSize;
    $('#page-info').textContent = `${state.page} / ${totalPages}`;
    $('#prev-page').disabled = state.page === 1;
    $('#next-page').disabled = state.page === totalPages;
    syncControls();
    if (historyAction) saveState(historyAction);
  };
  const reset = (keepSaved = false) => {
    state = {query:'',section:'',topic:'',venue:'',sort:'newest',page:1,saved:keepSaved};
    render();
  };
  try {
    // Search metadata travels with the original article rows, so filtering works
    // immediately and offline without downloading the entire article JSON again.
    records = rows.map(node => {
      const journal = venueByLabel.get(node.dataset.articleVenue.toLowerCase());
      const article = {id:node.dataset.articleId,venue:journal?.name || node.dataset.articleVenue,
        topics:JSON.parse(node.dataset.articleTopics),date:node.querySelector('time').dateTime,
        section:node.querySelector('.article-date>span').textContent,
        title:node.querySelector('h3 a').firstChild.textContent};
      return {node,article,searchable:norm([article.title,article.section,...(journal?.labels || [article.venue]),...article.topics].join(' '))};
    });
    state = loadState();
    render();
    onBookmarkChange = () => {
      if (!state.saved) return;
      const focused = document.activeElement;
      const priorIndex = [...$('#article-list').children].indexOf(focused.closest('.article-row'));
      render();
      if (priorIndex >= 0 && !focused.isConnected) {
        const remaining = $('#article-list').children;
        const next = remaining[Math.min(priorIndex, remaining.length-1)];
        (next?.querySelector('[data-bookmark]') || savedOnly)?.focus();
      }
    };
    savedOnly?.addEventListener('change', () => { state.saved = savedOnly.checked; state.page = 1; render(); });
    search?.addEventListener('input', () => { state.query = search.value; state.page = 1; render(); });
    topic?.addEventListener('change', () => { state.topic = topic.value; state.page = 1; render(); });
    venue?.addEventListener('change', () => { state.venue = venue.value; state.page = 1; render(); });
    sort?.addEventListener('change', () => { state.sort = sort.value; state.page = 1; render(); });
    buttons.forEach(button => button.addEventListener('click', () => { state.section = button.dataset.section; state.page = 1; render(); }));
    $('#reset-filters')?.addEventListener('click', () => reset());
    $('[data-reset]')?.addEventListener('click', () => {
      const keepSaved = state.saved && hasSavedInCollection();
      reset(keepSaved);
      summary.focus();
    });
    for (const [id, step] of [['prev-page', -1], ['next-page', 1]]) {
      $(`#${id}`).addEventListener('click', () => {
        state.page += step;
        render('push');
        summary.focus({preventScroll:true});
        summary.scrollIntoView({behavior:document.documentElement.dataset.motion === 'off'?'instant':'smooth',block:'start'});
      });
    }
    addEventListener('popstate', () => { state = loadState(); render(null); });
    document.addEventListener('keydown', (event) => {
      if (event.key === '/' && !event.isComposing && !event.metaKey && !event.ctrlKey && !event.altKey && !document.querySelector('dialog[open]') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) {
        event.preventDefault();
        search?.focus();
      }
    });
  } catch {
    // The server-rendered complete article archive remains readable.
    $('#article-list').replaceChildren(...rows);
    $('.collection-controls')?.setAttribute('hidden', '');
    $('#result-count').textContent = `共 ${rows.length} 篇文章 · 完整目录模式`;
    const message = document.createElement('p');
    message.className = 'small-note';
    message.textContent = '搜索暂时不可用，仍可浏览下方完整目录并点击阅读。刷新页面可重试。';
    $('.result-summary').after(message);
  } finally {
    collection.classList.add('archive-ready');
  }
})();

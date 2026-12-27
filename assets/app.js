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
    const config=document.querySelector('script[data-nav-prefetch]')?.dataset.navPrefetch;
    if(config)rules.textContent=matchMedia('(hover: hover) and (pointer: fine)').matches
      ? config : config.replace('"moderate"','"conservative"');
    if(config)document.head.append(rules);
  }
  const closeMenu = () => {
    menu.setAttribute('aria-expanded','false');
    menu.setAttribute('aria-label','打开导航');
  };
  const menuIsOpen = () => menu?.getAttribute('aria-expanded') === 'true';
  let focusedLayout;
  header?.addEventListener('focusin', () => {focusedLayout=headerLayout();});
  header?.addEventListener('focusout', event => {
    if (menuIsOpen() && event.relatedTarget && !header.contains(event.relatedTarget)) closeMenu();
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
    if (!event.matches && menuIsOpen()) closeMenu();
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
  // A dialog's queued "close" may arrive after Back, Forward and Escape.
  // Only explicit dismissal requests may consume a history entry. Keep the
  // background inert until the browser has completed that one traversal.
  function bindComparisonDismiss(dialog,button,fragment,marker,onShared){
    let returning=false;
    let origin=null;
    const dismiss=()=>{
      if(!dialog.open||returning)return;
      const active=location.hash===fragment;
      if(active&&history.state?.[marker]&&history.length>1){
        returning=true;
        history.back();
        return;
      }
      dialog.close();
      if(active)onShared();
    };
    addEventListener('popstate',()=>{returning=false;});
    addEventListener('pageshow',()=>{returning=false;});
    button.addEventListener('click',dismiss);
    dialog.addEventListener('cancel',event=>{event.preventDefault();dismiss();});
    dialog.addEventListener('click',event=>{
      if(event.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dismiss();
    });
    // A directory opened via a deep link still has its original fragment
    // after the reader scrolls away. Back may otherwise jump to that card.
    addEventListener('hashchange',event=>{
      const saved=origin;
      if(saved?.href!==location.href || new URL(event.oldURL).hash!==fragment)return;
      // Let the directory restore its filters and page before positioning it.
      requestAnimationFrame(()=>{
        if(saved!==origin || dialog.open || location.href!==saved.href || !visible(saved.opener))return;
        window.scrollTo({top:saved.y,behavior:'instant'});
        saved.opener.focus({preventScroll:true});
      });
    });
    return (url,opener)=>{
      origin=location.hash ? {href:location.href,y:scrollY,opener} : null;
      history.pushState({...history.state,[marker]:true},'',url);
    };
  }
  // 输入法选字期间不清空列表或改写地址。取消选字也保留当前页。
  function bindSearchInput(input,apply) {
    let initial;
    input.addEventListener('compositionstart',()=>{initial=input.value;});
    input.addEventListener('compositionend',()=>{
      const changed=input.value!==initial;
      initial=undefined;
      if(changed)apply();
    });
    input.addEventListener('input',event=>{
      if(!event.isComposing && initial===undefined)apply();
    });
  }
  // 只压紧方法名、出版机构缩写与年份之间的分隔符，避免把标题中无关的词拼成命中项。
  const paperKey = text => text
    .replace(/([a-z0-9])[_\p{Dash_Punctuation}−]+(?=[a-z0-9])/gu,'$1')
    .replace(/\b(acm|ieee)\s+(?=[a-z]+\s*20\d{2}\b)/g,'$1')
    .replace(/([a-z])\s+(?=20\d{2}\b)/g,'$1');
  // 同一模态对有多种连写、顺序和连接词，两个关键词都要出现在结果中。
  const ir='(?:ir|infrared)',vis='(?:vis|visible(?:\\s+light)?)';
  const join='(?:\\s+and\\s+|[\\s+&/_\\p{Dash_Punctuation}与和]+)';
  const irVis=new RegExp('(^|\\s)(?:'+ir+join+vis+'|'+vis+join+ir+')'+
    '(\\s+(?:image\\s+)?fusion|\\s*(?:图像)?融合)?(?=$|\\s)','giu');
  const modalityQuery = text => text.replace(
    /(?:红外光?(?:图像)?[\s与和及、/+_\p{Dash_Punctuation}]*可见光|可见光(?:图像)?[\s与和及、/+_\p{Dash_Punctuation}]*红外光?)(?:图像(?=融合))?/gu,
    ' 红外 可见光 ').replace(irVis,
    (_,start,fusion)=>start+'红外 可见光'+(fusion?' 融合':'')).trim();
  // 三个十进制通道与三枚 HEX 短色号分开处理。全角标点和空格写法也能从绘图软件粘贴。
  function rgbHex(value){
    const s=value.normalize('NFKC').trim();
    const inside=/^rgb\(([^()]*)\)$/i.exec(s)?.[1].trim();
    const raw=inside??s;
    if(!/^\d{1,3}(?:\s*,\s*\d{1,3}){2}$/.test(raw) && !(inside && /^\d{1,3}(?:\s+\d{1,3}){2}$/.test(inside)))return null;
    const channels=raw.split(/\s*,\s*|\s+/).map(Number);
    return channels.every(n=>n<=255)?'#'+channels.map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase():null;
  }
  // 初始化前合并一次早于脚本的输入，避免覆盖链接中的其他条件或污染后退历史。
  function applyEarlyFilters(fields, prefix='', hash=location.hash) {
    const edits=fields.filter(([,field])=>field?.hasAttribute('data-early-edit'));
    if(!edits.length)return;
    const url=new URL(location.href);
    for(const [key,field] of edits){
      field.removeAttribute('data-early-edit');
      const value=field.type==='checkbox' ? (field.checked?'1':'') : field.value;
      if(value)url.searchParams.set(prefix+key,value);
      else url.searchParams.delete(prefix+key);
    }
    url.searchParams.delete(prefix+'page');
    url.hash=hash;
    history.replaceState(history.state,'',url);
  }
  window.MMIFusionUI = {notify: toast, restoreDialogFocus, bindComparisonDismiss, bindSearchInput, applyEarlyFilters, paperKey, modalityQuery, rgbHex};
  document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('close', () => {
    if (!dialog.open && dialog.contains($('#toast'))) {
      clearTimeout(toastTimer);
      $('#toast').classList.remove('visible');
      document.body.append($('#toast'));
    }
  }));
  // A one-line prompt loses TSV/Markdown row breaks. Build the manual copy
  // surface only when the clipboard fails and discard its contents on close.
  function manualCopy(text,button) {
    const owner=button.closest('dialog');
    if (!button.isConnected || (owner && !owner.open)) return;
    if (!/[\r\n]/.test(text) || typeof HTMLDialogElement==='undefined') {
      window.prompt('请复制以下内容：',text);return;
    }
    const dialog=document.createElement('dialog');
    dialog.className='manual-copy';dialog.setAttribute('aria-label','手动复制');
    const head=document.createElement('div'),title=document.createElement('h2'),close=document.createElement('button');
    title.textContent='手动复制';head.className='quick-heading';
    close.type='button';close.textContent='×';close.className='quick-close';close.setAttribute('aria-label','关闭手动复制');
    const note=document.createElement('p'),field=document.createElement('textarea');
    note.textContent='浏览器未允许直接复制。请复制下方选中的内容，保留表格换行。';
    field.setAttribute('aria-label','待复制的内容');field.readOnly=true;field.spellcheck=false;field.value=text;
    head.append(title,close);dialog.append(head,note,field);
    const dismiss=()=>dialog.close();
    close.addEventListener('click',dismiss);
    owner?.addEventListener('close',dismiss);
    dialog.addEventListener('close',()=>{
      owner?.removeEventListener('close',dismiss);
      dialog.remove();
      if(button.isConnected && (!owner||owner.open))button.focus({preventScroll:true});
    },{once:true});
    document.body.append(dialog);dialog.showModal();field.focus({preventScroll:true});field.select();
  }
  document.addEventListener('click', async event => {
      const button = event.target.closest('button[data-copy]');
      if (!button) return;
      const text = button.dataset.copy;
      try {
        await navigator.clipboard.writeText(text);
        toast(button.dataset.copyFeedback || `已复制：${text}`);
      } catch {
        manualCopy(text,button);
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
        if (menuIsOpen()) closeMenu();
        qrDialog.showModal();
        // A sticky close button can keep a reopened dialog scrolled to the second code.
        qrDialog.scrollTop = 0;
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
  let addBookmarks;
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
    function writeBookmark(id,active) {
      setChoice(saved,id,active);
      // One synchronous write per article lets independent tabs save different
      // articles safely. A zero also overrides a bookmark from the old array.
      try {
        localStorage.setItem(bookmarkPrefix+id,active ? '1' : '0');
        sessionOnly.delete(id);
      } catch {
        sessionOnly.set(id,active);
      }
      syncBookmark(bookmarkButtons.get(id),id);
      return !sessionOnly.has(id);
    }
    addBookmarks=ids=>{
      let added=0, temporary=0;
      for(const id of ids) {
        if(!bookmarkButtons.has(id) || saved.has(id)) continue;
        if(!writeBookmark(id,true)) temporary++;
        added++;
      }
      if(added) onBookmarkChange();
      return {added,temporary};
    };
    document.addEventListener('click', event => {
      const button = event.target.closest('[data-bookmark]');
      if (!button) return;
      const id = button.dataset.bookmark;
      if(!writeBookmark(id,!saved.has(id))) toast('浏览器无法保存收藏，本次打开期间仍然可用');
      onBookmarkChange();
    });
    let syncTimer;
    addEventListener('storage', event => {
      if (event.key === null || event.key === legacyBookmarks || event.key.startsWith(bookmarkPrefix)) {
        // A backup merge can send hundreds of events to each sibling tab.
        clearTimeout(syncTimer);
        syncTimer=setTimeout(restoreBookmarks,30);
      }
    });
    addEventListener('pageshow', event => { if (event.persisted) restoreBookmarks(); });
  }

  const collection = $('.collection');
  if (!collection) return;
  const rows = [...collection.querySelectorAll('[data-article-id]')];
  // 浮层只在进入标题时测量，避开置顶导航和视口底边。触屏仍在原位展开。
  const hoverStats = matchMedia('(hover:hover) and (pointer:fine)');
  const navigation = $('.navigation-surface');
  function positionStats(event) {
    const title = event.target.closest('.article-title-link');
    if (!title || !hoverStats.matches || title.contains(event.relatedTarget)) return;
    const wrap = title.closest('.article-stat-wrap');
    const panel = wrap?.querySelector('.article-stat-panel');
    if (!panel) return;
    const rect = wrap.getBoundingClientRect();
    const below = innerHeight - rect.bottom;
    const above = rect.top - navigation.getBoundingClientRect().bottom;
    wrap.classList.toggle('stats-above',below < panel.offsetHeight + 18 && above > below);
  }
  collection.addEventListener('pointerover',positionStats);
  collection.addEventListener('focusin',positionStats);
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
  const pageJumps = collection.querySelectorAll('#archive-page, #page-info');
  const pageSizeLabel = collection.dataset.scope === 'all' ? ` · 每页 ${pageSize} 篇` : '';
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
    const terms = modalityQuery(norm(state.query)).split(/\s+/).filter(Boolean).map(term=>[term,paperKey(term)]);
    filtered = records.filter(({article, searchable, identifiers}) =>
      (!state.saved || saved.has(article.id)) &&
      (!state.section || article.section === state.section) &&
      (!state.topic || article.topics.includes(state.topic)) &&
      (!state.venue || article.venue === state.venue) &&
      terms.every(([term,key]) => searchable.includes(term) || identifiers.includes(key))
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
      const wider=$('#empty-results .archive-global');
      wider.hidden=!state.query.trim() || state.saved;
      if(!wider.hidden) wider.href='resources.html?'+new URLSearchParams({q:state.query.trim()})+'#resource-search';
    }
    $('#result-count').textContent = totalPages > 1
      ? `共 ${filtered.length} 篇文章${pageSizeLabel} · 第 ${state.page} / ${totalPages} 页` : `共 ${filtered.length} 篇文章`;
    $('#pagination').hidden = filtered.length <= pageSize;
    for (const jump of pageJumps) {
      if (jump.options.length!==totalPages) jump.replaceChildren(...Array.from({length:totalPages},(_,i)=>
        new Option(`${i+1} / ${totalPages}`,String(i+1))));
      if (totalPages===1) jump.options[0].text=filtered.length?'1 / 1':'—';
      jump.value=String(state.page);
      jump.disabled=totalPages===1;
    }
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
      const searchable=norm([article.title,article.section,...(journal?.labels || [article.venue]),...article.topics,node.dataset.articleAliases].join(' '));
      return {node,article,searchable,identifiers:paperKey(searchable)};
    });
    applyEarlyFilters([['q',search],['topic',topic],['venue',venue],['sort',sort],['saved',savedOnly]]);
    state = loadState();
    render();
    if ($('#reading-list')) {
      const catalogue=new Map(records.map(({node,article})=>[article.id,{...article,url:node.querySelector('h3 a').href}]));
      window.MMIFusionUI.readingList={
        entries:()=>[...catalogue.values()].filter(article=>saved.has(article.id)),
        lookup:id=>catalogue.get(id), contains:id=>saved.has(id),
        merge:addBookmarks,
        show:()=>{reset(true);summary.focus({preventScroll:true});summary.scrollIntoView({block:'start'});}
      };
    }
    onBookmarkChange = () => {
      if ($('#reading-list')) collection.dispatchEvent(new Event('reading-list-change'));
      if (!state.saved) return;
      const focused = document.activeElement;
      const priorIndex = [...$('#article-list').children].indexOf(focused.closest('.article-row'));
      const rect = priorIndex >= 0 && focused.getBoundingClientRect();
      const wasVisible = rect && rect.top < innerHeight &&
        rect.bottom > $('.navigation-surface').getBoundingClientRect().bottom;
      render();
      if (priorIndex < 0 || document.activeElement !== document.body) return;
      // A cross-tab update can detach and reinsert the same row. Restore its
      // control without pulling readers back to a row they scrolled past.
      if (focused.isConnected) {
        focused.focus({preventScroll:true});
        if (wasVisible) focused.scrollIntoView({block:'nearest',behavior:'instant'});
      } else {
        const remaining = $('#article-list').children;
        const next = remaining[Math.min(priorIndex, remaining.length-1)];
        (next?.querySelector('[data-bookmark]') || savedOnly)?.focus();
      }
    };
    savedOnly?.addEventListener('change', () => { state.saved = savedOnly.checked; state.page = 1; render(); });
    if (search) bindSearchInput(search, () => { state.query = search.value; state.page = 1; render(); });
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
    const turnPage=next=>{
      // 长列表从底部翻页时直接定位，避免快速扫过刚替换的几十行文章。
      const nearTop=Math.abs(summary.getBoundingClientRect().top)<innerHeight;
      state.page=next;
      render('push');
      summary.focus({preventScroll:true});
      const smooth=nearTop && document.documentElement.dataset.motion!=='off';
      summary.scrollIntoView({behavior:smooth?'smooth':'instant',block:'start'});
    };
    $('#prev-page').addEventListener('click',()=>turnPage(state.page-1));
    $('#next-page').addEventListener('click',()=>turnPage(state.page+1));
    for (const jump of pageJumps) jump.addEventListener('change',event=>turnPage(Number(event.target.value)));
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

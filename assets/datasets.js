/* Progressive enhancement: the complete resource archive is already in the HTML. */
(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const library = $('[data-dataset-catalog]');
  if (!library) return;
  const dialog = $('#dataset-dialog'), root = document.documentElement;
  if (typeof dialog.showModal !== 'function') {
    root.classList.add('catalog-static');
    return;
  }
  const search = $('#dataset-search'), task = $('#dataset-task'), sort = $('#dataset-sort');
  const categories = [...document.querySelectorAll('[data-dataset-category]')];
  const norm = text => String(text).normalize('NFKC').toLocaleLowerCase().replace(/\s+/g,' ').trim();
  // Readers often type an identifier without the separators in its printed name.
  // Keep this normalization limited to names so unrelated prose is not joined.
  const nameKey = text => text.replace(/[\s_\p{Dash_Punctuation}−]+/gu,'');
  const records = [...document.querySelectorAll('[data-dataset-id]')].map(node => ({
    node, id:node.dataset.datasetId, name:node.dataset.name, title:node.dataset.title,
    category:node.dataset.category, task:node.dataset.task, year:Number(node.dataset.year),
    order:Number(node.dataset.order), nameKey:nameKey(norm(node.dataset.name)), searchable:norm(node.dataset.search)
  }));
  const byId = new Map(records.map(record => [record.id,record]));
  records.forEach(record => {
    record.profile = record.node.querySelector('.dataset-profile');
    record.profile.remove();
  });
  const pageSize = 12, results = $('#dataset-results');
  let nameOrder;
  const readState = () => {
    const params = new URLSearchParams(location.search), category = params.get('category') || '';
    const selectedCategory = categories.some(b => b.dataset.datasetCategory === category) ? category : '';
    const selectedTask = params.get('task') || '';
    return {q:params.get('q') || '', category:selectedCategory,
      task:records.some(r => r.task === selectedTask && (!selectedCategory || r.category === selectedCategory)) ? selectedTask : '',
      sort:['name','year'].includes(params.get('sort')) ? params.get('sort') : 'source',
      page:Math.min(Math.ceil(records.length/pageSize),Math.max(1,Number.parseInt(params.get('page'),10)||1))};
  };
  let state = readState();
  let lastCategory;
  const saveState = (hash = location.hash) => {
    const params = new URLSearchParams(location.search);
    for (const key of ['q','category','task','sort','page']) params.delete(key);
    for (const key of ['q','category','task']) if (state[key]) params.set(key,state[key]);
    if (state.sort !== 'source') params.set('sort',state.sort);
    if (state.page > 1) params.set('page',state.page);
    if (hash.startsWith('#dataset=') && !byId.has(hashId())) {
      hash = '#catalog';
      $('#dataset-message').hidden = true;
    }
    const target = location.pathname+(params.size?'?'+params:'')+hash;
    if (target !== location.pathname+location.search+location.hash) history.replaceState(history.state,'',target);
  };
  const syncControls = () => {
    search.value = state.q; sort.value = state.sort;
    if (state.category !== lastCategory) {
      const tasks = [...new Set(records.filter(r => !state.category || r.category === state.category).map(r => r.task))];
      if (!tasks.includes(state.task)) state.task = '';
      task.replaceChildren(new Option('全部任务',''),...tasks.map(value => new Option(value,value)));
      lastCategory = state.category;
    }
    task.value = state.task;
    categories.forEach(button => button.setAttribute('aria-pressed',String(button.dataset.datasetCategory === state.category)));
  };
  const render = (save = true, target = null) => {
    syncControls();
    const query = norm(state.q), exactName = nameKey(query);
    const terms = (window.MMIFusionUI?.modalityQuery(query) ?? query).split(/\s+/).filter(Boolean).map(text=>[text,nameKey(text)]);
    let ordered = records;
    if (state.sort === 'name') {
      if (!nameOrder) {
        const compareNames = new Intl.Collator('en',{numeric:true}).compare;
        nameOrder = [...records].sort((a,b)=>compareNames(a.name,b.name) || a.order-b.order);
      }
      ordered = nameOrder;
    }
    const matches = ordered.filter(r => (!state.category || r.category === state.category) && (!state.task || r.task === state.task) && terms.every(([text,key]) => r.searchable.includes(text) || (key && r.nameKey.includes(key))));
    if (state.sort === 'year') matches.sort((a,b)=>b.year-a.year || a.order-b.order);
    else if (state.sort === 'source' && exactName) {
      // An exact dataset should precede papers which merely mention it.
      matches.sort((a,b)=>Number(b.nameKey===exactName)-Number(a.nameKey===exactName));
    }
    const targetIndex = target ? matches.indexOf(target) : -1;
    if (targetIndex >= 0) state.page = Math.max(state.page,Math.floor(targetIndex/pageSize)+1);
    state.page = Math.min(state.page,Math.max(1,Math.ceil(matches.length/pageSize)));
    const visible = matches.slice(0,state.page*pageSize);
    // 只在原有卡片顺序未变时追加，避免中断旧卡片中正在加载的示例图。
    const displayed = [...results.children];
    const sameStart = displayed.length <= visible.length && displayed.every((node,i)=>node===visible[i].node);
    const added = (sameStart ? visible.slice(displayed.length) : visible).map(r=>r.node);
    if (!sameStart) results.replaceChildren(...added);
    else if (added.length) results.append(...added);
    added.forEach(bindImageErrors);
    $('#dataset-empty').hidden = matches.length > 0;
    $('#dataset-result-count').textContent = `找到 ${matches.length} 项资源 / ${records.length} 项收录`;
    $('#dataset-load-status').textContent = matches.length ? `已显示 ${visible.length} / ${matches.length} 项资源` : '';
    $('#dataset-more').hidden = visible.length >= matches.length;
    if (save) saveState(location.hash.startsWith('#dataset-card-') ? '#catalog' : location.hash);
    return targetIndex >= 0;
  };
  const reset = () => {state={q:'',category:'',task:'',sort:'source',page:1};render();};
  categories.forEach(button => button.addEventListener('click', () => {
    state.category = button.dataset.datasetCategory; state.page = 1; render();
    // The category list can stay pinned while the reader is several cards down.
    // On narrow screens the same controls sit above the results instead.
    const first = $('#dataset-results h3 a') || $('#dataset-empty');
    const rect = first.getBoundingClientRect();
    const top = $('.navigation-surface').getBoundingClientRect().bottom;
    if (rect.top >= top && rect.bottom <= innerHeight) return;
    const count = $('#dataset-result-count');
    count.focus({preventScroll:true});
    count.scrollIntoView({block:'start',behavior:'instant'});
  }));
  const searchCatalog=()=>{state.q=search.value;state.page=1;render();};
  if (window.MMIFusionUI?.bindSearchInput) window.MMIFusionUI.bindSearchInput(search,searchCatalog);
  else search.addEventListener('input',searchCatalog);
  task.addEventListener('change', () => {state.task=task.value;state.page=1;render();});
  sort.addEventListener('change', () => {state.sort=sort.value;state.page=1;render();});
  document.querySelectorAll('[data-dataset-reset]').forEach(button => button.addEventListener('click', () => {
    reset();
    if (button.closest('#dataset-empty')) search.focus();
  }));
  $('#dataset-more').addEventListener('click', () => {
    const previous = results.childElementCount;
    state.page++; render();
    const next = results.children[previous];
    if (next) {
      next.querySelector('h3 a').focus({preventScroll:true});
      next.scrollIntoView({block:'start',behavior:root.dataset.motion === 'off'?'instant':'smooth'});
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !event.isComposing && !document.querySelector('dialog[open]') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) {
      event.preventDefault();search.focus();
    }
  });

  const boundImages = new WeakSet();
  const bindImageErrors = container => container.querySelectorAll('img').forEach(img => {
    if (boundImages.has(img)) return;
    boundImages.add(img);
    const imageLink = img.parentElement;
    const actions = img.closest('figure')?.querySelector('figcaption') || img.closest('.catalog-card')?.querySelector('.catalog-card-links');
    let notice, retry, attempts = 0;
    function failed() {
      // A filtered-out card can finish loading before it returns to the list.
      if (!actions) return;
      if (!notice) {
        notice = document.createElement('span');
        notice.className = 'dataset-image-error';
        img.after(notice);
        retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'text-link dataset-image-retry';
        retry.setAttribute('aria-label','重新加载'+img.alt);
        actions.append(retry);
        retry.addEventListener('click', () => {
          if (retry.getAttribute('aria-disabled') === 'true') return;
          retry.setAttribute('aria-disabled','true');
          notice.textContent = '正在加载示例图…';
          const url = new URL(img.src);
          url.searchParams.set('retry',String(++attempts));
          img.loading = 'eager';
          img.src = url.href;
        });
      }
      img.hidden = true;
      notice.textContent = '示例图暂未加载';
      retry.textContent = '重试预览';
      retry.removeAttribute('aria-disabled');
    }
    img.addEventListener('error',failed);
    img.addEventListener('load', () => {
      if (!notice) return;
      if (document.activeElement === retry) imageLink.focus({preventScroll:true});
      img.hidden = false;
      notice.remove(); retry.remove(); notice = retry = null;
    });
    if (img.complete && !img.naturalWidth) failed();
  });
  let selected = null, opener = null, closingFromHistory = false, returning = false;
  const hashId = () => {try {return location.hash.startsWith('#dataset=') ? decodeURIComponent(location.hash.slice(9)) : null;} catch {return null;}};
  const copyLink = $('[data-dataset-copy]'), copyLabel = copyLink.textContent;
  const openDetail = (id, push = false, trigger = null) => {
    const record = byId.get(id);
    if (!record) return false;
    if (dialog.open && selected?.id === id) return true;
    selected = record;
    copyLink.textContent = copyLabel;
    const triggers = [...record.node.querySelectorAll('[data-dataset-open]')];
    if (trigger) opener = trigger;
    else if (history.state?.datasetDetail === id) {
      // After a reload the browser still has the detail entry, but its original
      // DOM trigger is gone. Older entries fall back to the card title.
      opener = triggers[history.state.datasetTrigger] || triggers[0];
    } else opener = null;
    $('#dataset-dialog-title').textContent = record.name;
    $('#dataset-dialog-subtitle').textContent = record.title;
    const profile = record.profile.cloneNode(true);
    $('#dataset-dialog-content').replaceChildren(profile);
    bindImageErrors(profile);
    if (push && hashId() !== id) {
      // When continuing from a previously shared card, Back should point to the
      // card just opened, even after reloading inside the dialog.
      if (location.hash.startsWith('#dataset-card-')) saveState('#'+record.node.id);
      history.pushState({...history.state, datasetDetail:id, datasetTrigger:triggers.indexOf(trigger)},'',location.pathname+location.search+'#dataset='+encodeURIComponent(id));
    }
    if (!dialog.open) {closingFromHistory=false;dialog.showModal();}
    root.classList.add('dataset-modal-open');dialog.scrollTop=0;
    if (root.dataset.motion !== 'off' && dialog.animate) dialog.animate([{opacity:.4,transform:'translateY(10px)'},{opacity:1,transform:'translateY(0)'}],{duration:220,easing:'ease-out'});
    return true;
  };
  document.querySelectorAll('[data-dataset-open]').forEach(link => link.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();openDetail(link.dataset.datasetOpen,true,link);
  }));
  const ownsDetailEntry = () => history.length > 1 && !!selected && history.state?.datasetDetail === selected.id && hashId() === selected.id;
  const dismiss = () => {
    if (!ownsDetailEntry()) {dialog.close();return;}
    // Keep the directory inert until Back has actually restored its history entry.
    if (returning) return;
    returning = true;
    history.back();
  };
  $('[data-dataset-close]').addEventListener('click',dismiss);
  dialog.addEventListener('cancel',event=>{event.preventDefault();dismiss();});
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) dismiss();
  });
  const returnToCatalog = record => {
    // A direct link has no opener. Reveal its position within the active result set.
    const found = render(false,record);
    const target = found ? (record.node.contains(opener) ? opener : record.node.querySelector('h3 a')) : $('#dataset-result-count');
    saveState('#'+(found ? record.node.id : target.id));
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'center',behavior:'instant'});
  };
  dialog.addEventListener('close', () => {
    // A queued close event may arrive after another deep link has reopened the dialog.
    if (dialog.open) return;
    const record = selected, owned = ownsDetailEntry();
    root.classList.remove('dataset-modal-open');selected=null;
    if (opener?.isConnected) opener.focus({preventScroll:true});
    if (closingFromHistory) {closingFromHistory=false;return;}
    if (owned) history.back();
    else if (location.hash.startsWith('#dataset=') && record) returnToCatalog(record);
  });
  copyLink.addEventListener('click', async () => {
    if (!selected) return;
    const record=selected, url=new URL('datasets.html',location.href);
    url.hash='dataset='+record.id;
    try {await navigator.clipboard.writeText(url.href);}
    catch {
      if(dialog.open && selected===record){
        copyLink.textContent=copyLabel;
        window.prompt('请复制条目链接：',url.href);
      }
      return;
    }
    if(!dialog.open || selected!==record)return;
    if(window.MMIFusionUI)window.MMIFusionUI.notify('数据条目链接已复制，可以直接分享。');
    else copyLink.textContent='条目链接已复制';
  });
  const syncHash = () => {
    returning=false;
    const id = hashId(), message = $('#dataset-message');message.hidden=true;
    if (id && openDetail(id)) return;
    if (dialog.open) {closingFromHistory=true;dialog.close();}
    if (location.hash.startsWith('#dataset-card-')) {
      let cardId;
      try {cardId = decodeURIComponent(location.hash.slice('#dataset-card-'.length));} catch {return;}
      const record = byId.get(cardId);
      if (record) returnToCatalog(record);
    }
    if (location.hash.startsWith('#dataset=')) {
      message.textContent='没有找到这个数据条目，请通过名称、任务或作者搜索。';message.hidden=false;
      message.focus({preventScroll:true});
      message.scrollIntoView({block:'center',behavior:'instant'});
    }
  };
  addEventListener('popstate', () => {state=readState();render(false);syncHash();});
  addEventListener('hashchange', syncHash);
  render(false);
  library.classList.add('catalog-ready');
  document.querySelectorAll('[data-catalog-controls]').forEach(element => {element.hidden=false;});
  bindImageErrors(library);
  syncHash();
  // Keep ordinary search and full profiles available if the optional
  // comparison controls cannot load.
  window.MMIFusionCompareDatasets?.({library,records,byId,bindImageErrors});
})();

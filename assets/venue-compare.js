(() => {
  const grid = document.querySelector('.venue-grid');
  if (!grid || !window.MMIFusionUI?.bindComparisonDismiss) return;
  const boxes = new Map(Array.from(grid.querySelectorAll('[data-compare]'), box => [box.dataset.compare, box]));
  const checked = new Set();
  const bar = document.querySelector('.comparison-bar');
  const manage = bar.querySelector('#compare-manage');
  const chips = bar.querySelector('#compare-selection');
  const clear = bar.querySelector('#compare-clear');
  const open = bar.querySelector('#compare-open');
  const dialog = document.querySelector('#compare-dialog');
  const dialogHash = '#' + dialog.id;
  const share = dialog.querySelector('[data-copy]');
  const spotlight = document.querySelector('.venue-spotlight a');

  function setSelectionParam(url) {
    if (checked.size) url.searchParams.set('compare', [...checked].join(','));
    else url.searchParams.delete('compare');
    return url;
  }
  function renderBar() {
    const count = checked.size;
    bar.classList.toggle('has-selection', count > 0);
    manage.textContent = '已选 ' + count + ' 项';
    if (!count) manage.setAttribute('aria-expanded','false');
    clear.disabled = count === 0;
    open.disabled = count < 2;
    bar.querySelector('#compare-count').textContent = count
      ? '已选择 ' + count + ' 项 · 可对比 2–3 项' : '选择 2–3 个期刊或会议进行对比';
    chips.replaceChildren(...Array.from(checked, id => {
      const name = boxes.get(id).closest('article').querySelector('h2').textContent;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.dataset.removeVenue = id;
      chip.textContent = name + ' ×';
      chip.setAttribute('aria-label','移除 ' + name);
      chip.title = chip.getAttribute('aria-label');
      return chip;
    }));
    spotlight.href = setSelectionParam(new URL(spotlight.href)).href;
  }
  function save() {
    const url = setSelectionParam(new URL(location.href));
    history.replaceState(history.state, '', url);
    renderBar();
  }
  function show() {
    const content = dialog.querySelector('#compare-content');
    content.replaceChildren(...Array.from(checked, id => {
      const card = boxes.get(id).closest('article').cloneNode(true);
      card.hidden = false;
      card.removeAttribute('id');
      card.removeAttribute('data-directory-card');
      card.querySelector('.compare-check').remove();
      return card;
    }));
    const link = setSelectionParam(new URL(location.pathname, location.origin));
    link.hash = dialogHash;
    share.dataset.copy = link.href;
    if (!dialog.open) {
      dialog.showModal();
      // The sticky close button can receive focus while the last card is
      // still showing. Reset the dialog only, leaving the directory alone.
      dialog.scrollTop = 0;
    }
    document.documentElement.classList.add('compare-modal-open');
  }
  function restore() {
    const url = new URL(location.href);
    const requested = (url.searchParams.get('compare') || '').split(',');
    checked.clear();
    for (const id of requested) {
      if (checked.size < 3 && boxes.has(id)) checked.add(id);
    }
    grid.querySelectorAll('[data-compare]:checked').forEach(box => {box.checked = false;});
    checked.forEach(id => {boxes.get(id).checked = true;});
    if (url.hash === dialogHash && checked.size < 2) url.hash = '';
    setSelectionParam(url);
    if (url.href !== location.href) history.replaceState(history.state, '', url);
    renderBar();
    if (url.hash === dialogHash) show();
    else if (dialog.open) dialog.close();
  }

  grid.addEventListener('change', event => {
    const box = event.target.closest('[data-compare]');
    if (!box) return;
    const id = box.dataset.compare;
    if (box.checked && checked.size === 3) {
      box.checked = false;
      window.MMIFusionUI.notify('一次最多对比 3 项，请先移除一个已选项目。');
      return;
    }
    if (box.checked) checked.add(id); else checked.delete(id);
    save();
  });
  chips.addEventListener('click', event => {
    const chip = event.target.closest('[data-remove-venue]');
    if (!chip) return;
    const box = boxes.get(chip.dataset.removeVenue);
    const index = [...chips.children].indexOf(chip);
    checked.delete(box.dataset.compare);
    box.checked = false;
    save();
    const fallback = box.closest('article').hidden ? document.querySelector('[data-card-search]') : box;
    (chips.children[index] || chips.lastElementChild || fallback).focus();
  });
  manage.addEventListener('click', () => {
    manage.setAttribute('aria-expanded',String(manage.getAttribute('aria-expanded') !== 'true'));
  });
  clear.addEventListener('click', () => {
    checked.forEach(id => {boxes.get(id).checked = false;});
    checked.clear();
    save();
    document.querySelector('[data-card-search]').focus();
  });
  open.addEventListener('click', () => {
    const url = setSelectionParam(new URL(location.href));
    url.hash = dialogHash;
    enterComparison(url,open);
    show();
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    document.documentElement.classList.remove('compare-modal-open');
  });
  const enterComparison=window.MMIFusionUI.bindComparisonDismiss(dialog, dialog.querySelector('[data-close-dialog]'), dialogHash, 'venueCompareDialog', () => {
    const url = new URL(location.href);
    url.hash = '';
    history.replaceState(history.state, '', url);
    // A shared URL has no opener to receive native return focus.
    const search = document.querySelector('[data-card-search]');
    search.focus({preventScroll:true});
    search.scrollIntoView({block:'center',behavior:'instant'});
  });
  window.addEventListener('hashchange', restore);
  window.addEventListener('popstate', restore);
  window.addEventListener('pageshow', event => {if (event.persisted) restore();});
  document.body.classList.add('compare-ready');
  restore();
})();

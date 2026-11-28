/* Palette search, on-demand details, and a five-step shade studio. */
(() => {
  'use strict';
  const norm = value => value.normalize('NFKC').toLowerCase().trim();
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const hex = channels => '#' + channels.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
  function parseHex(value) {
    const digits = value.trim().replace(/^#/, '');
    if (/^[a-f\d]{3}$/i.test(digits)) return '#' + [...digits].map(c => c + c).join('').toUpperCase();
    return /^[a-f\d]{6}$/i.test(digits) ? '#' + digits.toUpperCase() : null;
  }
  function textContrast(channels) {
    const linear = channels.map(c => {
      const v = c / 255;
      return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
    });
    const y = .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2];
    const black = (y + .05) / .05, white = 1.05 / (y + .05);
    return {ink:black >= white ? '#000000' : '#FFFFFF', ratio:Math.max(black, white)};
  }
  function renderDetails(details, record) {
    const {colors, guide} = record;
    const tip = document.createElement('p');
    tip.textContent = guide.tips;
    const list = document.createElement('div');
    list.className = 'palette-color-details';
    colors.forEach((color, i) => {
      const channels = rgb(color), {ink, ratio} = textContrast(channels);
      const row = document.createElement('div'), icon = document.createElement('i');
      row.className = 'palette-color-detail';
      icon.style.backgroundColor = color;
      icon.setAttribute('aria-hidden', 'true');
      const body = document.createElement('div'), role = document.createElement('strong');
      role.textContent = guide.roles[i];
      const values = document.createElement('div');
      values.className = 'palette-values';
      for (const [label, value] of [[color,color],['RGB ' + channels.join(', '),'rgb(' + channels.join(', ') + ')']]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.dataset.copy = value;
        button.setAttribute('aria-label','复制 ' + value);
        values.append(button);
      }
      const contrast = document.createElement('small');
      contrast.textContent = '建议字色 ' + ink + ' · 对比度 ' + ratio.toFixed(2) + ':1';
      body.append(role, values, contrast);
      row.append(icon, body);
      list.append(row);
    });
    details.append(tip, list);
  }

  document.querySelectorAll('[data-palette-library]').forEach(section => {
    const grid = section.querySelector('.palette-grid');
    const guides = JSON.parse(section.querySelector('[data-palette-guides]').textContent);
    const records = [...grid.children].map(card => {
      const guide = guides[Number(card.dataset.guide)];
      const colors = card.querySelector('.palette-actions [data-copy]').dataset.copy.split(', ');
      const search = norm([card.querySelector('h3').textContent, card.querySelector('.palette-info>p').textContent,
        card.dataset.family, card.dataset.style, guide.tips, ...guide.uses, ...colors].join(' '));
      return {card, colors, guide, search, ready:false};
    });
    const byId = new Map(records.map((r, i) => [r.card.id, i]));
    const input = section.querySelector('[data-palette-search-input]');
    const selects = [...section.querySelectorAll('[data-palette-filter]')];
    const pagers = [...section.querySelectorAll('[data-palette-pagination]')];
    const pageSize = 12;
    let page = 1;
    function enhance(record) {
      if (record.ready) return record.card;
      record.ready = true;
      record.card.querySelectorAll('.swatches button').forEach((button, i) => {
        button.dataset.copy = record.colors[i];
        button.setAttribute('aria-label',record.guide.roles[i] + '，复制色值 ' + record.colors[i]);
      });
      const detail = record.card.querySelector('.palette-details');
      const show = () => {
        if (!detail.open) return;
        detail.removeEventListener('toggle',show);
        renderDetails(detail, record);
      };
      detail.addEventListener('toggle',show);
      show();
      return record.card;
    }
    function render() {
      const terms = norm(input.value).split(/\s+/).filter(Boolean);
      // Require # for three-digit shorthand so normal short words still work.
      const candidate = terms.length === 1 && (/^#/.test(terms[0]) || terms[0].length === 6) ? parseHex(terms[0]) : null;
      const pool = records.filter(({card,guide}) => selects.every(select => {
        const key = select.dataset.paletteFilter;
        return !select.value || (key === 'use' ? guide.uses.includes(select.value) : card.dataset[key] === select.value);
      }));
      let matches = candidate ? pool.filter(record => record.colors.includes(candidate))
                              : pool.filter(record => terms.every(term => record.search.includes(term)));
      let nearby = false;
      if (candidate && !matches.length && pool.length) {
        const target = rgb(candidate);
        const distance = color => rgb(color).reduce((sum, c, i) => sum + (c - target[i]) ** 2, 0);
        matches = pool.map(record => ({record, d:Math.min(...record.colors.map(distance))}))
          .sort((a,b) => a.d - b.d).slice(0, pageSize).map(v => v.record);
        nearby = true;
      }
      const pages = Math.max(1, Math.ceil(matches.length / pageSize));
      page = Math.max(1, Math.min(page, pages));
      const visible = matches.slice((page - 1) * pageSize, page * pageSize).map(enhance);
      const previous = [...grid.children];
      if (previous.length !== visible.length || previous.some((node,i) => node !== visible[i])) grid.replaceChildren(...visible);
      section.querySelector('[data-palette-count]').textContent = nearby
        ? '没有完全相同的色值，按 RGB 距离显示最接近 ' + candidate + ' 的 ' + matches.length + ' 组'
        : '匹配 ' + matches.length + ' / ' + records.length + ' 组';
      section.querySelector('[data-palette-empty]').hidden = matches.length > 0;
      pagers.forEach(pager => {
        pager.hidden = matches.length <= pageSize;
        pager.querySelector('[data-palette-page-label]').textContent = '第 ' + page + ' / ' + pages + ' 页 · 每页 ' + pageSize + ' 组';
        pager.querySelector('[data-palette-prev]').disabled = page === 1;
        pager.querySelector('[data-palette-next]').disabled = page === pages;
      });
    }
    function clearCardHash() {
      if (byId.has(location.hash.slice(1))) history.replaceState(history.state, '', location.pathname + location.search + '#' + section.id);
    }
    const reset = () => {input.value = '';selects.forEach(s => {s.value = '';});page = 1;};
    const filter = () => {page = 1;clearCardHash();render();};
    input.addEventListener('input', filter);
    selects.forEach(select => select.addEventListener('change', filter));
    section.querySelectorAll('[data-palette-reset]').forEach(button => button.addEventListener('click', () => {
      reset(); clearCardHash(); render(); input.focus({preventScroll:true});
    }));
    section.addEventListener('palette-match',event => {reset();input.value = event.detail;filter();input.focus();});
    pagers.forEach(pager => {
      pager.querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
        page += button.hasAttribute('data-palette-next') ? 1 : -1;
        clearCardHash();render();
        pagers[0].focus({preventScroll:true});
        pagers[0].scrollIntoView({block:'start',behavior:document.documentElement.dataset.motion === 'off' ? 'instant' : 'smooth'});
      }));
    });
    function revealHash() {
      let id;try {id = decodeURIComponent(location.hash.slice(1));} catch {return;}
      const index = byId.get(id);
      if (index === undefined) return;
      reset();page = Math.floor(index / pageSize) + 1;render();
      records[index].card.focus({preventScroll:true});records[index].card.scrollIntoView({block:'start',behavior:'instant'});
    }
    render();
    addEventListener('hashchange', revealHash);
    if (location.hash) requestAnimationFrame(revealHash);
  });

  const studio = document.querySelector('[data-palette-studio]');
  if (!studio) return;
  const picker = studio.querySelector('[data-studio-picker]'), field = studio.querySelector('[data-studio-hex]');
  const status = studio.querySelector('[data-studio-status]'), output = studio.querySelector('[data-studio-swatches]');
  const copy = studio.querySelector('[data-studio-copy]'), download = studio.querySelector('[data-studio-download]');
  const match = studio.querySelector('[data-studio-match]');
  let seed, shades;
  function update(value) {
    const color = parseHex(value);
    field.setAttribute('aria-invalid', String(!color));
    [copy,download,match].forEach(button => {button.disabled = !color;});
    if (!color) {status.textContent = '请输入三位或六位 HEX 色值，如 #4978AE。';return;}
    seed = color;picker.value = color;
    const channels = rgb(color);
    const lightness = (Math.min(...channels) + Math.max(...channels)) / 510;
    // Keep pure white/black at the endpoints and the original seed exactly once.
    const pivot = Math.round(4 * (1-lightness));
    shades = Array.from({length:5},(_,i) => {
      if (i === pivot) return color;
      const white = i < pivot;
      const amount = white ? .89 * (pivot - i) / pivot : .78 * (i - pivot) / (4 - pivot);
      return hex(channels.map(v => v + ((white ? 255 : 0) - v) * amount));
    });
    output.replaceChildren(...shades.map((shade,i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.copy = shade;
      button.style.setProperty('--studio-color', shade);
      button.style.color = textContrast(rgb(shade)).ink;
      button.textContent = shade;
      button.setAttribute('aria-label', (i === pivot ? '原色，' : '') + '复制色值 ' + shade);
      if (i === pivot) {const marker=document.createElement('small');marker.textContent='原色';button.append(marker);}
      return button;
    }));
    status.textContent = '';
    copy.dataset.copy = shades.join(', ');
  }
  picker.addEventListener('input', () => {field.value = picker.value.toUpperCase();update(field.value);});
  field.addEventListener('input', () => update(field.value));
  field.addEventListener('blur', () => {const color = parseHex(field.value);if(color)field.value = color;});
  match.addEventListener('click', () => document.querySelector('#basic-palettes').dispatchEvent(new CustomEvent('palette-match',{detail:seed})));
  download.addEventListener('click', () => {
    const blocks = shades.map((shade,i) => '<rect x="' + (i*120) + '" width="120" height="150" fill="' + shade + '"/><text x="' + (i*120+60) + '" y="176" text-anchor="middle">' + shade + '</text>').join('');
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="190" viewBox="0 0 600 190"><rect width="600" height="190" fill="white"/><g font-family="sans-serif" font-size="15">' + blocks + '</g></svg>';
    const url = URL.createObjectURL(new Blob([svg], {type:'image/svg+xml'}));
    const link = document.createElement('a');
    link.href = url;link.download = 'mmifusion-' + seed.slice(1) + '.svg';link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  });
  update(field.value);
  studio.hidden = false;
})();

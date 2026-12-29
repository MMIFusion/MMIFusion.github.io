/* Palette search, on-demand details, and an interactive color harmony studio. */
(async () => {
  'use strict';
  // 试排脚本独立加载。若它未到达，隐藏不可操作的占位，保留原有色盘和配色库。
  window.addEventListener('load',()=>{
    const typeStudio=document.querySelector('#font-studio:not([data-type-mounted])');
    if(typeStudio)typeStudio.hidden=true;
  },{once:true});
  // 正常访问直接复用 site.js。仅当它没有到达时，独立加载检索和复制所需的代码。
  if(!window.MMIFusionUI){
    const actions=document.createElement('script');
    actions.src=document.currentScript.dataset.actionsSrc;
    actions.dataset.fallback='palettes';
    const ready=await new Promise(resolve=>{
      actions.onload=()=>resolve(true);
      actions.onerror=()=>resolve(false);
      document.head.append(actions);
    });
    if(!ready)return;
    document.documentElement.classList.add('actions-ready');
  }
  const norm = value => value.normalize('NFKC').toLowerCase().trim();
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const hex = channels => '#' + channels.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
  function parseHex(value) {
    const digits = value.trim().replace(/^#/, '');
    if (/^[a-f\d]{3}$/i.test(digits)) return '#' + [...digits].map(c => c + c).join('').toUpperCase();
    return /^[a-f\d]{6}$/i.test(digits) ? '#' + digits.toUpperCase() : null;
  }
  function linearRGB(channels) {
    return channels.map(c => {
      const v = c / 255;
      return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
    });
  }
  // 只在色号未精确命中时计算 Oklab 距离，缓存的键仅来自本地色库。
  const labCache=new Map();
  function oklab(color){
    const [r,g,b]=linearRGB(rgb(color));
    const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
    const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
    const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
    return [.2104542553*l+.793617785*m-.0040720468*s,
      1.9779984951*l-2.428592205*m+.4505937099*s,
      .0259040371*l+.7827717662*m-.808675766*s];
  }
  function searchColor(text){
    if(text.startsWith('#')||/^[a-f\d]{6}$/i.test(text))return parseHex(text);
    return window.MMIFusionUI.rgbHex(text);
  }
  function textContrast(channels) {
    const linear=linearRGB(channels);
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
    // 同类色卡共用说明与用途，只需为每份说明整理一次检索词。
    for (const guide of guides) {
      guide.search = norm([guide.note, guide.style, guide.tips, ...guide.uses].join(' '));
    }
    const initialCards = new Map(Array.from(grid.children, card => [card.id, card]));
    const cardTemplate = grid.firstElementChild.cloneNode(true);
    cardTemplate.querySelector('noscript')?.remove();
    const records = [], byId = new Map();
    for (const block of section.querySelectorAll('[data-palette-records]')) {
      const archive = block.nextElementSibling;
      const entries = JSON.parse(block.textContent);
      // 浏览器将 noscript 内容保留为文本，仅读取色值，避免构造上千张卡片的 DOM。
      const swatches = archive?.matches('noscript[data-palette-archive]')
        ? Array.from(archive.textContent.matchAll(/style="--swatch:(#[0-9A-F]{6})"/gi), match=>match[1])
        : Array.from(grid.querySelectorAll('.swatches span'), label=>label.textContent);
      for (const [index,[id,family,name,guideID]] of entries.entries()) {
        const colors = swatches.slice(index*5,index*5+5);
        const guide = guides[guideID];
        const search = norm([name, family, ...colors].join(' '));
        byId.set(id, records.length);
        records.push({id,family,name,colors,style:guide.style,background:guide.background,note:guide.note,
          guide,search,card:initialCards.get(id),ready:false});
      }
    }
    const input = section.querySelector('[data-palette-search-input]');
    const selects = [...section.querySelectorAll('[data-palette-filter]')];
    const pagers = [...section.querySelectorAll('[data-palette-pagination]')];
    const pageSize = 12;
    const styleFilter=section.querySelector('[data-palette-filter=style]');
    const picks=[...section.querySelectorAll('[data-palette-style]')];
    const prefix = section.id.replace('-palettes','') + '-';
    let page = 1;
    let active = records.slice(0,initialCards.size);
    initialCards.clear();
    function createCard(record) {
      const card = cardTemplate.cloneNode(true);
      card.id = record.id;
      card.dataset.family = record.family;
      card.dataset.style = record.style;
      const meta = card.querySelector('.palette-meta');
      meta.firstElementChild.textContent = record.family + ' · ' + record.style;
      meta.lastElementChild.textContent = record.background;
      card.querySelector('h3').textContent = record.name;
      card.querySelector('.palette-info>p').textContent = record.note;
      const tags = record.guide.uses.map(use => {
        const tag = document.createElement('span');
        tag.textContent = use;
        return tag;
      });
      card.querySelector('.palette-use-tags').replaceChildren(...tags);
      card.querySelector('.palette-actions [data-copy]').dataset.copy = record.colors.join(', ');
      card.querySelector('a[href$=".svg"]').href = 'downloads/' + record.id + '.svg';
      card.querySelector('a[href$=".json"]').href = 'downloads/' + record.id + '.json';
      return card;
    }
    function enhance(record) {
      if (record.ready) return record.card;
      record.card ??= createCard(record);
      record.ready = true;
      record.card.querySelectorAll('.swatches button').forEach((button, i) => {
        const color = record.colors[i];
        button.style.setProperty('--swatch', color);
        button.firstElementChild.textContent = color;
        button.dataset.copy = color;
        button.setAttribute('aria-label', record.guide.roles[i] + '，复制色值 ' + color);
      });
      const detail = record.card.querySelector('.palette-details');
      detail.open=!!record.expanded;
      const show = () => {
        if (!detail.open) return;
        detail.removeEventListener('toggle',show);
        renderDetails(detail, record);
      };
      detail.addEventListener('toggle',show);
      show();
      return record.card;
    }
    function markColor(record,target,label){
      const card=enhance(record);
      if(!target&&!card.querySelector('[data-match-color]'))return card;
      card.querySelectorAll('.swatches button').forEach((button,i)=>{
        const hit=button.dataset.copy===target;
        if(hit)button.dataset.matchColor=label;
        else delete button.dataset.matchColor;
        button.setAttribute('aria-label',(hit?label+'，':'')+record.guide.roles[i]+'，复制色值 '+record.colors[i]);
      });
      return card;
    }
    function render(targetCard) {
      const query=norm(input.value),terms=query.split(/\s+/).filter(Boolean);
      // Require # for three-digit shorthand so normal short words still work.
      let candidate = searchColor(query);
      const filters=selects.filter(s=>s.value).map(s=>[s.dataset.paletteFilter,s.value]);
      const pool=filters.length ? records.filter(record=>filters.every(([key,value])=>
        key==='use'?record.guide.uses.includes(value):record[key]===value)) : records;
      let matches = pool;
      if (candidate) matches = pool.filter(record => record.colors.includes(candidate));
      else if (terms.length) matches = pool.filter(record => terms.every(term =>
        record.search.includes(term) || record.guide.search.includes(term)));
      const nearest=new Map();
      if (candidate && !matches.length && pool.length) {
        const target = oklab(candidate);
        const distance = color => {
          if(!labCache.has(color))labCache.set(color,oklab(color));
          const lab=labCache.get(color);
          return (lab[0]-target[0])**2+(lab[1]-target[1])**2+(lab[2]-target[2])**2;
        };
        const ranked=pool.map(record=>{
          let d=Infinity,best;
          for(const color of record.colors){
            const diff=distance(color);
            if(diff<d){d=diff;best=color;}
          }
          return {record,d,best};
        }).sort((a,b)=>a.d-b.d).slice(0,pageSize);
        for(const {record,best} of ranked)nearest.set(record,best);
        matches=ranked.map(item=>item.record);
      }
      if (targetCard) {
        let index = matches.indexOf(targetCard);
        if (index < 0) {
          reset();
          matches = records;
          nearest.clear();candidate=null;
          index = byId.get(targetCard.id);
        }
        page = Math.floor(index / pageSize) + 1;
      }
      const pages = Math.max(1, Math.ceil(matches.length / pageSize));
      page = Math.max(1, Math.min(page, pages));
      const current=matches.slice((page-1)*pageSize,page*pageSize);
      // 只为当前页保留 DOM。记住用户展开的详情，翻回时再按需还原。
      for(const record of active){
        if(current.includes(record))continue;
        record.expanded=record.card.querySelector('.palette-details').open;
        record.card=null;record.ready=false;
      }
      active=current;
      const visible=current.map(record=>markColor(record,nearest.get(record)||candidate,nearest.size?'最近色':'相同色'));
      const previous = [...grid.children];
      if (previous.length !== visible.length || previous.some((node,i) => node !== visible[i])) grid.replaceChildren(...visible);
      section.querySelector('[data-palette-count]').textContent = nearest.size
        ? '按感知色差显示最接近 ' + candidate + ' 的 ' + matches.length + ' 组'
        : '匹配 ' + matches.length + ' / ' + records.length + ' 组';
      section.querySelector('[data-palette-empty]').hidden = matches.length > 0;
      for(const pick of picks)pick.setAttribute('aria-pressed',String(pick.dataset.paletteStyle===styleFilter.value));
      pagers.forEach(pager => {
        pager.hidden = matches.length <= pageSize;
        pager.querySelector('[data-palette-page-label]').textContent = '第 ' + page + ' / ' + pages + ' 页 · 每页 ' + pageSize + ' 组';
        pager.querySelector('[data-palette-prev]').disabled = page === 1;
        pager.querySelector('[data-palette-next]').disabled = page === pages;
      });
    }
    function currentCardId() {
      try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; }
    }
    const reset = () => {input.value = '';selects.forEach(s => {s.value = '';});page = 1;};
    function remember(push = false, fragment = section.id) {
      const url = new URL(location.href);
      const set = (key,value) => {
        if (value) url.searchParams.set(prefix+key,value);
        else url.searchParams.delete(prefix+key);
      };
      set('q',input.value.trim());
      selects.forEach(select=>set(select.dataset.paletteFilter,select.value));
      set('page',page > 1 ? String(page) : '');
      url.hash = fragment;
      if (url.href === location.href) return;
      if (push) history.pushState(null,'',url);
      else history.replaceState(history.state,'',url);
    }
    const filter = () => {page = 1;render();remember();};
    for(const pick of picks)pick.addEventListener('click',()=>{
      styleFilter.value=styleFilter.value===pick.dataset.paletteStyle?'':pick.dataset.paletteStyle;
      filter();
    });
    window.MMIFusionUI.bindSearchInput(input,filter);
    selects.forEach(select => select.addEventListener('change', filter));
    section.querySelectorAll('[data-palette-reset]').forEach(button => button.addEventListener('click', () => {
      reset(); render(); remember(); input.focus({preventScroll:true});
      // The results can grow by several screens as the empty-state button disappears.
      const rect = input.getBoundingClientRect();
      const navBottom = document.querySelector('.navigation-surface')?.getBoundingClientRect().bottom ?? 0;
      if (rect.top < navBottom || rect.bottom > innerHeight) input.scrollIntoView({block:'center',behavior:'instant'});
    }));
    section.addEventListener('palette-match',event => {
      reset(); input.value = event.detail; render(); remember(true);
      section.scrollIntoView({block:'start'}); input.focus({preventScroll:true});
    });
    pagers.forEach(pager => {
      pager.querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
        page += button.hasAttribute('data-palette-next') ? 1 : -1;
        render();remember(true);
        window.MMIFusionUI.focusPageStart(pagers[0]);
      }));
    });
    function restore() {
      const params = new URLSearchParams(location.search);
      input.value = params.get(prefix+'q') || '';
      selects.forEach(select=>{
        const value = params.get(prefix+select.dataset.paletteFilter);
        select.value = [...select.options].some(option=>option.value===value) ? value : '';
      });
      const requested = Number(params.get(prefix+'page'));
      page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
      const target = records[byId.get(currentCardId())];
      render(target);
      // Direct links can override a stale filter or page. Keep the resolved
      // position if the reader next edits the other library or the color dial.
      if (target || [...params.keys()].some(key=>key.startsWith(prefix))) remember(false,location.hash);
      if (target) {
        target.card.focus({preventScroll:true});
        target.card.scrollIntoView({block:'start',behavior:'instant'});
      }
    }
    // One history traversal can fire both popstate and hashchange.
    let restoreFrame;
    const scheduleRestore = () => {cancelAnimationFrame(restoreFrame);restoreFrame=requestAnimationFrame(restore);};
    addEventListener('popstate',scheduleRestore);
    addEventListener('hashchange',scheduleRestore);
    window.MMIFusionUI.applyEarlyFilters([
      ['q',input],...selects.map(field=>[field.dataset.paletteFilter,field])
    ],prefix,section.id);
    restore();
  });

  const studio = document.querySelector('[data-palette-studio]');
  if (!studio) return;
  const control = name => studio.querySelector('[data-studio-' + name + ']');
  const picker = control('picker'), field = control('hex'), ring = control('ring');
  const saturation = control('s'), brightness = control('l'), status = control('status');
  const copy = control('copy'), download = control('download'), match = control('match');
  const wrapHue = angle => ((angle % 360) + 360) % 360;
  function hsvOf(color, previous) {
    const [r,g,b] = rgb(color).map(v => v / 255);
    const high = Math.max(r,g,b), low = Math.min(r,g,b), chroma = high-low;
    if (!chroma) return {h:previous.h,s:high===0 ? previous.s : 0,v:high};
    const sector = high===r ? (g-b)/chroma : high===g ? (b-r)/chroma+2 : (r-g)/chroma+4;
    return {h:wrapHue(60*sector),s:chroma/high,v:high};
  }
  function colorAt(h, s, v) {
    return hex([5,3,1].map(offset => {
      const k = (offset + wrapHue(h)/60) % 6;
      return 255*v*(1 - s*Math.max(0,Math.min(k,4-k,1)));
    }));
  }
  function toneLightness(color) {
    const channels = rgb(color);
    return (Math.min(...channels)+Math.max(...channels))/510;
  }
  function blend(color, target, weight) {
    const channels = rgb(target);
    return hex(rgb(color).map((value,i) => value+(channels[i]-value)*weight));
  }
  function shadeRow(seed,l) {
    const pivot = Math.round(4*(1-l));
    return Array.from({length:5},(_,i) => {
      if (i===pivot) return seed;
      return i<pivot ? blend(seed,'#FFFFFF',.89*(pivot-i)/pivot)
                     : blend(seed,'#000000',.78*(i-pivot)/(4-pivot));
    });
  }
  function harmonyRows(seed, {h,s,v}) {
    const l = toneLightness(seed);
    const channels = rgb(seed), neutral = Math.max(...channels)-Math.min(...channels)<10;
    // Grays carry no reliable hue. Use a contrasting tone and a cool–warm series instead.
    const opposite = neutral ? blend(seed,l>=.5?'#000000':'#FFFFFF',.75) : colorAt(h+180,s,v);
    return [
      {...groups[0].heading, colors:shadeRow(seed,l), anchor:seed, marker:'原色'},
      {...(neutral ? {name:'明度对比',guide:'拉开明暗差异'} : groups[1].heading), colors:shadeRow(opposite,toneLightness(opposite)), anchor:opposite, marker:neutral?'对比':'互补'},
      {...(neutral ? {name:'冷暖中性色',guide:'冷灰 → 原色 → 暖灰'} : groups[2].heading),
       colors:neutral ? [blend(seed,'#849FBB',.50),blend(seed,'#849FBB',.25),seed,blend(seed,'#B89A79',.25),blend(seed,'#B89A79',.50)]
                      : [-40,-20,0,20,40].map(offset => offset===0 ? seed : colorAt(h+offset,s,v)), anchor:seed, marker:'原色'}
    ];
  }
  const groups = Array.from(control('swatches').children, group => {
    const name=group.querySelector('h3'),guide=group.querySelector('.studio-group-head span');
    const cells=Array.from(group.querySelectorAll('.studio-swatches button'),button=>({
      button, label:button.querySelector('span'), marker:button.querySelector('small')
    }));
    return {name,guide,heading:{name:name.textContent,guide:guide.textContent},
      copyRow:group.querySelector('.studio-copy-row'),cells};
  });
  let seed, state = {h:0,s:0,v:1}, rows;
  const defaultSeed = field.defaultValue;
  const canonicalState = color => hsvOf(color, {h:0,s:0});
  let pendingSave = 0;
  function colorURL(url) {
    url.searchParams.set('color',seed.slice(1));
    const canonical = canonicalState(seed);
    // The same RGB value can describe many dial positions, especially black.
    if (state.h===canonical.h && state.s===canonical.s && state.v===canonical.v) url.searchParams.delete('hsv');
    else url.searchParams.set('hsv',[state.h,state.s,state.v].join(','));
    url.hash = studio.id;
    return url;
  }
  function saveColor() {
    clearTimeout(pendingSave);
    pendingSave = 0;
    const url = colorURL(new URL(location.href));
    if (url.href!==location.href) history.replaceState(history.state,'',url);
  }
  function scheduleSave() {
    clearTimeout(pendingSave);
    pendingSave = setTimeout(saveColor,250);
  }
  function finishGesture() { if (pendingSave) saveColor(); }
  function restoreColor() {
    clearTimeout(pendingSave);
    pendingSave = 0;
    const params = new URLSearchParams(location.search);
    const requested = parseHex(params.get('color') || '');
    const color = requested || defaultSeed;
    state = canonicalState(color);
    if (requested && params.has('hsv')) {
      const values = params.get('hsv').split(',');
      const [h,s,v] = values.map(Number);
      if (values.length===3 && values.every(part => part.trim()!=='') &&
          h>=0 && h<360 && s>=0 && s<=1 && v>=0 && v<=1 && colorAt(h,s,v)===color) state = {h,s,v};
    }
    showColor(color);
  }
  function showColor(value, syncField=true) {
    seed = value;
    if (field.getAttribute('aria-invalid')==='true') {
      for (const button of studio.querySelectorAll('button')) button.disabled=false;
    }
    if (field.getAttribute('aria-invalid')!=='false') field.setAttribute('aria-invalid','false');
    if (syncField) field.value = value;
    const hint = state.v===0 ? '当前明度为 0%，向右调节明度可显示色彩。' : '';
    if (status.textContent!==hint) status.textContent = hint;
    picker.value = value;
    studio.style.setProperty('--studio-seed',value);
    studio.style.setProperty('--studio-ink',textContrast(rgb(value)).ink);
    const angle = Math.round(state.h)%360;
    ring.setAttribute('aria-valuenow',angle);
    const rad = state.h*Math.PI/180;
    ring.style.setProperty('--studio-x',(50+50*state.s*Math.sin(rad))+'%');
    ring.style.setProperty('--studio-y',(50-50*state.s*Math.cos(rad))+'%');
    ring.style.setProperty('--studio-shade',1-state.v);
    saturation.value = Math.round(state.s*100); brightness.value = Math.round(state.v*100);
    ring.setAttribute('aria-valuetext',angle+' 度，饱和度 '+saturation.value+'%，明度 '+brightness.value+'%，'+value);
    for (const [slider,label] of [[saturation,'s-value'],[brightness,'l-value']]) {
      const shown=slider.value+'%';
      if(slider.getAttribute('aria-valuetext')===shown)continue;
      control(label).textContent=shown;
      slider.setAttribute('aria-valuetext',shown);
    }
    saturation.style.setProperty('--studio-track','linear-gradient(90deg,'+colorAt(state.h,0,state.v)+','+colorAt(state.h,1,state.v)+')');
    brightness.style.setProperty('--studio-track','linear-gradient(90deg,#000000,'+colorAt(state.h,state.s,1)+')');
    const previous=rows;
    rows = harmonyRows(value,state);
    rows.forEach((row,i) => {
      const view = groups[i];
      const renamed=previous?.[i].name!==row.name;
      if(renamed){
        view.name.textContent=row.name;
        view.guide.textContent=row.guide;
        view.copyRow.dataset.copyFeedback = '已复制'+row.name+'的五个色值';
        view.copyRow.setAttribute('aria-label','复制'+row.name+'的五个色值');
      }
      view.copyRow.dataset.copy = row.colors.join(', ');
      row.colors.forEach((shade,j) => {
        const {button,label,marker} = view.cells[j];
        const role = shade===row.anchor ? row.marker : '';
        // 拖动时同一色值也可能从普通色变为原色，标记须单独同步。
        const roleChanged=marker.textContent!==role;
        if (roleChanged) marker.textContent=role;
        if (!renamed && !roleChanged && previous[i].colors[j]===shade) return;
        button.style.setProperty('--studio-color',shade);
        button.style.color = textContrast(rgb(shade)).ink;
        button.dataset.copy = shade;
        button.setAttribute('aria-label',row.name+'，'+(role?role+'，':'')+'复制 '+shade);
        label.textContent = shade;
      });
    });
    copy.dataset.copy = rows.map(row => row.colors.join(', ')).join('\n');
  }
  function setFromInput(value,syncField) {
    const color = parseHex(value.normalize('NFKC')) || window.MMIFusionUI.rgbHex(value);
    if (color) {
      state = hsvOf(color,state); showColor(color,syncField);
    } else {
      field.setAttribute('aria-invalid','true');
      status.textContent = '请输入 HEX 或 RGB 色值，如 #4978AE 或 rgb(73, 120, 174)。';
      for (const button of studio.querySelectorAll('button')) button.disabled = true;
    }
    return Boolean(color);
  }
  picker.addEventListener('input',() => {setFromInput(picker.value,true);scheduleSave();});
  field.addEventListener('input',() => {
    if (setFromInput(field.value,false)) saveColor();
  });
  field.addEventListener('blur',() => { if (field.getAttribute('aria-invalid')!=='true') field.value = seed; });
  function updateSelection(h, s, v) {
    state = {h:wrapHue(h),s:Math.max(0,Math.min(1,s)),v};
    showColor(colorAt(state.h,state.s,state.v));
    scheduleSave();
  }
  function pointColor(event) {
    const box = ring.getBoundingClientRect();
    const x = 2*(event.clientX-box.left)/box.width-1;
    const y = 2*(event.clientY-box.top)/box.height-1;
    const radius = Math.hypot(x,y);
    // Snap the central CSS pixel to neutral. Keep the last hue for the next adjustment.
    if (radius < 1/box.width) updateSelection(state.h,0,state.v);
    else updateSelection(Math.atan2(x,-y)*180/Math.PI,radius,state.v);
  }
  ring.addEventListener('pointerdown',event => {
    if (!event.isPrimary || event.button!==0) return;
    event.preventDefault(); ring.focus({preventScroll:true}); ring.setPointerCapture(event.pointerId); pointColor(event);
  });
  ring.addEventListener('pointermove',event => {
    if (ring.hasPointerCapture(event.pointerId)) pointColor(event);
  });
  ring.addEventListener('keydown',event => {
    const step = event.shiftKey ? 10 : 1;
    let {h,s,v} = state;
    switch (event.key) {
      case 'ArrowRight': h+=step; break;
      case 'ArrowLeft': h-=step; break;
      case 'PageUp': h+=15; break;
      case 'PageDown': h-=15; break;
      case 'Home': h=0; break;
      case 'End': h=359; break;
      case 'ArrowUp': s+=step/100; break;
      case 'ArrowDown': s-=step/100; break;
      default: return;
    }
    event.preventDefault(); updateSelection(h,s,v);
  });
  saturation.addEventListener('input',() => updateSelection(state.h,Number(saturation.value)/100,state.v));
  brightness.addEventListener('input',() => updateSelection(state.h,state.s,Number(brightness.value)/100));
  for (const input of [saturation,brightness,picker]) input.addEventListener('change',finishGesture);
  ring.addEventListener('lostpointercapture',finishGesture);
  ring.addEventListener('keyup',finishGesture);
  addEventListener('pagehide',finishGesture);
  addEventListener('popstate',restoreColor);
  addEventListener('pageshow',event => {if (event.persisted) restoreColor();});
  control('share')?.addEventListener('click',event => {
    finishGesture();
    event.currentTarget.dataset.copy = colorURL(new URL(location.pathname,location.origin)).href;
  });
  match.addEventListener('click',() => {
    finishGesture();
    document.querySelector('#basic-palettes').dispatchEvent(new CustomEvent('palette-match',{detail:seed}));
  });
  download.addEventListener('click',() => {
    const blocks = rows.map((row,i) => {
      const y = 36+i*130;
      const colors = row.colors.map((shade,j) => '<rect x="'+(16+j*116)+'" y="'+(y+12)+'" width="112" height="84" rx="7" fill="'+shade+'"/><text x="'+(72+j*116)+'" y="'+(y+78)+'" text-anchor="middle" fill="'+textContrast(rgb(shade)).ink+'">'+shade+'</text>').join('');
      return '<text x="16" y="'+y+'" font-size="20" fill="#24263d">'+row.name+'</text>'+colors;
    }).join('');
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="608" height="408" viewBox="0 0 608 408"><title>MMIFusion '+seed+' 配色</title><rect width="608" height="408" fill="white"/><g font-family="sans-serif" font-size="15">'+blocks+'</g></svg>';
    const url = URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
    const link = document.createElement('a'); link.href = url; link.download = 'mmifusion-'+seed.slice(1)+'.svg'; link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  });
  restoreColor();
  studio.removeAttribute('inert');
})();

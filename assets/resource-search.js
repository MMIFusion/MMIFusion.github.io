(() => {
  const panel = document.querySelector('#resource-search');
  if (!panel) return;
  const input = panel.querySelector('input');
  const select = panel.querySelector('select');
  const list = panel.querySelector('ul');
  const status = panel.querySelector('[role=status]');
  const more = panel.querySelector('[data-more]');
  const retry = panel.querySelector('[data-retry]');
  const norm = s => s.normalize('NFKC').toLowerCase().trim();
  const nameKey = text => text.replace(/[\s_\p{Dash_Punctuation}−]+/gu,'');
  const kinds = new Set([...select.options].map(option=>option.value).filter(Boolean));
  let pending, index, limit = 12;
  let returnLink = '';

  function readRecord(row) {
    if (!Array.isArray(row) || row.length!==4 || !row.every(v=>typeof v==='string')) return null;
    const [kind,title,url,keywords]=row;
    if (!kinds.has(kind) || !title.trim() || !url || /[\s\\\u0000-\u001f\u007f]/u.test(url)) return null;
    if (kind==='论文阅读') {
      let dest;
      try {dest=new URL(url);} catch {return null;}
      if (!/^https:\/\//i.test(url) || dest.origin!=='https://mp.weixin.qq.com' ||
          dest.username || dest.password || !(dest.pathname==='/s' || dest.pathname.startsWith('/s/'))) return null;
    } else if (!/^[a-z][a-z0-9-]*\.html(?:[?#]|$)/.test(url)) return null;
    const label=norm(title);
    return {kind,title,url,label,datasetName:kind==='数据资源'?nameKey(label):'',text:norm([kind,title,keywords].join(' '))};
  }

  function render() {
    const query = norm(input.value);
    const terms = query.replace(/\bccf[\s:-]*([abc])(?![a-z0-9])(?:\s*类)?/g,' ccf:$1 ').trim().split(/\s+/).filter(Boolean);
    if (!terms.length && !select.value) {
      status.textContent = '';
      list.replaceChildren(); more.hidden = true; retry.hidden = true;
      return;
    }
    if (!index) {
      status.textContent = '正在加载检索目录…'; retry.hidden = true;
      if (!pending) {
        const controller = new AbortController();
        const timeout = setTimeout(()=>controller.abort(),15000);
        pending = fetch(panel.dataset.index,{signal:controller.signal}).then(response => {
          if (!response.ok) throw Error();
          return response.json();
        }).then(rows => {
          if (!Array.isArray(rows)) throw Error();
          const records=rows.map(readRecord).filter(Boolean);
          if (!records.length) throw Error();
          index = records;
          render();
        }).catch(()=>{
          if (norm(input.value) || select.value) {
            status.textContent = '检索目录暂时无法加载，也可使用下方栏目入口。';
            retry.hidden = false;
          }
        }).finally(()=>{clearTimeout(timeout);pending=null;});
      }
      return;
    }
    const keys = terms.map(t=>[t,nameKey(t)]);
    const hits = index.filter(r=>(!select.value || r.kind===select.value) &&
      keys.every(([text,key])=>r.text.includes(text) || (key && r.datasetName.includes(key))));
    if (query) {
      const exactName=nameKey(query);
      const score = r => r.label===query || (exactName && r.datasetName===exactName) ? 4 : r.label.startsWith(query+' · ') ? 3 : r.label.startsWith(query) ? 2 : r.label.includes(query) ? 1 : 0;
      hits.sort((a,b)=>score(b)-score(a));
    }
    list.replaceChildren(...hits.slice(0,limit).map(r=>{
      const li=document.createElement('li'), a=document.createElement('a'), tag=document.createElement('small');
      tag.textContent=r.kind; a.href=r.url;
      if(r.kind==='论文阅读'){a.target='_blank';a.rel='noopener noreferrer';}
      a.append(tag,document.createTextNode(r.title));li.append(a);return li;
    }));
    status.textContent=hits.length ? '共 '+hits.length+' 项，已显示 '+list.children.length+' 项' : '未找到匹配资源，可缩短关键词或切换栏目。';
    more.hidden=limit>=hits.length;
    if (returnLink) {
      const link = [...list.querySelectorAll('a')].find(a => a.getAttribute('href') === returnLink);
      returnLink = '';
      if (link) requestAnimationFrame(() => {
        if (!link.isConnected) return;
        link.focus({preventScroll:true});
        link.scrollIntoView({block:'nearest',behavior:'instant'});
      });
    }
  }
  function change() {
    limit=12;
    const url=new URL(location.href);
    for(const [key,value] of [['q',input.value.trim()],['kind',select.value]]) {
      if(value) url.searchParams.set(key,value); else url.searchParams.delete(key);
    }
    returnLink = '';
    history.replaceState({...history.state,resourceSearch:null},'',url);
    render();
  }
  function remember(origin = '') {
    const resourceSearch = {query:input.value.trim(),kind:select.value,limit,origin};
    history.replaceState({...history.state,resourceSearch},'');
  }
  function restoreSearch(returning = false) {
    const params = new URLSearchParams(location.search);
    const query = params.get('q') || '';
    const kind = params.get('kind') === '投稿推荐' ? '期刊推荐' : params.get('kind');
    const category = [...select.options].some(o=>o.value===kind) ? kind : '';
    const saved = history.state?.resourceSearch;
    const same = saved?.query === query && saved.kind === category && Number.isSafeInteger(saved.limit);
    limit = same ? Math.max(12,saved.limit) : 12;
    returnLink = returning && same ? saved.origin : '';
    input.value = query;
    select.value = category;
    render();
  }
  addEventListener('popstate',()=>requestAnimationFrame(()=>restoreSearch(true)));
  addEventListener('pageshow',event=>{if (event.persisted) restoreSearch(true);});
  input.addEventListener('input',change); select.addEventListener('change',change);
  retry.addEventListener('click',render);
  more.addEventListener('click',()=>{const prev=list.children.length;limit+=12;remember();render();list.children[prev]?.querySelector('a').focus();});
  list.addEventListener('click',event=>{
    const link = event.target.closest('a');
    if (link && !link.target && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) remember(link.getAttribute('href'));
  });
  panel.hidden=false;
  restoreSearch(performance.getEntriesByType('navigation')[0]?.type === 'back_forward');
  if(location.hash==='#resource-search') panel.scrollIntoView({block:'start'});
})();

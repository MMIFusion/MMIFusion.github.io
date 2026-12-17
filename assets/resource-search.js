// Loaded on the directory page or on the first quick query. Both share one
// validated index, including when two requests arrive before it finishes.
const norm = s => s.normalize('NFKC').toLowerCase().trim();
const nameKey = text => text.replace(/[\s_\p{Dash_Punctuation}−]+/gu,'');
const kinds = new Set(['站内服务', ...Array.from(document.querySelectorAll('.resource-item'),node=>node.textContent.trim())]);
const panel = document.querySelector('#resource-search');
let pending, index;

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
  const name=label.split(' · ')[0];
  const compact=['数据资源','会议日历','评估指标','期刊推荐'].includes(kind) ? nameKey(name) : '';
  const series=kind==='会议日历' && name===label ? compact.replace(/20\d{2}$/,'') : '';
  const aliases = kind==='期刊推荐' ? keywords.split('\n').slice(1).map(s=>nameKey(norm(s))) : [];
  return {kind,title,url,label,compact,series,aliases,text:norm([kind,title,keywords].join(' '))};
}


export function loadIndex() {
  if (index) return Promise.resolve(index);
  if (pending) return pending;
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(),15000);
  const url = document.getElementById('quick-search').dataset.index;
  pending = fetch(url,{signal:controller.signal}).then(response => {
    if (!response.ok) throw Error();
    return response.json();
  }).then(rows => {
    if (!Array.isArray(rows)) throw Error();
    const records=rows.map(readRecord).filter(Boolean);
    if (!records.length) throw Error();
    index=records;
    // A successful retry from the quick dialog also repairs the directory.
    panel?.dispatchEvent(new Event('resource-index-ready'));
    return records;
  }).finally(()=>{clearTimeout(timeout);pending=null;});
  return pending;
}

export function findResources(value,category='') {
  const query = norm(value);
  const terms = query.replace(/\bccf[\s:-]*([abc])(?![a-z0-9])(?:\s*类)?/g,' ccf:$1 ').trim().split(/\s+/).filter(Boolean);
  const keys = terms.map(t=>[t,nameKey(t)]);
  if (!query) return category ? index.filter(r=>r.kind===category) : index.slice();
  const exactName=nameKey(query);
  // Score once per record. Keep the original order within each group.
  const groups=Array.from({length:8},()=>[]);
  for(const r of index) {
    if(category && r.kind!==category)continue;
    const alias=exactName && r.aliases.includes(exactName);
    if(!alias && !keys.every(([text,key])=>r.text.includes(text) || (key && r.compact.includes(key))))continue;
    if(r.label===query)groups[0].push(r);
    else if(alias || (exactName && r.compact===exactName && !r.label.includes(' · ')))groups[1].push(r);
    else if(exactName && r.series===exactName)groups[2].push(r);
    else if(exactName && r.compact===exactName)groups[3].push(r);
    else if(r.label.startsWith(query))groups[4].push(r);
    else if(r.label.includes(query))groups[5].push(r);
    else if(terms.every(t=>r.label.includes(t)))groups[6].push(r);
    else groups[7].push(r);
  }
  return groups.flat();
}

export function resultLink(record) {
  const a=document.createElement('a'), tag=document.createElement('small');
  tag.textContent=record.kind;
  a.href=record.url;
  if (record.kind==='论文阅读') {a.target='_blank';a.rel='noopener noreferrer';}
  else if (document.body.classList.contains('page-404')) a.href='/'+record.url;
  a.append(tag,document.createTextNode(record.title));
  return a;
}

(() => {
  if (!panel) return;
  const input = panel.querySelector('input');
  const select = panel.querySelector('select');
  const list = panel.querySelector('ul');
  const status = panel.querySelector('[role=status]');
  const more = panel.querySelector('[data-more]');
  const retry = panel.querySelector('[data-retry]');
  let limit = 12, returnLink = '', waiting = false;

  function render() {
    retry.hidden=true;
    if (!norm(input.value) && !select.value) {
      status.textContent = '';
      list.replaceChildren(); more.hidden = true;
      return;
    }
    if (!index) {
      status.textContent = '正在加载检索目录…';
      if (!waiting) {
        waiting = true;
        loadIndex().catch(()=>{
          if (norm(input.value) || select.value) {
            status.textContent = '检索目录暂时无法加载，也可使用下方栏目入口。';
            retry.hidden = false;
          }
        }).finally(()=>{waiting=false;});
      }
      return;
    }
    const hits = findResources(input.value,select.value);
    list.replaceChildren(...hits.slice(0,limit).map(r=>{
      const li=document.createElement('li');
      li.append(resultLink(r));return li;
    }));
    status.textContent=hits.length ? '共 '+hits.length+' 项，已显示 '+list.children.length+' 项' : '未找到匹配资源，可缩短关键词或切换栏目。';
    more.hidden=limit>=hits.length;
    if (returnLink) {
      const link = [...list.querySelectorAll('a')].find(a => a.getAttribute('href') === returnLink);
      returnLink = '';
      if (link) requestAnimationFrame(() => {
        if (!link.isConnected || document.querySelector('dialog[open]')) return;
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
  panel.addEventListener('resource-index-ready',render,{once:true});
  input.addEventListener('input',event=>{if(!event.isComposing)change();});
  input.addEventListener('compositionend',change);
  select.addEventListener('change',change);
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

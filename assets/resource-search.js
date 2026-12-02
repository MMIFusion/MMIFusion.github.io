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
  let pending, index, limit = 12;

  function render() {
    const query = norm(input.value), terms = query.split(/\s+/).filter(Boolean);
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
          index = rows.map(([kind,title,url,keywords])=>({kind,title,url,label:norm(title),text:norm([kind,title,keywords].join(' '))}));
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
    const hits = index.filter(r=>(!select.value || r.kind===select.value) && terms.every(t=>r.text.includes(t)));
    if (query) {
      const score = r => r.label===query ? 4 : r.label.startsWith(query+' · ') ? 3 : r.label.startsWith(query) ? 2 : r.label.includes(query) ? 1 : 0;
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
  }
  function change() {
    limit=12;
    const url=new URL(location.href);
    for(const [key,value] of [['q',input.value.trim()],['kind',select.value]]) {
      if(value) url.searchParams.set(key,value); else url.searchParams.delete(key);
    }
    history.replaceState(history.state,'',url);
    render();
  }
  function restoreSearch() {
    const params = new URLSearchParams(location.search);
    const query = params.get('q') || '';
    const kind = params.get('kind') === '投稿推荐' ? '期刊推荐' : params.get('kind');
    const category = [...select.options].some(o=>o.value===kind) ? kind : '';
    if (input.value !== query || select.value !== category) limit = 12;
    input.value = query;
    select.value = category;
    render();
  }
  addEventListener('popstate',()=>requestAnimationFrame(restoreSearch));
  input.addEventListener('input',change); select.addEventListener('change',change);
  retry.addEventListener('click',render);
  more.addEventListener('click',()=>{const prev=list.children.length;limit+=12;render();list.children[prev]?.querySelector('a').focus();});
  panel.hidden=false;
  restoreSearch();
  if(location.hash==='#resource-search') panel.scrollIntoView({block:'start'});
})();

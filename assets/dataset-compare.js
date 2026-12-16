/* An optional comparison view of the existing catalog. No second data feed. */
'use strict';
window.MMIFusionCompareDatasets = ({library,records,byId,bindImageErrors}) => {
  if(!window.MMIFusionUI?.bindComparisonDismiss)return;
  const $=selector=>document.querySelector(selector);
  const tray=$('#ds-tray'),picks=$('#ds-picks'),manage=$('#ds-manage'),open=$('#ds-compare');
  const dialog=$('#ds-dialog'),diff=$('#ds-diff'),table=$('#ds-table'),scroller=dialog.querySelector('.ds-scroll');
  const share=$('#ds-share'),markdown=$('#ds-markdown'),hash='#dataset-compare';
  const chosen=new Set(),buttons=new Map();
  const elem=(name,text='',cls='')=>{
    const n=document.createElement(name);n.textContent=text;n.className=cls;return n;
  };
  const announce=text=>window.MMIFusionUI?.notify(text);
  const base=()=>new URL('datasets.html',location.href);
  const profileURL=id=>{const url=base();url.hash='dataset='+encodeURIComponent(id);return url.href;};
  const signature=()=>Array.from(chosen).join(',');
  const setParam=url=>{
    if(chosen.size)url.searchParams.set('compare',signature());
    else url.searchParams.delete('compare');
    return url;
  };
  const current=()=>Array.from(chosen,id=>byId.get(id));
  function mark(id,on){
    const button=buttons.get(id),name=byId.get(id).name;
    button.setAttribute('aria-pressed',String(on));
    button.setAttribute('aria-label',name+(on?'，从对比中移除':'，加入对比'));
    button.textContent=on?'✓ 已选对比':'＋ 加入对比';
  }
  function paint(){
    const n=chosen.size;
    tray.hidden=!n;open.disabled=n<2;
    open.textContent=n<2?'再选 1 项':'对比 '+n+' 项';
    manage.textContent='已选 '+n+' 项';
    if(!n)manage.setAttribute('aria-expanded','false');
    picks.replaceChildren(...current().map(({id,name})=>{
      const chip=elem('button',name+' ×');
      chip.type='button';chip.dataset.dsRemove=id;chip.title='移除 '+name;chip.setAttribute('aria-label',chip.title);
      return chip;
    }));
  }
  function save(){
    history.replaceState(history.state,'',setParam(new URL(location.href)));
    paint();
  }
  function toggle(id){
    if(chosen.has(id))chosen.delete(id);
    else if(chosen.size===3){announce('最多对比 3 项，请先移除一项。');return;}
    else chosen.add(id);
    mark(id,chosen.has(id));save();
  }
  // Keep the existing buttons when search, sorting or paging detaches a card.
  for(const {node,id} of records){
    const button=elem('button','','ds-pick');button.type='button';button.dataset.dsPick=id;
    buttons.set(id,button);mark(id,false);
    node.querySelector('.catalog-card-links').append(button);
  }
  $('#ds-hint').textContent='点击名称查看档案 · 可对比 2–3 项';
  library.addEventListener('click',e=>{
    const button=e.target.closest('[data-ds-pick]');
    if(button)toggle(button.dataset.dsPick);
  });
  manage.addEventListener('click',()=>{
    manage.setAttribute('aria-expanded',String(manage.getAttribute('aria-expanded')!=='true'));
  });
  picks.addEventListener('click',e=>{
    const chip=e.target.closest('[data-ds-remove]');
    if(!chip)return;
    const id=chip.dataset.dsRemove,index=[...picks.children].indexOf(chip);
    toggle(id);
    const fallback=buttons.get(id).isConnected?buttons.get(id):$('#dataset-search');
    (picks.children[index]||picks.lastElementChild||fallback).focus();
  });
  $('#ds-clear').addEventListener('click',()=>{
    const first=current().map(r=>buttons.get(r.id)).find(b=>b.isConnected&&b.getBoundingClientRect().top>0&&b.getBoundingClientRect().bottom<innerHeight);
    for(const id of chosen)mark(id,false);
    chosen.clear();save();
    (first||$('#dataset-search')).focus();
  });

  function fields({profile}){
    const data=new Map();
    for(const dt of profile.querySelectorAll(':scope > .dataset-fields > dt'))data.set(dt.textContent,dt.nextElementSibling.textContent);
    data.set('资源介绍',profile.querySelector('.dataset-description').textContent);
    return data;
  }
  const external=(href,label)=>{
    const a=elem('a',label);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a;
  };
  function picture(record){
    const original=record.profile.querySelector('.dataset-figures a');
    if(!original)return elem('span','暂无示例图','ds-placeholder');
    // Use the catalog's optimized thumbnail. The full file only opens on request.
    const figure=elem('figure'),link=original.cloneNode(true);
    link.querySelector('img').loading='lazy';
    figure.append(link,elem('figcaption'));
    return figure;
  }
  const plain=s=>s.replace(/\s+/g,' ').trim().replace(/([\\|*_[\]<>])/g,'\\$1');
  const mdLink=(label,href)=>'['+plain(label)+']('+href.replace(/\(/g,'%28').replace(/\)/g,'%29')+')';
  let rows=[],heading=[],names=[],rendered='';
  function updateDiff(){
    for(const row of rows)row.tr.hidden=diff.checked&&row.same;
    const line=cells=>'| '+cells.join(' | ')+' |';
    markdown.dataset.copy=[heading,heading.map(()=>'---'),...rows.filter(r=>r.values&&!r.tr.hidden).map(r=>r.values)].map(line).join('\n');
  }
  function build(){
    const items=current(),data=items.map(fields);
    const sources=items.map(r=>[...r.profile.querySelectorAll('.dataset-profile-links a')]);
    const head=table.createTHead(),tr=head.insertRow(),body=table.createTBody();
    names=items.map(r=>r.name);
    table.classList.toggle('ds-long',names.some(n=>n.length>(items.length===3?10:15)));
    heading=['对比项目',...items.map(r=>mdLink(r.name,profileURL(r.id)))];
    const col=elem('th','数据集');col.scope='col';tr.append(col);
    for(const r of items){
      const th=elem('th');th.scope='col';
      const a=external(profileURL(r.id),r.name);a.title='查看 '+r.name+' 完整档案';
      th.append(a);tr.append(th);
    }
    function add(label,values,render,md){
      const tr=body.insertRow(),th=elem('th',label);th.scope='row';tr.append(th);
      const same=new Set(values).size===1;
      for(const [i,v] of values.entries()){
        const td=tr.insertCell();td.dataset.name=names[i];
        if(render)render(td,i);else td.textContent=v;
      }
      rows.push({tr,same,values:md===null?null:[label,...(md||values.map(plain))]});
    }
    add('数据示例',items.map(r=>r.profile.querySelector('.dataset-figures a')?.href||''),
      (td,i)=>td.append(picture(items[i])),null);
    for(const label of ['研究方向','适用任务','发表信息','论文题目','团队与作者','开放状态']){
      if(!data.some(fields=>fields.has(label)))continue;
      add(label,data.map(fields=>fields.get(label)||'见原文说明'));
    }
    add('资源入口',sources.map(list=>list.map(a=>a.href).join(' ')),(td,i)=>{
      if(!sources[i].length)td.textContent='见资源档案';
      for(const a of sources[i])td.append(external(a.href,a.textContent));
    },sources.map(list=>list.map(a=>mdLink(a.textContent.replace(/\s*↗$/u,''),a.href)).join(' · ')||'见资源档案'));
    add('资源介绍',data.map(fields=>fields.get('资源介绍')));
    const shared=rows.filter(r=>r.same).length;
    diff.disabled=!shared;
    if(!shared)diff.checked=false;
    diff.parentElement.title=shared?'隐藏 '+shared+' 项相同内容':'所有项目均有差异';
    bindImageErrors(table);updateDiff();
  }
  diff.addEventListener('change',()=>{updateDiff();scroller.scrollTop=0;});
  function show(){
    if(dialog.open&&rendered===signature())return;
    const url=setParam(base());url.hash=hash;share.dataset.copy=url.href;
    rows=[];table.replaceChildren();build();rendered=signature();
    if(!dialog.open)dialog.showModal();
    document.documentElement.classList.add('ds-modal-open');
    scroller.scrollTop=0;
  }
  function restore(){
    const url=new URL(location.href);
    for(const id of chosen)mark(id,false);
    chosen.clear();
    for(const id of (url.searchParams.get('compare')||'').split(',')){
      if(byId.has(id)){chosen.add(id);mark(id,true);}
      if(chosen.size===3)break;
    }
    if(url.hash===hash&&chosen.size<2){
      url.hash='catalog';
      announce('链接中的有效数据集不足两项，请重新选择。');
    }
    if(url.searchParams.has('compare'))setParam(url);
    if(url.href!==location.href)history.replaceState(history.state,'',url);
    paint();
    if(url.hash===hash)show();
    else if(dialog.open)dialog.close();
  }
  open.addEventListener('click',()=>{
    if(chosen.size<2)return;
    const url=setParam(new URL(location.href));url.hash=hash;
    enterComparison(url,open);show();
  });
  const enterComparison=window.MMIFusionUI.bindComparisonDismiss(dialog,$('#ds-close'),hash,'dsCompare',()=>{
    const url=new URL(location.href);url.hash='catalog';
    history.replaceState(history.state,'',url);
    // A shared link has no opener. The category list can take up the entire
    // first screen, so reveal the focused input itself above the sticky tray.
    const search=$('#dataset-search');
    search.focus({preventScroll:true});
    search.scrollIntoView({block:'start',behavior:'instant'});
  });
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    document.documentElement.classList.remove('ds-modal-open');
    table.replaceChildren();rows=[];rendered='';delete markdown.dataset.copy;
  });
  addEventListener('popstate',restore);
  addEventListener('hashchange',restore);
  addEventListener('pageshow',e=>{if(e.persisted)restore();});
  restore();
};

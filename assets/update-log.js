/* Search the existing, dated log in place. The full archive and links
   remain available with JavaScript disabled and no second index request. */
(() => {
  'use strict';
  const root=document.getElementById('updates');
  if(!root)return;
  const field=root.querySelector('#update-query'),group=root.querySelector('#update-group');
  const clear=root.querySelector('#update-clear'),status=root.querySelector('#update-status');
  const latest=root.querySelector(':scope > .update-list');
  const archives=[...root.querySelectorAll('.update-history,.dataset-update-history')];
  const dates=[...root.querySelectorAll('.update-date-nav a')].map(a=>{
    const day=document.getElementById(a.hash.slice(1)),label=day.querySelector('small');
    return {a,day,label,original:label.textContent};
  });
  const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
  const entries=[...root.querySelectorAll('.update-entry')].map(node=>{
    const iso=node.querySelector('time').dateTime.slice(0,10);
    const detail=node.querySelector('.update-more');
    const text=[node.querySelector('h3,h4').textContent,...Array.from(node.querySelectorAll('ul li'),n=>n.textContent)];
    const variants=['-','.','/',''].map(joiner=>iso.replaceAll('-',joiner));
    const [year,month,date]=iso.split('-');
    return {node,detail,group:node.closest('.dataset-update-history')?'archive':'site',
      text:normalize([...variants,year+'年'+month+'月'+date+'日',year+'年'+Number(month)+'月'+Number(date)+'日',...text].join(' '))};
  });
  let initial;
  function filter(){
    const words=normalize(field.value).split(' ').filter(Boolean);
    const active=Boolean(words.length||group.value);
    if(active&&!initial)initial=new Map([...root.querySelectorAll('details:not(.update-sources)')].map(d=>[d,d.open]));
    let count=0;
    for(const item of entries){
      const matched=(!group.value||item.group===group.value)&&words.every(word=>item.text.includes(word));
      item.node.hidden=!matched;
      if(!matched)continue;
      count++;
      if(item.detail&&words.length)item.detail.open=true;
    }
    latest.hidden=!latest.querySelector('.update-entry:not([hidden])');
    for(const {a,day,label,original} of dates){
      const n=day.querySelectorAll('.update-entry:not([hidden])').length;
      a.hidden=day.hidden=!n;
      const text=words.length?n+' 条匹配':original;
      if(label.textContent!==text)label.textContent=text;
    }
    for(const archive of archives){
      archive.hidden=!archive.querySelector('.update-day:not([hidden])');
      if(active&&!archive.hidden)archive.open=true;
    }
    if(!active&&initial){
      for(const [item,open] of initial)item.open=open;
      initial=null;
    }
    clear.disabled=!active;
    status.hidden=!active;
    status.textContent=!active?'':count?'找到 '+count+' 条更新。':'没有找到记录，试试其他日期或关键词。';
  }
  function reset(){
    field.value='';group.value='';filter();
  }
  field.addEventListener('input',e=>{if(!e.isComposing)filter();});
  field.addEventListener('compositionend',filter);
  group.addEventListener('change',filter);
  clear.addEventListener('click',()=>{reset();field.focus({preventScroll:true});});
  addEventListener('hashchange',()=>{
    // A previously shared archive link still works after narrowing the log.
    const target=document.getElementById(location.hash.slice(1));
    if(!target?.matches('.update-day')||!target.hidden)return;
    reset();target.closest('details').open=true;
    target.scrollIntoView({block:'start',behavior:'instant'});
  });
  root.querySelector('.update-tools').hidden=false;
  filter();
})();

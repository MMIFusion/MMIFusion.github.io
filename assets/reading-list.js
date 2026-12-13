// Portable bookmarks use the site's stable article IDs. Titles and destinations
// always come from this edition of the archive, never from an imported file.
(() => {
  const library=window.MMIFusionUI?.readingList;
  const dialog=document.getElementById('reading-list');
  if (!library || !dialog?.showModal) return;
  const button=document.getElementById('reading-list-open');
  const get=name=>dialog.querySelector('[data-shelf-'+name+']');
  const status=get('status'),file=get('file'),preview=get('preview'),merge=get('merge');
  const format='mmifusion-bookmarks',version=1;
  let selection=null, generation=0;

  function clearImport() {
    generation++;
    selection=null;status.textContent='';file.value='';
    preview.replaceChildren();preview.hidden=merge.hidden=true;
  }
  function describe() {
    const articles=library.entries();
    get('total').textContent=button.querySelector('span').textContent=String(articles.length);
    for(const key of ['view','backup','markdown']) get(key).disabled=!articles.length;
    if(!selection) return;
    const additions=selection.filter(id=>library.lookup(id)&&!library.contains(id));
    const unknown=selection.filter(id=>!library.lookup(id)).length;
    const existing=selection.length-additions.length-unknown;
    const stats=['可新增 '+additions.length+' 篇'];
    if(existing) stats.push(existing+' 篇已收藏');
    if(unknown) stats.push(unknown+' 篇不在当前目录');
    status.textContent=stats.join('，')+'。';
    merge.hidden=preview.hidden=!additions.length;
    merge.textContent='合并 '+additions.length+' 篇收藏';
    preview.replaceChildren(...additions.slice(0,5).map(id=>{
      const row=document.createElement('li');row.textContent=library.lookup(id).title;return row;
    }));
    if(additions.length>5){
      const row=document.createElement('li');row.textContent='另有 '+(additions.length-5)+' 篇';preview.append(row);
    }
  }
  function download(type) {
    const articles=library.entries();
    if(!articles.length) return;
    const backup=type==='json';
    const safeTitle=text=>text.replace(/[\n\r]+/g,' ').replace(/[\\[\]*_`<>]/g,'\\$&');
    const contents=backup ? JSON.stringify({format,version,ids:articles.map(item=>item.id)},null,2) :
      ['# 多模态信息融合 · 阅读清单','',...articles.map(article=>
        '- ['+safeTitle(article.title)+'](<'+article.url+'>) · '+article.date)].join('\n');
    const link=document.createElement('a');
    const url=URL.createObjectURL(new Blob([contents+'\n'],{type:backup?'application/json':'text/markdown;charset=utf-8'}));
    link.href=url;link.download='MMIFusion-'+(backup?'收藏备份':'阅读清单')+'-'+articles.length+'篇.'+type;
    dialog.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  button.addEventListener('click',()=>{clearImport();describe();dialog.showModal();dialog.scrollTop=0;});
  dialog.querySelector('.quick-close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const b=dialog.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();
  });
  dialog.addEventListener('close',()=>{if(!dialog.open)clearImport();});
  get('view').addEventListener('click',()=>{dialog.close();library.show();});
  get('backup').addEventListener('click',()=>download('json'));
  get('markdown').addEventListener('click',()=>download('md'));
  get('choose').addEventListener('click',()=>file.click());
  function revealImport(){
    // Keep the review and confirm action in view on short phones. Only the
    // dialog scrolls; the reader's position in the article list stays put.
    if(!dialog.open) return;
    const section=dialog.querySelector('.shelf-import');
    dialog.scrollTop=Math.max(0,section.offsetTop-dialog.querySelector('.quick-heading').offsetHeight);
  }
  file.addEventListener('change',async()=>{
    const chosen=file.files[0];
    if(!chosen) return;
    clearImport();
    if(chosen.size>512*1024){status.textContent='文件超过 512 KB，请选择本站导出的收藏备份。';revealImport();return;}
    const request=generation;
    try {
      const text=await chosen.text();
      if(request!==generation || !dialog.open) return;
      const data=JSON.parse(text);
      if(data?.format!==format || data.version!==version || !Array.isArray(data.ids) ||
          data.ids.length>10000 || !data.ids.every(id=>typeof id==='string' && /^[a-f0-9]{12}$/.test(id))) throw Error();
      selection=[...new Set(data.ids)];
      describe();
    } catch {
      if(request===generation)status.textContent='无法识别该文件，请选择本站导出的 JSON 收藏备份。';
    }
    if(request===generation) revealImport();
  });
  merge.addEventListener('click',()=>{
    if(!selection) return;
    const ids=selection;clearImport();
    const {added,temporary}=library.merge(ids);
    status.textContent='已添加 '+added+' 篇。'+(temporary?
      '浏览器无法保存其中 '+temporary+' 篇，关闭页面前请先备份。':'已有收藏均已保留。');
    get('choose').focus({preventScroll:true});revealImport();
  });
  document.querySelector('.collection').addEventListener('reading-list-change',describe);
  addEventListener('pagehide',()=>{if(dialog.open)dialog.close();});
  describe();button.hidden=false;
})();

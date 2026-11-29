/* Match the starts of corresponding source and preview blocks without
   changing manuscript text, heading margins, or publication layout. */
(() => {
  'use strict';
  function init(studio){
    if(!studio)return;
    const find=s=>studio.querySelector(s);
    const field=find('#sub-source'),preview=find('#sub-preview'),toggle=find('#sub-scroll-mode');
    const expand=find('#sub-expand-editor'),restore=find('#sub-restore-preview');
    if(!field||!preview||!toggle||!expand||!restore)return;
    const editor=window.SubmissionSource;editor?.init(field);
    const mobile=matchMedia('(max-width:760px)'),printing=matchMedia('print');
    const label=toggle.querySelector('.sub-scroll-label');
    let preference='page', mode='page', expanded=false, frame=0, article, shifted=[];
    const mirror=document.createElement('textarea');
    mirror.className='sub-writing-surface sub-source-measure';mirror.inert=true;mirror.readOnly=true;
    mirror.tabIndex=-1;mirror.setAttribute('aria-hidden','true');field.after(mirror);
    function clearOffsets(){
      editor?.clearGaps();
      for(const el of shifted)el.style.removeProperty('--sub-align-offset');
      shifted=[];preview.style.removeProperty('--sub-preview-trailing-gap');
    }
    function align(){
      frame=0;
      if(printing.matches)return;
      editor?.refresh();
      if(mode!=='page')return;
      if(!editor?.active()){
        if(field.clientWidth){
          if(mirror.value!==field.value)mirror.value=field.value;
          field.style.setProperty('--sub-source-height',Math.ceil(mirror.scrollHeight+2)+'px');
        }
        return;
      }
      if(preview.getAttribute('aria-busy')==='true')return;
      clearOffsets();
      editor.measure();
      if(!article)return;
      // Each section's mapped blocks share one parent. Pasted WeChat HTML
      // can retain transparent wrappers around that row of siblings. Move
      // those siblings together, never both a wrapper and its descendants.
      const elements=[];
      for(const section of article.children){
        if(!section.matches('[data-submission-meta],[data-submission-body]'))continue;
        const group=section.querySelector('[data-source-start]')?.parentElement||section;
        for(const block of group.children)elements.push(block);
      }
      const coordinates=new Map(),count=editor.lineCount();
      let previous=-1;
      for(const el of elements){
        if(!el.hasAttribute('data-source-start'))continue;
        const line=Number(el.dataset.sourceStart);
        if(!Number.isInteger(line)||line<=previous||line>=count)continue;
        previous=line;
        coordinates.set(el,{line,left:editor.lineTop(line),right:el.getBoundingClientRect().top});
      }
      // Read all natural positions first. Each new spacer advances just the
      // earlier column, so the next block starts at the same page y in both.
      const gaps=[];
      let leftGap=0,rightGap=0;
      for(const el of elements){
        const coord=coordinates.get(el);
        if(coord){
          const delta=coord.right+rightGap-(coord.left+leftGap);
          if(delta>.5){
            // CodeMirror stores line widget heights as integer CSS pixels.
            const height=Math.round(delta);gaps.push({line:coord.line,height});leftGap+=height;
          }else if(delta<-.5)rightGap-=delta;
        }
        if(rightGap){
          el.style.setProperty('--sub-align-offset',rightGap+'px');shifted.push(el);
        }
      }
      editor.addGaps(gaps);
      if(rightGap)preview.style.setProperty('--sub-preview-trailing-gap',rightGap+'px');
    }
    function schedule(){if(!frame&&!printing.matches)frame=requestAnimationFrame(align);}
    function refresh(){
      const single=mobile.matches||expanded;
      mode=single?'page':preference;studio.dataset.scrollMode=mode;
      if(expanded)studio.dataset.editorExpanded='true';else delete studio.dataset.editorExpanded;
      clearOffsets();editor?.setActive(!single);editor?.wholePage(mode==='page');
      toggle.disabled=single;toggle.dataset.mode=mode;
      label.textContent=mode==='page'?'整页滚动':'独立滚动';
      toggle.title=single?'单栏编辑使用整页滚动':label.textContent+'，切换为'+(mode==='page'?'独立滚动':'整页滚动');
      toggle.setAttribute('aria-label',toggle.title);
      expand.hidden=expanded;restore.hidden=!expanded;
      expand.setAttribute('aria-expanded',String(!expanded));restore.setAttribute('aria-expanded',String(!expanded));
      studio.dispatchEvent(new CustomEvent('submission-layout-change',{bubbles:true,detail:{mode,expanded}}));schedule();
    }
    toggle.addEventListener('click',()=>{
      if(mobile.matches||expanded)return;
      preference=preference==='page'?'independent':'page';refresh();
    });
    expand.addEventListener('click',()=>{
      if(mobile.matches||expanded)return;
      expanded=true;refresh();field.focus({preventScroll:true});
    });
    restore.addEventListener('click',()=>{
      if(!expanded)return;expanded=false;refresh();expand.focus({preventScroll:true});
    });
    mobile.addEventListener('change',()=>{
      if(printing.matches)return;
      if(expanded&&mobile.matches){expanded=false;find('[data-editor-pane="edit"]')?.click();}
      refresh();
    });
    field.addEventListener('input',schedule);
    field.addEventListener('submission-font-change',schedule);
    preview.addEventListener('load',schedule,true);preview.addEventListener('error',schedule,true);
    const widths=new WeakMap();
    const resize=new ResizeObserver(entries=>{
      for(const entry of entries){
        const width=entry.contentRect.width;
        if(entry.target===article||width!==widths.get(entry.target)){widths.set(entry.target,width);schedule();}
      }
    });
    resize.observe(preview);resize.observe(field);
    function watch(){
      const next=preview.querySelector('article');
      if(next!==article){if(article)resize.unobserve(article);article=next;if(article)resize.observe(article);}
      schedule();
    }
    new MutationObserver(watch).observe(preview,{childList:true,attributes:true,attributeFilter:['aria-busy']});
    window.addEventListener('resize',schedule,{passive:true});
    document.fonts?.addEventListener('loadingdone',schedule);
    printing.addEventListener('change',()=>{if(!printing.matches)refresh();});
    watch();refresh();
  }
  window.SubmissionView={init};
})();

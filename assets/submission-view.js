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
    let preference='page', mode='page', expanded=false, frame=0, verifyFrame=0, article, styleCommit;
    const offsets=new Map();
    const mirror=document.createElement('textarea');
    mirror.className='sub-writing-surface sub-source-measure';mirror.inert=true;mirror.readOnly=true;
    mirror.tabIndex=-1;mirror.setAttribute('aria-hidden','true');field.after(mirror);
    function cssZoom(node){
      if(node.currentCSSZoom)return node.currentCSSZoom;
      let scale=1;
      for(let el=node;el;el=el.parentElement)scale*=Number(getComputedStyle(el).zoom)||1;
      return scale;
    }
    function clearOffsets(){
      editor?.clearGaps();
      for(const el of offsets.keys())el.style.removeProperty('--sub-align-offset');
      offsets.clear();preview.style.removeProperty('--sub-preview-trailing-gap');
    }
    function align(immediate=false){
      frame=0;
      if(printing.matches)return;
      const commit=styleCommit?.article===article?styleCommit:null;
      editor?.refresh();
      if(mode!=='page')return;
      if(!editor?.active()){
        if(field.clientWidth && (studio.dataset.sourceFormat!=='html'||mobile.matches||expanded)){
          if(mirror.value!==field.value)mirror.value=field.value;
          field.style.setProperty('--sub-source-height',Math.ceil(mirror.scrollHeight+2)+'px');
        }
        return;
      }
      if(studio.dataset.sourceFormat!=='markdown'||preview.getAttribute('aria-busy')==='true')return;
      clearOffsets();
      // HTML markup can occupy hundreds of source lines for one printed
      // table. Its preview always flows naturally. Only Markdown has anchors.
      if(!article?.querySelector('[data-source-start]'))return;
      editor.measure();
      const elements=article.querySelectorAll(':scope > [data-submission-meta] > *, :scope > [data-submission-body] > *');
      const anchors=new Map(),count=editor.lineCount();
      let previous=-1;
      for(const el of elements){
        if(!el.hasAttribute('data-source-start'))continue;
        const line=Number(el.dataset.sourceStart);
        if(!Number.isInteger(line)||line<=previous||line>=count)continue;
        previous=line;anchors.set(el,line);
      }
      if(!anchors.size)return;
      const currentArticle=article;
      function fit(pass){
        verifyFrame=0;
        if(article!==currentArticle||mode!=='page'||printing.matches||!editor.active()||preview.getAttribute('aria-busy')==='true')return;
        const positions=new Map(),sourceZoom=cssZoom(editor.scrollElement()),previewZoom=cssZoom(preview);
        let worst=0;
        // Read both columns in a single layout state. Line boxes can settle
        // to a different position after CodeMirror commits wrapping and widgets.
        for(const [el,line] of anchors){
          const left=editor.lineTop(line),right=el.getBoundingClientRect().top;
          worst=Math.max(worst,Math.abs(left-right));
          positions.set(el,{line,left,naturalRight:right-(offsets.get(el)||0)*previewZoom});
        }
        if(pass>0 && worst<.8)return;
        let extraSource=0,shift=0;
        const gaps=[];
        for(const el of elements){
          const point=positions.get(el);
          if(point){
            const required=point.left+extraSource-point.naturalRight;
            if(pass<2 && required<shift-.5){
              // Keep document order and block spacing when the preview is
              // taller. Widget heights in CodeMirror are integer CSS pixels.
              const height=Math.round((shift-required)/sourceZoom);
              if(height)gaps.push({line:point.line,height});
              extraSource+=height*sourceZoom;
              shift=required+height*sourceZoom;
            }else{
              // The last pass only adjusts preview translations using actual
              // text positions, so further rounding cannot accumulate.
              shift=required;
            }
          }
          const local=shift/previewZoom;
          if(local!==(offsets.get(el)||0)){
            if(local){el.style.setProperty('--sub-align-offset',local+'px');offsets.set(el,local);}
            else{el.style.removeProperty('--sub-align-offset');offsets.delete(el);}
          }
        }
        editor.addGaps(gaps);
        if(shift>0)preview.style.setProperty('--sub-preview-trailing-gap',shift/previewZoom+'px');
        else preview.style.removeProperty('--sub-preview-trailing-gap');
        // A real resize/edit cancels this verification. Scrolling does not
        // start one. At most two frames follow the initial layout pass.
        if(pass<2){
          if(immediate || commit)fit(pass+1);
          else verifyFrame=requestAnimationFrame(()=>fit(pass+1));
        }
      }
      fit(0);
      commit?.restore();
    }
    function schedule(){
      if(verifyFrame){cancelAnimationFrame(verifyFrame);verifyFrame=0;}
      if(!frame&&!printing.matches)frame=requestAnimationFrame(()=>align());
    }
    function refresh(){
      const single=mobile.matches||expanded;
      mode=single?'page':preference;studio.dataset.scrollMode=mode;
      if(expanded)studio.dataset.editorExpanded='true';else delete studio.dataset.editorExpanded;
      clearOffsets();editor?.setActive(!single);editor?.wholePage(mode==='page' && studio.dataset.sourceFormat==='markdown');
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
    let articleSize='';
    const resize=new ResizeObserver(entries=>{
      for(const entry of entries){
        const width=entry.contentRect.width;
        if(entry.target===article){
          const size=width+'x'+entry.contentRect.height;
          if(size!==articleSize){articleSize=size;schedule();}
        }else if(width!==widths.get(entry.target)){widths.set(entry.target,width);schedule();}
      }
    });
    resize.observe(preview);resize.observe(field);
    function watch(){
      const next=preview.querySelector('article');
      if(next===article)return;
      if(article)resize.unobserve(article);
      article=next;articleSize='';
      if(article)resize.observe(article);
      schedule();
    }
    new MutationObserver(watch).observe(preview,{childList:true});
    window.addEventListener('resize',schedule,{passive:true});
    document.fonts?.addEventListener('loadingdone',schedule);
    printing.addEventListener('change',()=>{if(!printing.matches)refresh();});
    watch();refresh();
    const readingBlocks='h1,h2,h3,h4,h5,h6,p,li,pre,blockquote,table,figure,img';
    function readingPosition(){
      if(!article || !preview.clientHeight || expanded)return null;
      const pane=preview.getBoundingClientRect();
      const bar=find('#sub-preview-pane .sub-panel-bar').getBoundingClientRect();
      const top=Math.max(0,bar.bottom,pane.top),bottom=Math.min(innerHeight,pane.bottom);
      if(top>=bottom || (mode==='page'?pane.top>=bar.bottom-1:preview.scrollTop<1))return null;
      function visibleBlock(selector){
        const blocks=article.querySelectorAll(selector);
        let intersecting=null;
        for(let index=0;index<blocks.length;index++){
          const el=blocks[index],rect=el.getBoundingClientRect();
          if(!rect.height || rect.bottom<=top)continue;
          if(rect.top>=bottom)break;
          if(selector!==readingBlocks && el.querySelector('div,section'))continue;
          // Prefer the start of an actual paragraph or picture; outer HTML
          // layout sections can span most of a manuscript.
          if(rect.top>=top-1)return {selector,index,y:rect.top,fraction:0,mode};
          intersecting={selector,index,y:top,fraction:(top-rect.top)/rect.height,mode};
        }
        return intersecting;
      }
      return visibleBlock(readingBlocks)||visibleBlock('section,div');
    }
    function settleStyle(anchor){
      watch();
      if(frame){cancelAnimationFrame(frame);frame=0;}
      if(verifyFrame){cancelAnimationFrame(verifyFrame);verifyFrame=0;}
      const expected=article;
      const block=anchor && expected?.querySelectorAll(anchor.selector)[anchor.index];
      function restore(){
        if(!block || article!==expected || anchor.mode!==mode)return;
        const rect=block.getBoundingClientRect(),delta=rect.top+rect.height*anchor.fraction-anchor.y;
        if(Math.abs(delta)>.5)(mode==='page'?window:preview).scrollBy({top:delta,behavior:'instant'});
      }
      const commit={article:expected,restore};
      styleCommit=commit;
      align(true);restore();
      // Flush the first ResizeObserver notification and any font/line-widget
      // verification while the template selector can still cover the commit.
      return new Promise(resolve=>{
        function afterLayout(){
          if(styleCommit===commit && article===expected && preview.getAttribute('aria-busy')!=='true'){
            restore();
            if(frame || verifyFrame){requestAnimationFrame(afterLayout);return;}
          }
          if(styleCommit===commit)styleCommit=null;
          resolve();
        }
        requestAnimationFrame(()=>requestAnimationFrame(afterLayout));
      });
    }
    return {readingPosition,settleStyle,setSourceFormat(format){
      if(studio.dataset.sourceFormat===format)return;
      studio.dataset.sourceFormat=format;
      clearOffsets();
      editor?.wholePage(mode==='page' && format==='markdown');
      schedule();
    }};
  }
  window.SubmissionView={init};
})();

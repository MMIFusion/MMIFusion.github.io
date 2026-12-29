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
    let preference='page', mode='page', expanded=false, frame=0, verifyFrame=0, article;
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
    function align(){
      frame=0;
      if(printing.matches)return;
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
        if(pass<2)verifyFrame=requestAnimationFrame(()=>fit(pass+1));
      }
      fit(0);
    }
    function schedule(){
      if(verifyFrame){cancelAnimationFrame(verifyFrame);verifyFrame=0;}
      if(!frame&&!printing.matches)frame=requestAnimationFrame(align);
    }
    // 手机直接使用原生输入框。切到双栏才加载行对齐组件，慢网下不打断正在进行的输入。
    const desktopScript=document.querySelector('#sub-desktop-editor');
    let requestedEditor=false;
    function loadEditor(){
      if(requestedEditor||window.CodeMirror||!desktopScript)return;
      requestedEditor=true;
      const script=document.createElement('script');
      script.src=desktopScript.href;
      script.onload=()=>{
        if(!window.CodeMirror||mobile.matches||expanded)return;
        if(document.activeElement===field)field.addEventListener('blur',refresh,{once:true});
        else refresh();
      };
      document.head.append(script);
    }
    function refresh(){
      const single=mobile.matches||expanded;
      if(!single)loadEditor();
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
    // At a mode change the entire page can shrink by thousands of pixels.
    // Carry the paragraph in view across that one reflow, then release both panes.
    let switchFrame=0;
    function readingPosition(){
      const box=preview.getBoundingClientRect(),bar=toggle.closest('.sub-panel-bar').getBoundingClientRect();
      const top=Math.max(box.top,bar.bottom),bottom=Math.min(box.bottom,innerHeight);
      if(!article || bottom<=top || preview.getAttribute('aria-busy')==='true')return;
      if(box.top>=bar.bottom-1 && !preview.scrollTop)return;
      const blocks=article.querySelectorAll(':scope > [data-submission-meta] > *, :scope > [data-submission-body] > *');
      const center=(top+bottom)/2;
      let target=article,nearest=Infinity;
      for(const block of blocks){
        const distance=Math.abs(block.getBoundingClientRect().top-center);
        if(distance<nearest){target=block;nearest=distance;}
      }
      const source=editor?.scrollElement()||field;
      const line=Number(target.dataset.sourceStart);
      const linked=studio.dataset.sourceFormat==='markdown' && editor?.active() && Number.isInteger(line) && line>=0 && line<editor.lineCount();
      return {target,line,linked,top:target.getBoundingClientRect().top,edge:top,
        sourceOffset:source.scrollTop-source.getBoundingClientRect().top/cssZoom(source)};
    }
    function restorePosition(position){
      if(!position.target.isConnected || expanded || mobile.matches || printing.matches || preview.getAttribute('aria-busy')==='true')return;
      const {target,line,linked,top,edge,sourceOffset}=position;
      const source=editor?.scrollElement()||field;
      if(mode==='independent'){
        const offset=target.getBoundingClientRect().top-preview.getBoundingClientRect().top;
        preview.scrollTop+=(offset+edge-top)/cssZoom(preview);
      }
      // At the very end of a draft a pane cannot scroll far enough on its
      // own. Move the page only by the distance left after the pane clamps.
      const delta=target.getBoundingClientRect().top-top;
      if(Math.abs(delta)>1)window.scrollBy({top:delta,behavior:'instant'});
      if(linked){
        if(mode==='independent')source.scrollTop+=(editor.lineTop(line)-top)/cssZoom(source);
      }else source.scrollTop=sourceOffset+source.getBoundingClientRect().top/cssZoom(source);
    }
    function changeLayout(change,restoreReading){
      cancelAnimationFrame(switchFrame);
      studio.classList.toggle('sub-switching-scroll',Boolean(restoreReading));
      change();
      if(!restoreReading)return;
      // A non-overlay scrollbar changes line wrapping and can queue another
      // alignment pass. Release native anchoring after that pass, not mid-layout.
      let pass=0;
      function finishSwitch(){
        if(++pass<=2)restoreReading();
        if(pass<3 || ((frame || verifyFrame) && pass<6)){
          switchFrame=requestAnimationFrame(finishSwitch);
          return;
        }
        studio.classList.remove('sub-switching-scroll');
        switchFrame=0;
      }
      switchFrame=requestAnimationFrame(finishSwitch);
    }
    // 单栏切换会改变换行和文稿总长。只在正文中段保留阅读进度，不把它套到主动跳转上。
    const panes=find('.sub-panes'), tabs=find('.sub-mobile-switch');
    let shortProgress=0;
    function keepProgress(change){
      const edge=document.querySelector('.navigation-surface').getBoundingClientRect().bottom+tabs.offsetHeight;
      function bounds(){
        const box=panes.getBoundingClientRect();
        const end=mobile.matches && studio.dataset.pane==='preview' && article?.isConnected
          ? article.getBoundingClientRect().bottom : box.bottom;
        return {offset:edge-box.top,range:Math.max(0,end-box.top-(innerHeight-edge))};
      }
      const {offset,range}=bounds();
      // 带许多格式标记的 HTML 可能只呈现一小段文字。一屏能放下时没有滚动范围，
      // 保留来时的进度，切回长原稿才不会退到第一行。
      const ratio=range ? Math.min(1,offset/range) : shortProgress;
      shortProgress=0;
      if(offset < -1 || ratio<=0 || printing.matches){changeLayout(change);return;}
      changeLayout(change,()=>{
        const next=bounds();
        shortProgress=next.range ? 0 : ratio;
        const delta=ratio*next.range-next.offset;
        if(Math.abs(delta)>1)window.scrollBy({top:delta,behavior:'instant'});
      });
    }
    toggle.addEventListener('click',()=>{
      if(mobile.matches||expanded)return;
      const position=readingPosition();
      changeLayout(()=>{
        preference=preference==='page'?'independent':'page';refresh();
      },position && (()=>restorePosition(position)));
    });
    expand.addEventListener('click',()=>{
      if(mobile.matches||expanded)return;
      keepProgress(()=>{expanded=true;refresh();field.focus({preventScroll:true});});
    });
    restore.addEventListener('click',event=>{
      if(!expanded)return;
      const show=()=>{expanded=false;refresh();expand.focus({preventScroll:true});};
      if(event.isTrusted)keepProgress(show);
      else changeLayout(show);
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
      if(next!==article){shortProgress=0;if(article)resize.unobserve(article);article=next;if(article)resize.observe(article);}
      schedule();
    }
    new MutationObserver(watch).observe(preview,{childList:true,attributes:true,attributeFilter:['aria-busy']});
    window.addEventListener('resize',schedule,{passive:true});
    document.fonts?.addEventListener('loadingdone',schedule);
    printing.addEventListener('change',()=>{if(!printing.matches)refresh();});
    watch();refresh();
    return {keepProgress,setSourceFormat(format){
      if(studio.dataset.sourceFormat===format)return;
      studio.dataset.sourceFormat=format;
      clearOffsets();
      editor?.wholePage(mode==='page' && format==='markdown');
      schedule();
    }};
  }
  window.SubmissionView={init};
})();

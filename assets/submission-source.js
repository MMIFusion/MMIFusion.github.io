/* The textarea holds the canonical manuscript. The two-column editor adds
   measurable source lines and layout widgets without writing them into it. */
(() => {
  'use strict';
  let field,host,cm,codeRows,enabled=false,programmatic=false;
  let rowVisibility, rowChanges;
  const widgets=[];
  const active=()=>enabled && Boolean(cm);
  function selection(){
    if(!active())return {start:field.selectionStart,end:field.selectionEnd};
    return {start:cm.indexFromPos(cm.getCursor('from')),end:cm.indexFromPos(cm.getCursor('to'))};
  }
  function syncSelection(){
    if(!active())return;
    const {start,end}=selection();
    field.setSelectionRange(start,end);
  }
  function setSelection(start,end=start,{focus=true}={}){
    const clamp=v=>Math.min(field.value.length,Math.max(0,Number(v)||0));
    start=clamp(start);end=clamp(end);
    field.setSelectionRange(start,end);
    if(active()){
      if(focus)cm.focus();
      cm.setSelection(cm.posFromIndex(start),cm.posFromIndex(end),{scroll:focus});
    }else if(focus)field.focus({preventScroll:true});
  }
  function focus(){
    if(active())cm.focus();else field?.focus({preventScroll:true});
  }
  // Explicit jumps from the proof only. The independent pane can be taller
  // than the browser viewport, so CodeMirror's default "visible" bottom
  // edge is not necessarily on the reader's screen.
  function revealSelection(start,end,contained){
    setSelection(start,end,{focus:false});focus();
    if(!active())return null;
    const point=cm.posFromIndex(start);
    if(contained){
      cm.scrollTo(null,Math.max(0,cm.charCoords(point,'local').top-36));
      return cm.charCoords(point,'window').top;
    }
    return lineTop(point.line);
  }
  function refresh(){
    if(!active())return;
    if(cm.getValue()!==field.value){
      const {selectionStart:start,selectionEnd:end}=field;
      programmatic=true;
      try{cm.setValue(field.value);cm.clearHistory();setSelection(start,end,{focus:false});}
      finally{programmatic=false;}
    }
  }
  function setValue(value){
    field.value=String(value??'');
    refresh();field.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function clearGaps(){
    if(!widgets.length)return;
    cm.operation(()=>{for(const widget of widgets)widget.clear();widgets.length=0;});
  }
  function addGaps(gaps){
    if(!active()||!gaps.length)return;
    cm.operation(()=>{
      for(const {line,height} of gaps){
        const spacer=document.createElement('div');
        spacer.className='sub-source-gap';spacer.setAttribute('aria-hidden','true');spacer.style.height=height+'px';
        widgets.push(cm.addLineWidget(line,spacer,{above:true,noHScroll:true,handleMouseEvents:false}));
      }
    });
  }
  function forward(event){
    syncSelection();
    const posted=event.type==='paste'
      ? new ClipboardEvent('paste',{clipboardData:event.clipboardData,bubbles:true,cancelable:true})
      : new DragEvent(event.type,{dataTransfer:event.dataTransfer,bubbles:true,cancelable:true});
    if(!field.dispatchEvent(posted)){event.preventDefault();event.stopPropagation();}
  }
  // CodeMirror mounts the whole Markdown source for paragraph alignment. Give
  // the browser advance notice for nearby rows only, including on reversals.
  function watchPageRows(wanted){
    if(!window.IntersectionObserver || wanted===Boolean(rowVisibility))return;
    if(!wanted){
      rowChanges.disconnect();
      rowVisibility.disconnect();
      rowChanges=rowVisibility=null;
      for(const row of codeRows.querySelectorAll('.sub-near-row'))row.classList.remove('sub-near-row');
      return;
    }
    const observer=new IntersectionObserver(entries=>{
      if(rowVisibility!==observer)return;
      for(const {target,isIntersecting} of entries){
        if(target.parentNode===codeRows)target.classList.toggle('sub-near-row',isIntersecting);
      }
    },{rootMargin:'2600px 0px'});
    rowVisibility=observer;
    rowChanges=new MutationObserver(records=>{
      for(const {removedNodes,addedNodes} of records){
        for(const row of removedNodes){
          if(row.nodeType!==Node.ELEMENT_NODE)continue;
          observer.unobserve(row);
          row.classList.remove('sub-near-row');
        }
        for(const row of addedNodes){
          if(row.nodeType===Node.ELEMENT_NODE)observer.observe(row);
        }
      }
    });
    rowChanges.observe(codeRows,{childList:true});
    for(const row of codeRows.children)observer.observe(row);
  }
  function create(){
    host=document.createElement('div');host.id='sub-code-editor';host.className='sub-writing-surface';
    field.after(host);
    cm=window.CodeMirror(host,{value:field.value,lineWrapping:true,mode:null,tabSize:4,indentUnit:4,
      viewportMargin:10,screenReaderLabel:field.getAttribute('aria-label')||'原稿正文',spellcheck:false,
      extraKeys:{Tab:false,'Shift-Tab':false}});
    codeRows=cm.getWrapperElement().querySelector('.CodeMirror-code');
    cm.getInputField().setAttribute('aria-label',field.getAttribute('aria-label')||'原稿正文');
    // Detect font or user text-size changes even when the column width and
    // the preview's natural height happen to stay exactly the same.
    const probe=document.createElement('span');
    probe.className='sub-source-font-probe';probe.textContent='M国';probe.setAttribute('aria-hidden','true');
    cm.getWrapperElement().append(probe);
    new ResizeObserver(()=>field.dispatchEvent(new Event('submission-font-change'))).observe(probe);
    cm.on('beforeChange',(editor,change)=>{
      if(programmatic || field.maxLength<0 || change.origin==='undo' || change.origin==='redo')return;
      const removed=editor.indexFromPos(change.to)-editor.indexFromPos(change.from);
      const incoming=change.text.join('\n'),room=Math.max(0,field.maxLength-(field.value.length-removed));
      if(incoming.length<=room)return;
      if(!room){change.cancel();return;}
      const clipped=incoming.slice(0,room).replace(/[\uD800-\uDBFF]$/,'');
      change.update(change.from,change.to,clipped.split('\n'));
    });
    cm.on('changes',()=>{
      if(programmatic||!enabled)return;
      field.value=cm.getValue();syncSelection();field.dispatchEvent(new Event('input',{bubbles:true}));
    });
    cm.on('cursorActivity',()=>{if(!programmatic && enabled && field.value.length===cm.indexFromPos({line:cm.lastLine(),ch:Infinity}))syncSelection();});
    for(const type of ['paste','drop','dragover'])host.addEventListener(type,forward,true);
  }
  function setActive(wanted){
    wanted=Boolean(wanted&&window.CodeMirror);
    if(wanted===enabled){refresh();return;}
    if(!wanted){
      watchPageRows(false);syncSelection();clearGaps();enabled=false;host.hidden=true;field.hidden=false;return;
    }
    const start=field.selectionStart,end=field.selectionEnd;
    if(!cm)create();
    enabled=true;host.hidden=false;field.hidden=true;
    refresh();cm.refresh();setSelection(start,end,{focus:false});
  }
  function replaceSelection(value){
    const {start,end}=selection();
    const free=field.maxLength<0?Infinity:Math.max(0,field.maxLength-field.value.length+end-start);
    const insert=String(value).slice(0,free);
    if(active()){cm.replaceSelection(insert,'end','+input');return;}
    field.setRangeText(insert,start,end,'end');field.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function lineTop(line){
    if(!active())return null;
    // In whole-page mode every source row is mounted. Read the text box
    // below its widgets: CodeMirror's caret math rounds widget heights at
    // CSS zoom levels such as 125%, even when the actual boxes are exact.
    const row=codeRows.children[line-cm.getViewport().from];
    const text=row?.matches('pre')?row:row?.querySelector('pre.CodeMirror-line');
    return text?text.getBoundingClientRect().top:cm.charCoords({line,ch:0},'window').top;
  }
  window.SubmissionSource={
    init(node){field=node;},active,setActive,selection,setSelection,revealSelection,focus,refresh,setValue,getValue:()=>field.value,replaceSelection,
    scrollElement:()=>active()?cm.getScrollerElement():field,
    lineTop,lineCount:()=>cm?.lineCount()||0,clearGaps,addGaps,
    measure(){if(active())cm.refresh();},
    wholePage(value){
      const limit=value?Infinity:10;
      if(active()&&cm.getOption('viewportMargin')!==limit)cm.setOption('viewportMargin',limit);
      watchPageRows(active()&&value);
    }
  };
})();

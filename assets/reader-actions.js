/* Shared controls also used by the standalone color library. */
(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const visible = el => Boolean(el?.getClientRects().length);
  let toastTimer;
  const toast = (message) => {
    (document.querySelector('dialog[open]') || document.body).append($('#toast'));
    $('#toast').textContent = message;
    $('#toast').classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 2800);
  };
  // The native close event is queued after the dialog has been dismissed.
  // Keep the browser's return focus and any newer choice made in the meantime.
  function restoreDialogFocus(dialog,opener,previous,fallback) {
    const current=document.activeElement;
    if (dialog.open || current===opener || (current && current!==document.body &&
        current!==previous && !dialog.contains(current))) return;
    if (visible(opener)) opener.focus({preventScroll:true});
    else fallback?.();
  }
  // A dialog's queued "close" may arrive after Back, Forward and Escape.
  // Only explicit dismissal requests may consume a history entry. Keep the
  // background inert until the browser has completed that one traversal.
  function bindComparisonDismiss(dialog,button,fragment,marker,onShared){
    let returning=false;
    let origin=null;
    const dismiss=()=>{
      if(!dialog.open||returning)return;
      const active=location.hash===fragment;
      if(active&&history.state?.[marker]&&history.length>1){
        returning=true;
        history.back();
        return;
      }
      dialog.close();
      if(active)onShared();
    };
    addEventListener('popstate',()=>{returning=false;});
    addEventListener('pageshow',()=>{returning=false;});
    button.addEventListener('click',dismiss);
    dialog.addEventListener('cancel',event=>{event.preventDefault();dismiss();});
    dialog.addEventListener('click',event=>{
      if(event.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dismiss();
    });
    // A directory opened via a deep link still has its original fragment
    // after the reader scrolls away. Back may otherwise jump to that card.
    addEventListener('hashchange',event=>{
      const saved=origin;
      if(saved?.href!==location.href || new URL(event.oldURL).hash!==fragment)return;
      // Let the directory restore its filters and page before positioning it.
      requestAnimationFrame(()=>{
        if(saved!==origin || dialog.open || location.href!==saved.href || !visible(saved.opener))return;
        window.scrollTo({top:saved.y,behavior:'instant'});
        saved.opener.focus({preventScroll:true});
      });
    });
    return (url,opener)=>{
      origin=location.hash ? {href:location.href,y:scrollY,opener} : null;
      history.pushState({...history.state,[marker]:true},'',url);
    };
  }
  // 输入法选字期间不清空列表或改写地址。取消选字也保留当前页。
  function bindSearchInput(input,apply) {
    let initial;
    input.addEventListener('compositionstart',()=>{initial=input.value;});
    input.addEventListener('compositionend',()=>{
      const changed=input.value!==initial;
      initial=undefined;
      if(changed)apply();
    });
    input.addEventListener('input',event=>{
      if(!event.isComposing && initial===undefined)apply();
    });
  }
  // 只压紧方法名、出版机构缩写与年份之间的分隔符，避免把标题中无关的词拼成命中项。
  const paperKey = text => text
    .replace(/([a-z0-9])[_\p{Dash_Punctuation}−]+(?=[a-z0-9])/gu,'$1')
    .replace(/\b(acm|ieee)\s+(?=[a-z]+\s*20\d{2}\b)/g,'$1')
    .replace(/([a-z])\s+(?=20\d{2}\b)/g,'$1');
  // 同一模态对有多种连写、顺序和连接词，两个关键词都要出现在结果中。
  const ir='(?:ir|infrared)',vis='(?:vis|visible(?:\\s+light)?)';
  const join='(?:\\s+and\\s+|[\\s+&/_\\p{Dash_Punctuation}与和]+)';
  const irVis=new RegExp('(^|\\s)(?:'+ir+join+vis+'|'+vis+join+ir+')'+
    '(\\s+(?:image\\s+)?fusion|\\s*(?:图像)?融合)?(?=$|\\s)','giu');
  const modalityQuery = text => text.replace(
    /(?:红外光?(?:图像)?[\s与和及、/+_\p{Dash_Punctuation}]*可见光|可见光(?:图像)?[\s与和及、/+_\p{Dash_Punctuation}]*红外光?)(?:图像(?=融合))?/gu,
    ' 红外 可见光 ').replace(irVis,
    (_,start,fusion)=>start+'红外 可见光'+(fusion?' 融合':'')).trim();
  // 三个十进制通道与三枚 HEX 短色号分开处理。全角标点和空格写法也能从绘图软件粘贴。
  function rgbHex(value){
    const s=value.normalize('NFKC').trim();
    const inside=/^rgb\(([^()]*)\)$/i.exec(s)?.[1].trim();
    const raw=inside??s;
    if(!/^\d{1,3}(?:\s*,\s*\d{1,3}){2}$/.test(raw) && !(inside && /^\d{1,3}(?:\s+\d{1,3}){2}$/.test(inside)))return null;
    const channels=raw.split(/\s*,\s*|\s+/).map(Number);
    return channels.every(n=>n<=255)?'#'+channels.map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase():null;
  }
  // 初始化前合并一次早于脚本的输入，避免覆盖链接中的其他条件或污染后退历史。
  function applyEarlyFilters(fields, prefix='', hash=location.hash) {
    const edits=fields.filter(([,field])=>field?.hasAttribute('data-early-edit'));
    if(!edits.length)return;
    const url=new URL(location.href);
    for(const [key,field] of edits){
      field.removeAttribute('data-early-edit');
      const value=field.type==='checkbox' ? (field.checked?'1':'') : field.value;
      if(value)url.searchParams.set(prefix+key,value);
      else url.searchParams.delete(prefix+key);
    }
    url.searchParams.delete(prefix+'page');
    url.hash=hash;
    history.replaceState(history.state,'',url);
  }
  // 底部翻页直接回到新列表，只有一屏内的短距离移动才使用平滑滚动。
  function focusPageStart(target) {
    target.focus({preventScroll:true});
    const smooth=document.documentElement.dataset.motion!=='off' && Math.abs(target.getBoundingClientRect().top)<innerHeight;
    target.scrollIntoView({block:'start',behavior:smooth?'smooth':'instant'});
  }
  window.MMIFusionUI = {notify: toast, restoreDialogFocus, bindComparisonDismiss, bindSearchInput, applyEarlyFilters, focusPageStart, paperKey, modalityQuery, rgbHex};
  document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('close', () => {
    if (!dialog.open && dialog.contains($('#toast'))) {
      clearTimeout(toastTimer);
      $('#toast').classList.remove('visible');
      document.body.append($('#toast'));
    }
  }));
  // A one-line prompt loses TSV/Markdown row breaks. Build the manual copy
  // surface only when the clipboard fails and discard its contents on close.
  function manualCopy(text,button) {
    const owner=button.closest('dialog');
    if (!button.isConnected || (owner && !owner.open)) return;
    if (!/[\r\n]/.test(text) || typeof HTMLDialogElement==='undefined') {
      window.prompt('请复制以下内容：',text);return;
    }
    const dialog=document.createElement('dialog');
    dialog.className='manual-copy';dialog.setAttribute('aria-label','手动复制');
    const head=document.createElement('div'),title=document.createElement('h2'),close=document.createElement('button');
    title.textContent='手动复制';head.className='quick-heading';
    close.type='button';close.textContent='×';close.className='quick-close';close.setAttribute('aria-label','关闭手动复制');
    const note=document.createElement('p'),field=document.createElement('textarea');
    note.textContent='浏览器未允许直接复制。请复制下方选中的内容，保留表格换行。';
    field.setAttribute('aria-label','待复制的内容');field.readOnly=true;field.spellcheck=false;field.value=text;
    head.append(title,close);dialog.append(head,note,field);
    const dismiss=()=>dialog.close();
    close.addEventListener('click',dismiss);
    owner?.addEventListener('close',dismiss);
    dialog.addEventListener('close',()=>{
      owner?.removeEventListener('close',dismiss);
      dialog.remove();
      if(button.isConnected && (!owner||owner.open))button.focus({preventScroll:true});
    },{once:true});
    document.body.append(dialog);dialog.showModal();field.focus({preventScroll:true});field.select();
  }
  document.addEventListener('click', async event => {
      const button = event.target.closest('button[data-copy]');
      if (!button) return;
      const text = button.dataset.copy;
      try {
        await navigator.clipboard.writeText(text);
        toast(button.dataset.copyFeedback || `已复制：${text}`);
      } catch {
        manualCopy(text,button);
      }
  });
})();

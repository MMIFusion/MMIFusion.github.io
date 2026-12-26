// 仅在配色页靠近试排区时载入。输入和本机字体检测结果都留在当前页面。
(() => {
  'use strict';
  const studio=document.getElementById('font-studio');
  if(!studio)return;
  studio.dataset.typeMounted='';
  const get=(selector,root=studio)=>root.querySelector(selector);
  const all=(selector,root=studio)=>Array.from(root.querySelectorAll(selector));
  const modes=all('[data-type-mode]'), inputs=all('[data-type-input]');
  const size=get('[data-type-size]'),bold=get('[data-type-bold]'),italic=get('[data-type-italic]');
  const status=get('.type-status'),pager=get('[data-type-page]'),deck=get('.type-deck');
  const slots=()=>Number(getComputedStyle(studio).getPropertyValue('--slots'))||2;
  const keys=['zh','en','num'];
  const cards=all('.type-card').map(el=>({
    el, pin:get('[data-type-pin]',el),copy:get('[data-type-copy]',el),retry:get('.type-retry',el),
    lines:all('[data-type-line]',el),picks:all('[data-type-face]',el),pinned:false,revision:0
  }));
  const zh=[
    ['SimSun','宋体','宋体'],['Songti SC','宋体-简','STSongti-SC-Regular','Songti SC Regular'],
    ['SimHei','黑体','黑体'],['Microsoft YaHei','微软雅黑','MicrosoftYaHei','微软雅黑'],
    ['PingFang SC','苹方-简','PingFangSC-Regular'],['KaiTi','楷体','楷体','KaiTi_GB2312'],
    ['Kaiti SC','楷体-简','STKaitiSC-Regular','Kaiti SC Regular'],['FangSong','仿宋','仿宋','FangSong_GB2312'],
    ['Source Han Serif SC','思源宋体 SC','SourceHanSerifSC-Regular'],['Source Han Sans SC','思源黑体 SC','SourceHanSansSC-Regular'],
    ['DengXian','等线','等线'],['STSong','华文宋体','华文宋体'],['STHeiti','华文黑体','华文黑体'],
    ['STKaiti','华文楷体','华文楷体'],['STFangsong','华文仿宋','华文仿宋'],
    ['STXihei','华文细黑','华文细黑'],['Heiti SC','黑体-简','STHeitiSC-Medium','Heiti SC Medium'],
    ['Hiragino Sans GB','冬青黑体','HiraginoSansGB-W3']
  ];
  const latin=[
    ['Times New Roman','TimesNewRomanPSMT'],['Arial','ArialMT'],['Helvetica'],['Calibri'],['Cambria'],
    ['Helvetica Neue','HelveticaNeue'],['Georgia'],['Latin Modern Roman','LMRoman10-Regular'],
    ['CMU Serif','CMUSerif-Roman'],['Palatino Linotype','PalatinoLinotype-Roman'],
    ['Palatino','Palatino-Roman'],['Garamond'],['Aptos'],['Verdana'],['Tahoma'],['Times','Times-Roman'],
    ['DejaVu Sans','DejaVuSans'],['DejaVu Serif','DejaVuSerif'],['STIXGeneral','STIXGeneral-Regular'],
    ['Baskerville'],['Avenir Next','AvenirNext-Regular'],['Trebuchet MS','TrebuchetMS'],
    ['Optima','Optima-Regular'],['Gill Sans','GillSans'],['Didot'],['Consolas'],
    ['Courier New','CourierNewPSMT'],['Menlo','Menlo-Regular'],['Monaco'],['DejaVu Sans Mono','DejaVuSansMono']
  ];
  const builtIn={
    notoserifsc:'Noto Serif SC',notosanssc:'Noto Sans SC',lxgwwenkai:'霞鹜文楷',
    zcoolxiaowei:'站酷小薇体',zcoolqingkehuangyou:'站酷庆科黄油体',
    stixtwotext:'STIX Two Text',inter:'Inter',roboto:'Roboto',sourcesans3:'Source Sans 3',sourceserif4:'Source Serif 4',
    ebgaramond:'EB Garamond',lato:'Lato',opensans:'Open Sans',jetbrainsmono:'JetBrains Mono',inconsolata:'Inconsolata',
    ibmplexsans:'IBM Plex Sans',montserrat:'Montserrat',merriweather:'Merriweather',lora:'Lora',firasans:'Fira Sans',
    librebaskerville:'Libre Baskerville',crimsonpro:'Crimson Pro',oswald:'Oswald'
  };
  const fonts=new Map(), parts=new Map();
  const add=(id,label,kind,locals)=>fonts.set(id,{id,label,kind,locals});
  for(const [id,name,...aliases] of zh)add(id,name,'zh',[...aliases,id]);
  for(const [id,...aliases] of latin)add(id,id,'en',[...aliases,id]);
  for(const [id,name] of Object.entries(builtIn))add(id,name,['notoserifsc','notosanssc','lxgwwenkai','zcoolxiaowei','zcoolqingkehuangyou'].includes(id)?'zh':'en');
  const available=kind=>[...fonts.values()].filter(f=>f.kind===kind&&f.ready).map(f=>f.id);
  const label=id=>fonts.get(id).label;
  let catalog,count=0,mode='pair',page=0,options=[],messageTimer,measureFrame,zoom=1;

  // check() 对未声明的字体也可能为真，所以先用确切的 local 名称创建字面，再复用已验证的实例。
  async function checkLocal(font,index) {
    const source=font.locals.map(name=>'local("'+name+'")').join(',');
    try{
      const face=await new FontFace('MMITypeLocal'+index,source).load();
      document.fonts.add(face);font.family=face.family;font.ready=true;
    }catch{font.ready=false;}
  }
  function part(id,index){
    const name='MMIType_'+id+'_'+index;
    if(!parts.has(name)){
      const src='url("assets/typefaces/'+id+'-'+index+'.woff2?v='+catalog.fonts[id].versions[index]+'") format("woff2")';
      const pending=new FontFace(name,src).load().then(face=>{
        document.fonts.add(face);return name;
      }).catch(error=>{parts.delete(name);throw error;});
      parts.set(name,pending);
    }
    return parts.get(name);
  }
  async function resolve(id,text){
    const font=fonts.get(id);
    if(font.locals){
      // 能加载字面不代表具有全部字形。本机字体只确认常用字区，其他符号提示读者核对。
      const usual=font.kind==='zh'?/^[\x20-\x7e\u3000-\u303f\u4e00-\u9fa5\uff01-\uff5e]*$/:/^[\x20-\x7e\xa0-\xff]*$/;
      return {family:font.family,missing:!usual.test(text)};
    }
    const asset=catalog.fonts[id],needed=new Set();
    let missing=false;
    for(const c of text){
      if((c>=' '&&c<='~')||asset.extra.includes(c)){needed.add(0);continue;}
      const pos=font.kind==='zh'?catalog.other.indexOf(c):-1;
      if(pos<0)missing=true;
      else needed.add(1+Math.floor(pos/catalog.step));
    }
    const names=await Promise.all([...needed].map(index=>part(id,index)));
    return {family:names.join(','),missing};
  }

  function populate(){
    for(const name of keys){
      const kind=name==='zh'?'zh':'en';
      const choices=[...fonts.values()].filter(f=>f.kind===kind);
      const list=document.createDocumentFragment();
      if(name==='num')list.append(new Option('跟随英文',''));
      for(const [group,items,disabled] of [
        ['本机字体',choices.filter(f=>f.locals&&f.ready)],
        ['站内字体',choices.filter(f=>!f.locals&&f.ready)],
        ['本机未检测到',choices.filter(f=>f.locals&&!f.ready),true]
      ]){
        if(!items.length)continue;
        const el=document.createElement('optgroup');el.label=group;
        for(const font of items){
          const option=new Option(font.label,font.id);option.disabled=!!disabled;el.append(option);
        }
        list.append(el);
      }
      for(const select of all('[data-type-face="'+name+'"]'))select.replaceChildren(list.cloneNode(true));
    }
  }
  function setCard(card,values){
    card.values=values.slice();
    copySettings(card);
    card.picks.forEach((pick,i)=>{
      pick.value=values[i];
      const id=values[i]||values[1];
      pick.previousElementSibling.textContent=values[i]?label(id):'跟随英文';
      pick.title=(values[i]?'':'跟随英文 · ')+label(id)+(fonts.get(id).locals?' · 本机字体':' · 站内字体');
    });
  }
  const triplet=values=>[values[0],values[1],values[2]||values[1]];
  const visible=()=>cards.slice(0,count);
  const unlocked=()=>visible().filter(card=>!card.pinned);
  function lock(card,state){
    card.pinned=state;card.el.classList.toggle('is-pinned',state);
    card.pin.setAttribute('aria-pressed',String(state));
    card.pin.title=state?'取消固定':'固定这张字卡';
  }
  // 首组优先是常用的宋体、黑体、楷体和无衬线搭配，缺少时用明确标名的站内字体。
  function combinations(){
    const cn=available('zh'),en=available('en');
    const order=(list,groups)=>{
      const result=[];
      for(const group of groups){
        const found=group.find(id=>list.includes(id)&&!result.includes(id));
        if(found)result.push(found);
      }
      return [...new Set([...result,...list])];
    };
    const chinese=order(cn,[['SimSun','Songti SC','notoserifsc'],['SimHei','Heiti SC','notosanssc'],
      ['KaiTi','Kaiti SC','lxgwwenkai'],['Microsoft YaHei','PingFang SC','zcoolxiaowei'],
      ['FangSong','STFangsong'],['notoserifsc'],['notosanssc'],['lxgwwenkai']]);
    const english=order(en,[['Times New Roman','Times','stixtwotext'],['Arial','inter'],['Cambria','Georgia','sourceserif4'],
      ['Helvetica','Calibri','roboto'],['Calibri','lato'],['Helvetica Neue','opensans'],['stixtwotext'],['inter'],['roboto']]);
    if(mode==='pair')return english.map((id,i)=>[chinese[i%chinese.length],id,'']);
    const base=triplet((visible().find(c=>c.pinned)||cards[0]).values);
    const index=keys.indexOf(mode);
    const list=mode==='zh'?chinese:mode==='en'?english:order(english,[['Times New Roman','stixtwotext'],['Arial','inter'],['Consolas','Menlo','jetbrainsmono'],['Georgia','ebgaramond'],['Courier New','inconsolata'],['jetbrainsmono']]);
    return list.map(id=>{const row=base.slice();row[index]=id;return row;});
  }
  const identity=row=>triplet(row).join('|');
  function groups(){
    const pins=visible().filter(c=>c.pinned).map(c=>identity(c.values));
    const candidates=options.filter(row=>!pins.includes(identity(row)));
    return {candidates,total:Math.ceil(candidates.length/unlocked().length)};
  }
  function updatePager(realign=false){
    const {total,candidates}=groups();
    if(realign){
      const current=unlocked().map(c=>identity(c.values));
      const first=candidates.findIndex(row=>current.includes(identity(row)));
      page=Math.max(0,Math.floor(first/current.length));
    }
    page=Math.min(page,total-1);
    pager.textContent=String(page+1).padStart(2,'0')+' / '+String(total).padStart(2,'0');
    all('[data-type-step]').forEach(b=>b.disabled=total<2);
  }
  function explain(){
    if(messageTimer)return;
    const missing=visible().some(c=>c.lines.some(line=>line.hasAttribute('data-substitute')));
    const info=missing?'* 部分字符可能使用备用字体':zoom<.99?'字样等比缩放至 '+Math.floor(zoom*100)+'%':
      mode==='pair'?'点字体名切换，固定字卡可跨组对比。':'换组时，未固定的卡片只换'+({zh:'中文',en:'英文',num:'数字'})[mode]+'字体。';
    const brief=missing?'* 核对字形':zoom<.99?'适配 '+Math.floor(zoom*100)+'%':'滑动换组';
    status.title=info;
    const text=studio.clientWidth<580?brief:info;
    if(status.textContent!==text)status.textContent=text;
  }
  function notify(text){
    if(studio.clientWidth<700&&window.MMIFusionUI){window.MMIFusionUI.notify(text);return;}
    clearTimeout(messageTimer);status.textContent=text;
    messageTimer=setTimeout(()=>{messageTimer=0;explain();},2500);
  }
  // 所有可见卡共用一个缩放比例，避免窄体和宽体被分别拉成一样宽。
  function measure(){
    if(measureFrame)return;
    measureFrame=requestAnimationFrame(()=>{
      measureFrame=0;
      const lines=visible().flatMap(c=>c.lines);
      zoom=Math.min(1,...lines.map(line=>{
        const span=line.firstElementChild;
        return Math.min((line.clientWidth-6)/Math.max(span.offsetWidth,1),line.clientHeight/Math.max(span.offsetHeight,1));
      }));
      studio.style.setProperty('--zoom',String(Math.max(0,zoom)));
      explain();
    });
  }
  async function paint(card){
    const revision=++card.revision,ids=triplet(card.values);
    card.retry.hidden=true;card.el.setAttribute('aria-busy','true');
    const samples=inputs.map(input=>input.value);
    const results=await Promise.all(card.lines.map(async(line,i)=>{
      const changed=line.dataset.preview!==ids[i]||line.firstElementChild.textContent!==samples[i];
      if(changed)line.setAttribute('data-pending','');
      try{return await resolve(ids[i],samples[i]);}
      catch{return null;}
    }));
    if(card.revision!==revision)return;
    card.el.removeAttribute('aria-busy');
    results.forEach((result,i)=>{
      const line=card.lines[i],span=line.firstElementChild;
      line.removeAttribute('data-pending');
      line.toggleAttribute('data-substitute',!!result?.missing);
      line.dataset.preview=result?ids[i]:'';
      span.textContent=result?samples[i]:'';
      span.style.fontFamily=result?.family||'';
      span.title=result?samples[i]+' · '+label(ids[i]):'';
      if(!result)card.retry.hidden=false;
    });
    measure();
  }
  function show(step=0){
    const {candidates,total}=groups();
    page=step?(page+step+total)%total:0;
    const targets=unlocked();
    const start=Math.min(page*targets.length,candidates.length-targets.length);
    targets.forEach((card,i)=>{
      setCard(card,candidates[start+i]);
      paint(card);
      if(card.el.animate&&studio.classList.contains('is-ready')&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
        card.animation?.cancel();
        card.animation=card.el.animate([{opacity:.68,transform:'translateY(5px)'},{opacity:1,transform:'none'}],
          {duration:245,delay:i*32,easing:'ease-out'});
      }
    });
    updatePager();measure();
  }
  function modeTo(key,keepCards=false){
    mode=key;
    modes.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.typeMode===key)));
    options=combinations();
    if(keepCards)updatePager(true);
    else show();
  }

  function formattedName(id){
    const font=fonts.get(id);
    return font.kind==='zh'&&font.locals?font.label+' ('+id+')':font.label;
  }
  function copySettings(card){
    const names=triplet(card.values).map(formattedName);
    const styles=[size.value+' pt'];
    if(bold.getAttribute('aria-pressed')==='true')styles.push('模拟粗体');
    if(italic.getAttribute('aria-pressed')==='true')styles.push('模拟斜体');
    card.copy.dataset.copy=['中文：'+names[0],'英文：'+names[1],'数字：'+names[2],'字号：'+styles.join(' · ')].join('\n');
    card.copy.dataset.copyFeedback='已复制中英文字体、数字字体和试排设置';
  }
  function format(){
    studio.style.setProperty('--sample',size.value+'pt');
    studio.classList.toggle('is-bold',bold.getAttribute('aria-pressed')==='true');
    studio.classList.toggle('is-italic',italic.getAttribute('aria-pressed')==='true');
    visible().forEach(copySettings);measure();
  }
  function reset(){
    inputs.forEach(input=>input.value=input.defaultValue);
    cards.forEach(card=>lock(card,false));
    size.value='20';
    for(const button of [bold,italic])button.setAttribute('aria-pressed','false');
    modeTo('pair');format();
  }
  function layout(){
    const gallery=document.getElementById('palette-showcase');
    studio.style.setProperty('--poster-height',gallery.offsetHeight+'px');
    if(!count)return;
    const old=count;
    count=slots();
    if(count!==old){
      if(!unlocked().length)lock(cards[count-1],false);
      // 横竖屏切换优先保留已固定的组合，新增的位置只补未显示的选项。
      for(const card of cards.slice(count)){
        if(!card.pinned)continue;
        const target=unlocked().at(-1);
        if(unlocked().length>1){
          setCard(target,card.values);lock(target,true);paint(target);
        }
        lock(card,false);
      }
      const used=visible().slice(0,old).map(c=>identity(c.values));
      const extra=options.filter(row=>!used.includes(identity(row)));
      visible().slice(old).forEach((card,i)=>{setCard(card,extra[i]);paint(card);});
      updatePager(true);
    }
    measure();
  }
  // 用和字卡相同的已加载字面做黑白校样；不继承卡片的适配缩放。
  function bindProof(){
    const dialog=get('.type-proof'), opener=get('[data-type-view]'), scale=get('select',dialog);
    let previous;
    opener.addEventListener('click',()=>{
      if(visible().some(card=>!card.retry.hidden)){
        notify('请先重试加载，或切换到可用的字体。');return;
      }
      if(visible().some(card=>card.el.hasAttribute('aria-busy'))){notify('字体载入中，请稍后再试。');return;}
      previous=document.activeElement;
      scale.value=size.value;
      const rows=visible().map(card=>{
        const row=document.createElement('div'),letter=document.createElement('b');
        letter.textContent=get('.type-top span',card.el).textContent;
        row.append(letter);
        const ids=triplet(card.values);
        card.lines.forEach((line,i)=>{
          const group=document.createElement('div'),name=document.createElement('small');
          name.textContent=label(ids[i])+(line.hasAttribute('data-substitute')?' · 请核对特殊字形':'');
          group.append(name,line.firstElementChild.cloneNode(true));row.append(group);
        });
        return row;
      });
      get('.type-proof-list').replaceChildren(...rows);
      dialog.showModal();dialog.scrollTop=0;
    });
    scale.addEventListener('change',()=>{size.value=scale.value;format();});
    get('button',dialog).addEventListener('click',()=>dialog.close());
    dialog.addEventListener('click',event=>{
      if(event.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();
    });
    dialog.addEventListener('close',()=>{
      if(dialog.open)return;
      get('.type-proof-list').replaceChildren();
      window.MMIFusionUI?.restoreDialogFocus(dialog,opener,previous);
    });
  }
  function bind(){
    bindProof();
    modes.forEach(button=>button.addEventListener('click',()=>modeTo(button.dataset.typeMode)));
    for(const input of inputs){
      input.addEventListener('input',event=>{if(!event.isComposing)visible().forEach(paint);});
      input.addEventListener('compositionend',()=>visible().forEach(paint));
    }
    for(const button of [bold,italic])button.addEventListener('click',()=>{
      button.setAttribute('aria-pressed',String(button.getAttribute('aria-pressed')!=='true'));format();
    });
    size.addEventListener('change',format);
    get('[data-type-reset]').addEventListener('click',()=>{reset();notify('已恢复默认示例和字体。');});
    for(const card of cards){
      card.pin.addEventListener('click',()=>{
        if(!card.pinned&&unlocked().length===1){notify('请留一张字卡用于切换。');return;}
        lock(card,!card.pinned);updatePager(true);
        notify(card.pinned?'已固定，换组时保留这张字卡。':'已取消固定。');
      });
      card.picks.forEach(select=>select.addEventListener('change',()=>{
        setCard(card,card.picks.map(pick=>pick.value));
        if(mode!=='pair'&&mode!==select.dataset.typeFace){
          modeTo('pair',true);
          notify('已保留自选字体，切回常用搭配。');
        }else updatePager(true);
        paint(card);
      }));
      card.retry.addEventListener('click',()=>paint(card));
    }
    all('[data-type-step]').forEach(button=>button.addEventListener('click',()=>show(Number(button.dataset.typeStep))));
    get('.type-arrows').addEventListener('keydown',event=>{
      if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
      if(['ArrowLeft','ArrowRight'].includes(event.key)){
        event.preventDefault();show(event.key==='ArrowRight'?1:-1);
      }
    });
    let origin;
    deck.addEventListener('pointerdown',event=>{
      if(event.pointerType==='touch'&&event.isPrimary&&event.target.closest('.type-lines')){
        origin=event;deck.setPointerCapture(event.pointerId);
      }else origin=null;
    });
    deck.addEventListener('pointercancel',()=>origin=null);
    deck.addEventListener('pointerup',event=>{
      if(origin?.pointerId!==event.pointerId)return;
      const dx=event.clientX-origin.clientX,dy=event.clientY-origin.clientY;
      origin=null;
      if(Math.abs(dx)>Math.max(40,Math.abs(dy)*1.5))show(dx<0?1:-1);
    });
  }
  async function start(){
    try{
      const response=await fetch(studio.dataset.typeCatalog);
      if(!response.ok)throw new Error('font catalog');
      catalog=await response.json();
      const locals=[...fonts.values()].filter(font=>font.locals);
      await Promise.all(locals.map(checkLocal));
      for(const font of fonts.values())if(!font.locals)font.ready=!!catalog.fonts[font.id];
      populate();count=slots();reset();bind();
      for(const block of all('[inert]'))block.inert=false;
      studio.classList.remove('is-unavailable');studio.classList.add('is-ready');
      studio.inert=false;
    }catch{
      for(const block of all('.type-modes, .type-inputs, .type-format, .type-deck, .type-arrows,[data-type-view]'))block.inert=true;
      studio.classList.add('is-unavailable');
      const retry=document.createElement('button');
      retry.type='button';retry.textContent='字体目录加载失败，点击重试';
      retry.addEventListener('click',()=>{status.textContent='正在准备字体…';start();},{once:true});
      status.replaceChildren(retry);studio.inert=false;
    }
  }
  layout();
  if('ResizeObserver' in window){
    const observer=new ResizeObserver(layout);
    observer.observe(document.getElementById('palette-showcase'));observer.observe(deck);
  }else addEventListener('resize',layout);
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();start();}
    },{rootMargin:'180px 0px'});
    observer.observe(studio);
  }else start();
})();

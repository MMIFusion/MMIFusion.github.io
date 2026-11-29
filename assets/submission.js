(() => {
  'use strict';
  const studio=document.querySelector('#submission-studio');
  if(!studio) return;
  const $=s=>studio.querySelector(s), all=s=>Array.from(studio.querySelectorAll(s));
  const source=$('#sub-source'), title=$('#sub-title'), author=$('#sub-author'), theme=$('#sub-theme');
  const preview=$('#sub-preview'), draftState=$('#sub-draft-state'), status=$('#sub-status');
  const actions=['copy','markdown','html','pdf','zip'];
  const MAX_FILES=80,MAX_BYTES=40*1024*1024,MAX_IMAGE=12*1024*1024,MAX_SOURCE=4*1024*1024;
  const screenshot='assets/metric-samples/entrance-fused.png';
  const example={
    title:'红外与可见光融合，怎样看懂一张结果图？',author:'多模态信息融合 · 排版示例',mode:'markdown',theme:'journal',
    source:['一张融合图里，哪些细节来自可见光，哪些目标由红外呈现？可以从下面三个位置读起。','','## 从行人走向背景','先看行人的轮廓，再看远处的门框，最后检查地面。把源图放在一起，比较这些区域在融合前后发生了什么变化。','','![TNO 行人场景的融合示例]('+screenshot+')','','*输入图来自 Alexander Toet / TNO 的 [TNO Image Fusion Dataset](https://doi.org/10.6084/m9.figshare.1008029.v2)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)），场景为 Kaptein_1123。融合结果由本站提供。*','','## 用均值建立对照','令 $I$ 和 $V$ 表示配准后的两幅灰度图。逐像素均值可写为','','$$','F(x,y)=\\frac{I(x,y)+V(x,y)}{2}.','$$','','### 记录观察','| 区域 | 观察重点 |','| --- | --- |','| 行人 | 边缘与背景的分界 |','| 门框 | 结构与细线是否连续 |','','> 写下你的观察，并附上论文、代码或数据集的原始链接，方便读者复核。'].join('\n')
  };
  const empty={mode:'markdown',source:'',title:'',author:'',theme:'journal'};
  let mode='markdown', assets=[], sources={}, imageUrls={}, current=null, sharedFile=null;
  let version=0, rendered=-1, saved=0, loading=true, writable=false, touched=false, preparing=false;
  let saveTimer,renderTimer, formulaKey='',draftSession=0,closeBridgeListener=()=>{};
  source.maxLength=MAX_SOURCE;
  title.maxLength=200;author.maxLength=120;
  function textNode(tag,value,cls) {
    const el=document.createElement(tag);if(cls)el.className=cls;el.textContent=value;return el;
  }
  function feedback(value,toast=false) {
    status.textContent=value;
    if(toast) window.MMIFusionUI?.notify(value);
  }
  function report(error){feedback(error.message||'操作未完成，请重试。',true);}
  function snapshot() {
    return {mode,source:source.value,title:title.value,author:author.value,theme:theme.value,
      sources:{...sources,[mode]:source.value},assets:assets.slice(),imageUrls:{...imageUrls}};
  }
  function storeDraft() {
    clearTimeout(saveTimer);
    if(!writable||saved===version) return;
    const at=version;
    SubmissionDraft.save(snapshot()).then(()=>{
      if(at>=saved)saved=at;
      if(saved===version)draftState.textContent='已保存到本机';
    }).catch(error=>{draftState.textContent='本机保存失败';feedback(error.message);});
  }
  function flagEdit(invalidateOther=false) {
    version++;touched=true;sharedFile=null;
    const share=$('[data-sub-action="share"]');if(share)share.hidden=true;
    if(invalidateOther){sources[mode]=source.value;delete sources[mode==='html'?'markdown':'html'];}
    draftState.textContent=writable?'正在保存…':'建议下载投稿包备份';
    clearTimeout(saveTimer);saveTimer=setTimeout(storeDraft,480);
    scheduleRender();
  }
  function cleanPath(value){
    try{return decodeURIComponent(value).replaceAll('\\','/').replace(/^\.\//,'');}catch{return value;}
  }
  function attachment(src,node){
    const raw=cleanPath(src||''), id=node?.getAttribute('data-asset-id');
    const found=assets.find(a=>a.id===id||raw===cleanPath(a.path)||src===a.src||a.aliases?.includes(src));
    if(found)return found;
    if(!raw||/^[a-z][a-z\d+.-]*:|^[/#]/i.test(raw))return null;
    const basename=raw.split('/').pop(),matches=assets.filter(a=>a.name===basename);
    return matches.length===1?matches[0]:null;
  }
  function resolveImage(src,node) {
    const file=attachment(src,node);
    if(file)return {src:file.src,id:file.id};
    if(cleanPath(src)===screenshot)return new URL(screenshot,document.baseURI).href;
    return undefined;
  }
  function setModeControls() {
    for(const el of all('[data-source-mode]'))el.setAttribute('aria-pressed',String(el.dataset.sourceMode===mode));
    source.placeholder=mode==='html'?'粘贴公众号后台复制的图文，或输入 HTML 源码…':'用 Markdown 写下正文，支持图片、表格和 LaTeX 公式…';
  }
  function setButtons(){
    const ready=rendered===version&&Boolean(source.value.trim())&&current&&!preparing;
    for(const el of all('[data-sub-action]')){
      if(actions.includes(el.dataset.subAction)||el.dataset.subAction==='bridge')el.disabled=!ready;
    }
  }
  function showWarnings(messages){
    const el=$('#sub-warnings');el.replaceChildren();
    for(const message of new Set(messages))el.append(textNode('p',message));
    el.hidden=!messages.length;
  }
  function scheduleRender(){
    clearTimeout(renderTimer);setButtons();preview.setAttribute('aria-busy','true');
    renderTimer=setTimeout(()=>draw(version),160);
  }
  async function draw(at) {
    try{
      if(!source.value.trim()&&!title.value.trim()){
        if(at!==version)return;
        current=null;rendered=at;preview.replaceChildren(textNode('p','写下正文后，在这里查看排版。','sub-empty-preview'));
        $('#sub-word-count').textContent='0 字';showWarnings([]);showFormulaRows();return;
      }
      const result=await SubmissionRender.render({...snapshot(),resolveImage});
      if(at!==version)return;
      current=result.element;rendered=at;
      preview.replaceChildren(current);showWarnings(result.warnings||[]);
      const body=current.querySelector('[data-submission-body]')||current;
      const txt=body.textContent.replace(/\s/g,'');$('#sub-word-count').textContent=txt.length.toLocaleString()+' 字';
      showFormulaRows();
    }catch(error){
      if(at!==version)return;
      current=null;rendered=-1;preview.replaceChildren(textNode('p','预览暂未生成，请检查原稿。','sub-empty-preview'));
      showWarnings([error.message||'无法完成排版']);showFormulaRows();
    }finally{if(at===version){preview.setAttribute('aria-busy','false');setButtons();}}
  }
  function replaceDraft(data,draftAssets=[],isEdited=true) {
    draftSession++;
    for(const a of assets)URL.revokeObjectURL(a.src);
    assets=draftAssets.map(a=>({...a,src:URL.createObjectURL(a.blob),path:a.path||'media/'+a.id}));
    mode=data.mode==='html'?'html':'markdown';source.value=data.source||'';title.value=data.title||'';author.value=data.author||'';
    theme.value=['journal','ink','forest'].includes(data.theme)?data.theme:'journal';
    imageUrls={...data.imageUrls};sources={...data.sources,[mode]:source.value};
    current=null;rendered=-1;formulaKey='';setModeControls();showAssets();
    if(isEdited)flagEdit();else{version++;saved=version;scheduleRender();}
  }
  function canReplace(){
    return !touched||(!source.value.trim()&&!title.value.trim()&&!assets.length)||window.confirm('替换当前稿件？需要保留现稿时，请先下载投稿包。');
  }
  function stableBody(){
    const body=(current.querySelector('[data-submission-body]')||current).cloneNode(true);
    for(const img of body.querySelectorAll('img')){
      const a=attachment(img.getAttribute('src'),img);
      if(a)img.setAttribute('src',a.path);
    }
    return body;
  }
  async function switchMode(next){
    if(next===mode)return;
    if(sources[next]===undefined&&source.value.trim()){
      if(rendered!==version){clearTimeout(renderTimer);await draw(version);}
      if(!current||rendered!==version){feedback('请等待当前稿件完成预览后再切换。',true);return;}
      const body=stableBody();
      sources[next]=next==='html'?body.innerHTML:SubmissionRender.toMarkdown(body);
    }
    sources[mode]=source.value;mode=next;source.value=sources[mode]||'';
    setModeControls();flagEdit();
  }
  function replaceSelection(value,from=source.selectionStart,to=source.selectionEnd){
    source.setRangeText(value,from,to,'end');flagEdit(true);
  }
  const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function markup(a){
    return mode==='html'?'<p><img src="'+esc(a.path)+'" alt="'+esc(a.name)+'"></p>':
      '!['+a.name.replace(/[[\]\\]/g,'\\$&')+']('+a.path+')';
  }
  function toolbar(kind) {
    const selection=source.value.slice(source.selectionStart,source.selectionEnd);
    const value=selection||({h2:'小节标题',bold:'重点文字',quote:'引用文字',math:'F=\\frac{I+V}{2}',link:'链接文字'}[kind]);
    const plain={h2:'\n## '+value+'\n',bold:'**'+value+'**',quote:'\n> '+value.replace(/\n/g,'\n> ')+'\n',math:'\n$$\n'+value+'\n$$\n',link:'['+value+'](https://example.org)'};
    const html={h2:'<h2>'+value+'</h2>',bold:'<strong>'+value+'</strong>',quote:'<blockquote>'+value+'</blockquote>',math:'<p>$$'+esc(value)+'$$</p>',link:'<a href="https://example.org">'+value+'</a>'};
    replaceSelection((mode==='html'?html:plain)[kind]);source.focus();
  }
  async function identify(blob){
    const h=new Uint8Array(await blob.slice(0,12).arrayBuffer());
    if(h[0]===137&&h[1]===80&&h[2]===78&&h[3]===71)return ['png','image/png'];
    if(h[0]===255&&h[1]===216&&h[2]===255)return ['jpg','image/jpeg'];
    const key=String.fromCharCode(...h);
    if(key.startsWith('GIF87a')||key.startsWith('GIF89a'))return ['gif','image/gif'];
    if(key.startsWith('RIFF')&&key.slice(8,12)==='WEBP')return ['webp','image/webp'];
    throw Error('请选择 PNG、JPEG、GIF 或 WebP 图片。');
  }
  async function addPictures(files){
    if(!files.length)return;
    const session=draftSession,selected=[...files];const total=[...assets.map(a=>a.blob),...selected].reduce((s,v)=>s+v.size,0);
    if(assets.length+selected.length>MAX_FILES||total>MAX_BYTES)throw Error('每稿最多 80 张本地图片，原图合计最多 40 MB。');
    const pending=[];
    try{
      for(const f of selected){
        if(f.size>MAX_IMAGE)throw Error(f.name+' 超过单张 12 MB，请缩小后再添加。');
        const [ext,type]=await identify(f),id=crypto.randomUUID();
        const blob=f.type===type?f:f.slice(0,f.size,type);
        const a={id,name:f.name||'图片.'+ext,blob,path:'media/'+id+'.'+ext,src:URL.createObjectURL(blob),wechatUrl:''};
        pending.push(a);
        const img=new Image();img.src=a.src;await img.decode().catch(()=>{throw Error(a.name+' 无法读取，请重新导出图片。');});
        if(img.naturalWidth*img.naturalHeight>48000000)throw Error(a.name+' 超过 4800 万像素，请缩小后添加。');
      }
    }catch(e){for(const a of pending)URL.revokeObjectURL(a.src);throw e;}
    if(session!==draftSession||assets.length+pending.length>MAX_FILES||[...assets,...pending].reduce((n,a)=>n+a.blob.size,0)>MAX_BYTES){
      for(const a of pending)URL.revokeObjectURL(a.src);
      throw Error('稿件或可用空间已改变，请在当前稿件重新添加图片。');
    }
    const inserts=pending.filter(a=>!source.value.includes(a.path)&&!(a.name&&(
      source.value.includes('('+a.name+')')||source.value.includes('/'+a.name+')')||source.value.includes('"'+a.name+'"'))));
    assets.push(...pending);showAssets();
    if(inserts.length)replaceSelection('\n'+inserts.map(markup).join('\n\n')+'\n');else flagEdit();
    feedback('已添加 '+pending.length+' 张原图。');
  }
  function wxURL(raw){
    const value=raw.trim();if(!value)return '';
    let u;try{u=new URL(value);}catch{throw Error('请输入完整的微信图片地址。');}
    if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port||!(/^(?:mmbiz(?:-qpic)?\.qpic\.cn|mmbiz\.qlogo\.cn)$/i.test(u.hostname)))throw Error('请填写微信素材的 mmbiz.qpic.cn 或 mmbiz.qlogo.cn 图片地址。');
    u.protocol='https:';return u.href;
  }
  function btn(label,fn){
    const b=textNode('button',label,'sub-text-action');b.type='button';
    b.addEventListener('click',()=>{try{Promise.resolve(fn()).catch(report);}catch(e){report(e);}});return b;
  }
  function imageRow({name,src,alt='',copy,insert,remove,mapped='',onMap,download}){
    const row=textNode('div','','sub-asset-row'),img=document.createElement('img');
    img.className='sub-asset-thumb';img.alt=alt;img.loading='lazy';img.referrerPolicy='no-referrer';img.src=src;
    const info=textNode('div','','sub-asset-meta');info.append(textNode('strong',name));
    const tools=textNode('div','','sub-asset-actions');
    if(insert)tools.append(btn('插入正文',insert));tools.append(btn('复制单图',copy));
    if(download)tools.append(btn('保存图片',download));if(remove)tools.append(btn('移除',remove));
    info.append(tools);const mapping=document.createElement('details');mapping.className='sub-image-url';
    mapping.append(textNode('summary',mapped?'已关联微信素材':'关联微信素材地址'));
    const field=document.createElement('input');field.type='url';field.placeholder='https://mmbiz.qpic.cn/…';field.setAttribute('aria-label',name+'的微信素材地址');field.value=mapped;
    field.addEventListener('change',()=>{try{const v=wxURL(field.value);onMap(v);field.value=v;mapping.querySelector('summary').textContent=v?'已关联微信素材':'关联微信素材地址';}catch(e){field.value=mapped;report(e);}});
    mapping.append(field);info.append(mapping);row.append(img,info);return row;
  }
  function directDownload(src,name) {const a=document.createElement('a');a.href=src;a.download=name;a.click();}
  async function copyOne(value){await SubmissionExport.copyImage(value);feedback('已复制图片，可直接粘贴到微信正文。',true);}
  function showAssets(){
    const el=$('#sub-assets');el.replaceChildren();
    for(const a of assets)el.append(imageRow({name:a.name,src:a.src,copy:()=>copyOne(a.blob),download:()=>directDownload(a.src,a.name),
      insert:()=>{replaceSelection('\n'+markup(a)+'\n');source.focus();},mapped:a.wechatUrl,
      onMap:v=>{a.wechatUrl=v;flagEdit();},
      remove:()=>{
        if(source.value.includes(a.path)||Array.from(preview.querySelectorAll('img')).some(img=>img.dataset.assetId===a.id)){feedback('请先从正文中删除这张图，再移除素材。',true);return;}
        URL.revokeObjectURL(a.src);assets=assets.filter(item=>item!==a);showAssets();flagEdit();
      }}));
  }
  function showFormulaRows(){
    const panel=$('#sub-formulas'),list=$('#sub-formula-list');if(!panel||!list)return;
    const formulas=new Map();for(const img of current?.querySelectorAll('img[data-tex]')||[])formulas.set(img.dataset.tex,img);
    const key=JSON.stringify([...formulas.keys()])+theme.value;
    if(key===formulaKey)return;formulaKey=key;list.replaceChildren();panel.hidden=!formulas.size;
    let n=0;for(const [tex,img] of formulas){
      const name='公式 '+(++n),filename='formula-'+n+'.png';
      list.append(imageRow({name:name+' · '+tex,src:img.src,copy:()=>copyOne(img),download:()=>directDownload(img.src,filename),mapped:imageUrls[tex],
        onMap:value=>{if(value)imageUrls[tex]=value;else delete imageUrls[tex];flagEdit();}}));
    }
  }
  function switchPane(pane){
    studio.dataset.pane=pane;
    for(const el of all('[data-editor-pane]'))el.setAttribute('aria-pressed',String(el.dataset.editorPane===pane));
  }
  function metadataFrom(content,format){
    if(format==='markdown')return {title:content.match(/^#(?!#) +(.+?)[ \t]*#*[ \t]*$/m)?.[1]||'',author:''};
    const t=document.createElement('template');t.innerHTML=content;
    const read=selector=>t.content.querySelector(selector)?.textContent.trim()||'';
    return {title:read('#activity-name,h1')||read('title'),author:read('#js_author_name,.rich_media_meta_text[role="author"]')};
  }
  async function importFile(file){
    if(!file)return;
    if(!canReplace())return;
    const start=version;
    let data;
    if(/\.zip$/i.test(file.name)){
      feedback('正在打开投稿包与原图…');data=await SubmissionExport.importZip(file);
    }else{
      if(file.size>MAX_SOURCE)throw Error('文本原稿超过 4 MB，请拆分或打开投稿 ZIP。');
      const content=(await file.text()).replace(/^\uFEFF/,'');
      const isHTML=/\.html?$/i.test(file.name)||/^\s*(?:<!doctype html|<html\b)/i.test(content);
      const format=isHTML?'html':'markdown';
      data={...empty,...metadataFrom(content,format),mode:format,source:content};
    }
    if(start!==version&&!canReplace())return;
    replaceDraft(data,data.assets||[]);switchPane('edit');feedback('稿件已打开，可以继续编辑。',true);
  }
  function paste(event){
    const clip=event.clipboardData;if(!clip)return;
    const html=clip.getData('text/html'),plain=clip.getData('text/plain');
    const files=Array.from(clip.files);
    if(files.length&&!html&&(!plain||files.every(f=>f.type.startsWith('image/')))){
      event.preventDefault();addPictures(files).catch(report);return;
    }
    const rawHTML=/^\s*(?:<!doctype\s+html|<(?:section|article|html|div|p|h[1-6]|table|img)\b)/i.test(plain);
    const whole=!source.value.trim()||(source.selectionStart===0&&source.selectionEnd===source.value.length);
    const wechat=/(?:id=["']js_content|rich_media_content|data-src=["'][^"']*mmbiz\.)/i.test(html);
    if(mode==='html'||(whole&&(rawHTML||wechat))){
      const content=rawHTML?plain:html || esc(plain).split(/\r?\n/).map(s=>'<p>'+s+'</p>').join('');
      if(!content)return;
      event.preventDefault();if(content.length>MAX_SOURCE){report(Error('粘贴内容超过 4 MB，请按段导入。'));return;}
      if(whole&&(!touched||!title.value.trim())){
        const meta=metadataFrom(content,'html');title.value=meta.title;
        if(!author.value||!touched)author.value=meta.author;
      }
      if(mode!=='html'){mode='html';setModeControls();}
      replaceSelection(content);
      if(files.length&&html)feedback('已导入富文本。只在原设备可见的图片，可从「添加图片」补入。');
    }else if(files.length&&!plain){event.preventDefault();addPictures(files).catch(report);}
  }
  async function exportAction(action){
    if(preparing||rendered!==version||!current)return;
    preparing=true;setButtons();const at=version;
    try{
      let element=current;
      if(action==='copy'&&$('#sub-copy-scope').value==='body'){
        element=current.cloneNode(true);
        element.querySelector('[data-submission-meta]')?.remove();
      }
      const result=await SubmissionExport.run(action,{...snapshot(),element});
      if(action==='zip'&&result.blob&&at===version){
        sharedFile=new File([result.blob],result.name,{type:'application/zip'});
        const button=$('[data-sub-action="share"]');
        if(button)button.hidden=!navigator.canShare?.({files:[sharedFile]});
      }
      const msg={copy:'排版正文已复制，请粘贴到公众号正文区。',pdf:'已打开打印版，选择「另存为 PDF」。',zip:'已生成投稿包，可发送给编辑。',html:'已导出排版 HTML。',markdown:'已导出 Markdown。'};
      const notes=result.warnings||[];
      if(result.manual)feedback('请在复制窗口中选择正文并复制。');
      else feedback(msg[action]+(notes.length?' '+notes.join(' '):''),true);
      if(notes.length)showWarnings(notes);
    }finally{preparing=false;setButtons();}
  }
  function openBridge(){
    if(!current||rendered!==version||preparing)return;
    const origin='http://127.0.0.1:8765';
    const win=window.open(origin+'/','mmifusion-editor-assistant');
    if(!win){feedback('浏览器阻止了新窗口。请下载投稿包，再在本机助手里打开。',true);return;}
    closeBridgeListener();
    const draft={...snapshot(),element:current};
    let timeout,pending=false;
    const receiver=async event=>{
      if(event.source!==win||event.origin!==origin)return;
      if(event.data?.type==='mmifusion-manuscript-received'&&pending){
        stop();feedback('助手已接收当前稿件，请在助手窗口核对并选择生成复制稿或存入草稿箱。',true);return;
      }
      if(event.data?.type!=='mmifusion-assistant-ready'||pending)return;
      pending=true;clearTimeout(timeout);
      try{
        const result=await SubmissionExport.run('bridge',draft);
        if(win.closed)throw Error('助手窗口已关闭，可重新打开。');
        win.postMessage({type:'mmifusion-manuscript',file:new File([result.blob],result.name,{type:'application/zip'})},origin);
        timeout=setTimeout(failed,10000);
      }catch(e){stop();report(e);}
    };
    function stop(){clearTimeout(timeout);window.removeEventListener('message',receiver);}
    function failed(){stop();feedback('未收到助手确认。请先按说明启动本机助手，或下载投稿包并手动打开。',true);}
    closeBridgeListener=stop;window.addEventListener('message',receiver);
    timeout=setTimeout(failed,15000);feedback('正在连接此电脑上的编辑助手…');
  }
  for(const el of all('[data-editor-pane]'))el.addEventListener('click',()=>switchPane(el.dataset.editorPane));
  for(const el of all('[data-source-mode]'))el.addEventListener('click',()=>switchMode(el.dataset.sourceMode).catch(report));
  for(const el of all('[data-source-insert]'))el.addEventListener('click',()=>toolbar(el.dataset.sourceInsert));
  for(const el of [title,author,theme])el.addEventListener(el===theme?'change':'input',()=>flagEdit());
  source.addEventListener('input',()=>flagEdit(true));source.addEventListener('paste',paste);
  $('#sub-file').addEventListener('change',e=>{const file=e.target.files[0];e.target.value='';importFile(file).catch(report);});
  $('#sub-images').addEventListener('change',e=>{const files=[...e.target.files];e.target.value='';addPictures(files).catch(report);});
  for(const name of ['dragover','drop'])source.addEventListener(name,e=>{
    if(!e.dataTransfer.types.includes('Files'))return;e.preventDefault();
    if(name==='drop'){
      const files=[...e.dataTransfer.files];
      if(files.length===1&&/\.(?:md|markdown|txt|html?|zip)$/i.test(files[0].name))importFile(files[0]).catch(report);
      else addPictures(files).catch(report);
    }
  });
  for(const el of all('[data-sub-action]'))el.addEventListener('click',()=>{
    const action=el.dataset.subAction;
    if(action==='bridge'){openBridge();return;}
    if(actions.includes(action)){exportAction(action).catch(report);return;}
    if(action==='share'&&sharedFile){navigator.share({files:[sharedFile],title:title.value||'多模态信息融合投稿'}).catch(e=>{if(e.name!=='AbortError')report(e);});return;}
    if(!['example','new'].includes(action)||!canReplace())return;
    replaceDraft(action==='example'?example:empty);
    if(action==='new'){switchPane('edit');title.focus();}
    feedback(action==='new'?'新稿已打开。':'示例稿已载入。');
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&!loading)storeDraft();});
  window.addEventListener('pagehide',()=>{if(!loading)storeDraft();});
  window.addEventListener('beforeunload',e=>{if(touched&&version!==saved){e.preventDefault();e.returnValue='';}});
  async function start(){
    studio.inert=true;studio.setAttribute('aria-busy','true');
    try{
      const draft=await SubmissionDraft.open();writable=true;
      replaceDraft(draft||example,draft?.assets||[],false);
      touched=Boolean(draft);draftState.textContent=draft?'已恢复本机草稿':'示例稿 · 可直接编辑';
    }catch(e){
      replaceDraft(example,[],false);draftState.textContent='本机存储不可用';feedback('仍可编辑。离开前请下载投稿包。');
    }finally{
      loading=false;
      const panes=$('.sub-panes');
      panes.inert=false;panes.removeAttribute('aria-busy');
      studio.inert=false;studio.removeAttribute('aria-busy');setButtons();
    }
  }
  start();
})();

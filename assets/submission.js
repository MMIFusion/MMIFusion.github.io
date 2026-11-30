(() => {
  'use strict';
  const studio=document.querySelector('#submission-studio');
  if(!studio) return;
  const $=s=>studio.querySelector(s), all=s=>Array.from(studio.querySelectorAll(s));
  const source=$('#sub-source'), title=$('#sub-title'), theme=$('#sub-theme');
  const author=$('#sub-author'), affiliation=$('#sub-affiliation');
  const byline=[[author,'署名'],[affiliation,'单位']];
  const preview=$('#sub-preview'), draftState=$('#sub-draft-state'), status=$('#sub-status');
  const materials=$('#sub-material-dialog');
  const selection=()=>editor?.active()?editor.selection():{start:source.selectionStart,end:source.selectionEnd};
  const focusEditor=()=>editor?.active()?editor.focus():source.focus();
  const actions=['copy','markdown','html','pdf','zip'];
  const MAX_FILES=80,MAX_BYTES=40*1024*1024,MAX_IMAGE=12*1024*1024,MAX_SOURCE=4*1024*1024;
  // Older local drafts can still reference the original built-in illustrations.
  const bundledImages=new Set(['assets/submission-model.png','assets/metric-samples/entrance-fused.png']);
  const example={
    title:'论文解读投稿模板',mode:'markdown',theme:'journal',
    source:[
      '> 投稿用法：填写文章标题、署名和单位，按以下七节撰写。右侧核对图表与公式后，在顶部下载完整投稿包，将 ZIP 发给编辑微信 MMIFusion_。交稿前可删去本段提示。',
      '## 一句话总结',
      '用一句话说清楚：这篇论文针对什么问题，提出了什么方法，最值得读者关注的结果是什么？',
      '## 论文信息',
      '| 项目 | 请填写 |\n| --- | --- |\n| 中文题目 / 英文题目 | 论文全称 |\n| 作者 / 单位 | 按原文顺序填写 |\n| 会议或期刊 / 年份 | 发表信息 |\n| 论文 / 代码 | DOI、论文链接及公开仓库 |',
      '## 论文摘要',
      '用自己的话概括研究背景、方法和结论。若直接引用原文，请标明出处。',
      '## 核心创新',
      '1. **已有方法的局限**：说明在什么场景下会出现什么问题。\n2. **本文的改进**：指出作者改变了哪个环节，哪项实验能验证它的作用。',
      '## 主要方法',
      '### 模型结构',
      '按输入、特征提取、融合和输出的顺序介绍模型。指出两路信息在哪里汇合，结合论文说明这一设计解决了什么问题。',
      '### 关键公式',
      '以加权融合为例，$A$ 和 $B$ 表示两个分支的特征，权重 $w$ 取值为 0 到 1。下式展示了两路特征如何组合：',
      '$$\nF = w A + (1-w) B\n$$',
      '## 实验结果',
      '| 数据集 | 指标与方向 | 对照方法 | 本文结果 |\n| --- | --- | --- | --- |\n| 填写名称 | 填写单位及升降方向 | 原文数值 | 原文数值 |',
      '说明最重要的对比，注明对应的图号或表号，并指出结果适用的实验条件。',
      '## 总结',
      '概括论文最有价值的一点，以及一个仍值得验证的问题。附上必要的参考文献、图片出处或作者授权说明。'
    ].join('\n\n')
  };
  const empty={mode:'markdown',source:'',title:'',theme:'journal'};
  let mode='markdown', assets=[], sources={}, imageUrls={}, current=null;
  let version=0, rendered=-1, draftRevision=0, saved=0, loading=true, writable=false, touched=false, preparing=false;
  let saveTimer,renderTimer, formulaKey='',draftSession=0;
  source.maxLength=MAX_SOURCE;
  title.maxLength=200;
  function textNode(tag,value,cls) {
    const el=document.createElement(tag);if(cls)el.className=cls;el.textContent=value;return el;
  }
  function feedback(value,toast=false) {
    status.textContent=value;
    if(toast) window.MMIFusionUI?.notify(value);
  }
  function report(error){feedback(error.message||'操作未完成，请重试。',true);}
  function snapshot() {
    return {mode,source:source.value,title:title.value,author:author.value.trim(),affiliation:affiliation.value.trim(),
      theme:theme.value,headingStyles:styles.get(),
      sources:{...sources,[mode]:source.value},assets:assets.slice(),imageUrls:{...imageUrls}};
  }
  function storeDraft() {
    clearTimeout(saveTimer);
    if(!writable||saved===draftRevision) return;
    const at=draftRevision;
    SubmissionDraft.save(snapshot()).then(()=>{
      if(at>=saved)saved=at;
      if(saved===draftRevision)draftState.textContent='已保存到本机';
    }).catch(error=>{draftState.textContent='本机保存失败';feedback(error.message);});
  }
  function markDraftChanged() {
    draftRevision++;touched=true;
    draftState.textContent=writable?'正在保存…':'建议下载投稿包备份';
    clearTimeout(saveTimer);saveTimer=setTimeout(storeDraft,480);
  }
  function flagEdit(invalidateOther=false) {
    version++;
    if(invalidateOther){sources[mode]=source.value;delete sources[mode==='html'?'markdown':'html'];}
    markDraftChanged();
    scheduleRender();
  }
  function cleanPath(value){
    try{return decodeURIComponent(value).replaceAll('\\','/').replace(/^\.\//,'');}catch{return value;}
  }
  function attachment(src,node){
    const raw=cleanPath(src||''), id=node?.getAttribute('data-asset-id'),wx=SubmissionRender.wechatImageUrl(src);
    const found=assets.find(a=>a.id===id||raw===cleanPath(a.path)||src===a.src||a.aliases?.includes(src)||(wx && a.aliases?.includes(wx)));
    if(found)return found;
    if(!raw||/^[a-z][a-z\d+.-]*:|^[/#]/i.test(raw))return null;
    const basename=raw.split('/').pop(),matches=assets.filter(a=>a.name===basename);
    return matches.length===1?matches[0]:null;
  }
  function resolveImage(src,node) {
    const file=attachment(src,node);
    if(file)return {src:file.src,id:file.id};
    if(bundledImages.has(cleanPath(src)))return new URL(cleanPath(src),document.baseURI).href;
    return undefined;
  }
  function setModeControls() {
    for(const el of all('[data-source-mode]'))el.setAttribute('aria-pressed',String(el.dataset.sourceMode===mode));
    source.placeholder=mode==='html'?'粘贴公众号后台复制的图文，或输入 HTML 源码…':'用 Markdown 写下正文，支持图片、表格和 LaTeX 公式…';
  }
  function setButtons(){
    const ready=rendered===version&&Boolean(source.value.trim())&&current&&!preparing;
    for(const el of all('[data-sub-action]')){
      if(actions.includes(el.dataset.subAction))el.disabled=!ready;
    }
  }
  function showWarnings(messages){
    const el=$('#sub-warnings');el.replaceChildren();
    for(const message of new Set(messages))el.append(textNode('p',message));
    el.hidden=!messages.length;
  }
  function scheduleRender(){
    const paint=SubmissionRender.paperPaint(styles.get(),theme.value);
    for(const [key,value] of Object.entries({color:paint.backgroundColor,image:paint.backgroundImage,size:paint.backgroundSize})){
      document.body.style.setProperty('--sub-paper-'+key,value);
    }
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
      const countText=node=>node.textContent.replace(/\s/g,'').length;
      const generated=[...body.querySelectorAll('[data-heading-number]')].reduce((sum,node)=>sum+countText(node),0);
      $('#sub-word-count').textContent=(countText(body)-generated).toLocaleString()+' 字';
      showFormulaRows();
    }catch(error){
      if(at!==version)return;
      current=null;rendered=-1;preview.replaceChildren(textNode('p','预览暂未生成，请检查原稿。','sub-empty-preview'));
      showWarnings([error.message||'无法完成排版']);showFormulaRows();
    }finally{if(at===version){preview.setAttribute('aria-busy','false');setButtons();if(materials.open)showWechatImages();}}
  }
  function replaceDraft(data,draftAssets=[],isEdited=true) {
    draftSession++;
    for(const a of assets)URL.revokeObjectURL(a.src);
    assets=draftAssets.map(a=>({...a,src:URL.createObjectURL(a.blob),path:a.path||'media/'+a.id}));
    mode=data.mode==='html'?'html':'markdown';source.value=data.source||'';title.value=data.title||'';
    author.value=typeof data.author==='string'?data.author:'';
    affiliation.value=typeof data.affiliation==='string'?data.affiliation:'';
    for(const [field] of byline){field.removeAttribute('aria-invalid');field.setCustomValidity('');}
    theme.value=Array.from(theme.options).some(option=>option.value===data.theme)?data.theme:'journal';
    styles.set(data.headingStyles);
    editor?.refresh();
    imageUrls={...data.imageUrls};sources={...data.sources,[mode]:source.value};
    current=null;rendered=-1;formulaKey='';setModeControls();showAssets();
    if(isEdited)flagEdit();else{version++;saved=++draftRevision;scheduleRender();}
  }
  function canReplace(){
    return !touched||(!source.value.trim()&&!title.value.trim()&&!author.value.trim()&&!affiliation.value.trim()&&!assets.length)||window.confirm('替换当前稿件？需要保留现稿时，请先下载投稿包。');
  }
  function stableBody(){
    const body=SubmissionRender.toEditableBody(current);
    for(const img of body.querySelectorAll('img')){
      const a=attachment(img.getAttribute('src'),img);
      if(a)img.setAttribute('src',a.path);
    }
    for(const node of body.querySelectorAll('[style*="url("]')){
      const url=SubmissionRender.singleBackgroundUrl(node.style),file=assets.find(a=>a.src===url);
      if(file)node.style.backgroundImage='url('+JSON.stringify(file.path)+')';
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
    setModeControls();editor?.refresh();flagEdit();
  }
  function replaceSelection(value){
    if(editor?.active()){editor.replaceSelection(value);return;}
    source.setRangeText(value,source.selectionStart,source.selectionEnd,'end');flagEdit(true);
  }
  const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function markup(a){
    return mode==='html'?'<p><img src="'+esc(a.path)+'" alt="'+esc(a.name)+'"></p>':
      '!['+a.name.replace(/[[\]\\]/g,'\\$&')+']('+a.path+')';
  }
  function toolbar(kind) {
    const {start,end}=selection(), selected=source.value.slice(start,end);
    const headings={h1:'一级标题',h2:'二级标题',h3:'三级标题'};
    if(Object.hasOwn(headings,kind)){
      const value=(selected||headings[kind]).trim();
      const heading=mode==='html'?'<'+kind+'>'+esc(value)+'</'+kind+'>':'#'.repeat(Number(kind[1]))+' '+value;
      replaceSelection('\n'+heading+'\n');focusEditor();return;
    }
    const value=selected||({bold:'重点文字',quote:'引用文字',math:'F=wA+(1-w)B',link:'链接文字'}[kind]);
    const plain={bold:'**'+value+'**',quote:'\n> '+value.replace(/\n/g,'\n> ')+'\n',math:'\n$$\n'+value+'\n$$\n',link:'['+value+'](https://example.org)'};
    const html={bold:'<strong>'+esc(value)+'</strong>',quote:'<blockquote>'+esc(value)+'</blockquote>',math:'<p>$$'+esc(value)+'$$</p>',link:'<a href="https://example.org">'+esc(value)+'</a>'};
    replaceSelection((mode==='html'?html:plain)[kind]);focusEditor();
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
  async function addPictures(files,replaces=''){
    if(!files.length)return;
    const session=draftSession,selected=[...files],prior=replaces?attachment(replaces):null;
    function hasRoom(){
      const kept=assets.filter(a=>a!==prior);
      return kept.length+selected.length<=MAX_FILES &&
        kept.reduce((n,a)=>n+a.blob.size,0)+selected.reduce((n,f)=>n+f.size,0)<=MAX_BYTES;
    }
    if(!hasRoom())throw Error('每稿最多 80 张本地图片，原图合计最多 40 MB。');
    const pending=[];
    try{
      for(const f of selected){
        if(f.size>MAX_IMAGE)throw Error(f.name+' 超过单张 12 MB，请缩小后再添加。');
        const [ext,type]=await identify(f),id=prior?.id||crypto.randomUUID();
        const blob=f.type===type?f:f.slice(0,f.size,type);
        const a={id,name:f.name||'图片.'+ext,blob,path:'media/'+id+'.'+ext,src:URL.createObjectURL(blob),wechatUrl:''};
        pending.push(a);
        const img=new Image();img.src=a.src;await img.decode().catch(()=>{throw Error(a.name+' 无法读取，请重新导出图片。');});
        if(img.naturalWidth*img.naturalHeight>48000000)throw Error(a.name+' 超过 4800 万像素，请缩小后添加。');
      }
      if(session!==draftSession || !hasRoom() || (replaces && (rendered!==version || attachment(replaces)!==prior || !wechatImages().has(replaces)))){
        throw Error('稿件或可用空间已改变，请在当前稿件重新选择图片。');
      }
    }catch(e){for(const a of pending)URL.revokeObjectURL(a.src);throw e;}
    if(replaces){
      const file=pending[0];
      file.aliases=[...new Set([replaces,...(prior?.aliases||[]),prior?.path].filter(Boolean))];
      if(prior){
        assets[assets.indexOf(prior)]=file;delete imageUrls[prior.id];URL.revokeObjectURL(prior.src);
      }else assets.push(file);
      showAssets();flagEdit();feedback('已用本地原图替换稿内所有相同地址。',true);return;
    }
    const inserts=pending.filter(a=>!source.value.includes(a.path)&&!(a.name&&(
      source.value.includes('('+a.name+')')||source.value.includes('/'+a.name+')')||source.value.includes('"'+a.name+'"'))));
    assets.push(...pending);showAssets();
    if(inserts.length)replaceSelection('\n'+inserts.map(markup).join('\n\n')+'\n');else flagEdit();
    feedback('已添加 '+pending.length+' 张原图。');
  }
  function btn(label,fn){
    const b=textNode('button',label,'sub-text-action');b.type='button';
    b.addEventListener('click',()=>{try{Promise.resolve(fn()).catch(report);}catch(e){report(e);}});return b;
  }
  function imageRow({name,src,alt='',copy,copyTex,insert,remove,download}){
    const row=textNode('div','',src?'sub-asset-row':'sub-asset-row sub-formula-row');
    if(src){
      const img=document.createElement('img');
      img.className='sub-asset-thumb';img.alt=alt;img.loading='lazy';img.referrerPolicy='no-referrer';img.src=src;
      row.append(img);
    }
    const info=textNode('div','','sub-asset-meta');info.append(textNode('strong',name));
    const tools=textNode('div','','sub-asset-actions');
    if(copyTex)tools.append(btn('复制 LaTeX',copyTex));
    if(insert)tools.append(btn('插入正文',insert));
    if(copy)tools.append(btn(copyTex?'复制 PNG':'复制单图',copy));
    if(download)tools.append(btn(copyTex?'保存 PNG':'保存图片',download));if(remove)tools.append(btn('移除',remove));
    info.append(tools);row.append(info);return row;
  }
  function directDownload(src,name) {const a=document.createElement('a');a.href=src;a.download=name;a.click();}
  async function copyOne(value){await SubmissionExport.copyImage(value);feedback('已复制图片，可直接粘贴到微信正文。',true);}
  function showAssets(){
    const el=$('#sub-assets');el.replaceChildren();
    for(const a of assets)el.append(imageRow({name:a.name,src:a.src,copy:()=>copyOne(a.blob),download:()=>directDownload(a.src,a.name),
      insert:()=>{replaceSelection('\n'+markup(a)+'\n');if(materials.open)materials.close();focusEditor();},
      remove:()=>{
        if(source.value.includes(a.path)||[...preview.querySelectorAll('img,[style*="url("]')].some(n=>n.dataset.assetId===a.id || SubmissionRender.singleBackgroundUrl(n.style)===a.src)){feedback('请先从正文中删除这张图，再移除素材。',true);return;}
        URL.revokeObjectURL(a.src);assets=assets.filter(item=>item!==a);showAssets();flagEdit();
      }}));
  }
  function originalWechatUrl(src){
    if(!src?.startsWith('blob:'))return SubmissionRender.wechatImageUrl(src);
    const file=assets.find(a=>a.src===src);
    return file?.aliases?.map(SubmissionRender.wechatImageUrl).find(Boolean)||'';
  }
  function wechatImages(){
    const groups=new Map();
    function add(src,node,type){
      const url=originalWechatUrl(src);if(!url)return;
      let entry=groups.get(url);
      if(!entry){entry={src,node,types:new Set(),count:0};groups.set(url,entry);}
      entry.types.add(type);entry.count++;
    }
    if(current)for(const node of current.querySelectorAll('img,[style*="url("]')){
      if(node.tagName==='IMG')add(node.getAttribute('src'),node,'插图');
      if(node.style.backgroundImage)add(SubmissionRender.singleBackgroundUrl(node.style),node,'背景');
    }
    return groups;
  }
  function chooseOriginal(url){
    const session=draftSession,input=document.createElement('input');
    input.type='file';input.hidden=true;input.accept='image/png,image/jpeg,image/gif,image/webp';
    (materials.open?materials:studio).append(input);
    input.addEventListener('cancel',()=>input.remove(),{once:true});
    input.addEventListener('change',()=>{
      input.remove();
      if(draftSession===session && input.files.length)addPictures(input.files,url).catch(report);
    },{once:true});
    input.click();
  }
  function showWechatImages(){
    const panel=$('#sub-wechat-images'),list=$('#sub-wechat-list'),groups=wechatImages();
    panel.hidden=!groups.size;list.replaceChildren();
    let index=0;
    for(const [url,{src,node,types,count}] of groups){
      const alt=node.getAttribute('alt')||'',name=[...types].join(' / ')+' '+(++index)+(alt?' · '+alt.slice(0,50):'');
      const row=imageRow({name,src,alt});
      const actions=row.querySelector('.sub-asset-actions');
      actions.before(textNode('small',(src.startsWith('blob:')?'本地图片':'微信外链')+' · 稿内 '+count+' 处'));
      actions.append(btn('用本地原图替换',()=>chooseOriginal(url)),btn('查看位置',()=>{
        materials.close();switchPane('preview');node.scrollIntoView({block:'center'});
        if(!matchMedia('(prefers-reduced-motion: reduce)').matches)node.animate([{outline:'3px solid #7954b8'},{outline:'3px solid transparent'}],{duration:1500});
      }));
      list.append(row);
    }
  }
  function showFormulaRows(){
    const panel=$('#sub-formulas'),list=$('#sub-formula-list');if(!panel||!list)return;
    const formulas=new Map();
    for(const node of current?.querySelectorAll('[data-formula]')||[]){
      if(node.dataset.formula&&!formulas.has(node.dataset.formula))formulas.set(node.dataset.formula,node);
    }
    const key=JSON.stringify([...formulas.keys()])+theme.value;
    if(key===formulaKey)return;
    formulaKey=key;list.replaceChildren();panel.hidden=!formulas.size;
    let n=0;
    for(const [tex,node] of formulas){
      const number=++n;
      const bitmap=()=>SubmissionRender.formulaBitmap(node);
      list.append(imageRow({name:'公式 '+number+' · '+tex,
        copyTex:async()=>{await SubmissionExport.copyText(tex);feedback('已复制公式的 LaTeX 源码。',true);},
        copy:()=>copyOne(bitmap().then(image=>image.src)),
        download:async()=>directDownload((await bitmap()).src,'formula-'+number+'.png')}));
    }
  }
  function switchPane(pane){
    studio.dataset.pane=pane;
    for(const el of all('[data-editor-pane]'))el.setAttribute('aria-pressed',String(el.dataset.editorPane===pane));
  }
  function titleFrom(content,format){
    if(format==='markdown')return content.match(/^#(?!#) +(.+?)[ \t]*#*[ \t]*$/m)?.[1]||'';
    const t=document.createElement('template');t.innerHTML=content;
    const read=selector=>t.content.querySelector(selector)?.textContent.trim()||'';
    return read('#activity-name,h1')||read('title');
  }
  async function importFile(file){
    if(!file)return;
    if(!canReplace())return;
    const start=draftRevision;
    let data;
    if(/\.zip$/i.test(file.name)){
      feedback('正在打开投稿包与原图…');data=await SubmissionExport.importZip(file);
    }else{
      if(file.size>MAX_SOURCE)throw Error('文本原稿超过 4 MB，请拆分或打开投稿 ZIP。');
      const content=(await file.text()).replace(/^\uFEFF/,'');
      const isHTML=/\.html?$/i.test(file.name)||/^\s*(?:<!doctype html|<html\b)/i.test(content);
      const format=isHTML?'html':'markdown';
      const layout=isHTML?SubmissionRender.layoutFromHtml(content):null;
      data={...empty,...layout,title:titleFrom(content,format),mode:format,source:content};
    }
    if(start!==draftRevision&&!canReplace())return;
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
    const {start,end}=selection();
    const whole=!source.value.trim()||(start===0&&end===source.value.length);
    const wechat=/(?:id=["']js_content|rich_media_content|data-src=["'][^"']*mmbiz\.)/i.test(html);
    if(mode==='html'||(whole&&(rawHTML||wechat))){
      const content=rawHTML?plain:html || esc(plain).split(/\r?\n/).map(s=>'<p>'+s+'</p>').join('');
      if(!content)return;
      event.preventDefault();if(content.length>MAX_SOURCE){report(Error('粘贴内容超过 4 MB，请按段导入。'));return;}
      if(whole){
        const layout=SubmissionRender.layoutFromHtml(content);
        if(layout){theme.value=layout.theme;styles.set(layout.headingStyles);}
      }
      if(whole&&(!touched||!title.value.trim())){
        title.value=titleFrom(content,'html');
      }
      if(mode!=='html'){mode='html';setModeControls();}
      replaceSelection(content);
      if(files.length&&html)feedback('已导入富文本。只在原设备可见的图片，可从「添加图片」补入。');
    }else if(files.length&&!plain){event.preventDefault();addPictures(files).catch(report);}
  }
  async function exportAction(action){
    if(preparing||rendered!==version||!current)return;
    if(action!=='copy'){
      const missing=byline.find(([field])=>!field.value.trim());
      if(missing){
        const [field,label]=missing, message='请填写'+label+'后再导出稿件。';
        field.setCustomValidity(message);field.setAttribute('aria-invalid','true');
        feedback(message);field.focus({preventScroll:true});
        field.scrollIntoView({block:'center',behavior:'instant'});field.reportValidity();return;
      }
    }
    preparing=true;setButtons();
    try{
      const result=await SubmissionExport.run(action,{...snapshot(),element:current});
      const msg={copy:'已复制完整图文，可粘贴到公众号正文区。',pdf:'已打开打印预览，请在预览中选择「打印 / 保存为 PDF」。',zip:'已开始下载完整投稿包，下载后可将 ZIP 发给编辑。',html:'已下载 HTML 压缩包，完整解压后打开网页即可查看。',markdown:'已下载 Markdown 压缩包，完整解压后打开正文即可查看配图。'};
      const notes=result.warnings||[];
      if(result.cancelled)feedback('已关闭打印预览，可随时重新打开。');
      else if(result.manual)feedback('请在复制窗口中选中整篇图文并复制。');
      else feedback(msg[action]+(notes.length?' '+notes.join(' '):''),true);
      if(notes.length)showWarnings(notes);
    }finally{preparing=false;setButtons();}
  }
  for(const el of all('[data-editor-pane]'))el.addEventListener('click',()=>switchPane(el.dataset.editorPane));
  for(const el of all('[data-source-mode]'))el.addEventListener('click',()=>switchMode(el.dataset.sourceMode).catch(report));
  SubmissionView.init(studio);
  const editor=window.SubmissionSource;
  const styles=SubmissionStyle.init(studio,()=>flagEdit());
  $('#sub-open-materials').addEventListener('click',()=>{showWechatImages();materials.showModal();});
  preview.addEventListener('click',event=>{
    const img=event.target.closest('img');if(!img || img.closest('a'))return;
    const url=originalWechatUrl(img.getAttribute('src'));if(url)chooseOriginal(url);
  });
  $('#sub-open-storage').addEventListener('click',()=>$('#sub-storage-dialog').showModal());
  for(const el of all('[data-source-insert]'))el.addEventListener('click',()=>toolbar(el.dataset.sourceInsert));
  for(const el of [title,theme])el.addEventListener(el===theme?'change':'input',()=>flagEdit());
  for(const [field] of byline)field.addEventListener('input',()=>{
    if(field.hasAttribute('aria-invalid')&&field.value.trim()){
      field.removeAttribute('aria-invalid');field.setCustomValidity('');feedback('');
    }
    markDraftChanged();
  });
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
    if(actions.includes(action)){exportAction(action).catch(report);return;}
    if(!['example','new'].includes(action)||!canReplace())return;
    replaceDraft(action==='example'?example:empty);
    if(action==='new'){switchPane('edit');title.focus();}
    feedback(action==='new'?'新稿已打开。':'示例稿已载入。');
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&!loading)storeDraft();});
  window.addEventListener('pagehide',()=>{if(!loading)storeDraft();});
  window.addEventListener('beforeunload',e=>{if(touched&&draftRevision!==saved){e.preventDefault();e.returnValue='';}});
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
      for(const field of [title,author,affiliation])field.disabled=false;
      $('.sub-draft-tools').inert=false;
      studio.inert=false;studio.removeAttribute('aria-busy');setButtons();
    }
  }
  start();
})();

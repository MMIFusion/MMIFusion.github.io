(() => {
  'use strict';
  const studio=document.querySelector('#submission-studio');
  if(!studio || !window.SubmissionRender) return;
  const $=s=>studio.querySelector(s), all=s=>Array.from(studio.querySelectorAll(s));
  const source=$('#sub-source'), title=$('#sub-title'), theme=$('#sub-theme');
  const author=$('#sub-author'), affiliation=$('#sub-affiliation');
  const byline=[[author,'署名'],[affiliation,'单位']];
  const preview=$('#sub-preview'), draftState=$('#sub-draft-state'), status=$('#sub-status');
  const materials=$('#sub-material-dialog');
  const selection=()=>editor?.active()?editor.selection():{start:source.selectionStart,end:source.selectionEnd};
  const focusEditor=()=>editor?.active()?editor.focus():source.focus();
  const actions=['copy','text','pdf','zip'];
  const MAX_FILES=80,MAX_BYTES=40*1024*1024,MAX_IMAGE=12*1024*1024,MAX_SOURCE=4*1024*1024;
  // Older local drafts can still reference the original built-in illustrations.
  const bundledImages=new Set(['assets/submission-model.png','assets/metric-samples/entrance-fused.png']);
  const bundledPaths=new Map([...bundledImages].map(path=>[new URL(path,document.baseURI).href,path]));
  const empty={mode:'markdown',source:'',title:'',theme:SubmissionRender.defaultTheme,author:author.defaultValue,affiliation:affiliation.defaultValue};
  const example={
    ...empty,
    title:'多模态信息融合｜学术资源使用指南',
    source:[
      '> 这篇示例介绍公众号「多模态信息融合」的学术栏目。请替换示例内容，填写署名和单位。可在「交稿检查」中点击 Humanizer Skill 查看原文，辅助降重。降重后请删去本段，用腾讯朱雀检测正文纯文本。**人工特征大于 80% 方可投稿。** 确认达标后，在顶部下载完整投稿包，将 ZIP 发给编辑微信 MMIFusion_。',
      '## 一句话总结',
      '从一篇图像融合论文出发，可以在这里找到实验数据、亲手算一遍指标，再查论文适合投到哪里。',
      '## 文章信息',
      [
        '**标题**：MMIFusion Research Resource Guide | 多模态信息融合学术资源使用指南',
        '**发表**：微信公众号「多模态信息融合」',
        '**作者**：汐萌、囗〇、Warren@伟\\*（通讯作者）、March',
        '**单位**：多模态信息融合兴趣小组',
        '**代码链接**：','`https://github.com/MMIFusion`',
        '**下载链接**：','`https://mmifusion.github.io`'
      ].join('  \n'),
      '## 内容摘要',
      '读融合论文时，我们常会追问三件事：作者在哪些场景做了实验，图里的细节改善能否用指标衡量，以及还有哪些团队在做同一个问题。公众号由来自多所学校的兴趣小组成员共同维护，我们把文章、数据、工具和投稿信息整理在同一个主站，让读者可以沿着这些问题继续查下去。',
      '**(插入引言图)**',
      '## 核心创新',
      [
        '- **创新1：从论文找到实验数据。** 在「论文阅读」检索方法名或模态，点击标题即可读公众号原文。再到「数据资源」筛选相应任务，查看数据集详情和原始入口。',
        '- **创新2：让指标对应到具体图像。** 打开「评估指标」，用内置样例计算单幅图像的统计量，或一起比较红外、可见光与融合图像。做组会时，可以从「配色模板」挑选适合实验图表的色板。',
        '- **创新3：把研究方向和投稿计划放在一起看。** 「融合团队」可按研究方向查找学者，「导师招生」提供招募信息。确定选题后，先用「期刊推荐」比较会议和期刊，再到「会议日历」核对具体节点与官方来源。'
      ].join('\n'),
      '## 主要方法',
      '### 栏目结构',
      '以红外与可见光融合为例：先从论文解读里记下作者要解决的问题，再查数据集的成像场景，最后在指标页选一组样图，把同一目标的红外、可见光与融合结果并排观察。组织学术活动或咨询推广事宜，可以通过「广告合作」联系编辑。',
      '**(插入模型图)**',
      '### 关键公式',
      '在指标页选择均值融合作为基线。若 $I$、$V$ 分别表示已对齐的红外和可见光灰度图，则位置 $(x,y)$ 上的融合值为：',
      '$$\nF(x,y) = \\frac{I(x,y)+V(x,y)}{2}\n$$',
      '## 实验结果',
      '**（插入定性定量实验结果）**',
      '例如，同一位置的两路灰度值为 40 和 160，均值融合得到 100，取最大值则得到 160。换成真实样图后，可以先观察行人轮廓和背景纹理，再记录两种结果的指标值。投稿时请注明选用的样例、融合方式和指标名称，方便读者复算。',
      '## 总结',
      '如果你想分享一次复现、一个新数据集，或者一组值得讨论的实验结果，欢迎在「我要投稿」整理成文。说明自己做了什么、读者可以从哪里开始验证，就能让下一位做相似研究的人少走一点弯路。'
    ].join('\n\n')
  };
  let mode='markdown', assets=[], sources={}, imageUrls={}, current=null;
  // 只有从 Markdown 自动转换且未经编辑的 HTML 才跟随模板重新生成。
  let generatedHtml=false;
  // 仅跟随整篇粘贴替换示例时带入的标题。手动编辑标题后立即解除关联。
  let titleFromPaste=false;
  // 记录已确认是文章题目的首标题，改名时保留两种格式的原稿和独立章节。
  let sourceTitles={};
  let unboundImageRefs=new Set();
  let version=0, rendered=-1, draftRevision=0, saved=0, loading=true, writable=false, touched=false, preparing=false;
  let saveTimer,renderTimer, formulaKey='',draftSession=0,modeRequest=0,importRequest=0;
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
  function exportTools() {
    if(!window.SubmissionExport) throw Error('稿件导出组件未加载，请先保留原稿，再刷新页面重试。');
    return window.SubmissionExport;
  }
  function snapshot() {
    const renamed=Object.fromEntries(Object.entries(sourceTitles).filter(([,value])=>value && value!==title.value.trim()));
    return {mode,generatedHtml,source:source.value,title:title.value,titleFromPaste,author:author.value.trim(),affiliation:affiliation.value.trim(),
      meta:Object.keys(renamed).length?{sourceTitles:renamed}:{},
      theme:theme.value,headingStyles:styles.get(),
      sources:{...sources,[mode]:source.value},assets:assets.slice(),imageUrls:{...imageUrls}};
  }
  function showDraftState(message,short){
    if(draftState.textContent===message)return;
    draftState.textContent=message;
    const button=draftState.closest('button');
    button.dataset.state=short;
    button.title=message+' · 查看本机草稿保存说明';
  }
  function storeDraft() {
    clearTimeout(saveTimer);
    if(!writable||saved===draftRevision) return;
    const at=draftRevision;
    SubmissionDraft.save(snapshot()).then(()=>{
      if(at>=saved)saved=at;
      if(saved===draftRevision)showDraftState('已保存到本机','已存');
    }).catch(error=>{
      if(at<saved)return;
      showDraftState('本机保存失败','失败');feedback(error.message);
    });
  }
  function markDraftChanged() {
    proof?.invalidate();
    draftRevision++;touched=true;
    if(writable)showDraftState('正在保存…','保存中');
    else showDraftState('建议下载投稿包备份','请备份');
    clearTimeout(saveTimer);saveTimer=setTimeout(storeDraft,480);
  }
  function flagEdit(invalidateOther=false,applyTemplate=false) {
    version++;
    if(invalidateOther){
      generatedHtml=false;
      const other=mode==='html'?'markdown':'html';
      sources[mode]=source.value;delete sources[other];delete sourceTitles[other];
    }
    markDraftChanged();
    return scheduleRender(applyTemplate);
  }
  function cleanPath(value){
    try{return decodeURIComponent(value).replaceAll('\\','/').replace(/^\.\//,'');}catch{return value;}
  }
  // An edited src in converted HTML takes precedence over any stale preview ID.
  function attachment(src){
    const raw=cleanPath(src||''),wx=SubmissionRender.wechatImageUrl(src);
    const found=assets.find(a=>raw===cleanPath(a.path)||src===a.src||a.aliases?.includes(src)||(wx && a.aliases?.includes(wx)));
    if(found)return found;
    if(!raw||/^[a-z][a-z\d+.-]*:|^[/#]/i.test(raw))return null;
    const basename=cleanPath(src.split(/[?#]/,1)[0]).split('/').pop(),matches=assets.filter(a=>a.name===basename);
    return matches.length===1?matches[0]:null;
  }
  function resolveImage(src) {
    const file=attachment(src);
    if(file)return {src:file.src,id:file.id};
    if(bundledImages.has(cleanPath(src)))return new URL(cleanPath(src),document.baseURI).href;
    if(bundledPaths.has(src))return src;
    return undefined;
  }
  function setModeControls() {
    view.setSourceFormat(mode);
    for(const el of all('[data-source-mode]'))el.setAttribute('aria-pressed',String(el.dataset.sourceMode===mode));
    source.placeholder=mode==='html'?'粘贴公众号后台复制的图文，或输入 HTML 源码…':'用 Markdown 写下正文，支持图片、表格和 LaTeX 公式…';
  }
  function setButtons(){
    const ready=rendered===version&&Boolean(source.value.trim())&&current&&!preparing;
    $('#sub-proof-open').disabled=preparing||rendered!==version||!proof;
    for(const el of all('[data-sub-action]')){
      if(actions.includes(el.dataset.subAction))el.disabled=!ready;
    }
  }
  function showWarnings(messages,retryMath=false){
    const el=$('#sub-warnings');el.replaceChildren();
    for(const message of new Set(messages))el.append(textNode('p',message));
    if(retryMath){
      const retry=textNode('button','重试公式','sub-text-action');retry.type='button';
      retry.addEventListener('click',()=>{retry.disabled=true;version++;scheduleRender(true);});
      el.append(retry);
    }
    el.hidden=!messages.length;
  }
  function paintPaper(){
    const paint=SubmissionRender.paperPaint(styles.get(),theme.value);
    for(const [key,value] of Object.entries({color:paint.backgroundColor,image:paint.backgroundImage,size:paint.backgroundSize,repeat:paint.backgroundRepeat})){
      document.body.style.setProperty('--sub-paper-'+key,value);
    }
  }
  function scheduleRender(applyTemplate=false,delay=160){
    clearTimeout(renderTimer);setButtons();preview.setAttribute('aria-busy','true');
    if(applyTemplate)return draw(version,true);
    renderTimer=setTimeout(()=>draw(version),delay);
  }
  function templateImages(previous){
    const sources=new Map(),replacements=new Map();
    for(const image of [...previous.querySelectorAll('img[src]')].reverse()){
      const src=image.getAttribute('src');
      if(!/^https?:/i.test(src)||!image.complete||!image.naturalWidth)continue;
      if(!sources.has(src))sources.set(src,[]);
      sources.get(src).push(image);
    }
    return {
      retainImage(placeholder,src){
        const image=sources.get(src)?.pop();
        if(!image)return false;
        replacements.set(placeholder,image);
        return true;
      },
      commit(){
        // Keep the loaded pixels in the old manuscript until every formula
        // and attachment in the replacement is ready. A superseded render
        // never detaches an image. Carry over only the new layout attributes.
        for(const [placeholder,image] of replacements){
          for(const {name} of [...image.attributes]){
            if(name!=='src' && !placeholder.hasAttribute(name))image.removeAttribute(name);
          }
          for(const {name,value} of placeholder.attributes){
            if(image.getAttribute(name)!==value)image.setAttribute(name,value);
          }
          image.dataset.w=String(image.naturalWidth);
          placeholder.replaceWith(image);
        }
      }
    };
  }
  async function draw(at,applyTemplate=false) {
    try{
      const restoredExample=titleFromPaste && (generatedHtml?sources.markdown:source.value)===example.source;
      if(titleFromPaste&&!generatedHtml&&!source.value.trim())title.value='';
      if(!source.value.trim()&&!title.value.trim()&&!generatedHtml){
        if(at!==version)return;
        current=null;unboundImageRefs.clear();rendered=at;paintPaper();preview.replaceChildren(textNode('p','写下正文后，在这里查看排版。','sub-empty-preview'));
        $('#sub-word-count').textContent='0 字';showWarnings([]);showFormulaRows();return;
      }
      const images=applyTemplate && current?templateImages(current):null;
      const refs=new Set();
      const result=await SubmissionRender.render({...snapshot(),
        title:restoredExample?example.title:title.value, inferTitle:titleFromPaste&&!restoredExample,
        resolveImage(src){
          const file=resolveImage(src);
          if(!file && !/^(?:[a-z][a-z\d+.-]*:|[\/#])/i.test(src))refs.add(src);
          return file;
        },retainImage:images?.retainImage});
      if(at!==version)return;
      if(titleFromPaste && title.value!==result.title)title.value=result.title;
      sourceTitles[generatedHtml?'markdown':mode]=result.sourceTitle;
      images?.commit();
      current=result.element;unboundImageRefs=refs;rendered=at;paintPaper();
      if(generatedHtml){
        const html=editableHtml();
        if(source.value!==html){
          const {start,end}=selection();
          sources.html=source.value=html;
          editor?.refresh();
          if(editor?.active())editor.setSelection(start,end,{focus:false});
          else source.setSelectionRange(start,end);
        }
      }
      preview.replaceChildren(current);showWarnings(result.warnings||[],result.retryMath);
      const body=current.querySelector('[data-submission-body]')||current;
      const countText=node=>node.textContent.replace(/\s/g,'').length;
      const generated=[...body.querySelectorAll('[data-heading-number]')].reduce((sum,node)=>sum+countText(node),0);
      $('#sub-word-count').textContent=(countText(body)-generated).toLocaleString()+' 字';
      showFormulaRows();
    }catch(error){
      if(at!==version)return;
      current=null;rendered=-1;preview.replaceChildren(textNode('p','预览暂未生成，请检查原稿。','sub-empty-preview'));
      showWarnings([error.message||'无法完成排版']);showFormulaRows();
    }finally{
      if(at===version){
        preview.setAttribute('aria-busy','false');setButtons();if(materials.open)showWechatImages();
        if(studio.hasAttribute('data-opening')){
          studio.removeAttribute('data-opening');
          studio.dispatchEvent(new Event('submission-opened'));
        }
      }
    }
  }
  function replaceDraft(data,draftAssets=[],isEdited=true) {
    draftSession++;importRequest++;
    for(const a of assets)URL.revokeObjectURL(a.src);
    assets=draftAssets.map(a=>({...a,src:URL.createObjectURL(a.blob),path:a.path||'media/'+a.id}));
    mode=data.mode==='html'?'html':'markdown';source.value=data.source||'';title.value=data.title||'';
    titleFromPaste=data.titleFromPaste===true;
    sourceTitles={};
    for(const key of ['markdown','html']){
      const value=data.meta?.sourceTitles?.[key];
      if(typeof value==='string' && value.length<=2048)sourceTitles[key]=value;
    }
    author.value=typeof data.author==='string'?data.author:'';
    affiliation.value=typeof data.affiliation==='string'?data.affiliation:'';
    for(const [field] of byline){field.removeAttribute('aria-invalid');field.setCustomValidity('');}
    theme.value=Array.from(theme.options).some(option=>option.value===data.theme)?data.theme:empty.theme;
    styles.set(data.headingStyles);
    imageUrls={...data.imageUrls};sources={...data.sources,[mode]:source.value};
    generatedHtml=data.generatedHtml===true && Boolean(sources.markdown);
    if(generatedHtml && mode==='markdown'){mode='html';source.value='';}
    setModeControls();editor?.refresh();
    current=null;rendered=-1;formulaKey='';showAssets();
    version++;
    if(isEdited)markDraftChanged();
    else saved=++draftRevision;
    // 整篇稿件已经到齐，控件就绪后即可开始排版，无需等待连续输入。
    scheduleRender(false,0);
  }
  function canReplace(){
    const customByline=byline.some(([field])=>field.value.trim() && field.value.trim()!==field.defaultValue);
    return !touched||(!source.value.trim()&&!title.value.trim()&&!customByline&&!assets.length)||window.confirm('替换当前稿件？需要保留现稿时，请先下载投稿包。');
  }
  function stableBody(){
    const body=SubmissionRender.toEditableBody(current,{includeTitle:titleFromPaste});
    // 编辑稿保留站内相对路径，不绑定生成预览时的域名或本地端口。
    for(const img of body.querySelectorAll('img')){
      const src=img.getAttribute('src');
      const path=attachment(src)?.path || bundledPaths.get(src);
      if(path)img.setAttribute('src',path);
      img.removeAttribute('data-asset-id');
    }
    for(const node of body.querySelectorAll('[style*="url("]')){
      const url=SubmissionRender.singleBackgroundUrl(node.style),file=assets.find(a=>a.src===url);
      const path=file?.path || bundledPaths.get(url);
      if(path)node.style.backgroundImage=SubmissionRender.backgroundUrl(path);
    }
    return body;
  }
  function editableHtml(){
    const body=stableBody();
    for(const node of body.querySelectorAll('[data-source-ink]'))node.removeAttribute('data-source-ink');
    return body.innerHTML;
  }
  async function switchMode(next){
    const request=++modeRequest,at=version;
    if(next===mode)return;
    const convert=sources[next]===undefined&&Boolean(source.value.trim());
    if(convert){
      if(rendered!==at){clearTimeout(renderTimer);await draw(at);}
      if(request!==modeRequest || at!==version)return;
      if(!current||rendered!==version){feedback('请等待当前稿件完成预览后再切换。',true);return;}
      sources[next]=next==='html'?editableHtml():SubmissionRender.toMarkdown(stableBody());
    }
    if(generatedHtml)delete sources.html;
    else sources[mode]=source.value;
    generatedHtml=convert&&next==='html';
    mode=next;source.value=sources[mode]||'';
    setModeControls();editor?.refresh();flagEdit();
  }
  function replaceSelection(value){
    if(editor?.active()){editor.replaceSelection(value);return;}
    const {selectionStart:start,selectionEnd:end}=source;
    source.focus({preventScroll:true});
    // The native editing command adds one undo step and dispatches input.
    if(document.activeElement===source && document.execCommand?.('insertText',false,value))return;
    source.setRangeText(value,start,end,'end');flagEdit(true);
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
    if(kind==='link'){openLink(start,end,selected);return;}
    const value=selected||({bold:'重点文字',quote:'引用文字',math:'F=wA+(1-w)B'}[kind]);
    const plain={bold:'**'+value+'**',quote:'\n> '+value.replace(/\n/g,'\n> ')+'\n',math:'\n$$\n'+value+'\n$$\n'};
    const html={bold:'<strong>'+esc(value)+'</strong>',quote:'<blockquote>'+esc(value)+'</blockquote>',math:'<p>$$'+esc(value)+'$$</p>'};
    replaceSelection((mode==='html'?html:plain)[kind]);focusEditor();
  }
  const linkDialog=$('#sub-link-dialog'),urlField=$('#sub-link-url'),linkLabel=$('#sub-link-label'),linkNote=$('#sub-link-note');
  const linkHint=linkNote.textContent;
  let pendingLink;
  function openLink(start,end,raw){
    const picked=SubmissionRender.linkSelection(mode,raw);
    if(!picked){
      feedback('请选择同一段中的普通文字，或把光标放在链接的插入处。',true);return;
    }
    const text=picked.label;
    const url=SubmissionRender.articleLink(text.trim());
    if((url?urlField:linkLabel).maxLength<text.length){
      feedback('选中的文字过长，请缩短后再插入链接。',true);return;
    }
    pendingLink={start,end,source:source.value,mode,session:draftSession,picked};
    urlField.value=url?text.trim():'';
    linkLabel.value=url?'':text;
    linkNote.textContent=linkHint;linkDialog.showModal();
    (url?linkLabel:urlField).focus();
  }
  linkDialog.addEventListener('close',()=>{if(!linkDialog.open){pendingLink=null;urlField.value=linkLabel.value='';}});
  $('#sub-link-form').addEventListener('submit',e=>{
    e.preventDefault();
    if(!pendingLink)return;
    const {start,end}=pendingLink;
    if(pendingLink.session!==draftSession||pendingLink.mode!==mode||pendingLink.source!==source.value){
      linkDialog.close();feedback('原稿已变化，请重新选择链接位置。',true);return;
    }
    const raw=urlField.value.trim(),url=SubmissionRender.articleLink(raw);
    if(!url||!/^(?:https?:\/\/|mailto:.)/i.test(raw)||/\s/.test(raw)){
      linkNote.textContent='请填写完整的网页或邮件地址，网址中不能包含空格。';urlField.focus();return;
    }
    const label=linkLabel.value.trim()||raw;
    const mdText=label.replace(/&/g,'&amp;').replace(/([\\[\]*_~$<>\x60])/g,'\\$1');
    const {picked}=pendingLink;
    const inner=mode==='html'?esc(label):picked.marked&&picked.label===label?picked.marked:mdText;
    if(!SubmissionRender.canMarkSelection(mode,source.value,start,end,inner,true)){
      linkNote.textContent='此处不适合插入链接。请避开已有链接、代码、公式和标签。';return;
    }
    const value=mode==='html'?'<a href="'+esc(url)+'">'+inner+'</a>':'['+inner+'](<'+url.replaceAll('&','&amp;')+'>)';
    if(source.value.length-end+start+value.length>MAX_SOURCE){linkNote.textContent='原稿已接近长度上限，请缩短链接。';return;}
    linkDialog.close();
    if(editor)editor.setSelection(start,end,{focus:false});else source.setSelectionRange(start,end);
    replaceSelection(value);focusEditor();
  });
  function initInkTools(){
    const dialog=$('#sub-ink-dialog'),picker=$('#sub-ink-value'),swatches=$('.sub-ink-swatches');
    const sample=$('#sub-ink-sample'),note=$('#sub-ink-status'),apply=$('#sub-ink-apply');
    const palettes={
      color:{name:'字色',last:'#95334d',colors:[
        ['墨灰','#303849'],['莓红','#95334d'],['靛蓝','#245990'],['松绿','#246550'],['梅紫','#72478e'],['赭石','#915224'],
        ['朱红','#b3261e'],['橙红','#bb4b08'],['金黄','#8a6500'],['草绿','#4d7015'],['湖青','#006e72'],['天蓝','#00729e'],
        ['纯黑','#000000'],['中灰','#62666d'],['纯白','#ffffff'],['深蓝','#173284'],['玫红','#ac245f'],['深棕','#593a2f']
      ]},
      'background-color':{name:'高亮',last:'#ffed9f',colors:[
        ['麦黄','#ffed9f'],['浅粉','#ffd8de'],['浅蓝','#cfe6ff'],['薄荷','#ccefdc'],['浅紫','#eadbf8'],['杏色','#ffdcc1'],
        ['珊瑚','#ffb6a8'],['橘黄','#ffcc80'],['柠黄','#ffed54'],['草绿','#d7ec9a'],['湖青','#a7ece9'],['天蓝','#9cd9ff'],
        ['纯黑','#000000'],['银灰','#e0e3e9'],['纯白','#ffffff'],['丁香','#d5b6f4'],['玫粉','#f6acd2'],['沙褐','#dfc5a8']
      ]}
    };
    let pending=null;
    function setRange(start,end,focus){
      if(editor){editor.setSelection(start,end,{focus});return;}
      source.setSelectionRange(start,end);if(focus)focusEditor();
    }
    function paint(){
      // Give very light ink and dark highlights a legible sample in the picker.
      const [r,g,b]=picker.value.slice(1).match(/../g).map(channel=>parseInt(channel,16));
      const brightness=(r*299+g*587+b*114)/1000;
      sample.style.cssText='';
      sample.parentElement.style.backgroundColor=pending.property==='color' && brightness>165?'#303849':'';
      if(pending.property==='background-color' && brightness<125)sample.style.color='#fff';
      sample.style.setProperty(pending.property,picker.value);
      for(const swatch of swatches.children)swatch.setAttribute('aria-pressed',String(swatch.value===picker.value));
    }
    function message(text){note.hidden=!text;note.textContent=text;}
    for(const trigger of all('[data-ink-tool]')){
      let pointerRange;
      trigger.addEventListener('pointerdown',()=>{pointerRange=selection();});
      trigger.addEventListener('click',event=>{
        const {start,end}=event.detail && pointerRange?pointerRange:selection();
        pointerRange=null;
        const property=trigger.dataset.inkTool,choice=palettes[property];
        pending={property,start,end,source:source.value,mode,session:draftSession};
        $('#sub-ink-title').textContent=choice.name;
        sample.textContent=(source.value.slice(start,end)||'标记文字').slice(0,100);
        message(start===end?'将在光标处插入「标记文字」，可直接键入替换。':'');
        swatches.replaceChildren();
        for(const [name,color] of choice.colors){
          const button=document.createElement('button');
          button.type='button';button.value=color;button.style.setProperty('--swatch',color);
          button.setAttribute('aria-label',name+' '+color);button.title=name+' '+color;
          swatches.append(button);
        }
        picker.value=choice.last;paint();dialog.showModal();
      });
    }
    swatches.addEventListener('click',e=>{const swatch=e.target.closest('button');if(swatch){picker.value=swatch.value;paint();}});
    picker.addEventListener('input',paint);
    apply.addEventListener('click',()=>{
      if(!pending)return;
      const mark=pending,{start,end,property}=mark;
      if(mark.session!==draftSession || mark.mode!==mode || mark.source!==source.value){
        dialog.close();feedback('稿件已变化，请重新选择要标记的文字。',true);return;
      }
      const inner=source.value.slice(start,end)||'标记文字',opening='<span style="'+property+':'+picker.value+'">';
      const replacement=opening+inner+'</span>';
      if(source.value.length-(end-start)+replacement.length>MAX_SOURCE){message('原稿已接近长度上限，无法添加颜色标记。');return;}
      if(!SubmissionRender.canMarkSelection(mode,mark.source,start,end,inner)){
        message('请选择同一段落中的正文文字，避开标记符号、公式、代码和链接地址。');return;
      }
      palettes[property].last=picker.value;
      dialog.close();
      setRange(start,end,false);replaceSelection(replacement);
      setRange(start+opening.length,start+opening.length+inner.length,true);
    });
    dialog.addEventListener('close',()=>{if(!dialog.open)pending=null;});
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
  async function addPictures(files,replaces='',pasted=new Map()){
    if(!files.length)return;
    const session=draftSession,selected=[...files],prior=replaces?attachment(replaces):null;
    const initialText=source.value,initialMode=mode,initialRange=selection();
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
        const [ext,type]=await identify(f),id=prior?.id||pasted.get(f)?.id||crypto.randomUUID();
        const blob=f.type===type?f:f.slice(0,f.size,type);
        const a={id,name:f.name||'图片.'+ext,blob,path:'media/'+id+'.'+ext,src:URL.createObjectURL(blob),wechatUrl:''};
        if(pasted.has(f))a.aliases=[pasted.get(f).path];
        pending.push(a);
        const img=new Image();img.src=a.src;await img.decode().catch(()=>{throw Error(a.name+' 无法读取，请重新导出图片。');});
        if(img.naturalWidth*img.naturalHeight>48000000)throw Error(a.name+' 超过 4800 万像素，请缩小后添加。');
      }
      if(!replaces && !pasted.size && session===draftSession && mode===initialMode && source.value===initialText && rendered!==version){
        clearTimeout(renderTimer);await draw(version);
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
    assets.push(...pending);
    // Bind only image URLs the renderer actually encountered. A filename in a
    // caption or code sample is text, while a real URL can be nested or encoded.
    const inserts=new Set(pasted.size?[]:pending);
    if(rendered===version)for(const src of unboundImageRefs){
      const file=attachment(src);
      if(!file || !pending.includes(file))continue;
      if(!file.aliases?.includes(src))(file.aliases??=[]).push(src);
      inserts.delete(file);
    }
    showAssets();
    if(inserts.size){
      const range=selection();
      if(mode!==initialMode||source.value!==initialText||range.start!==initialRange.start||range.end!==initialRange.end){
        flagEdit();feedback('原稿或插入位置已改变。原图已保存在「图片与公式」，可选择「插入正文」。',true);return;
      }
      replaceSelection('\n'+[...inserts].map(markup).join('\n\n')+'\n');
    }else flagEdit();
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
  async function copyOne(value){await exportTools().copyImage(value);feedback('已复制图片，可直接粘贴到微信正文。',true);}
  function showAssets(){
    const el=$('#sub-assets');el.replaceChildren();
    for(const a of assets)el.append(imageRow({name:a.name,src:a.src,copy:()=>copyOne(a.blob),download:()=>directDownload(a.src,a.name),
      insert:()=>{if(materials.open)materials.close();replaceSelection('\n'+markup(a)+'\n');focusEditor();},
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
        copyTex:async()=>{await exportTools().copyText(tex);feedback('已复制公式的 LaTeX 源码。',true);},
        copy:()=>copyOne(bitmap().then(image=>image.src)),
        download:async()=>directDownload((await bitmap()).src,'formula-'+number+'.png')}));
    }
  }
  function switchPane(pane){
    studio.dataset.pane=pane;
    for(const el of all('[data-editor-pane]'))el.setAttribute('aria-pressed',String(el.dataset.editorPane===pane));
  }
  function revealTool(){
    if(loading)return;
    // 工具链接定位到按钮，具体模块的示例链接直接展开对照，不修改原稿或样式。
    const id=location.hash.slice(1);
    const dest=document.getElementById(id);
    const level=dest?.matches('#sub-heading-dialog [data-style-panel]')?dest.dataset.stylePanel:null;
    if(!level&&!['sub-open-gallery','sub-open-heading-styles','sub-proof-open'].includes(id))return;
    const target=level?$('#sub-open-heading-styles'):dest;
    if(studio.dataset.editorExpanded)$('#sub-restore-preview')?.click();
    switchPane('preview');
    requestAnimationFrame(()=>{
      if(location.hash!=='#'+id)return;
      const group=target.closest('.sub-panes');
      (group||target).scrollIntoView({block:group?'start':'center',behavior:'instant'});
      if(!target.disabled)target.focus({preventScroll:true});
      if(level)styles.showExample(level);
    });
  }
  window.addEventListener('hashchange',revealTool);
  // Selecting the same result after hiding the preview does not change
  // the URL. Route that explicit click through the same reveal operation.
  document.getElementById('quick-search')?.addEventListener('click',event=>{
    if(event.defaultPrevented||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
    const link=event.target.closest('a[href]');
    if(link&&!link.target&&link.href===location.href)revealTool();
  });
  async function readManuscript(file){
    if(/\.zip$/i.test(file.name)){
      feedback('正在打开投稿包与原图…');return exportTools().importZip(file);
    }
    if(file.size>MAX_SOURCE)throw Error('文本原稿超过 4 MB，请拆分或打开投稿 ZIP。');
    const content=(await file.text()).replace(/^\uFEFF/,'');
    const isHTML=/\.html?$/i.test(file.name)||(!/\.(?:md|markdown)$/i.test(file.name) && SubmissionRender.looksLikeHtml(content));
    const format=isHTML?'html':'markdown';
    const layout=isHTML?SubmissionRender.layoutFromHtml(content):null;
    return {...empty,...layout,title:SubmissionRender.manuscriptTitle(content,format),mode:format,source:content};
  }
  async function importFile(file){
    if(!file||!canReplace())return;
    const request=++importRequest,start=draftRevision;
    let data;
    try{data=await readManuscript(file);}
    catch(error){if(request===importRequest)throw error;return;}
    if(request!==importRequest||(start!==draftRevision&&!canReplace()))return;
    replaceDraft(data,data.assets||[]);switchPane('edit');feedback('稿件已打开，可以继续编辑。',true);
  }
  function clipboardPictures(content,files){
    const extensions={'image/png':'png','image/jpeg':'jpg','image/gif':'gif','image/webp':'webp'};
    const available=new Set(files.filter(file=>extensions[file.type])),bindings=new Map();
    if(!available.size || !/<img\b/i.test(content))return {content,bindings};
    // Clipboard fragments may contain local file / CID references alongside
    // the actual image bytes. Parse inertly and retain each image's layout.
    const template=document.createElement('template');template.innerHTML=content;
    const groups=new Map();
    for(const img of template.content.querySelectorAll('img')){
      const urls=['data-src','data-original','src'].map(key=>img.getAttribute(key)).filter(Boolean);
      if(!urls.length || !urls.every(url=>/^(?:file:|cid:|blob:)/i.test(url) || !/^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(url)))continue;
      const ref=urls[0];
      if(!groups.has(ref))groups.set(ref,[]);
      groups.get(ref).push(img);
    }
    function bind(ref,file){
      const id=crypto.randomUUID(),path='media/'+id+'.'+extensions[file.type];
      for(const img of groups.get(ref)){
        img.removeAttribute('data-src');img.removeAttribute('data-original');img.removeAttribute('data-asset-id');
        img.setAttribute('src',path);
      }
      bindings.set(file,{id,path});available.delete(file);groups.delete(ref);
    }
    const byName=new Map();
    for(const ref of groups.keys()){
      const name=cleanPath(ref.replace(/^cid:/i,'').split(/[?#]/,1)[0]).split('/').pop();
      if(!byName.has(name))byName.set(name,[]);
      byName.get(name).push(ref);
    }
    for(const [name,refs] of byName){
      const matches=[...available].filter(file=>file.name===name);
      if(refs.length===1 && matches.length===1)bind(refs[0],matches[0]);
    }
    if(groups.size===1 && available.size===1)bind(groups.keys().next().value,available.values().next().value);
    return {content:bindings.size?template.innerHTML:content,bindings};
  }
  function paste(event){
    const clip=event.clipboardData;if(!clip)return;
    const html=clip.getData('text/html'),plain=clip.getData('text/plain');
    const files=Array.from(clip.files);
    if(files.length&&!html&&(!plain||files.every(f=>f.type.startsWith('image/')))){
      event.preventDefault();addPictures(files).catch(report);return;
    }
    const rawHTML=SubmissionRender.looksLikeHtml(plain);
    const {start,end}=selection();
    const whole=!source.value.trim()||(start===0&&end===source.value.length);
    // 换模板、填署名或切到 HTML 都会标记为已编辑，不能据此判断示例是否被替换。
    const replacingExample=whole && title.value===example.title &&
      (!source.value.trim() || source.value===example.source || (generatedHtml && sources.markdown===example.source));
    const wechat=/(?:id=["']js_content|rich_media_content|data-mpa-action-id=|data-layout-id=|<mp-style-type\b|data-src=["'][^"']*mmbiz\.)/i.test(html);
    const rich=rawHTML?plain:html;
    const pasted=rich && files.length && rich.length<=MAX_SOURCE && (mode==='html'||whole)?clipboardPictures(rich,files):null;
    if(mode==='html'||(whole&&(rawHTML||wechat||(html&&!plain)||pasted?.bindings.size))){
      const content=pasted?.content || rich || plain;
      if(!content)return;
      event.preventDefault();if(source.value.length-(end-start)+content.length>MAX_SOURCE){report(Error('原稿超过 4 MB，请拆分后再粘贴。'));return;}
      if(whole){
        const layout=SubmissionRender.layoutFromHtml(content);
        if(layout){theme.value=layout.theme;styles.set(layout.headingStyles);}
      }
      if(replacingExample)titleFromPaste=true;
      if(whole&&!titleFromPaste&&!title.value.trim()){
        title.value=SubmissionRender.manuscriptTitle(content,'html');
      }
      if(mode!=='html'){mode='html';setModeControls();}
      replaceSelection(content);
      if(pasted?.bindings.size)addPictures([...pasted.bindings.keys()],'',pasted.bindings).catch(report);
      else if(files.length&&html)feedback('已导入富文本。只在原设备可见的图片，可从「添加图片」补入。');
    }else if(files.length&&!plain){event.preventDefault();addPictures(files).catch(report);}
    else if(plain){
      // 原生文本框和 CodeMirror 都会截断超长粘贴。保留原稿，避免只交出前半篇。
      if(source.value.length-(end-start)+plain.length>MAX_SOURCE){
        event.preventDefault();report(Error('原稿超过 4 MB，请拆分后再粘贴。'));return;
      }
      if(replacingExample)titleFromPaste=true;
    }
  }
  async function exportAction(action){
    if(preparing||rendered!==version||!current)return;
    if(action!=='copy' && action!=='text'){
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
      const result=await exportTools().run(action,{...snapshot(),element:current});
      const msg={copy:'已复制完整图文，可粘贴到公众号正文区。',text:'已复制为纯文本，可粘贴到 AI 检测页。',pdf:'已打开打印预览，请在预览中选择「打印 / 保存为 PDF」。',zip:'已开始下载完整投稿包，下载后可将 ZIP 发给编辑。'};
      const notes=result.warnings||[];
      if(action==='zip' && notes.length)msg.zip='投稿包已下载，交稿前请按 README.txt 补齐图片或修正公式。';
      if(result.cancelled)feedback('已关闭打印预览，可随时重新打开。');
      else if(result.manual)feedback(action==='text'?'请在复制窗口中选中纯文本并复制。':'请在复制窗口中选中整篇图文并复制。');
      else feedback(msg[action]+(notes.length?' '+notes.join(' '):''),true);
      if(notes.length)showWarnings(notes);
    }finally{preparing=false;setButtons();}
  }
  for(const el of all('[data-editor-pane]'))el.addEventListener('click',event=>{
    const pane=el.dataset.editorPane;
    if(event.isTrusted && pane!==studio.dataset.pane)view.keepProgress(()=>switchPane(pane));
    else switchPane(pane);
  });
  for(const el of all('[data-source-mode]'))el.addEventListener('click',()=>switchMode(el.dataset.sourceMode).catch(report));
  const view=SubmissionView.init(studio);
  const editor=window.SubmissionSource;
  const styles=SubmissionStyle.init(studio,()=>flagEdit(),(...args)=>proof?.trial(...args));
  const proof=window.SubmissionReview?.init(studio,{snapshot,resolveImage,report,exportTools,
    article:()=>rendered===version?current:null,
    visit(action,line,range){
      if(action==='materials'){$('#sub-open-materials').click();return;}
      const field=({title,author,affiliation})[action];
      if(field){
        field.focus({preventScroll:true});field.scrollIntoView({block:'center',behavior:'instant'});return;
      }
      switchPane('edit');
      const text=source.value;
      let start=range?.start||0;
      for(let i=0;!range&&i<line;i++){
        const next=text.indexOf('\n',start);
        if(next<0)break;
        start=next+1;
      }
      const newline=text.indexOf('\n',start);
      const end=range?.end??Math.min(start+256,newline<0?text.length:newline);
      const draft=draftSession;
      requestAnimationFrame(()=>{
        if(draft!==draftSession||source.value!==text)return;
        const bar=$('#sub-edit-pane .sub-panel-bar');
        const pinned=(parseFloat(getComputedStyle(bar).top)||0)+bar.offsetHeight;
        const contained=studio.dataset.scrollMode==='independent'||mode==='html';
        let y=editor?.revealSelection(start,end,contained);
        if(!editor){source.focus({preventScroll:true});source.setSelectionRange(start,end);}
        if(y==null){
          // The phone editor is a growing textarea, so measure the wrapped
          // prefix rather than guessing a scroll position from line counts.
          const twin=source.cloneNode(false);twin.removeAttribute('id');twin.classList.add('sub-source-measure');
          const css=getComputedStyle(source);
          twin.style.width=css.width;twin.style.minHeight='0';twin.value=text.slice(0,start)+'x';
          twin.setAttribute('aria-hidden','true');twin.inert=true;source.parentNode.append(twin);
          const offset=twin.scrollHeight-parseFloat(css.lineHeight)-parseFloat(css.paddingBottom);twin.remove();
          y=source.getBoundingClientRect().top+(offset-source.scrollTop)*(source.currentCSSZoom||1);
        }
        scrollBy({top:y-pinned*(bar.currentCSSZoom||1)-36,behavior:'instant'});
      });
    }
  });
  // Keep one tool row. When a tablet or zoomed viewport clips the last
  // tools, provide a real paging button without touching document scroll.
  const strip=$('#sub-tool-strip'),more=$('#sub-tools-more');
  function stripLabel(){
    const end=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-1;
    if(end===more.hasAttribute('data-return'))return;
    more.toggleAttribute('data-return',end);
    more.setAttribute('aria-label',end?'返回前面的工具':'显示后面的工具');
    more.firstElementChild.textContent=end?'‹':'›';
  }
  function sizeTools(){
    const width=strip.parentElement.clientWidth;
    if(!width)return;
    if(strip.scrollWidth>width+1)more.hidden=false;
    else more.hidden=true;
    stripLabel();
  }
  const stripObserver=new ResizeObserver(sizeTools);
  stripObserver.observe(strip.parentElement);
  for(const group of strip.children)stripObserver.observe(group);
  document.fonts.ready.then(sizeTools);
  // Tab 移动时，避免按钮只露出一角，或被右侧翻页箭头挡住。
  strip.addEventListener('focusin',event=>{
    if(!event.target.matches('button:focus-visible'))return;
    const view=strip.getBoundingClientRect(),item=event.target.getBoundingClientRect();
    const distance=Math.min(0,item.left-view.left-4)+Math.max(0,item.right-view.right+4);
    if(distance)strip.scrollBy({left:distance,behavior:'instant'});
  });
  strip.addEventListener('scroll',stripLabel,{passive:true});
  more.addEventListener('click',()=>{
    strip.scrollTo({left:more.hasAttribute('data-return')?0:strip.scrollLeft+strip.clientWidth*.8,
      behavior:document.documentElement.dataset.motion==='off'?'instant':'smooth'});
  });
  initInkTools();
  $('#sub-open-materials').addEventListener('click',()=>{showWechatImages();materials.showModal();});
  preview.addEventListener('click',event=>{
    const img=event.target.closest('img');if(!img || img.closest('a'))return;
    const url=originalWechatUrl(img.getAttribute('src'));if(url)chooseOriginal(url);
  });
  $('#sub-open-storage').addEventListener('click',()=>$('#sub-storage-dialog').showModal());
  for(const el of all('[data-source-insert]'))el.addEventListener('click',()=>toolbar(el.dataset.sourceInsert));
  title.addEventListener('input',()=>{
    // 整篇粘贴后可能尚未生成首帧，此时不能用上一份预览来认领首标题。
    if(titleFromPaste && rendered!==version){
      const format=generatedHtml?'markdown':mode;
      sourceTitles[format]=SubmissionRender.manuscriptTitle(generatedHtml?sources.markdown:source.value,format);
    }
    titleFromPaste=false;
    flagEdit();
  });
  theme.addEventListener('change',event=>{
    const ready=flagEdit(false,true);
    event.detail?.waitUntil?.(ready);
  });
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
      touched=Boolean(draft);
      if(draft)showDraftState('已恢复本机草稿','已恢复');
      else showDraftState('示例稿 · 可直接编辑','示例');
    }catch(e){
      replaceDraft(example,[],false);showDraftState('本机存储不可用','未存');feedback('仍可编辑。离开前请下载投稿包。');
    }finally{
      loading=false;
      const panes=$('.sub-panes');
      panes.inert=false;panes.removeAttribute('aria-busy');
      for(const field of [title,author,affiliation])field.disabled=false;
      $('.sub-draft-tools').inert=false;
      studio.inert=false;studio.removeAttribute('aria-busy');setButtons();
      if(location.hash.startsWith('#sub-settings-') || performance.getEntriesByType('navigation')[0]?.type==='navigate')revealTool();
    }
  }
  start();
})();

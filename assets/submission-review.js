/* Inspect the article in a separate reading surface. Neither the manuscript
   nor its live preview is reflowed when switching the simulated phone width. */
(() => {
  'use strict';
  const make=(tag,text,cls='')=>{
    const n=document.createElement(tag);n.textContent=text;n.className=cls;return n;
  };
  const readable=text=>text.replace(/[\s\u200b\ufeff]+/gu,' ').trim();
  const help='模拟正文排版，发布前请再用微信预览核对。';

  function inspect(article,draft){
    const body=article?.querySelector('[data-submission-body]');
    const find=selector=>Array.from(body?.querySelectorAll(selector)||[]);
    const heads=find('h1,h2,h3'),images=find('img'),formulas=find('[data-formula],[data-mathml]');
    const issues=[];
    function issue(title,description,target,action=''){
      issues.push({title,description,target,action});
    }
    if(!draft.title.trim()&&!find('h1').length)issue('核对文章标题','文章标题栏为空，可在导出前补齐。',null,'title');
    if(!draft.author)issue('请填写署名','下载稿件前需要填写。',null,'author');
    if(!draft.affiliation)issue('请填写单位','下载稿件前需要填写。',null,'affiliation');
    if(!readable(body?.textContent||'')&&!images.length&&!formulas.length)issue('正文为空','请先输入或打开稿件。',null,'source');
    const placeholders=[],matched=new WeakSet();
    for(const p of find('p,li,strong,span')){
      if(p.closest('code,pre,[data-formula],[data-mathml]')||p.querySelector('p,li')||p.textContent.length>500)continue;
      const text=readable(p.textContent);
      if(text.includes('这篇示例介绍公众号「多模态信息融合」的学术栏目') && !issues.some(x=>x.title==='示例说明尚未删除')){
        issue('示例说明尚未删除','替换示例内容后，记得删除开头的投稿说明。',p);
      }
      if(/^[（(【[]\s*(?:请|在此)?(?:插入|补充|替换|填写).{0,35}[）)】\]]$/u.test(text)){
        let parent=p.parentElement;
        while(parent&&parent!==body&&!matched.has(parent))parent=parent.parentElement;
        if(!parent||parent===body){placeholders.push(p);matched.add(p);}
      }
    }
    for(const p of placeholders)issue('替换占位文字',readable(p.textContent),p);
    for(const n of find('[data-missing-image]'))issue('图片待补充',n.dataset.missingImage||'请添加对应原图。',n);
    for(const n of find('[data-invalid-formula]'))issue('公式未能排版',n.dataset.invalidFormula.slice(0,86)||'请检查公式源码。',n);
    const broken=new Set(images.filter(img=>img.complete&&!img.naturalWidth));
    if(broken.size)issue(broken.size+' 张图片未加载','请核对图片地址或在素材区补上原图。',broken.values().next().value);
    const local=new Set(),external=[];
    for(const img of images){
      if(img.dataset.assetId)local.add(img.dataset.assetId);
      if(/^https?:/i.test(img.src)&&new URL(img.src).origin!==location.origin&&!broken.has(img))external.push(img);
    }
    for(const n of find('[style*="url("]')){
      const src=SubmissionRender.singleBackgroundUrl(n.style);
      if(!src)continue;
      const asset=draft.assets.find(a=>a.src===src);
      if(asset)local.add(asset.id);
      else if(/^https?:/i.test(src)&&new URL(src).origin!==location.origin)external.push(n);
    }
    if(external.length)issue('含 '+external.length+' 处外链图片或背景','外链可能受限。建议用本地原图替换，再检查投稿包。',external[0]);
    const extra=draft.assets.filter(a=>!local.has(a.id));
    if(extra.length)issue(extra.length+' 张素材未在正文使用','完整投稿包也会包含这些原图，请核对是否需要保留。',null,'materials');
    const links=find('a[href]').filter(n=>/^https?:\/\/(?:www\.)?example\.(org|com|net)\/?$/i.test(n.href));
    if(links.length)issue('核对示例网址','发现 '+links.length+' 个示例链接，请替换为实际地址。',links[0]);
    const gaps=heads.filter((h,i)=>i&&+h.tagName[1]>+heads[i-1].tagName[1]+1);
    if(gaps.length)issue('核对标题层级','从一级标题直接进入了三级标题。',gaps[0]);
    return {issues,heads,images:images.length,math:formulas.length,tables:find('table').length};
  }

  // Pasted WeChat HTML has no reliable line mapping. Offer a return to the
  // original text only for a unique literal match outside an HTML tag.
  function htmlRange(target,draft){
    if(!target||draft.mode!=='html')return null;
    const label=target.textContent.trim();
    if(!label||label.length>256||/[<>]/.test(label))return null;
    const source=draft.source,start=source.indexOf(label);
    if(start<0||source.lastIndexOf(label)!==start||source.lastIndexOf('<',start)>source.lastIndexOf('>',start))return null;
    return {start,end:start+label.length};
  }

  function initVault(studio,api) {
    const $=s=>studio.querySelector(s),dialog=$('#sub-vault'),name=$('#sub-vault-name');
    const filter=$('#sub-vault-filter'),list=$('#sub-vault-items'),save=$('#sub-vault-save');
    const status=$('#sub-vault-status'),store=window.SubmissionDraft;
    const date=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',
      hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    let sequence=0,records=[],working=false;
    const norm=s=>s.normalize('NFKC').toLowerCase();
    function render(){
      const words=norm(filter.value).split(/\s+/g).filter(Boolean);
      list.replaceChildren();
      for(const item of records){
        const text=norm([item.name,item.title,item.author].join(' '));
        if(!words.every(w=>text.includes(w)))continue;
        const row=make('div','','sub-saved-row'),details=make('div',''),actions=make('div','','sub-saved-actions');
        const author=item.author?' · '+item.author:'';
        details.append(make('strong',item.name),make('p',date.format(item.created)+' 北京时间'));
        if(item.title&&item.name!==item.title)details.append(make('p',item.title));
        details.append(make('p',(item.mode==='markdown'?'Markdown':'HTML')+' · '+item.images+' 张图'+author));
        function action(text,handler){
          const b=make('button',text,'sub-button');b.type='button';b.disabled=working;
          b.addEventListener('click',()=>operate(handler));actions.append(b);
        }
        action('打开副本',async key=>{
          const rev=api.revision(),draft=await store.readCopy(item.id);
          if(key!==sequence||!dialog.open)return;
          if(rev!==api.revision()){status.textContent='当前稿件已变化，请确认后重新打开。';return;}
          if(!api.canReplace())return;
          dialog.close();api.restore(draft);
        });
        action('移除',async key=>{
          if(!confirm('从本机稿夹移除「'+item.name+'」？此操作无法撤销，正在编辑的稿件会保留。'))return;
          await store.removeCopy(item.id);
          if(key!==sequence)return;
          await refresh(key);status.textContent='副本已移除。';filter.focus({preventScroll:true});
        });
        row.append(details,actions);list.append(row);
      }
      if(!list.childElementCount)list.append(make('p',records.length?'未找到副本，试试其他名称或署名。':'还没有副本。写到一个阶段时，可以在这里保存当前版本。','sub-saves-empty'));
    }
    async function refresh(key) {
      const items=await store.listCopies();
      if(key!==sequence||!dialog.open)return;
      records=items;render();
    }
    async function operate(task){
      if(working)return;
      const key=sequence;
      working=true;
      for(const b of dialog.querySelectorAll('.sub-vault-body button'))b.disabled=true;
      try{await task(key);}
      catch(e){if(key===sequence)status.textContent=e.message||'本机稿夹操作失败，建议下载投稿包。';}
      finally{
        if(key===sequence){
          working=false;
          for(const b of dialog.querySelectorAll('.sub-vault-body button'))b.disabled=false;
        }
      }
    }
    $('#sub-vault-open').addEventListener('click',()=>{
      sequence++;working=false;filter.value='';name.value='';records=[];list.replaceChildren();status.textContent='';
      name.placeholder=$('#sub-title').value.trim()?'留空用文章标题':'副本名称';
      dialog.showModal();dialog.querySelector('.sub-vault-body').scrollTop=0;
      operate(refresh);
    });
    filter.addEventListener('input',render);
    save.addEventListener('submit',event=>{
      event.preventDefault();
      operate(async key=>{
        const draft=api.snapshot();
        if(!draft.source.trim()&&!draft.assets.length){status.textContent='请先写入正文或添加图片。';return;}
        const label=(name.value.trim()||draft.title.trim()||'未命名稿件').slice(0,90);
        status.textContent='正在保存副本…';
        await store.saveCopy(draft,label);
        if(key!==sequence)return;
        name.value='';filter.value='';await refresh(key);
        if(key===sequence)status.textContent='已保存「'+label+'」。之后的编辑不会覆盖这份副本。';
      });
    });
    dialog.addEventListener('close',()=>{
      if(dialog.open)return;
      sequence++;records=[];list.replaceChildren();filter.value=name.value='';
    });
  }

  function init(studio,api){
    initVault(studio,api);
    const $=s=>studio.querySelector(s);
    const dialog=$('#sub-proof'),sheet=$('#sub-proof-sheet'),canvas=dialog.querySelector('.sub-proof-canvas');
    const issues=$('#sub-proof-issues'),toc=$('#sub-proof-toc'),note=$('#sub-proof-info'),apply=$('#sub-proof-apply');
    const edit=$('#sub-proof-edit'),opener=$('#sub-proof-open');
    const devices=[...dialog.querySelectorAll('[data-preview-width]')];
    const tabs=[...dialog.querySelectorAll('[data-review]')];
    const compact=matchMedia('(max-width:720px)');
    let ticket=0,backTo=opener,width=375,trialAction,article,selection,inspectionFrame;
    function switchView(view){
      dialog.dataset.view=view;
      tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.review===view)));
      dialog.querySelector('.sub-proof-side').scrollTop=0;
      fit();
    }
    function fit(){
      if(!dialog.open||!canvas.clientWidth)return;
      sheet.style.width=width+'px';
      sheet.style.zoom=Math.min(1,(canvas.clientWidth-12)/width);
    }
    const observer=new ResizeObserver(fit);
    for(const btn of tabs)btn.addEventListener('click',()=>switchView(btn.dataset.review));
    for(const btn of devices)btn.addEventListener('click',()=>{
      const top=canvas.scrollTop;
      const anchor=[...sheet.querySelectorAll('[data-submission-body]>*')].find(n=>n.getBoundingClientRect().bottom>canvas.getBoundingClientRect().top+12);
      const offset=anchor?.getBoundingClientRect().top;
      width=Number(btn.dataset.previewWidth);
      devices.forEach(item=>item.setAttribute('aria-pressed',String(btn===item)));
      fit();
      if(anchor&&top>8)canvas.scrollTop=top+anchor.getBoundingClientRect().top-offset;
    });
    sheet.addEventListener('click',event=>{if(event.target.closest('a'))event.preventDefault();});
    function locate(target,action,draft){
      const old=sheet.querySelector('[data-review-target]');if(old)old.removeAttribute('data-review-target');
      const anchor=target?.closest('[data-source-start]');
      const range=!anchor&&!action?htmlRange(target,draft):null;
      const line=anchor?Number(anchor.dataset.sourceStart):range?draft.source.slice(0,range.start).split('\n').length-1:null;
      const jump=action||(Number.isInteger(line)?'source':'');
      selection={jump,line,range};
      edit.hidden=!!trialAction||!jump;
      edit.textContent=({title:'填写标题',author:'填写署名',affiliation:'填写单位',materials:'核对素材'})[jump]||'回到原稿';
      if(!target){
        if(!trialAction && jump)edit.click();
        return;
      }
      if(compact.matches)switchView('read');
      target.setAttribute('data-review-target','');
      canvas.scrollTop+=target.getBoundingClientRect().top-canvas.getBoundingClientRect().top-35;
      canvas.focus({preventScroll:true});
      note.textContent=line!==null?'对应原稿第 '+(line+1)+' 行。':help;
    }
    function showInspection(draft){
      const report=inspect(article,draft);
      const {heads,images,math,tables}=report;
      const stats=$('#sub-proof-stats');stats.replaceChildren();
      for(const [count,label] of [[heads.length,'标题'],[images,'插图'],[math,'公式'],[tables,'表格']]){
        const group=make('div','');group.append(make('strong',count),make('span',label));stats.append(group);
      }
      issues.replaceChildren();toc.replaceChildren();
      $('#sub-proof-n').textContent=report.issues.length;
      $('#sub-proof-h').textContent=heads.length;
      $('#sub-proof-note').textContent=report.issues.length?'以下项目请人工核对，不影响继续编辑。':'未发现常见的漏填项。请另行核对数据、文献和图片来源。';
      for(const item of report.issues){
        const active=!!item.target || (!trialAction&&!!item.action);
        const line=make(active?'button':'div','','sub-proof-issue');
        line.append(make('strong',item.title),make('span',item.description));
        if(active){line.type='button';line.addEventListener('click',()=>locate(item.target,item.action,draft));}
        issues.append(line);
      }
      if(!heads.length)toc.append(make('p','使用 H1、H2 或 H3 后，可在这里跳转到对应段落。','sub-help'));
      for(const [i,head] of heads.entries()){
        const btn=make('button',readable(head.textContent)||'未命名标题 '+(i+1));btn.type='button';btn.dataset.level=head.tagName[1];
        btn.addEventListener('click',()=>locate(head,'',draft));toc.append(btn);
      }
    }
    async function open(id,handler,from){
      const serial=++ticket,draft=api.snapshot();
      backTo=from||opener;trialAction=handler;selection=null;
      const active=id||draft.theme;
      $('#sub-proof-title').textContent=id?'模板试排':'手机预览';
      const item=[...$('#sub-theme').options].find(t=>t.value===active);
      $('#sub-proof-theme').textContent=item?.text||'';
      note.textContent=id?'只预览，应用后才会更改排版。':help;
      apply.hidden=!id;edit.hidden=true;apply.disabled=true;
      $('#sub-proof-stats').replaceChildren();issues.replaceChildren();toc.replaceChildren();
      for(const label of ['#sub-proof-note','#sub-proof-n','#sub-proof-h'])$(label).textContent='';
      Object.assign(sheet.style,SubmissionRender.paperPaint(draft.headingStyles,active));
      sheet.replaceChildren(make('p','正在排版…','sub-help'));
      dialog.showModal();observer.observe(canvas);switchView('read');
      let draftArticle=api.article();
      if(id&&(!draftArticle||id!==draft.theme)){
        const result=await SubmissionRender.render({...draft,theme:id,resolveImage:api.resolveImage});
        draftArticle=result.element;
      }else if(draftArticle){
        // The live two-column layout may add visual offsets to align Markdown.
        // The independent proof must never inherit those offsets.
        draftArticle=draftArticle.cloneNode(true);
      }
      if(serial!==ticket||!dialog.open)return;
      article=draftArticle;
      if(article){
        for(const n of article.querySelectorAll('[style*="--sub-align-offset"]'))n.style.removeProperty('--sub-align-offset');
        sheet.replaceChildren(article);
        const refresh=()=>{
          if(serial!==ticket||!dialog.open||inspectionFrame)return;
          inspectionFrame=requestAnimationFrame(()=>{
            inspectionFrame=0;
            if(serial===ticket&&dialog.open)showInspection(draft);
          });
        };
        for(const img of article.querySelectorAll('img'))if(!img.complete)img.addEventListener('error',refresh,{once:true});
      }else sheet.replaceChildren(make('p','输入正文后，在这里查看手机排版。','sub-help'));
      canvas.scrollTop=0;
      showInspection(draft);apply.disabled=false;
    }
    function launch(...args){
      const pending=open(...args),key=ticket;
      pending.catch(e=>{
        if(key!==ticket)return;
        if(dialog.open){sheet.replaceChildren(make('p','校样生成失败，请关闭后重试。'));note.textContent=e.message;}
        else api.report(e);
      });
    }
    apply.addEventListener('click',()=>{
      const commit=trialAction;
      if(!commit||apply.disabled)return;
      dialog.close();commit();
    });
    edit.addEventListener('click',()=>{
      if(!selection||trialAction)return;
      const {jump,line,range}=selection;backTo=null;dialog.close();
      api.visit(jump,line,range);
    });
    opener.addEventListener('click',()=>launch());
    dialog.addEventListener('close',()=>{
      if(dialog.open)return;
      ticket++;observer.disconnect();article=null;selection=trialAction=null;
      cancelAnimationFrame(inspectionFrame);inspectionFrame=0;
      sheet.replaceChildren();issues.replaceChildren();toc.replaceChildren();
      if(backTo?.isConnected && !backTo.closest('dialog:not([open])'))backTo.focus({preventScroll:true});
    });
    return {trial:launch,invalidate:()=>{if(dialog.open){ticket++;dialog.close();}}};
  }
  window.SubmissionReview={init};
})();

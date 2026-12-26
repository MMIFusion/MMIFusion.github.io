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

  function init(studio,api){
    const $=s=>studio.querySelector(s);
    const dialog=$('#sub-proof'),sheet=$('#sub-proof-sheet'),canvas=dialog.querySelector('.sub-proof-canvas');
    const issues=$('#sub-proof-issues'),toc=$('#sub-proof-toc'),note=$('#sub-proof-info'),apply=$('#sub-proof-apply');
    const edit=$('#sub-proof-edit'),opener=$('#sub-proof-open');
    const ai=$('#sub-proof-ai'),status=$('#sub-proof-ai-status'),detector=$('#sub-proof-ai-link');
    const devices=[...dialog.querySelectorAll('[data-preview-width]')];
    const tabs=[...dialog.querySelectorAll('[data-review]')];
    const compact=matchMedia('(max-width:720px)');
    let ticket=0,backTo=opener,width=375,trialAction,article,selection,inspectionFrame;
    ai.addEventListener('click',async()=>{
      if(ai.disabled||!article||!dialog.open)return;
      const serial=ticket;
      ai.disabled=true;detector.hidden=true;status.textContent='正在复制纯文本…';
      try{
        // Use exactly the same plaintext conversion as the editor. Only open
        // the fixed public URL after a successful write, never the manuscript.
        const result=await api.exportTools().run('text',{...api.snapshot(),element:article});
        if(serial!==ticket||!dialog.open)return;
        detector.href=$('.sub-ai-link').href;detector.hidden=false;
        if(result.manual){
          status.textContent='请先手动复制全文，再点下方链接打开检测页。';
        }else{
          status.textContent='已复制纯文本。若新标签页未打开，请点下方链接。';
          detector.click();
        }
      }catch(e){
        if(serial===ticket&&dialog.open)status.textContent=e.message||'复制失败，请稍后重试。';
      }finally{
        if(serial===ticket&&dialog.open)ai.disabled=false;
      }
    });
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
      ai.disabled=true;detector.hidden=true;detector.removeAttribute('href');status.textContent='';
      $('#sub-proof-stats').replaceChildren();issues.replaceChildren();toc.replaceChildren();
      for(const label of ['#sub-proof-note','#sub-proof-n','#sub-proof-h'])$(label).textContent='';
      Object.assign(sheet.style,SubmissionRender.paperPaint(draft.headingStyles,active));
      sheet.replaceChildren(make('p','正在排版…','sub-help'));
      dialog.showModal();observer.observe(canvas);switchView('read');
      let draftArticle=api.article();
      if((id&&id!==draft.theme)||(!draftArticle&&(draft.source.trim()||draft.title.trim()||draft.generatedHtml))){
        // 刚改完模块时，主预览可能仍在排版。没有试排其他模板也要显式沿用当前模板。
        const result=await SubmissionRender.render({...draft,theme:active,resolveImage:api.resolveImage});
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
      ai.disabled=!article||!draft.source.trim();
      if(ai.disabled)status.textContent='请先输入稿件正文。';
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
      const settings=backTo?.closest('#sub-gallery[open]');
      const {jump,line,range}=selection;backTo=null;dialog.close();
      settings?.close();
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

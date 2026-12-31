/* Local exports for the MMIFusion manuscript editor. ZIP support loads on first use. */
(() => {
  'use strict';
  if (!window.SubmissionRender) return;
  const vendor = new URL('submission-export-vendor/jszip-3.10.1.min.js', document.currentScript.src);
  const MiB = 1024 * 1024;
  const limits = { zip: 64*MiB, expanded: 128*MiB, file: 16*MiB, source: 4*MiB, count: 512 };
  const mimeExt = { 'image/png':'png', 'image/jpeg':'jpg', 'image/gif':'gif', 'image/webp':'webp', 'image/avif':'avif', 'image/bmp':'bmp' };
  const printStyles = `
    *{box-sizing:border-box}html,body{margin:0;background:#fff;color:#18212c;color-scheme:light}
    body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",Arial,sans-serif}
    main{width:100%;max-width:720px;margin:auto;padding:28px clamp(12px,4vw,30px);overflow-wrap:anywhere}
    main article,main section,main figure,main pre{min-width:0;max-width:100%;box-sizing:border-box}
    main img,main svg{max-width:100%;height:auto}main img{object-fit:contain}main figure{margin-inline:0}
    main table{width:100%;max-width:100%;border-collapse:collapse;table-layout:fixed}
    main th,main td,main pre,main code{overflow-wrap:anywhere;word-break:break-word}
    .print-controls{position:sticky;top:0;z-index:1;display:flex;align-items:center;flex-wrap:wrap;gap:8px 14px;
      padding:12px max(14px,calc((100% - 690px)/2));border-bottom:1px solid #dadde8;background:#f8f9fc}
    .print-controls output{flex:1 1 220px;font-size:14px;line-height:1.55;color:#4a5266}
    .print-controls button{min-height:40px;padding:7px 13px;font-weight:600;font-size:14px;line-height:1.3;font-family:inherit;border:1px solid #cdd2df;
      background:white;color:#263140;border-radius:8px;cursor:pointer}
    .print-controls button[data-print]{background:#35528a;border-color:#35528a;color:#fff}
    .print-controls button:disabled{opacity:.54;cursor:wait}
    @page{size:auto;margin:0}
    @media print{
      html,body,main{width:100%!important;min-width:0!important;max-width:none!important;height:auto!important;padding:0!important;margin:0!important}
      /* The print dialog can override @page margins. A table's header and
         footer reserve physical space on each sheet, including continuation
         pages of the same article. The screen preview keeps its normal flow. */
      main{display:table;table-layout:fixed;border-spacing:0;padding-inline:18mm!important}
      main::before,main::after{content:"";break-inside:avoid}
      main::before{display:table-header-group;height:19mm}
      main::after{display:table-footer-group;height:20mm}
      .print-controls{display:none!important}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
      main article,main section,main figure,main pre,main blockquote{min-width:0!important;max-width:100%!important;
        overflow:visible!important}
      main article{display:table-cell;width:100%!important;margin:0!important;vertical-align:top}
      main p,main li,main td,main th{overflow-wrap:anywhere!important;min-width:0!important;max-width:100%!important}
      main h1,main h2,main h3,main h4,main h5,main h6{break-after:avoid-page}
      main figure,main tr,main img,main svg{break-inside:avoid-page}
      main img,main svg{max-width:100%!important;max-height:min(235mm,calc(100vh - 42mm))!important;height:auto!important;object-fit:contain}
      main pre,main code{white-space:pre-wrap!important;word-break:break-word!important;overflow-wrap:anywhere!important}
      main pre,main blockquote,main table,main tbody{break-inside:auto}main p{orphans:2;widows:2}
      main [data-keep-next]{break-after:avoid-page}main [data-keep-next]+*{break-before:avoid-page}
      main [data-keep-block],main p[data-keep-next],main [data-keep-next]+p{break-inside:avoid-page}
      main table{width:100%!important;max-width:100%!important;table-layout:fixed!important}
      main th,main td{white-space:normal!important;word-break:break-word!important}
      main thead{display:table-header-group}main tfoot{display:table-footer-group}
    }
  `;
  let zipLoader;
  function getZip() {
    if (window.JSZip) return Promise.resolve(window.JSZip);
    if (!zipLoader) zipLoader = new Promise((resolve,reject) => {
      const script=document.createElement('script'); script.src=vendor.href;
      const fail=()=>{clearTimeout(timer);script.remove();reject(Error('投稿包组件暂时无法加载，请检查网络后重试。'));};
      const timer=setTimeout(fail,20000);
      script.onload=()=>{clearTimeout(timer);if(window.JSZip)resolve(window.JSZip);else fail();};
      script.onerror=fail;
      document.head.appendChild(script);
    }).catch(error=>{zipLoader=null;throw error;});
    return zipLoader;
  }
  const bylineText = value => typeof value==='string'?value.trim():'';
  const filenamePart = text => text.normalize('NFC').replace(/\s+/gu,' ')
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]+/gu,'-');
  function submissionName(draft,when) {
    const author=bylineText(draft.author),affiliation=bylineText(draft.affiliation);
    if(!author || !affiliation)throw Error('请填写署名和单位后再导出稿件。');
    const date=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Shanghai',calendar:'gregory',numberingSystem:'latn',
      year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(when);
    const {year,month,day}=Object.fromEntries(date.map(part=>[part.type,part.value]));
    const encoder=new TextEncoder();
    const authorBytes=encoder.encode(filenamePart(author)),unitBytes=encoder.encode(filenamePart(affiliation));
    // Leave room for the date, suffix and extension on 255-byte filesystems.
    // Short names give their unused byte budget to the other field.
    const budget=224,authorLimit=Math.min(authorBytes.length,Math.max(budget/2,budget-unitBytes.length));
    const fit=(bytes,limit)=>new TextDecoder().decode(bytes.subarray(0,limit),{stream:true}).trimEnd();
    return year+month+day+'-'+fit(authorBytes,authorLimit)+'-'+fit(unitBytes,budget-authorLimit)+'-投稿包';
  }
  const safePath = path => typeof path==='string' && path.length<=320 && !/[\\:\u0000-\u001f]/.test(path) && path.split('/').every(p=>p && p!=='.' && p!=='..');
  const escapeHtml = text => String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const unique = values => [...new Set(values)];
  function webUrl(value) {
    try { const u=new URL(value); return /^https?:$/.test(u.protocol) && !u.username && !u.password ? u : null; } catch { return null; }
  }
  const wechatUrl=window.SubmissionRender.wechatImageUrl;
  const portableAlias=value=>typeof value==='string' && !/^(blob:|data:)/i.test(value) &&
    (value.length<=320 || (value.length<=8192 && Boolean(wechatUrl(value))));
  function validOriginal(row) {
    if (!(row.blob instanceof Blob) || !mimeExt[row.blob.type] || row.blob.size>limits.file) throw Error('有附件无法导出，请检查图片格式和大小。');
    if (!row.id || typeof row.id!=='string' || row.id.length>180) throw Error('图片标识无效，请重新添加这张图。');
  }
  // Compare only equal-size uploads of the same format. A repeated file
  // keeps its own editor identity and caption but shares one ZIP entry.
  async function identicalUpload(blob,manifest,files) {
    let bytes;
    for(const row of manifest.assets) {
      if(row.sharedWith || row.size!==blob.size || row.mime!==blob.type)continue;
      const candidate=files.get(row.path);
      if(candidate===blob)return row;
      bytes??=new Uint8Array(await blob.arrayBuffer());
      const other=new Uint8Array(await candidate.arrayBuffer());
      let i=0;
      while(i<bytes.length && other[i]===bytes[i])i++;
      if(i===bytes.length)return row;
    }
    return null;
  }
  function dataUrl(blob) {
    return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('读取图片失败。'));r.readAsDataURL(blob);});
  }
  function imgBlobType(bytes) {
    const text = (a,b)=>String.fromCharCode(...bytes.slice(a,b));
    if (bytes[0]===137 && text(1,4)==='PNG') return 'image/png';
    if (bytes[0]===255 && bytes[1]===216 && bytes[2]===255) return 'image/jpeg';
    if (text(0,4)==='GIF8') return 'image/gif';
    if (text(0,4)==='RIFF' && text(8,12)==='WEBP') return 'image/webp';
    if (text(0,2)==='BM') return 'image/bmp';
    if (text(4,8)==='ftyp' && /avif|avis/.test(text(8,36))) return 'image/avif';
    return '';
  }
  async function readImage(url) {
    const local=url.startsWith('blob:') || /^data:image\/(?:png|jpeg|gif|webp|avif|bmp);base64,/i.test(url);
    if (!local && !webUrl(url)) throw Error('没有可读取的图片地址');
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),8000);
    try {
      const response=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if (!response.ok || Number(response.headers.get('content-length'))>limits.file) throw Error('无法读取原图');
      const reader=response.body?.getReader(), chunks=[];
      let size=0;
      if (reader) {
        while (true) {
          const {done,value}=await reader.read(); if (done) break;
          size+=value.length;
          if (size>limits.file) {controller.abort();throw Error('原图超过 16 MiB');}
          chunks.push(value);
        }
      } else {
        const data=await response.blob();
        if (data.size>limits.file) throw Error('原图超过 16 MiB');chunks.push(data);
      }
      const body=new Blob(chunks), type=imgBlobType(new Uint8Array(await body.slice(0,36).arrayBuffer()));
      if (!type) throw Error('图片格式不受支持');
      return new Blob([body],{type});
    } finally { clearTimeout(timer); }
  }
  function download(blob,name) {
    const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  function pageHtml(element,title,draft) {
    const paint=window.SubmissionRender.paperPaint(draft.headingStyles,draft.theme);
    // Paint the document canvas once. Its background covers the full paper on
    // every printed sheet, including margins outside the manuscript column.
    const paperCSS='html{background-color:'+paint.backgroundColor+';background-image:'+paint.backgroundImage+
      ';background-size:'+paint.backgroundSize+';background-repeat:'+paint.backgroundRepeat+';-webkit-print-color-adjust:exact;print-color-adjust:exact}body{background:transparent}main>article{background:transparent!important}';
    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="script-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'; frame-src \'none\'"><meta name="referrer" content="no-referrer"><title>'+escapeHtml(title)+'</title><style>'+printStyles+paperCSS+'</style></head><body><main>'+element.outerHTML+'</main></body></html>';
  }
  function clean(element,keepSections=false) {
    const metadata=new Set(['data-submission-layout','data-submission-body','data-submission-meta','data-submission-auto','data-submission-soft','data-tex','data-display','data-mathml',
      'data-heading-number','data-heading-badge','data-heading-layout','data-code-language','data-source-has-title','data-submission-equation','data-submission-part',
      'data-column-align','data-keep-next','data-keep-block']);
    for (const node of [element,...element.querySelectorAll('*')]) {
      node.style?.removeProperty('--sub-align-offset');
      if(!keepSections && !node.hasAttribute?.('data-submission-font') && node.namespaceURI!=='http://www.w3.org/2000/svg') node.style?.removeProperty('font-family');
      for (const attr of [...node.attributes]) {
        if (attr.name==='data-formula' || attr.name==='data-w') continue;
        if (attr.name.startsWith('data-') && !(keepSections && metadata.has(attr.name)) ||
            ['id','class','contenteditable','tabindex','loading','srcset','sizes','crossorigin'].includes(attr.name)) {
          node.removeAttribute(attr.name);
        }
      }
    }
    return element;
  }
  function sourceMarkdown(draft,article) {
    if (draft.mode==='markdown' && !article.querySelector('img:not([data-tex]),[data-heading-number],[data-source-has-title="renamed"],[style*="url("]')) {
      if(article.querySelector('[data-source-has-title]'))return draft.source;
      const header=article.querySelector('[data-submission-meta]');
      const prefix=header && window.SubmissionRender.toMarkdown(header).trim();
      return (prefix?prefix+'\n\n':'')+draft.source;
    }
    // toMarkdown normally omits generated labels when switching editor modes.
    // Include them in the reader's copy without rewriting the editor source.
    return window.SubmissionRender.toMarkdown(article,{includeHeadingNumbers:true});
  }
  function newManifest(draft) {
    return {format:'mmifusion-submission',version:1,createdAt:new Date().toISOString(),title:draft.title||'',
      author:bylineText(draft.author),affiliation:bylineText(draft.affiliation),
      theme:draft.theme,headingStyles:window.SubmissionRender.normalizeHeadingStyles(draft.headingStyles),mode:draft.mode,
      meta:draft.meta||{},imageUrls:{},assets:[],illustrations:[],missing:[]};
  }
  // WeChat drafts use an editable paragraph per bibliographic field. A single
  // justified paragraph with soft breaks leaves the receiving editor to split
  // it, including any spaces or indentation carried by its inline children.
  const {fieldLabel,fieldPrefix}=window.SubmissionRender;
  function trimFieldStart(row) {
    const walker=row.ownerDocument.createTreeWalker(row,NodeFilter.SHOW_TEXT);
    for(let text=walker.nextNode();text;text=walker.nextNode()){
      const first=text.data.search(/[^\s\u200b\u2060\ufeff]/u);
      if(first<0)continue;
      const prefix=row.ownerDocument.createRange();
      prefix.setStart(row,0);prefix.setEnd(text,first);
      if(!prefix.cloneContents().querySelector('img,svg,br'))prefix.deleteContents();
      return text;
    }
  }
  function alignFieldStart(row) {
    const first=trimFieldStart(row);
    for(let label=first?.parentElement;label && label!==row;label=label.parentElement){
      label.style.marginLeft='0';label.style.paddingLeft='0';label.style.textIndent='0';
      if(label.style.display==='block')label.style.display='inline';
    }
    row.style.display='block';row.style.textAlign='left';row.style.textIndent='0';
    row.style.marginLeft='0';row.style.paddingLeft='0';
  }
  // 有些 HTML 模板用无标记列表排论文信息。微信粘贴时会单独解析列表项，
  // 使首个加粗节点和后面的冒号分段。只在复制副本中将这些行还原成普通段落。
  function unwrapPaperLists(body) {
    const doc=body.ownerDocument;
    for(const list of window.SubmissionRender.paperFieldLists(body)){
      const group=doc.createElement('section');
      group.style.cssText=list.style.cssText;
      group.style.removeProperty('list-style-type');
      for(const item of list.children){
        const row=doc.createElement('p');
        row.style.cssText=item.style.cssText;
        row.style.removeProperty('list-style-type');
        const content=doc.createElement('span');
        content.append(...item.childNodes);
        row.append(content);
        alignFieldStart(row);
        group.append(row);
      }
      list.replaceWith(group);
    }
  }
  function wechatFieldParagraphs(article) {
    const body=article.querySelector('[data-submission-body]');
    if(!body)return;
    const doc=article.ownerDocument;
    for(const block of body.querySelectorAll('p,section,div')){
      if(block.closest('pre,code,table,figure,ul,ol,blockquote') ||
        block.querySelector('p,section,div,article,blockquote,h1,h2,h3,h4,pre,ul,ol,table,figure') ||
        !fieldLabel.test(block.textContent))continue;
      // Keep markup in values (links, colors, equations, etc.), even when a
      // styled span encloses several lines. Range clones reopen that span.
      const remaining=block.cloneNode(true),range=doc.createRange(),lines=[];
      for(const br of remaining.querySelectorAll('br')){
        range.setStart(remaining,0);range.setEndBefore(br);
        lines.push(range.extractContents());br.remove();
      }
      range.selectNodeContents(remaining);lines.push(range.extractContents());
      const labels=lines.map(line=>line.textContent.match(fieldPrefix)?.[0]);
      if(!labels.some(Boolean))continue;
      const output=doc.createDocumentFragment();
      let prose;
      for(let i=0;i<lines.length;i++){
        const line=lines[i], label=labels[i];
        if(!label && prose){prose.append(doc.createElement('br'),line);continue;}
        const row=doc.createElement('p');
        row.style.cssText=block.style.cssText;
        if(block.hasAttribute('data-submission-font'))row.dataset.submissionFont='';
        output.append(row);
        if(label){
          prose=null;
          // Most bibliographic values belong beside their labels. Code and
          // download addresses have their own flush-left line in the preview.
          if(!line.textContent.slice(label.length).trim() && !line.querySelector('img,svg') &&
            lines[i+1]?.textContent.trim() && !labels[i+1]){
            const value=lines[++i];
            if(window.SubmissionRender.isResourceLinkLabel(label)){
              const address=row.cloneNode(false);output.append(address);
              address.append(value);alignFieldStart(address);
            }else{trimFieldStart(value);line.append(value);}
          }
          row.append(line);alignFieldStart(row);
        }else{row.append(line);prose=row;}
      }
      const style=block.style;
      if(output.childElementCount>1 && (style.backgroundImage && style.backgroundImage!=='none' ||
        style.backgroundColor && style.backgroundColor!=='transparent' ||
        ['Top','Right','Bottom','Left'].some(side=>!['','none','hidden'].includes(style['border'+side+'Style'])))){
        // 整组共用的底色和边框只绘制一次，避免每拆一行就多出两道边和一段留白。
        const group=doc.createElement('section');
        group.style.cssText=style.cssText;
        if(block.hasAttribute('data-submission-font'))group.dataset.submissionFont='';
        for(const row of output.children){
          const aligned=row.style.textAlign==='left';
          row.style.cssText='margin:0;padding:0;line-height:inherit;'+(aligned?'text-align:left;text-indent:0;':'');
        }
        group.append(output);block.replaceWith(group);
        continue;
      }
      for(const row of output.children){
        // 拆分同一段中的信息行时，只在整组首尾保留原有段落留白。
        if(row!==output.firstElementChild){row.style.marginTop='0';row.style.paddingTop='0';}
        if(row!==output.lastElementChild){row.style.marginBottom='0';row.style.paddingBottom='0';}
      }
      block.replaceWith(output);
    }
    unwrapPaperLists(body);
  }
  // “汐萌·蓝”的标题和荧光笔触只需一条色带。按原方向和色标绘制，文字不进图片。
  function gradientStrip(image) {
    const match=image.length<=1024 && image.match(/^linear-gradient\((.*)\)$/);
    if(!match)return;
    // CSSOM 已将十六进制颜色转成 rgb/rgba，不在函数内部的逗号处分割。
    const stops=match[1].split(/,(?![^()]*\))/).map(part=>part.trim());
    const directions={'to top':0,'0deg':0,'to right':90,'90deg':90,'to bottom':180,'180deg':180,'to left':270,'270deg':270};
    const angle=Object.hasOwn(directions,stops[0])?directions[stops.shift()]:180;
    const horizontal=angle===90 || angle===270;
    const even=stops.every(stop=>!stop.endsWith('%'));
    const canvas=document.createElement('canvas');
    canvas.width=horizontal?128:1;canvas.height=horizontal?1:128;
    const ctx=canvas.getContext?.('2d');
    if(!ctx)return;
    const gradient=ctx.createLinearGradient(angle===270?128:0,angle===0?128:0,angle===90?128:0,angle===180?128:0);
    for(const [i,stop] of stops.entries()){
      const part=stop.match(/^([a-z]+|rgba?\([^()]*\))(?:\s+(\d+(?:\.\d+)?)%)?$/i);
      // 导入稿里的复杂渐变保留原样，不猜测未指定的中间色标或像素位置。
      if(!part || part[1].toLowerCase()==='currentcolor' || (!even && part[2]===undefined && i!==0 && i!==stops.length-1))return;
      const offset=part[2]===undefined?i/(stops.length-1):Number(part[2])/100;
      if(offset>1)return;
      try{gradient.addColorStop(offset,part[1]);}catch{return;}
    }
    ctx.fillStyle=gradient;ctx.fillRect(0,0,canvas.width,canvas.height);
    return window.SubmissionRender.backgroundUrl(canvas.toDataURL('image/png'));
  }
  function wechatTextBackgrounds(article) {
    const strips=new Map();
    for(const node of article.querySelectorAll('[style*="linear-gradient("]')){
      const css=node.style,image=css.backgroundImage;
      // 规范 4.1.3 允许无文字的装饰渐变。保留原有分割线和纯背景。
      if(!node.textContent.trim() || !image.startsWith('linear-gradient('))continue;
      if(!strips.has(image))strips.set(image,gradientStrip(image));
      const strip=strips.get(image);
      if(!strip)continue;
      css.backgroundImage=strip;
      if(!css.backgroundSize || css.backgroundSize==='auto')css.backgroundSize='100% 100%';
    }
  }
  async function prepare(draft,kind) {
    const inert=document.implementation.createHTMLDocument(''), article=inert.importNode(draft.element,true);
    const manifest=newManifest(draft), files=new Map(),lookup=new Map(),derived=new Map(),warnings=[];
    const copying=kind==='copy', printing=kind==='pdf',archive=!copying&&!printing;
    if(copying)wechatFieldParagraphs(article);
    const picked=draft.assets||[],mapped=draft.imageUrls||{};
    // PDF uses the preview's vector equations directly. Clipboard and
    // archives have different requirements for mapped or offline images.
    if (!printing && window.SubmissionRender.prepareFormulas) {
      await window.SubmissionRender.prepareFormulas(article,{format:copying?'wechat':'png',imageUrls:mapped});
    }
    for (const [key,url] of Object.entries(mapped)) if (key.length<=16000 && wechatUrl(url)) manifest.imageUrls[key]=wechatUrl(url);
    for (const [index,asset] of picked.entries()) {
      validOriginal(asset);
      const shared=archive && await identicalUpload(asset.blob,manifest,files);
      const name='media/upload-'+String(index+1).padStart(3,'0')+'.'+mimeExt[asset.blob.type];
      const path=shared?.path||name;
      const editorPath=safePath(asset.path)&&asset.path.startsWith('media/')?asset.path:name;
      if(!shared)files.set(path,asset.blob);
      const paths=[editorPath,asset.path,asset.sourcePath].filter(v=>typeof v==='string' && v);
      const aliases=unique([...paths,...paths.map(p=>encodeURI(p)),asset.src,asset.id,...(asset.aliases||[])].filter(Boolean));
      const row={id:asset.id,name:String(asset.name||asset.id),path,mime:asset.blob.type,size:asset.blob.size,
        editorPath:editorPath===path?undefined:editorPath,sharedWith:shared?.id,
        aliases:aliases.filter(portableAlias),
        wechatUrl:wechatUrl(asset.wechatUrl)||''};
      manifest.assets.push(row);
      for (const k of aliases) lookup.set(k,{row,blob:asset.blob});
    }
    let embedded=0,externalLinks=0,formulaCount=0,imageCount=0,expandedSize=[...files.values()].reduce((sum,b)=>sum+b.size,0);
    const images=[...article.querySelectorAll('img')], backgrounds=new Map(), sourceCache=new Map(), dataCache=new Map();
    // Decoration images use the same cache, WeChat URL and offline-file rules
    // as illustrations, without inserting an extra element into the layout.
    for(const node of article.querySelectorAll('[style*="url("]')){
      const src=window.SubmissionRender.singleBackgroundUrl(node.style);
      if(!src)continue;
      const image=inert.createElement('img');image.setAttribute('src',src);image.alt='排版背景';
      images.push(image);backgrounds.set(image,node);
    }
    let inlineSize=0;
    const inline=blob=>{
      // The final HTML repeats a data URL for every occurrence, even when its
      // binary and encoding are cached. Bound that actual output before encoding.
      inlineSize+=('data:'+blob.type+';base64,').length+4*Math.ceil(blob.size/3);
      if(inlineSize>limits.expanded)throw Error('图文内嵌图片超过 128 MiB，请缩小图片、减少重复插图或下载投稿包。');
      if (!dataCache.has(blob)) dataCache.set(blob,dataUrl(blob));
      return dataCache.get(blob);
    };
    async function resolve(img) {
      const src=img.getAttribute('src')||'', key=img.dataset.assetId||'', tex=img.dataset.tex;
      const asset=lookup.get(key)||lookup.get(src)||lookup.get(img.dataset.source||'');
      const fromMap=[key,src,tex].filter(Boolean).map(k=>wechatUrl(mapped[k])).find(Boolean);
      const wx=fromMap||asset?.row.wechatUrl||wechatUrl(src);
      let url=src;
      if (/^(?!\/\/)[^:]+$/.test(src) && src) url=new URL(src,document.baseURI).href;
      const original=webUrl(url)?.href||'';
      if (copying && wx) {img.setAttribute('src',wx);return;}
      const reference=img.alt || (tex!==undefined ? '公式' : '插图');
      let blob;
      try {
        if (asset) blob=asset.blob;
        else {
          if (!sourceCache.has(src)) sourceCache.set(src,readImage(url));
          blob=await sourceCache.get(src);
        }
      } catch {
        // A print view can run in an isolated, initially blank window. Embed
        // readable images first so a second network request cannot lose them.
        // An image host blocking CORS may still allow ordinary <img> display.
        if ((printing || copying) && original && !asset) {
          if (copying) externalLinks++;
          img.setAttribute('src',original);return;
        }
        const label=reference.slice(0,80), warning=(original?'无法打包外链图片':'无法读取图片')+'「'+label+'」';
        warnings.push(warning);manifest.missing.push({label,source:original||src.slice(0,180),wechat:Boolean(wechatUrl(original))});
        if (original) {
          // A public image may display in the editor even if CORS prevents embedding its bytes.
          img.setAttribute('src',original);img.setAttribute('alt',label+'（外链图片，离线时需补入）');
          return;
        }
        const span=inert.createElement('span');
        span.textContent='〔'+label+' · 需补图〕';
        img.removeAttribute('src');img.replaceWith(span);return;
      }
      if (copying) {img.setAttribute('src',await inline(blob));embedded++;return;}
      if (!archive) {img.setAttribute('src',await inline(blob));return;}
      let path=asset?.row.path||derived.get(src);
      if (!path) {
        const isFormula=tex!==undefined || img.hasAttribute('data-display');
        const index=isFormula?++formulaCount:++imageCount;
        path=(isFormula?'formulas/formula-':'images/image-')+String(index).padStart(3,'0')+'.'+mimeExt[blob.type];
        expandedSize+=blob.size;
        if (expandedSize>limits.expanded) throw Error('稿件和图片超过投稿包容量，请先缩小图片。');
        derived.set(src,path);files.set(path,blob);manifest.illustrations.push({path,label:reference,source:original||undefined,mime:blob.type,size:blob.size,tex:tex||undefined});
      }
      img.setAttribute('src',path);
    }
    // Bound simultaneous external downloads while deduplicating repeated references.
    let next=0,stopped=false;
    const worker=async()=>{
      try{while(!stopped && next<images.length)await resolve(images[next++]);}
      catch(error){stopped=true;throw error;}
    };
    await Promise.all(Array.from({length:Math.min(4,images.length)},worker));
    for(const [image,node] of backgrounds){
      const src=image.getAttribute('src');
      node.style.backgroundImage=src?window.SubmissionRender.backgroundUrl(src):'none';
    }
    // 等用户素材处理完再转换复制副本，避免把装饰色带记成插图或写入投稿包。
    if(copying)wechatTextBackgrounds(article);
    if (embedded) warnings.push(embedded+' 处本地图片或公式已嵌入，请在公众号草稿中核对；若缺图，可单独粘贴或从投稿包补入。');
    if (externalLinks) warnings.push(externalLinks+' 处图片使用外部链接。请在微信草稿中核对显示，也可换成公众号素材链接后再复制。');
    for(const node of article.querySelectorAll('[data-missing-image],[data-invalid-formula]')) {
      const label=node.dataset.missingImage||node.dataset.invalidFormula||'未完成的图片或公式';
      const reason=node.dataset.invalidFormula!==undefined?'公式待修正':'图片待补充';
      warnings.push(reason+'「'+label.slice(0,64)+'」');
      manifest.missing.push({label,reason,source:''});
    }
    const markdown=archive?sourceMarkdown(draft,article):'';
    clean(article,!copying);
    if(archive)window.SubmissionRender.recordTemplateStyles(article);
    return {article,files,manifest,warnings:unique(warnings),markdown};
  }
  function selectContents(el) {
    const range=document.createRange();range.selectNodeContents(el);
    const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
  }
  // With no article, use a textarea and advertise only text/plain to the OS.
  function legacyCopy(article,plain) {
    const oldSelection=getSelection(), original=[];
    if (oldSelection) for (let i=0;i<oldSelection.rangeCount;i++) original.push(oldSelection.getRangeAt(i).cloneRange());
    const focus=document.activeElement, area=document.createElement(article?'div':'textarea');
    area.style.cssText='position:fixed;left:-10000px;top:0;background:white';area.setAttribute('aria-hidden','true');
    if(article)area.append(article.cloneNode(true));else{area.readOnly=true;area.value=plain;}
    // The rest of the document is inert while the phone proof is open.
    (focus?.closest('dialog[open]')||document.body).append(area);
    if(article)selectContents(area);else{area.focus({preventScroll:true});area.select();}
    const write=event=>{if(event.clipboardData){if(article)event.clipboardData.setData('text/html',article.outerHTML);event.clipboardData.setData('text/plain',plain);event.preventDefault();}};
    document.addEventListener('copy',write);
    try {return document.execCommand('copy');} catch {return false;}
    finally {document.removeEventListener('copy',write);area.remove();focus?.focus?.({preventScroll:true});
      if (oldSelection) {oldSelection.removeAllRanges();for (const range of original) oldSelection.addRange(range);}}
  }
  function manualCopy(article,plain) {
    const dlg=document.createElement('dialog');dlg.setAttribute('aria-label',article?'手动复制图文':'手动复制为纯文本');dlg.style.cssText='width:min(720px,92vw);max-height:84vh;padding:18px;border:1px solid #bbc1d0;border-radius:16px;margin:auto;background:#fff;color:#202434';
    const msg=document.createElement('p');msg.textContent='浏览器限制了自动复制。请点击「选中全文」，按 Ctrl+C 或 ⌘C；手机可长按选区复制。';
    const select=document.createElement('button');select.type='button';select.textContent='选中全文';
    const close=document.createElement('button');close.type='button';close.textContent='关闭';close.style.marginInlineStart='14px';
    const region=document.createElement(article?'div':'textarea');region.style.cssText='display:block;width:100%;max-height:52vh;overflow:auto;margin-top:16px';
    if(article)region.append(article);
    else{region.readOnly=true;region.value=plain;region.rows=12;region.setAttribute('aria-label','待复制的纯文本');}
    select.onclick=()=>{if(article)selectContents(region);else{region.focus();region.select();}};close.onclick=()=>dlg.close();
    dlg.append(msg,select,close,region);document.body.append(dlg);dlg.addEventListener('close',()=>dlg.remove(),{once:true});dlg.showModal();select.focus();
  }
  function createClip(draft) {
    const prepared=prepare(draft,'copy');
    const plain=prepared.then(p=>{
      const text=p.article.cloneNode(true);
      for(const formula of text.querySelectorAll('[data-formula]')) {
        const fence=formula.getAttribute('display')==='true'?'$$':'$';
        formula.replaceWith(fence+formula.getAttribute('data-formula')+fence);
      }
      for(const img of text.querySelectorAll('img')) img.replaceWith(img.alt?'['+img.alt+']':'');
      for(const br of text.querySelectorAll('br')) br.replaceWith('\n');
      for(const block of text.querySelectorAll('p,div,section,h1,h2,h3,h4,h5,h6,li,tr,pre,blockquote')) block.append('\n');
      return text.textContent.replace(/\n{3,}/g,'\n\n').trim();
    });
    let write;
    if (navigator.clipboard?.write && typeof ClipboardItem==='function') {
      try {
        // WebKit requires calling write in the original user gesture. The data
        // promises may then read files and rasterized equations asynchronously.
        const item=new ClipboardItem({
          'text/html':prepared.then(p=>new Blob([p.article.outerHTML],{type:'text/html'})),
          'text/plain':plain.then(value=>new Blob([value],{type:'text/plain'}))
        });
        write=navigator.clipboard.write([item]);
      } catch { /* Use the selection clipboard path below. */ }
    }
    return (async()=>{
      if (write) {
        try {await write;return {warnings:(await prepared).warnings};}
        catch { /* Older clipboard implementations can reject rich MIME writes. */ }
      }
      const [result,text]=await Promise.all([prepared,plain]);
      if (legacyCopy(result.article,text)) return {warnings:result.warnings};
      manualCopy(result.article,text);
      return {manual:true,warnings:['请在弹窗里选中正文并手动复制。',...result.warnings]};
    })();
  }
  async function copyText(text) {
    try {if (navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);return;}} catch { /* fallback */ }
    if (!legacyCopy(null,text)) throw Error('浏览器未允许复制，请长按或选中后复制。');
  }
  function mathText(node) {
    if(!node)return '';
    const items=Array.from(node.children,mathText),tag=node.localName;
    if(!items.length)return node.textContent.trim();
    if(tag==='mfrac')return '('+items[0]+')/('+items[1]+')';
    if(tag==='msup'||tag==='msub')return items[0]+(tag==='msup'?'^':'_')+'('+items[1]+')';
    if(tag==='msubsup')return items[0]+'_('+items[1]+')^('+items[2]+')';
    if(tag==='msqrt')return '√('+items.join('')+')';
    if(tag==='mroot')return 'root('+items[0]+', '+items[1]+')';
    return items.join(tag==='mtr'?', ':tag==='mtable'?'; ':'');
  }
  function manuscriptText(article) {
    // Let the browser preserve real paragraph/list/table boundaries and
    // preformatted whitespace. This mirror has no stylesheets, URLs or media.
    const host=document.createElement('div');host.inert=true;host.setAttribute('aria-hidden','true');
    host.style.cssText='position:fixed;left:-100000px;top:0;width:720px;pointer-events:none;contain:layout paint;';
    const blocks=new Set('article section div p h1 h2 h3 h4 h5 h6 blockquote ol ul li table caption thead tbody tfoot tr th td pre br figure figcaption dl dt dd'.split(' '));
    function append(parent,node,prefix=''){
      if(node.nodeType===Node.TEXT_NODE){parent.append(node.nodeValue);return;}
      if(node.nodeType!==Node.ELEMENT_NODE||node.hidden||node.style?.display==='none')return;
      const tex=node.getAttribute('data-formula')??node.getAttribute('data-tex'),mml=node.getAttribute('data-mathml');
      if(tex!==null||mml){
        parent.append(tex??mathText(new DOMParser().parseFromString(mml,'application/xml').documentElement));return;
      }
      if(node.matches('img,svg,hr,[data-heading-number],[data-missing-image],[aria-hidden="true"]'))return;
      const el=document.createElement(blocks.has(node.localName)?node.localName:'span');
      if(node.style.whiteSpace)el.style.whiteSpace=node.style.whiteSpace;
      if(node.style.display==='block')el.style.display='block';
      parent.append(el);
      if(prefix)el.append(prefix);
      let ordinal=node.start;
      if(node.reversed && !node.hasAttribute('start'))ordinal=node.children.length;
      for(const child of node.childNodes){
        if(node.localName==='ol' && child.localName==='li'){
          if(child.hasAttribute('value'))ordinal=child.value;
          append(el,child,ordinal+'. ');ordinal+=node.reversed?-1:1;
        }else append(el,child);
      }
    }
    const root=host.attachShadow({mode:'closed'}),text=document.createElement('div');
    root.append(text);append(text,article);document.body.append(host);
    try{return text.innerText.trim();}finally{host.remove();}
  }
  async function asPng(input) {
    input=await input;
    const blob=input instanceof Blob ? input : await readImage(input?.currentSrc||input?.src||String(input));
    if (blob.type==='image/png') return blob;
    const url=URL.createObjectURL(blob),img=new Image();
    try {
      img.src=url;await img.decode();
      if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth*img.naturalHeight>40000000) throw Error('图片尺寸过大，请用原图文件补入公众号。');
      const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
      c.getContext('2d').drawImage(img,0,0);
      return await new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(Error('图片转换失败。')),'image/png'));
    } finally {URL.revokeObjectURL(url);}
  }
  async function copyImage(input) {
    if (!navigator.clipboard?.write || typeof ClipboardItem!=='function') throw Error('当前浏览器不支持复制单图，请下载原图后在公众号素材库插入。');
    try {await navigator.clipboard.write([new ClipboardItem({'image/png':asPng(input)})]);}
    catch {throw Error('图片复制未成功，请下载原图后在公众号素材库插入。');}
    return {warnings:[]};
  }
  function printHost(name) {
    let popup;
    try {popup=window.open('','_blank');} catch { /* restricted browser, use the in-page view */ }
    if (popup) {
      popup.opener=null;
      return {view:popup,closed:()=>popup.closed,close:()=>popup.close(),print:()=>popup.print()};
    }
    // Some mobile browsers block new windows. Keep the isolated print document
    // accessible in the current tab without navigating away from the editor.
    const dialog=document.createElement('dialog'),frame=document.createElement('iframe');
    dialog.setAttribute('aria-label','稿件打印预览');
    dialog.style.cssText='position:fixed;inset:0;margin:auto;padding:0;border:0;border-radius:10px;width:min(960px,100%);max-width:100%;height:92%;max-height:100%;background:#fff;';
    frame.title='稿件打印预览';frame.style.cssText='display:block;border:0;width:100%;height:100%';
    dialog.append(frame);document.body.append(dialog);
    let previousTitle;
    function restoreTitle() {
      if(previousTitle!==undefined && document.title===name)document.title=previousTitle;
      previousTitle=undefined;
    }
    const close=()=>{
      restoreTitle();
      // Site notifications temporarily move their live region into the open dialog.
      const toast=dialog.querySelector('#toast');
      if(toast){toast.classList.remove('visible');document.body.append(toast);}
      dialog.remove();
    };
    dialog.addEventListener('close',close,{once:true});
    if(typeof dialog.showModal==='function') dialog.showModal();else dialog.setAttribute('open','');
    const view=frame.contentWindow;
    return {view,closed:()=>!dialog.isConnected,close,print(){
      // Chromium uses the top-level title as the filename when printing a frame.
      // Restore it after saving/cancelling, and also if the preview closes.
      if(previousTitle===undefined)previousTitle=document.title;
      document.title=name;
      view.addEventListener('afterprint',restoreTitle,{once:true});
      try {view.print();} catch(error){restoreTitle();throw error;}
    }};
  }
  function imageReady(img) {
    if (img.complete && img.naturalWidth>0) return Promise.resolve(true);
    return new Promise(resolve=>{
      const done=ok=>{clearTimeout(timeout);img.removeEventListener('load',loaded);img.removeEventListener('error',failed);resolve(ok);};
      const loaded=()=>done(img.naturalWidth>0),failed=()=>done(false);
      const timeout=setTimeout(failed,10000);
      img.addEventListener('load',loaded);img.addEventListener('error',failed);
      if(img.decode) img.decode().then(loaded,()=>{if(img.complete) done(img.naturalWidth>0);});
      else if(img.complete) loaded();
    });
  }
  async function printWindow(draft,name) {
    const host=printHost(name),view=host.view,doc=view.document;
    doc.open();doc.write(pageHtml({outerHTML:''},name,draft));doc.close();
    // Keyboard events inside the frame do not reach its outer dialog.
    if(view.frameElement)doc.addEventListener('keydown',event=>{
      if(event.key==='Escape' && !event.isComposing){event.preventDefault();host.close();}
    });
    const bar=doc.createElement('nav'),note=doc.createElement('output');
    bar.className='print-controls';bar.setAttribute('aria-label','打印设置');note.setAttribute('aria-live','polite');
    note.textContent='正在准备稿件与图片…';
    const button=(key,title)=>{
      const el=doc.createElement('button');el.type='button';el.setAttribute(key,'');el.textContent=title;return el;
    };
    const print=button('data-print','打印 / 保存为 PDF'),retry=button('data-retry-print','重新载入图片'),close=button('data-close-print','关闭预览');
    print.disabled=true;retry.hidden=true;close.onclick=host.close;
    bar.append(note,print,retry,close);doc.body.prepend(bar);
    const main=doc.querySelector('main');main.setAttribute('aria-busy','true');
    try {
      const out=await prepare(draft,'pdf');
      if(host.closed()) return {cancelled:true,warnings:[]};
      main.append(doc.importNode(out.article,true));
      const images=[...main.querySelectorAll('img')];
      let failures=[];
      async function checkImages() {
        print.disabled=true;retry.hidden=true;
        note.textContent='正在检查正文、图片与公式…';
        const results=await Promise.all(images.map(imageReady));
        if (doc.fonts) await doc.fonts.ready;
        if(host.closed()) return;
        failures=images.filter((_,index)=>!results[index]);
        // Flush layout before exposing print, including formulas and intrinsic image sizes.
        main.getBoundingClientRect();main.removeAttribute('aria-busy');
        if (failures.length) {
          note.textContent='有 '+failures.length+' 张图片未就绪：'+failures.slice(0,3).map(img=>img.alt||'未命名插图').join('、')+'。请重试或返回编辑补图。';
          retry.hidden=false;
        } else {
          print.disabled=false;
          note.textContent='预览已就绪。点击打印，在系统界面选择保存为 PDF。';
        }
      }
      retry.onclick=()=>{
        for(const img of failures){const src=img.src;img.removeAttribute('src');img.src=src;}
        checkImages();
      };
      print.onclick=()=>{
        if(print.disabled) return;
        try {view.focus();host.print();}
        catch {note.textContent='当前浏览器没有打开打印界面，请用系统浏览器打开投稿页后重试。';}
      };
      view.addEventListener('afterprint',()=>{note.textContent='系统打印界面已关闭。可以再次打印，或关闭预览返回稿件。';});
      await checkImages();
      if(host.closed()) return {cancelled:true,warnings:[]};
      if(failures.length) out.warnings.push(note.textContent);
      return {opened:true,warnings:out.warnings};
    } catch(error) {
      if(host.closed()) return {cancelled:true,warnings:[]};
      main.removeAttribute('aria-busy');note.textContent=error.message||'无法准备稿件，请关闭预览后重试。';
      throw error;
    }
  }
  function bundleNotes(manifest,files) {
    const lines=['多模态信息融合 · 完整投稿包',
      [manifest.author,manifest.affiliation].filter(Boolean).join(' · '),'',
      '继续编辑请在「我要投稿 → 打开稿件」中选择原 ZIP。交稿请直接发送这个 ZIP。',
      '查看文件请先完整解压，保持文件与素材目录的相对位置。','',
      'article.html   排版稿，用浏览器打开即可查看图文和公式。',
      'article.md     可编辑的 Markdown，数学公式保留 LaTeX 源码。'];
    const folders=[...files.keys()].map(path=>path.split('/')[0]);
    if(folders.includes('media'))lines.push('media/         上传原图。相同文件只保存一份，原文件名记录在清单中。');
    if(folders.includes('images'))lines.push('images/        已下载的插图和背景。');
    if(folders.includes('formulas'))lines.push('formulas/      排版稿使用的公式图片。');
    if([manifest.source,manifest.alternateSource].some(path=>path?.startsWith('editor/')))
      lines.push('editor/        用于恢复原始输入的文本，由投稿台读取。');
    lines.push('manifest.json  稿件信息、样式与素材清单，重新导入时需要。');
    if(manifest.missing.length) lines.push('','交稿前请核对以下图片或公式',...unique(manifest.missing.map(m=>[m.reason,m.label,m.source].filter(Boolean).join(' '))));
    return lines.join('\n');
  }
  async function run(kind,draft) {
    if (!draft?.element || typeof draft.source!=='string' || !['html','markdown'].includes(draft.mode)) throw Error('稿件还没有生成预览。');
    if (kind==='copy') return createClip(draft);
    if (kind==='text') {
      const plain=manuscriptText(draft.element);
      if(!plain)throw Error('稿件中还没有可复制的文字。');
      try{await copyText(plain);return {warnings:[]};}
      catch{manualCopy(null,plain);return {manual:true,warnings:[]};}
    }
    const transfer=kind==='bridge';if (transfer) kind='zip';
    if (!['zip','pdf'].includes(kind)) throw Error('未知的导出格式。');
    // The existing internal bridge transfers a blob and also accepts older drafts.
    const baseName=transfer && (!bylineText(draft.author)||!bylineText(draft.affiliation))
      ? (filenamePart(bylineText(draft.title)).replace(/^\.+|[. ]+$/g,'').slice(0,96)||'公众号投稿')+'-投稿包'
      : submissionName(draft,new Date());
    if (kind==='pdf') return printWindow(draft,baseName);
    // 自动转换的 HTML 可从原稿还原，无需再把整份公式 SVG 写入第二个编辑文件。
    // 手工输入或修改过的 HTML 始终保留原文。
    const generated=draft.mode==='html' && draft.generatedHtml===true && typeof draft.sources?.markdown==='string';
    if(generated)draft={...draft,mode:'markdown',source:draft.sources.markdown,sources:{}};
    const title=draft.title||'公众号投稿';
    const {article,files,manifest,warnings,markdown}=await prepare(draft,kind);
    if(generated)manifest.generatedHtml=true;
    const ZIP=await getZip(),zip=new ZIP(),items=[];
    const text=(path,value)=>{
      const file=new Blob([value],{type:'text/plain;charset=utf-8'});
      items.push([path,file,true]);
      return file.size;
    };
    manifest.bundle='full';
    text('article.html',pageHtml(article,title,draft));
    const markdownSize=text('article.md',markdown);
    // Reuse the portable Markdown when it is lossless. The title field can
    // add a heading to the reader's copy that must not reappear in the editor.
    function saveSource(mode,value) {
      if(mode==='markdown' && markdownSize<=limits.source) {
        if(markdown===value)return 'article.md';
        const extra=markdown.length-value.length;
        if(value && extra>0 && extra<=2048 && markdown.endsWith('\n\n'+value)) {
          manifest.markdownPrefix=markdown.slice(0,extra);
          return 'article.md';
        }
      }
      const path='editor/'+mode+'.txt';
      if(text(path,value)>limits.source)throw Error('原稿超过 4 MiB，请分稿后再导出。');
      return path;
    }
    manifest.source=saveSource(draft.mode,draft.source);
    const otherMode=draft.mode==='html'?'markdown':'html';
    if(typeof draft.sources?.[otherMode]==='string'){
      manifest.alternateSource=saveSource(otherMode,draft.sources[otherMode]);
    }
    const manifestFile=new Blob([JSON.stringify(manifest,null,2)],{type:'application/json;charset=utf-8'});
    if(manifestFile.size>MiB)throw Error('投稿包清单超过 1 MiB，请精简稿件信息或减少附件后再导出。');
    items.push(['manifest.json',manifestFile,true]);
    text('README.txt',bundleNotes(manifest,files));
    for(const [path,blob] of files) items.push([path,blob,false]);
    if (items.length>limits.count || items.reduce((sum,i)=>sum+i[1].size,0)>limits.expanded || items.some(i=>i[1].size>limits.file)) throw Error('投稿包超过容量，请分稿或缩小附件后再导出。');
    for(const [path,blob,compress] of items) zip.file(path,await blob.arrayBuffer(),{compression:compress?'DEFLATE':'STORE',createFolders:false});
    const file=await zip.generateAsync({type:'blob',mimeType:'application/zip',compressionOptions:{level:5}});
    if (file.size>limits.zip) throw Error('投稿包超过 64 MiB，请缩小图片后再导出。');
    const name=baseName+'.zip';
    if (!transfer) download(file,name);
    return {warnings,name,blob:file};
  }
  function inspectArchive(buffer) {
    const bytes=new Uint8Array(buffer),d=new DataView(buffer),utf8=new TextDecoder('utf-8',{fatal:true});
    if (bytes.length<22) throw Error('投稿包文件不完整。');
    let end=bytes.length-22;
    for (;end>=Math.max(0,bytes.length-65557);end--) {
      if (d.getUint32(end,true)===0x06054b50 && end+22+d.getUint16(end+20,true)===bytes.length) break;
    }
    if (end<0 || d.getUint32(end,true)!==0x06054b50 || d.getUint32(end+4,true)!==0) throw Error('请选择本站导出的单文件 ZIP 投稿包。');
    const count=d.getUint16(end+10,true),start=d.getUint32(end+16,true),span=d.getUint32(end+12,true);
    if (count>limits.count || span>MiB || start+span!==end || count!==d.getUint16(end+8,true)) throw Error('投稿包目录无效或条目过多。');
    const entries=new Map();let offset=start,total=0;
    for(let i=0;i<count;i++) {
      if(offset+46>end || d.getUint32(offset,true)!==0x02014b50) throw Error('无法读取投稿包目录。');
      const flags=d.getUint16(offset+8,true),method=d.getUint16(offset+10,true),crc=d.getUint32(offset+16,true);
      const compressed=d.getUint32(offset+20,true),size=d.getUint32(offset+24,true);
      const len=d.getUint16(offset+28,true),next=offset+46+len+d.getUint16(offset+30,true)+d.getUint16(offset+32,true);
      const loc=d.getUint32(offset+42,true);
      if (next>end || loc+30>start || d.getUint32(loc,true)!==0x04034b50 || loc+30+d.getUint16(loc+26,true)+d.getUint16(loc+28,true)+compressed>start) throw Error('投稿包数据不完整。');
      // Verify the same name, compression method and flags that the ZIP reader
      // will use. Data descriptors may legitimately defer the local CRC and sizes.
      if (len!==d.getUint16(loc+26,true) || method!==d.getUint16(loc+8,true) || flags!==d.getUint16(loc+6,true) ||
          !bytes.subarray(offset+46,offset+46+len).every((byte,j)=>byte===bytes[loc+30+j]))
        throw Error('投稿包目录与实际文件不一致，请重新导出。');
      const name=utf8.decode(bytes.subarray(offset+46,offset+46+len));
      total+=size;
      if (!safePath(name) || entries.has(name) || flags&1 || ![0,8].includes(method) || total>limits.expanded || size>limits.file) throw Error('投稿包包含不受支持的文件，或大小超出上限。');
      entries.set(name,{size,crc});offset=next;
    }
    if (offset!==end || !entries.has('manifest.json')) throw Error('请选择在本投稿系统中下载的 ZIP。');
    return entries;
  }
  const crcTable=Uint32Array.from({length:256},(_,i)=>{let value=i;for(let k=0;k<8;k++) value=value&1 ? 0xedb88320^(value>>>1) : value>>>1;return value>>>0;});
  function readEntry(archive,entries,path,cap) {
    const info=entries.get(path), file=archive.file(path);
    if (!info || !file || info.size>cap) throw Error('投稿包中缺少或无法读取 '+path);
    return new Promise((resolve,reject)=>{
      const stream=file.internalStream('uint8array'),chunks=[];
      let size=0,crc=0xffffffff,invalid=false;
      stream.on('data',chunk=>{
        if (invalid) return;
        size+=chunk.length;
        if(size>info.size || size>cap){invalid=true;stream.pause();reject(Error('解压后的文件超过上限。'));return;}
        for(const byte of chunk) crc=crcTable[(crc^byte)&255]^(crc>>>8);
        chunks.push(chunk);
      });
      stream.on('error',()=>reject(Error('投稿包已损坏。')));
      stream.on('end',()=>{
        if (invalid) return;
        if (size!==info.size || ((crc^0xffffffff)>>>0)!==info.crc) reject(Error('投稿包文件校验失败。'));
        else resolve(new Blob(chunks));
      });
      stream.resume();
    });
  }
  function sourceAliases(src) {
    const url=webUrl(src);
    if (url?.origin===location.origin) {
      const aliases=[src,url.pathname,url.pathname.slice(1)];
      try {aliases.push(decodeURI(url.pathname.slice(1)));} catch {}
      return unique(aliases);
    }
    return [src];
  }
  async function importZip(file) {
    if (!(file instanceof Blob) || file.size>limits.zip) throw Error('请选择不超过 64 MiB 的本站投稿包。');
    const buffer=await file.arrayBuffer(),index=inspectArchive(buffer), ZIP=await getZip(),zip=await ZIP.loadAsync(buffer);
    let manifest;
    try {manifest=JSON.parse(await (await readEntry(zip,index,'manifest.json',MiB)).text());}
    catch {throw Error('投稿包清单无效或文件已损坏。');}
    // Also accept the original source paths in earlier full and single-format packages.
    const sourcePaths={markdown:['article.md','editor/markdown.txt','source.md'],html:['editor/html.txt','source-html.txt']};
    if (!manifest || manifest.format!=='mmifusion-submission' || manifest.version!==1 || !['html','markdown'].includes(manifest.mode) ||
      !sourcePaths[manifest.mode].includes(manifest.source) || !Array.isArray(manifest.assets) || manifest.assets.length>limits.count ||
      typeof manifest.title!=='string') throw Error('本站无法识别此投稿包的版本或内容。');
    async function loadSource(path) {
      const text=await (await readEntry(zip,index,path,limits.source)).text();
      if(path!=='article.md' || manifest.markdownPrefix===undefined)return text;
      const prefix=manifest.markdownPrefix;
      if(typeof prefix!=='string'||prefix.length>2048||!prefix.endsWith('\n\n')||!text.startsWith(prefix))
        throw Error('投稿包的 Markdown 标题与清单不符，请重新导出。');
      return text.slice(prefix.length);
    }
    const source=await loadSource(manifest.source),assets=[],ids=new Set(),paths=new Set();
    const sources={[manifest.mode]:source};
    if(manifest.alternateSource!==undefined){
      const otherMode=manifest.mode==='html'?'markdown':'html';
      if(!sourcePaths[otherMode].includes(manifest.alternateSource))throw Error('投稿包的原稿目录无效。');
      sources[otherMode]=await loadSource(manifest.alternateSource);
    }
    const originals=new Map();
    let originalSize=0;
    for (const r of manifest.assets) {
      const editorPath=r?.editorPath??r?.path;
      if (!r || typeof r.id!=='string' || !r.id || r.id.length>180 || ids.has(r.id) || typeof r.name!=='string' ||
          !safePath(r.path) || !r.path.startsWith('media/') || !safePath(editorPath) || !editorPath.startsWith('media/') ||
          paths.has(editorPath) || !mimeExt[r.mime]) throw Error('投稿包的图片目录无效。');
      const owner=originals.get(r.path);
      let blob;
      if (r.sharedWith!==undefined) {
        if (!owner || owner.id!==r.sharedWith || owner.blob.type!==r.mime || owner.blob.size!==r.size)
          throw Error('投稿包的重复图片引用无效。');
        blob=owner.blob;
      }else{
        if(owner)throw Error('投稿包的图片目录无效。');
        const bytes=await readEntry(zip,index,r.path,limits.file);
        if (imgBlobType(new Uint8Array(await bytes.slice(0,36).arrayBuffer()))!==r.mime || bytes.size!==r.size) throw Error('图片内容与清单不一致，请重新导出投稿包。');
        blob=new Blob([bytes],{type:r.mime});
        originals.set(r.path,{id:r.id,blob});
      }
      originalSize+=blob.size;
      if(originalSize>limits.expanded)throw Error('投稿包的图片总大小超限。');
      ids.add(r.id);paths.add(editorPath);
      assets.push({id:r.id,name:r.name.slice(0,250),path:editorPath,aliases:(Array.isArray(r.aliases)?r.aliases:[]).filter(portableAlias).slice(0,20),
        blob,wechatUrl:wechatUrl(r.wechatUrl)});
    }
    // Preserve accessible remote images across reopening or changing computer, even if their host goes offline.
    for (const row of (Array.isArray(manifest.illustrations) ? manifest.illustrations : [])) {
      if (!webUrl(row?.source)) continue;
      if (!safePath(row.path) || !row.path.startsWith('images/') || paths.has(row.path) || !mimeExt[row.mime]) throw Error('外链图片清单无效。');
      const bytes=await readEntry(zip,index,row.path,limits.file);
      if (imgBlobType(new Uint8Array(await bytes.slice(0,36).arrayBuffer()))!==row.mime || bytes.size!==row.size) throw Error('外链图片与清单不一致。');
      let id='archived-'+row.path.split('/').pop().split('.')[0];while(ids.has(id))id+='-1';
      ids.add(id);paths.add(row.path);
      assets.push({id,name:row.path.split('/').pop(),path:'media/'+id+'.'+mimeExt[row.mime],aliases:sourceAliases(row.source),blob:new Blob([bytes],{type:row.mime}),wechatUrl:wechatUrl(row.source)});
    }
    const mappings=Object.create(null);
    for (const [k,v] of Object.entries(manifest.imageUrls||{})) if(k.length<=16000 && wechatUrl(v)) mappings[k]=wechatUrl(v);
    const generatedHtml=manifest.generatedHtml===true && manifest.mode==='markdown' && manifest.alternateSource===undefined;
    return {source,sources,generatedHtml,title:manifest.title,author:bylineText(manifest.author),affiliation:bylineText(manifest.affiliation),
      theme:manifest.theme,headingStyles:window.SubmissionRender.normalizeHeadingStyles(manifest.headingStyles),mode:manifest.mode,assets,imageUrls:mappings,meta:manifest.meta||{}};
  }
  window.SubmissionExport={run,importZip,copyImage,copyText,wechatUrl};
})();

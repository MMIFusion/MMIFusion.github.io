/* Local exports for the MMIFusion manuscript editor. ZIP support loads on first use. */
(() => {
  'use strict';
  const vendor = new URL('submission-export-vendor/jszip-3.10.1.min.js', document.currentScript.src);
  const MiB = 1024 * 1024;
  const limits = { zip: 64*MiB, expanded: 128*MiB, file: 16*MiB, source: 4*MiB, count: 512 };
  const mimeExt = { 'image/png':'png', 'image/jpeg':'jpg', 'image/gif':'gif', 'image/webp':'webp', 'image/avif':'avif', 'image/bmp':'bmp' };
  const printStyles = `
    *{box-sizing:border-box}html,body{margin:0;background:#fff;color:#18212c}
    body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",Arial,sans-serif}
    main{max-width:780px;margin:auto;padding:32px 24px}img{max-width:100%;height:auto}
    .print-controls{position:sticky;top:0;display:flex;justify-content:center;gap:12px;padding:12px;background:#f4f5fa;z-index:1}
    .print-controls button{font:inherit;padding:7px 16px;cursor:pointer}
    @page{size:A4;margin:18mm 16mm}
    @media print{html,body,main{padding:0;margin:0;max-width:none}.print-controls{display:none}
      article,section,p,li,td,th{overflow:visible!important}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
      h1,h2,h3,h4,h5,h6{break-after:avoid-page}img,figure,tr{break-inside:avoid}
      pre,code{white-space:pre-wrap!important;overflow-wrap:anywhere}p{orphans:2;widows:2}
      table{width:100%!important;max-width:100%}img{max-width:100%!important}thead{display:table-header-group}}
  `;
  let zipLoader;
  function getZip() {
    if (window.JSZip) return Promise.resolve(window.JSZip);
    if (!zipLoader) zipLoader = new Promise((resolve,reject) => {
      const script=document.createElement('script'); script.src=vendor.href;
      script.onload=()=>window.JSZip ? resolve(window.JSZip) : reject(Error('投稿包组件未就绪，请重试。'));
      script.onerror=()=>{script.remove();reject(Error('投稿包组件暂时无法加载，请检查网络后重试。'));};
      document.head.appendChild(script);
    }).catch(error=>{zipLoader=null;throw error;});
    return zipLoader;
  }
  const safeName = (value,fallback) => String(value||'').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g,'-').replace(/^\.+|[. ]+$/g,'').trim().slice(0,96) || fallback;
  const safePath = path => typeof path==='string' && path.length<=320 && !/[\\:\u0000-\u001f]/.test(path) && path.split('/').every(p=>p && p!=='.' && p!=='..');
  const escapeHtml = text => String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const unique = values => [...new Set(values)];
  function webUrl(value) {
    try { const u=new URL(value); return /^https?:$/.test(u.protocol) && !u.username && !u.password ? u : null; } catch { return null; }
  }
  function wechatUrl(value) {
    const url=webUrl(value);
    if (!url || !/^(?:mmbiz\d*\.(?:qpic|qlogo)\.cn|mmbiz\.qpic\.cn)$/i.test(url.hostname) || url.port) return '';
    url.protocol='https:';return url.href;
  }
  function validOriginal(row) {
    if (!(row.blob instanceof Blob) || !mimeExt[row.blob.type] || row.blob.size>limits.file) throw Error('有附件无法导出，请检查图片格式和大小。');
    if (!row.id || typeof row.id!=='string' || row.id.length>180) throw Error('图片标识无效，请重新添加这张图。');
  }
  function fileFromAssets(row,index,existing) {
    const ext=mimeExt[row.blob.type], piece=safeName(row.name,'image.'+ext).replace(/\.[a-z\d]{1,8}$/i,'');
    const preferred=row.path||row.sourcePath;
    let path=safePath(preferred) && /^media\//.test(preferred) ? preferred : 'media/'+safeName(row.id,String(index+1)).replace(/\.[a-z\d]{1,6}$/i,'')+'.'+ext;
    if (existing.has(path)) path='media/upload-'+(index+1)+'-'+piece+'.'+ext;
    if (existing.has(path)) throw Error('图片名称冲突，请重新添加附件。');
    return path;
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
  function pageHtml(element,title) {
    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"><title>'+escapeHtml(title)+'</title><style>'+printStyles+'</style></head><body><main>'+element.outerHTML+'</main></body></html>';
  }
  function clean(element,keepSections=false) {
    for (const node of [element,...element.querySelectorAll('*')]) {
      for (const attr of [...node.attributes]) if ((attr.name.startsWith('data-') && !(keepSections && ['data-submission-body','data-submission-meta','data-tex','data-display'].includes(attr.name))) || ['id','class','contenteditable','tabindex','loading','srcset','sizes','crossorigin'].includes(attr.name)) node.removeAttribute(attr.name);
    }
    return element;
  }
  function sourceMarkdown(draft,article) {
    if (draft.mode==='markdown' && !article.querySelector('img')) {
      const header=article.querySelector('[data-submission-meta]');
      const prefix=header && window.SubmissionRender.toMarkdown(header).trim();
      return (prefix?prefix+'\n\n':'')+draft.source;
    }
    return window.SubmissionRender.toMarkdown(article);
  }
  function newManifest(draft) {
    return {format:'mmifusion-submission',version:1,createdAt:new Date().toISOString(),title:draft.title||'',author:draft.author||'',
      theme:draft.theme,mode:draft.mode,source:draft.mode==='html'?'source-html.txt':'source.md',
      meta:draft.meta||{},imageUrls:{},assets:[],illustrations:[],missing:[]};
  }
  async function prepare(draft,kind) {
    const inert=document.implementation.createHTMLDocument(''), article=inert.importNode(draft.element,true);
    const manifest=newManifest(draft), files=new Map(),lookup=new Map(),derived=new Map(),warnings=[];
    const archive=kind==='zip', copying=kind==='copy', printing=kind==='pdf';
    const picked=draft.assets||[],mapped=draft.imageUrls||{};
    for (const [key,url] of Object.entries(mapped)) if (key.length<=16000 && wechatUrl(url)) manifest.imageUrls[key]=wechatUrl(url);
    for (const [index,asset] of picked.entries()) {
      validOriginal(asset);
      const path=fileFromAssets(asset,index,files);
      files.set(path,asset.blob);
      const aliases=unique([path,asset.path,asset.sourcePath,asset.src,asset.id,...(asset.aliases||[])].filter(Boolean));
      const row={id:asset.id,name:String(asset.name||asset.id),path,mime:asset.blob.type,size:asset.blob.size,
        aliases:aliases.filter(a=>typeof a==='string' && !/^(blob:|data:)/i.test(a) && a.length<=320),
        wechatUrl:wechatUrl(asset.wechatUrl)||''};
      manifest.assets.push(row);
      for (const k of aliases) lookup.set(k,{row,blob:asset.blob});
    }
    let embedded=0,externalLinks=0,formulaCount=0,imageCount=0,expandedSize=[...files.values()].reduce((sum,b)=>sum+b.size,0);
    const images=[...article.querySelectorAll('img')], sourceCache=new Map(), dataCache=new Map();
    const inline=blob=>{if (!dataCache.has(blob)) dataCache.set(blob,dataUrl(blob));return dataCache.get(blob);};
    async function resolve(img) {
      const src=img.getAttribute('src')||'', key=img.dataset.assetId||'', tex=img.dataset.tex;
      const asset=lookup.get(key)||lookup.get(src)||lookup.get(img.dataset.source||'');
      const fromMap=[key,src,tex].filter(Boolean).map(k=>wechatUrl(mapped[k])).find(Boolean);
      const wx=fromMap||asset?.row.wechatUrl||wechatUrl(src);
      let url=src;
      if (/^(?!\/\/)[^:]+$/.test(src) && src) url=new URL(src,document.baseURI).href;
      const original=webUrl(url)?.href||'';
      if (copying && (wx || original && !asset)) {
        if (!wx) externalLinks++;
        img.setAttribute('src',wx||original);return;
      }
      if (printing && original && !asset) {img.setAttribute('src',original);return;}
      const reference=img.alt || (tex!==undefined ? '公式' : '插图');
      let blob;
      try {
        if (asset) blob=asset.blob;
        else {
          if (!sourceCache.has(src)) sourceCache.set(src,readImage(url));
          blob=await sourceCache.get(src);
        }
      } catch {
        const label=reference.slice(0,80), warning=(original?'无法打包外链图片':'无法读取图片')+'「'+label+'」';
        warnings.push(warning);manifest.missing.push({label,source:original||src.slice(0,180),wechat:Boolean(wechatUrl(original))});
        if (original) {
          // A public image may display in the editor even if CORS prevents embedding its bytes.
          img.setAttribute('src',original);img.setAttribute('alt',label+'（外链图片，离线时需补入）');
          return;
        }
        const span=inert.createElement('span');
        span.textContent='〔'+label+' · 需补图〕';
        img.replaceWith(span);return;
      }
      if (copying) {img.setAttribute('src',await inline(blob));embedded++;return;}
      if (!archive) {img.setAttribute('src',await inline(blob));return;}
      let path=asset?.row.path||derived.get(src);
      if (!path) {
        const isFormula=tex!==undefined;
        const index=isFormula?++formulaCount:++imageCount;
        path=(isFormula?'formulas/formula-':'images/image-')+String(index).padStart(3,'0')+'.'+mimeExt[blob.type];
        expandedSize+=blob.size;
        if (expandedSize>limits.expanded) throw Error('稿件和图片超过投稿包容量，请先缩小图片。');
        derived.set(src,path);files.set(path,blob);manifest.illustrations.push({path,label:reference,source:original||undefined,mime:blob.type,size:blob.size,tex:tex||undefined});
      }
      img.setAttribute('src',path);
    }
    // Bound simultaneous external downloads while deduplicating repeated references.
    let next=0;
    const worker=async()=>{while(next<images.length) await resolve(images[next++]);};
    await Promise.all(Array.from({length:Math.min(4,images.length)},worker));
    if (embedded) warnings.push(embedded+' 处本地图片或公式已嵌入，请在公众号草稿中核对；若缺图，可单独粘贴或从投稿包补入。');
    if (externalLinks) warnings.push(externalLinks+' 处图片使用外部链接。请在微信草稿中核对显示，也可换成公众号素材链接后再复制。');
    const markdown=!copying&&!printing?sourceMarkdown(draft,article):'';
    return {article:clean(article,!copying),files,manifest,warnings:unique(warnings),markdown};
  }
  function selectContents(el) {
    const range=document.createRange();range.selectNodeContents(el);
    const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
  }
  function legacyCopy(article,plain) {
    const oldSelection=getSelection(), original=[];
    if (oldSelection) for (let i=0;i<oldSelection.rangeCount;i++) original.push(oldSelection.getRangeAt(i).cloneRange());
    const focus=document.activeElement, area=document.createElement('div');
    area.style.cssText='position:fixed;left:-10000px;top:0;background:white';area.setAttribute('aria-hidden','true');
    area.append(article.cloneNode(true));document.body.append(area);selectContents(area);
    const write=event=>{if(event.clipboardData){event.clipboardData.setData('text/html',article.outerHTML);event.clipboardData.setData('text/plain',plain);event.preventDefault();}};
    document.addEventListener('copy',write);
    try {return document.execCommand('copy');} catch {return false;}
    finally {document.removeEventListener('copy',write);area.remove();focus?.focus?.({preventScroll:true});
      if (oldSelection) {oldSelection.removeAllRanges();for (const range of original) oldSelection.addRange(range);}}
  }
  function manualCopy(article) {
    const dlg=document.createElement('dialog');dlg.setAttribute('aria-label','手动复制图文');dlg.style.cssText='width:min(720px,92vw);max-height:84vh;padding:18px;border:1px solid #bbc1d0;border-radius:16px;margin:auto;background:#fff;color:#202434';
    const msg=document.createElement('p');msg.textContent='浏览器限制了自动复制。请点击「选中正文」，按 Ctrl+C 或 ⌘C；手机可长按选区复制。';
    const select=document.createElement('button');select.type='button';select.textContent='选中正文';
    const close=document.createElement('button');close.type='button';close.textContent='关闭';close.style.marginInlineStart='14px';
    const region=document.createElement('div');region.style.cssText='max-height:52vh;overflow:auto;margin-top:16px';region.append(article);
    select.onclick=()=>selectContents(region);close.onclick=()=>dlg.close();
    dlg.append(msg,select,close,region);document.body.append(dlg);dlg.addEventListener('close',()=>dlg.remove(),{once:true});dlg.showModal();select.focus();
  }
  function createClip(draft) {
    const prepared=prepare(draft,'copy');
    const plain=prepared.then(p=>{
      const text=p.article.cloneNode(true);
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
      const result=await prepared;
      if (legacyCopy(result.article,await plain)) return {warnings:result.warnings};
      manualCopy(result.article);
      return {manual:true,warnings:['请在弹窗里选中正文并手动复制。',...result.warnings]};
    })();
  }
  async function copyText(text) {
    try {if (navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);return;}} catch { /* fallback */ }
    const span=document.createElement('span');span.textContent=text;
    if (!legacyCopy(span,text)) throw Error('浏览器未允许复制，请长按或选中后复制。');
  }
  async function asPng(input) {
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
  function printWindow(draft) {
    const popup=window.open('','_blank');if (!popup) throw Error('打印窗口被拦截，请允许此站点打开打印窗口后重试。');
    popup.opener=null;popup.document.title='打印稿件';popup.document.body.textContent='正在准备打印稿…';
    return (async()=>{
      try {
        const out=await prepare(draft,'pdf');
        if (popup.closed) throw Error('打印窗口已关闭。');
        const doc=popup.document;
        doc.open();doc.write(pageHtml(out.article,draft.title||'投稿稿件'));doc.close();
        const bar=doc.createElement('div');bar.className='print-controls';
        const button=doc.createElement('button');button.textContent='打印 / 保存为 PDF';button.onclick=()=>popup.print();
        const close=doc.createElement('button');close.textContent='关闭窗口';close.onclick=()=>popup.close();
        bar.append(button,close);doc.body.prepend(bar);
        const figures=[...doc.images],failed=new Set();
        await Promise.all(figures.map(async img=>{
          let timer;
          try {await Promise.race([img.decode(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error()),8000);})]);}
          catch {failed.add(img.alt||'插图');} finally {clearTimeout(timer);}
        }));
        if (failed.size) {
          const note=doc.createElement('span');note.textContent='下列图片未就绪，请核对后打印：'+[...failed].join('、');
          bar.append(note);out.warnings.push(note.textContent);
        } else if (!popup.closed) {
          if (doc.fonts) await doc.fonts.ready;
          popup.focus();popup.print();
        }
        return {warnings:out.warnings};
      } catch(e) {if(!popup.closed) popup.close();throw e;}
    })();
  }
  const bundleNotes = manifest => [
    '多模态信息融合 · 投稿包',
    '',
    '继续编辑：打开主站「我要投稿」，选择「导入」，载入整个 ZIP 即可恢复原稿和上传的图片。',
    '阅读与校对：先完整解压，再打开 article.html。article.md 包含可编辑的正文和相对图片路径。',
    manifest.source+' 是作者输入的原稿。media/ 保存上传原图；formulas/ 保存公式 PNG；images/ 保存可读取的外链插图。',
    '公众号排版：在投稿系统中打开此包，使用「复制到公众号」粘贴正文，保存草稿后核对每张图及公式。缺图时从对应目录上传到公众号素材库。复制单图时可直接粘贴在对应位置。',
    'manifest.json 记录原图名称、相对路径、署名、原稿信息和未能打包的外链图片。',
    ...(manifest.missing.length?['','需补充的图片',...manifest.missing.map(m=>m.label+' '+m.source)]:[])
  ].join('\n');
  async function run(kind,draft) {
    if (!draft?.element || typeof draft.source!=='string' || !['html','markdown'].includes(draft.mode)) throw Error('稿件还没有生成预览。');
    if (kind==='copy') return createClip(draft);
    if (kind==='pdf') return printWindow(draft);
    const transfer=kind==='bridge';if (transfer) kind='zip';
    if (!['zip','markdown','html'].includes(kind)) throw Error('未知的导出格式。');
    const title=safeName(draft.title,'公众号投稿');
    const result=await prepare(draft,kind),{article,files,manifest,warnings,markdown}=result;
    let file,name;
    if (kind==='zip') {
      const ZIP=await getZip(),zip=new ZIP(),items=[];
      const text=(p,value)=>items.push([p,new Blob([value],{type:'text/plain;charset=utf-8'}),true]);
      // Keep the original HTML as inert text, separate from the sanitized reading copy.
      text(manifest.source,draft.source);text('article.md',markdown);text('article.html',pageHtml(article,title));
      text('manifest.json',JSON.stringify(manifest,null,2));text('使用说明.txt',bundleNotes(manifest));
      for(const [path,blob] of files) items.push([path,blob,false]);
      if (items.length>limits.count || items.reduce((sum,i)=>sum+i[1].size,0)>limits.expanded || items.some(i=>i[1].size>limits.file) || items[0][1].size>limits.source) throw Error('投稿包超过容量，请分稿或缩小附件后再导出。');
      for(const [p,blob,compress] of items) zip.file(p,await blob.arrayBuffer(),{compression:compress?'DEFLATE':'STORE',createFolders:false});
      file=await zip.generateAsync({type:'blob',mimeType:'application/zip',compressionOptions:{level:5}});
      if (file.size>limits.zip) throw Error('投稿包超过 64 MiB，请缩小图片后再导出。');
      name=title+'-投稿包.zip';
    } else if (kind==='markdown') {file=new Blob([markdown],{type:'text/markdown;charset=utf-8'});name=title+'.md';}
    else {file=new Blob([pageHtml(article,title)],{type:'text/html;charset=utf-8'});name=title+'.html';}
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
    if (count>limits.count || start+span!==end || count!==d.getUint16(end+8,true)) throw Error('投稿包目录无效或条目过多。');
    const entries=new Map();let offset=start,total=0;
    for(let i=0;i<count;i++) {
      if(offset+46>end || d.getUint32(offset,true)!==0x02014b50) throw Error('无法读取投稿包目录。');
      const flags=d.getUint16(offset+8,true),method=d.getUint16(offset+10,true),crc=d.getUint32(offset+16,true);
      const compressed=d.getUint32(offset+20,true),size=d.getUint32(offset+24,true);
      const len=d.getUint16(offset+28,true),next=offset+46+len+d.getUint16(offset+30,true)+d.getUint16(offset+32,true);
      const loc=d.getUint32(offset+42,true);
      if (next>end || loc+30>start || d.getUint32(loc,true)!==0x04034b50 || loc+30+d.getUint16(loc+26,true)+d.getUint16(loc+28,true)+compressed>start) throw Error('投稿包数据不完整。');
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
    if (!manifest || manifest.format!=='mmifusion-submission' || manifest.version!==1 || !['html','markdown'].includes(manifest.mode) ||
      !['source-html.txt','source.md'].includes(manifest.source) || !Array.isArray(manifest.assets) || manifest.assets.length>limits.count ||
      typeof manifest.title!=='string' || typeof manifest.author!=='string') throw Error('本站无法识别此投稿包的版本或内容。');
    const source=await (await readEntry(zip,index,manifest.source,limits.source)).text(), assets=[],ids=new Set(),paths=new Set();
    for (const r of manifest.assets) {
      if (!r || typeof r.id!=='string' || !r.id || r.id.length>180 || ids.has(r.id) || typeof r.name!=='string' || !safePath(r.path) || !r.path.startsWith('media/') || paths.has(r.path) || !mimeExt[r.mime]) throw Error('投稿包的图片目录无效。');
      const bytes=await readEntry(zip,index,r.path,limits.file);
      if (imgBlobType(new Uint8Array(await bytes.slice(0,36).arrayBuffer()))!==r.mime || bytes.size!==r.size) throw Error('图片内容与清单不一致，请重新导出投稿包。');
      ids.add(r.id);paths.add(r.path);
      assets.push({id:r.id,name:r.name.slice(0,250),path:r.path,aliases:(Array.isArray(r.aliases)?r.aliases:[]).filter(a=>typeof a==='string' && a.length<=320).slice(0,20),
        blob:new Blob([bytes],{type:r.mime}),wechatUrl:wechatUrl(r.wechatUrl)});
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
    return {source,title:manifest.title,author:manifest.author,theme:manifest.theme,mode:manifest.mode,assets,imageUrls:mappings,meta:manifest.meta||{}};
  }
  window.SubmissionExport={run,importZip,copyImage,copyText,wechatUrl};
})();

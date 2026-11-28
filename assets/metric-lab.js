(() => {
  'use strict';
  const lab=document.querySelector('#metric-lab');
  if(!lab) return;
  const $=s=>lab.querySelector(s), all=s=>[...lab.querySelectorAll(s)];
  const select=$('#metric-example'), message=$('#metric-message'), info=$('#metric-image-info'), exporter=$('#metric-export');
  const files={}, selected={}, renders={};
  const category=$('#metric-category');
  const resultSections=all('.measure-result-section');
  const categories=[...category.options].slice(1);
  const filterResults=()=>resultSections.forEach(section=>{
    section.hidden=section.dataset.mode!==mode || Boolean(category.value && section.dataset.category!==category.value);
  });
  $('.measure-result-tools').hidden=false;
  category.addEventListener('change',filterResults);
  for(const card of all('[data-source]')) renders[card.dataset.source]={card,canvas:card.querySelector('canvas'),name:card.querySelector('[data-image-name]')};
  const names={farm:'TNO · 农场',bench:'TNO · 长椅',gradient:'渐变示例',checker:'棋盘示例',flat:'纯灰示例',custom:'自己的图片'};
  const keys=()=>mode==='single' ? ['fused'] : ['ir','vis','fused'];
  let mode='fusion', example='farm', controller, latest;
  function clearResults() {
    latest=null;exporter.disabled=true;info.textContent='';
    all('[id^="metric-"]').filter(el=>el.closest('.measure-value')).forEach(el=>el.textContent='—');
  }
  function preview(key,image,name) {
    const record=renders[key];
    record.image=image;
    record.card.querySelector('[data-enlarge]').disabled=!image;
    const {canvas,name:caption}=record, ctx=canvas.getContext('2d');
    const w=image?.naturalWidth || image?.width || 4,h=image?.naturalHeight || image?.height || 3;
    const scale=Math.min(1,720/Math.max(w,h));
    canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
    if(image) ctx.drawImage(image,0,0,canvas.width,canvas.height);
    caption.textContent=name;caption.title=name;
  }
  const previewDialog=$('#metric-preview');
  let opener;
  all('[data-enlarge]').forEach(button=>button.addEventListener('click',()=>{
    const record=renders[button.dataset.enlarge], image=record.image;
    if(!image) return;
    const width=image.naturalWidth || image.width, height=image.naturalHeight || image.height;
    const canvas=previewDialog.querySelector('canvas'), scale=Math.min(1,1600/Math.max(width,height));
    canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    $('#metric-preview-caption').textContent=record.card.querySelector('strong').textContent+' · '+width+' × '+height+' px';
    opener=button;previewDialog.showModal();
  }));
  $('[data-preview-close]').addEventListener('click',()=>previewDialog.close());
  previewDialog.addEventListener('close',()=>opener?.focus({preventScroll:true}));
  previewDialog.addEventListener('click',event=>{
    if(event.target!==previewDialog) return;
    const r=previewDialog.getBoundingClientRect();
    if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) previewDialog.close();
  });
  async function decodeFile(file) {
    if(file.size>20*1024*1024) throw Error('每张图最多 20 MB，请重新选择。');
    if(file.type && !/^image\/(png|jpeg|webp|bmp|x-ms-bmp)$/i.test(file.type)) throw Error('请选择 PNG、JPEG、WebP 或 BMP 图片。');
    const url=URL.createObjectURL(file);
    try {const image=new Image();image.src=url;await image.decode();return image;}
    catch{throw Error('无法解码 '+file.name+'，请重新选择图片。');}finally{URL.revokeObjectURL(url);}
  }
  function analytic(kind) {
    const c=document.createElement('canvas');c.width=256;c.height=192;
    const ctx=c.getContext('2d'), frame=ctx.createImageData(c.width,c.height);
    for(let y=0;y<c.height;y++) for(let x=0;x<c.width;x++){
      const v=kind==='flat' ? 128 : kind==='checker' ? 255*((Math.floor(x/16)+Math.floor(y/16))%2) : x;
      const k=4*(y*c.width+x);frame.data[k]=frame.data[k+1]=frame.data[k+2]=v;frame.data[k+3]=255;
    }
    ctx.putImageData(frame,0,0);return c;
  }
  async function exampleImage(key) {
    if(!['farm','bench'].includes(example)) return analytic(example);
    const image=new Image();
    image.src='assets/metric-samples/'+(example==='farm'?'tno':'bench')+'-'+key+'.png';
    try {await image.decode();return image;}catch{throw Error('样例暂未加载成功，请重试或选择本地图片。');}
  }
  async function calculate(images,width,height,signal) {
    if(window.Worker && window.OffscreenCanvas && window.createImageBitmap){
      const bitmaps=[];
      let worker;
      try{
        for(const image of images){bitmaps.push(await createImageBitmap(image));if(signal.aborted) throw Error('已切换图像');}
        worker=new Worker(lab.dataset.workerSrc);
        return await new Promise((resolve,reject)=>{
          const abort=()=>reject(Error('已切换图像'));
          signal.addEventListener('abort',abort,{once:true});
          worker.onmessage=({data})=>{signal.removeEventListener('abort',abort);data.error ? reject(Error(data.error)) : resolve(data.values);};
          worker.onerror=e=>{e.preventDefault();signal.removeEventListener('abort',abort);reject(Error('后台计算不可用'));};
          worker.postMessage(bitmaps,bitmaps);
        });
      }catch(error){if(signal.aborted) throw error;}
      finally{worker?.terminate();bitmaps.forEach(b=>b.close());}
    }
    const planes=images.map(image=>{
      const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
      return window.FusionMetrics.readGray(canvas,image);
    });
    return window.FusionMetrics.measure(planes,width,height);
  }
  async function run() {
    controller?.abort();controller=new AbortController();const {signal}=controller;
    clearResults();message.textContent='正在读取图片…';
    $('#metric-retry').hidden=true;
    const slots=keys();
    try{
      const inputs=await Promise.all(slots.map(async key=>{
        if(example==='custom') preview(key,null,files[key]?.name || '待选择');
        const image=example==='custom' ? (files[key] ? await decodeFile(files[key]) : null) : await exampleImage(key);
        if(signal.aborted) return null;
        const label=example==='custom' ? files[key]?.name || '待选择' : names[example];
        preview(key,image,label);return image;
      }));
      if(signal.aborted) return;
      if(inputs.some(i=>!i)){message.textContent=mode==='single'?'请选择一张图。':'请依次选齐 IR、VIS 和融合图。';return;}
      const dims=inputs.map(i=>[i.naturalWidth||i.width,i.naturalHeight||i.height]);
      const [w,h]=dims[0];
      if(dims.some(([x,y])=>x!==w||y!==h)) throw Error('尺寸不一致：'+slots.map((k,i)=>({ir:'IR',vis:'VIS',fused:'F'})[k]+' '+dims[i].join('×')).join('，')+'。请换成同尺寸配准图。');
      const limit=mode==='single'?16000000:4000000;
      if(w*h>limit) throw Error('当前模式每张最多 '+(limit/10000)+' 万像素，请裁剪后重新选择。');
      info.textContent=(example==='custom' ? slots.map(k=>files[k].name).join(' / ') : names[example])+' · '+w+' × '+h+' px';
      message.textContent='正在计算…';
      const values=await calculate(inputs,w,h,signal);
      if(signal.aborted) return;
      const fields=all('[data-result-group="'+mode+'"] strong').map(node=>[node,node.id.slice(7)]);
      for(const [node,key] of fields){
        const value=values[key];
        if(value===undefined || Number.isNaN(value)) throw Error('未能计算 '+key+'，请重试。');
        if(value===null) node.textContent='无定义';
        else if(!Number.isFinite(value)) node.textContent=value>0?'+∞':'−∞';
        else node.textContent=value!==0 && (Math.abs(value)<0.0001 || Math.abs(value)>=1e7) ? value.toExponential(3) : value.toFixed(4);
      }
      latest={mode,example,width:w,height:h,inputs:Object.fromEntries(slots.map(key=>[key,example==='custom'?files[key].name:names[example]])),values};
      exporter.disabled=false;
      const missing=fields.filter(([,k])=>values[k]===null).length;
      message.textContent=missing?'已完成。'+missing+' 项因当前尺寸或图像内容无定义，可点指标名称查看约定。':'已完成 '+fields.length+' 项指标';
    }catch(error){
      if(signal.aborted) return;
      message.textContent=error.message || '无法处理这组图，请重试。';
      $('#metric-retry').hidden=false;
    }
  }
  function refreshMode() {
    lab.dataset.mode=mode;
    const single=mode==='single';
    all('[data-metric-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.metricMode===mode)));
    category.replaceChildren(new Option('全部类别',''),...categories.filter(o=>o.dataset.mode===mode).map(o=>new Option(o.text,o.value)));
    filterResults();
    for(const key of ['ir','vis']) renders[key].card.hidden=single;
    renders.fused.card.querySelector('strong').textContent=single?'评估图像':'融合图 F';
    renders.fused.card.querySelector('input').setAttribute('aria-label',single?'选择评估图像':'选择融合图 F');
    select.replaceChildren(...(single?['farm','bench','gradient','checker','flat','custom']:['farm','bench','custom']).map(k=>new Option(names[k],k)));
    example=selected[mode]||'farm';select.value=example;
    const count=all('[data-result-group="'+mode+'"]').length;
    $('#metric-hint').textContent=single?'每张最多 1600 万像素。选择图片后自动计算 '+count+' 项指标。':'三张图需完成配准，宽高一致。每张最多 400 万像素，选齐后自动计算 '+count+' 项指标。';
    run();
  }
  all('[data-metric-mode]').forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.metricMode;refreshMode();}));
  select.addEventListener('change',()=>{selected[mode]=example=select.value;run();});
  all('[data-metric-file]').forEach(input=>input.addEventListener('change',()=>{
    if(!input.files.length) return;
    const key=input.dataset.metricFile;
    files[key]=input.files[0];input.value='';
    selected[mode]=example='custom';select.value='custom';run();
  }));
  $('#metric-retry').addEventListener('click',run);
  const guide=document.getElementById('metric-guide');
  const query=guide.querySelector('#metric-formula-query');
  const guideMode=guide.querySelector('#metric-formula-mode');
  const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[\s_/-]+/g,'');
  const definitions=[...guide.querySelectorAll('.measure-definition')].map(item=>({
    item, mode:item.closest('.definition-mode').dataset.mode,
    text:normalize(item.querySelector('summary').textContent+item.closest('.definition-category').dataset.category)
  }));
  function filterDefinitions(){
    const term=normalize(query.value);
    let count=0;
    for(const entry of definitions){
      entry.item.hidden=Boolean((guideMode.value && entry.mode!==guideMode.value) || (term && !entry.text.includes(term)));
      if(!entry.item.hidden) count++;
    }
    guide.querySelectorAll('.definition-category,.definition-mode').forEach(group=>{
      group.hidden=!group.querySelector('.measure-definition:not([hidden])');
    });
    guide.querySelector('#metric-formula-count').textContent='共 '+count+' 项';
    guide.querySelector('.definition-empty').hidden=count!==0;
  }
  function clearGuide(){
    query.value='';guideMode.value='';filterDefinitions();
  }
  guide.querySelector('.definition-tools').hidden=false;
  query.addEventListener('input',filterDefinitions);
  guideMode.addEventListener('change',filterDefinitions);
  guide.querySelector('#metric-formula-reset').addEventListener('click',()=>{clearGuide();query.focus();});
  filterDefinitions();

  // Only horizontally scrollable equations need their own keyboard stop.
  function updateEquation(item){
    if(!item.open) return;
    const eq=item.querySelector('.measure-equation');
    const wide=eq.scrollWidth>eq.clientWidth+1;
    if(wide){
      eq.tabIndex=0;
      eq.setAttribute('role','region');
      eq.setAttribute('aria-label',item.querySelector('summary').textContent+'公式，可横向滚动');
    }else{
      eq.removeAttribute('tabindex');eq.removeAttribute('role');eq.removeAttribute('aria-label');
    }
    eq.classList.toggle('equation-wide',wide);
  }
  guide.addEventListener('toggle',event=>{
    if(event.target.matches('.measure-definition')) updateEquation(event.target);
  },true);
  if(window.ResizeObserver) new ResizeObserver(()=>{
    for(const {item} of definitions) if(item.open && !item.hidden) updateEquation(item);
  }).observe(guide);
  function revealDefinition(hash, scroll=false){
    const item=document.getElementById(hash.slice(1));
    if(!item?.classList.contains('measure-definition')) return;
    if(item.hidden) clearGuide();
    item.open=true;
    if(scroll) requestAnimationFrame(()=>item.scrollIntoView({block:'start'}));
  }
  for(const link of all('.measure-value a')) link.addEventListener('click',()=>revealDefinition(link.hash));
  revealDefinition(location.hash,true);
  addEventListener('hashchange',()=>revealDefinition(location.hash,true));
  exporter.addEventListener('click',()=>{
    if(!latest) return;
    const {values,width,height,inputs,mode}=latest;
    const escape=value=>'"'+String(value).replaceAll('"','""')+'"';
    const safe=value=>/^[\s]*[=+@-]/.test(value)?"'"+value:value;
    const ids=all('[data-result-group="'+mode+'"]').map(el=>el.dataset.metricId);
    const cols=['mode','IR','VIS','F','width','height',...ids];
    const row=[mode,safe(inputs.ir||''),safe(inputs.vis||''),safe(inputs.fused),width,height,...ids.map(id=>values[id.toLowerCase()]===null?'NA':String(values[id.toLowerCase()]))];
    const blob=new Blob(['\uFEFF'+[cols,row].map(r=>r.map(escape).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='mmifusion-'+mode+'-metrics.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  refreshMode();
})();

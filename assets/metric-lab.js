(() => {
  'use strict';
  const realSamples={farm:{name:'TNO · 农场',prefix:'tno'},entrance:{name:'TNO · 行人',prefix:'entrance'}};
  const methods={supplied:'提供的融合图',mean:'逐像素均值',max:'逐像素最大值'};
  const checker=(x,y,size)=>255*((Math.floor(x/size)+Math.floor(y/size))%2);
  const syntheticSamples={
    gradient:{name:'渐变',ir:x=>x,vis:(_x,y)=>Math.round(255*y/191)},
    checker:{name:'棋盘',ir:(x,y)=>checker(x,y,16),vis:(x,y)=>checker(x,y,32)},
    black:{name:'纯黑',ir:()=>0,vis:()=>0},
    white:{name:'纯白',ir:()=>255,vis:()=>255},
    flat:{name:'纯灰',ir:()=>128,vis:()=>128},
    'black-white':{name:'黑白',irName:'纯黑',visName:'纯白',ir:()=>0,vis:()=>255,fusionOnly:true}
  };
  function fusionOperator(method) {
    if(method==='mean') return (a,b)=>Math.round((a+b)/2);
    if(method==='max') return Math.max;
    throw Error('未知融合方式');
  }
  function analyticPixel(sample,role,method) {
    if(role==='ir' || role==='single') return sample.ir;
    if(role==='vis') return sample.vis;
    const combine=fusionOperator(method);
    return (x,y)=>combine(sample.ir(x,y),sample.vis(x,y));
  }
  // Use the same state for the value card, the result count and the CSV.
  function resultValue(value,limited=false) {
    if(limited) return {text:'尺寸超限',csv:'size-limit',numeric:false};
    if(value==='model-unavailable') return {text:'模型未加载',csv:value,numeric:false};
    if(value===null) return {text:'无定义',csv:'NA',numeric:false};
    if(typeof value!=='number' || Number.isNaN(value)) throw Error('指标结果无效');
    const text=!Number.isFinite(value) ? (value>0?'+∞':'−∞') :
      value!==0 && (Math.abs(value)<0.0001 || Math.abs(value)>=1e7) ? value.toExponential(3) : value.toFixed(4);
    return {text,csv:String(value),numeric:true};
  }
  if(typeof module==='object' && module.exports) module.exports={realSamples,syntheticSamples,analyticPixel,fusionOperator,resultValue};
  if(typeof document==='undefined') return;
  const lab=document.querySelector('#metric-lab');
  if(!lab) return;
  const $=s=>lab.querySelector(s), all=s=>[...lab.querySelectorAll(s)];
  const select=$('#metric-example'), message=$('#metric-message'), info=$('#metric-image-info'), exporter=$('#metric-export');
  const uploads={single:{},fusion:{}}, selected={}, renders={};
  const category=$('#metric-category'), subcategory=$('#metric-subcategory'), find=$('#metric-find');
  const fusedStats=$('.measure-fused-stats');
  const pairs=$('#metric-source-pairs'),pairExport=$('#metric-pair-export');
  const pairRows=[
    ['MI','求和'],['NMI','均值'],['VIF','求和'],['VIFp','均值'],
    ['Qabf','按源图梯度加权'],['SSIM','均值'],['MS-SSIM','均值'],['CC','均值'],
    ['MAE','均值'],['MSE','均值'],['RMSE','汇总 MSE 开方'],['PSNR','汇总 MSE 换算为 dB']
  ];
  function sourceRows({bySource,values}){
    return pairRows.map(([id,rule])=>{
      const key=id.toLowerCase(),parts=bySource[key==='vifp'?'vif':key];
      return {id,rule,scores:[...parts,values[key]]};
    });
  }
  function showSourceRows(result){
    const rows=sourceRows(result).map(({id,rule,scores})=>{
      const row=document.createElement('tr'),label=document.createElement('th'),link=document.createElement('a');
      label.scope='row';link.href='#definition-'+id;link.textContent=id;
      link.setAttribute('aria-label',id+'，查看计算说明');
      label.append(link);row.append(label);
      scores.forEach((value,i)=>{
        const cell=row.insertCell();
        cell.dataset.label=['IR 与 F','VIS 与 F','双源汇总'][i];
        cell.textContent=resultValue(value).text;
        if(Number.isFinite(value))cell.title=String(value);
      });
      row.insertCell().textContent=rule;
      return row;
    });
    pairs.querySelector('tbody').replaceChildren(...rows);
    pairs.hidden=false;pairExport.disabled=false;
  }
  const extraCards=[...fusedStats.querySelectorAll('.measure-value')];
  const resultCards=activeMode=>all('[data-result-group="'+activeMode+'"],[data-result-extra="'+activeMode+'"]');
  const catalog=all('.measure-result-section').map(node=>({
    node, label:node.querySelector('h4 small'), mode:node.dataset.mode, name:node.dataset.category,
    topics:[...node.querySelectorAll('[data-subcategory]')].map(section=>{
      const cards=[...section.querySelectorAll('.measure-value')];
      return {node:section,label:section.querySelector('h5 small'),name:section.dataset.subcategory,count:cards.length,cards};
    })
  }));
  const extraIds=new Set(extraCards.map(card=>card.dataset.metricId));
  // The fusion results also show four statistics of F. Limit the guide to
  // exactly those extra definitions, even for partial or mixed search terms.
  const combinedCatalog=catalog.map(group=>group.mode==='fusion' ? group : {
    ...group, topics:group.topics.map(topic=>({...topic,
      count:topic.cards.filter(card=>extraIds.has(card.dataset.metricId)).length
    })).filter(topic=>topic.count)
  }).filter(group=>group.topics.length);

  // Offer the same two levels in the calculated results and the formula directory.
  function updatePickers(selectedMode,major,minor,majorValue='',minorValue=''){
    const sections=selectedMode==='combined' ? combinedCatalog : catalog.filter(group=>!selectedMode || group.mode===selectedMode);
    major.replaceChildren(new Option('全部大类',''),...sections.map(group=>new Option(group.name,group.name)));
    if(sections.some(group=>group.name===majorValue)) major.value=majorValue;
    minor.replaceChildren(new Option('全部用途',''));
    for(const group of sections){
      if(major.value && group.name!==major.value) continue;
      const options=group.topics.map(topic=>new Option(topic.name+' · '+topic.count,topic.name));
      if(major.value) minor.append(...options);
      else{
        const optgroup=document.createElement('optgroup');
        optgroup.label=group.name;optgroup.append(...options);minor.append(optgroup);
      }
    }
    if([...minor.options].some(option=>option.value===minorValue)) minor.value=minorValue;
  }
  function setGroupCount(group,count){
    const hidden=count===0;
    if(group.node.hidden!==hidden)group.node.hidden=hidden;
    if(count && group.label.textContent!==count+' 项')group.label.textContent=count+' 项';
  }
  function filterResults(){
    const match=metricMatcher(find.value,true);
    const hasCategory=Boolean(category.value || subcategory.value);
    let visibleResults=0;
    const filterCards=cards=>{
      let count=0;
      for(const card of cards){
        const show=match(definitionIndex.get(card.dataset.metricId));
        if(card.hidden===show) card.hidden=!show;
        if(show){visibleResults++;count++;}
      }
      return count;
    };
    fusedStats.hidden=mode!=='fusion' || hasCategory || !filterCards(extraCards);
    for(const group of catalog){
      const skip=group.mode!==mode || Boolean(category.value && group.name!==category.value);
      let visible=0;
      if(!skip) for(const topic of group.topics){
        const count=subcategory.value && subcategory.value!==topic.name ? 0 : filterCards(topic.cards);
        setGroupCount(topic,count);
        visible+=count;
      }
      setGroupCount(group,visible);
    }
    $('.measure-matches').hidden=!(hasCategory || find.value.trim());
    $('#metric-found').textContent=visibleResults ? '显示 '+visibleResults+' 项' : '没有匹配的结果，请更换关键词或筛选条件。';
    updateGuideLink();
  }
  $('.measure-result-tools').hidden=false;
  category.addEventListener('change',()=>{updatePickers(mode,category,subcategory,category.value);filterResults();writeExperiment(true);});
  subcategory.addEventListener('change',()=>{filterResults();writeExperiment(true);});
  const bindSearch=window.MMIFusionUI?.bindSearchInput || ((input,apply)=>input.addEventListener('input',apply));
  bindSearch(find,()=>{filterResults();writeExperiment(true);});
  $('#metric-show-all').addEventListener('click',()=>{
    find.value='';updatePickers(mode,category,subcategory);filterResults();writeExperiment(true);find.focus();
  });
  for(const card of all('[data-source]')) renders[card.dataset.source]={card,canvas:card.querySelector('canvas'),name:card.querySelector('[data-image-name]')};
  const methodSelect=$('#metric-fusion-method'), methodField=methodSelect.closest('label');
  const savedMethods={}, realImageCache=new Map();
  let currentQuery=location.search;
  function setParam(url,key,value){
    if(value) url.searchParams.set(key,value); else url.searchParams.delete(key);
  }
  function replaceLocation(url){
    if(url.href!==location.href) history.replaceState(history.state,'',url);
    currentQuery=location.search;
  }
  const methodChoices=kind=>kind==='entrance' ? ['supplied','mean','max'] : ['mean','max'];
  function writeExperiment(atResults=false){
    const url=new URL(location.href);
    setParam(url,'mode',mode==='single'?mode:'');
    setParam(url,'sample',example==='farm'?'':example);
    setParam(url,'method',!methodField.hidden && methodSelect.value!==methodChoices(example)[0] ? methodSelect.value : '');
    setParam(url,'resultCategory',category.value);
    setParam(url,'resultTopic',subcategory.value);
    setParam(url,'resultQuery',find.value.trim());
    const card=document.getElementById(url.hash.slice(1));
    if(atResults) url.hash=category.id;
    else if(guide.contains(card) || (card?.classList.contains('measure-value') && card.closest('[hidden]'))) url.hash='metric-lab';
    replaceLocation(url);
    updateGuideLink();
  }
  function readExperiment(){
    const params=new URLSearchParams(location.search);
    const nextMode=params.get('mode')==='single'?'single':'fusion';
    const name=params.get('sample');
    const allowed=name==='custom' || Object.hasOwn(realSamples,name) ||
      (Object.hasOwn(syntheticSamples,name) && (nextMode==='fusion' || !syntheticSamples[name].fusionOnly));
    const sample=allowed ? name : 'farm';
    const choices=methodChoices(sample);
    const method=choices.includes(params.get('method')) ? params.get('method') : choices[0];
    const changed=mode!==nextMode || example!==sample ||
      (nextMode==='fusion' && sample!=='custom' && methodSelect.value!==method);
    mode=nextMode;selected[mode]=sample;
    if(mode==='fusion' && sample!=='custom') savedMethods[sample]=method;
    return changed;
  }
  function readResultFilters(){
    const params=new URLSearchParams(location.search);
    const major=params.get('resultCategory') || '',minor=params.get('resultTopic') || '';
    const term=params.get('resultQuery')||'';
    if(major===category.value && minor===subcategory.value && term===find.value) return;
    find.value=term;
    updatePickers(mode,category,subcategory,major,minor);filterResults();
  }
  function sampleName(kind) {
    if (kind==='custom') return '自己的图片';
    return (realSamples[kind] || syntheticSamples[kind]).name;
  }
  function inputName(kind,key) {
    if (kind==='custom') return uploads[mode][key]?.name || '待选择';
    const sample=syntheticSamples[kind];
    if (mode==='single') return sampleName(kind);
    if (key==='fused') return sampleName(kind)+' · '+methods[methodSelect.value];
    if (!sample) return realSamples[kind].name;
    return sample[key+'Name'] || sample.name;
  }
  function syncMethod() {
    methodField.hidden=mode!=='fusion' || example==='custom';
    methodSelect.disabled=methodField.hidden;
    if(methodField.hidden) return;
    const choices=methodChoices(example);
    methodSelect.replaceChildren(...choices.map(value=>new Option(methods[value],value)));
    methodSelect.value=savedMethods[example] || choices[0];
  }
  const keys=()=>mode==='single' ? ['fused'] : ['ir','vis','fused'];
  let mode='fusion', example='farm', controller, latest, engineRequest, deferredLab;
  let engineAttempts=0, workerURL=lab.dataset.workerSrc;
  function loadEngine() {
    if(window.FusionMetrics) return Promise.resolve(window.FusionMetrics);
    message.textContent='正在加载指标计算组件…';
    if(engineRequest) return engineRequest;
    const script=document.createElement('script');
    const url=new URL(lab.dataset.workerSrc,document.baseURI);
    if(engineAttempts) url.searchParams.set('retry',String(engineAttempts));
    engineAttempts++;
    script.src=url.href;
    engineRequest=new Promise((resolve,reject)=>{
      const fail=()=>reject(Error('指标计算组件加载失败，请检查网络后点击「重新计算」。'));
      const timer=setTimeout(fail,20000);
      script.onload=()=>{
        clearTimeout(timer);
        if(!window.FusionMetrics){fail();return;}
        workerURL=script.src;
        resolve(window.FusionMetrics);
      };
      script.onerror=()=>{clearTimeout(timer);fail();};
      document.head.append(script);
    }).finally(()=>{script.onload=script.onerror=null;script.remove();engineRequest=null;});
    return engineRequest;
  }
  const builtInResults=new Map();
  const sampleData=JSON.parse($('#metric-sample-scores')?.textContent || '{}');
  for(const [exampleName,{prefix}] of Object.entries(realSamples)){
    const single=sampleData.samples?.[prefix+'/single'], fusion=sampleData.samples?.[prefix+'/fusion'];
    if(!single || !fusion) continue;
    const number=v=>v==='Infinity' ? Infinity : v==='-Infinity' ? -Infinity : v;
    const asScores=values=>Object.fromEntries(Object.entries(values).map(([id,v])=>[id,
      Array.isArray(v) ? v.map(number) : number(v)]));
    builtInResults.set('single/'+exampleName+'/',{values:asScores(single)});
    for(const method of methodChoices(exampleName)){
      const original=method===(exampleName==='farm'?'mean':'supplied');
      const sampleKey=prefix+(original?'':'-'+method)+'/fusion';
      const parts=sampleData.sources?.[sampleKey];
      const scores=original ? {...fusion,en:single.en,sd:single.sd,sf:single.sf,ag:single.ag} : sampleData.samples[sampleKey];
      // Only the original F can reuse single-image fixtures. A different
      // method has its own four statistics, checked against its own pixels.
      if(parts && scores && ['fmi-dct','fmi-wavelet','qcb','qcv','fsim','qp','en','sd','sf','ag'].every(key=>Number.isFinite(scores[key])))
        builtInResults.set('fusion/'+exampleName+'/'+method,{values:asScores(scores),bySource:asScores(parts)});
    }
  }
  function clearResults() {
    latest=null;exporter.disabled=true;info.textContent='';
    pairs.hidden=true;pairExport.disabled=true;pairs.querySelector('tbody').replaceChildren();
    for(const el of all('.measure-value strong')){
      el.textContent='—';el.removeAttribute('title');el.style.removeProperty('--value-chars');
    }
  }
  function drawPreview(canvas,image,maxSide) {
    const w=image?.naturalWidth || image?.width || 4,h=image?.naturalHeight || image?.height || 3;
    const scale=Math.min(1,maxSide/Math.max(w,h));
    canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
    if(!image) return;
    // The measurement protocol composites transparent pixels over white.
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
  }
  function preview(key,image,name) {
    const record=renders[key];
    record.image=image;
    record.card.querySelector('[data-enlarge]').disabled=!image;
    const {canvas,name:caption}=record;
    drawPreview(canvas,image,720);
    caption.textContent=name;caption.title=name;
  }
  const previewDialog=$('#metric-preview');
  let opener;
  all('[data-enlarge]').forEach(button=>button.addEventListener('click',()=>{
    const record=renders[button.dataset.enlarge], image=record.image;
    if(!image) return;
    const width=image.naturalWidth || image.width, height=image.naturalHeight || image.height;
    drawPreview(previewDialog.querySelector('canvas'),image,1600);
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
  const uploadedImages=new WeakMap();
  function decodeUpload(file) {
    let decoded=uploadedImages.get(file);
    if(!decoded){
      decoded=decodeFile(file).catch(error=>{uploadedImages.delete(file);throw error;});
      uploadedImages.set(file,decoded);
    }
    return decoded;
  }
  async function decodeFile(file) {
    if(file.size>20*1024*1024) throw Error('每张图最多 20 MB，请重新选择。');
    if(file.type && !/^image\/(png|jpeg|webp|bmp|x-ms-bmp)$/i.test(file.type)) throw Error('请选择 PNG、JPEG、WebP 或 BMP 图片。');
    const url=URL.createObjectURL(file);
    try {const image=new Image();image.src=url;await image.decode();return image;}
    catch{throw Error('无法解码 '+file.name+'，请重新选择图片。');}finally{URL.revokeObjectURL(url);}
  }
  function grayFrame(width,height,pixel) {
    const c=document.createElement('canvas');c.width=width;c.height=height;
    const ctx=c.getContext('2d'), frame=ctx.createImageData(width,height);
    for(let y=0;y<height;y++) for(let x=0;x<width;x++){
      const i=y*width+x, v=pixel(x,y,i), k=4*i;
      frame.data[k]=frame.data[k+1]=frame.data[k+2]=v;frame.data[k+3]=255;
    }
    ctx.putImageData(frame,0,0);return c;
  }
  function sceneImage(prefix,key) {
    const path='assets/metric-samples/'+prefix+'-'+key+'.png'+(sampleData.version ? '?v='+sampleData.version : '');
    if(!realImageCache.has(path)) {
      const image=new Image();image.src=path;
      const ready=new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{image.removeAttribute('src');reject();},20000);
        image.decode().then(()=>resolve(image),reject).finally(()=>clearTimeout(timer));
      });
      realImageCache.set(path,ready.catch(()=>{
        realImageCache.delete(path);
        throw Error('样例暂未加载成功，请重试或选择本地图片。');
      }));
    }
    return realImageCache.get(path);
  }
  async function exampleImage(key,signal) {
    const sample=syntheticSamples[example], method=methodSelect.value;
    if(sample) return grayFrame(256,192,analyticPixel(sample,mode==='single'?'single':key,method));
    const prefix=realSamples[example].prefix;
    if(key!=='fused' || mode==='single' || method==='supplied') return sceneImage(prefix,key);
    const sources=await Promise.all(['ir','vis'].map(role=>sceneImage(prefix,role)));
    if(signal.aborted) return null;
    const {naturalWidth:w,naturalHeight:h}=sources[0];
    const planes=await Promise.all(sources.map(async image=>{
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
      const rgba=ctx.getImageData(0,0,w,h).data, gray=new Uint8Array(w*h);
      for(let i=0,j=0;i<gray.length;i++,j+=4){
        // The TNO inputs are opaque grayscale. A future color sample still
        // uses exactly the same luminance and alpha calculation as an upload.
        if(rgba[j+3]!==255 || rgba[j]!==rgba[j+1] || rgba[j]!==rgba[j+2])
          return (await loadEngine()).grayscale(rgba,w,h);
        gray[i]=rgba[j];
      }
      return gray;
    }));
    if(signal.aborted) return null;
    const combine=fusionOperator(method);
    return grayFrame(w,h,(_x,_y,i)=>combine(planes[0][i],planes[1][i]));
  }
  async function calculate(images,width,height,signal,onPartial,bySource) {
    const readPlanes=()=>images.map(image=>{
      const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
      return window.FusionMetrics.readGray(canvas,image);
    });
    if(window.Worker){
      const bitmaps=[];
      let worker, evaluationFailed=false;
      try{
        let payload,transfer;
        if(window.OffscreenCanvas && window.createImageBitmap){
          for(const image of images){bitmaps.push(await createImageBitmap(image));if(signal.aborted) throw Error('已切换图像');}
          payload={images:bitmaps,progress:true};transfer=bitmaps;
        }else{
          const planes=readPlanes();
          payload={planes,width,height,progress:true};transfer=planes.map(plane=>plane.buffer);
        }
        payload.reportFusedStats=images.length===3;
        worker=new Worker(workerURL);
        return await new Promise((resolve,reject)=>{
          const abort=()=>reject(Error('已切换图像'));
          signal.addEventListener('abort',abort,{once:true});
          worker.onmessage=({data})=>{
            if(signal.aborted) return;
            if(data.partial){onPartial(data.partial);return;}
            signal.removeEventListener('abort',abort);
            if(data.error){evaluationFailed=true;reject(Error(data.error));return;}
            if(data.bySource) Object.assign(bySource,data.bySource);
            resolve(data.values);
          };
          worker.onerror=e=>{e.preventDefault();signal.removeEventListener('abort',abort);reject(Error('后台计算不可用'));};
          worker.postMessage(payload,transfer);
        });
      }catch(error){if(signal.aborted || evaluationFailed) throw error;}
      finally{worker?.terminate();bitmaps.forEach(b=>b.close());}
    }
    const planes=readPlanes(), basic=window.FusionMetrics.measureBase(planes,width,height,bySource);
    if(planes.length===3) Object.assign(basic,window.FusionMetrics.fusedStatistics(planes[2],width,height));
    onPartial(basic);
    await new Promise(resolve=>setTimeout(resolve,0));
    if(signal.aborted) throw Error('已切换图像');
    return window.FusionMetrics.finishPage(planes,width,height,basic,onPartial,signal);
  }
  async function run() {
    deferredLab?.disconnect();deferredLab=null;
    controller?.abort();controller=new AbortController();const {signal}=controller;
    clearResults();message.textContent='正在读取图片…';
    $('#metric-retry').hidden=true;
    const slots=keys(), files=uploads[mode];
    try{
      const inputs=await Promise.all(slots.map(async key=>{
        const source=example==='custom' ? files[key] : [mode,example,key,key==='fused' ? methodSelect.value : ''].join('/');
        const label=example!=='custom' && key==='fused' ? sampleName(example) : inputName(example,key);
        if(renders[key].source!==source){
          renders[key].source=source;
          preview(key,null,label);
        }
        const image=example==='custom' ? (files[key] ? await decodeUpload(files[key]) : null) : await exampleImage(key,signal);
        if(signal.aborted) return null;
        if(renders[key].image!==image || renders[key].name.textContent!==label) preview(key,image,label);
        return image;
      }));
      if(signal.aborted) return;
      if(inputs.some(i=>!i)){message.textContent=mode==='single'?'请选择一张图。':'请依次选齐 IR、VIS 和融合图。';return;}
      const dims=inputs.map(i=>[i.naturalWidth||i.width,i.naturalHeight||i.height]);
      const [w,h]=dims[0];
      if(dims.some(([x,y])=>x!==w||y!==h)) throw Error('尺寸不一致：'+slots.map((k,i)=>({ir:'IR',vis:'VIS',fused:'F'})[k]+' '+dims[i].join('×')).join('，')+'。请换成同尺寸配准图。');
      const limit=mode==='single'?16000000:4000000;
      if(w*h>limit) throw Error('当前模式每张最多 '+(limit/10000)+' 万像素，请裁剪后重新选择。');
      info.textContent=(example==='custom' ? slots.map(k=>files[k].name).join(' / ') : inputName(example,'fused'))+' · '+w+' × '+h+' px';
      const cacheKey=example==='custom' ? null : [mode,example,methodField.hidden?'':methodSelect.value].join('/');
      const cached=builtInResults.get(cacheKey),skipped=new Set(cached?.skipped);
      if(!cached){
        await loadEngine();
        if(signal.aborted) return;
        message.textContent='正在计算…';
        if(mode==='fusion'){
          if(!window.MMIFusionPerceptual.supportsFullTransform(w,h)){
            for(const id of ['qcb','qcv']) skipped.add(id);
            if(Math.min(w,h)>=3) for(const id of ['fmi-dct','fmi-wavelet']) skipped.add(id);
          }
          if(!window.MMIFusionVisual.supportsTransform(w,h)) skipped.add('fsim');
          if(Math.min(w,h)>=2 && !window.MMIFusionFusionAudit.supportsPhase(w,h)) skipped.add('qp');
        }
      }
      const fields=resultCards(mode).map(card=>[card.querySelector('strong'),card.dataset.metricId.toLowerCase()]);
      const renderValues=(values,partial=false)=>{
        for(const [node,key] of fields){
          const value=values[key];
          if(value===undefined && partial) continue;
          if(value===undefined || Number.isNaN(value)) throw Error('未能计算 '+key+'，请重试。');
          node.textContent=resultValue(value,skipped.has(key)).text;
          node.style.setProperty('--value-chars',String(node.textContent.length));
          if(Number.isFinite(value)) node.title=String(value);
        }
      };
      // Built-in pixels are deterministic. Revisiting a sample can reuse its scores.
      const bySource=cached?.bySource ?? {};
      const values=cached?.values ?? await calculate(inputs,w,h,signal,partial=>{
        if(signal.aborted) return;
        renderValues(partial,true);
        const count=Object.keys(partial).length;
        const detail=fields.length-count===1 ? (mode==='fusion' ? '正在计算相位一致性（QP）' : '正在评估自然图像质量（BRISQUE）') : '正在计算其余指标';
        message.textContent='已计算 '+count+' / '+fields.length+' 项，'+detail+'…';
      },bySource);
      if(signal.aborted) return;
      renderValues(values);
      const modelUnavailable=values.brisque==='model-unavailable';
      if(cacheKey && !cached && !modelUnavailable) builtInResults.set(cacheKey,{values,bySource,skipped});
      $('#metric-retry').hidden=!modelUnavailable;
      latest={mode,example,method:methodField.hidden?'':methodSelect.value,width:w,height:h,inputs:Object.fromEntries(slots.map(key=>[key,inputName(example,key)])),values,bySource,skipped};
      if(mode==='fusion')showSourceRows(latest);
      exporter.disabled=false;
      const missing=fields.filter(([,k])=>values[k]===null && !skipped.has(k)).length;
      const obtained=fields.filter(([,k])=>resultValue(values[k],skipped.has(k)).numeric).length;
      message.textContent='共 '+fields.length+' 项，'+obtained+' 项有数值。'+
        (modelUnavailable?'BRISQUE 模型未加载，可重试；其他结果可导出。':'')+
        (missing?missing+' 项因图像内容或窗口尺寸无定义。':'')+
        (skipped.size?skipped.size+' 项超过全图变换的尺寸上限，可在对应指标的计算说明中查看支持范围。':'');
    }catch(error){
      if(signal.aborted) return;
      message.textContent=error.message || '无法处理这组图，请重试。';
      $('#metric-retry').hidden=false;
    }
  }
  function refreshMode(startCalculation=true) {
    lab.dataset.mode=mode;
    const single=mode==='single';
    $('.measure-quick').hidden=single;
    all('[data-metric-mode]').forEach(b=>{
      b.disabled=false;
      b.setAttribute('aria-pressed',String(b.dataset.metricMode===mode));
    });
    find.value='';
    updatePickers(mode,category,subcategory);
    filterResults();
    for(const key of ['ir','vis']) renders[key].card.hidden=single;
    const imageRole=single?'评估图像':'融合图 F';
    renders.fused.card.querySelector('strong').textContent=imageRole;
    renders.fused.card.querySelector('[data-enlarge]').setAttribute('aria-label','放大'+imageRole);
    renders.fused.card.querySelector('input').setAttribute('aria-label','选择'+imageRole);
    const optionGroup=(label,ids)=>{
      const group=document.createElement('optgroup');group.label=label;
      group.append(...ids.map(id=>new Option(sampleName(id),id)));return group;
    };
    select.replaceChildren(optionGroup('实拍样例',Object.keys(realSamples)),
      optionGroup('合成样例',Object.keys(syntheticSamples).filter(id=>!single||!syntheticSamples[id].fusionOnly)),
      new Option(sampleName('custom'),'custom'));
    example=selected[mode]||'farm';select.value=example;syncMethod();
    const count=all('[data-result-group="'+mode+'"]').length;
    $('#metric-hint').textContent=single?'每张最多 1600 万像素。选择图片后自动计算 '+count+' 项指标。':'三张图需完成配准，宽高一致。每张最多 400 万像素，选齐后计算 '+count+' 项融合对照指标，同时报告融合图的 '+fusedStats.querySelectorAll('.measure-value').length+' 项单图统计。';
    if(startCalculation) run();
  }
  all('[data-metric-mode]').forEach(button=>button.addEventListener('click',()=>{
    if(mode===button.dataset.metricMode) return;
    mode=button.dataset.metricMode;refreshMode();writeExperiment();
  }));
  select.addEventListener('change',()=>{selected[mode]=example=select.value;syncMethod();writeExperiment();run();});
  methodSelect.addEventListener('change',()=>{savedMethods[example]=methodSelect.value;writeExperiment();run();});
  function takeUpload(input){
    uploads[mode][input.dataset.metricFile]=input.files[0];
    input.value='';
  }
  all('[data-metric-file]').forEach(input=>input.addEventListener('change',()=>{
    if(!input.files.length) return;
    takeUpload(input);
    selected[mode]=example='custom';select.value='custom';syncMethod();writeExperiment();run();
  }));
  $('#metric-retry').addEventListener('click',run);
  const guide=document.getElementById('metric-guide');
  const query=guide.querySelector('#metric-formula-query');
  const guideMode=guide.querySelector('#metric-formula-mode');
  const guideCategory=guide.querySelector('#metric-formula-category');
  const guideTopic=guide.querySelector('#metric-formula-subcategory');
  const guideLink=$('.measure-result-tools a');
  // 预先记录每项所属的三级分组，筛选时只遍历一次指标，不再逐组扫描公式节点。
  const groups=new Map([...guide.querySelectorAll('.definition-mode,.definition-category,.definition-subcategory')]
    .map(node=>[node,{node,label:node.querySelector('small'),count:0}]));
  const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[\s_/-]+/g,'');
  const definitions=[...guide.querySelectorAll('.measure-definition')].map(item=>{
    const parents=['.definition-mode','.definition-category','.definition-subcategory'].map(selector=>groups.get(item.closest(selector)));
    const mode=parents[0].node.dataset.mode,category=parents[1].node.dataset.category,topic=parents[2].node.dataset.subcategory;
    return {item,category,topic,mode,parents,
      text:normalize([item.querySelector('summary').textContent,item.querySelector('.measure-aliases')?.textContent,category,topic].join(' '))};
  });
  const definitionIndex=new Map(definitions.map(entry=>[entry.item.id.slice('definition-'.length),entry]));
  const exactTerms=new Map([...definitionIndex].map(([id,item])=>[normalize(id),item]));
  function metricMatcher(text,exact=false) {
    // 复制表头时常用空格、制表符或斜杠分隔。只拆分已知简称，保留英文全称和 Q^{AB/F}。
    const terms=text.normalize('NFKC').split(/[,、;]/).flatMap(part=>{
      const term=normalize(part);
      if(!term)return [];
      if(exactTerms.has(term))return [term];
      const ids=part.split(/[\s+/|]+/).map(normalize).filter(Boolean);
      return ids.length>1 && ids.every(id=>exactTerms.has(id)) ? ids : [term];
    });
    return item=>!terms.length || terms.some(term=>
      (exact || terms.length>1) && exactTerms.has(term) ? exactTerms.get(term)===item : item.text.includes(term));
  }
  function filterDefinitions(){
    const match=metricMatcher(query.value,Boolean(guideMode.value));
    for(const group of groups.values())group.count=0;
    let count=0;
    for(const entry of definitions){
      const applicable=guideMode.value==='combined'
        ? entry.mode==='fusion' || extraIds.has(entry.item.id.slice('definition-'.length))
        : !guideMode.value || entry.mode===guideMode.value;
      const hidden=Boolean(!applicable
        || (guideCategory.value && entry.category!==guideCategory.value)
        || (guideTopic.value && entry.topic!==guideTopic.value) || !match(entry));
      if(entry.item.hidden!==hidden)entry.item.hidden=hidden;
      if(hidden)continue;
      count++;
      for(const group of entry.parents)group.count++;
    }
    for(const group of groups.values())setGroupCount(group,group.count);
    guide.querySelector('#metric-formula-count').textContent='共 '+count+' 项';
    guide.querySelector('.definition-empty').hidden=count!==0;
  }
  function setGuide(selectedMode='',major='',minor='',term=''){
    query.value=term;guideMode.value=selectedMode;
    updatePickers(selectedMode,guideCategory,guideTopic,major,minor);filterDefinitions();
  }
  function readGuide(){
    const params=new URLSearchParams(location.search);
    const group=params.get('formulaMode');
    setGuide(['single','fusion','combined'].includes(group)?group:'',params.get('formulaCategory'),params.get('formulaTopic'),params.get('formula')||'');
  }
  function guideURL(group=guideMode.value,major=guideCategory.value,minor=guideTopic.value,term=query.value){
    const url=new URL(location.href);
    for(const [key,value] of Object.entries({formula:term,formulaMode:group,formulaCategory:major,formulaTopic:minor})) setParam(url,key,value);
    return url;
  }
  function updateGuideLink(){
    const url=guideURL(guideResultMode(),category.value,subcategory.value,find.value);
    url.hash=guide.id;guideLink.href=url.href;
  }
  function guideResultMode(){
    return mode==='fusion' && !category.value && !subcategory.value ? 'combined' : mode;
  }
  function rememberGuide(){
    const url=guideURL();url.hash='metric-guide';replaceLocation(url);
  }
  guide.querySelector('.definition-tools').hidden=false;
  bindSearch(query,()=>{filterDefinitions();rememberGuide();});
  guideMode.addEventListener('change',()=>{updatePickers(guideMode.value,guideCategory,guideTopic,guideCategory.value,guideTopic.value);filterDefinitions();rememberGuide();});
  guideCategory.addEventListener('change',()=>{updatePickers(guideMode.value,guideCategory,guideTopic,guideCategory.value);filterDefinitions();rememberGuide();});
  guideTopic.addEventListener('change',()=>{filterDefinitions();rememberGuide();});
  guide.querySelector('#metric-formula-reset').addEventListener('click',()=>{setGuide();rememberGuide();query.focus();});
  guideLink.addEventListener('click',event=>{
    if(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setGuide(guideResultMode(),category.value,subcategory.value,find.value);
    if(guideLink.href!==location.href) history.pushState(null,'',guideLink.href);
    currentQuery=location.search;
    query.focus({preventScroll:true});guide.scrollIntoView({block:'start'});
  });
  readGuide();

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
    if(item.hidden){setGuide();replaceLocation(guideURL());}
    item.open=true;
    if(scroll) requestAnimationFrame(()=>item.scrollIntoView({block:'start'}));
  }
  // The same fragment won't fire hashchange a second time. This includes
  // links created later in quick search, after it retains the lab's query.
  document.addEventListener('click',event=>{
    if(event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link=event.target.closest?.('a[href]');
    if(link && !link.target && link.hash.startsWith('#definition-') && link.href===location.href) revealDefinition(link.hash,true);
  });
  function revealResult(hash){
    const card=document.getElementById(hash.slice(1));
    if(!card?.classList.contains('measure-value')) return false;
    if(!card.closest('[hidden]')) return false;
    const targetMode=card.dataset.resultGroup || card.dataset.resultExtra;
    if(mode!==targetMode){
      mode=targetMode;
      refreshMode();writeExperiment();
    }else{
      find.value='';
      updatePickers(mode,category,subcategory);
      filterResults();writeExperiment();
    }
    return true;
  }
  $('.measure-quick').addEventListener('click',event=>{
    const link=event.target.closest('a[href]');
    if(link && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) revealResult(link.hash);
  });
  function openFragment(){
    if(revealResult(location.hash)) document.getElementById(location.hash.slice(1)).scrollIntoView();
    else revealDefinition(location.hash,true);
  }
  addEventListener('hashchange',openFragment);
  addEventListener('popstate',()=>{
    if(currentQuery===location.search) return;
    currentQuery=location.search;
    if(readExperiment()) refreshMode();
    readResultFilters();
    readGuide();openFragment();
  });
  const safe=value=>/^[\s]*[=+@-]/.test(value)?"'"+value:value;
  function downloadCSV(rows,name) {
    const escape=value=>'"'+String(value).replaceAll('"','""')+'"';
    const blob=new Blob(['\uFEFF'+rows.map(r=>r.map(escape).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;
    link.download=name+'.csv';
    link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  exporter.addEventListener('click',()=>{
    if(!latest) return;
    const {values,skipped,width,height,inputs,mode,example,method}=latest;
    const ids=resultCards(mode).sort((a,b)=>a.dataset.exportIndex-b.dataset.exportIndex).map(el=>el.dataset.metricId);
    const cols=['mode','IR','VIS','F','width','height',...ids];
    const row=[mode,safe(inputs.ir||''),safe(inputs.vis||''),safe(inputs.fused),width,height,...ids.map(id=>resultValue(values[id.toLowerCase()],skipped.has(id.toLowerCase())).csv)];
    downloadCSV([cols,row],['mmifusion',mode,...(method?[example,method]:[]),'metrics'].join('-'));
  });
  pairExport.addEventListener('click',()=>{
    if(latest?.mode!=='fusion')return;
    const {inputs,width,height,example,method}=latest;
    const cols=['metric','IR_F','VIS_F','combined','aggregation','IR','VIS','F','width','height'];
    const rows=sourceRows(latest).map(({id,rule,scores})=>[id,...scores.map(v=>resultValue(v).csv),rule,
      safe(inputs.ir),safe(inputs.vis),safe(inputs.fused),width,height]);
    downloadCSV([cols,...rows],['mmifusion',example,method,'source-pairs'].filter(Boolean).join('-'));
  });

  readExperiment();
  // 慢网时先恢复链接，再按实际操作覆盖选项。不要在更新下拉列表时丢掉已经选中的图片。
  const lastInput=lab.dataset.lastInput;
  if(lastInput){
    const files=all('[data-metric-file]').filter(input=>input.files.length);
    if(methodSelect.hasAttribute('data-early-edit') || files.some(input=>input.dataset.metricFile!=='fused'))mode='fusion';
    files.forEach(takeUpload);
    if(files.length && lastInput.startsWith('metric-file'))selected[mode]='custom';
    else{
      if(select.hasAttribute('data-early-edit') || !selected[mode] || selected[mode]==='custom')selected[mode]=select.value;
      if(methodSelect.hasAttribute('data-early-edit'))savedMethods[selected[mode]]=methodSelect.value;
    }
    delete lab.dataset.lastInput;
    all('[data-early-edit]').forEach(field=>field.removeAttribute('data-early-edit'));
  }
  // 直接查公式时暂不读取样例图片。
  const readingGuide=!lastInput && guide.contains(document.getElementById(location.hash.slice(1))) && 'IntersectionObserver' in window;
  refreshMode(!readingGuide);
  readResultFilters();
  if(lastInput)writeExperiment();
  openFragment();
  if(readingGuide){
    const headerHeight=document.querySelector('.navigation-surface')?.offsetHeight || 0;
    deferredLab=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)) run();
    },{rootMargin:'-'+headerHeight+'px 0px 0px'});
    requestAnimationFrame(()=>deferredLab?.observe(lab));
  }
})();

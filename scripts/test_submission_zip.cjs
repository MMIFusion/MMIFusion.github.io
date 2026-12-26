// Verify portable manuscript package recovery in Node using the same ZIP library
// shipped to browsers. The publishing site and WeChat credentials are not needed.
'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const root=path.resolve(__dirname,'..');
const JSZip=require('../assets/submission-export-vendor/jszip-3.10.1.min.js');
const context={window:{JSZip},document:{currentScript:{src:'https://mmifusion.github.io/assets/submission-export.js'}},
  location:new URL('https://mmifusion.github.io/submit.html'),URL,Blob,Uint8Array,Uint32Array,DataView,TextEncoder,TextDecoder,setTimeout};
for(const name of ['submission-render.js','submission-export.js'])
  vm.runInNewContext(fs.readFileSync(path.join(root,'assets',name),'utf8'),context);
const {importZip,run,wechatUrl}=context.window.SubmissionExport;
const png=fs.readFileSync(path.join(root,'assets/favicon.png'));
async function sample(overrides={}) {
  const zip=new JSZip();
  const manifest={format:'mmifusion-submission',version:1,mode:'markdown',source:'source.md',theme:'journal',title:'图像融合实验',author:'作者',
    imageUrls:{a:'https://mmbiz.qpic.cn/mmbiz_png/sample/640'},
    assets:[{id:'a',name:'实验原图.png',mime:'image/png',size:png.length,path:'media/a.png',aliases:['原图.png']}],
    illustrations:[{path:'images/image-001.png',mime:'image/png',size:png.length,source:'https://mmifusion.github.io/assets/favicon.png'}],...overrides};
  for(const [name,content] of Object.entries({'manifest.json':JSON.stringify(manifest),'source.md':'## 实验\n![图](media/a.png)\n$x^2$','media/a.png':png,'images/image-001.png':png})) zip.file(name,content,{createFolders:false});
  return new Blob([await zip.generateAsync({type:'uint8array',compression:'DEFLATE'})],{type:'application/zip'});
}
(async()=>{
  const pkg=await sample(),draft=await importZip(pkg);
  assert.equal(draft.author,'作者');assert.equal(draft.affiliation,'');assert.equal(draft.theme,'journal');assert.equal(draft.mode,'markdown');
  const unsigned=await importZip(await sample({author:undefined}));
  assert.equal(unsigned.author,'');assert.equal(unsigned.affiliation,'');
  const defaultType={font:'theme',size:'theme',color:'theme'};
  const defaultHeading={style:'theme',align:'theme',numbering:'theme',...defaultType};
  const asJSON=value=>JSON.parse(JSON.stringify(value));
  const defaults={h1:defaultHeading,h2:defaultHeading,h3:defaultHeading,h4:defaultHeading,body:defaultType,paper:{pattern:'theme',color:'theme'}};
  assert.deepEqual(asJSON(draft.headingStyles),defaults,'an older package follows its theme');
  const headingStyles={h1:{style:'underline',align:'center',numbering:'none',font:'serif',size:37,color:'#342c62'},
    h2:{...defaultType,style:'sidebar',align:'left',numbering:'chinese'},h3:{...defaultType,style:'band',align:'right',numbering:'decimal'},
    h4:{...defaultType,style:'badge',align:'theme',numbering:'none'},body:{font:'sans',size:19,color:'#115522'},paper:{pattern:'diagonal',color:'#227799'},
    qa:{look:'bubble',color:'#294590'},image:{look:'film',color:'theme'},quote:{look:'ticket',color:'#158a83'},divider:{look:'points',color:'theme'}};
  const malformed=await importZip(await sample({headingStyles:{h2:{style:'url(fake)',align:'right',numbering:[],size:'200',color:'url(unsafe)'},
    h4:null,h5:{style:'plain'},paper:{color:'red',pattern:'url(fake)'},body:{font:'constructor',size:false}}}));
  assert.deepEqual(asJSON(malformed.headingStyles),{...defaults,h2:{...defaultHeading,align:'right'}});
  const missing=await importZip(await sample({headingStyles:42}));assert.deepEqual(asJSON(missing.headingStyles),defaults);
  assert.equal(draft.source,'## 实验\n![图](media/a.png)\n$x^2$');
  assert.deepEqual(asJSON(draft.sources),{markdown:draft.source},'v1 archives can still contain a single original');
  await assert.rejects(importZip(await sample({mode:'html',source:'source.md'})),/版本或内容/);
  await assert.rejects(importZip(await sample({alternateSource:'article.html'})),/原稿目录/);
  await assert.rejects(importZip(await sample({alternateSource:'source-html.txt'})),/缺少或无法读取/);
  assert.equal(draft.assets[0].path,'media/a.png');assert.equal(draft.assets[0].name,'实验原图.png');
  assert.equal(draft.assets[0].blob.type,'image/png');assert.deepEqual(Buffer.from(await draft.assets[0].blob.arrayBuffer()),png);
  assert.ok(draft.assets[1].aliases.includes('assets/favicon.png'));
  assert.equal(draft.imageUrls.a,'https://mmbiz.qpic.cn/mmbiz_png/sample/640');
  await assert.rejects(importZip(await sample({version:100})),/版本|内容/);
  await assert.rejects(importZip(pkg.slice(0,-8)),/ZIP|不完整/);
  const corrupted=Buffer.from(await pkg.arrayBuffer());
  let entry=corrupted.readUInt32LE(corrupted.length-22+16);
  while(corrupted.readUInt32LE(entry)===0x02014b50){
    const nameSize=corrupted.readUInt16LE(entry+28);
    const name=corrupted.toString('utf8',entry+46,entry+46+nameSize);
    if(name==='media/a.png'){corrupted[entry+16]^=1;break;}
    entry+=46+nameSize+corrupted.readUInt16LE(entry+30)+corrupted.readUInt16LE(entry+32);
  }
  await assert.rejects(importZip(new Blob([corrupted])),/校验/);

  // Drive the real export paths with an image-free body and one original upload.
  // A local image name containing Chinese must survive in metadata, but never
  // require a filename encoding convention from the user's unzip utility.
  const element={attributes:[],outerHTML:'<article>便携稿件</article>',querySelector:()=>null,querySelectorAll:()=>[]};
  let downloads=0;
  context.document.implementation={createHTMLDocument:()=>({importNode:e=>e})};
  context.document.body={append(){}};
  context.document.createElement=()=>({click(){downloads++;},remove(){}});
  context.setTimeout=(fn,delay)=>setTimeout(fn,delay).unref();
  context.window.SubmissionRender.toMarkdown=()=>draft.source;
  const htmlSource='<p style="margin: 7px 0">便携稿件</p>';
  const portable={...draft,author:'林雨',affiliation:'材料学院',headingStyles,source:'便携稿件',sources:{html:htmlSource},element,assets:[{id:'照片',name:'场景原始照片.png',path:'media/行人.png',blob:new Blob([png],{type:'image/png'})}]};
  // Normal repeated figures, with a small test-only limit instead of a large
  // real payload. Raw bytes fit this limit but two base64 copies do not.
  const copyWindow={...context.window};
  const budgetContext={...context,window:copyWindow,navigator:{},FileReader:class{
    readAsDataURL(){this.result='data:image/png;base64,'+png.toString('base64');this.onload();}
  }};
  const exporter=fs.readFileSync(path.join(root,'assets/submission-export.js'),'utf8');
  const smallExporter=exporter.replace('expanded: 128*MiB','expanded: '+(2*png.length));
  assert.notEqual(smallExporter,exporter);
  vm.runInNewContext(smallExporter,budgetContext);
  const figure=()=>({dataset:{assetId:'照片'},alt:'小图',getAttribute:()=>'',setAttribute(){}});
  const bodyWithFigures={...element,querySelectorAll:s=>s==='img'?[figure(),figure()]:[]};
  await assert.rejects(copyWindow.SubmissionExport.run('copy',{...portable,element:bodyWithFigures}),/内嵌图片超过/);
  for(const kind of ['zip','bridge']){
    const result=await run(kind,portable),bundle=await JSZip.loadAsync(await result.blob.arrayBuffer());
    const names=Object.keys(bundle.files),manifest=JSON.parse(await bundle.file('manifest.json').async('string'));
    assert.match(result.name,/^\d{8}-林雨-材料学院-投稿包\.zip$/);
    assert.ok(names.every(n=>/^[\w./-]+$/.test(n)));
    assert.deepEqual(names.sort(),['README.txt','article.html','article.md','editor/html.txt','manifest.json','media/upload-001.png']);
    assert.equal(manifest.source,'article.md');
    assert.equal(manifest.bundle,'full');
    assert.equal(manifest.author,portable.author);assert.equal(manifest.affiliation,portable.affiliation);
    assert.deepEqual(manifest.headingStyles,headingStyles);
    assert.equal(manifest.assets[0].path,'media/upload-001.png');
    assert.equal(manifest.assets[0].name,'场景原始照片.png');
    const opened=await importZip(result.blob);
    assert.equal(opened.source,portable.source);
    assert.deepEqual(asJSON(opened.sources),{markdown:portable.source,html:htmlSource});
    assert.equal(opened.author,portable.author);assert.equal(opened.affiliation,portable.affiliation);
    assert.deepEqual(asJSON(opened.headingStyles),headingStyles);
    assert.ok(opened.assets[0].aliases.includes('media/行人.png'));
    assert.deepEqual(Buffer.from(await opened.assets[0].blob.arrayBuffer()),png);
  }
  assert.equal(downloads,1);
  // Duplicate uploads keep independent captions, source IDs and paths for editing.
  const duplicate={...portable.assets[0],id:'second',name:'不同图注.png',path:'media/second.png',blob:new Blob([png],{type:'image/png'})};
  const different={...duplicate,id:'third',path:'media/third.png',blob:new Blob([Buffer.concat([png.subarray(0,-1),Buffer.from([png.at(-1)^1])])],{type:'image/png'})};
  const shared=await run('bridge',{...portable,assets:[...portable.assets,duplicate,different]});
  const sharedZip=await JSZip.loadAsync(await shared.blob.arrayBuffer(),{checkCRC32:true});
  const inventory=JSON.parse(await sharedZip.file('manifest.json').async('string'));
  assert.equal(Object.keys(sharedZip.files).filter(n=>n.startsWith('media/')).length,2);
  assert.equal(inventory.assets[0].path,inventory.assets[1].path);
  assert.notEqual(inventory.assets[0].path,inventory.assets[2].path,'same length is insufficient for deduplication');
  const restored=await importZip(shared.blob);
  assert.equal(restored.assets[1].name,duplicate.name);assert.equal(restored.assets[1].path,duplicate.path);
  assert.equal(restored.assets[1].id,duplicate.id);assert.equal(restored.assets[1].blob,restored.assets[0].blob);
  inventory.assets[1].sharedWith='unrelated';
  sharedZip.file('manifest.json',JSON.stringify(inventory));
  await assert.rejects(importZip(new Blob([await sharedZip.generateAsync({type:'uint8array'})])),/重复图片/);
  const headerElement={...element,querySelector:s=>s==='[data-submission-meta]'?{}:null};
  const withHeader=await run('bridge',{...portable,element:headerElement});
  const headerZip=await JSZip.loadAsync(await withHeader.blob.arrayBuffer());
  assert.equal(await headerZip.file('article.md').async('string'),draft.source+'\n\n'+portable.source);
  assert.equal((await importZip(withHeader.blob)).source,portable.source,'the reader title does not reappear in the editor');
  assert.ok(!headerZip.file('editor/markdown.txt'));
  const markdown='自定义标题\n==========\n\n这是[代码][repo]。\n\n[repo]: https://github.com/MMIFusion\n';
  const fromHtml=await run('bridge',{...portable,mode:'html',source:htmlSource,sources:{markdown}});
  const reopened=await importZip(fromHtml.blob);
  assert.equal(reopened.mode,'html');assert.deepEqual(asJSON(reopened.sources),{html:htmlSource,markdown});
  // Reserved filename characters are only transformed in the public filename.
  const tricky={...portable,author:'Warren/伟',affiliation:'视觉:融合?实验室'};
  const escaped=await run('bridge',tricky);
  assert.match(escaped.name,/^\d{8}-Warren.*伟-视觉.*融合.*实验室-投稿包\.zip$/);
  assert.doesNotMatch(escaped.name,/[\\/:*?"<>|]/);
  const originalByline=await importZip(escaped.blob);
  assert.equal(originalByline.author,tricky.author);assert.equal(originalByline.affiliation,tricky.affiliation);
  const long=await run('bridge',{...portable,author:'研究者'.repeat(50),affiliation:'联合实验室'.repeat(50)});
  assert(Buffer.byteLength(long.name,'utf8')<=255);assert(long.name.endsWith('-投稿包.zip'));
  const incomplete={...portable,element:{...element,querySelectorAll:s=>s.includes('data-missing-image')?[{dataset:{missingImage:'模型图'}}]:[]}};
  for(const kind of ['markdown','html']) await assert.rejects(run(kind,incomplete),/未知的导出格式/);
  const partial=await run('bridge',incomplete);
  const partialZip=await JSZip.loadAsync(await partial.blob.arrayBuffer());
  assert.equal(JSON.parse(await partialZip.file('manifest.json').async('string')).missing[0].label,'模型图');
  assert.match(await partialZip.file('README.txt').async('string'),/图片待补充 模型图/);
  assert.equal(downloads,1);
  assert.equal(wechatUrl('https://mmbiz-qpic.qpic.cn/example/640'),'https://mmbiz-qpic.qpic.cn/example/640');
  assert.equal(wechatUrl('https://mmbiz-qpic.qpic.cn.example.com/example/640'),'');
  console.log('PASS submission ZIP: both articles, exact originals, deduplication, bridge transfer, legacy imports, missing images and CRC validation.');
})().catch(error=>{console.error(error);process.exitCode=1;});

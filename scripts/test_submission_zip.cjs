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
  location:new URL('https://mmifusion.github.io/submit.html'),URL,Blob,Uint8Array,Uint32Array,DataView,TextDecoder,setTimeout};
vm.runInNewContext(fs.readFileSync(path.join(root,'assets/submission-export.js'),'utf8'),context);
const {importZip}=context.window.SubmissionExport;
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
  assert.equal(draft.author,'作者');assert.equal(draft.theme,'journal');assert.equal(draft.mode,'markdown');
  assert.equal(draft.source,'## 实验\n![图](media/a.png)\n$x^2$');
  assert.equal(draft.assets[0].path,'media/a.png');assert.equal(draft.assets[0].name,'实验原图.png');
  assert.equal(draft.assets[0].blob.type,'image/png');assert.deepEqual(Buffer.from(await draft.assets[0].blob.arrayBuffer()),png);
  assert.ok(draft.assets[1].aliases.includes('assets/favicon.png'));
  assert.equal(draft.imageUrls.a,'https://mmbiz.qpic.cn/mmbiz_png/sample/640');
  await assert.rejects(importZip(await sample({version:100})),/版本|内容/);
  await assert.rejects(importZip(pkg.slice(0,-8)),/ZIP|不完整/);
  console.log('PASS submission ZIP: restores original source, local images, downloaded remote assets, WeChat links and metadata; detects incomplete or unknown packages.');
})().catch(error=>{console.error(error);process.exitCode=1;});

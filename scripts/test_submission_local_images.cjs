const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const JSZip=require('../assets/submission-export-vendor/jszip-3.10.1.min.js');

module.exports=async function testLocalImages(page){
  const file=page.locator('#sub-file'),images=page.locator('#sub-images'),preview=page.locator('#sub-preview');
  const bitmap=await fs.readFile(path.join(__dirname,'../assets/favicon.png'));
  const uploadImage=()=>images.setInputFiles({name:'实验 图.png',mimeType:'image/png',buffer:bitmap});
  async function open(name,source){
    await file.setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(source)});
    await page.waitForFunction(s=>document.querySelector('#sub-source').value===s &&
      document.querySelector('#sub-preview').getAttribute('aria-busy')==='false',source);
  }
  async function pictures(count){
    await page.waitForFunction(n=>document.querySelector('#sub-preview').getAttribute('aria-busy')==='false' &&
      document.querySelectorAll('#sub-preview img[src^="blob:"]').length===n &&
      !document.querySelector('#sub-preview [data-missing-image]'),count);
  }
  for(const [name,source] of [
    ['draft.md','![实验标题](<images/实验 图.png> "保留图注")\n\n结果分析'],
    ['draft.html',"<p>结果分析</p><img src='images/%E5%AE%9E%E9%AA%8C%20%E5%9B%BE.png?v=1' width='27'>"],
  ]){
    await open(name,source);await uploadImage();await pictures(1);
    assert.equal(await page.locator('#sub-source').inputValue(),source,'repair the original image in place');
  }
  await open('code.md','命名示例：`"实验 图.png"`');await uploadImage();await pictures(1);
  assert.match(await page.locator('#sub-source').inputValue(),/!\[实验 图\.png\]\(media\//,'prose and code do not suppress inserting a new image');

  await open('clipboard.md','待替换的原稿');
  await page.evaluate(async()=>{
    const source=document.querySelector('#sub-source');
    window.SubmissionSource.setSelection(0,source.value.length);
    const data=new DataTransfer(),blob=await (await fetch('assets/favicon.png')).blob();
    data.setData('text/html','<p>片段开头</p><img src="file:///editor/diagram.png" width="27" alt="示意图"><p>片段结尾</p>');
    data.setData('text/plain','片段开头 片段结尾');
    data.items.add(new File([blob],'image.png',{type:'image/png'}));
    source.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
  });
  const img=preview.getByAltText('示意图');
  await pictures(1);
  assert.equal(await img.evaluate(node=>node.style.width),'27px');
  assert.match(await preview.innerText(),/片段结尾/);
  assert.doesNotMatch(await page.locator('#sub-source').inputValue(),/file:\/\//);
  const download=page.waitForEvent('download');await page.locator('[data-sub-action="zip"]').first().click();
  const bytes=await fs.readFile(await (await download).path()),zip=await JSZip.loadAsync(bytes);
  const manifest=JSON.parse(await zip.file('manifest.json').async('string'));
  assert.equal(manifest.assets.length,1);assert.deepEqual(await zip.file(manifest.assets[0].path).async('nodebuffer'),bitmap);
  await open('reset.md','重新打开测试');
  await file.setInputFiles({name:'reopened.zip',mimeType:'application/zip',buffer:bytes});await pictures(1);
  assert.equal(await img.evaluate(node=>node.style.width),'27px');
};

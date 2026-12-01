const assert=require('node:assert/strict');
const {sourceField}=require('./submission_test_source.cjs');

module.exports=async function testPlainText(browser,base){
  const ctx=await browser.newContext({permissions:['clipboard-read','clipboard-write']});
  try{
    const page=await ctx.newPage();
    page.on('dialog',dialog=>dialog.accept());
    await page.goto(new URL('submission.html',base).href,{waitUntil:'domcontentloaded'});
    const copy=page.getByRole('button',{name:'复制为纯文本',exact:true});
    const title='正文标题',source=sourceField(page);
    const ready=()=>page.waitForFunction(()=>document.querySelector('[data-sub-action="text"]')?.disabled===false);
    const read=()=>page.evaluate(async()=>{
      const [item]=await navigator.clipboard.read();
      return {types:item.types,text:await(await item.getType('text/plain')).text()};
    });
    await ready();await page.locator('#sub-title').fill(title);await page.locator('#sub-author').fill('');
    await source.fill('# '+title+'\n\n## 学术资源\n\n带有**重点**和[原文](https://example.org/secret)的段落。\n\n3. 第一项\n4. 第二项\n\n| 栏目 | 说明 |\n| --- | --- |\n| 论文 | 解读 |\n\n$F=A+B$\n\n![图像占位](missing-local.jpg)');
    await ready();await copy.click();await page.waitForFunction(()=>document.querySelector('#sub-status').textContent.includes('已复制为纯文本'));
    const result=await read();
    assert.deepEqual(result.types,['text/plain']);
    assert.equal(result.text.split(title).length,2);
    assert.match(result.text,/学术资源\n+带有重点和原文的段落。/);
    assert.match(result.text,/3\. 第一项\n+4\. 第二项/);
    assert.match(result.text,/栏目\t说明\n论文\t解读/);
    assert.match(result.text,/F=A\+B/);
    assert.doesNotMatch(result.text,/\*\*|\$F|example\.org|missing-local|图片待补充|人工特征|图像占位/);

    const html='<h1>'+title+'</h1><p>带有<span style="color:#224488;background:#f1e8a2">标记</span>的来稿。<br>下一行。</p>'+
      '<pre> a\n  b</pre><table><tr><td>一</td><td>二</td></tr></table>'+
      '<math xmlns="http://www.w3.org/1998/Math/MathML"><mfrac><mi>a</mi><mi>b</mi></mfrac></math>';
    await page.locator('#sub-file').setInputFiles({name:'正文示范.html',mimeType:'text/html',buffer:Buffer.from(html)});
    await page.waitForFunction(()=>document.querySelector('#sub-preview [data-mathml]'));await ready();
    // Exercise the legacy clipboard implementation and its actual MIME output.
    await page.evaluate(()=>Object.defineProperty(navigator.clipboard,'writeText',{configurable:true,value:async()=>{throw Error('denied');}}));
    await copy.click();await page.waitForFunction(()=>document.querySelector('#sub-status').textContent.includes('已复制为纯文本'));
    const fallback=await read();assert.deepEqual(fallback.types,['text/plain']);assert.match(fallback.text,/标记的来稿。\n下一行。/);
    assert.match(fallback.text,/ a\n  b/);assert.match(fallback.text,/一\t二/);assert.match(fallback.text,/\(a\)\/\(b\)/);
    assert.doesNotMatch(fallback.text,/<span|<math|data:|#224488/);
    await page.evaluate(()=>{document.execCommand=()=>false;});
    await copy.click();const dialog=page.getByRole('dialog',{name:'手动复制为纯文本'});await dialog.waitFor();
    const field=dialog.getByRole('textbox');assert.equal(await field.inputValue(),fallback.text);
    await dialog.getByRole('button',{name:'选中全文'}).click();
    assert.ok(await field.evaluate(n=>n.selectionStart===0&&n.selectionEnd===n.value.length));
    assert.doesNotMatch(await page.locator('#sub-status').innerText(),/已复制/);
    await dialog.getByRole('button',{name:'关闭'}).click();
    console.log('PASS: plain-text-only clipboard for Markdown/HTML, lists, table columns, formulas and permission fallback.');
  }finally{await ctx.close();}
};

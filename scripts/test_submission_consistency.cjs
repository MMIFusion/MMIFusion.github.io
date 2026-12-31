// Follow one local manuscript from editing to proof, clipboard, archive and a fresh editor.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {sourceField}=require('./submission_test_source.cjs');
const JSZip=require('../assets/submission-export-vendor/jszip-3.10.1.min.js');

module.exports=async function checkConsistency(browser,base){
  const page=await browser.newPage({viewport:{width:1330,height:870},reducedMotion:'reduce'});
  const ctx=page.context(),errors=[];
  await ctx.grantPermissions(['clipboard-write','clipboard-read'],{origin:new URL(base).origin});
  await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  page.on('dialog',d=>d.accept());page.on('pageerror',e=>errors.push(e.message));
  const el=s=>page.locator(s).first(),click=s=>el(s).click(),field=sourceField(page);
  const ready=()=>page.waitForFunction(()=>!document.querySelector('[data-sub-action=copy]').disabled &&
    document.querySelector('#sub-preview').getAttribute('aria-busy')==='false');
  const change=async mode=>{
    await click('[data-source-mode='+mode+']');
    await page.locator('[data-source-mode='+mode+'][aria-pressed=true]').waitFor();await ready();
  };
  const select=async theme=>{
    await click('#sub-open-gallery');await click('[data-theme-choice="'+theme+'"]');
    await el('#sub-gallery').waitFor({state:'hidden'});await ready();
  };
  const download=async()=>{
    const [file]=await Promise.all([page.waitForEvent('download'),click('[data-sub-action=zip]')]);
    const buffer=await fs.readFile(await file.path()),zip=await JSZip.loadAsync(buffer,{checkCRC32:true});
    return {zip,buffer,manifest:JSON.parse(await zip.file('manifest.json').async('string'))};
  };
  // Check the real output markup, leaving original URLs in the inert HTML document.
  const signature=async target=>page.evaluate(async read=>{
    let root;
    if(read==='copy'){
      const item=(await navigator.clipboard.read()).find(v=>v.types.includes('text/html'));
      read=await (await item.getType('text/html')).text();
    }
    if(read==='live'||read==='proof')root=document.querySelector(read==='live'?'#sub-preview article':'#sub-proof-sheet article');
    else root=new DOMParser().parseFromString(read,'text/html').querySelector('article');
    const q=s=>root.querySelector(s),p=t=>[...root.querySelectorAll('p')].find(n=>n.textContent.startsWith(t));
    const typography=n=>[n.style.textAlign,n.style.lineHeight,n.style.textIndent,n.style.marginBottom,n.style.letterSpacing];
    return {
      title:[q('h1').style.fontSize,q('h1').style.marginTop],
      head:[q('h2').textContent,q('h2').style.color,q('h2').style.backgroundColor],
      prose:typography(p('一般段落')),math:typography(p('公式段落')),
      answer:[p('答：').style.borderRadius,p('问：').style.lineHeight],
      table:q('th').style.borderTop,number:q('tbody td:last-child').style.textAlign,
      caption:p('表 1').style.borderLeft,code:q('pre').style.backgroundColor,
      inlineFont:p('代码示例').querySelector('code').style.fontFamily,
      blockFont:q('pre code').style.fontFamily,highlight:p('一般段落').querySelector('strong').style.backgroundColor,
      count:root.querySelectorAll('[data-formula] svg, img[data-tex]').length
    };
  },target);
  try{
    await page.goto(base+'submission.html');await ready();
    const source=['## 研究分组','一般段落有**关键目标**。','公式段落有 $x_i$ 和 $x_i$。',
      '代码示例 `max`。','问：是什么？\n答：输入 $x_i$。','| 模型 | 分数 |\n|---|---:|\n| A | 1 |\n表 1　对照',
      '~~~python\nprint(1)\n~~~'].join('\n\n');
    await el('#sub-title').fill('稿件一致性测试');await field.fill(source);await ready();
    await change('html');await change('markdown');await select('cedar-table');
    const table=await signature('live');
    assert.match(table.table,/2px solid/);
    await change('html');assert.deepEqual(await signature('live'),table,'regenerate the automatic HTML when the template changes');
    await click('#sub-open-gallery');await click('[data-try-theme="torch-lab"]');
    await el('#sub-proof-sheet article').waitFor();
    const trial=await signature('proof');
    await click('#sub-proof-apply');await ready();
    assert.deepEqual(await signature('live'),trial);
    assert.match((await field.inputValue()),/rgb\(25, 35, 56\)/);
    await click('#sub-open-heading-styles');await click('#sub-tab-body');
    for(const [prop,value] of Object.entries({leading:'2.1',tracking:'0.05',gap:'21',indent:'2',align:'left'}))
      await el('#sub-setting-body-'+prop).selectOption(value);
    await el('#sub-color-code').fill('#9F1342');await el('#sub-color-code').press('Enter');
    for(const [tab,look] of [['emphasis','wash'],['image',null],['caption','ticket'],['table','three-lines']]){
      await click('#sub-tab-'+tab);
      if(look)await click('#sub-settings-'+tab+' [data-piece='+look+']');
    }
    await click('#sub-tab-qa');
    // Trigger the proof in the same task as the change, before the main preview timer fires.
    await page.evaluate(()=>{
      document.querySelector('#sub-settings-qa [data-piece=bubble]').click();
      document.querySelector('#sub-piece-preview').click();
    });
    await el('#sub-proof-sheet article').waitFor();
    const proof=await signature('proof');
    await page.keyboard.press('Escape');await page.keyboard.press('Escape');await ready();
    const expected=await signature('live');
    assert.deepEqual(expected.math,['left','2.1','2em','21px','0.05em']);
    assert.deepEqual(expected.math,expected.prose);
    assert.equal(expected.count,3);assert.equal(expected.number,'right');
    assert.match(expected.inlineFont,/monospace/);assert.match(expected.blockFont,/monospace/);
    assert.match(expected.caption,/3px solid/);assert.deepEqual(proof,expected);
    await click('[data-sub-action=copy]');await page.waitForFunction(()=>document.querySelector('#sub-status').textContent.includes('已复制完整'));
    assert.deepEqual(await signature('copy'),expected,'rich clipboard');
    const {manifest,buffer,zip}=await download();
    assert.ok(manifest.generatedHtml);assert.equal(manifest.mode,'markdown');
    assert.equal(await zip.file(manifest.source).async('string'),source);
    assert.ok(!zip.file('editor/html.txt'));
    assert.equal(Object.keys(zip.files).filter(n=>n.startsWith('formulas/')).length,1);
    assert.deepEqual(await signature(await zip.file('article.html').async('string')),expected,'offline HTML');
    const markdown=await zip.file('article.md').async('string');
    assert.equal(markdown.split('$x_i$').length-1,3,'portable Markdown retains all three editable formulae');
    await click('[data-sub-action=new]');
    await el('#sub-file').setInputFiles({name:'draft.zip',mimeType:'application/zip',buffer});
    await page.waitForFunction(()=>document.querySelector('#sub-title').value==='稿件一致性测试');await ready();
    assert.deepEqual(await signature('live'),expected,'import ZIP');
    assert.ok((await field.inputValue()).includes('<table'));
    await page.waitForFunction(()=>document.querySelector('#sub-draft-state').textContent==='已保存到本机');
    await page.reload();await ready();
    assert.equal(await el('[data-source-mode=html]').getAttribute('aria-pressed'),'true');
    assert.deepEqual(await signature('live'),expected,'restored local draft');
    await change('markdown');assert.equal(await field.inputValue(),source);
    await change('html');const edited=(await field.inputValue()).replace('关键目标','人工校对文字');
    await field.fill(edited);await ready();await select('iris');
    assert.equal(await field.inputValue(),edited);
    // 校对过 HTML 后再改模块，不应把旧的衬底、题注侧线和问答气泡叠到新样式上。
    await click('#sub-open-heading-styles');
    for(const [tab,look] of [['body',null],['emphasis','double'],['image',null],['caption','right'],['qa','thread']]){
      await click('#sub-tab-'+tab);
      if(tab==='body'){
        await click('#sub-level-body');
        await el('#sub-setting-body-align').selectOption('center');
      }
      if(look)await click('#sub-settings-'+tab+' [data-piece='+look+']');
    }
    await click('#sub-piece-preview');await el('#sub-proof-sheet article').waitFor();
    const revised=await signature('proof');
    await page.keyboard.press('Escape');await page.keyboard.press('Escape');await ready();
    assert.deepEqual(await signature('live'),revised);
    assert.equal(revised.highlight,'');
    assert.equal(revised.caption,'');
    assert.equal(revised.answer[0],'');
    assert.equal(await el('#sub-preview p strong').evaluate(n=>n.style.borderBottomStyle),'double');
    await click('[data-sub-action=copy]');await ready();
    assert.deepEqual(await signature('copy'),revised);
    const saved=await download();
    assert.deepEqual(await signature(await saved.zip.file('article.html').async('string')),revised);
    const editedMarkdown=await saved.zip.file('article.md').async('string');
    assert.equal(editedMarkdown.split('$x_i$').length-1,3,'centered text keeps editable formula sources');
    assert.doesNotMatch(editedMarkdown,/data-submission-auto|data-keep-(?:next|block)|src="formulas\//);
    assert.ok(!saved.manifest.generatedHtml);assert.equal(saved.manifest.mode,'html');
    assert.equal(await saved.zip.file(saved.manifest.source).async('string'),edited,'save the hand-edited source exactly');
    await change('markdown');await change('html');assert.equal(await field.inputValue(),edited);
    assert.deepEqual(errors,[]);
    console.log('PASS: combined typography, code, tables, Q&A, phone proof, clipboard, formula references, ZIP and authored HTML.');
  }finally{await ctx.close();}
};

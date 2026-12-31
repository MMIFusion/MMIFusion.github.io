// Standalone browser coverage for the manuscript renderer. No running server needed.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

async function checkManuscriptLines(page) {
  const result=await page.evaluate(async()=>{
    async function copy(mode,source,theme){
      const {element}=await SubmissionRender.render({mode,source,theme});
      await SubmissionExport.run('copy',{mode,source,element});
      const [item]=await navigator.clipboard.read();
      const html=await (await item.getType('text/html')).text();
      const plain=await (await item.getType('text/plain')).text();
      const copied=new DOMParser().parseFromString(html,'text/html');
      return {element,copied,plain};
    }
    const source=['**标题**：示例  ','**发表**：TIP 2026','**作者：**汐萌','**单位：**多模态信息融合',
      '这是**“关键结论”**所在。**提高了 5%。**实验可复现。',
      '请读[**站点：**原文](https://example.org/) 和 **加粗**后面的文字。',
      '`**代码**` 和 \\*\\*字面量\\*\\*','', '    **代码块**'].join('\n');
    const {element,copied,plain}=await copy('markdown',source,'milestones');
    const labels=['标题：示例','发表：TIP 2026','作者：汐萌','单位：多模态信息融合'];
    // Test the text rather than the <strong> box: this theme pads its highlights.
    const holder=document.createElement('div');
    holder.style.cssText='width:360px;white-space:pre-wrap;text-indent:2em';
    holder.append(...Array.from(copied.body.childNodes,n=>document.importNode(n,true)));
    document.body.append(holder);
    const edge=paragraph=>{
      const walker=document.createTreeWalker(paragraph,NodeFilter.SHOW_TEXT);
      let node;
      while((node=walker.nextNode()) && !node.data.length){}
      if(!node)return null;
      const range=document.createRange();range.setStart(node,0);range.setEnd(node,1);
      return range.getBoundingClientRect().left-paragraph.getBoundingClientRect().left;
    };
    const paragraphs=Array.from(holder.querySelectorAll('p'));
    const fields=paragraphs.filter(p=>labels.includes(p.textContent));
    const prose=paragraphs.find(p=>p.textContent.startsWith('这是'));
    const views={
      previewBreaks:element.querySelector('p').querySelectorAll('br').length,
      previewBold:[...element.querySelectorAll('strong')].map(n=>n.textContent),
      copiedBold:[...holder.querySelectorAll('strong')].map(n=>n.textContent),
      fields:fields.map(p=>p.textContent),fieldOffsets:fields.map(edge),
      fieldAlign:fields.map(p=>getComputedStyle(p).textAlign),
      proseBreaks:prose?.querySelectorAll('br').length,
      literal:prose?.textContent.endsWith('**代码** 和 **字面量**'),
      href:prose?.querySelector('a')?.getAttribute('href'),
      code:holder.querySelector('pre')?.textContent.trim(),
      plain
    };
    holder.remove();
    const letter=await SubmissionRender.render({mode:'markdown',theme:'letter',source:source+'\n\n正文段落。'});
    const html='<p><span>&nbsp;　&#8203;<strong>题目：</strong><br>　DenseFuse Model</span><br>'+
      '<span>　</span><strong>&nbsp;发表：</strong><span> TIP 2019</span><br>'+
      '<span>&nbsp;&#8203;</span><b>作者：</b><span>Hui Li、Xiao-Jun Wu</span><br>'+
      '<span>　</span><strong>单位：</strong><a href="https://example.org/lab">江南大学</a></p>'+
      '<p style="white-space:pre-wrap">代码<br>\n  缩进</p>';
    const imported=await copy('html',html,'iris');
    const importedParagraphs=Array.from(imported.copied.querySelectorAll('p'));
    const boxed=await copy('html','<p style="border:1px solid #ddeeff;padding:6px;letter-spacing:.5px">'+
      '<strong style="display:inline-block;width:100%">题目</strong><br>：示例论文<br>'+
      '<strong>作者：</strong><br>甲<sup>1</sup>、乙<sup>2</sup><br><b>署名</b>：共同通讯<br>'+
      '<b>论文</b>：<a href="https://example.org/paper">原文</a></p>'+
      '<p>正文<br><br>保留空行</p><h2 style="letter-spacing:1px">其他段落</h2>','milestones');
    const grouped=boxed.copied.querySelector('p').parentElement;
    for(const root of [boxed.element,boxed.copied]){
      const first=root.querySelector('strong');
      if(first.style.display!=='inline'||first.style.width || first.style.paddingLeft!=='0px' ||
         root.querySelectorAll('sup').length!==2 || root.querySelector('h2').style.letterSpacing!=='1px' ||
         [...root.querySelectorAll('p')].at(-1).querySelectorAll('br').length!==2)throw Error('paper field normalization damaged inline markup or prose');
    }
    if(boxed.element.querySelector('p').querySelectorAll('br').length!==3 ||
       grouped.style.borderTopWidth!=='1px'||grouped.style.letterSpacing!=='0.5px'||
       grouped.querySelector('a').href!=='https://example.org/paper' ||
       [...grouped.children].some(n=>n.style.borderTopWidth))throw Error('paper fields need one shared frame');
    return {...views,indents:[...letter.element.querySelectorAll('p')].map(n=>n.style.textIndent),
      boxed:[...grouped.children].map(n=>n.textContent),
      imported:importedParagraphs.map(p=>p.textContent),importedLink:imported.copied.querySelector('a')?.getAttribute('href'),
      codeSpacing:importedParagraphs.at(-1).lastChild.textContent};
  });
  const bold=['标题','发表','作者：','单位：','“关键结论”','提高了 5%。','站点：','加粗'];
  assert.equal(result.previewBreaks,6,'the preview keeps its original paragraph and manual breaks');
  assert.deepEqual(result.previewBold,bold);
  assert.deepEqual(result.fields,['标题：示例','发表：TIP 2026','作者：汐萌','单位：多模态信息融合']);
  assert.deepEqual(result.boxed,['题目：示例论文','作者：甲1、乙2','署名：共同通讯','论文：原文']);
  assert.deepEqual(result.copiedBold,bold);
  assert.ok(result.fieldOffsets.every(v=>v!==null&&Math.abs(v)<0.5),'field text must start at the paragraph edge, even with a padded theme');
  assert.deepEqual(result.fieldAlign,['left','left','left','left']);
  assert.equal(result.proseBreaks,2);
  assert.equal(result.literal,true);
  assert.equal(result.href,'https://example.org/');
  assert.equal(result.code,'**代码块**');
  assert.deepEqual(result.indents,['0px','2em']);
  assert.match(result.plain,/标题：示例\n发表：TIP 2026\n作者：汐萌\n单位：多模态信息融合\n这是“关键结论”所在。提高了 5%。实验可复现。/);
  assert.deepEqual(result.imported,['题目：DenseFuse Model','发表： TIP 2019','作者：Hui Li、Xiao-Jun Wu','单位：江南大学','代码\n  缩进']);
  assert.equal(result.importedLink,'https://example.org/lab');
  assert.equal(result.codeSpacing,'\n  缩进');
}

// 在独立文档中读取实际剪贴板，避免主站的字距和标题样式同时影响两个测量结果。
async function checkTemplateCopyLayout(page) {
  await page.evaluate(async()=>{
    const controls=new DOMParser().parseFromString(await (await fetch('/submission.html')).text(),'text/html');
    const preview=document.createElement('div'),frame=document.createElement('iframe');
    frame.width=690;document.body.append(preview,frame);
    const doc=frame.contentDocument;
    doc.open();doc.write('<!doctype html><html lang="zh-CN"><style>*{box-sizing:border-box}body{margin:0}</style><body></body></html>');doc.close();
    const lines=article=>{
      const owner=article.ownerDocument,range=owner.createRange(),base=article.getBoundingClientRect();
      const walker=owner.createTreeWalker(article,NodeFilter.SHOW_TEXT),boxes=[];
      for(let node=walker.nextNode();node;node=walker.nextNode()){
        for(let i=0;i<node.length;i++){
          if(/\s/u.test(node.data[i]))continue;
          range.setStart(node,i);range.setEnd(node,i+1);
          const r=range.getBoundingClientRect();
          boxes.push([node.data[i],r.left-base.left,r.top-base.top]);
        }
      }
      return boxes;
    };
    const source=['## 论文信息','','**题目**：Multimodal Learning for Thermal and Visible Images',
      '**作者**：甲、乙、丙','**署名**：共同通讯作者','**单位**：示例学校','',
      '对照原图，观察**热目标**、物体边缘和背景纹理在不同尺度下的变化。','','~~~python','x = 1','~~~'].join('\n');
    for(const option of controls.querySelectorAll('#sub-theme option')){
      const theme=option.value,draft={theme,mode:'markdown',title:'图像融合研究中的目标与纹理对照',source};
      const {element}=await SubmissionRender.render(draft);
      preview.replaceChildren(element);
      await SubmissionExport.run('copy',{...draft,element});
      const [item]=await navigator.clipboard.read();
      doc.body.innerHTML=await (await item.getType('text/html')).text();
      const copy=doc.querySelector('article');
      for(const key of ['backgroundColor','backgroundImage','backgroundSize','backgroundRepeat']){
        if(copy.style[key]!==element.style[key])throw Error(theme+' clipboard lost paper '+key);
      }
      if(copy.querySelector('[data-no-dark],[data-ignore-dm]') || copy.outerHTML.includes('gradient(')){
        throw Error(theme+' clipboard has a text gradient or dark mode exemption');
      }
      for(const n of element.querySelectorAll('[style*="linear-gradient("]')){
        const target=[...copy.querySelectorAll(n.localName)].find(v=>v.textContent===n.textContent);
        if(!target?.style.backgroundImage.startsWith('url("data:image/png;base64,') ||
           target.style.backgroundSize!=='100% 100%')throw Error(theme+' lost the original heading or marker decoration');
      }
      const code=copy.querySelector('pre');
      if(code.style.backgroundColor && code.style.backgroundColor!=='transparent' && code.style.color==='inherit'){
        throw Error(theme+' code panel needs an explicit foreground');
      }
      for(const width of [320,390,548]){
        preview.style.width=doc.body.style.width=width+'px';
        const a=lines(element),b=lines(copy);
        if(a.length!==b.length || a.some(([c,x,y],i)=>c!==b[i][0] || Math.abs(x-b[i][1])>1 || Math.abs(y-b[i][2])>1)){
          throw Error(theme+' preview/clipboard text moved at '+width+'px');
        }
      }
    }
    frame.remove();preview.remove();
  });
}

async function checkPaperTextures(page) {
  const tested=await page.evaluate(async()=>{
    const S=SubmissionRender;
    // 微信夜间转换会替换 CSS 中独立出现的英文颜色名，不能损坏图片地址。
    const collision='data:image/png;base64,Abcd+Red+Efgh/Blue/XYZ=';
    const encoded=S.backgroundUrl(collision);
    if(/\b(red|blue)\b/i.test(encoded) || S.singleBackgroundUrl({backgroundImage:encoded})!==collision){
      throw Error('a CSS color name in Base64 must round-trip unchanged');
    }
    const linked='https://example.org/bg.png?q=a%2Bb';
    if(S.singleBackgroundUrl({backgroundImage:S.backgroundUrl(linked)})!==linked)throw Error('do not rewrite remote image URLs');
    const controls=new DOMParser().parseFromString(await (await fetch('/submission.html')).text(),'text/html');
    const patterns=[...controls.querySelectorAll('#sub-setting-paper-pattern option')].map(n=>n.value).filter(v=>v!=='theme');
    const urls=new Set();
    for(const pattern of patterns){
      const settings={paper:{pattern,color:'#28587A'}};
      const paint=S.paperPaint(settings);
      if(pattern==='plain'||pattern==='tint'){
        if(paint.backgroundImage!=='none')throw Error(pattern+' must stay a solid background');
        continue;
      }
      const src=S.singleBackgroundUrl(paint);
      if(!src.startsWith('data:image/png;base64,')||!paint.backgroundColor)throw Error('no local texture for '+pattern);
      if((pattern==='margin')!==(paint.backgroundRepeat==='no-repeat'))throw Error('wrong tile repeat for '+pattern);
      const img=new Image();img.src=paint.backgroundImage.slice(5,-2);await img.decode();
      const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
      const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
      const pixels=ctx.getImageData(0,0,img.width,img.height).data;
      if(pixels.some((val,i)=>i%4===3 && val!==255))throw Error('transparent paper on '+pattern);
      const tone=(x,y)=>pixels[(y*img.width+x)*4];
      if(!pixels.some((val,i)=>i%4===0 && val!==tone(0,0)))throw Error('empty pattern '+pattern);
      if(['grid','squares'].includes(pattern) && !(tone(0,5)<tone(5,5) && tone(5,0)<tone(5,5))){
        throw Error(pattern+' must keep both grid directions');
      }
      if(paint.backgroundImage===S.paperPaint({paper:{pattern,color:'#89351C'}}).backgroundImage)throw Error('stale color '+pattern);
      urls.add(src);
    }
    return [patterns.length,urls.size];
  });
  assert.deepEqual(tested,[12,10]);
}

// 整份 HTML 和只粘贴正文片段都应保留题头装饰，不能在正文顶部留下空色块。
async function checkTitleBackground(page) {
  const cases=await page.evaluate(async()=>{
    const header='<section data-submission-meta style="border-top:4px solid #153f47;padding:5px;background-color:#edf5f5;'+
      'background-image:linear-gradient(to right,white,#f6faf1,#e4f3fb)"><h1>学术简报</h1></section>';
    const body='<section data-submission-body><p>第一段</p></section>';
    const variants=[header+body,'<article>'+header+body+'</article>'];
    const results=[];
    for(const source of variants){
      const draft={mode:'html',source,inferTitle:true,theme:'pine-lab'};
      const {element,title}=await SubmissionRender.render(draft);
      await SubmissionExport.run('copy',{...draft,title,element});
      const [item]=await navigator.clipboard.read();
      const copy=new DOMParser().parseFromString(await (await item.getType('text/html')).text(),'text/html');
      for(const root of [element,copy]){
        const frame=root.querySelector('h1').parentElement;
        const box=frame.style;
        results.push([root.querySelectorAll('h1').length,box.borderTopWidth,box.paddingTop,
          box.backgroundColor,box.backgroundImage.split('(')[0],frame.nextElementSibling.textContent,
          !!frame.nextElementSibling.querySelector('[style*="gradient("]')]);
      }
    }
    return results;
  });
  cases.forEach((entry,i)=>assert.deepEqual(entry,[1,'4px','5px','rgb(237, 245, 245)',
    i%2?'url':'linear-gradient','第一段',false]));
}

// HTML 稿件常用无项目符号的列表排论文信息。校验实际剪贴板，不能只看预览或 textContent。
async function checkPaperListCopy(page) {
  const result=await page.evaluate(async()=>{
    const fields=[
      ['题目','An Example Paper with a Long Title That Wraps on a Narrow Screen'],
      ['中文题目','论文信息排版示例'],['发表','示例会议 2026'],
      ['作者','甲¹、乙²*'],['单位','¹ 甲单位，² 乙单位'],['署名','* 共同通讯作者'],
      ['论文','https://example.org/paper']
    ];
    const list='<ul style="list-style-type:none;margin:0;padding:0;">'+fields.map(([label,text],i)=>
      '<li style="list-style-type:none;text-align:left;line-height:1.7;margin:0;padding:6px 0;'+
      (i?'border-top:1px solid #e3ecee;':'padding-top:0;')+'">'+
      '<strong style="font-weight:700;color:#185565">'+label+'</strong>：'+
      (label==='论文'?'<a href="'+text+'">'+text+'</a>':text)+'</li>').join('\n')+'</ul>';
    const ordinary='<ul><li><strong>作者</strong>：保留列表</li></ul>'+
      '<ol start="3"><li>有序步骤</li></ol><ul style="list-style:none"><li>说明文字</li></ul>';
    const source='<section><h2>论文信息</h2>'+list+'</section>'+ordinary;
    const draft={source,mode:'html',theme:'pine-lab'};
    const {element}=await SubmissionRender.render(draft);
    const preview=element.outerHTML;
    await SubmissionExport.run('copy',{...draft,element});
    const [item]=await navigator.clipboard.read();
    const html=await (await item.getType('text/html')).text();
    const plain=await (await item.getType('text/plain')).text();
    const host=document.createElement('div');
    host.innerHTML=html;document.body.append(host);
    const info=host.querySelector('h2').parentElement,rows=[...info.querySelectorAll('p')];
    const positions=[];
    for(const width of [320,390,548,677]){
      host.style.width=width+'px';
      positions.push(rows.every(row=>{
        const first=row.querySelector('strong');
        const walker=document.createTreeWalker(row,NodeFilter.SHOW_TEXT);
        const line=[];
        for(let n=walker.nextNode();n;n=walker.nextNode()){
          for(let i=0;i<n.length&&line.length<=first.textContent.length+1;i++){
            const r=document.createRange();r.setStart(n,i);r.setEnd(n,i+1);
            line.push(r.getBoundingClientRect().top);
          }
        }
        return Math.max(...line)-Math.min(...line)<2 && row.scrollWidth<=row.clientWidth+1;
      }));
    }
    const data={
      same:preview===element.outerHTML && element.querySelectorAll('h2 + ul > li').length===fields.length,
      expected:fields.map(v=>v.join('：')),rows:rows.map(p=>p.textContent),positions,
      clean:!info.querySelector('li,ul,ol,br')&&rows.every(p=>p.children.length===1&&p.firstElementChild.tagName==='SPAN'),
      border:rows.filter(p=>p.style.borderTopWidth==='1px').length,
      color:rows[0]?.querySelector('strong')?.style.color,href:info.querySelector('a')?.getAttribute('href'),
      other:[...host.querySelectorAll('li')].map(n=>n.textContent),
      numbered:host.querySelector('ol')?.start,plain
    };
    host.remove();return data;
  });
  assert.ok(result.same,'copying must not change the author’s list in the preview');
  assert.deepEqual(result.rows,result.expected);
  assert.ok(result.clean && result.positions.every(Boolean),'the label, colon and start of the value share a line');
  assert.equal(result.border,6);assert.equal(result.color,'rgb(24, 85, 101)');
  assert.equal(result.href,'https://example.org/paper');
  assert.equal(result.numbered,3);
  assert.deepEqual(result.other,['作者：保留列表','有序步骤','说明文字']);
  assert.ok(result.plain.includes(result.expected.join('\n')));
}

// Measure rendered glyphs as well as the real clipboard. A DOM newline alone may
// collapse to an ordinary space or inherit the receiver's paragraph indentation.
async function checkManuscriptLinkRows(page) {
  const modes=await page.evaluate(async()=>{
    const code='https://example.org/code',pdf='https://example.org/paper.pdf';
    const md=['**题目**：示例','**代码链接**：['+code+']('+code+'?v=2)',
      '**下载链接**：','`'+pdf+'`','**单位**：江南大学','','正文中的代码链接：保留原样'].join('\n');
    const html='<p style="text-align:center;padding-left:12px"><b>题目：</b>示例<br><strong>代码链接：</strong>&#8203;<br>'+
      '<span style="padding:0 8px">&nbsp;　&#8203;</span><a href="'+code+'?v=2">'+code+'</a><br>'+
      '<strong>下载链接：</strong><span>&nbsp;</span><a href="'+pdf+'">'+pdf+'</a><br>'+
      '<b>单位：</b>江南大学</p><p>正文中的代码链接：保留原样</p>';
    // A partial selection from an editor often omits the enclosing paragraph.
    const htmlFragment=html.replace(/^<p[^>]*>/,'').replace('江南大学</p>','江南大学');
    const nestedFragment='<section><section>'+htmlFragment+'</section></section>';
    function measure(host) {
      const lines=host.innerText.split(/\n+/).filter(Boolean),values=[code,pdf];
      const offsets=values.map(value=>{
        const walker=document.createTreeWalker(host,NodeFilter.SHOW_TEXT);
        let node;while((node=walker.nextNode())&&!node.data.includes(value)){}
        if(!node)return null;
        const start=node.data.indexOf(value),range=document.createRange();
        range.setStart(node,start);range.setEnd(node,start+1);
        const row=node.parentElement.closest('p')||node.parentElement.closest('section');
        return range.getBoundingClientRect().left-row.getBoundingClientRect().left;
      });
      return {lines,offsets,links:[...host.querySelectorAll('a[href]')].map(a=>a.getAttribute('href'))};
    }
    const readings=[];
    for(const [mode,source] of [['markdown',md],['html',html],['html',htmlFragment],['html',nestedFragment]]){
      const {element}=await SubmissionRender.render({mode,source,theme:'letter'});
      const host=document.createElement('div');host.style.cssText='width:520px;text-indent:2em';
      host.append(element);document.body.append(host);
      const preview=measure(host);
      await SubmissionExport.run('copy',{mode,source,element});
      const [item]=await navigator.clipboard.read();
      const plain=await (await item.getType('text/plain')).text();
      host.innerHTML=await (await item.getType('text/html')).text();
      const copied=measure(host);
      readings.push({mode,preview,copied,plain});host.remove();
    }
    const untouched=await SubmissionRender.render({mode:'html',source:
      '<h2>说明</h2>正文中的代码链接：保持原文<p>代码示例</p><code>下载链接：https://example.org/</code>'+
      '<section style="display:flex"><b>作者：</b><span>甲</span></section>'});
    const body=untouched.element.querySelector('[data-submission-body]');
    return {readings,tags:[...body.children].map(n=>n.tagName),flexTags:[...body.lastElementChild.children].map(n=>n.tagName)};
  });
  assert.deepEqual(modes.tags,['H2','P','CODE','SECTION'],'unrelated prose and standalone code keep their original markup');
  assert.deepEqual(modes.flexTags,['B','SPAN'],'do not wrap a graphic layout in a paragraph');
  const lines=['题目：示例','代码链接：','https://example.org/code','下载链接：',
    'https://example.org/paper.pdf','单位：江南大学','正文中的代码链接：保留原样'];
  for(const {mode,preview,copied,plain} of modes.readings){
    for(const [surface,result] of Object.entries({preview,copied})){
      assert.deepEqual(result.lines,lines,mode+' '+surface+' must keep each address on its own line');
      assert.ok(result.offsets.every(x=>x!==null&&Math.abs(x)<.5),mode+' '+surface+' address indents: '+result.offsets);
      assert.deepEqual(result.links,mode==='html'?['https://example.org/code?v=2','https://example.org/paper.pdf']:['https://example.org/code?v=2']);
    }
    assert.deepEqual(plain.trimEnd().split(/\n+/),lines,mode+' clipboard text must match the visible lines');
  }
}

async function checkImportedLinksAndVectors(page) {
  const result=await page.evaluate(async()=>{
    const publicLinks=['https://example.org/paper','http://example.org/archive','mailto:editor@example.org'];
    const addressBook=[...publicLinks,'https://editor@example.org/private','http://editor@example.org/private'];
    const links=addressBook.map((value,i)=>'<a href="'+value+'">条目 '+i+'</a>').join(' ');
    // A wide but uncomplicated publication banner exercises the raster limits
    // without needing a large bitmap or external resource.
    const art='<svg width="8000" height="80"><defs><linearGradient id="blue"><stop offset="0" stop-color="#0568ac"/>'+
      '<stop offset="1" stop-color="#0568ac"/></linearGradient></defs><rect width="8000" height="80" fill="url(#blue)"/></svg>';
    const observe=[],create=URL.createObjectURL;
    URL.createObjectURL=function(blob){
      if(blob.type.startsWith('image/svg+xml'))observe.push(blob.text());
      return create.call(this,blob);
    };
    try{
      const {element}=await SubmissionRender.render({mode:'html',source:'<p>'+links+'</p>'+art});
      const [serialized]=await Promise.all(observe);
      const svg=new DOMParser().parseFromString(serialized,'image/svg+xml').documentElement;
      const img=element.querySelector('img');await img.decode();
      const canvas=document.createElement('canvas');canvas.width=2;canvas.height=1;
      const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,2,1);
      return {urls:[...element.querySelectorAll('a')].map(a=>a.getAttribute('href')),
        labels:[...element.querySelectorAll('a')].map(a=>a.textContent),
        frame:[Number(svg.getAttribute('width')),Number(svg.getAttribute('height'))],view:svg.getAttribute('viewBox'),
        gradient:svg.querySelector('rect').getAttribute('fill'),pixel:[...ctx.getImageData(0,0,2,1).data]};
    }finally{URL.createObjectURL=create;}
  });
  assert.deepEqual(result.urls,['https://example.org/paper','http://example.org/archive','mailto:editor@example.org',null,null]);
  assert.deepEqual(result.labels,['条目 0','条目 1','条目 2','条目 3','条目 4']);
  assert.equal(result.view,'0 0 8000 80');assert.equal(result.gradient,'url(#blue)');
  assert.ok(result.frame.every(s=>s>0 && s<=6144) && result.frame[0]*result.frame[1]<=8e6);
  for (let i=0;i<8;i+=4) assert.ok(result.pixel[i+2]>result.pixel[i] && result.pixel[i+3]>200);
}

async function checkImportedLayout(page) {
  const result=await page.evaluate(async()=>{
    const url='https://mmbiz.qpic.cn/qa/layout-fixture.png';
    const source='<section id="js_content" style="padding:6px">'+
      '<section style="display:flex;align-items:center;gap:13px;box-sizing:border-box;padding:4px 9px">'+
      '<section style="width:28px;flex-shrink:0"><img style="display:block;max-width:100%" data-src="'+url+'" data-w="400"></section>'+
      '<section style="width:36px;margin-left:-3px;border-radius:7px;height:18px;background:url('+url+') center / 100% 100% no-repeat">A</section></section>'+
      '<p style="margin:12px 0 16px;line-height:26px">段落</p><img class="wxw-img">'+
      '<section style="background:linear-gradient(0deg, #fff 0px, #def 4px, transparent 100%);height:4px"></section>'+
      '<section style="background-image:linear-gradient(90deg,#fff6ed 0%,#f6faf1 51%,#e4f3fb 100%)">标题底色</section>'+
      '<section style="position:fixed;top:0;background-image:url(https://example.invalid/image)">正文</section></section>';
    const r=await SubmissionRender.render({source,mode:'html'}),article=r.element;
    const holder=document.createElement('div');document.body.append(holder);holder.append(article);
    const body=article.querySelector('[data-submission-body]'),image=body.querySelector('img');
    await image.decode();
    const measurements=[];
    for(const width of [640,310]){
      holder.style.width=width+'px';
      const art=image.getBoundingClientRect(),next=image.parentElement.nextElementSibling.getBoundingClientRect();
      measurements.push([art.width,next.width,next.left-art.right,body.scrollWidth<=width]);
    }
    const p=body.querySelector('p'),decoration=image.parentElement.nextElementSibling;
    const draft={mode:'html',theme:'journal',source,element:article,title:'排版测试'};
    await SubmissionExport.run('copy',draft);
    const clipboard=await navigator.clipboard.read(),type=await clipboard.find(item=>item.types.includes('text/html')).getType('text/html');
    const copied=new DOMParser().parseFromString(await type.text(),'text/html');
    const copyDeco=copied.querySelector('img').parentElement.nextElementSibling;
    const bundle=await SubmissionExport.run('bridge',draft),zip=await JSZip.loadAsync(bundle.blob);
    const saved=new DOMParser().parseFromString(await zip.file('article.html').async('string'),'text/html');
    const savedImage=saved.querySelector('img'),savedDeco=savedImage.parentElement.nextElementSibling;
    holder.remove();
    return {measurements,warnings:r.warnings,padding:body.style.paddingLeft,spacing:[p.style.marginTop,p.style.marginBottom,p.style.lineHeight],
      images:body.querySelectorAll('img').length,placeholders:body.querySelectorAll('[data-missing-image]').length,
      radius:decoration.style.borderTopLeftRadius,bgSize:decoration.style.backgroundSize,gradient:p.nextElementSibling.style.backgroundImage,
      unsafe:[body.lastElementChild.style.position,body.lastElementChild.style.backgroundImage],
      copy:[copyDeco.style.backgroundImage,copyDeco.style.width,copied.querySelector('p').style.marginBottom],
      decorations:[copied.querySelector('p').nextElementSibling.style.backgroundImage,
        copied.querySelector('p').nextElementSibling.nextElementSibling.style.backgroundImage],
      portable:savedDeco.style.backgroundImage==='url("'+savedImage.getAttribute('src')+'")' && !!zip.file(savedImage.getAttribute('src')),
      files:Object.keys(zip.files).filter(p=>p.startsWith('images/')).length,packageWarnings:bundle.warnings};
  });
  assert.deepEqual(result.measurements,[[28,36,10,true],[28,36,10,true]]);
  assert.deepEqual(result.warnings,[]);assert.deepEqual(result.packageWarnings,[]);
  assert.equal(result.images,1);assert.equal(result.placeholders,0);
  assert.equal(result.padding,'6px');assert.deepEqual(result.spacing,['12px','16px','26px']);
  assert.equal(result.radius,'7px');assert.equal(result.bgSize,'100% 100%');assert.match(result.gradient,/linear-gradient/);
  assert.deepEqual(result.unsafe,['','']);
  assert.deepEqual(result.copy,['url("https://mmbiz.qpic.cn/qa/layout-fixture.png")','36px','16px']);
  assert.match(result.decorations[0],/^linear-gradient\(/,'a non-text separator may keep its gradient');
  assert.match(result.decorations[1],/^url\("data:image\/png;base64,/,'a text-bearing background needs an independent strip');
  assert.equal(result.portable,true);assert.equal(result.files,1);
}

async function checkFormatRoundTrip(page){
  const results=await page.evaluate(async()=>{
    const S=SubmissionRender,render=async(mode,source,title='')=>(await S.render({mode,source,title})).element;
    const body=n=>n.querySelector('[data-submission-body]');
    const read=n=>n.textContent.replace(/\s/g,'');
    const damagedByFlattening='<ul><li>甲</li><ol><li>乙</li></ol><li>丙<ul><li>丁</li></ul>戊</li></ul>';
    const grid='<table><caption>实验</caption><colgroup><col width="40%"><col width="60%"></colgroup><thead><tr><th colspan="2">指标</th></tr></thead><tbody><tr><td rowspan="2">A</td><td>B</td></tr><tr><td>C</td></tr></tbody><tfoot><tr><td colspan="2">合计</td></tr></tfoot></table>';
    const src='<html><head><title>浏览器页签</title></head><body><h1>稿件</h1><p>1. 示例文字</p>'+damagedByFlattening+grid+
      '<section><br></section><div style="display:flex"><img style="width:22px" src="https://mmbiz.qpic.cn/qa/layout-fixture.png"></div></body></html>';
    const one=await render('html',src,S.manuscriptTitle(src,'html'));
    const md=S.toMarkdown(body(one)),two=await render('markdown',md),copy=S.toEditableBody(two),three=await render('html',copy.innerHTML);
    const counts=n=>({list:read(n.querySelector('ul')),literal:n.querySelector('p').textContent,caption:n.querySelector('caption')?.textContent,
      footer:n.querySelector('tfoot')?.textContent,span:n.querySelector('td[rowspan]')?.rowSpan,cols:[...n.querySelectorAll('col')].map(c=>c.style.width),
      breaks:n.querySelectorAll('br').length,width:n.querySelector('img').style.width,flex:n.querySelector('img').parentElement.style.display});
    const source='| A | B | C |\n| :--- | :---: | ---: |\n| x | y | z |\n\n```python\nprint("$x$")\n```';
    const ordinary=await render('markdown',source),fromHtml=await render('html',S.toEditableBody(ordinary).innerHTML);
    const again=await render('markdown',S.toMarkdown(body(fromHtml)));
    const richCode=await render('html','<pre><code class="language-python">if x:<br>  <span>print(x)</span><br><br>done()</code></pre>');
    const codeRoundTrip=await render('markdown',S.toMarkdown(body(richCode)));
    const tallRow=await render('html','<table><tr><th>甲</th><th>乙</th><th>丙</th></tr>'+
      '<tr valign="bottom"><td valign="top" style="padding:2px">短项</td><td valign="top" style="vertical-align:middle">居中</td><td>第一行<br>第二行<br>第三行</td></tr></table>');
    const restoredTable=await render('markdown',S.toMarkdown(body(tallRow)));
    const cellAlignment=article=>[...article.querySelectorAll('td')].map(cell=>cell.style.verticalAlign);
    const marked='# **论文**与 `code`',label=S.manuscriptTitle(marked,'markdown');
    const markedArticle=await render('markdown',marked,label);
    const convertedTitle=await render('html',S.toEditableBody(markedArticle).innerHTML,label);
    const oldTitle=await render('html',S.toEditableBody(markedArticle).innerHTML,marked.slice(2));
    const emphasis=await render('markdown',S.toMarkdown(body(await render('html','<p><strong> A </strong><b>B</b></p>'))));
    const sourceHtml='<h2>更新 ###</h2><h3>上一行<br>下一行</h3><p><code>p_1</code><code>a*b*c</code>，<b></b><code></code>'+
      '<span style="color:red">a*b*c</span>，<kbd>Ctrl</kbd><kbd>K</kbd>，<code>甲<br>乙</code>。</p>';
    const element=await render('html',sourceHtml);
    const zip=await JSZip.loadAsync((await SubmissionExport.run('bridge',{mode:'html',source:sourceHtml,element,theme:'iris',title:''})).blob);
    const richRuns=[];
    for(const draft of [S.toMarkdown(S.toEditableBody(element)),await zip.file('article.md').async('string')]){
      const restored=body(await render('markdown',draft));
      richRuns.push([restored.querySelector('h2').textContent,restored.querySelector('h3').innerHTML,
        restored.querySelector('p').textContent,restored.querySelectorAll('code,kbd').length,
        restored.querySelectorAll('code br').length,restored.querySelectorAll('em').length]);
    }
    return {richRuns,titleLabel:label,titleRuns:[markedArticle,convertedTitle,oldTitle].map(n=>[n.querySelectorAll('h1').length,n.querySelector('h1').textContent,n.querySelectorAll('h1 strong,h1 code').length]),
      emphasis:body(emphasis).textContent.trim(),title:one.querySelectorAll('h1').length,tab:one.textContent.includes('浏览器页签'),shapes:[one,two,three].map(counts),
      nested:S.toMarkdown(body(await render('html','<ol start="3"><li>先<ul><li>后</li></ul></li></ol>'))),
      mixedAnchors:two.querySelectorAll('[data-source-start]').length,ordinaryAnchors:ordinary.querySelectorAll('[data-source-start]').length,
      align:[ordinary,fromHtml,again].map(n=>[...n.querySelectorAll('td')].map(c=>c.style.textAlign)),
      valign:[tallRow,restoredTable].map(cellAlignment),
      code:again.querySelector('code')?.dataset.codeLanguage,codeText:again.querySelector('code')?.textContent,
      richCode:codeRoundTrip.querySelector('pre')?.textContent,
      titles:[S.manuscriptTitle('正文\n\n```md\n# 错误标题\n```','markdown'),S.manuscriptTitle('真实标题\n========','markdown'),
        S.manuscriptTitle('<h1>外围标题</h1><p id="activity-name">真实标题</p><section id="js_content"><h2>摘要</h2></section>','html')]};
  });
  assert.equal(results.title,1);assert.equal(results.tab,false);assert.deepEqual(results.titles,['','真实标题','真实标题']);
  assert.equal(results.titleLabel,'论文与 code');for(const info of results.titleRuns)assert.deepEqual(info,[1,'论文与 code',2]);
  assert.equal(results.emphasis,'A B');
  for(const [title,sub,text,code,breaks,em] of results.richRuns){
    assert.equal(title,'更新 ###');
    assert.match(sub,/上一行<br[^>]*>下一行/);
    assert.equal(text,'p_1a*b*c，a*b*c，CtrlK，甲乙。');
    assert.deepEqual([code,breaks,em],[5,1,0]);
  }
  for(const shape of results.shapes)assert.deepEqual(shape,{list:'甲乙丙丁戊',literal:'1. 示例文字',caption:'实验',footer:'合计',
    span:2,cols:['40%','60%'],breaks:1,width:'22px',flex:'flex'});
  assert.match(results.nested,/3\. 先\n {3}- 后/);assert.equal(results.mixedAnchors,0);assert(results.ordinaryAnchors>=2);
  for(const align of results.align)assert.deepEqual(align,['left','center','right']);
  for(const align of results.valign)assert.deepEqual(align,['top','middle','bottom']);
  assert.equal(results.code,'python');assert.equal(results.codeText,'print("$x$")\n');
  assert.equal(results.richCode,'if x:\n  print(x)\n\ndone()\n','explicit breaks and indentation in imported code must survive Markdown conversion');
}

async function checkRichTextFidelity(page){
  const result=await page.evaluate(async()=>{
    const S=SubmissionRender;
    const source='<section id="js_content" style="padding:0 13px 5px">'+
      '<p><strong>标题：</strong>English title</p>'+
      '<p style="text-align:right"><span style="font-family:serif;font-size:10.5pt;font-weight:700">甲单位</span></p>'+
      '<p style="white-space:pre-wrap">第一行\n第二行  附注</p>'+
      '<p><a href="https://example.org/paper" title="开放论文">原文</a></p></section>';
    const article=(await S.render({mode:'html',source})).element;
    const body=el=>el.querySelector('[data-submission-body]');
    const md=S.toMarkdown(S.toEditableBody(article));
    const converted=(await S.render({mode:'markdown',source:md})).element;
    // Inline labels and link tooltips must survive even when the surrounding
    // paragraph can be represented in ordinary Markdown.
    const plain=(await S.render({mode:'html',source:'<p><strong>标题：</strong>English <span style="font-weight:bold">署名</span> <a href="https://example.org/" title="查看原文">链接</a></p>'})).element;
    const inline=body((await S.render({mode:'markdown',source:S.toMarkdown(S.toEditableBody(plain))})).element);
    const markedSource='<p>实验 <strong style="color:#aa2143">误差 <em>下降</em></strong> 与 '+
      '<a style="color:#005530" href="https://example.org/paper" title="原文">论文</a>，'+
      '<mark style="background:#bbddff">注释</mark>。</p>';
    const colored=(await S.render({mode:'html',source:markedSource})).element;
    const coloredDraft={mode:'html',theme:'iris',title:'',source:markedSource,element:colored};
    await SubmissionExport.run('copy',coloredDraft);
    const coloredClip=await navigator.clipboard.read(),clipboardHtml=await (await coloredClip[0].getType('text/html')).text();
    const archive=await JSZip.loadAsync((await SubmissionExport.run('bridge',coloredDraft)).blob);
    const archivedMd=await archive.file('article.md').async('string'), archivedHtml=await archive.file('article.html').async('string');
    const editorMd=S.toMarkdown(S.toEditableBody(colored));
    const inks=[];
    for(const draft of [editorMd,archivedMd]){
      const rendered=(await S.render({mode:'markdown',source:draft})).element;
      inks.push([rendered.querySelector('strong').style.color,rendered.querySelector('strong em').textContent,
        rendered.querySelector('a').style.color,rendered.querySelector('a').title,rendered.querySelector('a').href,
        rendered.querySelector('mark').style.backgroundColor]);
    }
    const draft={mode:'html',theme:'journal',source,title:'',element:article};
    await SubmissionExport.run('copy',draft);
    const [clip]=await navigator.clipboard.read();
    const copied=new DOMParser().parseFromString(await (await clip.getType('text/html')).text(),'text/html');
    const {blob}=await SubmissionExport.run('bridge',draft);
    const zip=await JSZip.loadAsync(blob),html=await zip.file('article.html').async('string');
    const reopened=(await S.render({mode:'html',source:html})).element;
    const read=el=>{
      document.body.append(el);
      const paras=body(el).querySelectorAll('p'),author=paras[1].querySelector('span');
      const metrics=[paras[0].textContent,paras[0].querySelector('strong')?.textContent,
        getComputedStyle(paras[1]).textAlign,author && getComputedStyle(author).fontSize,author && getComputedStyle(author).fontWeight,
        paras[2].innerText,paras[3].querySelector('a')?.title];
      el.remove();return metrics;
    };
    return {inks,clean:[editorMd,archivedMd,archivedHtml,clipboardHtml].every(text=>!text.includes('data-source-ink')),
      views:[article,converted,reopened].map(read),insets:[body(article),body(converted).firstElementChild,body(reopened)].map(b=>b.style.paddingRight),
      inline:[inline.querySelector('strong')?.textContent,inline.querySelector('span')?.style.fontWeight,inline.querySelector('a')?.title],
      copiedFace:copied.querySelector('p[style*="right"] span').style.fontFamily};
  });
  const expected=['标题：English title','标题：','right','14px','700','第一行\n第二行  附注','开放论文'];
  for(const view of result.views)assert.deepEqual(view,expected);
  assert.deepEqual(result.insets,['13px','13px','13px']);
  assert.deepEqual(result.inline,['标题：','bold','查看原文']);
  assert.ok(result.clean);
  for(const ink of result.inks)assert.deepEqual(ink,['rgb(170, 33, 67)','下降','rgb(0, 85, 48)','原文','https://example.org/paper','rgb(187, 221, 255)']);
  assert.equal(result.copiedFace,'serif');
}

async function checkResearchTemplates(page){
  const blue=await page.evaluate(async()=>{
    const source='## 05 方法\n\n### 配准\n\n> 核对**轮廓**。\n\n### 5.2 细节\n\n## 实验\n\n### 对照';
    const render=async(text,mode='markdown')=>(await SubmissionRender.render({theme:'ximengblue',mode,source:text})).element;
    const article=await render(source);
    const html=SubmissionRender.toEditableBody(article).innerHTML;
    const markdown=SubmissionRender.toMarkdown(article,{includeHeadingNumbers:true});
    const variants=[];
    for(const title of ['**05 方法**','**05** 方法','**05** **方法**','2.5D 医学图像','3.5倍加速','3.5 倍加速','50 个样本']){
      const el=await render('## '+title+'\n\n### 实验\n\n## 总结');
      const editable=SubmissionRender.toEditableBody(el).innerHTML;
      for(const view of [el,await render(editable,'html')]){
        const headings=[...view.querySelectorAll('h2,h3')].map(h=>h.textContent.trim());
        variants.push({title,headings,emptyBold:!!view.querySelector('strong:empty')});
      }
    }
    const pasted=await render('<section data-mpa-md-root="t" style="padding:10px 8px 14px"><section style="font-weight:650">小节</section></section>','html');
    return {
      headings:[article,await render(html,'html'),await render(markdown)].map(el=>
        [...el.querySelectorAll('h2,h3')].map(h=>h.textContent.trim())),
      variants,placement:article.querySelector('h2').style.flexDirection,
      emphasis:article.querySelector('blockquote strong').style.color,
      inset:pasted.style.paddingLeft,weight:pasted.querySelector('section section section').style.fontWeight
    };
  });
  for(const headings of blue.headings)assert.deepEqual(headings,['05 方法','5.1 配准','5.2 细节','06 实验','6.1 对照']);
  for(const {title,headings,emptyBold} of blue.variants){
    assert.deepEqual(headings,title.startsWith('**')?['05 方法','5.1 实验','06 总结']:['01 '+title,'1.1 实验','02 总结']);
    assert.equal(emptyBold,false);
  }
  assert.equal(blue.placement,'row-reverse');
  assert.equal(blue.emphasis,'rgb(36, 90, 161)');
  assert.equal(blue.inset,'');assert.equal(blue.weight,'650');

  const yellow=await page.evaluate(async()=>{
    const source=['## 一句话总结','','**题目：**示例','**作者：**甲','**单位：**学校','',
      '## 2. **实验**','','### 观察区域','','> 对比两幅图。'].join('\n');
    const draft={mode:'markdown',theme:'ximengyellow',source};
    const {element}=await SubmissionRender.render(draft);
    await SubmissionExport.run('copy',{...draft,element});
    const [item]=await navigator.clipboard.read();
    const pasted=new DOMParser().parseFromString(await (await item.getType('text/html')).text(),'text/html');
    const fields=[...pasted.querySelectorAll('p')].filter(p=>!p.closest('blockquote'));
    const read=root=>{
      const [first,second]=root.querySelectorAll('h2'),sub=root.querySelector('h3');
      return [first.textContent.replace(/\s/g,' '),first.style.marginTop,first.style.fontSize,first.style.color,
        first.style.textAlign,second.textContent,second.style.marginTop,second.querySelector('strong').style.color,
        sub.style.fontSize,sub.style.paddingLeft,root.querySelector('p').style.lineHeight,
        root.querySelector('blockquote p').style.lineHeight,root.querySelector('blockquote').style.backgroundColor];
    };
    return {values:[read(element),read(pasted)],padding:fields.map(p=>[p.style.paddingTop,p.style.paddingBottom])};
  });
  for(const value of yellow.values)assert.deepEqual(value,['1. 一句话总结','0px','18px','rgb(237, 184, 39)','center',
    '2. 实验','30px','inherit','17px','20px','2.1','1.8','rgba(255, 245, 227, 0.27)']);
  assert.deepEqual(yellow.padding,[['8px','0px'],['0px','0px'],['0px','8px']]);

  const rows=await page.evaluate(async()=>{
    const source=['## 章节','','~~原文~~ **订正**','','### 问题','','> 原文','','1. 步骤','','```python','run()','```','',
      '| 字段 | 记录 |','| --- | --- |','| 模态 | 红外 |'].join('\n');
    const features={
      ximengblue:['h2 > span:last-child','borderLeftWidth','5px'],
      ximengyellow:['h3','borderLeftColor','rgba(255, 177, 27, 0.49)'],
      ablation:['h2','borderTopWidth','1px'],replica:['li','borderTopLeftRadius','4px'],
      walkthrough:['pre','borderLeftWidth','5px'],datasheet:['tbody td','fontWeight','700'],
      pipeline:['ol','listStyleType','decimal-leading-zero'],gallerynote:['h2','textAlign','center'],
      synopsis:['blockquote','borderTopStyle','double'],questions:['h3','borderRightWidth','1px'],
      fieldbook:['ol','listStyleType','decimal-leading-zero'],rebuttal:['blockquote','borderLeftStyle','double'],
      bulletin:['blockquote','borderRightStyle','dashed'],column:['blockquote','borderRightWidth','2px'],
      derivation:['blockquote','borderRightStyle','double'],failure:['blockquote','borderTopStyle','dashed'],
      facing:['tbody td:nth-child(2)','backgroundColor','rgb(251, 241, 225)'],bilingual:['blockquote','fontStyle','italic'],
      milestones:['strong','borderTopLeftRadius','2px'],errata:['s','backgroundColor','rgb(248, 232, 235)'],
      spectrum:['tbody td:nth-child(2)','backgroundColor','rgb(255, 240, 223)'],lightbox:['blockquote','textAlign','center'],
      benchmark:['blockquote','borderTopStyle','dashed'],optics:['ol','listStyleType','lower-alpha'],
      notebook:['pre','borderTopWidth','4px'],annotation:['li','borderBottomStyle','dotted'],
      mechanics:['ol','borderLeftWidth','3px'],fieldtest:['blockquote','borderBottomWidth','1px'],
      opening:['blockquote','borderTopStyle','double'],digest:['blockquote','borderTopRightRadius','18px'],
      marginalia:['blockquote','borderRightWidth','4px'],literature:['ol','listStyleType','upper-roman'],
      roundtable:['tbody td:nth-child(2)','backgroundColor','rgb(229, 242, 238)'],seminar:['blockquote','borderTopLeftRadius','12px'],
      dispatch:['blockquote','borderLeftWidth','5px'],postcard:['h2','textAlign','right']
    };
    const read=(html)=>new DOMParser().parseFromString(html,'text/html');
    const result=[];
    for(const [theme,[selector,property,expected]] of Object.entries(features)){
      const draft={mode:'markdown',theme,source,title:'投稿模板',author:'测试',affiliation:'排版'};
      const {element}=await SubmissionRender.render(draft);
      const bundle=await SubmissionExport.run('bridge',{...draft,element});
      const zip=await JSZip.loadAsync(bundle.blob);
      const standalone=read(await zip.file('article.html').async('string'));
      const readerMarkdown=await zip.file('article.md').async('string');
      const reimport=await SubmissionRender.render({theme,source:readerMarkdown});
      const titles=el=>[...el.querySelectorAll('[data-submission-body] h2,h3')].map(h=>h.textContent.replace(/\s+/g,' ').trim());
      if(JSON.stringify(titles(element))!==JSON.stringify(titles(reimport.element)))throw Error(theme+' changed chapter numbers on Markdown re-import');
      const restored=await SubmissionExport.importZip(bundle.blob);
      const reopened=(await SubmissionRender.render(restored)).element;
      await SubmissionExport.run('copy',{...draft,element});
      const [item]=await navigator.clipboard.read();
      const pasted=read(await (await item.getType('text/html')).text());
      result.push({theme,expected,restored:restored.theme,values:[element,standalone,reopened,pasted].map(
        root=>root.querySelector(selector)?.style[property])});
    }
    return result;
  });
  for(const {theme,expected,restored,values} of rows){
    assert.equal(restored,theme);
    assert.deepEqual(values,Array(4).fill(expected),theme+' must preserve its layout in preview, HTML, reopened ZIP and rich text');
  }
  const imported=await page.evaluate(async()=>{
    const {element}=await SubmissionRender.render({mode:'html',theme:'errata',source:'<section data-mpa-action-id="x"><blockquote style="margin:3px 0"><strong>旧说明</strong> <s>例外</s></blockquote></section>'});
    const quote=element.querySelector('blockquote');
    return [quote.style.marginTop,quote.style.paddingLeft,...Array.from(quote.children,el=>el.style.backgroundColor)];
  });
  assert.deepEqual(imported,['3px','','',''],'WeChat HTML keeps its own quotation spacing and inline ink');
}

async function checkModuleEdges(page){
  const report=await page.evaluate(async()=>{
    const S=SubmissionRender;
    const ink=async theme=>{
      const {element}=await S.render({theme,source:'## **重点**与[链接](https://example.org)',
        headingStyles:{h2:{style:'reverse'}}});
      document.body.append(element);
      const h=element.querySelector('h2'),colors=[h,h.querySelector('strong'),h.querySelector('a')].map(el=>getComputedStyle(el).color);
      element.remove();return new Set(colors).size;
    };
    const source=['<div>保留作者的 HTML</div>','一般段落 $x_i$，同式 $x_i$。',
      '<span style="color:#0e6932">$x_i$</span>','$$\nF=I+V\n$$',
      '| 模型 | 读数 |\n| --- | ---: |\n| A | 30 |\n表 1　比较结果'].join('\n\n');
    const d={theme:'iris',mode:'markdown',title:'标题高度',source,headingStyles:{
      body:{color:'#9f1342',leading:'2.1'},caption:{look:'ticket'}}};
    const {element}=await S.render(d),htmlSource=element.querySelector('h1').style;
    const before=[...element.querySelectorAll('[data-formula]>svg')].map(n=>n.style.verticalAlign);
    const clip=element.cloneNode(true);
    await S.prepareFormulas(clip,{format:'wechat'});
    const copyColors=[...clip.querySelectorAll('[data-formula]>svg')].map(svg=>svg.style.color);
    const output=await SubmissionExport.run('bridge',{...d,element}),zip=await JSZip.loadAsync(output.blob);
    const html=await zip.file('article.html').async('string'),reader=new DOMParser().parseFromString(html,'text/html');
    const bitmaps=[...reader.querySelectorAll('img[data-tex]')];
    async function getInk(node){
      const blob=await zip.file(node.getAttribute('src')).async('blob');
      const image=await createImageBitmap(blob);
      const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
      const context=canvas.getContext('2d');context.drawImage(image,0,0);image.close();
      const {data}=context.getImageData(0,0,canvas.width,canvas.height);
      for(let i=0;i<data.length;i+=4)if(data[i+3]===255)return [...data.slice(i,i+3)];
      throw Error('formula has no painted pixels');
    }
    const again=(await S.render({...d,mode:'html',source:html})).element;
    const old=(await S.render({...d,mode:'html',source:html.replace(/data-heading-layout="[^"]*"/,'data-heading-layout=""')})).element;
    const heights=[htmlSource,again.querySelector('h1').style,old.querySelector('h1').style].map(s=>[s.fontSize,s.marginTop]);
    const line=element.querySelector('table+p');
    const roundtrip=[];
    for(const theme of ['ximengblue','coast-table','replyroom']){
      const settings={body:{font:'serif',color:'#353349',size:17,gap:'21',leading:'2.1',tracking:'0.05'}};
      const source='![插图](https://example.org/figure.png)\n图 1　示例\n\n问：为什么？\n答：用于对照。\n\n| 模型 | 分数 |\n| --- | --- |\n| A | 1 |\n表 1　结果';
      const params={source,theme,headingStyles:settings,retainImage:()=>true};
      const first=(await S.render(params)).element;
      const back=(await S.render({...params,mode:'html',source:S.toEditableBody(first).innerHTML})).element;
      const inspect=root=>[...root.querySelectorAll('[data-submission-part]')].map(n=>[
        n.dataset.submissionPart,n.textContent,n.style.color,n.style.fontSize,n.style.marginBottom,n.style.textAlign
      ]);
      roundtrip.push([theme,inspect(first),inspect(back),back.querySelectorAll('tbody tr').length]);
    }
    return {heights,copyColors,before,after:bitmaps.map(i=>i.style.verticalAlign),
      distinct:new Set(bitmaps.map(n=>n.getAttribute('src'))).size,pixels:await Promise.all(bitmaps.map(getInk)),
      caption:[line?.textContent,line?.style.borderLeftWidth,element.querySelectorAll('[data-source-start]').length],
      roundtrip,nested:again.querySelectorAll('[data-submission-equation] [data-submission-equation]').length,
      labels:await Promise.all(['optics','digest','iris'].map(ink))};
  });
  assert.deepEqual(report.heights,Array(3).fill(['27px','0px']));
  assert.deepEqual(report.labels,[1,1,1]);
  assert.deepEqual(report.caption,['表 1　比较结果','3px',0]);
  assert.deepEqual(report.before,report.after);assert.equal(report.nested,0);
  const red=[159,19,66],green=[14,105,50];
  assert.deepEqual(report.pixels,[red,red,green,red]);
  assert.deepEqual(report.copyColors,report.pixels.map(channels=>'rgb('+channels.join(', ')+')'));
  assert.equal(report.distinct,3);
  for(const [theme,first,back,rows] of report.roundtrip){
    assert.equal(rows,1,theme+' must keep the caption outside the table');
    assert.ok(first.length);assert.deepEqual(first,back,theme+' preserves theme-specific captions and Q&A');
  }
}

// 同一篇稿件直接选样式，与转 HTML 后只改文字、再选同一组样式，结果应该一致。
async function checkModuleReplacement(page){
  const cases=await page.evaluate(async()=>{
    const S=SubmissionRender;
    const source=['正文**重点**和**手改**。','问：如何选图？\n答：看 $x$。','> 先核对原图。','---',
      '表 1　系数 $k$ 的比较','| 模型 | 测量值 |\n| --- | ---: |\n| A | 13 |',
      '~~~python\noutput = run(x)\n~~~','最后一段。'].join('\n\n');
    const mix=(qa,caption,emphasis,table,code)=>({qa:{look:qa},caption:{look:caption},emphasis:{look:emphasis},
      table:{look:table},code:{look:code},body:{tracking:'0.05',indent:'2'}});
    const original=mix('bubble','bracket','label','first','night');
    const next=mix('thread','ticket','double','three-lines','top');
    const plain=mix('plain','plain','plain','plain','plain');
    const signature=el=>{
      const p=s=>[...el.querySelectorAll('p')].find(n=>n.textContent.startsWith(s));
      const nodes=[el.querySelector('strong'),p('问'),p('答'),p('表 1'),el.querySelector('th'),
        el.querySelector('td'),el.querySelector('td:last-child'),el.querySelector('pre'),el.querySelector('pre code')];
      const properties=['fontFamily','color','fontSize','fontWeight','padding','margin','borderLeft',
        'borderRight','borderBottom','borderRadius','textAlign','textIndent','letterSpacing','backgroundColor'];
      return nodes.map(n=>n?properties.map(key=>n.style[key]):null);
    };
    const report=[];
    for(const [from,theme] of [['roundtable','iris'],['iris','roundtable'],['errata','milestones']]){
      const start=(await S.render({source,theme:from,headingStyles:original})).element;
      const editor=S.toEditableBody(start);
      const marked=editor.querySelectorAll('strong')[1];
      marked.style.color='#812a5d';marked.style.backgroundColor='#f0ddee';
      const html=editor.innerHTML.replace('最后一段','新段落');
      for(const headingStyles of [next,plain,{}]){
        const opts={theme,headingStyles};
        const fresh=(await S.render({...opts,source:source.replace('最后一段','新段落')})).element;
        const changed=(await S.render({...opts,mode:'html',source:html})).element;
        const ink=changed.querySelectorAll('strong')[1].style;
        if(ink.color!=='rgb(129, 42, 93)'||ink.backgroundColor!=='rgb(240, 221, 238)')throw Error('lost a hand-edited color');
        if(headingStyles===next && !changed.querySelector('[data-submission-part="caption"] [data-formula] svg'))throw Error('formula disrupted caption');
        if(headingStyles===plain && changed.querySelector('pre').style.backgroundColor!=='transparent')throw Error('plain retained code background');
        report.push([from,theme,signature(fresh),signature(changed)]);
      }
    }
    return report;
  });
  for(const [from,to,fresh,changed] of cases)assert.deepEqual(changed,fresh,from+' to '+to+' retained old module styles');
}

async function test() {
  const url = 'http://127.0.0.1:8138/';
  const root = path.resolve(__dirname,'..');
  const browser = await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
  try {
    const context = await browser.newContext({viewport:{width:375,height:820}});
    await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(url).origin});
    const page = await context.newPage();
    await page.route('**/*',route=>{
      const dest = new URL(route.request().url());
      if(dest.href==='https://mmbiz.qpic.cn/qa/layout-fixture.png')return route.fulfill({path:path.join(root,'assets/favicon.png'),headers:{'access-control-allow-origin':'*','content-type':'image/png'}});
      if (dest.origin!==new URL(url).origin) return route.abort();
      if (dest.pathname==='/') return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/assets/site.css"><script src="/assets/submission-vendor/markdown-it.min.js"></script><script src="/assets/submission-render.js"></script><script src="/assets/submission-export.js"></script><div id="sink" contenteditable="true"></div>'});
      return route.fulfill({path:path.join(root,dest.pathname)});
    });
    await page.goto(url);
    const loader='**/tex-svg-full.js';
    let mathRequests=0;
    await page.route(loader,route=>{mathRequests++;return route.abort();});
    const renderFormulas=()=>page.evaluate(async()=>{
      const result=await SubmissionRender.render({source:'$z_1$ and $z_2$ and $z_3$'});
      return [result.element.querySelectorAll('[data-formula] svg').length,result.warnings];
    });
    let [visible,warnings]=await renderFormulas();
    assert.equal(visible,0);
    assert.ok(warnings.length);
    assert.equal(mathRequests,1,'a blocked component should only be requested once per render');
    await page.unroute(loader);
    await page.route(loader,route=>route.fulfill({contentType:'application/javascript',body:'/* Interrupted asset */'}));
    [visible,warnings]=await renderFormulas();
    assert.equal(visible,0);
    assert.ok(warnings.some(message=>message.includes('组件未能加载')),'a partial script is a retriable component failure');
    await page.unroute(loader);
    [visible,warnings]=await renderFormulas();
    assert.equal(visible,3,'the same three formulas can be rendered after the network returns');
    assert.deepEqual(warnings,[]);

    await checkManuscriptLines(page);
    await checkPaperTextures(page);
    await checkTitleBackground(page);
    await checkTemplateCopyLayout(page);
    await checkPaperListCopy(page);
    await checkManuscriptLinkRows(page);
    await checkImportedLinksAndVectors(page);
    await checkImportedLayout(page);
    await checkFormatRoundTrip(page);
    await checkRichTextFidelity(page);
    const fidelity=await page.evaluate(async()=>{
      const html='<section id="js_content"><h1 style="font-size:20px;text-align:center;margin-bottom:12px">示例标题</h1>'+
        '<table style="width:100%;border-collapse:collapse"><tr><td style="padding:3pt 6pt;border-top:1pt solid #369;border-left:none">数值</td></tr></table>'+
        '<img style="width:480px;height:180px" src="https://mmbiz.qpic.cn/qa/layout-fixture.png"></section>';
      const draft={source:html,mode:'html',title:'示例标题',theme:'journal'};
      const {element}=await SubmissionRender.render(draft),parent=document.createElement('div');
      parent.style.width='240px';parent.append(element);document.body.append(parent);
      const measure=article=>{
        const h=article.querySelector('h1'),c=article.querySelector('td'),img=article.querySelector('img');
        return [article.querySelectorAll('h1').length,h.style.fontSize,h.style.textAlign,h.style.borderBottomStyle,
          parseFloat(getComputedStyle(c).paddingLeft),c.style.borderLeftStyle,img.width,img.height];
      };
      const before=measure(element),exported=await SubmissionExport.run('bridge',{...draft,element});
      const zip=await JSZip.loadAsync(exported.blob),saved=await zip.file('article.html').async('string');
      const reopened=await SubmissionRender.render({...draft,source:saved,resolveImage:()=> 'https://mmbiz.qpic.cn/qa/layout-fixture.png'});
      parent.replaceChildren(reopened.element);const after=measure(reopened.element);parent.remove();
      return [before,after];
    });
    for(const variant of fidelity)assert.deepEqual(variant,[1,'20px','center','none',8,'none',240,90]);

    const source = String.raw`# 稿件

## 实验

输入 $I_1$ 与 $V$。

$$
\begin{aligned} F &= \frac{I_1+V}{2} \\ L &= \sqrt{x^2+y^2} \end{aligned}
$$

# 另一节`;
    const figures = await page.evaluate(async source=>{
      const r = await SubmissionRender.render({source,title:'稿件'});
      const article=r.element;
      document.body.append(article);
      const nodes=[...article.querySelectorAll('[data-formula]')];
      const mapped=article.cloneNode(true);
      await SubmissionRender.prepareFormulas(mapped,{format:'wechat',imageUrls:{V:'https://mmbiz.qpic.cn/example.png'}});
      const offline=article.cloneNode(true);
      await SubmissionRender.prepareFormulas(offline,{format:'png'});
      const images=[...offline.querySelectorAll('img[data-tex]')];
      const alpha=[];
      for(const img of images){
        await img.decode();
        const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
        const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
        const rgba=ctx.getImageData(0,0,c.width,c.height).data;
        alpha.push(rgba.some((n,i)=>i%4===3&&n>80) && img.naturalWidth===Number(img.dataset.w));
      }
      const copied=article.cloneNode(true);await SubmissionRender.prepareFormulas(copied,{format:'wechat'});
      await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([copied.outerHTML],{type:'text/html'})})]);
      const fromCopy=await SubmissionRender.render({mode:'html',source:copied.querySelector('[data-submission-body]').innerHTML});
      return {warnings:r.warnings,titles:[...article.querySelectorAll('h1')].map(n=>n.textContent),
        formulas:nodes.map(n=>({tex:n.dataset.formula,block:n.getAttribute('display'),
          named:n.querySelector('svg[aria-label] title')?.textContent,paths:n.querySelectorAll('path').length})),
        md:SubmissionRender.toMarkdown(fromCopy.element),alpha,mapped:mapped.querySelector('img')?.getAttribute('src')};
    },source);
    assert.deepEqual(figures.warnings,[]);assert.deepEqual(figures.titles,['稿件','另一节']);
    assert.deepEqual(figures.formulas.map(n=>n.block),[null,null,'true']);
    assert.ok(figures.formulas.every(n=>n.tex===n.named&&n.paths>0));
    assert.ok(figures.md.includes('输入 $I_1$ 与 $V$'));assert.match(figures.md,/\$\$\n\\begin\{aligned\}/);
    assert.deepEqual(figures.alpha,[true,true,true]);assert.match(figures.mapped,/mmbiz\.qpic\.cn/);
    await page.locator('#sink').focus();await page.keyboard.press('ControlOrMeta+v');
    await page.waitForFunction(()=>document.querySelectorAll('#sink [data-formula] svg path').length>0);
    assert.equal(await page.locator('#sink [data-formula] svg').count(),3);

    const checks=await page.evaluate(async()=>{
      const svg='<svg width="50" height="20"><path d="M0 0H2"/></svg>';
      const plugin='<span><mjx-container display="true" data-formula="a+b">'+svg+'</mjx-container></span>';
      const mml='<math display="block"><mfrac><mi>u</mi><mn>2</mn></mfrac></math>';
      const src='<section><div><h1>同名</h1></div></section>'+plugin+mml+'<h1>同名</h1><p><img data-w="1080" style="width:1080px" src="https://example.invalid/image.png"></p>';
      const r=await SubmissionRender.render({mode:'html',source:src,title:'同名'});
      const broken=await SubmissionRender.render({source:'错误 $\\notAMathJaxCommand$，另有 ![缺失图片](missing.png)'});
      const currency=await SubmissionRender.render({source:'价格 $3.50 到 $7.00，代码 `$x$` 和 \\$y，变量 $x$。'});
      const numbered=await SubmissionRender.render({source:String.raw`$$\begin{equation}F=\frac{I_1+I_2}{2}\tag{17}\end{equation}$$`});
      document.body.append(numbered.element);
      const numberedCanvases=[...numbered.element.querySelectorAll('svg svg')];
      const template=new DOMParser().parseFromString(await (await fetch('/submission.html')).text(),'text/html');
      const themes={};
      for(const option of template.querySelectorAll('#sub-theme option')){
        const theme=option.value;
        const {element}=await SubmissionRender.render({source:'## 章节\n\n段落\n\n### 术语\n\n> 摘引\n\n- 步骤\n\n1. 条目\n\n| 甲 | 乙 |\n| --- | --- |\n| 1 | 2 |\n| 3 | 4 |',theme});
        const layout=SubmissionRender.layoutFromHtml('<main>'+element.outerHTML+'</main>');
        const reopened=(await SubmissionRender.render({mode:'html',theme,source:'<main>'+element.outerHTML+'</main>'})).element;
        for(const tag of ['ul','ol'])if(reopened.querySelector(tag).style.listStyleType!==element.querySelector(tag).style.listStyleType)throw Error(theme+' lost its '+tag+' markers after reopening HTML');
        const numeric=element.querySelector('table').style.fontVariantNumeric;
        if(numeric && reopened.querySelector('table').style.fontVariantNumeric!==numeric)throw Error(theme+' lost its numeric table formatting');
        const h2=element.querySelector('h2');
        themes[theme]={color:h2.style.color,restored:layout?.theme,align:h2.style.textAlign,
          title:h2.textContent,badge:!!h2.querySelector('[data-heading-badge]'),pattern:element.style.backgroundImage,
          quote:element.querySelector('blockquote').style.borderTopWidth,headingCell:element.querySelector('th').style.paddingTop,
          list:element.querySelector('ul').style.listStyleType,indent:element.querySelector('p').style.textIndent,table:element.querySelector('table').style.borderBottomWidth,
          stripes:[...element.querySelectorAll('tbody tr')].map(tr=>tr.cells[0].style.backgroundColor),round:element.querySelector('blockquote').style.borderTopRightRadius,
          rail:element.querySelector('ol').style.borderLeftWidth,term:element.querySelector('h3').style.backgroundColor,order:element.querySelector('ol').style.listStyleType};
      }
      return {mml:r.element.querySelectorAll('[data-mathml] svg').length,editor:r.element.querySelector('[data-formula]')?.dataset.formula,
        headings:r.element.querySelectorAll('h1').length,imageWidth:r.element.querySelector('img')?.style.width,original:r.element.querySelector('img')?.dataset.w,
        md:SubmissionRender.toMarkdown(r.element),invalid:broken.element.querySelectorAll('[data-invalid-formula]').length,missing:broken.element.querySelectorAll('[data-missing-image]').length,
        currency:[...currency.element.querySelectorAll('[data-formula]')].map(n=>n.dataset.formula),
        numbered:numberedCanvases.map(n=>getComputedStyle(n).width),themes};
    });
    assert.equal(checks.mml,1);assert.equal(checks.editor,'a+b');assert.equal(checks.headings,2);
    assert.equal(checks.imageWidth,'1080px');assert.equal(checks.original,'1080');assert.match(checks.md,/<mfrac>/);
    assert.equal(checks.invalid,1);assert.equal(checks.missing,1);assert.deepEqual(checks.currency,['x']);
    assert.equal(checks.numbered.length,2);assert.ok(checks.numbered.every(w=>w!=='24px'));
    const variants=await page.evaluate(async()=>{
      const S=SubmissionRender,styles={};
      const controls=new DOMParser().parseFromString(await (await fetch('/submission.html')).text(),'text/html');
      const source='## 方法\n\n> 导语\n\n---\n\n问：如何配准？\n\n答：先找边缘。\n\n![图](https://example.org/test.png)\n\n作者：署名';
      const selectors={image:'p:has(img)',quote:'blockquote',divider:'hr',qa:'p'};
      for(const [key,sel] of Object.entries(selectors)){
        const field=controls.querySelector('#sub-setting-'+key+'-look');
        const samples=new Set();
        for(const option of Array.from(field.options).slice(2)){
          const {element}=await S.render({source,headingStyles:{[key]:{look:option.value}},retainImage:()=>true});
          const nodes=key==='qa'?[...element.querySelectorAll('p')].filter(n=>/^[问答]：/.test(n.textContent)):[element.querySelector(sel)];
          samples.add(nodes.map(n=>n.style.cssText).join('|'));
        }
        styles[key]=samples.size;
      }
      const html='<p><img width="24" src="https://example.org/icon.png"></p><p>行内<img src="https://example.org/image.png"></p>';
      const {element}=await S.render({source:html,mode:'html',headingStyles:{image:{look:'gallery'}},retainImage:()=>true});
      return {...styles,unchanged:[...element.querySelectorAll('p')].every(n=>!n.style.borderBottomWidth)};
    });
    assert.deepEqual(variants,{image:12,quote:12,divider:12,qa:12,unchanged:true});
    const modules=await page.evaluate(async()=>{
      const controls=new DOMParser().parseFromString(await (await fetch('/submission.html')).text(),'text/html');
      const S=SubmissionRender,counts={};
      const source='**问：** 红外？\n**答：** 看轮廓。\n\nQ1: Why?\nA1: Texture.\n\n**作者**：姓名\n**单位**：学校\n\n检查**对齐误差**。\n\n![图](https://example.org/test.png)\n\n图 1：结构\n\n| 方法 | 值 |\n|:---|---:|\n| A | 10 |\n| B | 23 |\n\n~~~python\nx = 1\n~~~';
      const render=async settings=>(await S.render({source,headingStyles:settings,retainImage:()=>true})).element;
      const element=await render({qa:{look:'bubble'},table:{look:'three-lines'},emphasis:{look:'label'}});
      const paragraphs=[...element.querySelectorAll('p')];
      for(const [key,selector] of Object.entries({emphasis:'p strong',table:'td,th',code:'pre',caption:'p:has(img)+p'})){
        const variants=new Set();
        for(const option of [...controls.querySelector('#sub-setting-'+key+'-look').options].slice(2)){
          const el=await render({[key]:{look:option.value}});
          variants.add([...el.querySelectorAll(selector)].map(n=>n.style.cssText).join('|'));
        }
        counts[key]=variants.size;
      }
      const html='<p><img data-w="18" style="width:100%" src="https://example.org/icon.png"></p><p style="width:18px"><img style="width:100%" src="https://example.org/flower.png"></p><table><tr><td>保留</td></tr></table>';
      const original=(await S.render({source:html,mode:'html',retainImage:()=>true})).element;
      const styled=(await S.render({source:html,mode:'html',headingStyles:{image:{look:'album'},table:{look:'three-lines'}},retainImage:()=>true})).element;
      return {counts,lines:paragraphs.slice(0,4).map(p=>[p.dataset.sourceStart,!!p.style.borderRadius]),
        kept:paragraphs[4].textContent.includes('单位')&&!paragraphs[4].querySelector('strong').style.backgroundColor,
        align:[...element.querySelectorAll('tbody tr:first-child td')].map(n=>n.style.textAlign),
        untouched:original.querySelector('[data-submission-body]').innerHTML===styled.querySelector('[data-submission-body]').innerHTML};
    });
    assert.deepEqual(modules.counts,{emphasis:8,table:8,code:8,caption:8});
    assert.deepEqual(modules.lines,[['0',true],['1',true],['3',true],['4',true]]);
    assert.deepEqual(modules.align,['left','right']);
    assert.ok(modules.kept&&modules.untouched);
    const compact=await page.evaluate(async()=>{
      const headingStyles={caption:{look:'ticket'},image:{look:'album'},qa:{look:'bubble'},
        table:{look:'three-lines'},emphasis:{look:'accent',color:'#1467ac'}};
      const picture='![输入](https://example.org/model.png)';
      const data='| 名称 | 数值 |\n|---|---:|\n| 方法 | 1 |';
      const read=async source=>(await SubmissionRender.render({source,headingStyles,retainImage:()=>true,theme:'errata'})).element;
      const probe=await read(picture+'\n**图 1**　模型结构\n\n问：比较几路？\n答：$2$ 路，使用 ' + String.fromCharCode(96)+'max()'+String.fromCharCode(96)+'。\n\n'+data+'\n表 1　实验结果');
      const cells=await read(data+'\n| 表 1 数据 | |');
      const prose=await read(picture+'\n图 1 的实验安排见正文。');
      const ink=await read('研究**对照**。<strong style="color:#de1043">标注</strong>');
      return {
        lines:[...probe.querySelectorAll('[data-submission-body] > *')].map(n=>[+n.dataset.sourceStart,+n.dataset.sourceEnd]),
        frame:probe.querySelector('p').style.borderLeftStyle,
        figures:probe.querySelectorAll('p[style*="border-left: 3px"]').length,
        answer:!!probe.querySelector('p[style*="border-radius"] [data-formula] svg')&&!!probe.querySelector('p[style*="border-radius"] code'),
        explicit:cells.querySelectorAll('tbody tr').length,
        prose:prose.querySelectorAll('p').length,
        colors:[...ink.querySelectorAll('strong')].map(n=>n.style.color)
      };
    });
    assert.deepEqual(compact,{lines:[[0,1],[1,2],[3,4],[4,5],[6,9],[9,10]],frame:'double',figures:2,answer:true,
      explicit:2,prose:1,colors:['rgb(20, 103, 172)','rgb(222, 16, 67)']});
    const previousThemes=['journal','ink','forest','iris','vermilion','ocean','amber','cobalt','plum','graphite'];
    assert.equal(new Set(previousThemes.map(theme=>checks.themes[theme].color)).size,previousThemes.length);
    for(const theme of [...previousThemes,'celadon','blueprint','terracotta','berry'])assert.ok(checks.themes[theme],theme+' appears in the theme picker');
    for(const [theme,rendered] of Object.entries(checks.themes))assert.equal(rendered.restored,theme,'standalone HTML restores '+theme);
    assert.equal(checks.themes.celadon.title,'一、章节');assert.equal(checks.themes.celadon.align,'center');
    assert.match(checks.themes.blueprint.title,/^1\./);assert.match(checks.themes.blueprint.pattern,/^url\("data:image\/png;base64,/);
    assert.equal(checks.themes.terracotta.badge,true);assert.equal(checks.themes.terracotta.pattern,'none');
    assert.match(checks.themes.berry.pattern,/^url\("data:image\/png;base64,/);assert.equal(checks.themes.berry.align,'center');
    assert.equal(checks.themes.review.quote,'1px');assert.equal(checks.themes.briefing.headingCell,'5px');
    assert.equal(checks.themes.protocol.list,'square');assert.equal(checks.themes.atlas.align,'right');
    assert.equal(checks.themes.letter.indent,'2em');assert.equal(checks.themes.proceedings.table,'2px');
    assert.ok(checks.themes.databrief.stripes[0]);assert.equal(checks.themes.databrief.stripes[1],'');
    assert.equal(checks.themes.interview.round,'13px');assert.equal(checks.themes.logbook.rail,'2px');
    assert.ok(checks.themes.glossary.term && checks.themes.glossary.term!=='transparent');
    assert.equal(checks.themes.reference.order,'upper-roman');assert.equal(checks.themes.lesson.order,'upper-alpha');
    const layout=await page.evaluate(async()=>{
      const S=SubmissionRender;
      const source=['# **稿件**','','## 景深','','### 分支','','#### 对照','','## 融合策略','','### 3. 手写编号','',
        '| A | B |','| --- | --- |','| 1 | 2 |','','$$','F=A+B','$$','','```js','f()','```','','> 注','','- 项'].join('\n');
      const choices={h1:{style:'plain',align:'center',numbering:'decimal',font:'kai',size:38,color:'#665544'},
        h2:{style:'badge',align:'center',numbering:'chinese',font:'serif',size:'26',color:'#754897'},
        h3:{style:'sidebar',align:'right',numbering:'decimal'},h4:{style:'underline',align:'left',numbering:'none'},
        body:{font:'sans',size:19,color:'#204060'},paper:{pattern:'grid',color:'#164C77'}};
      const opts={source,headingStyles:choices,theme:'plum',title:'稿件',mode:'markdown'};
      const article=(await S.render(opts)).element;document.body.append(article);
      const body=article.querySelector('[data-submission-body]'),title=article.querySelector('h1');
      const headings=[...body.querySelectorAll('h2,h3,h4')];
      const ranges=[...article.querySelectorAll('[data-source-start]')].map(n=>[n.tagName,+n.dataset.sourceStart,+n.dataset.sourceEnd]);
      headings[0].style.setProperty('--sub-align-offset','330px');
      const edited=S.toEditableBody(article);
      const converted=(await S.render({...opts,mode:'html',source:edited.innerHTML})).element;
      const markdown=S.toMarkdown(body), read=S.toMarkdown(body,{includeHeadingNumbers:true});
      const html=['<!--','<h2>假的锚点</h2>','-->','<script>',"const x = '<p>跳过</p>';",
        '</script>','<h2 title=">">一</h2>','','<p data-name=">">','真实段落','</p>','<p>A</p><p>B</p>',
        '<p',' title=">">末段</p>','<img src="missing-local.png">'].join('\n');
      const htmlResult=(await S.render({source:html,mode:'html'})).element;
      const wechat=['<div class="page">','<nav><p>导航</p></nav>','<section id="js_content" class="rich_media_content">',
        '<section>','<div>','<h2>真实章节</h2>','<p>真实正文</p>','</div>','</section>','</section>','<footer>页脚</footer>','</div>'].join('\n');
      const own=['<main>','<article>','<section data-submission-meta><h1>题目</h1></section>','<section data-submission-body>',
        '<p>投稿包第一段</p>','<blockquote>摘录</blockquote>','</section>','</article>','</main>'].join('\n');
      async function contentRanges(source){
        const out=(await S.render({mode:'html',source})).element;
        return {ranges:[...out.querySelectorAll('[data-source-start]')].map(n=>[n.tagName,+n.dataset.sourceStart,+n.dataset.sourceEnd]),
          paragraphs:out.querySelectorAll('section section div > p').length,text:out.textContent};
      }
      const publicRanges=await contentRanges(wechat),exportedRanges=await contentRanges(own);
      const standalone=S.layoutFromHtml('<main>'+article.outerHTML+'</main>');
      const foreign=S.layoutFromHtml('<section>'+article.outerHTML+'</section>');
      await SubmissionExport.run('copy',{...opts,element:article});
      const items=await navigator.clipboard.read();const frag=document.createElement('template');
      frag.innerHTML=await(await items.find(i=>i.types.includes('text/html')).getType('text/html')).text();
      const clipboard=frag.content.querySelector('article');
      return {ranges,publicRanges,exportedRanges,htmlRanges:[...htmlResult.querySelectorAll('[data-source-start]')].map(n=>[n.tagName,+n.dataset.sourceStart,+n.dataset.sourceEnd]),
        title:title.textContent,titleEmphasis:!!title.querySelector('strong'),titleFont:title.style.fontFamily,
        heading:headings.map(n=>n.textContent),align:headings[0].style.textAlign,size:headings[0].style.fontSize,
        headingColor:headings[0].style.color,sidebar:headings[1].style.borderLeftWidth,underline:headings[2].style.borderBottomWidth,
        bodyColor:body.style.color,bodySize:body.style.fontSize,bodyFont:body.style.fontFamily,
        paper:article.style.backgroundImage,normalized:S.normalizeHeadingStyles(choices),standalone,foreign,
        edited:edited.outerHTML,converted:[...converted.querySelectorAll('h2,h3,h4')].map(n=>n.textContent),markdown,read,
        copied:{font:clipboard.querySelector('h2').style.fontFamily,text:clipboard.querySelector('h2').textContent,paper:clipboard.style.backgroundImage,
          meta:clipboard.outerHTML.includes('data-source-start')||clipboard.outerHTML.includes('--sub-align-offset')||clipboard.outerHTML.includes('data-submission-layout')},
        invalid:S.normalizeHeadingStyles({h1:{color:'url(file)',font:'url(unknown)',size:88},paper:{color:'#abcd',pattern:'anything'}})};
    });
    assert.deepEqual(layout.ranges.map(r=>r.slice(1)),[[0,1],[2,3],[4,5],[6,7],[8,9],[10,11],[12,15],[16,19],[20,23],[24,25],[26,27]]);
    assert.deepEqual(layout.htmlRanges,[]);
    assert.deepEqual(layout.publicRanges.ranges,[]);
    assert.equal(layout.publicRanges.paragraphs,1);assert(!/导航|页脚/.test(layout.publicRanges.text));
    assert.deepEqual(layout.exportedRanges.ranges,[]);assert.match(layout.exportedRanges.text,/投稿包第一段/);
    assert.equal(layout.title,'稿件');assert(layout.titleEmphasis);assert.match(layout.titleFont,/Kaiti/i);
    assert.deepEqual(layout.heading,['一、景深','1.\u00a0分支','对照','二、融合策略','3. 手写编号']);assert.deepEqual(layout.converted,layout.heading);
    assert.equal(layout.align,'center');assert.equal(layout.size,'26px');assert.equal(layout.headingColor,'rgb(117, 72, 151)');
    assert.equal(layout.sidebar,'4px');assert.equal(layout.underline,'2px');assert.equal(layout.bodyColor,'rgb(32, 64, 96)');assert.equal(layout.bodySize,'19px');
    assert.match(layout.bodyFont,/sans-serif/);assert.match(layout.paper,/^url\("data:image\/png;base64,/);
    assert.equal(layout.foreign,null);assert.equal(layout.standalone.theme,'plum');assert.deepEqual(layout.standalone.headingStyles,layout.normalized);
    assert.equal(layout.normalized.paper.color,'#164c77');assert.equal(layout.normalized.h2.size,26);
    assert.equal(layout.invalid.h1.font,'theme');assert.equal(layout.invalid.h1.color,'theme');assert.equal(layout.invalid.h1.size,'theme');
    assert.deepEqual(layout.invalid.paper,{pattern:'theme',color:'theme'});
    assert(!/data-heading-number|data-source-start|data-source-end|--sub-align-offset/.test(layout.edited));
    assert.match(layout.markdown,/## 景深/);assert.match(layout.read,/## 一、景深/);
    assert.match(layout.copied.font,/serif/);assert.equal(layout.copied.paper,layout.paper);assert.equal(layout.copied.text,layout.heading[0]);assert(!layout.copied.meta);
    await checkResearchTemplates(page);
    await checkModuleEdges(page);
    await checkModuleReplacement(page);
    console.log('Submission rendering, clipboard formulas, '+Object.keys(checks.themes).length+' themes, per-level typography, source ranges, paper patterns and round-trip editing passed.');
  } finally {await browser.close();}
}
test().catch(err=>{console.error(err);process.exitCode=1;});

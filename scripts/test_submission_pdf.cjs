// Run with Playwright, Chromium, pdftoppm and pdftotext installed.
// Set PDF_TEST_OUTPUT to retain the four PDFs and their per-page ink scans.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const origin='https://submission.test';

function inkMargins(pgm){
  // pdftoppm writes an 8-bit binary PGM at 72 dpi, so one pixel equals one PDF point.
  const header=/^P5\s+(\d+)\s+(\d+)\s+255\s/.exec(pgm.subarray(0,100).toString('ascii'));
  assert.ok(header,'unexpected raster format');
  const width=Number(header[1]),height=Number(header[2]),offset=header[0].length;
  assert.equal(pgm.length-offset,width*height);
  let left=width,right=-1,top=height,bottom=-1;
  for(let y=0;y<height;y++) for(let x=0;x<width;x++){
    if(pgm[offset+y*width+x]>=240) continue;
    left=Math.min(x,left);right=Math.max(x,right);top=Math.min(y,top);bottom=Math.max(y,bottom);
  }
  assert.notEqual(right,-1,'empty printed page');
  return {width,height,mm:[left,top,width-right-1,height-bottom-1].map(n=>n*25.4/72)};
}

async function main(){
  const retained=process.env.PDF_TEST_OUTPUT;
  const dir=retained||await fs.mkdtemp(path.join(os.tmpdir(),'mmif-pdf-'));
  await fs.mkdir(dir,{recursive:true});
  const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
  try{
    const ctx=await browser.newContext({viewport:{width:1200,height:840}});
    await ctx.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin) return route.abort();
      if(url.pathname==='/') return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><button id="print">Print</button>'+['submission-vendor/markdown-it.min.js','submission-render.js','submission-export.js'].map(f=>'<script src="/assets/'+f+'"></script>').join('')});
      if(!/^\/assets\/[a-z0-9._/-]+$/i.test(url.pathname)) return route.abort();
      await route.fulfill({path:path.join(root,url.pathname)});
    });
    const p=await ctx.newPage();await p.goto(origin);
    const rowCount=63;
    await p.evaluate(async rows=>{
      const table=['| Case | Measurement |','| --- | --- |',...Array.from({length:rows},(_,i)=>'| ROW'+String(i).padStart(3,'0')+' | Preserved across table and page boundaries. |')].join('\n');
      const para=Array.from({length:35},(_,i)=>'Paragraph '+i+' — Typical academic copy wraps naturally. The discussion continues with the method, its limitations and the model results.').join('\n\n');
      const source=[para,'## 不同尺度的融合','$$F = \\frac{I+V}{2}$$','![Model diagram](https://submission.test/assets/submission-model.png)\n图 1　模型结构',
        '~~~python\nprint("CODEMARKER")\nprint("CODEEND")\n~~~','问：QUERY 两种模态？\n答：REPLY 红外与可见光。','表 1　TABLECAP',table,para,'ENDMARKER'].join('\n\n');
      const draft={mode:'markdown',theme:'journal',title:'论文解读 / Print margin test',author:'汐萌',affiliation:'视觉融合实验室',source,
        headingStyles:{image:{look:'album'},caption:{look:'ticket'},qa:{look:'bubble'},code:{look:'night'},
          table:{look:'three-lines'},h2:{style:'reverse',numbering:'padded'}}};
      const rendered=await SubmissionRender.render(draft);
      if(rendered.warnings.length) throw Error(rendered.warnings.join(' '));
      draft.element=rendered.element;
      document.querySelector('button').onclick=()=>{SubmissionExport.run('pdf',draft);};
    },rowCount);
    const popup=ctx.waitForEvent('page');await p.locator('button').click();const view=await popup;
    await view.waitForFunction(()=>{const b=document.querySelector('[data-print]');return b&&!b.disabled;});
    assert.equal(await view.locator('article svg').count(),1);
    assert.equal(await view.locator('article img').evaluate(img=>img.naturalWidth>0),true);
    assert.equal(await view.locator('article [data-keep-next]').count(),3,'picture, question and table title each stay with their neighbour');
    assert.equal(await view.locator('pre[data-keep-block]').count(),1);
    assert.deepEqual(await view.locator('article').evaluate(el=>{
      const s=sel=>el.querySelector(sel).style;
      return [s('h2').color,s('pre').backgroundColor,s('th').borderTopWidth,
        el.querySelector('img').parentElement.style.borderLeftStyle,el.querySelector('img').parentElement.nextElementSibling.style.borderLeftWidth,
        [...el.querySelectorAll('p')].find(n=>n.textContent.startsWith('答：')).style.marginLeft];
    }),['rgb(255, 255, 255)','rgb(25, 35, 56)','2px','double','3px','6%']);
    for(const width of [390,1200]){
      await view.setViewportSize({width,height:840});
      const layout=await view.locator('main').evaluate(main=>[getComputedStyle(main).display,main.clientWidth,getComputedStyle(main).paddingTop]);
      assert.deepEqual(layout,['block',Math.min(width,720),'28px']);
    }
    for(const format of ['A4','Letter']) for(const zero of [false,true]){
      // CSS @page generally takes precedence over CDP's numeric margins. Also
      // override it explicitly to exercise the print UI's "None" behavior.
      const override=zero?await view.addStyleTag({content:'@page {margin:0!important}'}):null;
      const id=format+'-'+(zero?'none':'default'),base=path.join(dir,id),pdf=base+'.pdf';
      await view.pdf({path:pdf,format,preferCSSPageSize:true,printBackground:true,
        ...(zero?{margin:{top:0,right:0,bottom:0,left:0}}:{})});
      if(override) await override.evaluate(style=>style.remove());
      execFileSync('pdftoppm',['-r','72','-gray',pdf,base]);
      const pages=(await fs.readdir(dir)).filter(n=>n.startsWith(id+'-')&&n.endsWith('.pgm')).sort();
      assert(pages.length>=4,'fixture must cover first, middle and final sheets');
      const minima=[Infinity,Infinity,Infinity,Infinity];
      for(const name of pages){
        const scan=inkMargins(await fs.readFile(path.join(dir,name)));
        const expected=format==='A4'?[595,842]:[612,792];
        assert(Math.abs(scan.width-expected[0])<=2 && Math.abs(scan.height-expected[1])<=2,name+' wrong paper size');
        scan.mm.forEach((value,i)=>{
          minima[i]=Math.min(minima[i],value);
          assert(value>=15,name+' has ink '+value.toFixed(2)+' mm from '+['left','top','right','bottom'][i]+' edge');
        });
      }
      // Widow/orphan and table-row rules can naturally leave extra space at
      // the bottom. The other three edges should stay near the intended frame.
      assert(minima.slice(0,3).every(n=>n<=25),id+' unexpectedly large margins: '+minima.join(', '));
      const text=execFileSync('pdftotext',['-layout',pdf,'-'],{encoding:'utf8'});
      const rows=text.match(/ROW\d{3}/g)||[];
      assert.equal(rows.length,rowCount);assert.equal(new Set(rows).size,rowCount);assert((text.match(/Measurement/g)||[]).length>=2,'table header must repeat');
      assert(text.includes('CODEMARKER')&&text.includes('ENDMARKER'));assert(!text.includes('保存为 PDF'));
      const sheets=text.split('\f');
      for(const [start,end] of [['CODEMARKER','CODEEND'],['QUERY','REPLY'],['TABLECAP','ROW000']]){
        assert(sheets.some(s=>s.includes(start)&&s.includes(end)),id+' split '+start+' and '+end);
      }
      console.log(id+': '+pages.length+' pages; minimum left/top/right/bottom '+minima.map(n=>n.toFixed(1)).join(' / ')+' mm');
    }
  }finally{
    await browser.close();if(!retained) await fs.rm(dir,{recursive:true,force:true});
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});

const assert=require('node:assert/strict');
const {sourceField}=require('./submission_test_source.cjs');

module.exports=async function testTextMarks(browser,base){
  for(const width of [1360,390,320]){
    const ctx=await browser.newContext({viewport:{width,height:850}});
    try{
      await ctx.addInitScript(()=>{
        // Capture the same rich MIME payload without changing the user's clipboard.
        Object.defineProperty(navigator.clipboard,'write',{configurable:true,value:async items=>{
          window.markClipboard=await(await items[0].getType('text/html')).text();
        }});
      });
      const p=await ctx.newPage();
      await p.goto(new URL('submission.html',base).href,{waitUntil:'domcontentloaded'});
      await p.waitForFunction(()=>window.SubmissionSource && !document.querySelector('.sub-panes').inert);
      const field=sourceField(p),dialog=p.locator('#sub-ink-dialog');
      const select=async(text,length=text.length)=>{
        await p.evaluate(([needle,size])=>{
          const offset=document.querySelector('#sub-source').value.indexOf(needle);
          if(offset<0)throw Error('Missing source text '+needle);
          window.SubmissionSource.setSelection(offset,offset+size);
        },[text,length]);
      };
      const open=kind=>p.locator('[data-ink-tool="'+kind+'"]').click();
      const checkSwatches=async()=>{
        const buttons=dialog.locator('.sub-ink-swatches button');
        const grid=await buttons.evaluateAll(nodes=>{
          const rows=new Map();
          for(const n of nodes){
            const y=Math.round(n.getBoundingClientRect().top);
            rows.set(y,(rows.get(y)||0)+1);
          }
          const bounds=nodes[0].closest('dialog').getBoundingClientRect();
          return {rows:[...rows.values()],unique:new Set(nodes.map(n=>n.value)).size,
            fits:bounds.left>=0 && bounds.right<=innerWidth && nodes.every(n=>n.getBoundingClientRect().right<=bounds.right)};
        });
        assert.deepEqual(grid,{rows:[6,6,6],unique:18,fits:true});
      };
      const ready=()=>p.waitForFunction(()=>!document.querySelector('[data-sub-action="copy"]').disabled);
      const apply=()=>dialog.getByRole('button',{name:'应用'}).click();
      await field.fill('开头标记文字，后续段落。');await select('标记文字');
      await open('color');await checkSwatches();await dialog.getByRole('button',{name:'纯白 #ffffff'}).click();
      assert.equal(await dialog.locator('.sub-ink-preview').evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(48, 56, 73)');
      await dialog.getByRole('button',{name:'深蓝 #173284'}).click();await apply();await ready();
      await open('background-color');await checkSwatches();await dialog.getByRole('button',{name:'纯黑 #000000'}).click();
      assert.equal(await dialog.locator('#sub-ink-sample').evaluate(n=>getComputedStyle(n).color),'rgb(255, 255, 255)');
      await dialog.getByRole('button',{name:'沙褐 #dfc5a8'}).click();await apply();await ready();
      const added=p.locator('#sub-preview').getByText('标记文字',{exact:true}).last();
      assert.deepEqual(await added.evaluate(n=>[getComputedStyle(n).color,getComputedStyle(n).backgroundColor]),['rgb(23, 50, 132)','rgb(223, 197, 168)']);
      await field.fill('开头标记文字，后续段落。');await select('标记文字');
      await open('color');await dialog.locator('input[type=color]').fill('#365fa9');await apply();await ready();
      assert.match(await field.inputValue(),/<span style="color:#365fa9">标记文字<\/span>/);
      await open('background-color');await dialog.getByRole('button',{name:'麦黄 #ffed9f'}).click();await apply();await ready();
      const ink=p.locator('#sub-preview').getByText('标记文字',{exact:true}).last();
      assert.deepEqual(await ink.evaluate(n=>[getComputedStyle(n).color,getComputedStyle(n).backgroundColor]),['rgb(54, 95, 169)','rgb(255, 237, 159)']);
      if(width<760)await p.locator('[data-editor-pane="preview"]').click();
      await p.locator('[data-sub-action="copy"]').click();await p.waitForFunction(()=>Boolean(window.markClipboard));
      assert(await p.evaluate(()=>{
        const root=document.createElement('template');root.innerHTML=window.markClipboard;
        const span=[...root.content.querySelectorAll('span')].find(n=>n.style.backgroundColor==='rgb(255, 237, 159)');
        return span?.parentElement.style.color==='rgb(54, 95, 169)' && span.textContent==='标记文字';
      }));
      if(width<760)await p.locator('[data-editor-pane="edit"]').click();
      await field.fill('## 第一节\n\n下一段');await select('第一节\n\n下一段');await open('color');await apply();
      assert(await dialog.isVisible());assert.match(await dialog.innerText(),/同一段落/);
      await dialog.getByRole('button',{name:'取消'}).click();assert.equal(await field.inputValue(),'## 第一节\n\n下一段');
      await p.locator('[data-source-mode="html"]').click();await ready();
      const html='<p title="原有说明">首段文字</p>';await field.fill(html);
      await select('原有说明');await open('color');await apply();assert(await dialog.isVisible());
      await dialog.getByRole('button',{name:'取消'}).click();assert.equal(await field.inputValue(),html);
      await select('首段文字');await open('background-color');await apply();await ready();
      assert.equal(await p.locator('#sub-preview').getByText('首段文字',{exact:true}).last().evaluate(n=>n.style.backgroundColor),'rgb(255, 237, 159)');
      await select('首段文字',0);await open('color');assert.match(await dialog.innerText(),/光标/);await apply();await ready();
      assert((await field.inputValue()).includes('标记文字</span>首段文字'));
    }finally{await ctx.close();}
  }
  console.log('PASS: custom ink and highlights in Markdown and HTML, source selections, rich clipboard and safe boundaries on desktop and mobile.');
};

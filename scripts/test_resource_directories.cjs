// Run after scripts/build.py; BASE_URL and CHROME_PATH may override the local defaults.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const serve = require('./browser_test_server.cjs');

// 慢网下读者可以先编辑已显示的筛选项。首次加载不应把输入重置成旧链接的值。
async function checkEarlyFilters(browser,base){
  for(const [path,selector,term,expected] of [
    ['papers.html?page=2&q=old&venue=TIP','#article-search','图像',{q:'图像',venue:'TIP',sort:'oldest',saved:'1'}],
    ['venues.html?page=2','[data-card-search]','CVPR',{q:'CVPR'}],
    ['calendar.html','[data-card-search]','CVPR',{q:'CVPR',upcoming:'1'}],
    ['palettes.html?basic-page=2&color=FF88CC','[data-palette-search-input]','红',{'basic-q':'红',color:'FF88CC'}]
  ]){
    const page=await browser.newPage({reducedMotion:'reduce'});
    let release;
    const pending=new Promise(resolve=>{release=resolve;});
    try{
      await page.route('**/assets/site.js*',async route=>{await pending;await route.continue();});
      await page.goto(base+path,{waitUntil:'commit'});
      await page.locator('#site-footer').waitFor({state:'attached'});
      const input=page.locator(selector).first();
      await input.fill(term);
      if(expected.sort){
        await page.selectOption('#sort-order',expected.sort);
        await page.check('#saved-only');
      }
      if(expected.upcoming)await page.check('#calendar-upcoming');
      const length=await page.evaluate(()=>history.length);
      release();
      await page.waitForLoadState('load');
      assert.equal(await input.inputValue(),term,path);
      assert.equal(await page.evaluate(()=>history.length),length);
      assert.deepEqual(Object.fromEntries(new URL(page.url()).searchParams),expected,path);
      if(expected.sort){
        assert.equal(await page.inputValue('#venue-filter'),expected.venue);
        assert.ok(await page.isChecked('#saved-only'));
      }
    }finally{release();await page.close();}
  }
}

async function checkChineseInput(page,base) {
  // 模拟拼音输入、取消候选、选字上屏，未确认时不应改变结果和页码。
  for(const [path,field,result,word] of [
    ['papers.html?page=2','#article-search','#result-count','融合'],
    ['datasets.html','#dataset-search','#dataset-result-count','红外'],
    ['venues.html?page=2','[data-card-search]','.directory-count','图像'],
    ['metrics.html#metric-guide','#metric-formula-query','#metric-formula-count','熵'],
    ['palettes.html','[data-palette-search-input]','[data-palette-count]','蓝']
  ]){
    await page.goto(new URL(path,base).href);
    const values=await page.evaluate(({field,result,word})=>{
      const input=document.querySelector(field);
      const state=()=>[location.href,document.querySelector(result).textContent];
      const before=state();
      function compose(value){
        input.dispatchEvent(new CompositionEvent('compositionstart'));
        input.value='pinyin';
        input.dispatchEvent(new InputEvent('input',{isComposing:true,bubbles:true}));
        const pending=state();
        input.value=value;
        input.dispatchEvent(new CompositionEvent('compositionend',{data:value}));
        return pending;
      }
      const pending=compose(''),canceled=state();
      compose(word);
      return {before,pending,canceled,after:state()};
    },{field,result,word});
    assert.deepEqual(values.pending,values.before,path);
    assert.deepEqual(values.canceled,values.before,path);
    assert.notEqual(values.after[1],values.before[1],path);
    assert.ok(decodeURIComponent(values.after[0]).includes(word),path);
  }
}

async function checkEmptyReset(page,base) {
  const search=page.locator('[data-card-search]'),first=page.locator('[data-card-filter]').first();
  const clear=page.locator('.directory-empty [data-card-reset]'),reset=page.locator('.directory-toolbar [data-card-reset]');
  for(const file of ['teams','opportunities','venues','calendar']){
    await page.goto(new URL(file+'.html',base).href);
    await page.evaluate(()=>document.fonts.ready);
    const count=page.locator('.directory-count'),initial=await count.innerText();
    for(const [width,height] of [[844,390],[390,844]]){
      await page.setViewportSize({width,height});
      await first.selectOption({index:1});
      await search.fill('no-such-directory-record');
      await clear.waitFor();
      if(width>height)await clear.click();
      else await clear.press('Enter');
      assert.ok(await clear.isHidden());
      assert.equal(await count.innerText(),initial);
      assert.equal(await search.inputValue(),'');
      assert.equal(await first.inputValue(),'');
      assert.equal(page.url(),new URL(file+'.html',base).href);
      assert.ok(await search.evaluate(el=>{
        const r=el.getBoundingClientRect(),nav=document.querySelector('.navigation-surface').getBoundingClientRect();
        return document.activeElement===el && r.top>=nav.bottom && r.bottom<=innerHeight;
      }),file+' search should be focused and visible at '+width+'px');
      await page.keyboard.press('Tab');
      assert.ok(await first.evaluate(el=>el===document.activeElement));
    }
    await first.selectOption({index:1});
    await reset.press('Enter');
    assert.equal(await count.innerText(),initial);
    assert.ok(await reset.evaluate(el=>el===document.activeElement),'toolbar reset keeps its focus');
  }
}

(async () => {
  const local = process.env.BASE_URL ? null : await serve();
  let browser;
  try {
    const base = process.env.BASE_URL || local.url;
    browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
    if(local)await checkEarlyFilters(browser,base);
    const page = await browser.newPage({viewport:{width:390,height:844}, reducedMotion:'reduce'});
    const goto = file=>page.goto(new URL(file,base).href);
    const errors = [];
    page.on('pageerror', error=>errors.push(error.message));
    await page.route('https://bsz.saop.cc/**', route=>route.abort());
    await checkChineseInput(page,base);
    await checkEmptyReset(page,base);

    // 文章、团队、招生和数据集应按同一份校名对照表检索。
    for(const [file,field,card] of [
      ['teams','[data-card-search]','.team-card:visible'],
      ['opportunities','[data-card-search]','[data-directory-card]:visible'],
      ['datasets','#dataset-search','#dataset-results [data-dataset-id]'],
      ['papers','#article-search','#article-list [data-article-id]']
    ]){
      await goto(file+'.html');
      const ids=async name=>{
        await page.fill(field,name);
        return page.locator(card).evaluateAll(rows=>rows.map(n=>n.id||n.dataset.articleId));
      };
      const full=await ids('武汉大学');
      assert.ok(full.length>0,file);
      assert.deepEqual(await ids('武大'),full,file);
    }
    await goto('teams.html');
    const profiles=page.locator('.team-card');
    await page.evaluate(()=>document.fonts.ready);
    assert.deepEqual((await profiles.locator('h2').allTextContents()).slice(0,4),['马佳义','刘日升','吴小俊','刘羽']);
    const drawings=await profiles.evaluateAll(cards=>cards.map(card=>card.querySelector('.team-mark').innerHTML));
    assert.equal(new Set(drawings).size,drawings.length,'one distinct illustration per researcher');
    await profiles.evaluateAll(cards=>cards.forEach(card=>{card.querySelector('details').open=true;}));
    for (const width of [320,390,851,1024,1440]) {
      await page.setViewportSize({width,height:844});
      const problems=await profiles.evaluateAll(cards=>cards.filter(card=>{
        const box=card.getBoundingClientRect();
        const svg=card.querySelector('svg.team-mark');
        const mark=svg.getBoundingClientRect();
        if (svg.getAttribute('aria-hidden')!=='true' || mark.width<40 || mark.right>box.right ||
            mark.left<card.querySelector('.profile-heading').getBoundingClientRect().right) return true;
        const copy=card.querySelector('[data-copy-link]');
        if (card.querySelector('summary').textContent.includes('学术入口')!==Boolean(card.querySelector('.team-detail-links a'))) return true;
        if (box.width<=0 || box.left<0 || box.right>innerWidth ||
            copy.dataset.copyLink!=='teams.html#'+card.id || !copy.getAttribute('aria-label')?.includes(card.querySelector('h2').textContent)) return true;
        return [...card.querySelectorAll('a,summary,button')].some(action=>{
          const r=action.getBoundingClientRect();
          return r.left<box.left || r.right>box.right || r.width<32 || r.height<32;
        });
      }).map(card=>card.id));
      assert.deepEqual(problems,[],'expanded team links and copy buttons at '+width);
    }
    await page.setViewportSize({width:390,height:844});
    await profiles.first().locator('summary').click();
    assert.ok(await profiles.first().locator('.team-detail-links').isHidden());
    assert.ok(await profiles.nth(1).locator('.team-detail-links').isVisible());

    for (const [file,target] of [['teams','opportunities'],['opportunities','teams']]) {
      await goto(file+'.html');
      const details=page.locator('[data-directory-card] > details');
      assert.equal(await page.locator('[data-directory-card] > details[open]').count(),0);
      await details.first().locator('summary').click();
      await page.locator('[data-directory-card] a[href^="'+target+'.html#"]').first().click();
      await page.waitForURL('**/'+target+'.html#*');
      await page.goBack();
      assert.ok(await details.first().evaluate(el=>el.open),'preserve open profile on Back to '+file);
      assert.ok(await details.nth(1).evaluate(el=>!el.open));
    }

    for (const [file,id] of [['teams','vlog'],['opportunities','vlog-open']]) {
      await goto(file+'.html?q=unmatched-keyword#'+id);
      await page.waitForFunction(id=>document.activeElement.id===id,id);
      assert.ok(await page.locator('#'+id).isVisible());
      assert.equal(await page.locator('[data-card-search]').inputValue(),'');
      assert.equal(new URL(page.url()).search,'');
      await page.locator('[data-card-search]').fill('missing-value');
      await page.waitForFunction(()=>location.hash==='' && location.search.includes('missing-value'));
      assert.ok(await page.locator('.directory-empty').isVisible());
      await page.evaluate(id=>{location.hash=id;},id);
      await page.waitForFunction(id=>document.activeElement.id===id,id);
      await page.goBack();
      await page.waitForFunction(()=>document.querySelector('[data-card-search]').value==='missing-value');
      assert.ok(await page.locator('.directory-empty').isVisible());
    }

    await goto('opportunities.html');
    const admissionType=page.locator('[data-card-filter="listing"]');
    const admissionCards=page.locator('.opportunity-card:visible');
    for (const kind of ['招募说明','方向咨询','已截止']) {
      await admissionType.selectOption(kind);
      assert.ok(await admissionCards.count());
      assert.ok(await admissionCards.evaluateAll((cards,kind)=>cards.every(card=>
        JSON.parse(card.dataset.listing).includes(kind) &&
        card.querySelector('.status-label').textContent.includes('已截止')===(kind==='已截止')),kind));
      await page.reload();
      assert.equal(await admissionType.inputValue(),kind);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await page.locator('[data-card-reset]').first().click();
    const pairSearch=page.locator('[data-card-search]');
    const admissionIds=()=>admissionCards.evaluateAll(cards=>cards.map(card=>card.id));
    await pairSearch.fill('红外与可见光图像融合');
    const paired=await admissionIds();
    assert.ok(paired.includes('xiaodan-zhang-admissions') && paired.includes('yanfeng-li-enquiry'));
    for(const q of ['可见光和红外图像融合','红外可见光图像融合','红外/可见光融合','IR+VIS Fusion','VIS/IR 图像融合','infrared and visible image fusion']){
      await pairSearch.fill(q);
      assert.deepEqual(await admissionIds(),paired,q);
    }
    await admissionType.selectOption('招募说明');
    await page.locator('[data-card-filter=institution]').selectOption('西北大学');
    assert.deepEqual(await admissionIds(),['xiaodan-zhang-admissions']);
    assert.equal(await admissionCards.locator('a[href^="teams.html#"]').count(),0);
    await page.locator('[data-card-reset]').first().click();
    const topic=page.locator('[data-card-filter=topic]');
    await topic.selectOption('图像融合');
    const imageIds=await admissionIds();
    for(const id of ['yafei-zhang-enquiry','shuguang-li-enquiry','chaobo-min-admissions','jinjiang-li-enquiry']){
      assert.ok(imageIds.includes(id),'image fusion in tags or in headline: '+id);
    }
    await topic.selectOption('光学与光电');
    assert.ok((await admissionIds()).includes('xiaosong-li-enquiry'));
    await topic.selectOption('视觉与机器学习');
    assert.ok((await admissionIds()).includes('vlog-open'));
    await topic.selectOption('红外与可见光');
    const focusIds=await admissionIds();
    assert.ok(focusIds.includes('mingliang-zhang-admissions') && focusIds.includes('huibin-li-admissions'));
    await admissionType.selectOption('方向咨询');
    assert.ok(await admissionCards.count()>0 && !(await admissionIds()).includes('huibin-li-admissions'));
    await page.reload();
    assert.equal(await topic.inputValue(),'红外与可见光');
    await page.locator('[data-card-reset]').first().click();
    await page.locator('[data-card-search]').fill('招募说明 刘日升');
    assert.equal(await admissionCards.getAttribute('id'),'vlog-open');
    await goto('resources.html?q='+encodeURIComponent('刘日升 招募说明'));
    const notice=page.locator('#resource-search a[href="opportunities.html#vlog-open"]');
    await notice.waitFor();
    assert.match(await notice.innerText(),/大连理工大学.*刘日升/);
    await page.locator('#resource-query').fill('RGB(249，233，231)');
    await page.locator('#resource-search a[href="palettes.html#palette-basic-red"]').waitFor();
    assert.deepEqual(await page.evaluate(()=>['IR/VIS','IR-VIS','VIS & IR','IR-VIS-Net','T-IRVIS'].map(s=>MMIFusionUI.modalityQuery(s))),
      ['红外 可见光','红外 可见光','红外 可见光','IR-VIS-Net','T-IRVIS']);

    await goto('datasets.html#dataset=missing-dataset-name');
    await page.locator('#dataset-message').waitFor();
    await page.locator('#dataset-search').fill('MFNet');
    assert.ok(await page.locator('#dataset-message').isHidden());
    assert.equal(new URL(page.url()).hash,'#catalog');
    assert.ok(await page.locator('[data-dataset-id="mfnet"]').isVisible());
    await page.reload();
    assert.equal(await page.locator('#dataset-search').inputValue(),'MFNet');
    assert.ok(await page.locator('#dataset-message').isHidden());

    const originals = [];
    const watchOriginal = request => {
      if (request.url().endsWith('/dataset-catalog/ddl-12.png')) originals.push(request.url());
    };
    page.on('request',watchOriginal);
    await goto('datasets.html#dataset=ddl-12');
    const figure = page.locator('#dataset-dialog .dataset-figures img').first();
    await figure.scrollIntoViewIfNeeded();
    await figure.evaluate(img=>img.decode());
    assert.match(await figure.getAttribute('src'),/^assets\/previews\/.+\.webp$/);
    assert.equal(await figure.locator('..').getAttribute('href'),'assets/dataset-catalog/ddl-12.png');
    assert.deepEqual(originals,[]);
    page.off('request',watchOriginal);

    // Traversing an in-document anchor restores the query, category and results together.
    await goto('resources.html?q=VIF&kind='+encodeURIComponent('评估指标'));
    const vifLink = page.locator('#resource-search a[href="metrics.html#definition-VIF"]');
    await vifLink.waitFor();
    await page.locator('.skip-link').focus();
    await page.keyboard.press('Enter');
    await page.locator('#resource-search select').selectOption('数据资源');
    await page.locator('#resource-query').fill('MFNet');
    const datasetLink = page.locator('#resource-search a[href="datasets.html#dataset=mfnet"]');
    await datasetLink.waitFor();
    await page.goBack();
    await vifLink.waitFor();
    assert.equal(await page.locator('#resource-query').inputValue(),'VIF');
    assert.equal(await page.locator('#resource-search select').inputValue(),'评估指标');
    await page.goForward();
    await datasetLink.waitFor();
    assert.equal(await page.locator('#resource-query').inputValue(),'MFNet');

    // Exact CCF grades and keywords must agree with the individual directories.
    await goto('resources.html?q=TPAMI');
    const top=page.locator('#resource-search li a').first();
    await top.waitFor();
    assert.equal(await top.getAttribute('href'),'venues.html#venue-tpami');
    await page.locator('#resource-search select').selectOption('论文阅读');
    await page.locator('#resource-query').fill('武汉大学 AD—SRF');
    assert.match(await top.innerText(),/AD-SRF/);
    await page.locator('#resource-query').fill('ACMMM');
    assert.equal(await top.getAttribute('target'),'_blank');
    // Some imported titles use "MM 26"; match the curated venue, not the literal headline.
    const acmPapers=require('../data/articles.json').articles.filter(a=>a.venue==='ACM MM');
    const paperHits=page.locator('#resource-search li a');
    const loadMore=page.locator('#resource-search [data-more]');
    for(let offset=12;offset<acmPapers.length;offset+=12)await loadMore.click();
    assert.ok(await loadMore.isHidden());
    assert.deepEqual((await paperHits.evaluateAll(links=>links.map(a=>a.getAttribute('href')))).sort(),
      acmPapers.map(a=>a.url).sort());
    await goto('papers.html?venue=ACMMM');
    assert.equal(await page.locator('#venue-filter').inputValue(),'ACM MM');
    assert.ok(await page.locator('#article-list [data-article-id]').evaluateAll(rows=>
      rows.length>0 && rows.every(row=>row.dataset.articleVenue==='ACM MM')));
    await goto('papers.html?venue=INFFUS');
    assert.equal(await page.locator('#venue-filter').inputValue(),'Information Fusion');
    await goto('resources.html?kind='+encodeURIComponent('期刊推荐')+'&q=CCFA');
    const searchResults = page.locator('#resource-search li a');
    const searchStatus = page.locator('#resource-search [role=status]');
    const portal = await (await page.request.get(new URL('data/portal.json',base).href)).json();
    const gradeACount = portal.venues.filter(venue=>venue.ccfListings?.some(entry=>entry.rank==='A')).length;
    await searchResults.first().waitFor();
    assert.equal(await searchStatus.innerText(),`共 ${gradeACount} 项，已显示 12 项`);
    await page.locator('#resource-search select').selectOption('会议日历');
    await page.locator('#resource-query').fill('ＣＣＦ－Ｂ类 ECCV');
    assert.equal(await searchResults.count(),1);
    assert.match(await searchResults.first().getAttribute('href'),/^calendar\.html#eccv/);

    // Returning from a later result or reloading keeps the reader's place.
    await page.locator('#resource-search select').selectOption('期刊推荐');
    await page.locator('#resource-query').fill('');
    const original=await searchResults.first().elementHandle();
    await page.locator('#resource-search [data-more]').click();
    assert.ok(await original.evaluate(el=>el.isConnected),'loading more keeps the first results in place');
    await page.locator('#resource-query').evaluate(input=>{
      input.dispatchEvent(new CompositionEvent('compositionstart'));
      input.value='qi';
      input.dispatchEvent(new InputEvent('input',{isComposing:true,bubbles:true}));
      input.value='';
      input.dispatchEvent(new CompositionEvent('compositionend'));
    });
    assert.equal(await searchResults.count(),24,'cancelled input keeps expanded results');
    const origin = searchResults.nth(18);
    const originHref = await origin.getAttribute('href');
    await origin.click();
    await page.waitForURL(new URL(originHref,base).href);
    await page.goBack();
    await page.waitForFunction(href=>document.activeElement.getAttribute('href')===href,originHref);
    assert.equal(await searchResults.count(),24);
    // 索引尚未返回时，长列表仍能保持阅读位置，加载提示应在可见区域内。
    await page.evaluate(()=>document.fonts.ready);
    await origin.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    const position=await origin.evaluate(el=>el.getBoundingClientRect().top);
    let resume;
    const paused=new Promise(resolve=>{resume=resolve;});
    await page.route('**/data/resource-index.json*',async route=>{await paused;await route.continue();},{times:1});
    try{
      await page.reload();
      await page.waitForFunction(()=>{
        const status=document.querySelector('#resource-search .restoring');
        return status && status.getBoundingClientRect().top>=document.querySelector('.navigation-surface').getBoundingClientRect().bottom &&
          status.getBoundingClientRect().bottom<=innerHeight;
      });
    }finally{resume();}
    await searchResults.nth(23).waitFor();
    assert.ok(Math.abs(await origin.evaluate(el=>el.getBoundingClientRect().top)-position)<2);
    assert.equal(await page.locator('#resource-search').evaluate(el=>el.style.minHeight),'');
    await page.locator('#resource-query').fill('CCFA');
    assert.equal(await searchResults.count(),12);
    await goto('calendar.html?q='+encodeURIComponent('CCF-B ECCV')+'#eccv');
    await page.waitForFunction(()=>document.activeElement.id==='eccv');
    assert.equal(await page.locator('[data-card-search]').inputValue(),'CCF-B ECCV');
    assert.equal(await page.locator('.conference-card:visible').count(),1);

    // A late palette must hydrate with its own title, five swatches and downloads.
    const archive = new URL('palettes.html#p%61lette-288',base).href;
    const exported = await (await page.request.get(new URL('downloads/palette-288.json',base).href)).json();
    await page.goto(archive);
    const late = page.locator('#palette-288');
    await late.waitFor();
    assert.equal(await late.locator('h3').innerText(),exported.name);
    assert.deepEqual(await late.locator('.swatches button').evaluateAll(rows=>rows.map(row=>row.dataset.copy)),exported.colors);
    assert.equal(await late.locator('a[download][href$=".svg"]').getAttribute('href'),'downloads/palette-288.svg');
    await late.locator('summary').click();
    await late.locator('.palette-color-detail').first().waitFor();
    assert.equal(await late.locator('.palette-color-detail').count(),5);
    const library = page.locator('#combined-palettes');
    await library.locator('[data-palette-search-input]').fill(exported.name);
    await page.waitForURL(url=>url.hash==='#combined-palettes');
    assert.equal(await library.locator('[data-palette-card]').count(),1);

    for (const scriptsEnabled of [false, true]) {
      const plain = await browser.newPage({javaScriptEnabled:scriptsEnabled});
      try {
        if (scriptsEnabled) await plain.route('**/assets/palettes.js*', route=>route.abort());
        await plain.goto(archive);
        const fallback = plain.locator('#palette-288');
        await fallback.waitFor();
        const {basicPalettes,palettes}=require('../data/community.json');
        assert.equal(await plain.locator('[data-palette-card]').count(),basicPalettes.length+palettes.length);
        assert.equal(await fallback.locator('h3').innerText(),exported.name);
        assert.ok((await fallback.innerText()).includes(exported.colors[4]));
        assert.ok(await fallback.locator('a[href="downloads/palette-288.json"]').isVisible());
        assert.ok(await plain.locator('[data-palette-controls]').first().isHidden());
      } finally { await plain.close(); }
    }

    // Two same-origin documents click in one turn, before either receives a
    // storage event. Both article IDs and both sets of stars must survive.
    await page.context().addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
    await goto('papers.html');
    const opened=page.waitForEvent('popup');
    const otherWindow=await page.evaluateHandle(()=>window.open('papers.html','_blank'));
    const other=await opened;
    await other.locator('#page-info').filter({hasText:'1 /'}).waitFor({state:'attached'});
    const ids = await page.evaluate(win=>{
      const first = document.querySelector('[data-bookmark]');
      const second = win.document.querySelectorAll('[data-bookmark]')[1];
      first.click();second.click();
      return [first.dataset.bookmark,second.dataset.bookmark];
    },otherWindow);
    for(const tab of [page,other])
      await tab.waitForFunction(ids=>ids.every(id=>document.querySelector('[data-bookmark="'+id+'"]').getAttribute('aria-pressed')==='true'),ids);
    await page.locator('#saved-only').check();
    assert.equal(await page.locator('#article-list > article').count(),2);
    await other.locator('[data-bookmark="'+ids[0]+'"]').evaluate(button=>button.click());
    await page.waitForFunction(()=>document.querySelectorAll('#article-list > article').length===1);
    assert.equal(await page.locator('#article-list [data-bookmark]').getAttribute('data-bookmark'),ids[1]);
    await otherWindow.dispose();await other.close();

    await page.reload();
    assert.equal(await page.locator('#article-list [data-bookmark]').getAttribute('data-bookmark'),ids[1]);
    await goto('index.html');
    const homeStar = page.locator('[data-bookmark]:visible').first();
    const homeId = await homeStar.getAttribute('data-bookmark');
    await page.evaluate(id=>{
      localStorage.clear();
      localStorage.setItem('mmifusion-bookmarks-v1',JSON.stringify([id]));
    },homeId);
    await page.reload();
    assert.equal(await homeStar.getAttribute('aria-pressed'),'true','existing bookmarks still appear on the homepage');
    await homeStar.click();
    await goto('papers.html?saved=1');
    assert.equal(await page.locator('#article-list > article').count(),0,'cancelling a legacy bookmark survives navigation');
    await goto('index.html');
    await homeStar.click();
    await goto('papers.html?saved=1');
    assert.equal(await page.locator('#article-list [data-bookmark]').getAttribute('data-bookmark'),homeId);

    // A restored page can have missed storage events while it was frozen.
    const restoredId = ids.find(id=>id!==homeId);
    await page.evaluate(id=>{
      localStorage.setItem('mmifusion-bookmarks-v1',JSON.stringify([id]));
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    },restoredId);
    assert.deepEqual((await page.locator('#article-list [data-bookmark]').evaluateAll(
      buttons=>buttons.map(button=>button.dataset.bookmark))).sort(),[homeId,restoredId].sort());

    const privatePage = await browser.newPage();
    try {
      await privatePage.addInitScript(()=>Object.defineProperty(window,'localStorage',{
        get(){throw new DOMException('Storage disabled','SecurityError');}
      }));
      await privatePage.goto(new URL('papers.html',base).href);
      await privatePage.locator('#article-list [data-bookmark]').first().click();
      await privatePage.locator('#saved-only').check();
      const sessionStar = privatePage.locator('#article-list [data-bookmark]');
      assert.equal(await sessionStar.count(),1);
      await sessionStar.click();
      await privatePage.locator('#empty-results').waitFor();
    } finally { await privatePage.close(); }

    await page.clock.install({time:new Date('2026-12-02T02:00:00Z')});
    await goto('calendar.html');
    await page.locator('#agenda-month').selectOption('2026-11');
    assert.ok(await page.locator('.agenda-list a').count()>0);
    await page.locator('#calendar-upcoming').check();
    const linkedRows = await page.locator('.agenda-list a').evaluateAll(links=>
      links.map(a=>document.getElementById(a.hash.slice(1))).every(row=>row && !row.hidden));
    assert.ok(linkedRows,'all listed nodes must pass the active deadline filter');
    await page.locator('#calendar-upcoming').uncheck();
    assert.ok(await page.locator('.agenda-list a').count()>0);

    const timezone = page.locator('#calendar-timezone');
    const month = page.locator('#agenda-month');
    const kind = page.locator('.agenda-filters [aria-pressed="true"]');
    const agendaState = async () => [await timezone.inputValue(),await month.inputValue(),await kind.getAttribute('value')];
    await timezone.selectOption('UTC');
    await month.selectOption('2027-01');
    await page.locator('.agenda-filters [value="submission"]').click();
    await page.locator('[data-card-search]').fill('CVPR');
    await page.reload();
    const savedView = ['UTC','2027-01','submission'];
    assert.deepEqual(await agendaState(),savedView);
    assert.equal(await page.locator('[data-card-search]').inputValue(),'CVPR');
    await page.locator('[data-conference-jump]').first().click();
    await timezone.selectOption('Asia/Shanghai');
    await month.selectOption('upcoming');
    await page.locator('.agenda-filters [value="all"]').click();
    await page.goBack();
    assert.deepEqual(await agendaState(),savedView);
    await page.goForward();
    assert.deepEqual(await agendaState(),['Asia/Shanghai','upcoming','all']);
    await goto('calendar.html?tz=invalid&month=2027-15&kind=unknown');
    assert.deepEqual(await agendaState(),['Asia/Shanghai','upcoming','all']);

    // Hold the first index request open, then let the retry read the real index.
    let firstRequest;
    const received = new Promise(resolve=>{firstRequest = resolve;});
    await page.route('**/data/resource-index.json*', route=>firstRequest(route),{times:1});
    await goto('resources.html?q=VIF');
    const held = await received;
    await page.locator('#resource-query').fill('');
    await page.locator('#resource-query').fill('VIF');
    assert.match(await page.locator('#resource-search [role=status]').innerText(),/正在加载/);
    await page.clock.fastForward(16000);
    const retry = page.locator('#resource-search [data-retry]');
    await retry.waitFor();
    await held.abort().catch(()=>{});
    await retry.click();
    await page.locator('#resource-search a[href="metrics.html#definition-VIF"]').waitFor();
    assert.ok(await retry.isHidden());

    // A cold index failure in the directory may be followed by a successful
    // lookup from the keyboard dialog. Recover both without a third request.
    let attempts=0;
    const recover=route=>++attempts===1?route.abort():route.continue();
    await page.goto('about:blank');
    await page.route('**/data/resource-index.json*',recover);
    await goto('resources.html?q=VIF#resource-search');
    await retry.waitFor();
    await page.keyboard.press('Control+k');
    const quick=page.locator('#quick-search input');
    await quick.fill('SSIM');
    await page.locator('.quick-results a[href="metrics.html#definition-SSIM"]').waitFor();
    assert.equal(await quick.inputValue(),'SSIM');
    await page.keyboard.press('Escape');
    await vifLink.waitFor();
    assert.ok(await retry.isHidden());
    assert.equal(await page.locator('#resource-query').inputValue(),'VIF');
    await page.locator('#resource-query').fill('TNO');
    assert.equal(await top.getAttribute('href'),'datasets.html#dataset=tno');
    assert.ok(await retry.isHidden());
    assert.equal(attempts,2);
    await page.unroute('**/data/resource-index.json*',recover);

    // A faulty import should not turn an external web address into a local
    // directory result or make unrelated, well-formed records disappear.
    const exampleIndex=[
      null,
      ['站内服务','目录样例 外部主页','https://example.org/',''],
      ['论文阅读','目录样例 草稿首页','https://mp.weixin.qq.com/',''],
      ['站内服务','目录样例 损坏关键词','about.html',{}],
      ['站内服务','目录样例 内部入口','about.html#updates',''],
      ['论文阅读','目录样例 文章入口','https://mp.weixin.qq.com/s/example','']
    ];
    await page.route('**/data/resource-index.json*',route=>route.fulfill({json:exampleIndex}),{times:1});
    await goto('resources.html?q='+encodeURIComponent('目录样例'));
    const directoryLinks=page.locator('#resource-search li a');
    await directoryLinks.first().waitFor();
    assert.deepEqual(await directoryLinks.evaluateAll(links=>links.map(a=>a.getAttribute('href'))),
      ['about.html#updates','https://mp.weixin.qq.com/s/example']);
    assert.ok(await retry.isHidden());
    // If no usable data arrived, offer the same retry as a network failure.
    await page.route('**/data/resource-index.json*',route=>route.fulfill({json:[null]}),{times:1});
    await goto('resources.html?q=VIF');
    await retry.waitFor();
    await retry.click();
    await page.locator('#resource-search a[href="metrics.html#definition-VIF"]').waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS: team/admission anchors and browser history, calendar month filters, resource search history and retry, concurrent saves and removals.');
  } finally {
    await browser?.close();
    if (local) await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

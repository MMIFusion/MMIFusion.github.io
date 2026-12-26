/* Typography and paper settings for the submission workspace. */
(() => {
  'use strict';
  const colorPattern = /^#[0-9a-f]{6}$/i;
  // 模板名称在白底上使用深金色，正文预览保留原稿的亮黄色。
  const labelInk=(id,color)=>id==='ximengyellow'?'#865b08':color;
  const exampleImage='assets/submission-model.png';
  const resolveExample=path=>path===exampleImage?new URL(path,document.baseURI).href:undefined;
  const samples = {
    emphasis:'先观察**高温目标的边缘**，再对照可见光中的**道路纹理**。',
    code:'```python\nir = ir.astype(float)\nfused = (ir + vis) / 2\n```',
    caption:'![双分支融合模型]('+exampleImage+')\n\n图 1　红外与可见光的特征融合',
    table:'| 对比项 | 原图 | 融合图 |\n| :--- | :---: | :---: |\n| 热目标 | 清晰 | 清晰 |\n| 路牌 | 模糊 | 可辨 |',
    image:'![双分支融合模型]('+exampleImage+')',
    quote:'> 两种传感器看到的细节有何不同？先对照行人的轮廓，再看远处的路牌。',
    divider:'先看全图中的目标和背景。\n\n---\n\n再放大局部，比较边缘和纹理。',
    qa:'问：为什么要先配准？\n\n答：同一处边缘如果错开，融合后就可能出现重影。',
    h1: '# 多模态图像融合\n\n把来自不同传感器的信息呈现在一幅图中。',
    h2: '## 方法与实验\n\n将两幅源图配准，在同一区域比较亮度和纹理。',
    h3: '### 观察局部细节\n\n从目标轮廓到背景纹理，逐项记录观察结果。',
    body: '红外图像突出行人，可见光图像保留路牌文字。\n\n放大路口，比较融合前后的细节。',
    paper: '## 研究笔记\n\n将同一场景的源图放在一起，看看目标与背景在不同模态中的差异。'
  };

  const tips = {
    h1:'一个 # 后加空格，再写一级标题。设置字号会同步影响文章标题。',
    h2:'两个 # 后加空格，再写二级标题。开启自动编号后无需手写序号。',
    h3:'三个 # 后加空格，再写三级标题，适合在小节内区分步骤。',
    body:'两段之间空一行。行距和缩进在正文样式里调整。',
    emphasis:'用两对星号包住重点文字，装饰样式由下方卡片决定。',
    code:'首尾各用三个反引号单独成行。首行可写代码语言。',
    image:'这里用的是站内模型图。写稿时可用「插图」换成自己的图片。',
    caption:'图片下另起一段写「图 1」。表格前后也可以用「表 1」加题注。',
    table:'竖线分列，第二行设置对齐方式。两端都有冒号时居中。',
    quote:'段首输入 > 和一个空格，适合引出问题或标注阅读提示。',
    divider:'三个短横线单独占一行，前后各空一行。换线型或位置时源码不变。',
    paper:'背景不需要额外标记。选择下方底纹后，整篇文章都会使用它。',
    qa:'问和答分行写，也可以用 Q1: 和 A1: 开头。'
  };

  // 源码、复制内容和预览都读同一份 Markdown。只给标记上色，不改字符和换行。
  function showExampleCode(node,key){
    const source=samples[key];
    const markers=key==='table'?/\||[^|\n]+/g:/^#{1,3}(?= )|^>|^---$|^```\w*$|\*\*|!\[|\]\(|\)$|^[问答]：|^图 \d+/gm;
    const fragment=document.createDocumentFragment();
    let offset=0;
    for(const match of source.matchAll(markers)){
      if(match[0]===')' && key==='code')continue;
      const token=document.createElement('span');
      token.textContent=match[0];
      if(key==='table' && match[0]!=='|'){
        token.className=match[0].includes('---')?'sub-example-cell rule':'sub-example-cell';
      }
      fragment.append(source.slice(offset,match.index),token);
      offset=match.index+match[0].length;
    }
    fragment.append(source.slice(offset));
    node.replaceChildren(fragment);
  }

  const bodyPresets={
    standard:['sans',16,'1.85','15','0','justify','0'],
    compact:['sans',15,'1.6','9','0','left','0'],
    book:['serif',17,'2','12','0.025','justify','2'],
    letter:['kai',18,'1.9','18','0.05','justify','2'],
    lecture:['sans',17,'2.1','21','0.025','justify','0'],
    mono:['mono',15,'1.75','12','0','left','0'],
    phone:['sans',17,'1.8','18','0.025','justify','0'],
    abstract:['serif',16,'1.75','9','0','justify','0'],
    large:['sans',19,'1.95','21','0.025','justify','0'],
    quiet:['serif',18,'1.9','15','0.05','justify','0'],
    memo:['sans',16,'1.7','12','0','left','0'],
    column:['optima',17,'2','15','0.025','justify','2']
  };
  const bodyProps=['font','size','leading','gap','tracking','align','indent'];
  function modelDiagram(studio,id){
    const diagram=studio.querySelector('#sub-gallery-diagram').content.cloneNode(true);
    const arrow=diagram.querySelector('marker');
    arrow.id='sub-diagram-arrow-'+id;
    for(const path of diagram.querySelectorAll('[marker-end]'))path.setAttribute('marker-end','url(#'+arrow.id+')');
    return diagram;
  }

  function initGallery(studio, theme) {
    const body = studio.querySelector('#sub-gallery-body');
    const filter = studio.querySelector('#sub-gallery-category');
    const query=body.querySelector('#sub-gallery-search'),stars=body.querySelector('#sub-gallery-stars');
    const status=body.querySelector('#sub-gallery-total'),empty=body.querySelector('#sub-gallery-empty');
    const prefix='mmifusion-style-star-v1:';
    const favorites=new Set(), entries=[];
    const compact=text=>text.normalize('NFKC').toLowerCase().replace(/[\s·，、。]+/gu,'');
    let memoryOnly=false;
    const sections = [];
    const notes = {
      ximengblue:'蓝色渐变标题 · 右侧编号',
      ximengyellow:'金黄色居中标题 · 淡黄侧线',
      spectrum:'双色对照表 · 章节号牌',lightbox:'深底图框 · 居中题签',benchmark:'数值表格 · 隔行着色',optics:'双线题头 · 留白引文',
      notebook:'网格纸 · 深底代码',annotation:'双线图版 · 数字批注',mechanics:'编号步骤 · 浅色底栏',fieldtest:'暖色提示 · 开放表格',
      opening:'双线印章 · 居中篇章',digest:'圆角题签 · 短评底纹',marginalia:'右侧批注 · 重点标记',literature:'文献分隔 · 罗马编号',
      roundtable:'冷暖双栏 · 观点对读',seminar:'问题号牌 · 讨论提纲',dispatch:'日程表格 · 提醒色条',postcard:'浅色纸张 · 右对齐题头',
      journal:'蓝色侧线 · 清晰层级',ink:'墨褐宋体 · 素雅引文',forest:'松绿标题 · 浅绿引文',iris:'宋体篇名 · 细下划线',
      vermilion:'朱红双线 · 暖色引文',ocean:'海蓝色带 · 章节侧线',amber:'琥珀粗线 · 开阔字距',cobalt:'钴蓝标题 · 阿拉伯编号',
      plum:'梅色描边 · 居中标题',graphite:'石墨横线 · 中文序号',celadon:'浅色纸面 · 居中篇章',blueprint:'方格纸面 · 编号色带',
      terracotta:'赭石标签 · 顺序编号',berry:'点阵纸面 · 居中横线',
      derivation:'双边定理框 · 推导步骤', failure:'暖色观察栏 · 图底标线', facing:'双色并排表 · 居中篇名',
      bilingual:'斜体原文 · 独立译段', milestones:'年份色签 · 分行节点', errata:'划去原文 · 绿色订正',
      ablation:'上下横线 · 隔行对照表', replica:'方框清单 · 深底代码', walkthrough:'折线章节 · 代码侧栏',
      datasheet:'字段底色 · 键值表格', pipeline:'中文章节 · 分步色条', gallerynote:'居中横线 · 留边图版',
      synopsis:'双线引文 · 罗马条目', questions:'描边问句 · 缩进答复', fieldbook:'横线纸 · 楷体笔记',
      rebuttal:'编号意见 · 双线引文', bulletin:'居中题框 · 虚线提醒', column:'右齐题头 · 首行缩进',
      review:'中文章节 · 长文引文', briefing:'紧凑段落 · 反白表头', protocol:'步骤清单 · 深底代码',
      atlas:'右对齐章节 · 独立图框', letter:'楷体正文 · 首行缩进', proceedings:'章节编号 · 三线表',
      databrief:'间隔底纹 · 数据表', interview:'对话引文 · 圆角问句', logbook:'连续竖线 · 实验步骤',
      glossary:'术语横栏 · 缩进释义', reference:'罗马序号 · 文献条目', lesson:'双线提示 · 字母提纲'
    };
    const table = '| 模态 | 场景线索 |\n| --- | --- |\n| 红外 | 热目标 |\n| 可见光 | 表面纹理 |';
    const defaultText = '## 方法与观察\n\n同一场景中，红外突出目标，可见光保留纹理。\n\n> 从目标轮廓读到背景细节。';
    const specimens = {
      ximengblue:'## 方法详解\n\n### 两种模态如何互补？\n\n> 红外突出**目标**，可见光保留纹理。',
      ximengyellow:'## 方法详解\n\n### 观察互补信息\n\n> 红外突出目标，可见光保留纹理。',
      spectrum:'## 互补线索\n\n| 红外图像 | 可见光图像 |\n| --- | --- |\n| 行人轮廓 | 路面纹理 |',
      lightbox:'## 结构示意\n\n![两种输入与融合路径](https://mmifusion.github.io/downloads/fusion-diagram.svg)',
      benchmark:'## 融合基线\n\n| 策略 | 输入 | 结果 |\n| --- | --- | --- |\n| 均值 | 40, 160 | 100 |\n| 最大值 | 40, 160 | 160 |',
      optics:'## 观察反光区域\n\n> 对齐同一块车窗，观察亮部是否还留有层次。',
      notebook:'## 复现片段\n\n~~~python\nir = ir.astype(float)\nf = (ir + vis) / 2\n~~~',
      annotation:'## 图像标注\n\n1. 对齐两幅图的坐标\n2. 圈出相同的观察范围',
      mechanics:'## 特征重建\n\n1. 提取不同尺度的特征\n2. 对齐后逐层融合',
      fieldtest:'## 夜间街道\n\n> 对照强光附近的路牌文字，记录是否出现光晕。',
      opening:'## 研究的起点\n\n> 从一个具体的观察，走向一组可以复现的实验。',
      digest:'## 本周选读\n\n**关注新场景。** 这一期从多曝光图像谈起。',
      marginalia:'## 再读引言\n\n> 画出作者提出问题的那句话，回到实验部分找证据。',
      literature:'## 文献梳理\n\n1. 多尺度特征的融合\n2. 语义信息的引入',
      roundtable:'## 同一问题的两面\n\n| 视觉观察 | 数值评价 |\n| --- | --- |\n| 目标自然吗 | 边缘保留多少 |',
      seminar:'## 本周讨论\n\n> 如何把配准误差和融合误差分开？',
      dispatch:'## 会场日程示例\n\n| 时间 | 内容 |\n| --- | --- |\n| 上午 | 主题报告 |\n| 下午 | 海报交流 |',
      postcard:'## 给同行的一封信\n\n有时最值得追问的细节，就藏在一次不理想的对照里。',
      derivation:'## 从定义出发\n\n> 若两路权重之和为 1，输入相等时，加权平均保持原值。\n\n1. 将两路输入都记为 x。\n2. 提取公因子 x。',
      failure:'## 失效场景\n\n> 高温背景下，热目标的边缘变得难以辨认。\n\n- 放大目标与背景的交界处\n- 对照两路输入的边缘',
      facing:'## 两种融合策略\n\n| 逐像素均值 | 逐像素最大值 |\n| --- | --- |\n| 两路取平均 | 保留较大值 |',
      bilingual:'## 从原句到译文\n\n> The two sensors capture different cues.\n\n两种传感器记录的线索各有不同。',
      milestones:'## 年度计划示例\n\n1. **三月** 核对传感器配准\n2. **六月** 比较融合策略',
      errata:'## 更正记录\n\n~~两个输入都来自红外相机~~\n\n**更正：一个来自红外相机，另一个来自可见光相机。**',
      ablation:'## 对照实验\n\n| 设置 | 比较项 |\n| --- | --- |\n| 基线 | 共用编码器 |\n| 对照 | 独立编码器 |',
      replica:'## 复现前检查\n\n- 确认输入图像已配准\n- 记录归一化范围',
      walkthrough:'## 逐行读代码\n\n```python\nfused = (ir + vis) / 2\n```',
      datasheet:'## 样本档案\n\n| 字段 | 记录 |\n| --- | --- |\n| 输入 | 红外与可见光 |\n| 场景 | 夜间街道 |',
      pipeline:'## 拆解融合步骤\n\n1. 提取亮度信息\n2. 合并局部特征',
      gallerynote:'## 从图中读结构\n\n![模态输入与融合路径](https://mmifusion.github.io/downloads/fusion-diagram.svg)',
      synopsis:'## 从文献看问题\n\n> 将不同方法放入同一组假设下比较，才能看清它们各自回答的问题。',
      questions:'### 两幅图为何要配准？\n\n> 让同一位置对应同一个物体，便于比较局部信息。',
      fieldbook:'## 傍晚采集\n\n记录同一街角的曝光、热目标与阴影，再对照两幅源图观察。',
      rebuttal:'## 审稿意见\n\n> 建议说明输入图像如何配准。\n\n回复时可指出相应段落和补充实验。',
      bulletin:'## 日程提醒\n\n> 摘要登记与全文提交，请分别核对会议官网标注的时区。',
      column:'## 本周随笔\n\n放大一幅夜间图像，先看看灯下的纹理，再找寻阴影里的轮廓。',
      review:'## 阅读札记\n\n> 对照热目标与路面纹理，观察两种信息如何在一幅图里共存。',
      briefing:'## 研究速览\n\n'+table,
      protocol:'## 输入与配准\n\n- 对齐两幅源图\n- 归一化灰度值\n\n```python\nfused = (ir + vis) / 2\n```',
      atlas:'## 特征融合',
      letter:'## 写给读者\n\n翻开本期的研究笔记，我们从一对图像开始，一起看看同一条街道在不同传感器中是什么样子。',
      proceedings:'## 实验设置\n\n'+table,
      databrief:'## 数据概览\n\n'+table,
      interview:'## 读者来问\n\n> 怎样挑选图像融合的基准？\n\n先确认传感器、配准方式与使用许可。',
      logbook:'## 实验记录\n\n1. 检查源图尺寸\n2. 记录输入范围\n3. 比对融合结果',
      glossary:'### 配准\n\n> 将不同传感器观察到的同一场景映射至相同坐标。',
      reference:'## 延伸阅读\n\n1. 方法综述与入门资料\n2. 基准论文与评估方法',
      lesson:'## 学习目标\n\n> 理解像素融合与特征融合的区别。\n\n1. 比较输入\n2. 解释差异'
    };
    const cards = document.createDocumentFragment();
    let preparing;
    filter.options[0].textContent = '全部模板';
    function colorTerms(hex){
      const [r,g,b]=hex.slice(1).match(/../g).map(v=>parseInt(v,16));
      const max=Math.max(r,g,b),d=max-Math.min(r,g,b);
      if(d<29)return '灰色 黑白 简约';
      const hue=((max===r?(g-b)/d:max===g?2+(b-r)/d:4+(r-g)/d)*60+360)%360;
      return hue<15||hue>=345?'红色 暖色':hue<47?'棕色 咖色 橙色 暖色':hue<74?'黄色 暖色':
        hue<162?'绿色 冷色':hue<198?'绿色 蓝色 青色 冷色':hue<254?'蓝色 冷色':hue<304?'紫色 冷色':'紫色 粉色 红色 暖色';
    }
    function starState(entry){
      const active=favorites.has(entry.id);
      if(entry.star.getAttribute('aria-pressed')===String(active)) return;
      entry.star.setAttribute('aria-pressed',String(active));
      entry.star.title=(active?'移出收藏':'收藏模板')+' · '+entry.name;
      entry.star.textContent=active?'★':'☆';
    }
    const onlyStars=()=>stars.getAttribute('aria-pressed')==='true';
    function filterSections(reset=true) {
      const terms=query.value.trim().split(/[\s、，,]+/).map(compact).filter(Boolean);
      const starred=onlyStars(),category=filter.value;
      let shown=0;
      for (const {label,heading,grid,items} of sections) {
        const include=!category || category===label;
        let count=0;
        if(include)for(const item of items){
          const visible=(!starred||favorites.has(item.id)) && terms.every(term=>item.text.includes(term));
          if(item.card.hidden===visible)item.card.hidden=!visible;
          if(visible)count++;
        }
        if(grid.hidden!==!count)heading.hidden=grid.hidden=!count;
        shown+=count;
      }
      if(reset)body.scrollTop=0;
      const total=String(favorites.size),badge=stars.querySelector('[data-star-total]');
      if(badge.textContent!==total)badge.textContent=total;
      empty.hidden=!!shown;
      const message=memoryOnly?'浏览器限制存储，收藏仅在本页有效。':
        shown?'共 '+shown+' 套。点卡片直接应用，点「试排」先看自己的文章。':'';
      if(status.textContent!==message)status.textContent=message;
      if(!shown) empty.querySelector('p').textContent=onlyStars()&&!favorites.size?
        '点模板上的星标，就能把喜欢的模板放在一起。':'试试其他关键词，或清除分类和收藏筛选。';
    }
    function resetFilter(){
      query.value='';stars.setAttribute('aria-pressed','false');filter.value='';filterSections();
    }
    function readStars(){
      try{
        for(const option of theme.options)if(localStorage.getItem(prefix+option.value)==='1')favorites.add(option.value);
      }catch{memoryOnly=true;}
    }
    query.addEventListener('input',event=>{if(!event.isComposing)filterSections();});
    query.addEventListener('compositionend',()=>filterSections());
    filter.addEventListener('change',()=>filterSections());
    body.querySelector('#sub-gallery-reset').addEventListener('click',()=>{resetFilter();query.focus({preventScroll:true});});
    body.querySelector('#sub-gallery-locate').addEventListener('click',()=>{
      resetFilter();
      const item=entries.find(e=>e.id===theme.value);
      if(item){
        item.choice.focus({preventScroll:true});
        const y=item.card.getBoundingClientRect().top-body.getBoundingClientRect().top;
        body.scrollTop+=y-(body.clientHeight-item.card.offsetHeight)/2;
      }
    });
    stars.addEventListener('click',()=>{stars.setAttribute('aria-pressed',String(!onlyStars()));filterSections();});
    body.addEventListener('click',event=>{
      const star=event.target.closest('[data-star-theme]');if(!star)return;
      const item=entries.find(e=>e.star===star),id=item.id;
      if(favorites.has(id))favorites.delete(id);else favorites.add(id);
      try{if(favorites.has(id))localStorage.setItem(prefix+id,'1');else localStorage.removeItem(prefix+id);}
      catch{memoryOnly=true;}
      starState(item);filterSections(false);
      if(item.card.hidden)stars.focus({preventScroll:true});
    });
    addEventListener('storage',event=>{
      if(!entries.length || (event.key!==null&&!event.key.startsWith(prefix)))return;
      if(event.key===null)favorites.clear();
      else{
        const id=event.key.slice(prefix.length);
        if(!entries.some(item=>item.id===id))return;
        if(event.newValue==='1')favorites.add(id);else favorites.delete(id);
      }
      entries.forEach(starState);filterSections(false);
    });
    async function build() {
      readStars();
      let sliceStart = performance.now();
      for (const group of theme.querySelectorAll('optgroup')) {
        const heading = document.createElement('h3');
        heading.textContent = group.label;
        const grid = document.createElement('div');
        grid.className = 'sub-gallery-grid';
        cards.append(heading,grid);
        const items=[];
        sections.push({label:group.label,heading,grid,items});
        filter.add(new Option(group.label,group.label));
        for (const option of group.children) {
          const card = document.createElement('div');
          card.className = 'sub-gallery-card';
          const thumb = document.createElement('div');
          thumb.className = 'sub-gallery-thumb';
          thumb.setAttribute('aria-hidden','true');
          thumb.inert = true;
          const choice = document.createElement('button');
          choice.type = 'button';
          choice.className = 'sub-gallery-choice';
          choice.dataset.themeChoice = option.value;
          choice.textContent = option.text;
          const star=document.createElement('button'),trial=document.createElement('button');
          star.type=trial.type='button';
          star.className='sub-theme-star';star.dataset.starTheme=option.value;
          star.setAttribute('aria-label','收藏模板 '+option.text);
          trial.className='sub-theme-try';trial.dataset.tryTheme=option.value;
          trial.setAttribute('aria-label','试排 '+option.text);trial.textContent='试排';
          trial.setAttribute('aria-haspopup','dialog');trial.setAttribute('aria-controls','sub-proof');
          const preset=window.SubmissionRender.themeDefaults(option.value);
          const accent=preset.h2.color,note=option.dataset.note||notes[option.value]||'';
          const example=option.dataset.example;
          const topics={image:'方法图解',qa:'研究问答',table:'实验对比',code:'均值基线',emphasis:'细节观察'};
          const source=example?'## '+topics[example]+'\n\n'+samples[example]:specimens[option.value]||defaultText;
          const tags=[group.label,option.text,note,source,colorTerms(accent),accent];
          if(note.includes('表')||note.includes('图'))tags.push('图表');
          if(note.includes('图'))tags.push('图片 插图 图文');
          if(preset.h2.numbering!=='none')tags.push('编号');
          if(preset.paper.pattern!=='plain')tags.push('背景 纸张');
          if(preset.h2.font==='serif')tags.push('宋体');
          const item={id:option.value,name:option.text,card,star,choice,text:compact(tags.join(' '))};
          items.push(item);entries.push(item);starState(item);
          card.style.setProperty('--sample-ink',labelInk(option.value,accent));
          card.append(thumb,choice,trial,star);
          if (note) {
            const label = document.createElement('small');
            label.textContent = note;
            card.append(label);
          }
          grid.append(card);
          try {
            const figureSpecimen = example==='image'||['gallerynote','lightbox'].includes(option.value);
            const {element} = await window.SubmissionRender.render({source,
              theme:option.value,resolveImage:resolveExample,retainImage:figureSpecimen?() => true:undefined});
            if (option.value === 'atlas' || figureSpecimen) {
              const diagram = modelDiagram(studio,option.value);
              if (figureSpecimen) element.querySelector('img').replaceWith(diagram);
              else element.querySelector('[data-submission-body]').append(diagram);
            }
            thumb.append(element);
          } catch { thumb.textContent = option.text; }
          if (performance.now() - sliceStart > 8) {
            await new Promise(continued => setTimeout(continued,0));
            sliceStart = performance.now();
          }
        }
      }
      filterSections();
    }
    return {
      prepare() { return preparing ||= build(); },
      show(opening=false) {
        if (cards.childElementCount) body.append(cards);
        if (opening && (onlyStars() || query.value) && entries.find(e=>e.id===theme.value)?.card.hidden) resetFilter();
        if (opening && filter.value) {
          const category = theme.selectedOptions[0].parentElement.label;
          if (filter.value !== category) {
            filter.value = category;
            filterSections();
          }
        }
        for (const choice of body.querySelectorAll('[data-theme-choice]')) {
          const selected = String(choice.dataset.themeChoice === theme.value);
          if (choice.getAttribute('aria-pressed') !== selected) choice.setAttribute('aria-pressed',selected);
        }
      }
    };
  }

  // Saved styles are deliberately separate from the manuscript database.
  // Store only the name, the preset key and normalized formatting choices.
  function savedStyles(panel,theme,get,apply) {
    const $=s=>panel.querySelector(s),format='mmifusion-style',prefix=format+'-v1:';
    const list=$('#sub-style-records'),note=$('#sub-style-status'),name=$('#sub-style-name');
    const templates=new Map(Array.from(theme.options,o=>[o.value,o.text]));
    const normalize=window.SubmissionRender.normalizeHeadingStyles;
    const session=new Map();
    const normalizedName=v=>typeof v==='string'?v.trim().replace(/\s+/g,' ').slice(0,32):'';
    function clean(item){
      if(item?.format!==format||item.version!==1||!templates.has(item.theme)||!normalizedName(item.name)||
         !item.headingStyles || typeof item.headingStyles!=='object'||Array.isArray(item.headingStyles))return null;
      return {format,version:1,name:normalizedName(item.name),theme:item.theme,headingStyles:normalize(item.headingStyles)};
    }
    function message(text){note.textContent=text;}
    function describe(data){
      const base=SubmissionRender.themeDefaults(data.theme),settings=data.headingStyles;
      const prop=(level,key)=>settings[level][key] && settings[level][key]!=='theme'?settings[level][key]:base[level][key];
      const font={serif:'宋体',mono:'等宽',kai:'楷体',sans:'黑体',optima:'Optima'}[prop('body','font')];
      return templates.get(data.theme)+' · 正文'+font+' '+prop('body','size')+' px · '+prop('body','leading')+' 倍行距';
    }
    function all(){
      const records=new Map(session);
      try{
        for(let i=0;i<localStorage.length;i++){
          const key=localStorage.key(i);
          if(!key?.startsWith(prefix))continue;
          try{
            const value=clean(JSON.parse(localStorage.getItem(key)));
            if(value)records.set(key,value);
          }catch{}
        }
      }catch{}
      return [...records].sort(([a],[b])=>b.localeCompare(a));
    }
    function save(data){
      const item=clean(data);
      if(!item){message('请使用「我的样式」导出的 JSON 文件。');return;}
      const key=prefix+Date.now()+'-'+Math.random().toString(36).slice(2);
      try{
        localStorage.setItem(key,JSON.stringify(item));
        message('已保存「'+item.name+'」。原来的样式和稿件都保留。');
      }catch{
        session.set(key,item);message('本机存储不可用，本次保存仅在当前页面有效。建议导出 JSON。');
      }
      name.value='';refresh();
    }
    function download(data){
      const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));
      const a=document.createElement('a');a.href=url;a.download='MMIFusion-'+data.name.replace(/[\\/:*?"<>|]/g,'_')+'-样式.json';
      panel.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
    }
    const node=(tag,text,cls='')=>{const el=document.createElement(tag);el.textContent=text;el.className=cls;return el;};
    function refresh(){
      $('#sub-layout-summary').textContent=describe({theme:theme.value,headingStyles:normalize(get())});
      list.replaceChildren();
      const records=all();
      if(!records.length)list.append(node('p','调好标题和正文后，给整套样式取一个名字。新建稿件时可以直接套用。','sub-saves-empty'));
      for(const [key,item] of records){
        const row=node('div','','sub-saved-row'),meta=node('div',''),actions=node('div','','sub-saved-actions');
        const tint=item.headingStyles.h2.color;
        row.style.setProperty('--saved-tint',tint==='theme'?SubmissionRender.themeDefaults(item.theme).h2.color:tint);
        meta.append(node('strong',item.name),node('p',describe(item)));
        function action(label,handler){
          const b=node('button',label,'sub-button');b.type='button';b.addEventListener('click',handler);actions.append(b);
        }
        action('应用',()=>apply(item.theme,item.headingStyles));
        action('导出',()=>download(item));
        action('移除',()=>{
          if(!confirm('移除保存的样式「'+item.name+'」？当前文章的排版不受影响。'))return;
          try{if(!session.delete(key))localStorage.removeItem(key);}
          catch{message('无法移除此样式，请检查浏览器的存储权限。');return;}
          refresh();message('样式已移除，稿件未改动。');name.focus({preventScroll:true});
        });
        row.append(meta,actions);list.append(row);
      }
    }
    $('#sub-style-save-form').addEventListener('submit',event=>{
      event.preventDefault();
      if(!name.value.trim()){message('先为这套样式取一个名字。');name.focus();return;}
      save({format,version:1,theme:theme.value,name:name.value,headingStyles:get()});
    });
    $('#sub-style-import').addEventListener('change',async event=>{
      const file=event.target.files?.[0];event.target.value='';if(!file)return;
      try{if(file.size>32768)throw Error();save(JSON.parse(await file.text()));}
      catch{message('无法识别样式，请选择从本站导出的 JSON 文件。');}
    });
    addEventListener('storage',event=>{
      if(!panel.hidden && panel.closest('dialog').open && (!event.key||event.key.startsWith(prefix)))refresh();
    });
    return ()=>{message('');refresh();};
  }

  // The same 5- and 15-color strings used by the palette page work here
  // without requesting clipboard access or storing the pasted text.
  function initColorDock(dialog,colors,sample){
    const $=id=>dialog.querySelector('#sub-color-'+id);
    const form=$('form'),input=$('code'),menu=$('set'),rack=$('rack'),hint=$('message');
    const ratio=$('ratio'),fix=$('fix'),submit=form.querySelector('button');
    const pasted=menu.querySelector('[value=pasted]');
    const family=$('family'), labels=family.dataset.labels.split('|');
    const favorites=Array.from(menu.options).filter(o=>o!==pasted);
    const names={body:'正文',paper:'背景',image:'插图',quote:'引导',divider:'分割',qa:'问答',h1:'一级标题',h2:'二级标题',h3:'三级标题',
      emphasis:'强调',code:'代码块',table:'表格',caption:'图表题注'};
    let level='h1',adjustment=null,fixTarget;
    function hex(rgb){
      return '#'+rgb.map(c=>Math.round(c).toString(16).padStart(2,'0')).join('').toUpperCase();
    }
    function read(text){
      text=text.normalize('NFKC').trim();
      if(/^rgb\(/i.test(text)||/^\d{1,3}(?:\s*,\s*\d{1,3}){2}$/.test(text)){
        const color=window.MMIFusionUI?.rgbHex(text);
        return color?[color]:[];
      }
      const parts=text.split(/[\s,，、;；]+/);
      if(parts.length>15||!parts.every(v=>/^#?([a-f\d]{3}|[a-f\d]{6})$/i.test(v)))return [];
      return parts.map(v=>{
        const code=v.replace(/^#/,'').toUpperCase();
        return '#'+(code.length===3?code.replace(/./g,'$&$&'):code);
      });
    }
    function mark(){
      const value=colors.get(level).value.toUpperCase();
      for(const b of rack.children)b.setAttribute('aria-pressed',String(b.value===value));
    }
    function showColors(){
      const palette=read(menu.selectedOptions[0].dataset.colors||'');
      rack.replaceChildren(...palette.map(color=>{
        const b=document.createElement('button');b.type='button';b.value=color;
        b.setAttribute('aria-label','使用色号 '+color);b.title=color;
        b.style.backgroundColor=color;return b;
      }));
      rack.style.setProperty('--color-count',Math.min(5,palette.length));
      mark();
    }
    function choose(color,key=level){
      const picker=colors.get(key);picker.value=color;
      picker.dispatchEvent(new Event('input',{bubbles:true}));
      hint.textContent=names[key]+'已使用 '+picker.value.toUpperCase()+'。';
    }
    function use(palette){
      if(!palette.length){
        hint.textContent='请输入 HEX、RGB 或最多 15 个 HEX 色号。';input.setAttribute('aria-invalid','true');return;
      }
      if(palette.length===1)choose(palette[0]);
      else{
        pasted.dataset.colors=palette.join(',');pasted.hidden=false;menu.value='pasted';
        showColors();hint.textContent='已载入 '+palette.length+' 色，点击色块应用到'+names[level]+'。';
      }
      input.value='';input.removeAttribute('aria-invalid');submit.textContent='使用色值';
    }
    input.addEventListener('paste',e=>{
      // A one-line field would concatenate the three rows from the color wheel.
      const text=e.clipboardData?.getData('text/plain')||'';
      if(!/[\r\n]/.test(text))return;
      e.preventDefault();input.value=text.replace(/\s+/g,' ').slice(0,input.maxLength);
      input.dispatchEvent(new Event('input'));
    });
    input.addEventListener('input',()=>{
      input.removeAttribute('aria-invalid');hint.textContent='';
      submit.textContent=read(input.value).length>1?'载入色卡':'使用色值';
    });
    form.addEventListener('submit',e=>{e.preventDefault();use(read(input.value));});
    family.addEventListener('change',()=>{
      const rows=family.selectedOptions[0].dataset.rows;
      const options=rows ? rows.split(' ').map((colors,i)=>{
        const opt=new Option(labels[i],String(i));
        opt.dataset.colors=colors;return opt;
      }) : favorites;
      menu.replaceChildren(...options,pasted);
      menu.selectedIndex=0;
      hint.textContent='';showColors();
    });
    menu.addEventListener('change',()=>{hint.textContent='';showColors();});
    rack.addEventListener('click',e=>{if(e.target.matches('button'))choose(e.target.value);});
    fix.addEventListener('click',()=>{if(adjustment)choose(adjustment,fixTarget);});
    showColors();

    // Estimate contrast on the sample's solid base, not a screenshot of the
    // full article. The suggestion never changes a color until requested.
    const rgb=value=>value.match(/[\d.]+/g)?.map(Number);
    function luminance(channels){
      const [r,g,b]=channels.map(c=>c/255<=.04045?c/3294.6:((c/255+.055)/1.055)**2.4);
      return .2126*r+.7152*g+.0722*b;
    }
    function contrast(){
      ratio.textContent='';fix.hidden=true;adjustment=null;
      const key=level==='paper'?'body':level;
      const main=sample.querySelector(({body:'p',emphasis:'strong',code:'pre code',caption:'p+p',table:'th'})[key]||key);
      if(!main)return;
      const label=main.querySelector('[data-heading-badge]')||main;
      const style=getComputedStyle(label);
      const foreground=rgb(style.color);
      let background;
      for(let n=label;n&&n!==sample.parentElement;n=n.parentElement){
        const color=rgb(getComputedStyle(n).backgroundColor);
        if(color&&(color.length===3||color[3]===1)){background=color;break;}
      }
      if(!foreground||!background)return;
      const base=luminance(background);
      const score=color=>(Math.max(luminance(color),base)+.05)/(Math.min(luminance(color),base)+.05);
      const size=parseFloat(style.fontSize),bold=parseFloat(style.fontWeight)>=700;
      const value=score(foreground),target=size>=24||bold&&size>=19?3:4.5;
      const low=value<target;
      ratio.textContent=names[key]+'对比度约 '+value.toFixed(2)+'∶1'+(low?'，偏低':'');
      ratio.parentElement.classList.toggle('sub-low-contrast',low);
      if(!low)return;
      // 模块色有时只画边线，继承正文颜色的内容需要调整正文。
      fixTarget=key;
      if(['table','code','emphasis','caption'].includes(key)){
        if(!label.style.color||label.style.color==='inherit')fixTarget='body';
        else if(hex(foreground.slice(0,3)).toLowerCase()!==colors.get(key).value)return;
      }
      for(let step=1;step<=32;step++){
        const next=foreground.slice(0,3).map(c=>Math.round(c*(32-step)/32));
        if(score(next)>=target+.12){adjustment=hex(next);break;}
      }
      if(!adjustment)return;
      fix.hidden=false;fix.textContent=fixTarget!==level?'加深正文':'加深字色';
      fix.title='使用 '+adjustment;
    }
    return {
      update(next){
        if(next!==level)hint.textContent='';
        level=next;mark();$('title').textContent=names[level]+'配色';
        fix.hidden=true;adjustment=null;
      },
      contrast
    };
  }

  function init(studio, onChange, openTrial) {
    const dialog = studio.querySelector('#sub-gallery');
    const galleryOpener = studio.querySelector('#sub-open-gallery');
    const opener = studio.querySelector('#sub-open-heading-styles');
    const theme = studio.querySelector('#sub-theme');
    const themeName = dialog.querySelector('#sub-style-theme-name');
    const currentName = studio.querySelector('#sub-current-template');
    const galleryTab = dialog.querySelector('#sub-workspace-templates');
    const settingsTab = dialog.querySelector('#sub-workspace-settings');
    const savedTab = dialog.querySelector('#sub-workspace-saved');
    const workspaceTabs=[galleryTab,settingsTab,savedTab];
    const savedPanel=dialog.querySelector('#sub-saved-styles');
    const bodyPanel = dialog.querySelector('#sub-gallery-body');
    const settingsScroller = dialog.querySelector('.sub-heading-body');
    const gallery = initGallery(studio,theme);
    let workspaceRequest = 0;
    let revealPreset = false;
    let applyingTheme;
    let returnFocus = galleryOpener;
    const sample = studio.querySelector('#sub-style-sample');
    const example=dialog.querySelector('.sub-example');
    const exampleCode=dialog.querySelector('#sub-example-code');
    const exampleHint=dialog.querySelector('#sub-example-hint');
    const exampleChoice=dialog.querySelector('#sub-example-choice');
    const exampleStatus=dialog.querySelector('#sub-example-status');
    const copyExample=dialog.querySelector('#sub-copy-example');
    const copyLabel=copyExample.querySelector('span');
    let copyTimer,copyTicket=0,linkedExample='';
    function resetCopy(){
      copyTicket++;clearTimeout(copyTimer);
      copyLabel.textContent='复制源码';
      exampleStatus.textContent='';
    }
    copyExample.addEventListener('click',async()=>{
      const ticket=++copyTicket,text=exampleCode.textContent;
      clearTimeout(copyTimer);
      try{
        await window.SubmissionExport.copyText(text);
        if(ticket!==copyTicket||!dialog.open)return;
        copyLabel.textContent='已复制';
        exampleStatus.textContent='';
        copyTimer=setTimeout(resetCopy,1800);
      }catch{
        if(ticket!==copyTicket||!dialog.open)return;
        const range=document.createRange();range.selectNodeContents(exampleCode);
        const selection=window.getSelection();
        selection.removeAllRanges();selection.addRange(range);
        copyLabel.textContent='复制源码';
        exampleStatus.textContent='已选中源码，请按 Ctrl+C、⌘C 或长按复制。';
      }
    });
    const fields = Array.from(dialog.querySelectorAll('[data-heading-property]'));
    const colors = new Map(Array.from(dialog.querySelectorAll('[data-color-for]'), n => [n.dataset.colorFor,n]));
    const lastColors = new Map();
    const dock=initColorDock(dialog,colors,sample);
    const tabs = Array.from(dialog.querySelectorAll('[data-style-tab]'));
    const panels = Array.from(dialog.querySelectorAll('[data-style-panel]'));
    const groups=Array.from(dialog.querySelectorAll('[data-style-group]'));
    const selectedChild=new Map(), parentKey=new Map();
    for(const group of groups){
      const name=group.dataset.styleGroup,children=group.querySelectorAll('[data-style-tab]');
      selectedChild.set(name,children[0].dataset.styleTab);
      for(const child of children)parentKey.set(child.dataset.styleTab,name);
    }
    const pieces=Array.from(dialog.querySelectorAll('[data-piece]'));
    const pieceField=level=>level==='paper'?'pattern':level.startsWith('h')?'style':'look';
    const resetCurrent = dialog.querySelector('#sub-reset-current-style');
    let selected = 'h1', sampleVersion = 0, legacyH4;

    // Both rows share one sticky box. Its size also follows zoom and mobile layout.
    const navigation = document.querySelector('.site-navigation');
    if (navigation) {
      const setToolbarOffset = () => {
        studio.style.setProperty('--sub-nav-edge', navigation.offsetHeight + 'px');
      };
      new ResizeObserver(setToolbarOffset).observe(navigation);
      setToolbarOffset();
    }

    function get() {
      const values = {};
      for (const field of fields) {
        const {headingLevel: level, headingProperty: prop} = field.dataset;
        let value = field.value;
        if (prop === 'size' && value !== 'theme') value = Number(value);
        if (prop === 'color' && value === 'custom') value = colors.get(level).value.toLowerCase();
        (values[level] ||= {})[prop] = value;
      }
      if (legacyH4) values.h4 = {...legacyH4};
      return values;
    }
    function markOptions(select, labels={}) {
      // Keep .text and .value as the original option name and saved setting.
      // Native menus display .label, including on touch devices.
      for (const option of select.options) {
        const label = (option.selected ? '✓ ' : '') + (labels[option.value] ?? option.text);
        if (option.label !== label) option.label = label;
      }
    }
    function markSettings(changedLevel) {
      const defaults = window.SubmissionRender.themeDefaults(theme.value);
      // 拖动取色器时只刷新本模块，避免反复重绘其余模块和模板列表。
      if(!changedLevel){
        markOptions(theme);
        currentName.textContent = themeName.textContent = theme.selectedOptions[0].text;
        const ink=labelInk(theme.value,defaults.h2.color);
        dialog.style.setProperty('--piece-ink',ink);
        galleryOpener.style.setProperty('--sub-theme-ink',ink);
      }
      const custom = fields.some(field => field.value !== 'theme') || Boolean(legacyH4 && Object.values(legacyH4).some(v=>v!=='theme'));
      if(opener.dataset.custom!==String(custom)){
        opener.dataset.custom = String(custom);
        opener.title = custom ? '编辑已自定义的样式' : '分模块设置标题、正文、图文与背景等样式';
      }
      for (const field of fields) {
        const {headingLevel: level, headingProperty: prop} = field.dataset;
        if(changedLevel && level!==changedLevel)continue;
        const inherited = String(defaults[level][prop]);
        const followsTheme = field.value === 'theme';
        let name;
        if (prop === 'color') {
          const picker = colors.get(level);
          if (followsTheme) picker.value = inherited;
          name = picker.value.toUpperCase();
        } else {
          const option = Array.from(field.options).find(o => o.value === inherited);
          // 部分装饰和编号仅随模板提供。
          name = option?.text ?? ({double:'双上边线',rule:'粗下划线',fade:'渐变标题栏',outline:'分级编号'})[inherited] ??
            (prop==='leading'?inherited+' 倍':prop==='gap'?inherited+' px':inherited);
        }
        const caption = document.getElementById(field.getAttribute('aria-describedby'));
        const state=(followsTheme || prop === 'color') ? name : '已自选';
        if(caption.textContent!==state)caption.textContent=state;
        // The closed native select stays short even when a swatch shares its row.
        // The caption exposes the effective value without clipping on small phones.
        const themeLabel = followsTheme ? '跟随主题' : '跟随主题 · ' + (prop === 'color' ? inherited.toUpperCase() : name);
        markOptions(field,{theme:themeLabel});
        field.closest('.sub-style-field').classList.toggle('is-custom',!followsTheme);
      }
      const values=get();
      const customized=key=>Object.values(values[key]).some(v=>v!=='theme');
      for(const tab of tabs){
        const key=tab.dataset.styleTab;
        const active=selectedChild.has(key)?[...parentKey].some(([child,group])=>key===group&&customized(child)):customized(key);
        tab.classList.toggle('customized',active);
      }
      for(const panel of panels){
        const key=panel.dataset.stylePanel;
        if(changedLevel && key!==changedLevel)continue;
        panel.style.setProperty('--piece-ink',labelInk(theme.value,colors.get(key).value));
        const prop=pieceField(key),effective=values[key][prop]==='theme'?defaults[key][prop]:values[key][prop];
        for(const piece of panel.querySelectorAll('[data-piece]')){
          const id=piece.dataset.piece;
          if(key==='paper'){
            const paper={pattern:id,color:values.paper.color};
            Object.assign(piece.firstElementChild.style,SubmissionRender.paperPaint({paper},theme.value));
          }
          const active=key==='body'?bodyProps.every((prop,i)=>values.body[prop]===bodyPresets[id][i]):effective===id;
          if(piece.getAttribute('aria-pressed')!==String(active))piece.setAttribute('aria-pressed',String(active));
        }
      }
    }
    function set(values) {
      const normalized = window.SubmissionRender.normalizeHeadingStyles(values);
      legacyH4 = normalized.h4;
      for (const field of fields) {
        const {headingLevel: level, headingProperty: prop} = field.dataset;
        const value = normalized[level]?.[prop] ?? 'theme';
        if (prop === 'color') {
          const custom = colorPattern.test(value);
          field.value = custom ? 'custom' : 'theme';
          if (custom) {
            colors.get(level).value = value;
            lastColors.set(level,value);
          } else lastColors.delete(level);
        } else {
          field.value = String(value);
          if (!field.value) field.value = 'theme';
        }
      }
      markSettings();
      paintSample();
    }
    async function paintSample() {
      if (!dialog.open || settingsTab.getAttribute('aria-selected') !== 'true') return;
      dock.update(selected);
      if(exampleCode.dataset.level!==selected){
        resetCopy();
        showExampleCode(exampleCode,selected);
        exampleHint.textContent=tips[selected];
        exampleCode.dataset.level=selected;
      }
      const panel=dialog.querySelector('#sub-settings-'+selected);
      const pick=panel.querySelector('[data-piece][aria-pressed="true"]');
      const field=panel.querySelector('[data-heading-property="'+pieceField(selected)+'"]');
      const name=pick?.textContent||field?.selectedOptions[0]?.text||
        (panel.querySelector('.is-custom')?'自定义':'跟随主题');
      if(exampleChoice.textContent!==name)exampleChoice.textContent=name;
      const version = ++sampleVersion;
      try {
        const headingStyles = get();
        Object.assign(sample.style,window.SubmissionRender.paperPaint(headingStyles,theme.value));
        const result = await window.SubmissionRender.render({
          mode:'markdown', source:samples[selected], theme:theme.value, headingStyles,
          resolveImage:resolveExample
        });
        if (version === sampleVersion && dialog.open) {
          sample.dataset.level=selected;
          sample.replaceChildren(result.element);sample.scrollTop=0;dock.contrast();
        }
      } catch {
        if (version === sampleVersion && dialog.open) sample.textContent = '请在图文预览中查看当前排版。';
      }
    }
    function applyDecorationColor(level) {
      const look=dialog.querySelector('#sub-setting-'+level+'-look');
      if(look){
        const current=look.value==='theme'?SubmissionRender.themeDefaults(theme.value)[level].look:look.value;
        if(current==='plain')look.value=look.options[2].value;
      }
      if(level!=='paper')return;
      const pattern = dialog.querySelector('[data-heading-level="paper"][data-heading-property="pattern"]');
      const current = pattern.value === 'theme' ? window.SubmissionRender.themeDefaults(theme.value).paper.pattern : pattern.value;
      if (current === 'plain') pattern.value = 'tint';
    }
    function changed(level) {
      markSettings(level);
      onChange?.();
      paintSample();
    }
    function showTab(level, focus = false) {
      selected = selectedChild.get(level)||level;
      const group=parentKey.get(selected)||selected;
      if(group!==selected)selectedChild.set(group,selected);
      for(const box of groups)box.hidden=box.dataset.styleGroup!==group;
      for(const panel of panels)panel.hidden=panel.dataset.stylePanel!==selected;
      // 键盘焦点按“模块、源码、效果、样式卡”的可见顺序移动。
      const activePanel=dialog.querySelector('#sub-settings-'+selected);
      if(example.nextElementSibling!==activePanel)activePanel.before(example);
      if(linkedExample && location.hash===linkedExample && linkedExample!=='#'+activePanel.id){
        linkedExample='#'+activePanel.id;
        history.replaceState(history.state,'',linkedExample);
      }
      for (const tab of tabs) {
        const key=tab.dataset.styleTab;
        const active = parentKey.has(key)?selectedChild.get(parentKey.get(key))===key:key===group;
        tab.tabIndex = active ? 0 : -1;
        tab.setAttribute('aria-selected',String(active));
        if(key===selected)resetCurrent.textContent = '重置' + tab.getAttribute('aria-label');
        if(focus && key===level)tab.focus({preventScroll:true});
      }
      settingsScroller.scrollTop=0;
      paintSample();
    }
    for(const piece of pieces)piece.addEventListener('click',()=>{
      const id=piece.dataset.piece;
      if(selected==='body'){
        const values=get();
        bodyProps.forEach((prop,i)=>{values.body[prop]=bodyPresets[id][i];});
        set(values);onChange?.();
      }else{
        const field=dialog.querySelector('#sub-setting-'+selected+'-'+pieceField(selected));
        field.value=id;
        changed(selected);
      }
    });
    for (const tab of tabs) {
      tab.addEventListener('click', () => showTab(tab.dataset.styleTab));
      tab.addEventListener('keydown', event => {
        const row=Array.from(tab.parentElement.children),index=row.indexOf(tab);
        const destination = {ArrowRight:(index+1)%row.length,ArrowLeft:(index+row.length-1)%row.length,
          Home:0,End:row.length-1}[event.key];
        if (destination === undefined) return;
        event.preventDefault();
        showTab(row[destination].dataset.styleTab,true);
      });
    }
    for (const field of fields) field.addEventListener('change', () => {
      const {headingLevel: level, headingProperty: prop} = field.dataset;
      if (prop === 'color') {
        const picker = colors.get(level);
        if (field.value === 'custom') {
          picker.value = lastColors.get(level) ?? picker.value;
          applyDecorationColor(level);
        } else lastColors.set(level,picker.value);
      }
      changed(level);
    });
    for (const [level,picker] of colors) {
      picker.addEventListener('input', () => {
        dialog.querySelector('[data-heading-level="'+level+'"][data-heading-property="color"]').value = 'custom';
        applyDecorationColor(level);
        changed(level);
      });
    }
    resetCurrent.addEventListener('click', () => {
      const values = get();
      delete values[selected];
      set(values);
      onChange?.();
    });
    dialog.querySelector('#sub-reset-heading-styles').addEventListener('click', () => {
      set({h4:legacyH4}); // Preserve the imported appearance of legacy H4 text.
      onChange?.();
    });
    theme.addEventListener('change',() => { markSettings(); paintSample(); });
    async function applyChoice(id,settings) {
      if(!dialog.open)return;
      const request=++workspaceRequest;
      if (theme.value !== id || settings) {
        theme.value=id;
        if(settings)set(settings);
        applyingTheme=undefined;
        theme.dispatchEvent(new CustomEvent('change',{bubbles:true,detail:{
          waitUntil(ready){applyingTheme=Promise.resolve(ready);}
        }}));
        gallery.show();
      }
      const pending=applyingTheme;
      if (pending) {
        // The main preview reports rendering errors in the manuscript status.
        try {await pending;} catch {}
        if (applyingTheme===pending) applyingTheme=undefined;
      }
      if (dialog.open && request===workspaceRequest) dialog.close();
    }
    dialog.querySelector('#sub-piece-preview').addEventListener('click',event=>{
      openTrial(null,null,event.currentTarget);
    });
    const showSaved=savedStyles(savedPanel,theme,get,applyChoice);
    bodyPanel.addEventListener('click',event=>{
      const trial=event.target.closest('[data-try-theme]');
      if(trial){
        const id=trial.dataset.tryTheme;
        openTrial(id,()=>applyChoice(id),trial);return;
      }
      const button=event.target.closest('[data-theme-choice]');
      if(button)applyChoice(button.dataset.themeChoice);
    });
    async function switchWorkspace(tab, button) {
      const request = ++workspaceRequest;
      if (button) revealPreset = true;
      if (tab === galleryTab) {
        await gallery.prepare();
        if (request !== workspaceRequest) return;
        gallery.show(revealPreset);
        revealPreset = false;
      }
      for (const item of workspaceTabs) {
        const active = item === tab;
        item.tabIndex = active ? 0 : -1;
        item.setAttribute('aria-selected',String(active));
        dialog.querySelector('#'+item.getAttribute('aria-controls')).hidden = !active;
      }
      if (button) {
        returnFocus = button;
        dialog.showModal();
      }
      if(tab===settingsTab)showTab(selected);
      else {sampleVersion++;if(tab===savedTab)showSaved();}
      tab.focus({preventScroll:true});
    }
    for (const [index,tab] of workspaceTabs.entries()) {
      tab.addEventListener('click',()=>switchWorkspace(tab));
      tab.addEventListener('keydown',event=>{
        if(event.key==='PageUp'||event.key==='PageDown'){
          event.preventDefault();
          const panel=tab===galleryTab?bodyPanel:tab===savedTab?savedPanel:settingsScroller;
          panel.scrollBy({top:(event.key==='PageDown'?1:-1)*panel.clientHeight*.9,behavior:'instant'});
          return;
        }
        const next = {ArrowRight:workspaceTabs[(index+1)%3],ArrowLeft:workspaceTabs[(index+2)%3],Home:galleryTab,End:savedTab}[event.key];
        if(next){event.preventDefault();switchWorkspace(next);}
      });
    }
    // Start on user intent. The first visible frame already contains every
    // thumbnail, and browsing never renders, downloads, or swaps a new card.
    for (const target of [galleryOpener,galleryTab])
      for (const event of ['pointerenter','focus','pointerdown'])
        target.addEventListener(event,()=>gallery.prepare(),{once:true});
    galleryOpener.addEventListener('click',()=>switchWorkspace(galleryTab,galleryOpener));
    opener.addEventListener('click',()=>switchWorkspace(settingsTab,opener));
    dialog.addEventListener('close', () => {
      if (dialog.open) return; // A previous close event may arrive after reopening.
      if(linkedExample && location.hash===linkedExample)history.replaceState(history.state,'',location.pathname+location.search);
      linkedExample='';
      resetCopy();
      workspaceRequest++; sampleVersion++;
      returnFocus.focus({preventScroll:true});
    });
    dialog.addEventListener('click',event => {
      if (event.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    });

    set({});
    function showExample(level){
      linkedExample=location.hash;
      selected=level;
      switchWorkspace(settingsTab,dialog.open?null:opener);
    }
    return {get,set,showExample};
  }
  window.SubmissionStyle = {init};
})();

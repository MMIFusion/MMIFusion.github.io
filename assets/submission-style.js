/* Typography and paper settings for the submission workspace. */
(() => {
  'use strict';
  const colorPattern = /^#[0-9a-f]{6}$/i;
  const samples = {
    h1: '# 多模态图像融合\n\n把来自不同传感器的信息呈现在一幅图中。',
    h2: '## 方法与实验\n\n将两幅源图配准，在同一区域比较亮度和纹理。',
    h3: '### 观察局部细节\n\n从目标轮廓到背景纹理，逐项记录观察结果。',
    body: '这是一段正文示例。红外图像有助于分辨热目标，可见光图像提供纹理和结构，两者给出了不同的观察角度。',
    paper: '## 研究笔记\n\n将同一场景的源图放在一起，看看目标与背景在不同模态中的差异。'
  };

  function initGallery(studio, theme) {
    const body = studio.querySelector('#sub-gallery-body');
    const filter = studio.querySelector('#sub-gallery-category');
    const sections = [];
    const notes = {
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
    filter.options[0].textContent = '全部模板（'+theme.options.length+'）';
    function filterSections() {
      for (const {label,heading,grid} of sections) {
        heading.hidden = grid.hidden = Boolean(filter.value && filter.value !== label);
      }
      body.scrollTop = 0;
    }
    filter.addEventListener('change',filterSections);
    async function build() {
      let sliceStart = performance.now();
      for (const group of theme.querySelectorAll('optgroup')) {
        const heading = document.createElement('h3');
        heading.textContent = group.label;
        const grid = document.createElement('div');
        grid.className = 'sub-gallery-grid';
        cards.append(heading,grid);
        sections.push({label:group.label,heading,grid});
        filter.add(new Option(group.label+'（'+group.children.length+'）',group.label));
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
          card.append(thumb,choice);
          if (notes[option.value]) {
            const note = document.createElement('small');
            note.textContent = notes[option.value];
            card.append(note);
          }
          grid.append(card);
          try {
            const figureSpecimen = option.value === 'gallerynote';
            const {element} = await window.SubmissionRender.render({source:specimens[option.value] || defaultText,
              theme:option.value,retainImage:figureSpecimen?() => true:undefined});
            if (option.value === 'atlas' || figureSpecimen) {
              const diagram = studio.querySelector('#sub-gallery-diagram').content.cloneNode(true);
              const arrow = diagram.querySelector('marker');
              arrow.id = 'sub-diagram-arrow-'+option.value;
              for (const path of diagram.querySelectorAll('[marker-end]')) path.setAttribute('marker-end','url(#'+arrow.id+')');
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
    }
    return {
      prepare() { return preparing ||= build(); },
      show(opening=false) {
        if (cards.childElementCount) body.append(cards);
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

  function init(studio, onChange) {
    const dialog = studio.querySelector('#sub-gallery');
    const galleryOpener = studio.querySelector('#sub-open-gallery');
    const opener = studio.querySelector('#sub-open-heading-styles');
    const theme = studio.querySelector('#sub-theme');
    const themeName = dialog.querySelector('#sub-style-theme-name');
    const currentName = studio.querySelector('#sub-current-template');
    const galleryTab = dialog.querySelector('#sub-workspace-templates');
    const settingsTab = dialog.querySelector('#sub-workspace-settings');
    const bodyPanel = dialog.querySelector('#sub-gallery-body');
    const settingsScroller = dialog.querySelector('.sub-heading-body');
    const gallery = initGallery(studio,theme);
    let workspaceRequest = 0;
    let revealPreset = false;
    let applyingTheme;
    let returnFocus = galleryOpener;
    const sample = studio.querySelector('#sub-style-sample');
    const fields = Array.from(dialog.querySelectorAll('[data-heading-property]'));
    const colors = new Map(Array.from(dialog.querySelectorAll('[data-color-for]'), n => [n.dataset.colorFor,n]));
    const lastColors = new Map();
    const tabs = Array.from(dialog.querySelectorAll('[data-style-tab]'));
    const panels = Array.from(dialog.querySelectorAll('[data-style-panel]'));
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
    function markSettings() {
      markOptions(theme);
      currentName.textContent = themeName.textContent = theme.selectedOptions[0].text;
      const custom = fields.some(field => field.value !== 'theme') || Boolean(legacyH4 && Object.values(legacyH4).some(v=>v!=='theme'));
      opener.dataset.custom = String(custom);
      opener.title = custom ? '编辑已自定义的样式' : '设置三级标题、正文和纸张';
      const defaults = window.SubmissionRender.themeDefaults(theme.value);
      galleryOpener.style.setProperty('--sub-theme-ink',defaults.h2.color);
      for (const field of fields) {
        const {headingLevel: level, headingProperty: prop} = field.dataset;
        const inherited = String(defaults[level][prop]);
        const followsTheme = field.value === 'theme';
        let name;
        if (prop === 'color') {
          const picker = colors.get(level);
          if (followsTheme) picker.value = inherited;
          name = picker.value.toUpperCase();
        } else {
          const option = Array.from(field.options).find(o => o.value === inherited);
          // Two legacy heading decorations are available only through their preset.
          name = option?.text ?? ({double:'双上边线',rule:'粗下划线'})[inherited];
        }
        const caption = document.getElementById(field.getAttribute('aria-describedby'));
        caption.textContent = (followsTheme || prop === 'color') ? name : '已自选';
        // The closed native select stays short even when a swatch shares its row.
        // The caption exposes the effective value without clipping on small phones.
        const themeLabel = followsTheme ? '跟随主题' : '跟随主题 · ' + (prop === 'color' ? inherited.toUpperCase() : name);
        markOptions(field,{theme:themeLabel});
        field.closest('.sub-style-field').classList.toggle('is-custom',!followsTheme);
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
      const version = ++sampleVersion;
      try {
        const headingStyles = get();
        Object.assign(sample.style,window.SubmissionRender.paperPaint(headingStyles,theme.value));
        const result = await window.SubmissionRender.render({
          mode:'markdown', source:samples[selected], theme:theme.value, headingStyles
        });
        if (version === sampleVersion && dialog.open) sample.replaceChildren(result.element);
      } catch {
        if (version === sampleVersion && dialog.open) sample.textContent = '请在图文预览中查看当前排版。';
      }
    }
    function applyPaperColor() {
      const pattern = dialog.querySelector('[data-heading-level="paper"][data-heading-property="pattern"]');
      const current = pattern.value === 'theme' ? window.SubmissionRender.themeDefaults(theme.value).paper.pattern : pattern.value;
      if (current === 'plain') pattern.value = 'tint';
    }
    function changed() {
      markSettings();
      onChange?.();
      paintSample();
    }
    function showTab(level, focus = false) {
      selected = level;
      for (const tab of tabs) {
        const active = tab.dataset.styleTab === level;
        tab.tabIndex = active ? 0 : -1;
        tab.setAttribute('aria-selected',String(active));
        if (active) {
          resetCurrent.textContent = '重置' + tab.getAttribute('aria-label');
          if (focus) tab.focus();
        }
      }
      for (const panel of panels) panel.hidden = panel.dataset.stylePanel !== level;
      paintSample();
    }
    for (const [index,tab] of tabs.entries()) {
      tab.addEventListener('click', () => showTab(tab.dataset.styleTab));
      tab.addEventListener('keydown', event => {
        const destination = {ArrowRight:(index+1)%tabs.length,ArrowLeft:(index+tabs.length-1)%tabs.length,
          Home:0,End:tabs.length-1}[event.key];
        if (destination === undefined) return;
        event.preventDefault();
        showTab(tabs[destination].dataset.styleTab,true);
      });
    }
    for (const field of fields) field.addEventListener('change', () => {
      const {headingLevel: level, headingProperty: prop} = field.dataset;
      if (prop === 'color') {
        const picker = colors.get(level);
        if (field.value === 'custom') {
          picker.value = lastColors.get(level) ?? picker.value;
          if (level === 'paper') applyPaperColor();
        } else lastColors.set(level,picker.value);
      }
      changed();
    });
    for (const [level,picker] of colors) {
      picker.addEventListener('input', () => {
        dialog.querySelector('[data-heading-level="'+level+'"][data-heading-property="color"]').value = 'custom';
        if (level === 'paper') applyPaperColor();
        changed();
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
    bodyPanel.addEventListener('click',async event=>{
      const button=event.target.closest('[data-theme-choice]');
      if (!button || !dialog.open) return;
      const request=++workspaceRequest;
      if (theme.value !== button.dataset.themeChoice) {
        theme.value=button.dataset.themeChoice;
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
      for (const item of [galleryTab,settingsTab]) {
        const active = item === tab;
        item.tabIndex = active ? 0 : -1;
        item.setAttribute('aria-selected',String(active));
        dialog.querySelector('#'+item.getAttribute('aria-controls')).hidden = !active;
      }
      if (button) {
        returnFocus = button;
        dialog.showModal();
      }
      if (tab === galleryTab) sampleVersion++;
      else showTab(selected);
      tab.focus({preventScroll:true});
    }
    for (const tab of [galleryTab,settingsTab]) {
      tab.addEventListener('click',()=>switchWorkspace(tab));
      tab.addEventListener('keydown',event=>{
        if(event.key==='PageUp'||event.key==='PageDown'){
          event.preventDefault();
          const panel=tab===galleryTab?bodyPanel:settingsScroller;
          panel.scrollBy({top:(event.key==='PageDown'?1:-1)*panel.clientHeight*.9,behavior:'instant'});
          return;
        }
        const next = {ArrowRight:tab===galleryTab?settingsTab:galleryTab,ArrowLeft:tab===galleryTab?settingsTab:galleryTab,Home:galleryTab,End:settingsTab}[event.key];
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
      workspaceRequest++; sampleVersion++;
      returnFocus.focus({preventScroll:true});
    });
    dialog.addEventListener('click',event => {
      if (event.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    });

    set({});
    return {get,set};
  }
  window.SubmissionStyle = {init};
})();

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

  function init(studio, onChange) {
    const dialog = studio.querySelector('#sub-heading-dialog');
    const opener = studio.querySelector('#sub-open-heading-styles');
    const theme = studio.querySelector('#sub-theme');
    const themeName = dialog.querySelector('#sub-style-theme-name');
    const sample = studio.querySelector('#sub-style-sample');
    const fields = Array.from(dialog.querySelectorAll('[data-heading-property]'));
    const colors = new Map(Array.from(dialog.querySelectorAll('[data-color-for]'), n => [n.dataset.colorFor,n]));
    const lastColors = new Map();
    const tabs = Array.from(dialog.querySelectorAll('[data-style-tab]'));
    const panels = Array.from(dialog.querySelectorAll('[data-style-panel]'));
    const resetCurrent = dialog.querySelector('#sub-reset-current-style');
    let selected = 'h1', sampleVersion = 0, legacyH4;

    // The two site navigation bars can change height at responsive breakpoints.
    const nav = document.querySelector('.resource-nav-shell');
    if (nav) {
      const stickyOffset = () => {
        const top = parseFloat(getComputedStyle(nav).top) || 0;
        studio.style.setProperty('--sub-nav-edge', Math.ceil(top + nav.getBoundingClientRect().height) + 'px');
      };
      const size = new ResizeObserver(stickyOffset);
      size.observe(nav);
      const header = document.querySelector('.site-header');
      if (header) size.observe(header);
      stickyOffset();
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
      themeName.textContent = theme.selectedOptions[0].text;
      const defaults = window.SubmissionRender.themeDefaults(theme.value);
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
      if (!dialog.open) return;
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
    opener.addEventListener('click', () => {
      dialog.showModal();
      showTab(selected,true);
    });
    dialog.addEventListener('close', () => {
      sampleVersion++;
      opener.focus({preventScroll:true});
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

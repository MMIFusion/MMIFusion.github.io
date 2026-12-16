(() => {
  'use strict';
  const form = document.querySelector('#contribution-form');
  if (!form) return;
  const {type, title, source, description} = form.elements;
  const fields = [type, title, source, description];
  const get = id => document.getElementById(id);
  const help = get('submission-help'), output = get('submission-text');
  const actions = get('submission-actions'), github = get('submission-github');
  const clear = get('contribution-clear'), note = get('contribution-save-note');
  const genericHint = description.placeholder;
  const hints = {
    '数据集':'请附全部论文作者（按原文顺序）、团队与机构、输入模态、任务、规模、划分、开放状态、使用许可及示例图来源。',
    '内容勘误':'请说明哪里有误、建议如何修改。如有新的官方说明，请附上链接。'
  };
  const options = [...type.options].map(option=>option.value);
  const params = new URLSearchParams(location.search);
  if (options.includes(params.get('type'))) type.value = params.get('type');
  for (const field of [title,source]) field.value = (params.get(field.name) || '').slice(0,field.maxLength);
  const defaults = fields.map(field=>field.value);
  // Different incoming resource links can be edited independently within the same tab.
  const key = 'mmifusion-contribution-v1:'+JSON.stringify(defaults.slice(0,3));
  const readyText = type.value==='内容勘误' && source.value
    ? '已带入反馈来源，请补充需要更正的内容。' : help.textContent;
  const unavailable = '当前浏览器无法暂存，离开前请生成并复制内容。';
  const edited = () => fields.some((field,i)=>field.value!==defaults[i]);
  function resetPreview(message) {
    output.value = '';
    output.hidden = actions.hidden = true;
    github.removeAttribute('href');
    help.textContent = message;
  }
  function save() {
    clear.hidden = !edited();
    try {
      if (clear.hidden) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key,JSON.stringify(Object.fromEntries(fields.map(field=>[field.name,field.value]))));
    } catch { note.textContent = unavailable; }
  }
  function restore() {
    let draft;
    try {
      const stored = sessionStorage.getItem(key);
      if (stored) {
        try { draft = JSON.parse(stored); } catch { /* Fall back to the link's initial fields. */ }
      }
    } catch { note.textContent = unavailable; return; }
    const valid = draft && options.includes(draft.type) && fields.every(field=>typeof draft[field.name]==='string');
    const values = fields.map((field,i)=>valid ? (field===type ? draft.type : draft[field.name].slice(0,field.maxLength)) : defaults[i]);
    const changed = fields.some((field,i)=>field.value!==values[i]);
    if (changed) fields.forEach((field,i)=>{field.value=values[i];field.setCustomValidity('');});
    clear.hidden = !edited();
    if (changed || output.hidden) resetPreview(clear.hidden ? readyText : '已恢复本标签页的填写内容，可以继续编辑。');
    description.placeholder = hints[type.value] || genericHint;
  }
  description.placeholder = hints[type.value] || genericHint;
  help.textContent = readyText;
  restore();
  addEventListener('pageshow',event=>{if (event.persisted) restore();});
  type.addEventListener('change',()=>{description.placeholder = hints[type.value] || genericHint;});
  form.addEventListener('input',event=>{
    event.target.setCustomValidity('');
    if (!output.hidden) resetPreview('内容已修改，请重新生成预览。');
    save();
  });
  clear.addEventListener('click',()=>{
    fields.forEach((field,i)=>{field.value=defaults[i];field.setCustomValidity('');});
    description.placeholder = hints[type.value] || genericHint;
    save();
    resetPreview(readyText);
    (title.value && source.value ? description : title).focus();
  });

  form.addEventListener('submit',event=>{
    event.preventDefault();
    let url;
    try { url = new URL(source.value); } catch { /* Explain the expected format below. */ }
    if (!url || !['http:','https:'].includes(url.protocol) || url.username || url.password) {
      source.setCustomValidity('请输入不含账号密码的 http 或 https 来源链接。');
      source.reportValidity();
      return;
    }
    for (const field of [title,description]) {
      if (!field.value.trim()) {
        field.setCustomValidity('请填写有效文字。');
        field.reportValidity();
        return;
      }
    }
    const name = title.value.trim();
    output.value = `资源类型：${type.value}\n名称：${name}\n官方来源：${url.href}\n\n简介与补充信息：\n${description.value.trim()}\n\n通过多模态信息融合主站整理`;
    const target = new URL('https://github.com/MMIFusion/MMIFusion.github.io/issues/new');
    target.searchParams.set('title',`[${type.value}] ${name}`);
    target.searchParams.set('body',output.value);
    // Long Chinese text can exceed HTTP request-line limits after URL encoding.
    if (target.href.length>7500) {
      target.searchParams.delete('body');
      help.textContent = '内容较长。请先复制完整内容，再到 GitHub 粘贴正文，标题会自动带入。';
    } else help.textContent = '草稿已生成。请检查来源与内容，再复制或继续提交。';
    github.href = target.href;
    actions.hidden = output.hidden = false;
    output.setSelectionRange(0,0);
    output.scrollTop=0;
    output.focus({preventScroll:true});
    // The form may be much taller than the preview beside it. Reveal the
    // start of the draft even on a wide screen, without moving a visible one.
    const top=document.querySelector('.navigation-surface').getBoundingClientRect().bottom;
    const end=actions.getBoundingClientRect().bottom;
    if (help.getBoundingClientRect().top < top || end > innerHeight) {
      const panel=output.closest('.submission-preview');
      const start=end-panel.getBoundingClientRect().top <= innerHeight-top-24 ? panel : help;
      start.scrollIntoView({block:'start'});
    }
  });
  get('submission-copy').addEventListener('click',async()=>{
    try {
      await navigator.clipboard.writeText(output.value);
      window.MMIFusionUI?.notify('已复制完整内容');
    } catch {
      output.focus();
      output.select();
      help.textContent = '已选中完整内容。请使用系统的复制命令，再粘贴到目标位置。';
    }
  });
  for (const field of fields) field.disabled = false;
  form.querySelector('[type=submit]').disabled = false;
  get('contribution-fallback').hidden = true;
})();

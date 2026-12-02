/* A chronological view of the same verified records shown in the conference cards. */
(() => {
  const panel = document.querySelector('#agenda');
  if (!panel) return;
  const directory = panel.closest('[data-directory]');
  const month = panel.querySelector('#agenda-month');
  const zone = document.querySelector('#calendar-timezone');
  const list = panel.querySelector('ol');
  const count = panel.querySelector('[role=status]');
  const more = panel.querySelector('.agenda-more');
  const tabs = [...panel.querySelectorAll('.agenda-filters button')];
  const download = panel.querySelector('#agenda-export');
  const downloadNote = panel.querySelector('#agenda-export-note');
  let matchingIds = [], downloading = false, calendarSource;
  const records = [...directory.querySelectorAll('[data-calendar-event]')].map(row => {
    const event = JSON.parse(row.dataset.calendarEvent);
    const card = row.closest('.conference-card');
    let type = 'review';
    if (/回复|讨论|评审|通知|反馈|录用结果/.test(event.label)) {
      type = 'review';
    } else if (/举办|大会|主会举办|教程举办|研讨会举办|博览|展览|会期|会议日程/.test(event.label) && !/截止|摘要|论文|申请/.test(event.label)) {
      type = 'meeting';
    } else if (/截止|投稿|提交|注册|摘要|终稿|开放/.test(event.label)) {
      type = 'submission';
    } else if (/会议|教程|研讨会|工作坊/.test(event.label)) {
      type = 'meeting';
    }
    return {event, type, row, card, name:card.querySelector('h2').textContent};
  });
  const nextNodes = [...directory.querySelectorAll('.conference-next')].map(node => ({
    node, card:node.closest('.conference-card'), caption:node.querySelector('dt'), link:node.querySelector('a')
  }));
  let type = 'all';
  let limit = 6;
  let lastView = '';
  let dayFormat;

  // Only exact instants change their displayed calendar day when switching time zone.
  function prepareDates() {
    const timeZone = zone.value === 'local' ? Intl.DateTimeFormat().resolvedOptions().timeZone : zone.value;
    const format = window.MMIFusionCalendar.deadlineFormatter(timeZone);
    dayFormat = new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'});
    const months = new Set();
    for (const item of records) {
      const e = item.event;
      item.clock = '';
      if (e.kind === 'deadline') {
        const local = format(e.at);
        item.start = item.end = local.date;
        item.clock = local.clock;
      } else {
        item.start = e.start;
        item.end = new Date(Date.parse(e.endExclusive+'T00:00:00Z')-86400000).toISOString().slice(0,10);
      }
      item.order = e.at ? Date.parse(e.at) : Date.parse(e.start+'T00:00:00Z');
      const cursor = new Date(item.start.slice(0,7)+'-01T00:00:00Z');
      while (cursor.toISOString().slice(0,7) <= item.end.slice(0,7)) {
        months.add(cursor.toISOString().slice(0,7));
        cursor.setUTCMonth(cursor.getUTCMonth()+1);
      }
    }
    records.sort((a,b) => a.start.localeCompare(b.start) || a.order-b.order || a.name.localeCompare(b.name));
    const selected = month.value;
    month.replaceChildren(new Option('近期与进行中','upcoming'), ...[...months].sort().map(key =>
      new Option(key.slice(0,4)+' 年 '+Number(key.slice(5))+' 月',key)));
    month.value = months.has(selected) ? selected : 'upcoming';
  }

  function rowLink(item, today) {
    const li = document.createElement('li');
    li.className = 'agenda-'+item.type;
    const link = document.createElement('a');
    link.href = '#'+item.event.id;
    const date = document.createElement('time');
    date.dateTime = item.event.at || item.start;
    const day = document.createElement('strong');
    day.textContent = item.start.slice(8);
    const yearMonth = document.createElement('small');
    yearMonth.textContent = item.start.slice(0,7).replace('-','.');
    date.append(day,yearMonth);
    const desc = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = item.name;
    const label = document.createElement('span');
    const ongoing = item.start < today && item.end >= today;
    label.textContent = item.event.label + (ongoing ? ' · 进行中' : '');
    desc.append(name,label);
    const note = document.createElement('small');
    note.textContent = item.clock || (item.start === item.end ? '仅日期' : '至 '+item.end.slice(item.start.slice(0,4) === item.end.slice(0,4) ? 5 : 0).replaceAll('-','.'));
    link.append(date,desc,note);
    li.append(link);
    return li;
  }

  function render() {
    const now = new Date();
    const visible = records.filter(item => {
      if (item.card.hidden || item.row.hidden || (type !== 'all' && item.type !== type)) return false;
      if (month.value === 'upcoming') return !window.MMIFusionCalendar.status(item.event,now).ended;
      return item.start.slice(0,7) <= month.value && item.end.slice(0,7) >= month.value;
    });
    const ids = visible.map(item=>item.event.id);
    if (ids.join() !== matchingIds.join()) downloadNote.textContent = '';
    matchingIds = ids;
    download.disabled = downloading || !ids.length;
    const slice = visible.slice(0,limit);
    const parts = Object.fromEntries(dayFormat.formatToParts(now).map(p=>[p.type,p.value]));
    const today = parts.year+'-'+parts.month+'-'+parts.day;
    const nearest = new Map();
    for (const item of records) {
      if (!nearest.has(item.card) && !window.MMIFusionCalendar.status(item.event,now).ended) nearest.set(item.card,item);
    }
    for (const {node,card,caption,link} of nextNodes) {
      const item = nearest.get(card);
      if (node.hidden !== !item) node.hidden = !item;
      if (!item) continue;
      const active = item.event.kind === 'date' && item.start <= today && item.end >= today;
      const heading = active ? '进行中' : '最近节点';
      const text = item.event.label+' · '+item.start.replaceAll('-','.')+(item.clock ? ' '+item.clock : '');
      if (caption.textContent !== heading) caption.textContent = heading;
      if (link.textContent !== text) link.textContent = text;
      if (link.hash !== '#'+item.event.id) link.href = '#'+item.event.id;
    }
    const key = JSON.stringify([today,month.value,zone.value,type,visible.length,...slice.map(item=>item.event.id)]);
    if (key === lastView) return;
    lastView = key;
    count.textContent = visible.length ? '显示 '+slice.length+' / '+visible.length+' 个节点' : '当前范围没有已公布的节点。可切换月份、节点类型或调整会议筛选。';
    list.replaceChildren(...slice.map(item=>rowLink(item,today)));
    more.hidden = limit >= visible.length;
  }
  async function downloadMatches() {
    const ids = matchingIds.slice();
    if (!ids.length || downloading) return;
    const range = month.value === 'upcoming' ? '近期' : month.value;
    downloading = download.disabled = true;
    try {
      if (!calendarSource) {
        downloadNote.textContent = '正在准备日历…';
        const controller = new AbortController();
        const timer = setTimeout(()=>controller.abort(),15000);
        try {
          const response = await fetch(directory.querySelector('.calendar-tools a[download]').href,{signal:controller.signal,cache:'no-cache'});
          if (!response.ok) throw Error();
          const content = await response.text();
          if (!content.startsWith('BEGIN:VCALENDAR\r\n') || !content.endsWith('END:VCALENDAR\r\n')) throw Error();
          calendarSource = content;
        } finally { clearTimeout(timer); }
      }
      if (ids.join() !== matchingIds.join()) {
        downloadNote.textContent = '筛选条件已变更，可下载当前结果。';
        return;
      }
      // Preserve the generated VEVENTs byte-for-byte, including folds, floating dates and UIDs.
      const remaining = new Set(ids);
      const content = calendarSource.replace(/^BEGIN:VEVENT\r\n[\s\S]*?^END:VEVENT\r\n/gm, event => {
        const id = /^UID:([\w-]+)@mmifusion\.github\.io\r$/m.exec(event)?.[1];
        return remaining.delete(id) ? event : '';
      });
      if (remaining.size) { calendarSource = null; throw Error(); }
      if (navigator.userActivation && !navigator.userActivation.isActive) {
        downloadNote.textContent = '日历已准备好，再点一次即可保存。';
        return;
      }
      const link = document.createElement('a');
      const url = URL.createObjectURL(new Blob([content],{type:'text/calendar;charset=utf-8'}));
      link.href = url;
      link.download = 'MMIFusion-'+range+'-'+ids.length+'个节点.ics';
      panel.append(link);
      link.click();
      link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      downloadNote.textContent = '已准备 '+ids.length+' 个节点的 ICS 文件。';
    } catch {
      downloadNote.textContent = '暂时无法生成日历，请重试或从会议详情下载单个节点。';
    } finally {
      downloading = false;
      download.disabled = !matchingIds.length;
    }
  }
  download.addEventListener('click',downloadMatches);

  function selectType(value) {
    type = tabs.some(tab => tab.value === value) ? value : 'all';
    tabs.forEach(tab => tab.setAttribute('aria-pressed', String(tab.value === type)));
  }
  function updateView() {
    const url = new URL(location.href);
    if (month.value === 'upcoming') url.searchParams.delete('month');
    else url.searchParams.set('month',month.value);
    if (type === 'all') url.searchParams.delete('kind');
    else url.searchParams.set('kind',type);
    if (url.href !== location.href) history.replaceState(history.state,'',url);
    limit = 6;
    render();
  }
  function restoreView() {
    const params = new URLSearchParams(location.search);
    prepareDates();
    const requested = params.get('month');
    month.value = [...month.options].some(option => option.value === requested) ? requested : 'upcoming';
    selectType(params.get('kind'));
    limit = 6;
    render();
  }
  month.addEventListener('change',updateView);
  zone.addEventListener('change',()=>{prepareDates();updateView();});
  tabs.forEach(button=>button.addEventListener('click',()=>{selectType(button.value);updateView();}));
  more.addEventListener('click',()=>{
    const previous=list.children.length;
    limit+=6;render();
    list.children[previous]?.querySelector('a').focus({preventScroll:true});
  });
  directory.addEventListener('calendar-filter-change',render);
  addEventListener('popstate',restoreView);
  restoreView();panel.hidden=false;
})();

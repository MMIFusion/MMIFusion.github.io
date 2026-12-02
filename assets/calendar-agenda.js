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
  let type = 'all';
  let limit = 6;
  let lastView = '';
  let dayFormat;

  // Only exact instants change their displayed calendar day when switching time zone.
  function prepareDates() {
    const timeZone = zone.value === 'local' ? Intl.DateTimeFormat().resolvedOptions().timeZone : zone.value;
    const format = new Intl.DateTimeFormat('en-CA', {timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    dayFormat = new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'});
    const months = new Set();
    for (const item of records) {
      const e = item.event;
      item.clock = '';
      if (e.kind === 'deadline') {
        const parts = Object.fromEntries(format.formatToParts(new Date(e.at)).map(p => [p.type,p.value]));
        item.start = parts.year+'-'+parts.month+'-'+parts.day;
        item.end = item.start;
        item.clock = parts.hour+':'+parts.minute;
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
    note.textContent = item.clock || (item.start === item.end ? '全天' : '至 '+item.end.slice(item.start.slice(0,4) === item.end.slice(0,4) ? 5 : 0).replaceAll('-','.'));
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
    const slice = visible.slice(0,limit);
    const parts = Object.fromEntries(dayFormat.formatToParts(now).map(p=>[p.type,p.value]));
    const today = parts.year+'-'+parts.month+'-'+parts.day;
    const key = JSON.stringify([today,month.value,zone.value,type,visible.length,...slice.map(item=>item.event.id)]);
    if (key === lastView) return;
    lastView = key;
    count.textContent = visible.length ? '显示 '+slice.length+' / '+visible.length+' 个节点' : '当前范围没有已公布的节点。可切换月份、节点类型或调整会议筛选。';
    list.replaceChildren(...slice.map(item=>rowLink(item,today)));
    more.hidden = limit >= visible.length;
  }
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

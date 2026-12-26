/* A chronological view of the same verified records shown in the conference cards. */
(() => {
  const panel = document.querySelector('#agenda');
  if (!panel || !window.MMIFusionCalendar) return;
  const directory = panel.closest('[data-directory]');
  const month = panel.querySelector('#agenda-month');
  const zone = document.querySelector('#calendar-timezone');
  const list = panel.querySelector('ol');
  const count = panel.querySelector('.agenda-count');
  const more = panel.querySelector('.agenda-more');
  const tabs = [...panel.querySelectorAll('.agenda-filters button')];
  const download = panel.querySelector('#agenda-export');
  const downloadNote = panel.querySelector('#agenda-export-note');
  const meetings = [...panel.querySelectorAll('.agenda-choices input')];
  const scope = panel.querySelector('#agenda-scope');
  const reset = panel.querySelector('#agenda-clear');
  const alarm = panel.querySelector('#agenda-alarm');
  const alarmHint = panel.querySelector('#agenda-alarm-hint');
  const keyword = panel.querySelector('#agenda-keyword');
  const normalize=text=>text.normalize('NFKC').trim().toLowerCase();
  const chosen = () => meetings.filter(box=>box.checked);
  const ranges = new Map([['upcoming','近期与进行中'],['week','未来 7 天（含今天）'],['next30','未来 30 天（含今天）']]);
  let matchingIds = [], downloading = false, calendarSource;
  // 同一个日程节点只扩展搜索词，分享链接与 ICS 继续使用原有名称和时间。
  const stageNames=[
    [/研讨会|工作坊/,'研讨会 工作坊 workshops'],[/教程/,'tutorials'],[/海报/,'posters'],
    [/演示/,'demos'],[/摘要/,'abstracts'],[/终稿|可出版版本/,'终稿 camera-ready'],
    [/作者回复|作者反馈/,'作者回复 作者反馈 rebuttal author response'],[/截止/,'deadline']
  ];
  const records = [...directory.querySelectorAll('[data-calendar-event]')].map(row => {
    const event = JSON.parse(row.dataset.calendarEvent);
    const card = row.closest('.conference-card');
    const name=card.querySelector('h2').textContent;
    const synonyms=stageNames.filter(([pattern])=>pattern.test(event.label)).map(([,words])=>words);
    const text=normalize([name,event.label,...synonyms].join(' ')).replace(/[\s_\p{Dash_Punctuation}−]+/gu,'');
    return {event,type:event.stage,row,card,name,text};
  });
  const byId = new Map(records.map(item=>[item.event.id,item.event]));
  const nextNodes = [...directory.querySelectorAll('.conference-next')].map(node => ({
    node, card:node.closest('.conference-card'), caption:node.querySelector('dt'), link:node.querySelector('a')
  }));
  const schedules = [...directory.querySelectorAll('.conference-schedule')].map(details => ({
    label:details.querySelector('summary span'), rows:[...details.querySelectorAll('.event-row')],
    hasPending:!!details.querySelector('.conference-pending')
  }));
  let type = 'all';
  let limit = 6;
  let lastView = '';
  let format;

  // Only exact instants change their displayed calendar day when switching time zone.
  function prepareDates() {
    const timeZone = zone.value === 'local' ? Intl.DateTimeFormat().resolvedOptions().timeZone : zone.value;
    format = window.MMIFusionCalendar.deadlineFormatter(timeZone);
    const months = new Set();
    for (const item of records) {
      const e = item.event;
      Object.assign(item,window.MMIFusionCalendar.timelineStart(e,format));
      item.end = e.kind !== 'date' ? item.start : new Date(Date.parse(e.endExclusive+'T00:00:00Z')-86400000).toISOString().slice(0,10);
      const cursor = new Date(item.start.slice(0,7)+'-01T00:00:00Z');
      while (cursor.toISOString().slice(0,7) <= item.end.slice(0,7)) {
        months.add(cursor.toISOString().slice(0,7));
        cursor.setUTCMonth(cursor.getUTCMonth()+1);
      }
    }
    records.sort(window.MMIFusionCalendar.compareStarts);
    const selected = month.value;
    month.replaceChildren(...[...ranges].map(([value,label])=>new Option(label,value)), ...[...months].sort().map(key =>
      new Option(key.slice(0,4)+' 年 '+Number(key.slice(5))+' 月',key)));
    month.value = ranges.has(selected) || months.has(selected) ? selected : 'upcoming';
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
    const dateNote = dateCaption(item,today);
    label.textContent = item.event.label + (dateNote ? ' · '+dateNote : '');
    desc.append(name,label);
    const note = document.createElement('small');
    note.textContent = item.clock || (item.start === item.end ? '仅日期' : '至 '+item.end.slice(item.start.slice(0,4) === item.end.slice(0,4) ? 5 : 0).replaceAll('-','.'));
    link.append(date,desc,note);
    li.append(link);
    return li;
  }

  function dateCaption(item,today) {
    if (item.event.kind !== 'date' || today < item.start || today > item.end) return '';
    return item.start === item.end ? '今日' : '进行中';
  }

  // Only explicitly timed deadlines may carry an alarm. A date with no
  // published time remains an all-day entry even when reminders are enabled.
  function reminderDue(id,days,now) {
    const event=byId.get(id);
    return days>0 && event?.kind==='deadline' && Date.parse(event.at)-days*86400000>now;
  }
  function showAlarmHint(now) {
    const days=Number(alarm.value);
    alarmHint.hidden=!days;
    if (!days) return;
    const eligible=matchingIds.filter(id=>reminderDue(id,days,now)).length;
    const text=eligible ? eligible+' 个节点可提前 '+days+' 天提醒。导入后请在日历应用中核对提醒设置。' :
      '当前筛选中没有可添加提醒的截止节点。仅有日期、通知、开放时间及已错过提醒的节点照常导出。';
    if (alarmHint.textContent!==text) alarmHint.textContent=text;
  }
  function render() {
    const now = new Date();
    const today = format(now).date;
    const days = month.value === 'week' ? 7 : month.value === 'next30' ? 30 : 0;
    const lastDay = days && window.MMIFusionCalendar.lastRangeDay(today,days);
    const nearest = new Map();
    const terms=normalize(keyword.value).split(/\s+/).map(t=>t.replace(/[_\p{Dash_Punctuation}−]+/gu,'')).filter(Boolean);
    const chosenBoxes=chosen(), selectedIds=new Set(chosenBoxes.map(box=>box.value));
    const names=chosenBoxes.map(box=>box.nextElementSibling.textContent);
    const label=names.length ? names.slice(0,3).join('、')+(names.length>3?' 等 '+names.length+' 场':'') : '全部会议';
    if(scope.textContent!==label)scope.textContent=label;
    reset.disabled=!selectedIds.size;
    const visible = records.filter(item => {
      // Floating dates belong to the selected calendar day. Only a published
      // deadline has a precise instant that can be compared to the clock.
      const upcoming = window.MMIFusionCalendar.isUpcoming(item.event,now,today);
      if (upcoming && !nearest.has(item.card)) nearest.set(item.card,item);
      if (selectedIds.size && !selectedIds.has(item.card.id)) return false;
      if (item.card.hidden || item.row.hidden) return false;
      if (type==='primary' ? !item.event.primary : type!=='all' && item.type!==type) return false;
      if (!terms.every(term=>item.text.includes(term))) return false;
      if (days) return upcoming && item.start <= lastDay;
      if (month.value === 'upcoming') return upcoming;
      return item.start.slice(0,7) <= month.value && item.end.slice(0,7) >= month.value;
    });
    const ids = visible.map(item=>item.event.id);
    const sameEvents = ids.join() === matchingIds.join();
    if (!sameEvents) downloadNote.textContent = '';
    matchingIds = ids;
    showAlarmHint(+now);
    download.disabled = downloading || !ids.length;
    const slice = visible.slice(0,limit);
    for (const {label,rows,hasPending} of schedules) {
      const shown = rows.filter(row => !row.hidden).length;
      const caption = shown ? '查看 '+shown+' 个日程节点' : hasPending ? '查看待更新说明' : '所有节点均已归档';
      if (label.textContent !== caption) label.textContent = caption;
    }
    for (const {node,card,caption,link} of nextNodes) {
      const item = nearest.get(card);
      if (node.hidden !== !item) node.hidden = !item;
      if (!item) continue;
      const heading = dateCaption(item,today) || '最近节点';
      const text = item.event.label+' · '+item.start.replaceAll('-','.')+(item.clock ? ' '+item.clock : '');
      if (caption.textContent !== heading) caption.textContent = heading;
      if (link.textContent !== text) link.textContent = text;
      if (link.hash !== '#'+item.event.id) link.href = '#'+item.event.id;
    }
    const key = JSON.stringify([today,month.value,zone.value,type,!visible.length && terms.length>0]);
    const displayed = list.childElementCount;
    // 日历跨天、切换时区或节点顺序改变时，仍需重新生成日期与状态。
    const same = sameEvents && key === lastView;
    if (same && displayed === slice.length) return;
    lastView = key;
    count.textContent = visible.length ? '显示 '+slice.length+' / '+visible.length+' 个节点' :
      terms.length ? '未找到匹配节点，试试缩短关键词或放宽筛选。' : '当前范围没有已公布的节点。可切换月份、节点类型或调整会议筛选。';
    if (same && displayed < slice.length) list.append(...slice.slice(displayed).map(item=>rowLink(item,today)));
    else list.replaceChildren(...slice.map(item=>rowLink(item,today)));
    more.hidden = limit >= visible.length;
  }
  function matchesPublishedTime(block,event){
    if(event.kind==='date'){
      return block.includes('\r\nDTSTART;VALUE=DATE:'+event.start.replaceAll('-','')+'\r\n') &&
        block.includes('\r\nDTEND;VALUE=DATE:'+event.endExclusive.replaceAll('-','')+'\r\n');
    }
    const instant=new Date(event.at).toISOString().replace(/[-:]/g,'').replace('.000Z','Z');
    return block.includes('\r\nDTSTART:'+instant+'\r\n');
  }
  async function downloadMatches() {
    render();
    const ids = matchingIds.slice();
    if (!ids.length || downloading) return;
    const days=Number(alarm.value);
    const range = {upcoming:'近期',week:'未来7天',next30:'未来30天'}[month.value] || month.value;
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
      render();
      if (days!==Number(alarm.value) || ids.join() !== matchingIds.join()) {
        downloadNote.textContent = '筛选条件已变更，可下载当前结果。';
        return;
      }
      // Without opt-in, preserve the original VEVENT bytes. For a display
      // reminder use its already escaped and folded SUMMARY as the description.
      const remaining = new Set(ids);
      const now=Date.now();
      let alarms=0;
      const content = calendarSource.replace(/^BEGIN:VEVENT\r\n[\s\S]*?^END:VEVENT\r\n/gm, event => {
        const id = /^UID:([\w-]+)@mmifusion\.github\.io\r$/m.exec(event)?.[1];
        if (!remaining.delete(id)) return '';
        // A page and a cached calendar can straddle an update while keeping
        // the same UID. Never attach a reminder to a stale start time.
        if (!matchesPublishedTime(event,byId.get(id))) {calendarSource=null;throw Error('outdated');}
        if (!reminderDue(id,days,now)) return event;
        const summary=/^SUMMARY:([^\r\n]*(?:\r\n[ \t][^\r\n]*)*)\r$/m.exec(event)?.[1];
        if (!summary || !/^DTSTART:\d{8}T\d{6}Z\r$/m.test(event)) {calendarSource=null;throw Error();}
        alarms++;
        const reminder='BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:-P'+days+'D\r\nDESCRIPTION:\r\n '+summary+'\r\nEND:VALARM\r\n';
        return event.replace(/^END:VEVENT\r\n/m,()=>reminder+'END:VEVENT\r\n');
      });
      if (remaining.size) { calendarSource = null; throw Error(); }
      if (navigator.userActivation && !navigator.userActivation.isActive) {
        downloadNote.textContent = '日历已准备好，再点一次即可保存。';
        return;
      }
      const link = document.createElement('a');
      const url = URL.createObjectURL(new Blob([content],{type:'text/calendar;charset=utf-8'}));
      link.href = url;
      link.download = 'MMIFusion-'+range+'-'+ids.length+'个节点'+(alarms?'-提前'+days+'天':'')+'.ics';
      panel.append(link);
      link.click();
      link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      downloadNote.textContent = '已准备 '+ids.length+' 个节点的 ICS 文件'+(days?'，含 '+alarms+' 条截止提醒':'')+'。';
    } catch (error) {
      downloadNote.textContent = error.message==='outdated' ?
        '下载文件与当前页面的时间不一致。请刷新页面后重试，或查看会议官网。' :
        '暂时无法生成日历，请重试或从会议详情下载单个节点。';
    } finally {
      downloading = false;
      download.disabled = !matchingIds.length;
    }
  }
  download.addEventListener('click',downloadMatches);
  alarm.addEventListener('change',()=>{downloadNote.textContent='';showAlarmHint(Date.now());});
  panel.querySelector('#agenda-share').addEventListener('click',async()=>{
    const url=new URL(location.pathname,location.origin);
    const params=new URLSearchParams(location.search);
    for(const key of ['q','field','status','upcoming','tz','month','kind','meet','node']){
      if(params.get(key))url.searchParams.set(key,params.get(key));
    }
    url.hash='agenda';
    try {
      await navigator.clipboard.writeText(url.href);
      window.MMIFusionUI.notify('已复制时间线链接，包含当前筛选');
    } catch {window.prompt('请复制当前时间线链接',url.href);}
  });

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
    const ids=chosen().map(box=>box.value);
    if(ids.length) url.searchParams.set('meet',ids.join(','));
    else url.searchParams.delete('meet');
    if(keyword.value.trim()) url.searchParams.set('node',keyword.value.trim());
    else url.searchParams.delete('node');
    history.replaceState({...history.state,agendaView:null},'',url);
    limit = 6;
    render();
  }
  function rememberView(origin = '') {
    const agendaView = {query:location.search,limit,origin};
    history.replaceState({...history.state,agendaView},'');
  }
  function restoreView(returning = false) {
    const params = new URLSearchParams(location.search);
    keyword.value=(params.get('node')||'').slice(0,keyword.maxLength);
    const selectedIds=new Set((params.get('meet')||'').split(','));
    meetings.forEach(box=>{box.checked=selectedIds.has(box.value);});
    prepareDates();
    const requested = params.get('month');
    month.value = [...month.options].some(option => option.value === requested) ? requested : 'upcoming';
    selectType(params.get('kind'));
    const saved = history.state?.agendaView;
    const sameView = saved?.query === location.search && Number.isSafeInteger(saved.limit);
    limit = sameView ? Math.max(6,Math.min(saved.limit,records.length)) : 6;
    render();
    if (returning && sameView && saved.origin) {
      // Native history scroll restoration runs after popstate.
      requestAnimationFrame(() => {
        if (history.state?.agendaView?.origin !== saved.origin) return;
        const origin = [...list.querySelectorAll('a')].find(link=>link.hash === saved.origin);
        if (origin) {
          origin.focus({preventScroll:true});
          origin.scrollIntoView({block:'nearest',behavior:'instant'});
        }
      });
    }
  }
  month.addEventListener('change',updateView);
  window.MMIFusionUI.bindSearchInput(keyword,updateView);
  panel.querySelector('.agenda-choices').addEventListener('change',updateView);
  function focusVisible(element) {
    if (!element) return;
    element.focus({preventScroll:true});
    element.scrollIntoView({block:'nearest',behavior:'instant'});
  }
  reset.addEventListener('click',()=>{
    meetings.forEach(box=>{box.checked=false;});
    updateView();
    focusVisible(panel.querySelector('.agenda-meetings summary'));
  });
  zone.addEventListener('change',()=>{prepareDates();updateView();});
  tabs.forEach(button=>button.addEventListener('click',()=>{selectType(button.value);updateView();}));
  more.addEventListener('click',()=>{
    const previous=list.children.length;
    limit+=6;rememberView();render();
    focusVisible(list.children[previous]?.querySelector('a'));
  });
  directory.addEventListener('calendar-filter-change',render);
  list.addEventListener('click',event=>{
    const link = event.target.closest('a');
    if (link && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) rememberView(link.hash);
  });
  addEventListener('popstate',()=>restoreView(true));
  restoreView();panel.hidden=false;
})();

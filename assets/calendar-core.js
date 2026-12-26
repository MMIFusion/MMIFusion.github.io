/* Calendar display rules; date-only entries never acquire an invented deadline. */
(function (root) {
  'use strict';
  function status(event, now = new Date()) {
    const timestamp = +now;
    if (event.kind !== 'date') {
      const order = Date.parse(event.at), remaining = order - timestamp;
      return {ended:remaining <= 0, imminent:event.kind==='deadline' && remaining > 0 && remaining <= 72 * 3600000,
        remaining, order};
    }
    // Retain floating dates until they have ended even in UTC−12. This is only
    // an archive/display boundary, never a precise submission cutoff or ICS time.
    return {ended:timestamp >= Date.parse(event.endExclusive + 'T12:00:00Z'),
      imminent:false, remaining:null, order:Date.parse(event.start + 'T12:00:00Z')};
  }
  function deadlineFormatter(timeZone) {
    const format = new Intl.DateTimeFormat('en-GB',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',
      hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
    return at => {
      const p = Object.fromEntries(format.formatToParts(new Date(at)).map(part=>[part.type,part.value]));
      return {date:p.year+'-'+p.month+'-'+p.day, clock:p.hour+':'+p.minute+(p.second==='00' ? '' : ':'+p.second)};
    };
  }
  function timelineStart(event,format) {
    if (event.kind === 'date') return {start:event.start,clock:'',order:-Infinity};
    const {date,clock} = format(event.at);
    return {start:date,clock,order:Date.parse(event.at)};
  }
  function compareStarts(a,b) {
    // Date-only events precede timed deadlines on the same day. Keep source order for ties.
    return a.start.localeCompare(b.start) || (a.order === b.order ? 0 : a.order-b.order);
  }
  function isUpcoming(event,now,today) {
    return event.kind === 'date' ? today < event.endExclusive : +now < Date.parse(event.at);
  }
  // Use calendar days in the selected display zone. UTC arithmetic on date labels
  // avoids DST shortening or extending the window and also handles leap days.
  function lastRangeDay(today, days) {
    const date = new Date(today+'T00:00:00Z');
    date.setUTCDate(date.getUTCDate()+days-1);
    return date.toISOString().slice(0,10);
  }
  const api = {status,deadlineFormatter,timelineStart,compareStarts,isUpcoming,lastRangeDay};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MMIFusionCalendar = api;
})(typeof window === 'undefined' ? globalThis : window);

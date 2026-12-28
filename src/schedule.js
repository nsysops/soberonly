// Pure schedule filtering, classification, date resolution, and RFC 5545 ICS generation.
// Zero DOM, window, or storage dependencies so Node tests can import this module directly.

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_RE = /^\d{2}:\d{2}$/;

export function isValidIsoDate(val) {
  return typeof val === 'string' && ISO_DATE_RE.test(val);
}

export function isValidHhmm(val) {
  if (typeof val !== 'string' || !HHMM_RE.test(val)) return false;
  const [h, m] = val.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

export function localNowParts(timeZone, refDate = new Date()) {
  const tz = timeZone || 'America/Chicago';
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'long',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    hourCycle: 'h12'
  });
  const parts = Object.fromEntries(fmt.formatToParts(refDate).map(p => [p.type, p.value]));
  const isoDate = `${parts.year}-${parts.month}-${parts.day}`;
  const dayIdx = DAY_NAMES.indexOf(parts.weekday);
  const fmt24 = new Intl.DateTimeFormat('sv-SE', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });
  const rawHhmm = fmt24.format(refDate);
  const hhmm = rawHhmm.startsWith('24:') ? `00:${rawHhmm.slice(3)}` : rawHhmm;
  return {
    weekday: parts.weekday,
    dayIdx: dayIdx >= 0 ? dayIdx : 0,
    isoDate,
    hhmm,
    label: `${parts.hour}:${parts.minute} ${parts.dayPeriod}`
  };
}

export function shiftIsoDate(iso, offsetDays) {
  const ms = Date.parse(`${iso}T12:00:00Z`) + offsetDays * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function dayIndexFromIso(iso) {
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? 0 : d.getUTCDay();
}

export function formatTime12(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const ampm = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 || 12;
  return `${h12}:${mStr.slice(0, 2)} ${ampm}`;
}

export function formatShortDate(iso) {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

// Strict classification: never infer sober social programming or alcohol policy from missing labels.
export function classifyEvent(ev) {
  if (ev?.kind === 'Recovery') {
    return { cat: 'recovery', tag: 'Recovery event' };
  }
  const socialLabel = typeof ev?.social === 'string' ? ev.social.trim() : '';
  if (socialLabel) {
    return { cat: 'social', tag: socialLabel };
  }
  return { cat: 'activity', tag: 'City activity' };
}

export function resolveNextMeetingDate(meeting, now) {
  let delta = (Number(meeting.day) - now.dayIdx + 7) % 7;
  if (delta === 0 && meeting.time && meeting.time < now.hhmm) {
    delta = 7;
  }
  return shiftIsoDate(now.isoDate, delta);
}

export function resolveWeekendDates(now) {
  const out = [];
  for (let i = 0; i < 7; i++) {
    const iso = shiftIsoDate(now.isoDate, i);
    const dayIdx = dayIndexFromIso(iso);
    if (dayIdx === 5 || dayIdx === 6 || dayIdx === 0) {
      out.push({ iso, dayIdx });
    }
  }
  return out;
}

export function eventOverlapsDate(ev, isoDate) {
  if (!isValidIsoDate(ev?.date) || !isValidIsoDate(isoDate)) return false;
  const endDate = isValidIsoDate(ev?.endDate) ? ev.endDate : ev.date;
  return ev.date <= isoDate && isoDate <= endDate;
}

export function resolveEventOccurrence(ev, period, selectedDate, now) {
  if (!isValidIsoDate(ev?.date)) return null;
  const endDate = isValidIsoDate(ev?.endDate) ? ev.endDate : ev.date;
  const end = isValidHhmm(ev?.end) ? ev.end : '';

  const forSingleDate = targetIso => {
    if (!isValidIsoDate(targetIso) || !eventOverlapsDate(ev, targetIso)) return null;
    const isStartDay = ev.date === targetIso;
    return {
      date: targetIso,
      time: isStartDay ? (isValidHhmm(ev.time) ? ev.time : '00:00') : '00:00',
      endDate,
      end
    };
  };

  if (period === 'today') {
    return forSingleDate(now.isoDate);
  }
  if (period === 'tonight') {
    if (!eventOverlapsDate(ev, now.isoDate)) return null;
    const cutoff = now.hhmm > '17:00' ? now.hhmm : '17:00';
    if (ev.date === now.isoDate) {
      const validTonight = (isValidHhmm(ev.time) && ev.time >= cutoff)
        || endDate > now.isoDate
        || (end && end > cutoff);
      if (!validTonight) return null;
      return {
        date: now.isoDate,
        time: isValidHhmm(ev.time) ? ev.time : cutoff,
        endDate,
        end
      };
    }
    const stillActive = endDate > now.isoDate || (end && end > cutoff);
    if (!stillActive) return null;
    return { date: now.isoDate, time: cutoff, endDate, end };
  }
  if (period === 'tomorrow') {
    return forSingleDate(shiftIsoDate(now.isoDate, 1));
  }
  if (period === 'date') {
    return forSingleDate(selectedDate);
  }
  if (period === 'weekend') {
    const weekend = resolveWeekendDates(now);
    const match = weekend.find(({ iso, dayIdx }) => {
      if (!eventOverlapsDate(ev, iso)) return false;
      if (dayIdx === 5) {
        if (ev.date === iso) {
          return (isValidHhmm(ev.time) && ev.time >= '17:00')
            || endDate > iso
            || (end && end > '17:00');
        }
        return endDate > iso || (end && end > '17:00');
      }
      return true;
    });
    if (!match) return null;
    return {
      date: match.iso,
      time: ev.date === match.iso ? (isValidHhmm(ev.time) ? ev.time : '00:00') : '00:00',
      endDate,
      end
    };
  }
  if (period === 'week') {
    const weekEnd = shiftIsoDate(now.isoDate, 6);
    if (!(ev.date <= weekEnd && endDate >= now.isoDate)) return null;
    const effDate = ev.date < now.isoDate ? now.isoDate : ev.date;
    return {
      date: effDate,
      time: ev.date === effDate ? (isValidHhmm(ev.time) ? ev.time : '00:00') : '00:00',
      endDate,
      end
    };
  }
  if (period === 'upcoming') {
    if (endDate < now.isoDate) return null;
    const effDate = ev.date < now.isoDate ? now.isoDate : ev.date;
    return {
      date: effDate,
      time: ev.date === effDate ? (isValidHhmm(ev.time) ? ev.time : '00:00') : '00:00',
      endDate,
      end
    };
  }
  return null;
}

export function resolveMeetingOccurrence(meeting, period, selectedDate, now) {
  const mDay = Number(meeting?.day);
  const mTime = meeting?.time || '';
  if (period === 'today') {
    return mDay === now.dayIdx ? { date: now.isoDate, time: mTime } : null;
  }
  if (period === 'tonight') {
    const cutoff = now.hhmm > '17:00' ? now.hhmm : '17:00';
    return mDay === now.dayIdx && mTime >= cutoff ? { date: now.isoDate, time: mTime } : null;
  }
  if (period === 'tomorrow') {
    const tomorrowIso = shiftIsoDate(now.isoDate, 1);
    return mDay === dayIndexFromIso(tomorrowIso) ? { date: tomorrowIso, time: mTime } : null;
  }
  if (period === 'date') {
    if (!isValidIsoDate(selectedDate)) return null;
    return mDay === dayIndexFromIso(selectedDate) ? { date: selectedDate, time: mTime } : null;
  }
  if (period === 'weekend') {
    const match = resolveWeekendDates(now).find(({ dayIdx }) => dayIdx === mDay && (dayIdx !== 5 || mTime >= '17:00'));
    return match ? { date: match.iso, time: mTime } : null;
  }
  if (period === 'week' || period === 'upcoming') {
    return { date: resolveNextMeetingDate(meeting, now), time: mTime };
  }
  return null;
}

export function matchesFormat(formats, filter) {
  if (!filter) return true;
  const text = (formats || []).join(' ').toLowerCase();
  if (filter === 'open') return text.includes('open') || text.includes('newcomer') || text.includes('beginner');
  if (filter === 'wheelchair') return text.includes('wheelchair') || text.includes('accessible');
  if (filter === 'online') return text.includes('online') || text.includes('virtual') || text.includes('zoom');
  if (filter === 'spanish') return text.includes('spanish') || text.includes('espanol');
  return true;
}

function sortScheduleItems(items) {
  return items.sort((a, b) => {
    const dCmp = String(a.date || '').localeCompare(String(b.date || ''));
    if (dCmp !== 0) return dCmp;
    const tCmp = String(a.time || '99:99').localeCompare(String(b.time || '99:99'));
    if (tCmp !== 0) return tCmp;
    return String(a.title || '').localeCompare(String(b.title || ''));
  });
}

export function buildFilteredSchedule({
  events = [],
  meetings = [],
  cityShort = 'Omaha',
  timeZone = 'America/Chicago',
  period = 'today',
  selectedDate = '',
  category = 'all',
  formatFilter = '',
  search = '',
  now = null
}) {
  const refNow = now || localNowParts(timeZone);
  const q = String(search || '').trim().toLowerCase();
  const items = [];

  if (category !== 'AA' && category !== 'NA' && !formatFilter) {
    for (const ev of events) {
      const { cat, tag } = classifyEvent(ev);
      if (category !== 'all' && category !== 'outings' && category !== cat) continue;
      const occ = resolveEventOccurrence(ev, period, selectedDate, refNow);
      if (!occ) continue;
      if (q && !`${ev.title} ${ev.place} ${ev.city} ${ev.note} ${ev.social || ''} ${tag}`.toLowerCase().includes(q)) continue;
      const displayTime = ev.date === occ.date ? (ev.time || '') : '';
      const whenLabel = displayTime
        ? `${formatShortDate(occ.date)}, ${formatTime12(displayTime)}`
        : formatShortDate(occ.date);
      items.push({
        id: ev.id,
        type: 'event',
        cat,
        tag,
        isRecovery: cat === 'recovery',
        title: ev.title,
        when: whenLabel,
        place: ev.place,
        address: ev.address,
        city: ev.city || cityShort,
        date: occ.date,
        time: displayTime || occ.time,
        endDate: occ.endDate,
        end: occ.end,
        note: ev.note,
        source: ev.source,
        checked: ev.checked,
        url: ev.url,
        img: ev.img || ''
      });
    }
  }

  if (category === 'all' || category === 'AA' || category === 'NA') {
    for (const m of meetings) {
      if (category === 'AA' && m.kind !== 'AA') continue;
      if (category === 'NA' && m.kind !== 'NA') continue;
      if (String(cityShort).toLowerCase() === 'council bluffs' && m.city !== 'Council Bluffs') continue;
      if (!matchesFormat(m.formats, formatFilter)) continue;
      const occ = resolveMeetingOccurrence(m, period, selectedDate, refNow);
      if (!occ) continue;
      if (q && !`${m.title} ${m.place} ${m.address} ${m.city} ${(m.formats || []).join(' ')} ${m.kind}`.toLowerCase().includes(q)) continue;
      items.push({
        id: m.id,
        type: 'meeting',
        cat: m.kind,
        tag: `${m.kind}${m.formats?.[0] ? ` · ${m.formats[0]}` : ''}`,
        isRecovery: true,
        title: m.title,
        when: `${formatShortDate(occ.date)}, ${formatTime12(m.time)}`,
        place: m.place,
        address: m.address,
        city: m.city,
        date: occ.date,
        time: m.time,
        formats: m.formats || [],
        source: m.source,
        url: m.url
      });
    }
  }

  return sortScheduleItems(items);
}

export function buildHeroHighlights({
  events = [],
  meetings = [],
  cityShort = 'Omaha',
  timeZone = 'America/Chicago',
  now = null
}) {
  const refNow = now || localNowParts(timeZone);
  const todayItems = buildFilteredSchedule({
    events,
    meetings,
    cityShort,
    timeZone,
    period: 'today',
    category: 'all',
    now: refNow
  });

  if (todayItems.length > 0) {
    const ongoingOrLater = todayItems.filter(it => (it.time || '00:00') >= refNow.hhmm || (it.endDate && it.endDate > refNow.isoDate));
    const picks = [...ongoingOrLater];
    if (picks.length < 3) {
      const seen = new Set(picks.map(p => p.id));
      for (const it of todayItems) {
        if (picks.length >= 3) break;
        if (!seen.has(it.id)) {
          seen.add(it.id);
          picks.push(it);
        }
      }
    }
    return { mode: 'today', items: picks.slice(0, 3) };
  }

  const upcomingItems = buildFilteredSchedule({
    events,
    meetings,
    cityShort,
    timeZone,
    period: 'upcoming',
    category: 'all',
    now: refNow
  }).filter(it => it.date > refNow.isoDate);

  return { mode: 'upcoming', items: upcomingItems.slice(0, 3) };
}

export function buildHomePreview({
  events = [],
  meetings = [],
  cityShort = 'Omaha',
  timeZone = 'America/Chicago',
  now = null
}) {
  const refNow = now || localNowParts(timeZone);
  const todayItems = buildFilteredSchedule({
    events,
    meetings,
    cityShort,
    timeZone,
    period: 'today',
    category: 'all',
    now: refNow
  }).filter(it => (it.time || '00:00') >= refNow.hhmm || (it.endDate && it.endDate > refNow.isoDate));

  const upcomingItems = buildFilteredSchedule({
    events,
    meetings,
    cityShort,
    timeZone,
    period: 'upcoming',
    category: 'all',
    now: refNow
  });

  const combined = [];
  const seen = new Set();
  for (const it of [...todayItems, ...upcomingItems]) {
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    combined.push(it);
  }
  return sortScheduleItems(combined).slice(0, 3);
}

const US_VTIMEZONES = {
  'America/New_York': [
    'BEGIN:VTIMEZONE',
    'TZID:America/New_York',
    'BEGIN:DAYLIGHT',
    'TZOFFSETFROM:-0500',
    'TZOFFSETTO:-0400',
    'TZNAME:EDT',
    'DTSTART:19700308T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:-0400',
    'TZOFFSETTO:-0500',
    'TZNAME:EST',
    'DTSTART:19701101T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
    'END:STANDARD',
    'END:VTIMEZONE'
  ],
  'America/Chicago': [
    'BEGIN:VTIMEZONE',
    'TZID:America/Chicago',
    'BEGIN:DAYLIGHT',
    'TZOFFSETFROM:-0600',
    'TZOFFSETTO:-0500',
    'TZNAME:CDT',
    'DTSTART:19700308T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:-0500',
    'TZOFFSETTO:-0600',
    'TZNAME:CST',
    'DTSTART:19701101T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
    'END:STANDARD',
    'END:VTIMEZONE'
  ],
  'America/Denver': [
    'BEGIN:VTIMEZONE',
    'TZID:America/Denver',
    'BEGIN:DAYLIGHT',
    'TZOFFSETFROM:-0700',
    'TZOFFSETTO:-0600',
    'TZNAME:MDT',
    'DTSTART:19700308T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:-0600',
    'TZOFFSETTO:-0700',
    'TZNAME:MST',
    'DTSTART:19701101T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
    'END:STANDARD',
    'END:VTIMEZONE'
  ],
  'America/Los_Angeles': [
    'BEGIN:VTIMEZONE',
    'TZID:America/Los_Angeles',
    'BEGIN:DAYLIGHT',
    'TZOFFSETFROM:-0800',
    'TZOFFSETTO:-0700',
    'TZNAME:PDT',
    'DTSTART:19700308T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:-0700',
    'TZOFFSETTO:-0800',
    'TZNAME:PST',
    'DTSTART:19701101T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
    'END:STANDARD',
    'END:VTIMEZONE'
  ],
  'America/Anchorage': [
    'BEGIN:VTIMEZONE',
    'TZID:America/Anchorage',
    'BEGIN:DAYLIGHT',
    'TZOFFSETFROM:-0900',
    'TZOFFSETTO:-0800',
    'TZNAME:AKDT',
    'DTSTART:19700308T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:-0800',
    'TZOFFSETTO:-0900',
    'TZNAME:AKST',
    'DTSTART:19701101T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
    'END:STANDARD',
    'END:VTIMEZONE'
  ],
  'America/Phoenix': [
    'BEGIN:VTIMEZONE',
    'TZID:America/Phoenix',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:-0700',
    'TZOFFSETTO:-0700',
    'TZNAME:MST',
    'DTSTART:19700101T000000',
    'END:STANDARD',
    'END:VTIMEZONE'
  ],
  'Pacific/Honolulu': [
    'BEGIN:VTIMEZONE',
    'TZID:Pacific/Honolulu',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:-1000',
    'TZOFFSETTO:-1000',
    'TZNAME:HST',
    'DTSTART:19700101T000000',
    'END:STANDARD',
    'END:VTIMEZONE'
  ]
};

function escapeIcsText(str) {
  return String(str ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function stableHashHex(input) {
  let h = 0x811c9dc5;
  const s = String(input || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function formatIcsStampUtc(d) {
  const pad = n => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

function toIcsLocalDateTime(isoDate, hhmm) {
  return `${isoDate.replace(/-/g, '')}T${hhmm.replace(':', '')}00`;
}

function addMinutesToLocalDateTime(isoDate, hhmm, addMins) {
  const [h, m] = hhmm.split(':').map(Number);
  const totalMins = h * 60 + m + addMins;
  const dayOffset = Math.floor(totalMins / 1440);
  const remMins = ((totalMins % 1440) + 1440) % 1440;
  const endH = String(Math.floor(remMins / 60)).padStart(2, '0');
  const endM = String(remMins % 60).padStart(2, '0');
  const nextDate = dayOffset === 0 ? isoDate : shiftIsoDate(isoDate, dayOffset);
  return { isoDate: nextDate, hhmm: `${endH}:${endM}` };
}

export function buildIcsContent({
  id = '',
  title = '',
  venue = '',
  isoDate = '',
  timeStr = '',
  endDate = '',
  endTime = '',
  timeZone = 'America/Chicago',
  discreet = false,
  nowDate = new Date()
}) {
  if (!isValidIsoDate(isoDate) || !isValidHhmm(timeStr)) return null;

  const hasValidEnd = isValidIsoDate(endDate) && isValidHhmm(endTime)
    && (endDate > isoDate || (endDate === isoDate && endTime > timeStr));
  const resolvedEnd = hasValidEnd
    ? { isoDate: endDate, hhmm: endTime }
    : addMinutesToLocalDateTime(isoDate, timeStr, 60);

  const tzBlock = US_VTIMEZONES[timeZone] || null;
  const startLine = tzBlock
    ? `DTSTART;TZID=${timeZone}:${toIcsLocalDateTime(isoDate, timeStr)}`
    : `DTSTART:${toIcsLocalDateTime(isoDate, timeStr)}`;
  const endLine = tzBlock
    ? `DTEND;TZID=${timeZone}:${toIcsLocalDateTime(resolvedEnd.isoDate, resolvedEnd.hhmm)}`
    : `DTEND:${toIcsLocalDateTime(resolvedEnd.isoDate, resolvedEnd.hhmm)}`;

  const uid = `${stableHashHex(`${id || title}|${isoDate}|${timeStr}`)}@local.calendar`;
  const dtstamp = formatIcsStampUtc(nowDate instanceof Date ? nowDate : new Date(nowDate));

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Personal Calendar//EN',
    'CALSCALE:GREGORIAN'
  ];
  if (tzBlock) lines.push(...tzBlock);

  lines.push(
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtstamp}`,
    startLine,
    endLine,
    `SUMMARY:${escapeIcsText(discreet ? 'Personal plan' : (title || 'Personal plan'))}`
  );
  if (!discreet && String(venue || '').trim()) {
    lines.push(`LOCATION:${escapeIcsText(String(venue).trim())}`);
  }
  lines.push(
    `DESCRIPTION:${escapeIcsText(
      discreet
        ? 'One-time reminder saved on your device. This file does not update automatically.'
        : 'One-time reminder saved on your device. This file does not update automatically. Confirm details with the organizer.'
    )}`,
    'END:VEVENT',
    'END:VCALENDAR'
  );
  return lines.join('\r\n');
}

function getZoneParts(utcDate, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  });
  const map = Object.fromEntries(fmt.formatToParts(utcDate).map(p => [p.type, p.value]));
  const rawHour = Number(map.hour);
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: Number(map.minute),
    second: Number(map.second)
  };
}

// Convert a wall-clock date/time in sourceZone to an exact UTC Date,
// completely independent of the browser/process local time zone.
export function zonedWallTimeToUtc(isoDate, hhmm, sourceZone = 'America/Chicago') {
  if (!isValidIsoDate(isoDate) || !isValidHhmm(hhmm)) return null;
  try {
    const [year, month, day] = isoDate.split('-').map(Number);
    const [hour, minute] = hhmm.split(':').map(Number);
    const targetWallMs = Date.UTC(year, month - 1, day, hour, minute, 0);
    let guessMs = targetWallMs;
    for (let i = 0; i < 3; i++) {
      const p = getZoneParts(new Date(guessMs), sourceZone || 'America/Chicago');
      const renderedWallMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
      const diff = targetWallMs - renderedWallMs;
      guessMs += diff;
      if (diff === 0) break;
    }
    const result = new Date(guessMs);
    return Number.isNaN(result.getTime()) ? null : result;
  } catch {
    return null;
  }
}

export function formatTravelTime({
  isoDate,
  hhmm,
  sourceZone = 'America/Chicago',
  targetZone,
  targetCity = ''
}) {
  if (!targetZone) return '';
  const instant = zonedWallTimeToUtc(isoDate, hhmm, sourceZone);
  if (!instant) return '';
  try {
    const destParts = getZoneParts(instant, targetZone);
    const destIso = `${String(destParts.year).padStart(4, '0')}-${String(destParts.month).padStart(2, '0')}-${String(destParts.day).padStart(2, '0')}`;
    const timeLabel = new Intl.DateTimeFormat('en-US', {
      timeZone: targetZone,
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short'
    }).format(instant);
    const prefix = targetCity ? `${targetCity}: ` : '';
    if (destIso !== isoDate) {
      return `${prefix}${formatShortDate(destIso)}, ${timeLabel}`;
    }
    return `${prefix}${timeLabel}`;
  } catch {
    return '';
  }
}


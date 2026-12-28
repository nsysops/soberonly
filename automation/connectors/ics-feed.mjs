// RFC 5545 .ics calendar feed connector.
// Parses standard VEVENT blocks cleanly without external dependencies.
import { normalizeAndFilterEvents } from './sober-events.mjs';

function unescapeIcsValue(value) {
  return String(value || '')
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseIcsDateTime(rawValue, params = '') {
  const val = String(rawValue || '').trim();
  if (!val) return { date: '', time: '' };

  // All-day date: YYYYMMDD or VALUE=DATE
  const dateOnlyMatch = val.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dateOnlyMatch || /VALUE=DATE/i.test(params)) {
    const m = val.match(/^(\d{4})(\d{2})(\d{2})/);
    if (!m) return { date: '', time: '' };
    return { date: `${m[1]}-${m[2]}-${m[3]}`, time: '' };
  }

  // Date-time: YYYYMMDDTHHMMSS(Z)?
  const dtMatch = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i);
  if (!dtMatch) return { date: '', time: '' };

  const [, y, mo, d, hh, mm, ss = '00', isUtc] = dtMatch;
  if (isUtc) {
    const tzMatch = params.match(/TZID=([^;:]+)/i);
    const targetTz = tzMatch ? tzMatch[1] : 'America/Chicago';
    const utcDate = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(hh), Number(mm), Number(ss)));
    try {
      const fmt = new Intl.DateTimeFormat('en-CA', {
        timeZone: targetTz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
      });
      const parts = Object.fromEntries(fmt.formatToParts(utcDate).map(p => [p.type, p.value]));
      const normH = parts.hour === '24' ? '00' : parts.hour;
      return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${normH}:${parts.minute}` };
    } catch {
      return { date: `${y}-${mo}-${d}`, time: `${hh}:${mm}` };
    }
  }

  return { date: `${y}-${mo}-${d}`, time: `${hh}:${mm}` };
}

export function parseIcsEvents(icsText, { defaultCity = 'Omaha' } = {}) {
  if (!icsText || typeof icsText !== 'string') return [];

  // Unfold RFC 5545 folded continuation lines
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const blocks = unfolded.split(/BEGIN:VEVENT\r?\n/i).slice(1);
  const events = [];

  for (const block of blocks) {
    const endIdx = block.search(/\r?\nEND:VEVENT/i);
    const body = endIdx >= 0 ? block.slice(0, endIdx) : block;
    const lines = body.split(/\r?\n/);

    const fields = {};
    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx <= 0) continue;
      const lhs = line.slice(0, colonIdx);
      const rawVal = line.slice(colonIdx + 1);
      const semiIdx = lhs.indexOf(';');
      const key = (semiIdx >= 0 ? lhs.slice(0, semiIdx) : lhs).toUpperCase();
      const params = semiIdx >= 0 ? lhs.slice(semiIdx + 1) : '';
      fields[key] = { value: rawVal, params };
    }

    const title = unescapeIcsValue(fields.SUMMARY?.value);
    if (!title) continue;

    const start = parseIcsDateTime(fields.DTSTART?.value, fields.DTSTART?.params);
    if (!start.date) continue;

    const end = parseIcsDateTime(fields.DTEND?.value, fields.DTEND?.params);
    const location = unescapeIcsValue(fields.LOCATION?.value);
    const description = unescapeIcsValue(fields.DESCRIPTION?.value);
    const urlVal = unescapeIcsValue(fields.URL?.value);

    const locParts = location.split(',').map(s => s.trim()).filter(Boolean);
    const place = locParts[0] || '';
    const address = locParts.slice(1).join(', ');

    events.push({
      id: unescapeIcsValue(fields.UID?.value) || undefined,
      title,
      date: start.date,
      time: start.time,
      endDate: end.date || start.date,
      end: end.time || '',
      place,
      address,
      city: defaultCity,
      note: description.slice(0, 360),
      url: urlVal.startsWith('https://') ? urlVal : ''
    });
  }

  return events;
}

export async function fetchIcsFeed(
  url,
  { citySlug = 'omaha-ne', sourceLabel = 'ICS Feed', defaultCity = 'Omaha', aiApiKey, fetchImpl = fetch } = {}
) {
  const resp = await fetchImpl(url, {
    headers: { Accept: 'text/calendar, text/plain;q=0.9, */*;q=0.5' },
    signal: AbortSignal.timeout(10000)
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const text = await resp.text();
  const parsed = parseIcsEvents(text, { defaultCity });
  return normalizeAndFilterEvents(parsed, { citySlug, sourceLabel, aiApiKey });
}

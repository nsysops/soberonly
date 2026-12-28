// WordPress Tribe Events API v1 connector (/wp-json/tribe/events/v1/events).
// Used by verified Omaha civic, nature, and fellowship sites without HTML scraping.
import { normalizeAndFilterEvents } from './sober-events.mjs';

const CLOSURE_RE = /(\bclosed\b|holiday closure|no programs)/i;
const KIDS_ONLY_RE = /\b(baby|babies|toddler|toddlers|preschool|storytime|kids?\s+camp|winter break camp|summer camp|ages?\s+[0-9]\s*-\s*[0-9])\b/i;

function decodeHtml(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#8211;|&#8212;|&ndash;|&mdash;/g, ', ')
    .replace(/&#8217;|&rsquo;/g, "'")
    .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripNonAsciiEmoji(str) {
  return String(str || '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseTribeDateTime(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?/);
  if (!m) return { date: '', time: '' };
  return { date: m[1], time: m[2] || '' };
}

function maxIsoDate(daysAhead, refNow = new Date()) {
  if (!daysAhead || daysAhead <= 0) return '';
  const ms = refNow.getTime() + daysAhead * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function normalizeWpTribeEvents(
  payload,
  {
    defaultCity = 'Omaha',
    sourceLabel = 'Community Calendar',
    defaultKind = 'City',
    maxDaysAhead = 30,
    adultOnly = false,
    refNow = new Date()
  } = {}
) {
  const list = Array.isArray(payload) ? payload : (Array.isArray(payload?.events) ? payload.events : []);
  const cutoffIso = maxIsoDate(maxDaysAhead, refNow);
  const out = [];

  for (const ev of list) {
    if (!ev || typeof ev !== 'object') continue;
    const title = decodeHtml(ev.title);
    if (!title || CLOSURE_RE.test(title)) continue;

    const description = decodeHtml(ev.description || ev.excerpt || '');
    if (adultOnly && KIDS_ONLY_RE.test(`${title} ${description}`)) continue;

    const start = parseTribeDateTime(ev.start_date || ev.startDate);
    if (!start.date) continue;
    if (cutoffIso && start.date > cutoffIso) continue;

    const end = parseTribeDateTime(ev.end_date || ev.endDate);
    const venueObj = ev.venue && typeof ev.venue === 'object' ? ev.venue : null;
    const place = stripNonAsciiEmoji(decodeHtml(venueObj?.venue || (typeof ev.venue === 'string' ? ev.venue : '')));
    const address = decodeHtml(venueObj?.address || '');
    const city = decodeHtml(venueObj?.city || defaultCity) || defaultCity;
    const rawUrl = String(ev.url || '').trim();

    out.push({
      title,
      kind: defaultKind,
      date: start.date,
      time: start.time,
      endDate: end.date || start.date,
      end: end.time || '',
      place,
      address,
      city,
      note: description.slice(0, 360),
      source: sourceLabel,
      url: rawUrl.startsWith('https://') ? rawUrl : ''
    });
  }

  return out;
}

export async function fetchWpTribeFeed(
  url,
  {
    citySlug = 'omaha-ne',
    sourceLabel = 'Community Calendar',
    defaultCity = 'Omaha',
    defaultKind = 'City',
    maxDaysAhead = 30,
    adultOnly = true,
    aiApiKey,
    fetchImpl = fetch
  } = {}
) {
  const resp = await fetchImpl(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'Mozilla/5.0 (compatible; SoberOnlyBot/1.0; +https://soberonly.com/)'
    },
    signal: AbortSignal.timeout(10000)
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const payload = await resp.json();
  const parsed = normalizeWpTribeEvents(payload, {
    defaultCity,
    sourceLabel,
    defaultKind,
    maxDaysAhead,
    adultOnly
  });
  return normalizeAndFilterEvents(parsed, { citySlug, sourceLabel, aiApiKey });
}

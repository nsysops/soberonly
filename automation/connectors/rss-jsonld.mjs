// Structured RSS/Atom and Schema.org JSON-LD event connector.
// Extracts credible civic, library, parks, and museum calendars without fragile HTML scraping.
import { normalizeAndFilterEvents } from './sober-events.mjs';

function decodeEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function readTag(block, tagNames) {
  for (const tag of tagNames) {
    const escaped = tag.replace(/:/g, '\\:');
    const rx = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
    const match = block.match(rx);
    if (match) return decodeEntities(match[1]);
  }
  return '';
}

function parseDateTimeHint(raw) {
  const s = String(raw || '').trim();
  if (!s) return { date: '', time: '' };

  const isoMatch = s.match(/(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/);
  if (isoMatch) {
    return { date: isoMatch[1], time: isoMatch[2] || '' };
  }

  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const iso = parsed.toISOString();
    return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
  }
  return { date: '', time: '' };
}

const KIDS_TITLE_RE = /\b(baby|babies|toddler|toddlers|preschool|storytime)\b/i;
const ADULT_AUDIENCE_RE = /(adult|all ages|general|families|teens? and adults)/i;
const KIDS_ONLY_AUDIENCE_RE = /(babies|toddlers|preschool|children|kids|birth)/i;

function readAllCategories(block, domain) {
  const out = [];
  const rx = new RegExp(`<category[^>]*domain=["']${domain}["'][^>]*>([\\s\\S]*?)<\\/category>`, 'gi');
  let m;
  while ((m = rx.exec(block)) !== null) {
    const val = decodeEntities(m[1]);
    if (val) out.push(val);
  }
  return out;
}

function maxIsoDate(daysAhead, refNow = new Date()) {
  if (!daysAhead || daysAhead <= 0) return '';
  return new Date(refNow.getTime() + daysAhead * 86400000).toISOString().slice(0, 10);
}

export function parseRssFeed(
  xmlText,
  { defaultCity = 'Omaha', maxDaysAhead = 30, adultOnly = false, refNow = new Date() } = {}
) {
  if (!xmlText || typeof xmlText !== 'string') return [];

  const isAtom = /<entry[\s>]/i.test(xmlText) && !/<item[\s>]/i.test(xmlText);
  const blockRx = isAtom
    ? /<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi
    : /<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi;
  const cutoffIso = maxIsoDate(maxDaysAhead, refNow);

  const events = [];
  let match;
  while ((match = blockRx.exec(xmlText)) !== null) {
    const block = match[1];
    const isCancelled = readTag(block, ['bc:is_cancelled']).toLowerCase() === 'true';
    if (isCancelled) continue;

    const title = readTag(block, ['title']);
    if (!title) continue;

    if (adultOnly) {
      const audiences = readAllCategories(block, 'Audience');
      if (audiences.length > 0) {
        const hasAdult = audiences.some(a => ADULT_AUDIENCE_RE.test(a));
        const onlyKids = audiences.every(a => KIDS_ONLY_AUDIENCE_RE.test(a));
        if (!hasAdult || onlyKids) continue;
      }
      if (KIDS_TITLE_RE.test(title)) continue;
    }

    let link = readTag(block, ['link', 'guid']);
    if (!link) {
      const atomLink = block.match(/<link[^>]+href=["']([^"']+)["']/i);
      if (atomLink) link = decodeEntities(atomLink[1]);
    }

    const description = readTag(block, ['description', 'summary', 'content:encoded', 'content']);
    // Prefer BiblioCommons local start/end times to keep Omaha Central wall time accurate.
    const startRaw = readTag(block, ['bc:start_date_local', 'ev:startdate', 'bc:start_date', 'dc:date', 'published', 'pubDate']);
    const endRaw = readTag(block, ['bc:end_date_local', 'ev:enddate', 'bc:end_date']);
    const bcLocationBlock = block.match(/<bc:location(?:\s[^>]*)?>([\s\S]*?)<\/bc:location>/i)?.[1] || '';
    const place = readTag(block, ['ev:location', 'location']) || readTag(bcLocationBlock, ['bc:name']) || readTag(block, ['bc:location']);

    let start = parseDateTimeHint(startRaw);
    if (!start.date) {
      start = parseDateTimeHint(description);
    }
    if (cutoffIso && start.date && start.date > cutoffIso) continue;
    const end = parseDateTimeHint(endRaw);

    events.push({
      title,
      date: start.date,
      time: start.time,
      endDate: end.date || start.date,
      end: end.time || '',
      place,
      city: defaultCity,
      note: description.slice(0, 360),
      url: link.startsWith('https://') ? link : ''
    });
  }

  return events;
}

function isEventType(node) {
  const t = node?.['@type'];
  if (!t) return false;
  if (typeof t === 'string') return t === 'Event' || t.endsWith('Event');
  if (Array.isArray(t)) return t.some(x => typeof x === 'string' && (x === 'Event' || x.endsWith('Event')));
  return false;
}

function collectEventNodes(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) collectEventNodes(item, out);
    return out;
  }
  if (isEventType(node)) {
    out.push(node);
  }
  if (Array.isArray(node['@graph'])) {
    collectEventNodes(node['@graph'], out);
  }
  return out;
}

function formatAddress(addr) {
  if (!addr) return '';
  if (typeof addr === 'string') return addr.trim();
  if (typeof addr === 'object') {
    return [addr.streetAddress, addr.addressLocality, addr.addressRegion].filter(Boolean).join(', ');
  }
  return '';
}

export function extractJsonLdEvents(htmlText, { defaultCity = 'Omaha' } = {}) {
  if (!htmlText || typeof htmlText !== 'string') return [];

  const scriptRx = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  const events = [];
  let match;

  while ((match = scriptRx.exec(htmlText)) !== null) {
    const rawJson = match[1].trim();
    if (!rawJson) continue;
    let parsed;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      continue;
    }
    const nodes = collectEventNodes(parsed);
    for (const node of nodes) {
      const title = decodeEntities(node.name);
      if (!title) continue;
      const start = parseDateTimeHint(node.startDate);
      const end = parseDateTimeHint(node.endDate);
      const loc = Array.isArray(node.location) ? node.location[0] : node.location;
      const place = typeof loc === 'string' ? decodeEntities(loc) : decodeEntities(loc?.name || '');
      const address = formatAddress(loc?.address);
      const city = typeof loc?.address === 'object' && loc?.address?.addressLocality
        ? String(loc.address.addressLocality).trim()
        : defaultCity;
      const rawUrl = typeof node.url === 'string' ? node.url.trim() : '';

      events.push({
        title,
        date: start.date,
        time: start.time,
        endDate: end.date || start.date,
        end: end.time || '',
        place,
        address,
        city,
        note: decodeEntities(node.description).slice(0, 360),
        url: rawUrl.startsWith('https://') ? rawUrl : ''
      });
    }
  }

  return events;
}

export async function fetchRssOrJsonLdFeed(
  url,
  {
    citySlug = 'omaha-ne',
    sourceLabel = 'Civic Feed',
    defaultCity = 'Omaha',
    maxDaysAhead = 30,
    adultOnly = false,
    aiApiKey,
    fetchImpl = fetch
  } = {}
) {
  const resp = await fetchImpl(url, {
    headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/html;q=0.9, */*;q=0.5' },
    signal: AbortSignal.timeout(10000)
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const contentType = String(resp.headers?.get?.('content-type') || '').toLowerCase();
  const body = await resp.text();
  const looksLikeXml = contentType.includes('xml') || /^\s*<\?xml|<rss[\s>]|<feed[\s>]/i.test(body);
  const parsed = looksLikeXml
    ? parseRssFeed(body, { defaultCity, maxDaysAhead, adultOnly })
    : extractJsonLdEvents(body, { defaultCity });
  return normalizeAndFilterEvents(parsed, { citySlug, sourceLabel, aiApiKey });
}

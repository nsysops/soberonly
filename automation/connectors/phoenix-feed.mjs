// The Phoenix sober active community event connector.
// Accepts JSON arrays, { events: [...] } objects, or HTML with Schema.org JSON-LD.
import { normalizeAndFilterEvents } from './sober-events.mjs';
import { extractJsonLdEvents } from './rss-jsonld.mjs';

function mapPhoenixItem(row, { defaultCity = 'Omaha', sourceLabel = 'The Phoenix' } = {}) {
  const startRaw = String(row.startDate || row.start_date || row.date || '').trim();
  const isoMatch = startRaw.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/);
  const date = isoMatch ? isoMatch[1] : (row.date || '');
  const time = isoMatch && isoMatch[2] ? isoMatch[2] : (row.time || '');

  const endRaw = String(row.endDate || row.end_date || row.end || '').trim();
  const endMatch = endRaw.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/);
  const endDate = endMatch ? endMatch[1] : date;
  const end = endMatch && endMatch[2] ? endMatch[2] : (row.end || '');

  const rawUrl = String(row.url || row.event_url || row.link || '').trim();

  return {
    title: String(row.title || row.name || '').trim(),
    kind: 'Social',
    social: 'Sober social',
    date,
    time,
    endDate,
    end,
    place: String(row.place || row.venue || row.location?.name || 'The Phoenix').trim(),
    address: String(row.address || row.location?.address || '').trim(),
    city: String(row.city || defaultCity).trim(),
    note: String(row.note || row.description || 'Free sober active community event.').trim().slice(0, 360),
    source: sourceLabel,
    url: rawUrl.startsWith('https://') ? rawUrl : ''
  };
}

export function normalizePhoenixPayload(payload, { defaultCity = 'Omaha', sourceLabel = 'The Phoenix' } = {}) {
  if (!payload) return [];
  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        return normalizePhoenixPayload(JSON.parse(trimmed), { defaultCity, sourceLabel });
      } catch {
        // Fall through to HTML JSON-LD parsing
      }
    }
    return extractJsonLdEvents(payload, { defaultCity }).map(ev => ({
      ...ev,
      kind: 'Social',
      social: 'Sober social',
      source: sourceLabel
    }));
  }

  const list = Array.isArray(payload) ? payload : (Array.isArray(payload.events) ? payload.events : []);
  return list
    .map(item => mapPhoenixItem(item, { defaultCity, sourceLabel }))
    .filter(item => Boolean(item.title));
}

export async function fetchPhoenixEvents(
  url,
  { citySlug = 'omaha-ne', sourceLabel = 'The Phoenix', defaultCity = 'Omaha', aiApiKey, fetchImpl = fetch } = {}
) {
  const resp = await fetchImpl(url, {
    headers: { Accept: 'application/json, text/html;q=0.9, */*;q=0.5' },
    signal: AbortSignal.timeout(10000)
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const body = await resp.text();
  const parsed = normalizePhoenixPayload(body, { defaultCity, sourceLabel });
  return normalizeAndFilterEvents(parsed, { citySlug, sourceLabel, aiApiKey });
}

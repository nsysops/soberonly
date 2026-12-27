// Nationwide NA BMLT (Basic Meeting List Toolbox) JSON connector.
// Works out of the box across U.S. Narcotics Anonymous regions.

export function normalizeBmltMeetings(rawArray, { citySlug, sourceLabel = 'NA Region' }) {
  if (!Array.isArray(rawArray)) return [];
  return rawArray
    .filter(row => row && row.meeting_name && row.weekday_tinyint && row.start_time)
    .map(row => {
      // BMLT weekday_tinyint: 1 = Sunday ... 7 = Saturday -> 0..6
      const dayIdx = Math.max(0, Math.min(6, Number(row.weekday_tinyint) - 1));
      const formats = String(row.formats || '')
        .split(',')
        .map(x => x.trim())
        .filter(Boolean);
      return {
        city_slug: citySlug,
        kind: 'NA',
        title: String(row.meeting_name).trim(),
        day_of_week: dayIdx,
        event_date: null,
        start_time: String(row.start_time).slice(0, 5),
        end_time: null,
        place: String(row.location_text || '').trim(),
        address: String(row.location_street || '').trim(),
        city_label: String(row.location_municipality || '').trim(),
        formats,
        notes: String(row.comments || '').trim(),
        official_url: row.virtual_meeting_link?.startsWith('https://') ? row.virtual_meeting_link : null,
        source_label: sourceLabel
      };
    });
}

export async function fetchNaBmlt(endpointUrl, opts) {
  const res = await fetch(endpointUrl, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`NA BMLT HTTP ${res.status} from ${endpointUrl}`);
  const data = await res.json();
  return normalizeBmltMeetings(data, opts);
}

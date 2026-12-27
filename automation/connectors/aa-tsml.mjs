// Nationwide AA TSML (12 Step Meeting List / Meeting Guide) JSON connector.
// Works out of the box for Omaha AA and hundreds of U.S. intergroups.

const TYPE_MAP = {
  O: 'Open',
  C: 'Closed',
  D: 'Discussion',
  B: 'Big Book',
  '12x12': 'Step Study',
  SP: 'Speaker',
  W: 'Women',
  M: 'Men',
  Y: 'Young People',
  S: 'Spanish',
  BE: 'Newcomer',
  X: 'Wheelchair access',
  ONL: 'Online option'
};

export function normalizeTsmlMeetings(rawArray, { citySlug, sourceLabel = 'AA Intergroup' }) {
  if (!Array.isArray(rawArray)) return [];
  return rawArray
    .filter(row => row && row.name && row.day !== undefined && row.time)
    .map(row => {
      const formats = Array.isArray(row.types)
        ? row.types.map(t => TYPE_MAP[t] || t).filter(Boolean)
        : [];
      return {
        city_slug: citySlug,
        kind: 'AA',
        title: String(row.name).trim(),
        day_of_week: Number(row.day),
        event_date: null,
        start_time: String(row.time).slice(0, 5),
        end_time: row.end_time ? String(row.end_time).slice(0, 5) : null,
        place: String(row.location || '').trim(),
        address: String(row.address || row.formatted_address || '').trim(),
        city_label: String(row.city || '').trim(),
        formats,
        notes: String(row.notes || '').trim(),
        official_url: row.url && String(row.url).startsWith('https://') ? row.url : null,
        source_label: sourceLabel
      };
    });
}

export async function fetchAaTsml(endpointUrl, opts) {
  const res = await fetch(endpointUrl, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`AA TSML HTTP ${res.status} from ${endpointUrl}`);
  const data = await res.json();
  return normalizeTsmlMeetings(data, opts);
}

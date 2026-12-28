// On-device US place resolution and honest service-area matching.
// Uses the 2025 US Census Places Gazetteer (32,350 places) loaded lazily on demand.
// Neither keystrokes nor coordinates are sent off the device.

export const US_STATES = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY AS GU MP PR VI'.split(' ');

const CENTRAL_TZ = 'America/Chicago';

export const LIVE_MARKETS = Object.freeze([
  Object.freeze({
    id: 'omaha-ne',
    name: 'Omaha',
    state: 'NE',
    label: 'Omaha, NE',
    zone: CENTRAL_TZ,
    lat: 41.26,
    lon: -95.94,
    live: true
  })
]);

const KNOWN_PLACES = [
  ['Omaha', 'NE', 41.26, -95.94],
  ['Council Bluffs', 'IA', 41.26, -95.86],
  ['Bellevue', 'NE', 41.14, -95.89],
  ['Papillion', 'NE', 41.15, -96.04],
  ['Ralston', 'NE', 41.2, -96.04],
  ['La Vista', 'NE', 41.18, -96.03],
  ['Gretna', 'NE', 41.14, -96.24],
  ['Blair', 'NE', 41.54, -96.14],
  ['Fremont', 'NE', 41.43, -96.5],
  ['Bennington', 'NE', 41.36, -96.16],
  ['Ashland', 'NE', 41.04, -96.37]
].map(([name, state, lat, lon]) => ({ name, state, lat, lon, market: 'omaha-ne', zone: CENTRAL_TZ }));

for (const [name, state, lat, lon, zone = CENTRAL_TZ] of [
  ['Lincoln', 'NE', 40.81, -96.7],
  ['Des Moines', 'IA', 41.59, -93.62],
  ['Kansas City', 'MO', 39.1, -94.58],
  ['Chicago', 'IL', 41.88, -87.63],
  ['Minneapolis', 'MN', 44.98, -93.27],
  ['Denver', 'CO', 39.74, -104.99, 'America/Denver'],
  ['New York', 'NY', 40.71, -74.01, 'America/New_York'],
  ['Phoenix', 'AZ', 33.45, -112.07, 'America/Phoenix'],
  ['Los Angeles', 'CA', 34.05, -118.24, 'America/Los_Angeles'],
  ['Austin', 'TX', 30.27, -97.74],
  ['Nashville', 'TN', 36.16, -86.78],
  ['Seattle', 'WA', 47.61, -122.33, 'America/Los_Angeles'],
  ['Atlanta', 'GA', 33.75, -84.39, 'America/New_York'],
  ['Dallas', 'TX', 32.78, -96.8],
  ['Tulsa', 'OK', 36.15, -95.99]
]) {
  KNOWN_PLACES.push({ name, state, lat, lon, zone });
}

const normalize = s => typeof s === 'string' ? s.normalize('NFC').trim().replace(/\s+/gu, ' ') : '';
const keyOf = (name, state) => `${state}|${name.toLowerCase()}`;
const isPoint = p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;

export function miles(a, b) {
  if (!isPoint(a) || !isPoint(b)) return Infinity;
  const rad = Math.PI / 180;
  const sine = x => Math.sin(x * rad / 2) ** 2;
  return 7917.6 * Math.asin(Math.sqrt(Math.min(1, sine(b.lat - a.lat) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * sine(b.lon - a.lon))));
}

function closest(origin, items, maxMiles) {
  return items
    .map(place => ({ place, distance: miles(origin, place) }))
    .filter(x => x.distance <= maxMiles)
    .sort((a, b) => a.distance - b.distance)[0] || null;
}

let index = null;
let loadingPromise = null;

export function installUsPlaces(rows) {
  if (!Array.isArray(rows) || rows.length !== 32350) throw new Error('Incomplete place directory');
  const lookup = new Map();
  const points = [];
  const byState = new Map();
  const ids = new Set();
  for (const [id, name, state, lat, lon] of rows) {
    if (!/^\d{7}$/.test(id) || ids.has(id) || !US_STATES.includes(state) || !name || !isPoint({ lat, lon })) {
      throw new Error('Unexpected place entry');
    }
    ids.add(id);
    const key = keyOf(name, state);
    const place = { id, name, state, lat, lon };
    lookup.set(key, lookup.has(key) ? null : place);
    if (!byState.has(state)) byState.set(state, []);
    byState.get(state).push(place);
    points.push(place);
  }
  index = { lookup, points, byState };
}

export async function loadUsPlaces() {
  if (index) return true;
  if (typeof fetch !== 'function') return false;
  if (!loadingPromise) {
    loadingPromise = fetch('./data/us-places.json', { credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(async res => {
        if (!res.ok) throw new Error('Places fetch failed');
        installUsPlaces(await res.json());
        return true;
      })
      .catch(() => {
        loadingPromise = null;
        return false;
      });
  }
  return loadingPromise;
}

export function isPlacesLoaded() {
  return Boolean(index);
}

export function placeFor(city, region) {
  let name = normalize(city);
  const state = normalize(region).toUpperCase();
  if (!US_STATES.includes(state) || name.length > 74 || !name) return null;
  if (!index?.lookup.get(keyOf(name, state)) && !/^\p{L}[\p{L}\p{M} .’'-]*$/u.test(name)) return null;
  if (state === 'CA' && ['la', 'l.a.', 'l.a'].includes(name.toLowerCase())) name = 'Los Angeles';
  if (state === 'NY' && ['nyc', 'new york city'].includes(name.toLowerCase())) name = 'New York';
  const found = KNOWN_PLACES.find(p => p.state === state && p.name.toLowerCase() === name.toLowerCase());
  const census = index?.lookup.get(keyOf(name, state));
  if (found) return { ...found, ...(census ? { id: census.id } : {}) };
  if (census) return { ...census };
  return { name, state };
}

export function suggestFromCoords({ latitude: lat, longitude: lon, accuracy } = {}) {
  if (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 5000) return null;
  const base = closest({ lat, lon }, KNOWN_PLACES, 15);
  const match = base && base.distance <= 1
    ? base
    : (closest({ lat, lon }, index?.points || [], 15) || base);
  const pick = match?.place;
  return pick ? { name: pick.name, state: pick.state } : null;
}

export function resolveCityContext(inputPlace, registry = LIVE_MARKETS) {
  const place = inputPlace?.confirmed === true ? placeFor(inputPlace.name, inputPlace.state) : null;
  if (!place) {
    return { status: 'choose', place: null, area: null, nearby: null };
  }
  const area = registry.find(m => m.live === true && m.id === place.market);
  if (area) {
    return { status: 'live', place, area, nearby: null };
  }
  const candidate = closest(place, registry.filter(m => m.live === true), 75);
  return {
    status: 'coming',
    place,
    area: null,
    nearby: candidate
      ? { id: candidate.place.id, name: candidate.place.name, state: candidate.place.state, miles: Math.round(candidate.distance) }
      : null
  };
}

export function searchUsPlaces(fragment, stateCode = '') {
  const prefix = normalize(fragment).toLowerCase();
  if (prefix.length < 2) return [];
  if (!index) {
    const fallback = stateCode ? KNOWN_PLACES.filter(p => p.state === stateCode) : KNOWN_PLACES;
    return fallback
      .filter(p => p.name.toLowerCase().startsWith(prefix))
      .slice(0, 10)
      .map(({ name, state }) => ({ name, state }));
  }
  const pool = stateCode ? (index.byState.get(stateCode) || []) : index.points;
  return pool
    .filter(p => p.name.toLowerCase().startsWith(prefix))
    .sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name))
    .slice(0, 10)
    .map(({ name, state }) => ({ name, state }));
}

export function marketSlugForPlace(place) {
  if (!place?.name || !place?.state) return 'omaha-ne';
  const resolved = placeFor(place.name, place.state);
  if (resolved?.market) return resolved.market;
  return `${resolved?.name || place.name}-${resolved?.state || place.state}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

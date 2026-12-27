import { SOCIAL_LINKS } from './config.js';
import { isStrictlySoberEvent } from './guardrails-client.js';
import { REAL_OMAHA_FALLBACK_EVENTS } from './data/seed.js';
import { resolveCityContext, marketSlugForPlace } from './markets.js';

// Exact original SoberOnly sun-with-a-path SVG geometry from soberonly.com/mark.svg
export function logoSvg(size = 28, sun = '#FF5A2C', path = '#121318') {
  return `<svg width="${size}" height="${size}" viewBox="0 0 102 102" fill="none" aria-hidden="true" style="display:block;flex-shrink:0">
    <path d="M56 5v12 M31 14l7 9M16 31l10 5M81 14l-7 9M95 31l-10 5" stroke="${sun}" stroke-width="9" stroke-linecap="round"/>
    <path d="M32 50a24 24 0 0 1 48-2Q56 45 32 50" fill="${sun}"/>
    <path d="M99 55Q66 48 31 55C13 59 4 67 12 70C22 74 68 72 64 77Q53 81 1 91L26 101C53 93 92 84 92 73C93 62 50 65 35 63Q31 61 91 57Z" fill="${path}"/>
  </svg>`;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function avatarHtml(letter, color, size = 28, ring = '#FFFFFF') {
  return `<span class="avatar" style="width:${size}px;height:${size}px;background:${color};font-size:${Math.max(12, Math.round(size * 0.44))}px;box-shadow:0 0 0 2px ${ring}">${escapeHtml(letter)}</span>`;
}

export function detectDevice() {
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

export function loadLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function saveLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues
  }
}

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function localNowParts(timeZone) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: timeZone || 'America/Chicago',
    weekday: 'long',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    hourCycle: 'h12'
  });
  const parts = Object.fromEntries(fmt.formatToParts(new Date()).map(p => [p.type, p.value]));
  const isoDate = `${parts.year}-${parts.month}-${parts.day}`;
  const dayIdx = DAY_NAMES.indexOf(parts.weekday);
  const fmt24 = new Intl.DateTimeFormat('sv-SE', {
    timeZone: timeZone || 'America/Chicago',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });
  const hhmm = fmt24.format(new Date());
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
  return `${h12}:${mStr} ${ampm}`;
}

export function formatShortDate(iso) {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

let toastTimer;
export function showToast(msg) {
  const el = document.getElementById('so-toast');
  const textEl = document.getElementById('so-toast-msg');
  if (!el || !textEl) return;
  textEl.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

// Discreet one-time calendar file (no recovery or brand identifiers).
export function downloadIcs(title, venue, isoDate, timeStr) {
  const datePart = (isoDate || '2026-12-31').replace(/-/g, '');
  const timePart = (timeStr || '19:00').replace(':', '').slice(0, 4) + '00';
  const start = `${datePart}T${timePart}`;
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Personal Calendar//EN',
    'BEGIN:VEVENT',
    `SUMMARY:${title}`,
    `LOCATION:${venue}`,
    `DTSTART:${start}`,
    'DESCRIPTION:One-time reminder saved on your device. This file does not update automatically. Confirm details with the organizer.',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'reminder.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('Downloaded one-time reminder file.');
}

export function catPillClass(cat) {
  if (cat === 'AA' || cat === 'NA' || cat === 'meeting') return 'pill-sky';
  if (cat === 'activity') return 'pill-mint';
  if (cat === 'faith') return 'pill-amber';
  return 'pill-sun';
}

const DEFAULT_PLACE = { name: 'Omaha', state: 'NE', confirmed: true };
const savedPlace = loadLocal('so_place', null);

export const state = {
  view: 'home', // 'home' | 'explore' | 'social' | 'cities' | 'app'
  socialSub: 'company', // 'company' | 'crews' | 'milestones'
  appSub: 'people', // 'people' | 'calendar' | 'contribute' | 'profile' | 'founder'
  drawerOpen: false,
  device: detectDevice(),
  bannerDismissed: false,
  citiesData: { liveMarkets: [], comingSoon: [] },
  directoryData: { default: [], byMarket: {}, byCity: {} },
  selectedPlace: savedPlace?.confirmed ? savedPlace : DEFAULT_PLACE,
  cityFormName: '',
  cityFormState: '',
  citySuggestMsg: '',
  citySlug: marketSlugForPlace(savedPlace?.confirmed ? savedPlace : DEFAULT_PLACE),
  meetings: [],
  liveEvents: [],
  filteredByGuardrail: 0,
  listingStatus: [],
  feedLive: false,
  pendingSubmissions: loadLocal('so_pending', []),
  lfc: loadLocal('so_lfc', []),
  inbox: loadLocal('so_inbox', []),
  votes: loadLocal('so_votes', {}),
  savedIds: new Set(loadLocal('so_saved', [])),
  savedMap: new Map(),
  weeklyIds: new Set(loadLocal('so_weekly', [])),
  joinedLfc: new Set(loadLocal('so_joined_lfc', [])),
  cheered: {},
  digestInterests: new Set(['Nightlife', 'Coffee', 'Outdoors']),
  digestDay: 'Sunday morning',
  // Privacy defaults strictly OFF until explicitly opted in by signed-in user
  faithEnabled: false,
  faithData: null,
  period: 'today', // 'today' | 'tonight' | 'tomorrow' | 'weekend' | 'date' | 'week'
  selectedDate: '',
  formatFilter: '', // '' | 'open' | 'wheelchair' | 'online' | 'spanish'
  category: 'all', // 'all' | 'social' | 'activity' | 'AA' | 'NA' | 'faith'
  search: '',
  limit: 12,
  discovery: false,
  calAlerts: true,
  calendarSub: 'list', // 'list' | 'week'
  calendarAlerts: null,
  personalPlans: loadLocal('so_personal_plans', []),
  travelTrip: null,
  homeGroup: loadLocal('so_home_group', ''),
  backupReviewer: false,
  orgVerified: false,
  // Live signed-in data (zero fictional defaults)
  peopleList: [],
  peopleSearch: '',
  peopleLoaded: false,
  activePersonId: null,
  activeMessages: [],
  sharedPlans: { mine: null, friends: [], plans: [] },
  sharedPlansLoaded: false,
  proposePersonId: '',
  communityOpen: true,
  crewsList: [],
  crewsLoaded: false,
  activeOutingCrewId: null,
  activeDiscussionOuting: null,
  activeDiscussionComments: [],
  organizersData: null,
  organizersLoaded: false,
  blockedList: [],
  founderReports: [],
  founderAppeals: [],
  founderDashboard: null,
  lastGrantedCode: null,
  founderLoaded: false,
  modal: null, // 'city' | 'lfc' | 'fb' | 'auth' | 'legal' | 'available' | 'propose' | 'outing' | 'discussion' | 'plan' | 'travel'
  authTab: 'login', // 'login' | 'join' | 'reset' | 'newpass'
  fbType: 'Feedback',
  legalTab: 'privacy', // 'privacy' | 'guidelines' | 'story'
  session: null,
  user: null,
  membership: null,
  profile: null,
  safetyStatus: null,
  profileDraft: {
    handle: '',
    displayName: '',
    city: '',
    bio: '',
    interests: [],
    discoverable: false,
    showFounding: true,
    showTester: true,
    showOriginal: false,
    sobrietyDate: '',
    displayMode: 'duration',
    sobrietyVisibility: 'private',
    sharingConfirmed: false
  },
  lfcPresetEvent: ''
};

export function isFounder() {
  return Boolean(state.user && state.membership?.is_active && state.membership?.founder);
}

export function getCityContext() {
  return resolveCityContext(state.selectedPlace);
}

export function getCity() {
  const ctx = getCityContext();
  if (ctx.status === 'live') {
    return {
      slug: ctx.area.id,
      name: `${ctx.place.name}, ${ctx.place.state}`,
      short: ctx.place.name,
      state: ctx.place.state,
      timeZone: ctx.area.zone,
      status: 'live'
    };
  }
  const p = ctx.place || DEFAULT_PLACE;
  return {
    slug: marketSlugForPlace(p),
    name: `${p.name}, ${p.state}`,
    short: p.name,
    state: p.state,
    timeZone: p.zone || 'America/Chicago',
    status: 'coming',
    nearby: ctx.nearby
  };
}

export function getCityDirectories(city = getCity()) {
  const dirs = state.directoryData;
  if (city.status === 'live' && dirs.byMarket?.[city.slug]) {
    return dirs.byMarket[city.slug];
  }
  const cityKey = `${String(city.state || '').toUpperCase()}|${String(city.short || '').toLowerCase()}`;
  if (dirs.byCity?.[cityKey]) return dirs.byCity[cityKey];
  if (dirs.default?.length) return dirs.default;
  return [
    { label: 'Find AA meetings', url: 'https://www.aa.org/find-aa' },
    { label: 'Find NA meetings', url: 'https://www.na.org/meetingsearch/' },
    { label: 'SMART Recovery', url: SOCIAL_LINKS.smart },
    { label: 'Recovery Dharma', url: SOCIAL_LINKS.dharma }
  ];
}

export function allEvents() {
  const ctx = getCityContext();
  if (ctx.status !== 'live') return [];

  const combined = [];
  const seen = new Set();
  for (const ev of state.liveEvents) {
    if (ev.marketId && ev.marketId !== ctx.area.id) continue;
    if (!isStrictlySoberEvent(ev)) continue;
    if (!seen.has(ev.id)) {
      seen.add(ev.id);
      combined.push(ev);
    }
  }
  for (const ev of REAL_OMAHA_FALLBACK_EVENTS) {
    if (!seen.has(ev.id)) {
      const match = combined.find(x => x.title.toLowerCase() === ev.title.toLowerCase());
      if (match) {
        if (!match.img && ev.img) match.img = ev.img;
      } else {
        seen.add(ev.id);
        combined.push(ev);
      }
    }
  }
  return combined;
}

function matchesFormat(formats, filter) {
  if (!filter) return true;
  const text = (formats || []).join(' ').toLowerCase();
  if (filter === 'open') return text.includes('open') || text.includes('newcomer') || text.includes('beginner');
  if (filter === 'wheelchair') return text.includes('wheelchair') || text.includes('accessible');
  if (filter === 'online') return text.includes('online') || text.includes('virtual') || text.includes('zoom');
  if (filter === 'spanish') return text.includes('spanish') || text.includes('espanol');
  return true;
}

export function filteredSchedule() {
  const ctx = getCityContext();
  if (ctx.status !== 'live') return [];

  const city = getCity();
  const now = localNowParts(city.timeZone);
  const q = state.search.trim().toLowerCase();
  const items = [];
  const targetDate = state.period === 'date' && state.selectedDate ? state.selectedDate : now.isoDate;
  const tomorrowIso = shiftIsoDate(now.isoDate, 1);

  for (const ev of allEvents()) {
    const cat = ev.kind === 'Activity' ? 'activity' : 'social';
    if (state.category === 'AA' || state.category === 'NA') continue;
    if (state.category !== 'all' && state.category !== cat) continue;
    if (state.formatFilter) continue;
    if (state.period === 'date' && state.selectedDate && ev.date) {
      const endDate = ev.endDate || ev.date;
      if (!(ev.date <= state.selectedDate && endDate >= state.selectedDate)) continue;
    }
    if (q && !`${ev.title} ${ev.place} ${ev.city} ${ev.note} ${ev.social}`.toLowerCase().includes(q)) continue;
    items.push({
      id: ev.id,
      type: 'event',
      cat,
      tag: ev.social || ev.kind,
      title: ev.title,
      when: ev.date ? `${formatShortDate(ev.date)}${ev.time ? `, ${formatTime12(ev.time)}` : ''}` : 'Upcoming',
      place: ev.place,
      address: ev.address,
      city: ev.city || city.short,
      date: ev.date,
      time: ev.time,
      note: ev.note,
      source: ev.source,
      checked: ev.checked,
      url: ev.url,
      img: ev.img || ''
    });
  }

  if (state.category === 'all' || state.category === 'AA' || state.category === 'NA') {
    const todayIdx = now.dayIdx;
    const tomorrowIdx = (todayIdx + 1) % 7;
    const dateIdx = dayIndexFromIso(targetDate);
    for (const m of state.meetings) {
      if (state.category === 'AA' && m.kind !== 'AA') continue;
      if (state.category === 'NA' && m.kind !== 'NA') continue;
      if (city.short.toLowerCase() === 'council bluffs' && m.city !== 'Council Bluffs') continue;
      if (!matchesFormat(m.formats, state.formatFilter)) continue;

      let displayDate = now.isoDate;
      if (state.period === 'today') {
        if (m.day !== todayIdx) continue;
      } else if (state.period === 'tonight') {
        if (m.day !== todayIdx) continue;
        if (m.time < (now.hhmm > '17:00' ? now.hhmm : '17:00')) continue;
      } else if (state.period === 'tomorrow') {
        if (m.day !== tomorrowIdx) continue;
        displayDate = tomorrowIso;
      } else if (state.period === 'weekend') {
        if (m.day !== 0 && m.day !== 5 && m.day !== 6) continue;
        if (m.day === 5 && m.time < '17:00') continue;
      } else if (state.period === 'date' && state.selectedDate) {
        if (m.day !== dateIdx) continue;
        displayDate = state.selectedDate;
      }

      if (q && !`${m.title} ${m.place} ${m.address} ${m.city} ${(m.formats || []).join(' ')} ${m.kind}`.toLowerCase().includes(q)) continue;
      items.push({
        id: m.id,
        type: 'meeting',
        cat: m.kind,
        tag: `${m.kind}${m.formats?.[0] ? ` · ${m.formats[0]}` : ''}`,
        title: m.title,
        when: `${m.dayName}, ${formatTime12(m.time)}`,
        place: m.place,
        address: m.address,
        city: m.city,
        date: displayDate,
        time: m.time,
        formats: m.formats || [],
        source: m.source,
        url: m.url
      });
    }
  }

  return items;
}

export function getHeroHighlights() {
  const ctx = getCityContext();
  if (ctx.status !== 'live') return [];
  const evs = allEvents().map(ev => ({
    id: ev.id,
    type: 'event',
    cat: ev.kind === 'Activity' ? 'activity' : 'social',
    tag: ev.social || ev.kind,
    title: ev.title,
    when: ev.date ? `${formatShortDate(ev.date)}${ev.time ? `, ${formatTime12(ev.time)}` : ''}` : 'Upcoming',
    place: ev.place
  }));
  const picks = evs.slice(0, 3);
  if (picks.length < 3) {
    const now = localNowParts(ctx.area.zone);
    const upcoming = state.meetings
      .filter(m => m.day === now.dayIdx && m.time >= now.hhmm)
      .slice(0, 3 - picks.length);
    for (const m of upcoming) {
      picks.push({
        id: m.id,
        type: 'meeting',
        cat: m.kind,
        tag: `${m.kind}${m.formats?.[0] ? ` · ${m.formats[0]}` : ''}`,
        title: m.title,
        when: `${m.dayName}, ${formatTime12(m.time)}`,
        place: m.place
      });
    }
  }
  return picks.slice(0, 3);
}

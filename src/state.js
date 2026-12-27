import { SOCIAL_LINKS } from './config.js';
import { isStrictlySoberEvent } from './guardrails-client.js';
import {
  SEED_FEATURED_EVENTS,
  SEED_LFC,
  SEED_CREWS,
  SEED_MILESTONES,
  SEED_INBOX,
  SEED_PENDING_SUBMISSIONS
} from './data/seed.js';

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
    hour12: true
  });
  const parts = Object.fromEntries(fmt.formatToParts(new Date()).map(p => [p.type, p.value]));
  const isoDate = `${parts.year}-${parts.month}-${parts.day}`;
  const dayIdx = DAY_NAMES.indexOf(parts.weekday);
  return {
    weekday: parts.weekday,
    dayIdx: dayIdx >= 0 ? dayIdx : 0,
    isoDate,
    label: `${parts.hour}:${parts.minute} ${parts.dayPeriod}`
  };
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

export function nearestHub(lat, lng, hubs) {
  let best = hubs[0];
  let bestDist = Infinity;
  for (const h of hubs) {
    const d = Math.hypot(h.lat - lat, h.lng - lng);
    if (d < bestDist) {
      bestDist = d;
      best = h;
    }
  }
  return best;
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

export function downloadIcs(title, venue, isoDate, timeStr) {
  const datePart = (isoDate || '2026-12-31').replace(/-/g, '');
  const timePart = (timeStr || '19:00').replace(':', '') + '00';
  const start = `${datePart}T${timePart}`;
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SoberOnly//EN',
    'BEGIN:VEVENT',
    `SUMMARY:${title}`,
    `LOCATION:${venue}`,
    `DTSTART:${start}`,
    'DESCRIPTION:Strictly sober plan saved from SoberOnly. Confirm details with the organizer.',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast(`Downloaded calendar file for ${title}`);
}

export function catPillClass(cat) {
  if (cat === 'AA' || cat === 'NA' || cat === 'meeting') return 'pill-sky';
  if (cat === 'activity') return 'pill-mint';
  if (cat === 'faith') return 'pill-amber';
  return 'pill-sun';
}

export const state = {
  view: 'home', // 'home' | 'explore' | 'social' | 'cities' | 'app'
  socialSub: 'company', // 'company' | 'crews' | 'milestones'
  appSub: 'people', // 'people' | 'calendar' | 'contribute' | 'profile' | 'founder'
  drawerOpen: false,
  device: detectDevice(),
  bannerDismissed: false,
  citiesData: { goalRequests: 250, liveHubs: [], launchingNext: [] },
  cityListings: {},
  citySlug: loadLocal('so_city', 'omaha-ne'),
  meetings: [],
  liveEvents: [],
  filteredByGuardrail: 0,
  listingStatus: [],
  feedLive: false,
  pendingSubmissions: loadLocal('so_pending', SEED_PENDING_SUBMISSIONS),
  lfc: loadLocal('so_lfc', SEED_LFC),
  crews: SEED_CREWS,
  milestones: SEED_MILESTONES,
  inbox: loadLocal('so_inbox', SEED_INBOX),
  votes: loadLocal('so_votes', {}),
  savedIds: new Set(loadLocal('so_saved', ['sunday-espresso', 'gmfd5ci'])),
  savedMap: new Map(), // id -> entry_id in cloud calendar when logged in
  weeklyIds: new Set(loadLocal('so_weekly', ['gmfd5ci'])),
  joinedLfc: new Set(loadLocal('so_joined_lfc', [])),
  goTogether: new Set(),
  friendReqs: new Set(),
  cheered: {},
  digestInterests: new Set(['Nightlife', 'Coffee', 'Outdoors']),
  digestDay: 'Sunday morning',
  faithEnabled: loadLocal('so_faith', false),
  period: 'today', // 'today' | 'tomorrow' | 'weekend' | 'week'
  category: 'all', // 'all' | 'social' | 'activity' | 'AA' | 'NA' | 'faith'
  search: '',
  limit: 12,
  freeTonight: false,
  discovery: true,
  calAlerts: true,
  homeGroup: loadLocal('so_home_group', 'Saturday Candlelight, Alano Club'),
  visiting: false,
  backupReviewer: true,
  orgVerified: false,
  interestFilter: 'All',
  activeThread: 'plan',
  threads: {
    plan: [
      { who: 'Maya', text: 'Meet by the side parking lot door at 9:20?' },
      { who: 'Dev', text: 'Count me in, wearing a navy jacket.' }
    ],
    dm: [
      { who: 'Maya', text: 'Are you going to NYE Soul Orbit next week?' }
    ]
  },
  modal: null, // 'city' | 'lfc' | 'fb' | 'auth' | 'legal'
  authTab: 'login', // 'login' | 'join' | 'reset'
  fbType: 'Feedback',
  legalTab: 'privacy',
  session: null,
  user: null,
  membership: null,
  profile: null,
  safetyStatus: null,
  profileDraft: loadLocal('so_profile_draft', {
    displayName: '',
    city: 'Omaha',
    bio: '',
    discoverable: true,
    sobrietyDate: '',
    sobrietyVisibility: 'private',
    sharingConfirmed: false
  }),
  citySearch: '',
  lfcPresetEvent: ''
};

export function isFounder() {
  return Boolean(state.user && state.membership?.is_active && state.membership?.founder);
}

export function getCity() {
  return state.citiesData.liveHubs.find(c => c.slug === state.citySlug)
    || state.citiesData.liveHubs[0]
    || { slug: 'omaha-ne', name: 'Omaha, NE', short: 'Omaha', state: 'NE', timeZone: 'America/Chicago', tier: 'Flagship', plans: 500, freeTonight: 23, spot: 'Old Market' };
}

export function getCityDirectories(city = getCity()) {
  const entry = state.cityListings[city.slug];
  if (entry?.directories?.length) return entry.directories;
  return [
    { label: 'Omaha AA', url: SOCIAL_LINKS.omahaAA },
    { label: 'Eastern Nebraska NA', url: SOCIAL_LINKS.omahaNA },
    { label: 'SMART Recovery', url: SOCIAL_LINKS.smart },
    { label: 'Recovery Dharma', url: SOCIAL_LINKS.dharma }
  ];
}

export function allEvents() {
  const city = getCity();
  const isOmahaMetro = city.slug === 'omaha-ne' || city.slug === 'council-bluffs-ia';
  const combined = [];
  const seen = new Set();

  if (isOmahaMetro) {
    for (const ev of state.liveEvents) {
      if (!isStrictlySoberEvent(ev)) continue;
      if (!seen.has(ev.id)) {
        seen.add(ev.id);
        combined.push(ev);
      }
    }
    for (const ev of SEED_FEATURED_EVENTS) {
      if (ev.kind === 'Faith' && !state.faithEnabled) continue;
      if (!seen.has(ev.id)) {
        const match = combined.find(x => x.title.toLowerCase() === ev.title.toLowerCase());
        if (match) {
          if (!match.img && ev.img) match.img = ev.img;
          if (!match.going && ev.going) match.going = ev.going;
          if (!match.lfc && ev.lfc) match.lfc = ev.lfc;
          if (!match.friends && ev.friends) match.friends = ev.friends;
        } else {
          seen.add(ev.id);
          combined.push({ ...ev, organizerReviewed: true });
        }
      }
    }
    return combined;
  }

  const cityEntry = state.cityListings[city.slug];
  const cityEvents = Array.isArray(cityEntry?.events) ? cityEntry.events : [];
  for (const ev of cityEvents) {
    if (ev.kind === 'Faith' && !state.faithEnabled) continue;
    if (!isStrictlySoberEvent(ev)) continue;
    if (!seen.has(ev.id)) {
      seen.add(ev.id);
      combined.push(ev);
    }
  }
  return combined;
}

export function filteredSchedule() {
  const city = getCity();
  const now = localNowParts(city.timeZone);
  const q = state.search.trim().toLowerCase();
  const items = [];

  for (const ev of allEvents()) {
    const cat = ev.kind === 'Faith' ? 'faith' : ev.kind === 'Activity' ? 'activity' : 'social';
    if (cat === 'faith' && !state.faithEnabled) continue;
    if (state.category === 'AA' || state.category === 'NA') continue;
    if (state.category !== 'all' && state.category !== cat) continue;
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
      url: ev.url,
      img: ev.img || '',
      going: ev.going || 12,
      lfc: ev.lfc || 2,
      friends: ev.friends || []
    });
  }

  const showOmahaMeetings = city.slug === 'omaha-ne' || city.slug === 'council-bluffs-ia';
  if (showOmahaMeetings && (state.category === 'all' || state.category === 'AA' || state.category === 'NA')) {
    const todayIdx = now.dayIdx;
    const tomorrowIdx = (todayIdx + 1) % 7;
    for (const m of state.meetings) {
      if (state.category === 'AA' && m.kind !== 'AA') continue;
      if (state.category === 'NA' && m.kind !== 'NA') continue;
      if (city.slug === 'council-bluffs-ia' && m.city !== 'Council Bluffs') continue;
      if (state.period === 'today' && m.day !== todayIdx) continue;
      if (state.period === 'tomorrow' && m.day !== tomorrowIdx) continue;
      if (state.period === 'weekend' && m.day !== 0 && m.day !== 5 && m.day !== 6) continue;
      if (q && !`${m.title} ${m.place} ${m.address} ${m.city} ${m.formats.join(' ')} ${m.kind}`.toLowerCase().includes(q)) continue;
      items.push({
        id: m.id,
        type: 'meeting',
        cat: m.kind,
        tag: `${m.kind}${m.formats[0] ? ` · ${m.formats[0]}` : ''}`,
        title: m.title,
        when: `${m.dayName}, ${formatTime12(m.time)}`,
        place: m.place,
        address: m.address,
        city: m.city,
        date: now.isoDate,
        time: m.time,
        formats: m.formats,
        source: m.source,
        url: m.url
      });
    }
  }

  return items;
}

export function getHeroHighlights(city) {
  const priority = ['omaha alcathon', 'nye soul orbit', 'sunday espresso & mocktails', 'saturday candlelight'];
  const evs = allEvents().map(ev => ({
    id: ev.id,
    type: 'event',
    cat: ev.kind === 'Faith' ? 'faith' : ev.kind === 'Activity' ? 'activity' : 'social',
    tag: ev.social || ev.kind,
    title: ev.title,
    when: ev.date ? `${formatShortDate(ev.date)}${ev.time ? `, ${formatTime12(ev.time)}` : ''}` : 'Upcoming',
    going: ev.going || 12,
    lfc: ev.lfc || 2
  }));
  evs.sort((a, b) => {
    const ai = priority.findIndex(k => a.title.toLowerCase().includes(k));
    const bi = priority.findIndex(k => b.title.toLowerCase().includes(k));
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });
  const picks = evs.slice(0, 3);
  if (picks.length < 3 && (city.slug === 'omaha-ne' || city.slug === 'council-bluffs-ia')) {
    const nextMt = filteredSchedule().find(x => x.type === 'meeting');
    if (nextMt) picks.push({ ...nextMt, going: 11, lfc: 3 });
  }
  return picks.slice(0, 3);
}

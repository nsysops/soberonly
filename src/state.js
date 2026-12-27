import { SOCIAL_LINKS } from './config.js';
import { isStrictlySoberEvent } from './guardrails-client.js';
import { REAL_OMAHA_FALLBACK_EVENTS } from './data/seed.js';
import { resolveCityContext, marketSlugForPlace } from './markets.js';
import {
  DAY_NAMES,
  localNowParts,
  shiftIsoDate,
  dayIndexFromIso,
  formatTime12,
  formatShortDate,
  classifyEvent,
  resolveNextMeetingDate,
  eventOverlapsDate,
  buildFilteredSchedule,
  buildHeroHighlights,
  buildHomePreview,
  buildIcsContent
} from './schedule.js';

export {
  DAY_NAMES,
  localNowParts,
  shiftIsoDate,
  dayIndexFromIso,
  formatTime12,
  formatShortDate,
  classifyEvent,
  resolveNextMeetingDate,
  eventOverlapsDate,
  buildFilteredSchedule,
  buildHeroHighlights,
  buildHomePreview,
  buildIcsContent
};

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

// One-time calendar file with RFC 5545 timezone block, stable UID, DTSTAMP, and discreet option.
export function downloadIcs(opts = {}) {
  const ics = buildIcsContent(opts);
  if (!ics) {
    showToast('Please choose a valid date and time first.');
    return false;
  }
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'reminder.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast(opts.discreet ? 'Downloaded discreet reminder file.' : 'Downloaded one-time reminder file.');
  return true;
}

export function catPillClass(cat) {
  if (cat === 'AA' || cat === 'NA' || cat === 'meeting' || cat === 'recovery') return 'pill-sky';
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
  period: 'today', // 'today' | 'tonight' | 'tomorrow' | 'weekend' | 'date' | 'week' | 'upcoming'
  selectedDate: '',
  formatFilter: '', // '' | 'open' | 'wheelchair' | 'online' | 'spanish'
  category: 'all', // 'all' | 'social' | 'recovery' | 'activity' | 'AA' | 'NA'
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
  modal: null, // 'city' | 'lfc' | 'fb' | 'auth' | 'legal' | 'available' | 'propose' | 'outing' | 'discussion' | 'plan' | 'travel' | 'ics'
  authTab: 'login', // 'login' | 'join' | 'reset' | 'newpass'
  authError: '',
  authSuccess: '',
  icsDraft: null,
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

export function filteredSchedule() {
  const ctx = getCityContext();
  if (ctx.status !== 'live') return [];
  const city = getCity();
  return buildFilteredSchedule({
    events: allEvents(),
    meetings: state.meetings,
    cityShort: city.short,
    timeZone: city.timeZone,
    period: state.period,
    selectedDate: state.selectedDate,
    category: state.category,
    formatFilter: state.formatFilter,
    search: state.search
  });
}

export function getHeroHighlights() {
  const ctx = getCityContext();
  if (ctx.status !== 'live') return { mode: 'today', items: [] };
  const city = getCity();
  return buildHeroHighlights({
    events: allEvents(),
    meetings: state.meetings,
    cityShort: city.short,
    timeZone: city.timeZone
  });
}

export function getHomePreview() {
  const ctx = getCityContext();
  if (ctx.status !== 'live') return [];
  const city = getCity();
  return buildHomePreview({
    events: allEvents(),
    meetings: state.meetings,
    cityShort: city.short,
    timeZone: city.timeZone
  });
}

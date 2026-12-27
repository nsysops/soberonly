import './styles/main.css';
import { APP_STORES, SOCIAL_LINKS, V3_TABLES_ENABLED } from './config.js';
import { isStrictlySoberEvent } from './guardrails-client.js';
import {
  supabase,
  fetchOfficialUpdates,
  fetchListingStatus,
  fetchV3Table,
  insertV3Row,
  loadMemberBundle,
  saveCalendarEntry,
  deleteCalendarEntry
} from './supabase.js';
import {
  SEED_FEATURED_EVENTS,
  SEED_LFC,
  SEED_CREWS,
  SEED_MILESTONES,
  SEED_FB_POSTS,
  SEED_PEOPLE,
  SEED_INBOX,
  SEED_PENDING_SUBMISSIONS,
  DIGEST_INTERESTS,
  CHEER_REACTIONS,
  AV_COLORS
} from './data/seed.js';

// Exact original SoberOnly sun-with-a-path SVG geometry from soberonly.com/mark.svg
function logoSvg(size = 28, sun = '#FF5A2C', path = '#121318') {
  return `<svg width="${size}" height="${size}" viewBox="0 0 102 102" fill="none" aria-hidden="true" style="display:block;flex-shrink:0">
    <path d="M56 5v12 M31 14l7 9M16 31l10 5M81 14l-7 9M95 31l-10 5" stroke="${sun}" stroke-width="9" stroke-linecap="round"/>
    <path d="M32 50a24 24 0 0 1 48-2Q56 45 32 50" fill="${sun}"/>
    <path d="M99 55Q66 48 31 55C13 59 4 67 12 70C22 74 68 72 64 77Q53 81 1 91L26 101C53 93 92 84 92 73C93 62 50 65 35 63Q31 61 91 57Z" fill="${path}"/>
  </svg>`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function avatarHtml(letter, color, size = 28, ring = '#FFFFFF') {
  return `<span class="avatar" style="width:${size}px;height:${size}px;background:${color};font-size:${Math.max(12, Math.round(size * 0.44))}px;box-shadow:0 0 0 2px ${ring}">${escapeHtml(letter)}</span>`;
}

function detectDevice() {
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

function loadLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues
  }
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function localNowParts(timeZone) {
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

function formatTime12(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const ampm = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 || 12;
  return `${h12}:${mStr} ${ampm}`;
}

function formatShortDate(iso) {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function nearestHub(lat, lng, hubs) {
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

function downloadIcs(title, venue, isoDate, timeStr) {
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

// Application state
const state = {
  view: 'home', // 'home' | 'explore' | 'social' | 'cities' | 'app'
  socialSub: 'company', // 'company' | 'crews' | 'milestones'
  appSub: 'people', // 'people' | 'calendar' | 'contribute' | 'founder'
  drawerOpen: false,
  device: detectDevice(),
  bannerDismissed: false,
  citiesData: { goalRequests: 250, liveHubs: [], launchingNext: [] },
  citySlug: loadLocal('so_city', 'omaha-ne'),
  meetings: [],
  liveEvents: [],
  filteredByGuardrail: 0,
  listingStatus: [],
  supabaseLive: false,
  pendingSubmissions: loadLocal('so_pending', SEED_PENDING_SUBMISSIONS),
  lfc: loadLocal('so_lfc', SEED_LFC),
  crews: SEED_CREWS,
  milestones: SEED_MILESTONES,
  inbox: loadLocal('so_inbox', SEED_INBOX),
  votes: loadLocal('so_votes', {}),
  savedIds: new Set(loadLocal('so_saved', ['sunday-espresso', 'gmfd5ci'])),
  savedMap: new Map(), // id -> entry_id in Supabase when logged in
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
  citySearch: '',
  lfcPresetEvent: ''
};

let toastTimer;
function showToast(msg) {
  const el = document.getElementById('so-toast');
  if (!el) return;
  document.getElementById('so-toast-msg').textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

function getCity() {
  return state.citiesData.liveHubs.find(c => c.slug === state.citySlug)
    || state.citiesData.liveHubs[0]
    || { slug: 'omaha-ne', name: 'Omaha, NE', short: 'Omaha', state: 'NE', timeZone: 'America/Chicago', tier: 'Flagship', plans: 500, freeTonight: 23, spot: 'Old Market' };
}

function allEvents() {
  const combined = [];
  const seen = new Set();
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
      // If a live Supabase row matches the same title, enrich it with photo/friends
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

function filteredSchedule() {
  const city = getCity();
  const now = localNowParts(city.timeZone);
  const q = state.search.trim().toLowerCase();
  const items = [];

  // Events
  const events = allEvents();
  for (const ev of events) {
    const cat = ev.kind === 'Faith' ? 'faith' : ev.kind === 'Activity' ? 'activity' : ev.kind === 'Recovery' ? 'social' : 'social';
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

  // Verified Omaha meetings (shown when Omaha or Council Bluffs hub is active)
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

function catPillClass(cat) {
  if (cat === 'AA' || cat === 'NA' || cat === 'meeting') return 'pill-sky';
  if (cat === 'activity') return 'pill-mint';
  if (cat === 'faith') return 'pill-amber';
  return 'pill-sun';
}

function isFounder() {
  return Boolean(state.user && state.membership?.is_active && state.membership?.founder);
}

function scrollToTopInstant() {
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

function setView(view, sub = null, scrollTarget = null) {
  state.view = view;
  if (sub && view === 'social') state.socialSub = sub;
  if (sub && view === 'app') {
    state.appSub = (sub === 'founder' && !isFounder()) ? 'people' : sub;
  }
  state.drawerOpen = false;
  render();
  if (scrollTarget) {
    scrollToTopInstant();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = document.getElementById(scrollTarget);
        if (!el) return scrollToTopInstant();
        const nav = document.querySelector('.site-nav');
        const offset = (nav ? nav.getBoundingClientRect().height : 64) + 12;
        const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset);
        window.scrollTo({ top, left: 0, behavior: 'smooth' });
      });
    });
  } else {
    scrollToTopInstant();
    requestAnimationFrame(scrollToTopInstant);
  }
}

function renderBanner() {
  if (state.bannerDismissed) return '';
  if (state.device === 'desktop') {
    return `<div class="app-banner">
      <div class="app-banner-inner">
        <span><strong>${APP_STORES.live ? 'SoberOnly is now on iPhone and Android.' : 'SoberOnly for iPhone and Android is coming soon.'}</strong> Save plans, get alerts when friends are free, and carry your meetings anywhere.</span>
        <div class="row-gap">
          <button class="btn btn-sm btn-ink" data-go-download>${APP_STORES.live ? 'Get the app' : 'Join beta'}</button>
          <button class="icon-close" data-dismiss-banner aria-label="Dismiss banner">×</button>
        </div>
      </div>
    </div>`;
  }
  const isIos = state.device === 'ios';
  return `<div class="app-banner mobile">
    <div class="app-banner-inner">
      <div class="app-banner-mobile-left">
        <span class="app-banner-tile">${logoSvg(24, '#FF5A2C', '#FFFFFF')}</span>
        <div style="min-width:0">
          <strong style="display:block;font-size:13px">SoberOnly</strong>
          <span class="muted truncate" style="display:block">${APP_STORES.live ? `Free on ${isIos ? 'App Store' : 'Google Play'}` : `${isIos ? 'iPhone' : 'Android'} app in beta`}</span>
        </div>
      </div>
      <div class="row-gap">
        <button class="btn btn-sm ${APP_STORES.live ? 'btn-sky' : 'btn-ink'}" data-go-download>${APP_STORES.live ? (isIos ? 'Get' : 'Install') : 'Join beta'}</button>
        <button class="icon-close" data-dismiss-banner aria-label="Dismiss banner">×</button>
      </div>
    </div>
  </div>`;
}

function renderHeader() {
  const city = getCity();
  const displayName = state.profile?.display_name || (state.user?.email ? state.user.email.split('@')[0] : '');
  const pinSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FF5A2C" stroke-width="2.4" style="flex-shrink:0"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';
  const chevSvg = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="flex-shrink:0"><path d="m6 9 6 6 6-6"/></svg>';
  const menuSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  return `<header class="site-nav">
    <div class="site-nav-inner">
      <div class="nav-left">
        <button class="brand" data-view="home" aria-label="SoberOnly home">
          ${logoSvg(26, '#FF5A2C', '#121318')}
          <span>SoberOnly</span>
        </button>
        <button class="city-btn" data-open-modal="city" aria-label="Choose city">
          ${pinSvg}
          <span class="city-label-short">${escapeHtml(city.short)}</span>
          <span class="city-label-full">${escapeHtml(city.name)}</span>
          ${chevSvg}
        </button>
      </div>
      <div class="nav-right">
        <div class="nav-auth">
          ${state.user ? `
            <button class="btn btn-soft btn-sm" data-view="app">${escapeHtml(displayName || 'Account')}</button>
            <button class="btn btn-outline btn-sm" data-signout>Sign out</button>
          ` : `
            <button class="btn btn-ghost" style="padding:8px 10px;font-size:13px" data-auth-open="login">Sign in</button>
            <button class="btn btn-ink btn-sm" data-auth-open="join">Join free</button>
          `}
        </div>
        <button class="menu-btn" data-toggle-drawer aria-label="Open menu" aria-expanded="${state.drawerOpen ? 'true' : 'false'}">${menuSvg}</button>
      </div>
    </div>
  </header>`;
}

function getHeroHighlights(city) {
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

function renderEventCard(item) {
  const saved = state.savedIds.has(item.id);
  const barColor = item.cat === 'AA' || item.cat === 'NA' ? 'var(--sky)' : item.cat === 'activity' ? 'var(--mint)' : item.cat === 'faith' ? 'var(--gold)' : 'var(--sun)';
  return `<article class="card card-flush lift">
    ${item.img ? `<img class="card-media" src="${item.img}" alt="${escapeHtml(item.title)}" />` : `<div class="card-bar" style="background:${barColor}"></div>`}
    <div class="card-body">
      <div class="meta-row">
        <span class="pill ${catPillClass(item.cat)}">${escapeHtml(item.tag)}</span>
        <span class="muted">${escapeHtml(item.source)}</span>
      </div>
      <p class="muted" style="font-weight:700">${escapeHtml(item.when)}</p>
      <h3 class="tight" style="font-size:17px;font-weight:800;line-height:1.25">${escapeHtml(item.title)}</h3>
      <p class="text-sm truncate">${escapeHtml([item.place, item.city].filter(Boolean).join(', '))}</p>
      ${item.address ? `<p class="muted truncate">${escapeHtml(item.address)}</p>` : ''}
      ${item.formats?.length ? `<div class="chips" style="margin-top:2px">${item.formats.slice(0, 3).map(f => `<span class="pill pill-soft">${escapeHtml(f)}</span>`).join('')}</div>` : ''}
      <div class="card-actions">
        <button class="action-btn ${saved ? 'saved' : ''}" data-save-item="${escapeHtml(item.id)}">${saved ? 'Saved' : 'Save'}</button>
        <button class="action-btn sky" data-lfc-for="${escapeHtml(item.title)}">Find company</button>
        <button class="action-btn" data-ics-item="${escapeHtml(item.id)}">Add .ics</button>
      </div>
      ${item.url ? `<a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;font-weight:700;color:var(--sky);margin-top:2px">Official source</a>` : ''}
    </div>
  </article>`;
}

function renderHome() {
  const city = getCity();
  const now = localNowParts(city.timeZone);
  const heroItems = getHeroHighlights(city);
  const scheduleAll = filteredSchedule();
  const previewItems = scheduleAll.filter(x => x.type === 'event').slice(0, 3);
  if (previewItems.length < 3) {
    for (const item of scheduleAll) {
      if (previewItems.length >= 3) break;
      if (!previewItems.some(p => p.id === item.id)) previewItems.push(item);
    }
  }
  const liveCountLabel = city.slug === 'omaha-ne' ? `${state.meetings.length + allEvents().length}` : `${city.plans}`;
  const arrowRight = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';

  return `
  <section class="hero">
    <div class="container hero-grid">
      <div>
        <p class="eyebrow eyebrow-sun">Strictly sober social network <span style="color:var(--line-2)">/</span> <span style="color:var(--sky)">${state.citiesData.liveHubs.length} cities and growing</span></p>
        <h1>Find your people.<br /><span>Live your life.</span></h1>
        <p class="hero-sub">See what is happening sober in <strong>${escapeHtml(city.short)}</strong> tonight, find someone to go with, and turn one good plan into a real crew of friends.</p>
        <div class="hero-actions">
          <button class="btn btn-sun btn-lg" data-view="explore">Explore Tonight ${arrowRight}</button>
          <button class="btn btn-outline btn-lg" data-open-modal="lfc">Looking for company</button>
        </div>
        <div class="hero-stats">
          <span class="row-gap">
            <span class="avatar-stack">${['M', 'J', 'D', 'T'].map((l, i) => avatarHtml(l, AV_COLORS[i], 22, '#F7F5F0')).join('')}</span>
            <span>${city.freeTonight} free tonight</span>
          </span>
          <span>${liveCountLabel} sober listings</span>
          <span>100% alcohol free</span>
        </div>
      </div>

      <div class="hero-card">
        <div class="hero-photo-wrap">
          <img class="hero-photo" src="./images/venue.jpg" alt="Warm brick loft prepared for a sober dance night with vinyl decks and sparkling water garnishes" />
          <div class="hero-photo-scrim"></div>
          <div class="hero-photo-meta">
            <div>
              <p class="eyebrow eyebrow-gold">Tonight in ${escapeHtml(city.short)}</p>
              <p class="tight" style="font-size:20px;font-weight:800;margin-top:2px">${formatShortDate(now.isoDate)}</p>
            </div>
            <span class="pill pill-glass">${escapeHtml(now.label)}</span>
          </div>
        </div>
        <div>
          ${heroItems.map(item => `
            <button class="hero-board-row" data-view="explore">
              <div style="min-width:0">
                <div class="row-gap">
                  <span class="pill ${catPillClass(item.cat)}">${escapeHtml(item.tag)}</span>
                  <span class="muted">${escapeHtml(item.when)}</span>
                </div>
                <p style="font-size:14px;font-weight:800;margin-top:4px" class="truncate">${escapeHtml(item.title)}</p>
              </div>
              <div style="text-align:right;flex-shrink:0">
                <p style="font-size:12px;font-weight:700;color:var(--mint)">${item.going} going</p>
                <p style="font-size:12px;font-weight:600;color:var(--sky)">${item.lfc} looking</p>
              </div>
            </button>
          `).join('')}
        </div>
      </div>
    </div>
  </section>

  <section class="section-compact section-white">
    <div class="container">
      <div class="section-head-inline">
        <div>
          <p class="eyebrow eyebrow-sky">Looking for company</p>
          <h2 class="h2-sm">Nobody has to go alone.</h2>
        </div>
        <button class="btn btn-ghost btn-sm" style="color:var(--sky);font-weight:700" data-view="social" data-sub="company">See all ${arrowRight}</button>
      </div>
      <div class="h-strip">
        ${state.lfc.slice(0, 3).map(p => {
          const joined = state.joinedLfc.has(p.id);
          const count = p.joined + (joined ? 1 : 0);
          const full = count >= p.size - 1 && !joined;
          return `<article class="card card-paper lift" style="padding:16px;gap:8px">
            <div class="row-gap">
              ${avatarHtml(p.name[0], p.c, 34, '#F7F5F0')}
              <div style="min-width:0">
                <p style="font-size:14px;font-weight:800" class="truncate">${escapeHtml(p.name)}</p>
                <p class="muted truncate">${escapeHtml(p.badge)}</p>
              </div>
            </div>
            <div>
              <p style="font-size:12px;font-weight:800;color:var(--sky)" class="truncate">${escapeHtml(p.ev)}</p>
              <p class="muted truncate">${escapeHtml(p.when)}</p>
            </div>
            <p class="text-sm" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${escapeHtml(p.note)}</p>
            <div class="meta-row" style="margin-top:auto;padding-top:10px;border-top:1px solid var(--line)">
              <span style="font-weight:700;color:var(--ink-2)">${count + 1} of ${p.size} going</span>
              <button class="btn btn-sm ${joined ? 'btn-ink' : full ? 'btn-soft' : 'btn-sky'}" data-join-lfc="${escapeHtml(p.id)}" ${full ? 'disabled' : ''}>${joined ? 'You are in' : full ? 'Full' : `Join ${escapeHtml(p.name)}`}</button>
            </div>
          </article>`;
        }).join('')}
      </div>
    </div>
  </section>

  <section class="section-compact">
    <div class="container">
      <div class="section-head-inline">
        <div>
          <p class="eyebrow eyebrow-sun">Coming up in ${escapeHtml(city.short)}</p>
          <h2 class="h2-sm">Sober plans &amp; meetings.</h2>
        </div>
        <button class="btn btn-ghost btn-sm" style="color:var(--sun);font-weight:700" data-view="explore">See all ${liveCountLabel}+ ${arrowRight}</button>
      </div>
      <div class="h-strip">
        ${previewItems.map(item => {
          const saved = state.savedIds.has(item.id);
          const barColor = item.cat === 'AA' || item.cat === 'NA' ? 'var(--sky)' : item.cat === 'activity' ? 'var(--mint)' : 'var(--sun)';
          return `<article class="card card-flush lift">
            ${item.img ? `<img class="card-media" style="height:132px" src="${item.img}" alt="${escapeHtml(item.title)}" />` : `<div class="card-bar" style="background:${barColor}"></div>`}
            <div class="card-body" style="padding:14px;gap:6px">
              <div class="meta-row">
                <span class="pill ${catPillClass(item.cat)}">${escapeHtml(item.tag)}</span>
                <span class="muted">${escapeHtml(item.when)}</span>
              </div>
              <h3 class="tight truncate" style="font-size:16px;font-weight:800">${escapeHtml(item.title)}</h3>
              <p class="text-sm truncate">${escapeHtml([item.place, item.city].filter(Boolean).join(', '))}</p>
              <div class="card-actions" style="grid-template-columns:1fr 1fr;padding-top:10px">
                <button class="action-btn ${saved ? 'saved' : ''}" data-save-item="${escapeHtml(item.id)}">${saved ? 'Saved' : 'Save'}</button>
                <button class="action-btn sky" data-lfc-for="${escapeHtml(item.title)}">Find company</button>
              </div>
            </div>
          </article>`;
        }).join('')}
      </div>
      <div style="margin-top:14px">
        <button class="btn btn-outline btn-sm" data-view="explore">Browse all ${liveCountLabel}+ plans &amp; meetings ${arrowRight}</button>
      </div>
    </div>
  </section>

  <section id="download" class="section-compact section-white">
    <div class="container split-even" style="align-items:stretch">
      <div class="card" style="background:var(--ink);color:#fff;border-color:var(--ink);padding:22px;gap:14px">
        <div>
          <p class="eyebrow eyebrow-gold">SoberOnly mobile apps</p>
          <h2 class="h2-sm" style="color:#fff">Plans in your pocket.</h2>
          <p style="font-size:13px;color:#C9CAD1;margin-top:4px">Push alerts, home screen widgets, passkeys, and offline saved meetings for iPhone and Android.</p>
        </div>
        ${renderDownloadBlock()}
      </div>
      <div class="card" style="padding:22px;gap:14px">
        <div>
          <p class="eyebrow eyebrow-sun">Want more?</p>
          <h2 class="h2-sm">Explore everything SoberOnly offers.</h2>
          <p class="text-sm" style="margin-top:4px">Jump straight to community tools, crews, milestones, and city expansion without endless scrolling.</p>
        </div>
        <div class="quick-pills">
          <button class="quick-pill" data-view="app" data-sub="contribute"><span>Submit an event</span>${arrowRight}</button>
          <button class="quick-pill" data-view="app" data-sub="contribute" data-scroll="digest-section"><span>Weekly digest</span>${arrowRight}</button>
          <button class="quick-pill" data-view="cities"><span>Vote for your city</span>${arrowRight}</button>
          <a class="quick-pill" href="${SOCIAL_LINKS.facebook}" target="_blank" rel="noopener noreferrer"><span>Facebook community</span>${arrowRight}</a>
        </div>
      </div>
    </div>
  </section>`;
}

function renderExplore() {
  const city = getCity();
  const scheduleAll = filteredSchedule();
  const shown = scheduleAll.slice(0, state.limit);
  const remaining = Math.max(0, scheduleAll.length - shown.length);

  return `
  <section class="section" style="padding-top:28px">
    <div class="container">
      <div class="section-head">
        <div>
          <p class="eyebrow eyebrow-sun">Explore without an account</p>
          <h1 class="h2" style="font-size:clamp(26px, 3.4vw, 38px)">Sober schedule in ${escapeHtml(city.short)}</h1>
          <p class="lead">${city.slug === 'omaha-ne' ? `Includes ${state.meetings.length} verified Omaha AA and NA meetings plus live Supabase updates.` : `Showing curated sober socials and live updates. Full automated AA and NA feeds connect per city in Supabase.`}</p>
        </div>
        <div class="chips-scroll">
          ${[['today', 'Today'], ['tomorrow', 'Tomorrow'], ['weekend', 'Weekend'], ['week', 'All week']].map(([k, l]) =>
            `<button class="chip ${state.period === k ? 'active-ink' : ''}" data-period="${k}">${l}</button>`
          ).join('')}
        </div>
      </div>

      <div class="explorer-bar">
        <div class="explorer-row">
          <div class="search-wrap">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input class="input" id="schedule-search" type="search" value="${escapeHtml(state.search)}" placeholder="Search event, meeting, venue, Spanish, online, wheelchair access" />
          </div>
          <label class="row-gap" style="font-size:12px;font-weight:700;cursor:pointer">
            <span>Show faith</span>
            <input type="checkbox" class="switch" id="faith-toggle" ${state.faithEnabled ? 'checked' : ''} />
          </label>
        </div>
        <div class="explorer-row">
          <div class="chips-scroll">
            ${[['all', 'All'], ['social', 'Sober socials'], ['activity', 'Activities'], ['AA', 'AA'], ['NA', 'NA']].concat(state.faithEnabled ? [['faith', 'Faith']] : []).map(([k, l]) =>
              `<button class="chip ${state.category === k ? 'active' : ''}" data-cat="${k}">${l}</button>`
            ).join('')}
          </div>
          <span class="muted">${scheduleAll.length} sober listings${state.filteredByGuardrail > 0 ? ` (${state.filteredByGuardrail} mixed alcohol blocked)` : ''}</span>
        </div>
      </div>

      ${shown.length ? `
        <div class="grid-3">
          ${shown.map(item => renderEventCard(item)).join('')}
        </div>
        ${remaining > 0 ? `<div style="text-align:center;margin-top:24px"><button class="btn btn-outline" id="show-more-btn">Show more (${remaining} left)</button></div>` : ''}
      ` : `
        <div class="card" style="text-align:center;padding:36px 20px">
          <h3 class="tight" style="font-size:20px;font-weight:800">No listings match your current filter</h3>
          <p class="text-sm">Try switching to All week or clearing your search.</p>
          <div style="margin-top:8px"><button class="btn btn-ink btn-sm" id="reset-filters-btn">Reset filters</button></div>
        </div>
      `}

      <div class="recovery-strip">
        <strong>Recovery directories:</strong>
        <a href="${SOCIAL_LINKS.omahaAA}" target="_blank" rel="noopener noreferrer">Omaha AA</a>
        <a href="${SOCIAL_LINKS.omahaNA}" target="_blank" rel="noopener noreferrer">Eastern Nebraska NA</a>
        <a href="${SOCIAL_LINKS.smart}" target="_blank" rel="noopener noreferrer">SMART Recovery</a>
        <a href="${SOCIAL_LINKS.dharma}" target="_blank" rel="noopener noreferrer">Recovery Dharma</a>
      </div>
    </div>
  </section>`;
}

function renderSocial() {
  const city = getCity();
  const subTabs = [
    ['company', 'Looking for company'],
    ['crews', 'Crews'],
    ['milestones', 'Milestones']
  ];

  let body = '';
  if (state.socialSub === 'company') {
    body = `
    <div class="section-head">
      <div>
        <p class="eyebrow eyebrow-sky">Looking for company</p>
        <h1 class="h2" style="font-size:clamp(26px, 3.4vw, 38px)">Nobody has to go alone.</h1>
        <p class="lead">Going to a meeting, a sober dance, or just free tonight? Post it so other sober locals in ${escapeHtml(city.short)} can join you in one tap.</p>
      </div>
      <button class="btn btn-sky" data-open-modal="lfc">+ Post that you are looking</button>
    </div>
    <div class="grid-4">
      ${state.lfc.map(p => {
        const joined = state.joinedLfc.has(p.id);
        const count = p.joined + (joined ? 1 : 0);
        const full = count >= p.size - 1 && !joined;
        return `<article class="card lift">
          <div class="row-gap">
            ${avatarHtml(p.name[0], p.c, 38, '#FFFFFF')}
            <div style="min-width:0">
              <p style="font-size:14px;font-weight:800">${escapeHtml(p.name)}</p>
              <p class="muted">${escapeHtml(p.badge)}</p>
            </div>
          </div>
          <div>
            <p style="font-size:12px;font-weight:800;color:var(--sky)">${escapeHtml(p.ev)}</p>
            <p class="muted">${escapeHtml(p.when)}</p>
          </div>
          <p class="text-sm">${escapeHtml(p.note)}</p>
          <div class="meta-row" style="margin-top:auto;padding-top:12px;border-top:1px solid var(--soft)">
            <span style="font-weight:700;color:var(--ink-2)">${count + 1} of ${p.size} going</span>
            <button class="btn btn-sm ${joined ? 'btn-ink' : full ? 'btn-soft' : 'btn-sky'}" data-join-lfc="${escapeHtml(p.id)}" ${full ? 'disabled' : ''}>${joined ? 'You are in' : full ? 'Full' : `Join ${escapeHtml(p.name)}`}</button>
          </div>
        </article>`;
      }).join('')}
    </div>`;
  } else if (state.socialSub === 'crews') {
    body = `
    <div class="card" style="background:var(--ink);color:#fff;padding:24px;border-color:var(--ink)">
      <div class="section-head" style="margin-bottom:20px">
        <div>
          <p class="eyebrow eyebrow-gold">Crews</p>
          <h1 class="h2" style="color:#fff">Turn strangers into regulars.</h1>
          <p class="lead" style="color:#C9CAD1">Small groups of up to 20 sober locals who plan recurring outings, save seats, and actually show up.</p>
        </div>
        <button class="btn btn-gold" data-view="app" data-sub="people">Open Member App</button>
      </div>
      <div class="grid-4">
        ${state.crews.map(c => `<div class="card-dark">
          <div class="row-between">
            <span class="avatar" style="width:42px;height:42px;border-radius:12px;background:${c.c};font-size:16px">${escapeHtml(c.name[0])}</span>
            <span style="font-size:12px;color:rgba(255,255,255,0.68)">${c.n} of ${c.max}</span>
          </div>
          <div>
            <h3 class="tight" style="font-size:17px;font-weight:800">${escapeHtml(c.name)}</h3>
            <p style="font-size:12px;color:#C9CAD1;margin-top:4px">Next: ${escapeHtml(c.next)}</p>
          </div>
          <div class="meta-row" style="margin-top:auto">
            <span style="font-weight:700;color:${c.seats === 'Crew full' ? 'rgba(255,255,255,0.55)' : 'var(--gold)'}">${escapeHtml(c.seats)}</span>
            <button class="btn btn-sm ${c.seats === 'Crew full' ? 'btn-soft' : 'btn-outline'}" data-crew-action="${escapeHtml(c.id)}">${c.seats === 'Crew full' ? 'Waitlist' : 'Ask to join'}</button>
          </div>
        </div>`).join('')}
      </div>
    </div>`;
  } else {
    body = `
    <div class="split">
      <div class="stack-md">
        <div>
          <p class="eyebrow eyebrow-sun">Milestone celebrations</p>
          <h1 class="h2">Every day counts. Celebrate together.</h1>
          <p class="lead">Add your sober date if you want to. Choose who sees it: only you, friends, crews, or your city.</p>
        </div>
        <div class="milestone-card">
          <div class="milestone-watermark">${logoSvg(170, '#FFC93C', '#FFFFFF')}</div>
          <p class="eyebrow eyebrow-gold">Shareable milestone card</p>
          <p class="display" style="font-size:52px;font-weight:800;margin-top:10px">1 year</p>
          <p style="font-size:14px;color:#C9CAD1;margin-top:6px">Jordan, ${escapeHtml(city.short)}</p>
          <div class="row-gap" style="margin-top:16px">
            ${logoSvg(22, '#FF5A2C', '#FFFFFF')}
            <span style="font-weight:800;font-style:italic">SoberOnly</span>
          </div>
          <div class="row-gap" style="margin-top:16px">
            <button class="btn btn-sm" style="background:#fff;color:var(--ink)" data-toast="Share card opened for Facebook">Share to Facebook</button>
            <button class="btn btn-sm pill-glass" data-toast="Image ready for Instagram stories">Save for Instagram</button>
          </div>
        </div>
      </div>
      <div class="list-card">
        <div class="list-row" style="background:var(--paper)">
          <strong style="font-size:14px">This week in ${escapeHtml(city.short)}</strong>
          <span class="muted">Members who opted in</span>
        </div>
        ${state.milestones.map(m => {
          const mine = state.cheered[m.id];
          return `<div class="list-row">
            <div class="row-gap">
              <span class="milestone-avatar-wrap">${avatarHtml(m.name[0], m.c, 44)}<span class="milestone-badge">${logoSvg(12, '#FF5A2C', '#121318')}</span></span>
              <div>
                <p style="font-size:14px"><strong>${escapeHtml(m.name)}</strong> hit <strong style="color:var(--sun-dark)">${escapeHtml(m.what)}</strong></p>
                <p class="muted">${escapeHtml(m.when)}, ${m.cheers + (mine ? 1 : 0)} cheers</p>
              </div>
            </div>
            <div class="chips">
              ${CHEER_REACTIONS.map(r => `<button class="btn btn-sm ${mine === r ? 'btn-sun' : 'btn-outline'}" data-cheer="${escapeHtml(m.id)}" data-react="${escapeHtml(r)}">${escapeHtml(r)}</button>`).join('')}
            </div>
          </div>`;
        }).join('')}
      </div>
    </div>`;
  }

  return `
  <div class="sub-nav">
    <div class="sub-nav-inner">
      <div class="chips-scroll">
        ${subTabs.map(([k, l]) => `<button class="chip ${state.socialSub === k ? 'active-ink' : ''}" data-social-sub="${k}">${l}</button>`).join('')}
      </div>
      <div class="row-gap">
        <button class="btn btn-sky btn-sm" data-open-modal="lfc">+ Looking for company</button>
      </div>
    </div>
  </div>
  <section class="section" style="padding-top:28px">
    <div class="container">${body}</div>
  </section>`;
}

function renderCities() {
  const city = getCity();
  return `
  <section class="section" style="padding-top:28px">
    <div class="container stack-md">
      <div class="section-head" style="margin-bottom:4px">
        <div>
          <p class="eyebrow eyebrow-sun">Started in Omaha. Expanding nationwide.</p>
          <h1 class="h2" style="font-size:clamp(26px, 3.4vw, 38px)">Your city, or the next one you visit.</h1>
          <p class="lead">Every city runs its own AA, NA, and strictly sober event feeds inside Supabase. New hubs unlock as requests hit ${state.citiesData.goalRequests}.</p>
        </div>
        <div class="row-gap">
          <button class="btn btn-outline btn-sm" data-use-location>Use my location</button>
          <button class="btn btn-ink btn-sm" data-fb-open="City request">Request your city</button>
        </div>
      </div>

      <div class="card" style="${state.visiting ? 'background:var(--sky);color:#fff;border-color:var(--sky)' : ''}">
        <div class="row-between">
          <div style="max-width:600px">
            <p class="eyebrow" style="color:${state.visiting ? 'var(--gold)' : 'var(--sky)'}">Visiting broadcast</p>
            <h2 class="tight" style="font-size:20px;font-weight:800;margin-top:4px">${state.visiting ? `Sober locals in ${escapeHtml(city.short)} know you are visiting` : `Visiting ${escapeHtml(city.short)} soon?`}</h2>
            <p style="font-size:13px;margin-top:4px;color:${state.visiting ? 'rgba(255,255,255,0.88)' : 'var(--ink-2)'}">Let locals and city hosts know you are in town for coffee, a meeting, or a hangout. No GPS tracking.</p>
          </div>
          <input type="checkbox" class="switch" id="visiting-toggle" ${state.visiting ? 'checked' : ''} />
        </div>
      </div>

      <div>
        <p class="eyebrow" style="color:var(--ink-3);margin-bottom:10px">Live hubs (${state.citiesData.liveHubs.length})</p>
        <div class="grid-hubs">
          ${state.citiesData.liveHubs.map(h => `<button class="hub-btn ${h.slug === city.slug ? 'active' : ''}" data-pick-city="${h.slug}">
            <strong style="font-size:14px">${escapeHtml(h.short)}</strong>
            <small>${h.slug === 'omaha-ne' ? `${state.meetings.length}+ plans` : `${h.plans} plans`}</small>
          </button>`).join('')}
        </div>
      </div>

      <div>
        <p class="eyebrow" style="color:var(--ink-3);margin-bottom:10px">Launching next (goal ${state.citiesData.goalRequests})</p>
        <div class="grid-3">
          ${state.citiesData.launchingNext.map(n => {
            const voted = Boolean(state.votes[n.slug]);
            const count = n.votes + (voted ? 1 : 0);
            const pct = Math.min(100, Math.round((count / state.citiesData.goalRequests) * 100));
            return `<div class="card">
              <div class="row-between">
                <strong style="font-size:15px">${escapeHtml(n.name)}</strong>
                <button class="btn btn-sm ${voted ? 'btn-mint' : 'btn-ink'}" data-vote-city="${escapeHtml(n.slug)}">${voted ? 'Requested' : 'Request'}</button>
              </div>
              <div class="progress"><span style="width:${pct}%"></span></div>
              <p class="muted">${count} of ${state.citiesData.goalRequests} requests to launch</p>
            </div>`;
          }).join('')}
        </div>
      </div>
    </div>
  </section>`;
}

function renderDownloadBlock() {
  if (!APP_STORES.live) {
    const label = state.device === 'ios' ? 'iPhone' : state.device === 'android' ? 'Android' : 'iPhone or Android';
    return `<form id="beta-form" class="row-gap" style="max-width:440px">
      <input class="input" id="beta-email" type="email" required placeholder="you@example.com" style="flex:1;min-width:190px;background:rgba(255,255,255,0.1);border-color:rgba(255,255,255,0.22);color:#fff" />
      <button type="submit" class="btn btn-gold">Notify me (${label})</button>
    </form>`;
  }
  const appleIcon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M16.37 12.6c-.02-2.13 1.74-3.15 1.82-3.2-1-1.45-2.54-1.65-3.08-1.67-1.31-.13-2.56.77-3.22.77-.67 0-1.69-.75-2.78-.73-1.43.02-2.75.83-3.49 2.11-1.49 2.58-.38 6.39 1.07 8.48.71 1.02 1.55 2.17 2.66 2.13 1.07-.04 1.47-.69 2.76-.69 1.29 0 1.65.69 2.78.67 1.15-.02 1.88-1.04 2.58-2.07.81-1.19 1.15-2.34 1.17-2.4-.03-.01-2.24-.86-2.27-3.4zM14.25 6.34c.59-.71.99-1.7.88-2.69-.85.03-1.88.57-2.49 1.28-.55.63-1.03 1.64-.9 2.61.95.07 1.92-.48 2.51-1.2z"/></svg>';
  const playIcon = '<svg width="16" height="16" viewBox="0 0 24 24"><path d="M4 2.5 14 12 4 21.5c-.4-.2-.6-.6-.6-1.1V3.6c0-.5.2-.9.6-1.1z" fill="#2F5BEA"/><path d="M17.3 8.8 14 12l3.3 3.2 3.2-1.8c.9-.5.9-1.8 0-2.3z" fill="#FFC93C"/><path d="M4 2.5c.3-.2.8-.2 1.2 0l12.1 6.3L14 12z" fill="#1E7A55"/><path d="M4 21.5 14 12l3.3 3.2-12.1 6.3c-.4.2-.9.2-1.2 0z" fill="#FF5A2C"/></svg>';
  const iosBtn = `<a href="${escapeHtml(APP_STORES.iosUrl)}" class="store-badge">${appleIcon}<span><small>Download on the</small><strong>App Store</strong></span></a>`;
  const androidBtn = `<a href="${escapeHtml(APP_STORES.androidUrl)}" class="store-badge">${playIcon}<span><small>Get it on</small><strong>Google Play</strong></span></a>`;
  if (state.device === 'ios') return iosBtn;
  if (state.device === 'android') return androidBtn;
  const pattern = '1111111100000110111011011101001010110110111010001111101011011000001111111';
  const qrCells = Array.from({ length: 49 }, (_, i) => `<span style="background:${pattern[i % pattern.length] === '1' ? '#121318' : '#fff'}"></span>`).join('');
  return `<div class="row-gap"><div class="qr-box">${qrCells}</div><div class="stack-sm">${iosBtn}${androidBtn}</div></div>`;
}

function renderMemberApp() {
  const city = getCity();
  const founder = isFounder();
  if (state.appSub === 'founder' && !founder) state.appSub = 'people';
  const openCount = state.pendingSubmissions.length + state.inbox.filter(i => !i.done).length;
  const subTabs = [
    ['people', 'People & Chat'],
    ['calendar', 'My Calendar'],
    ['contribute', 'Submit & Digest']
  ];
  if (founder) subTabs.push(['founder', `Founder Desk (${openCount})`]);

  let body = '';
  if (state.appSub === 'people') {
    const interests = ['All', 'Pickleball', 'Coffee', 'Live music', 'Outdoors', 'Board games'];
    const ppl = SEED_PEOPLE.filter(p => state.interestFilter === 'All' || p.interests.includes(state.interestFilter));
    const msgs = state.threads[state.activeThread] || [];
    body = `<div class="split-app">
      <div class="stack-md">
        <div class="card" style="${state.freeTonight ? 'background:var(--mint);color:#fff;border-color:var(--mint)' : ''}">
          <div class="row-between">
            <div>
              <p class="eyebrow" style="color:${state.freeTonight ? 'rgba(255,255,255,0.85)' : 'var(--mint)'}">Free tonight and Go together</p>
              <h2 class="tight" style="font-size:21px;font-weight:800;margin-top:4px">${state.freeTonight ? 'Friends can see you are free until 11 PM' : 'Let friends know you are free tonight'}</h2>
            </div>
            <input type="checkbox" class="switch" id="app-free-toggle" ${state.freeTonight ? 'checked' : ''} />
          </div>
        </div>

        <div class="row-between">
          <h3 class="tight" style="font-size:19px;font-weight:800">Friends in ${escapeHtml(city.short)}</h3>
          <label class="row-gap" style="font-size:12px;font-weight:700;cursor:pointer">
            <span>Discovery</span>
            <input type="checkbox" class="switch" id="app-disc-toggle" ${state.discovery ? 'checked' : ''} />
          </label>
        </div>

        <div class="grid-2">
          ${SEED_PEOPLE.slice(0, 4).map(p => {
            const sent = state.goTogether.has(p.id);
            return `<div class="card">
              <div class="row-gap">${avatarHtml(p.name[0], p.c, 38)}<div><strong>${escapeHtml(p.name)}</strong><p class="muted">${escapeHtml(p.free)}</p></div></div>
              <div class="meta-row" style="margin-top:auto;padding-top:10px;border-top:1px solid var(--soft)">
                <span class="pill pill-soft">${escapeHtml(p.ride)}</span>
                <button class="btn btn-sm ${sent ? 'btn-ink' : 'btn-sun'}" data-go-with="${escapeHtml(p.id)}">${sent ? 'Invite sent' : 'Go together'}</button>
              </div>
            </div>`;
          }).join('')}
        </div>

        <div class="row-between">
          <h3 class="tight" style="font-size:19px;font-weight:800">Find friends by interest</h3>
          <div class="chips-scroll">
            ${interests.map(i => `<button class="chip ${state.interestFilter === i ? 'active-sky' : ''}" data-int-filter="${i}">${i}</button>`).join('')}
          </div>
        </div>

        <div class="stack-sm">
          ${ppl.map(p => {
            const req = state.friendReqs.has(p.id);
            return `<div class="card" style="flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap">
              <div class="row-gap">
                ${avatarHtml(p.name[0], p.c, 38)}
                <div>
                  <div class="row-gap"><strong>${escapeHtml(p.name)}</strong><span class="pill pill-gold-soft">${escapeHtml(p.badge)}</span></div>
                  <p class="muted">${escapeHtml(p.interests.join(', '))}</p>
                </div>
              </div>
              <button class="btn btn-sm ${req ? 'btn-mint' : 'btn-ink'}" data-add-friend="${escapeHtml(p.id)}">${req ? 'Request sent' : 'Add friend'}</button>
            </div>`;
          }).join('')}
        </div>
      </div>

      <aside class="card card-flush sticky-aside">
        <div style="padding:16px 18px;border-bottom:1px solid var(--line)" class="stack-sm">
          <div class="row-between">
            <strong style="font-size:16px">Messages &amp; Plan Chat</strong>
            <div class="row-gap" style="font-size:12px">
              <button class="muted" data-toast="Thread muted">Mute</button>
              <button class="muted" data-toast="Report sent for review">Report</button>
              <button style="color:var(--sun-dark);font-weight:700" data-toast="Member blocked">Block</button>
            </div>
          </div>
          <div class="grid-2" style="gap:8px">
            <button class="btn btn-sm ${state.activeThread === 'plan' ? 'btn-sky' : 'btn-soft'}" data-thread="plan">Candlelight Chat</button>
            <button class="btn btn-sm ${state.activeThread === 'dm' ? 'btn-ink' : 'btn-soft'}" data-thread="dm">Maya (DM)</button>
          </div>
        </div>
        <div class="chat-box">
          ${msgs.map(m => `<div class="bubble ${m.who === 'You' ? 'bubble-out' : 'bubble-in'}">
            <p style="font-size:12px;font-weight:800;margin-bottom:2px;color:${m.who === 'You' ? 'var(--gold)' : 'var(--sky)'}">${escapeHtml(m.who)}</p>
            <p>${escapeHtml(m.text)}</p>
          </div>`).join('')}
        </div>
        <form class="chat-form" id="chat-form">
          <input class="input input-paper" id="chat-input" required placeholder="Write a message" />
          <button type="submit" class="btn btn-sun btn-sm">Send</button>
        </form>
      </aside>
    </div>`;
  } else if (state.appSub === 'calendar') {
    const savedEvents = [];
    for (const id of state.savedIds) {
      const ev = allEvents().find(x => x.id === id);
      if (ev) { savedEvents.push({ id: ev.id, title: ev.title, when: `${formatShortDate(ev.date)} ${formatTime12(ev.time)}`, place: ev.place, date: ev.date, time: ev.time, tag: ev.social || ev.kind, cat: 'social' }); continue; }
      const mt = state.meetings.find(x => x.id === id);
      if (mt) savedEvents.push({ id: mt.id, title: mt.title, when: `${mt.dayName} ${formatTime12(mt.time)}`, place: mt.place, date: localNowParts(city.timeZone).isoDate, time: mt.time, tag: mt.kind, cat: mt.kind });
    }
    body = `<div class="split">
      <div class="stack-md">
        <div class="card">
          <p class="eyebrow eyebrow-sky">Private home group</p>
          <h2 class="tight" style="font-size:21px;font-weight:800">Your home group</h2>
          <p class="muted">Saved privately on your account.</p>
          <select class="select" id="home-group-select">
            ${['Saturday Candlelight, Alano Club', 'Sunday Serenity NA, Primary Purpose Hall', 'Sunrise Attitude Adjustment, Hamilton Club'].map(g => `<option ${state.homeGroup === g ? 'selected' : ''}>${g}</option>`).join('')}
          </select>
          <div class="row-between" style="padding-top:12px;border-top:1px solid var(--soft)">
            <div><strong style="font-size:14px">Calendar alerts</strong><p class="muted">Reminder 60 minutes before saved plans</p></div>
            <input type="checkbox" class="switch" id="cal-alerts-toggle" ${state.calAlerts ? 'checked' : ''} />
          </div>
        </div>
        <div class="card" style="background:var(--ink);color:#fff">
          <p class="eyebrow eyebrow-gold">Sync status</p>
          <p style="font-size:14px;font-weight:700">${state.user ? 'Connected to your Supabase calendar' : 'Preview saved on this device. Sign in to sync across devices.'}</p>
        </div>
      </div>

      <div class="stack-sm">
        <div class="row-between">
          <h2 class="tight" style="font-size:24px;font-weight:800">My Calendar (${savedEvents.length})</h2>
          <button class="btn btn-outline btn-sm" data-view="explore">+ Add plans</button>
        </div>
        ${savedEvents.length ? savedEvents.map(ev => {
          const rep = state.weeklyIds.has(ev.id);
          return `<div class="card">
            <div class="meta-row">
              <span class="pill ${catPillClass(ev.cat)}">${escapeHtml(ev.tag)}</span>
              <span class="muted">${escapeHtml(ev.when)}</span>
            </div>
            <h3 class="tight" style="font-size:17px;font-weight:800">${escapeHtml(ev.title)}</h3>
            <p class="text-sm">${escapeHtml(ev.place)}</p>
            <div class="row-gap" style="margin-top:6px">
              <button class="btn btn-sm ${rep ? 'btn-mint' : 'btn-outline'}" data-toggle-weekly="${escapeHtml(ev.id)}">${rep ? 'Repeats weekly' : 'Repeat weekly'}</button>
              <button class="btn btn-sm btn-ink" data-ics-saved="${escapeHtml(ev.id)}">Download .ics</button>
              <button class="btn-danger-ghost" data-remove-saved="${escapeHtml(ev.id)}">Remove</button>
            </div>
          </div>`;
        }).join('') : `<div class="card"><p class="text-sm">No saved plans yet. Tap Save on any event or meeting to add it here.</p></div>`}
      </div>
    </div>`;
  } else if (state.appSub === 'contribute') {
    body = `<div class="stack-md" style="gap:32px">
      <div class="split" id="submit-section">
        <div>
          <p class="eyebrow eyebrow-mint">Community event submissions</p>
          <h2 class="h2">Know something sober happening? Add it.</h2>
          <p class="lead">Every submission passes our sober only guardrail review before going live. Organizers can request verification to manage their listings.</p>
          <ol class="steps-list">
            <li><span class="step-num" style="background:var(--ink);color:#fff">1</span><div><strong style="font-size:14px">Submit details</strong><p class="muted">Include time, venue, and an official link.</p></div></li>
            <li><span class="step-num" style="background:var(--gold);color:var(--ink)">2</span><div><strong style="font-size:14px">Guardrail review</strong><p class="muted">Automated alcohol check plus moderator review.</p></div></li>
            <li><span class="step-num" style="background:var(--mint);color:#fff">3</span><div><strong style="font-size:14px">Published live</strong><p class="muted">Shows up across the city feed and future apps.</p></div></li>
          </ol>
        </div>
        <form id="submit-event-form" class="card" style="padding:22px;gap:14px">
          <label class="field">Event name<input class="input" id="sub-title" required placeholder="Example: Friday Sober Bowling Night" /></label>
          <div class="grid-2">
            <label class="field">Date<input class="input" id="sub-date" type="date" required value="2027-01-08" /></label>
            <label class="field">Time<input class="input" id="sub-time" type="time" required value="19:00" /></label>
          </div>
          <div class="grid-2">
            <label class="field">Category
              <select class="select" id="sub-cat">
                <option value="social">Sober social</option>
                <option value="activity">Activity</option>
                <option value="meeting">Recovery meeting</option>
                <option value="faith">Faith based</option>
              </select>
            </label>
            <label class="field">Venue<input class="input" id="sub-place" required placeholder="Venue name and street" /></label>
          </div>
          <label class="field">Organizer link<input class="input" id="sub-url" type="url" placeholder="https://" /></label>
          <label class="check-row"><input type="checkbox" required /> <span>This event is strictly alcohol free. No bar, no BYOB, no alcohol vendors.</span></label>
          <label class="check-row"><input type="checkbox" id="sub-org" /> <span>I represent the organizer and want to claim this listing.</span></label>
          <button type="submit" class="btn btn-mint btn-block">Submit for review</button>
        </form>
      </div>

      <div class="split-even" id="digest-section" style="align-items:center;padding-top:24px;border-top:1px solid var(--line)">
        <div class="stack-md">
          <div>
            <p class="eyebrow eyebrow-sky">Weekly digest</p>
            <h2 class="h2">Your sober week, in one email.</h2>
            <p class="lead">Pick your interests and preferred day. Powered by Supabase Edge Functions and Resend.</p>
          </div>
          <div class="chips">
            ${DIGEST_INTERESTS.filter(i => state.faithEnabled || i !== 'Faith').map(i =>
              `<button class="chip ${state.digestInterests.has(i) ? 'active-sky' : ''}" data-digest-int="${i}">${i}</button>`
            ).join('')}
          </div>
          <form id="digest-form" class="row-gap" style="align-items:stretch">
            <select class="select" id="digest-day" style="max-width:170px">
              ${['Sunday morning', 'Thursday evening', 'Friday noon'].map(d => `<option ${state.digestDay === d ? 'selected' : ''}>${d}</option>`).join('')}
            </select>
            <input class="input" id="digest-email" type="email" required placeholder="you@example.com" style="flex:1;min-width:170px" />
            <button type="submit" class="btn btn-ink">Subscribe</button>
          </form>
        </div>
        <div class="digest-preview">
          <div class="meta-row" style="padding:12px 18px;border-bottom:1px solid var(--line);color:var(--ink-3)">
            <span>From: SoberOnly</span>
            <span>${escapeHtml(state.digestDay)}</span>
          </div>
          <div style="padding:20px" class="stack-md">
            <div class="row-gap">${logoSvg(24, '#FF5A2C', '#121318')}<strong style="font-style:italic">SoberOnly</strong></div>
            <h3 class="tight" style="font-size:22px;font-weight:800">Your ${escapeHtml(city.short)} week</h3>
            <div class="digest-stats">
              <div class="digest-stat" style="background:var(--sun-soft)"><strong style="color:var(--sun-dark)">14</strong><span>new plans</span></div>
              <div class="digest-stat" style="background:var(--sky-soft)"><strong style="color:var(--sky-dark)">6</strong><span>friends out</span></div>
              <div class="digest-stat" style="background:var(--mint-soft)"><strong style="color:var(--mint)">3</strong><span>milestones</span></div>
            </div>
            <div class="stack-sm">
              ${(() => {
                const pool = [
                  { k: 'Nightlife', t: 'NYE Soul Orbit', s: '4 friends going, Thu 7:30 PM' },
                  { k: 'Coffee', t: 'Sunday Espresso & Mocktails', s: 'Maya and 14 others, Sun 11 AM' },
                  { k: 'Outdoors', t: 'First Day Hike', s: 'Mahoney State Park, Fri 1 PM' },
                  { k: 'Games', t: 'Game Night Regulars', s: 'Crew outing, Thu 7 PM' },
                  { k: 'Fitness', t: 'Saturday Sober Pickleball', s: '12 going, Sat 10:30 AM' },
                  { k: 'Music', t: 'Sober Concert Squad', s: 'Jan 9 show, 5 seats left' },
                  { k: 'Meetings', t: 'Saturday Candlelight', s: 'Home group, 3 looking for company' },
                  { k: 'Faith', t: 'Celebrate Recovery Night', s: 'Thu 7 PM, 22 going' }
                ];
                const picks = pool.filter(p => state.digestInterests.has(p.k)).slice(0, 3);
                return (picks.length ? picks : pool.slice(0, 2)).map(p => `<div class="meta-row" style="padding:10px 12px;border:1px solid var(--line);border-radius:12px"><div style="min-width:0"><strong style="font-size:13px;display:block" class="truncate">${escapeHtml(p.t)}</strong><span class="muted">${escapeHtml(p.s)}</span></div><span class="pill pill-sky">${escapeHtml(p.k)}</span></div>`).join('');
              })()}
              <div class="row-gap" style="padding:11px 12px;border-radius:12px;background:var(--sun-soft)">
                ${logoSvg(20, '#FF5A2C', '#121318')}
                <span style="font-size:12px;color:var(--ink)"><strong>Jordan</strong> celebrates 1 year tomorrow. Send a cheer.</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div style="padding-top:24px;border-top:1px solid var(--line)">
        <div class="section-head-inline">
          <div>
            <p class="eyebrow eyebrow-sky">Facebook community</p>
            <h2 class="h2-sm">Join the conversation.</h2>
          </div>
          <a href="${SOCIAL_LINKS.facebook}" target="_blank" rel="noopener noreferrer" class="btn btn-sky btn-sm">Follow SoberOnly</a>
        </div>
        <div class="grid-3">
          ${SEED_FB_POSTS.map(p => `<article class="card lift">
            <div class="row-gap">
              <span class="avatar" style="width:36px;height:36px;background:var(--ink)">${logoSvg(22, '#FF5A2C', '#FFFFFF')}</span>
              <div><strong style="font-size:14px">SoberOnly</strong><p class="muted">${escapeHtml(p.when)}, Facebook</p></div>
            </div>
            <h3 class="tight" style="font-size:16px;font-weight:800">${escapeHtml(p.title)}</h3>
            <p class="text-sm">${escapeHtml(p.body)}</p>
            <div class="meta-row" style="margin-top:auto;padding-top:10px;border-top:1px solid var(--soft)">
              <span class="muted">${p.likes} likes, ${p.comments} comments</span>
              <a href="${SOCIAL_LINKS.facebook}" target="_blank" rel="noopener noreferrer" style="font-weight:700;color:var(--sky)">View post</a>
            </div>
          </article>`).join('')}
        </div>
      </div>
    </div>`;
  } else if (state.appSub === 'founder' && founder) {
    body = `<div class="stack-md">
      <div class="card" style="${state.backupReviewer ? 'background:var(--mint-soft);border-color:#9fd3bc' : 'background:var(--amber-soft);border-color:#e5c37a'}">
        <div class="row-between">
          <div>
            <p class="eyebrow" style="color:${state.backupReviewer ? 'var(--mint)' : 'var(--amber)'}">Founder Desk</p>
            <h2 class="tight" style="font-size:21px;font-weight:800;margin-top:4px">${state.backupReviewer ? 'Backup reviewer coverage active (30 days)' : 'Founder only. No backup reviewer active.'}</h2>
          </div>
          <input type="checkbox" class="switch" id="backup-toggle" ${state.backupReviewer ? 'checked' : ''} />
        </div>
      </div>

      <div class="split-even">
        <div class="stack-sm">
          <h3 class="tight" style="font-size:19px;font-weight:800">Event submissions (${state.pendingSubmissions.length})</h3>
          ${state.pendingSubmissions.length ? state.pendingSubmissions.map(sub => `<div class="card">
            <div class="meta-row"><span class="pill pill-amber">Pending review</span><span class="muted">${escapeHtml(sub.date)} ${escapeHtml(sub.time)}</span></div>
            <h4 class="tight" style="font-size:16px;font-weight:800">${escapeHtml(sub.title)}</h4>
            <p class="text-sm">${escapeHtml(sub.place)}, ${escapeHtml(sub.city || city.short)}</p>
            <div class="row-gap" style="margin-top:6px">
              <button class="btn btn-mint btn-sm" data-approve-sub="${escapeHtml(sub.id)}">Approve &amp; publish</button>
              <button class="btn btn-outline btn-sm" data-decline-sub="${escapeHtml(sub.id)}">Decline</button>
            </div>
          </div>`).join('') : `<div class="card"><p class="muted">No pending submissions. Submit one from Submit &amp; Digest to test this queue.</p></div>`}

          <div class="card">
            <div class="meta-row"><span class="pill pill-sky">Organizer claim</span><span class="muted">${state.orgVerified ? 'Verified' : 'Waiting'}</span></div>
            <strong>The Church Arthouse, NYE Soul Orbit</strong>
            <p class="text-sm">Requested verified editor access to keep hours and ticket notes accurate.</p>
            <button class="btn btn-sm ${state.orgVerified ? 'btn-mint' : 'btn-ink'}" id="org-verify-btn">${state.orgVerified ? 'Editor access approved' : 'Approve editor access'}</button>
          </div>
        </div>

        <div class="stack-sm">
          <h3 class="tight" style="font-size:19px;font-weight:800">Feedback, bugs &amp; city requests (${state.inbox.filter(i => !i.done).length} open)</h3>
          ${state.inbox.map(item => `<div class="card" style="${item.done ? 'opacity:0.6' : ''}">
            <div class="meta-row">
              <span class="pill ${item.type === 'Bug report' ? 'pill-sun' : 'pill-soft'}">${escapeHtml(item.type)}</span>
              <span class="muted">${escapeHtml(item.ctx)}</span>
            </div>
            <p class="text-sm" style="color:var(--ink)">${escapeHtml(item.text)}</p>
            <div style="text-align:right">
              <button class="btn btn-sm ${item.done ? 'btn-mint' : 'btn-ink'}" data-resolve-inbox="${escapeHtml(item.id)}">${item.done ? 'Resolved' : 'Resolve'}</button>
            </div>
          </div>`).join('')}

          <div class="card">
            <h4 class="tight" style="font-size:16px;font-weight:800">Live Supabase backend status</h4>
            <p class="muted">Project: rgxzfzodlcjdmlsckihp.supabase.co</p>
            <p class="text-sm">${state.supabaseLive ? `Connected. ${state.liveEvents.length} live sober events loaded, ${state.filteredByGuardrail} mixed alcohol rows blocked automatically.` : 'Using local baseline meetings while offline.'}</p>
          </div>
        </div>
      </div>
    </div>`;
  }

  const memberName = state.profile?.display_name || (state.user?.email ? state.user.email.split('@')[0] : 'Member');
  return `
  <div class="sub-nav">
    <div class="sub-nav-inner" style="flex-direction:column;align-items:stretch;gap:10px">
      <div class="row-between" style="flex-wrap:nowrap">
        <div class="row-gap" style="flex-wrap:nowrap;min-width:0">
          <strong class="tight" style="font-size:17px">Member App</strong>
          ${state.user ? `<span class="pill pill-mint truncate">${escapeHtml(memberName)}</span>` : ''}
        </div>
        ${state.user
          ? `<button class="btn btn-sky btn-sm" data-open-modal="lfc">+ Looking for company</button>`
          : `<button class="btn btn-ink btn-sm" data-auth-open="login">Sign in</button>`}
      </div>
      <div class="chips-scroll">
        ${subTabs.map(([k, l]) => `<button class="chip ${state.appSub === k ? 'active-ink' : ''}" data-app-sub="${k}">${l}</button>`).join('')}
      </div>
    </div>
  </div>
  <section class="section" style="padding-top:24px">
    <div class="container">${body}</div>
  </section>`;
}

function renderFooter() {
  return `<footer class="site-footer">
    <div class="container footer-grid">
      <div class="footer-col footer-brand">
        <div class="row-gap">${logoSvg(24, '#FF5A2C', '#121318')}<strong style="font-style:italic;font-size:18px;margin:0">SoberOnly</strong></div>
        <p class="text-sm" style="max-width:280px">The strictly sober social network. Started in Omaha, expanding nationwide.</p>
        <a href="mailto:${SOCIAL_LINKS.email}" class="muted">${SOCIAL_LINKS.email}</a>
      </div>
      <div class="footer-col">
        <strong>Explore</strong>
        <button data-view="explore">Schedule &amp; meetings</button>
        <button data-view="social" data-sub="company">Looking for company</button>
        <button data-view="social" data-sub="crews">Crews</button>
        <button data-view="app" data-sub="contribute">Submit an event</button>
      </div>
      <div class="footer-col">
        <strong>Meetings</strong>
        <a href="${SOCIAL_LINKS.omahaAA}" target="_blank" rel="noopener noreferrer">Omaha AA</a>
        <a href="${SOCIAL_LINKS.omahaNA}" target="_blank" rel="noopener noreferrer">Eastern Nebraska NA</a>
        <a href="${SOCIAL_LINKS.smart}" target="_blank" rel="noopener noreferrer">SMART Recovery</a>
        <a href="${SOCIAL_LINKS.dharma}" target="_blank" rel="noopener noreferrer">Recovery Dharma</a>
      </div>
      <div class="footer-col">
        <strong>Help &amp; Legal</strong>
        <button data-fb-open="Feedback">Feedback</button>
        <button data-fb-open="Bug report">Report a bug</button>
        <button data-legal-open="privacy">Privacy</button>
        <button data-legal-open="guidelines">Community guidelines</button>
        <a href="${SOCIAL_LINKS.youtube}" target="_blank" rel="noopener noreferrer">YouTube</a>
      </div>
    </div>
    <div class="footer-bottom">SoberOnly, 18+, strictly alcohol free. Powered by Supabase and Resend.</div>
  </footer>`;
}

function renderBottomNav() {
  const tabs = [
    ['home', 'Home', '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'],
    ['explore', 'Explore', '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'],
    ['social', 'Social', '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>'],
    ['cities', 'Cities', '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>'],
    ['app', 'App', '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>']
  ];
  return `<nav class="bottom-nav" aria-label="Main navigation">
    <div class="bottom-nav-inner">
      ${tabs.map(([key, label, path]) => `
        <button data-view="${key}" class="${state.view === key ? 'active' : ''}" aria-current="${state.view === key ? 'page' : 'false'}">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>
          <span>${label}</span>
        </button>
      `).join('')}
    </div>
  </nav>`;
}

function renderDrawer() {
  if (!state.drawerOpen) return '';
  const displayName = state.profile?.display_name || (state.user?.email ? state.user.email.split('@')[0] : 'Member');
  const openCount = state.pendingSubmissions.length + state.inbox.filter(i => !i.done).length;
  return `<div class="drawer-backdrop" data-close-drawer-backdrop>
    <aside class="drawer-panel" role="dialog" aria-modal="true" aria-label="Menu">
      <div class="drawer-head">
        <div class="row-gap">${logoSvg(24, '#FF5A2C', '#121318')}<strong style="font-style:italic;font-size:18px">SoberOnly</strong></div>
        <button class="icon-close" data-close-drawer aria-label="Close menu">×</button>
      </div>
      <div class="drawer-body">
        <div class="drawer-group">
          <p class="drawer-group-label">Account</p>
          ${state.user ? `
            <div class="card card-paper" style="padding:12px;gap:8px;margin:0 4px 6px">
              <strong style="font-size:14px">${escapeHtml(displayName)}</strong>
              <span class="muted truncate">${escapeHtml(state.user.email || '')}</span>
              <div class="row-gap" style="margin-top:4px">
                <button class="btn btn-sm btn-ink" data-view="app" data-sub="calendar">My Calendar</button>
                <button class="btn btn-sm btn-outline" data-signout>Sign out</button>
              </div>
            </div>
          ` : `
            <div class="grid-2-always" style="padding:0 4px">
              <button class="btn btn-outline btn-sm" data-drawer-auth="login">Sign in</button>
              <button class="btn btn-ink btn-sm" data-drawer-auth="join">Join free</button>
            </div>
          `}
        </div>

        <div class="drawer-group">
          <p class="drawer-group-label">Navigate</p>
          <button class="drawer-item ${state.view === 'home' ? 'active' : ''}" data-view="home"><span>Home</span></button>
          <button class="drawer-item ${state.view === 'explore' ? 'active' : ''}" data-view="explore"><span>Explore schedule</span></button>
          <button class="drawer-item ${state.view === 'social' && state.socialSub === 'company' ? 'active' : ''}" data-view="social" data-sub="company"><span>Looking for company</span></button>
          <button class="drawer-item ${state.view === 'social' && state.socialSub === 'crews' ? 'active' : ''}" data-view="social" data-sub="crews"><span>Crews</span></button>
          <button class="drawer-item ${state.view === 'social' && state.socialSub === 'milestones' ? 'active' : ''}" data-view="social" data-sub="milestones"><span>Milestones</span></button>
          <button class="drawer-item ${state.view === 'cities' ? 'active' : ''}" data-view="cities"><span>Cities</span><span class="pill pill-soft">${state.citiesData.liveHubs.length} live</span></button>
        </div>

        <div class="drawer-group">
          <p class="drawer-group-label">Shortcuts</p>
          <button class="drawer-item" data-view="app" data-sub="contribute"><span>Submit an event</span></button>
          <button class="drawer-item" data-view="app" data-sub="contribute" data-scroll="digest-section"><span>Weekly digest</span></button>
          <button class="drawer-item" data-view="app" data-sub="people"><span>People &amp; Chat</span></button>
          ${isFounder() ? `<button class="drawer-item" data-view="app" data-sub="founder"><span>Founder Desk</span><span class="pill pill-amber">${openCount}</span></button>` : ''}
          <button class="drawer-item" data-go-download><span>Mobile apps beta</span></button>
          <a class="drawer-item" href="${SOCIAL_LINKS.facebook}" target="_blank" rel="noopener noreferrer"><span>Facebook community</span></a>
        </div>

        <div class="drawer-group">
          <p class="drawer-group-label">Support</p>
          <button class="drawer-item" data-drawer-fb="Feedback"><span>Send feedback</span></button>
          <button class="drawer-item" data-drawer-fb="Bug report"><span>Report a bug</span></button>
          <button class="drawer-item" data-drawer-fb="City request"><span>Request a city</span></button>
          <button class="drawer-item" data-drawer-legal="privacy"><span>Privacy</span></button>
          <button class="drawer-item" data-drawer-legal="guidelines"><span>Community guidelines</span></button>
        </div>
      </div>
    </aside>
  </div>`;
}

function renderModal() {
  if (!state.modal) return '';
  const closeBtn = `<button class="icon-close" data-close-modal aria-label="Close modal">×</button>`;

  if (state.modal === 'city') {
    const q = state.citySearch.trim().toLowerCase();
    const live = state.citiesData.liveHubs.filter(h => !q || h.name.toLowerCase().includes(q));
    const next = state.citiesData.launchingNext.filter(n => !q || n.name.toLowerCase().includes(q));
    return `<div class="modal-backdrop" data-backdrop>
      <div class="modal-card wide" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div><p class="eyebrow eyebrow-sun">Nationwide city framework</p><h2 class="tight" style="font-size:24px;font-weight:800;margin-top:4px">Choose your city</h2></div>
          ${closeBtn}
        </div>
        <div class="modal-body">
          <div class="row-gap">
            <input class="input input-paper" id="city-search-input" type="search" value="${escapeHtml(state.citySearch)}" placeholder="Search any U.S. city" style="flex:1" />
            <button class="btn btn-ink" data-use-location>Use my location</button>
          </div>
          <p class="eyebrow" style="color:var(--ink-3)">Live hubs</p>
          <div class="grid-2">
            ${live.map(h => `<button class="hub-btn ${h.slug === state.citySlug ? 'active' : ''}" data-pick-city="${h.slug}">
              <div class="row-between"><strong>${escapeHtml(h.name)}</strong>${h.tier === 'Flagship' ? `<span class="pill pill-sun">Flagship</span>` : ''}</div>
              <small>${h.plans} plans, ${h.freeTonight} free tonight</small>
            </button>`).join('')}
          </div>
          <p class="eyebrow" style="color:var(--ink-3);margin-top:6px">Launching next</p>
          <div class="stack-sm">
            ${next.map(n => {
              const voted = Boolean(state.votes[n.slug]);
              const count = n.votes + (voted ? 1 : 0);
              const pct = Math.min(100, Math.round((count / state.citiesData.goalRequests) * 100));
              return `<div class="card" style="padding:14px;flex-direction:row;align-items:center;gap:12px">
                <div style="flex:1;min-width:0">
                  <div class="meta-row"><strong>${escapeHtml(n.name)}</strong><span class="muted">${count} of ${state.citiesData.goalRequests}</span></div>
                  <div class="progress" style="margin-top:6px"><span style="width:${pct}%"></span></div>
                </div>
                <button class="btn btn-sm ${voted ? 'btn-mint' : 'btn-ink'}" data-vote-city="${escapeHtml(n.slug)}">${voted ? 'Requested' : 'Request'}</button>
              </div>`;
            }).join('')}
          </div>
        </div>
      </div>
    </div>`;
  }

  if (state.modal === 'lfc') {
    const events = allEvents();
    return `<div class="modal-backdrop" data-backdrop>
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div><h2 class="tight" style="font-size:20px;font-weight:800">I am looking for company</h2><p class="muted">Post for sober locals in ${escapeHtml(getCity().short)}.</p></div>
          ${closeBtn}
        </div>
        <form class="modal-body" id="lfc-form">
          <label class="field">Going to
            <select class="select" id="lfc-event">
              <option value="Open to anything">Open to anything tonight</option>
              ${events.map(e => `<option ${state.lfcPresetEvent === e.title ? 'selected' : ''} value="${escapeHtml(e.title)}">${escapeHtml(e.title)}</option>`).join('')}
            </select>
          </label>
          <label class="field">Short note<input class="input input-paper" id="lfc-note" required maxlength="140" placeholder="Example: Meet at the front door 10 minutes early?" /></label>
          <div class="grid-2">
            <label class="field">Group size
              <select class="select" id="lfc-size"><option value="2">Just one person</option><option value="4" selected>Up to 4</option><option value="6">Up to 6</option></select>
            </label>
            <label class="field">Your first name<input class="input input-paper" id="lfc-name" required value="${escapeHtml(state.profile?.display_name || '')}" placeholder="Example: Alex" /></label>
          </div>
          <p class="muted">Every plan must be strictly alcohol free. Posts expire automatically after the plan ends.</p>
          <button type="submit" class="btn btn-sky btn-block">Post to Looking for company</button>
        </form>
      </div>
    </div>`;
  }

  if (state.modal === 'fb') {
    const city = getCity();
    return `<div class="modal-backdrop" data-backdrop>
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-head">
          <h2 class="tight" style="font-size:20px;font-weight:800">Send feedback</h2>
          ${closeBtn}
        </div>
        <form class="modal-body" id="fb-form">
          <div class="grid-2" style="gap:8px">
            ${['Feedback', 'Bug report', 'City request', 'Listing correction'].map(t =>
              `<button type="button" class="btn btn-sm ${state.fbType === t ? 'btn-ink' : 'btn-outline'}" data-fb-type="${t}">${t}</button>`
            ).join('')}
          </div>
          <label class="field">Details<textarea class="textarea input-paper" id="fb-text" rows="4" required placeholder="Share your idea, bug, city, or listing update"></textarea></label>
          <div class="meta-row" style="padding:10px 12px;border-radius:12px;background:var(--paper);border:1px solid var(--line)">
            <span class="muted">Attached automatically</span>
            <strong style="font-size:12px">${escapeHtml(city.short)}, ${escapeHtml(state.device)}</strong>
          </div>
          <button type="submit" class="btn btn-sun btn-block">Send to review team</button>
        </form>
      </div>
    </div>`;
  }

  if (state.modal === 'auth') {
    const isJoin = state.authTab === 'join';
    const isReset = state.authTab === 'reset';
    return `<div class="modal-backdrop" data-backdrop>
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div class="chips">
            <button class="chip ${!isJoin && !isReset ? 'active-ink' : ''}" data-auth-tab="login">Sign in</button>
            <button class="chip ${isJoin ? 'active-ink' : ''}" data-auth-tab="join">Join free</button>
          </div>
          ${closeBtn}
        </div>
        <form class="modal-body" id="auth-form">
          <div>
            <h2 class="tight" style="font-size:22px;font-weight:800">${isReset ? 'Reset password' : isJoin ? 'Join SoberOnly' : 'Welcome back'}</h2>
            <p class="muted" style="margin-top:4px">${isReset ? 'We will send a secure link via Supabase.' : 'Uses your real SoberOnly Supabase account.'}</p>
          </div>
          <label class="field">Email<input class="input input-paper" id="auth-email" type="email" required placeholder="you@example.com" /></label>
          ${isReset ? '' : `<label class="field">Password<input class="input input-paper" id="auth-password" type="password" required minlength="8" placeholder="Your password" /></label>`}
          ${isJoin ? `<label class="check-row"><input type="checkbox" required /> <span>I am 18 or older and agree to the Community guidelines and Privacy notice.</span></label>` : ''}
          <button type="submit" class="btn btn-sun btn-block">${isReset ? 'Send reset email' : isJoin ? 'Create account' : 'Sign in'}</button>
          ${!isJoin && !isReset ? `<button type="button" class="muted" style="text-align:center;text-decoration:underline" data-auth-tab="reset">Forgot password?</button>` : ''}
        </form>
      </div>
    </div>`;
  }

  if (state.modal === 'legal') {
    const isPriv = state.legalTab === 'privacy';
    return `<div class="modal-backdrop" data-backdrop>
      <div class="modal-card wide" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div class="chips">
            <button class="chip ${isPriv ? 'active-ink' : ''}" data-legal-tab="privacy">Privacy notice</button>
            <button class="chip ${!isPriv ? 'active-ink' : ''}" data-legal-tab="guidelines">Community guidelines</button>
          </div>
          ${closeBtn}
        </div>
        <div class="modal-body text-sm" style="line-height:1.6">
          ${isPriv ? `
            <p>SoberOnly is powered by Supabase for accounts, profiles, calendars, crews, and moderation, and Resend for account and digest email.</p>
            <p>Your Home Group and My Calendar remain private. You control whether Discovery is turned on, and you can export or delete your account inside the Member App anytime.</p>
            <p>Location lookups for nearest city run only in your browser when you click Use my location. No GPS history is stored.</p>
          ` : `
            <p><strong>1. Strictly alcohol free.</strong> Every event, hangout, and submission must be free of alcohol, bars, breweries, and BYOB.</p>
            <p><strong>2. Respect recovery and anonymity.</strong> Never share someone else's attendance, sober date, or story without permission.</p>
            <p><strong>3. Be welcoming and safe.</strong> Adults 18+ only. Use Report and Block if anyone crosses a boundary.</p>
          `}
        </div>
      </div>
    </div>`;
  }

  return '';
}

function render() {
  const root = document.getElementById('app');
  const activeSearch = document.activeElement?.id;
  const searchCursor = document.activeElement?.selectionStart;

  let mainHtml = '';
  if (state.view === 'home') mainHtml = renderHome();
  else if (state.view === 'explore') mainHtml = renderExplore();
  else if (state.view === 'social') mainHtml = renderSocial();
  else if (state.view === 'cities') mainHtml = renderCities();
  else mainHtml = renderMemberApp();

  root.innerHTML = `
    ${renderHeader()}
    <div class="app-body">
      ${state.view === 'home' ? renderBanner() : ''}
      <main>
        ${mainHtml}
      </main>
      ${renderFooter()}
    </div>
    ${renderBottomNav()}
    ${renderDrawer()}
    ${renderModal()}
    <div id="so-toast" class="toast" role="status" aria-live="polite"><span class="toast-dot"></span><span id="so-toast-msg"></span></div>
  `;

  bindEvents();

  if (activeSearch === 'schedule-search' || activeSearch === 'city-search-input') {
    const el = document.getElementById(activeSearch);
    if (el) {
      el.focus();
      try { el.setSelectionRange(searchCursor, searchCursor); } catch { /* ignore */ }
    }
  }
}

function bindEvents() {
  const on = (selector, evt, fn) => {
    document.querySelectorAll(selector).forEach(el => el.addEventListener(evt, fn));
  };

  on('[data-dismiss-banner]', 'click', () => { state.bannerDismissed = true; render(); });
  on('[data-view]', 'click', e => {
    const view = e.currentTarget.dataset.view;
    const sub = e.currentTarget.dataset.sub || null;
    const scrollTarget = e.currentTarget.dataset.scroll || null;
    setView(view, sub, scrollTarget);
  });
  on('[data-go-download]', 'click', () => setView('home', null, 'download'));
  on('[data-social-sub]', 'click', e => { state.socialSub = e.currentTarget.dataset.socialSub; render(); scrollToTopInstant(); });

  on('[data-toggle-drawer]', 'click', () => { state.drawerOpen = !state.drawerOpen; render(); });
  on('[data-close-drawer]', 'click', () => { state.drawerOpen = false; render(); });
  on('[data-close-drawer-backdrop]', 'click', e => { if (e.target === e.currentTarget) { state.drawerOpen = false; render(); } });
  on('[data-drawer-auth]', 'click', e => { state.drawerOpen = false; state.authTab = e.currentTarget.dataset.drawerAuth; state.modal = 'auth'; render(); });
  on('[data-drawer-fb]', 'click', e => { state.drawerOpen = false; state.fbType = e.currentTarget.dataset.drawerFb; state.modal = 'fb'; render(); });
  on('[data-drawer-legal]', 'click', e => { state.drawerOpen = false; state.legalTab = e.currentTarget.dataset.drawerLegal; state.modal = 'legal'; render(); });

  on('[data-open-modal]', 'click', e => {
    state.modal = e.currentTarget.dataset.openModal;
    state.lfcPresetEvent = '';
    render();
  });
  on('[data-auth-open]', 'click', e => {
    state.authTab = e.currentTarget.dataset.authOpen;
    state.modal = 'auth';
    render();
  });
  on('[data-auth-tab]', 'click', e => { state.authTab = e.currentTarget.dataset.authTab; render(); });
  on('[data-fb-open]', 'click', e => { state.fbType = e.currentTarget.dataset.fbOpen; state.modal = 'fb'; render(); });
  on('[data-fb-type]', 'click', e => { state.fbType = e.currentTarget.dataset.fbType; render(); });
  on('[data-legal-open]', 'click', e => { state.legalTab = e.currentTarget.dataset.legalOpen; state.modal = 'legal'; render(); });
  on('[data-legal-tab]', 'click', e => { state.legalTab = e.currentTarget.dataset.legalTab; render(); });
  on('[data-close-modal]', 'click', () => { state.modal = null; render(); });
  on('[data-backdrop]', 'click', e => { if (e.target === e.currentTarget) { state.modal = null; render(); } });
  on('[data-toast]', 'click', e => showToast(e.currentTarget.dataset.toast));

  on('[data-pick-city]', 'click', e => {
    state.citySlug = e.currentTarget.dataset.pickCity;
    saveLocal('so_city', state.citySlug);
    state.modal = null;
    state.limit = 12;
    render();
    showToast(`Now showing ${getCity().name}`);
  });

  on('[data-vote-city]', 'click', async e => {
    const slug = e.currentTarget.dataset.voteCity;
    state.votes[slug] = !state.votes[slug];
    saveLocal('so_votes', state.votes);
    if (state.votes[slug]) {
      await insertV3Row('city_requests', { city_slug: slug, user_id: state.user?.id || null });
      showToast('City request counted.');
    }
    render();
  });

  on('[data-period]', 'click', e => { state.period = e.currentTarget.dataset.period; state.limit = 12; render(); });
  on('[data-cat]', 'click', e => { state.category = e.currentTarget.dataset.cat; state.limit = 12; render(); });
  const searchEl = document.getElementById('schedule-search');
  if (searchEl) searchEl.addEventListener('input', e => { state.search = e.target.value; state.limit = 12; render(); });
  const citySearchEl = document.getElementById('city-search-input');
  if (citySearchEl) citySearchEl.addEventListener('input', e => { state.citySearch = e.target.value; render(); });
  on('[data-use-location]', 'click', () => {
    if (!navigator.geolocation) return showToast('Location is not available in this browser');
    navigator.geolocation.getCurrentPosition(pos => {
      const nearest = nearestHub(pos.coords.latitude, pos.coords.longitude, state.citiesData.liveHubs);
      state.citySlug = nearest.slug;
      saveLocal('so_city', state.citySlug);
      state.modal = null;
      render();
      showToast(`Nearest hub selected: ${nearest.name}`);
    }, () => showToast('Location permission declined'));
  });

  const faithToggle = document.getElementById('faith-toggle');
  if (faithToggle) faithToggle.addEventListener('change', e => {
    state.faithEnabled = e.target.checked;
    saveLocal('so_faith', state.faithEnabled);
    if (!state.faithEnabled && state.category === 'faith') state.category = 'all';
    render();
    showToast(state.faithEnabled ? 'Faith listings turned on' : 'Faith listings hidden');
  });

  const showMoreBtn = document.getElementById('show-more-btn');
  if (showMoreBtn) showMoreBtn.addEventListener('click', () => { state.limit += 18; render(); });
  const resetBtn = document.getElementById('reset-filters-btn');
  if (resetBtn) resetBtn.addEventListener('click', () => { state.period = 'week'; state.category = 'all'; state.search = ''; render(); });

  on('[data-save-item]', 'click', async e => {
    const id = e.currentTarget.dataset.saveItem;
    const exists = state.savedIds.has(id);
    if (exists) {
      state.savedIds.delete(id);
      if (state.user && state.savedMap.has(id)) {
        await deleteCalendarEntry(state.user.id, state.savedMap.get(id));
        state.savedMap.delete(id);
      }
      showToast('Removed from My Calendar');
    } else {
      state.savedIds.add(id);
      if (state.user) {
        const entry = filteredSchedule().find(x => x.id === id);
        if (entry) {
          const { data } = await saveCalendarEntry(state.user.id, entry);
          if (data?.entry_id) state.savedMap.set(id, data.entry_id);
        }
      }
      showToast('Saved to My Calendar');
    }
    saveLocal('so_saved', [...state.savedIds]);
    render();
  });

  on('[data-ics-item]', 'click', e => {
    const item = filteredSchedule().find(x => x.id === e.currentTarget.dataset.icsItem);
    if (item) downloadIcs(item.title, [item.place, item.address, item.city].filter(Boolean).join(', '), item.date, item.time);
  });
  on('[data-ics-saved]', 'click', e => {
    const id = e.currentTarget.dataset.icsSaved;
    const ev = allEvents().find(x => x.id === id) || state.meetings.find(x => x.id === id);
    if (ev) downloadIcs(ev.title, [ev.place, ev.address, ev.city].filter(Boolean).join(', '), ev.date, ev.time);
  });

  on('[data-lfc-for]', 'click', e => {
    state.lfcPresetEvent = e.currentTarget.dataset.lfcFor;
    state.modal = 'lfc';
    render();
  });
  on('[data-join-lfc]', 'click', async e => {
    const id = e.currentTarget.dataset.joinLfc;
    if (state.joinedLfc.has(id)) {
      state.joinedLfc.delete(id);
      showToast('Left the plan');
    } else {
      state.joinedLfc.add(id);
      if (state.user) await insertV3Row('company_joins', { post_id: id, user_id: state.user.id });
      showToast('You are in. Plan chat is ready in Member App.');
    }
    saveLocal('so_joined_lfc', [...state.joinedLfc]);
    render();
  });

  on('[data-crew-action]', 'click', () => {
    showToast(state.user ? 'Crew request sent' : 'Sign in to join crews');
  });

  on('[data-cheer]', 'click', async e => {
    const id = e.currentTarget.dataset.cheer;
    const react = e.currentTarget.dataset.react;
    state.cheered[id] = state.cheered[id] === react ? null : react;
    if (state.cheered[id]) {
      await insertV3Row('milestone_cheers', { milestone_id: id, reaction: react, user_id: state.user?.id || null });
      showToast(`Sent: ${react}`);
    }
    render();
  });

  on('[data-digest-int]', 'click', e => {
    const k = e.currentTarget.dataset.digestInt;
    state.digestInterests.has(k) ? state.digestInterests.delete(k) : state.digestInterests.add(k);
    render();
  });
  const digestDay = document.getElementById('digest-day');
  if (digestDay) digestDay.addEventListener('change', e => { state.digestDay = e.target.value; render(); });
  const digestForm = document.getElementById('digest-form');
  if (digestForm) digestForm.addEventListener('submit', async e => {
    e.preventDefault();
    const email = document.getElementById('digest-email').value.trim();
    await insertV3Row('digest_settings', { email, city_slug: state.citySlug, send_day: state.digestDay, interests: [...state.digestInterests] });
    digestForm.reset();
    showToast(`Subscribed. First digest arrives ${state.digestDay}.`);
  });

  const subForm = document.getElementById('submit-event-form');
  if (subForm) subForm.addEventListener('submit', async e => {
    e.preventDefault();
    const row = {
      id: `sub-${Date.now()}`,
      cat: document.getElementById('sub-cat').value,
      kind: document.getElementById('sub-cat').value === 'activity' ? 'Activity' : document.getElementById('sub-cat').value === 'meeting' ? 'Recovery' : document.getElementById('sub-cat').value === 'faith' ? 'Faith' : 'Social',
      title: document.getElementById('sub-title').value.trim(),
      date: document.getElementById('sub-date').value,
      time: document.getElementById('sub-time').value,
      place: document.getElementById('sub-place').value.trim(),
      url: document.getElementById('sub-url').value.trim(),
      city: getCity().short,
      claimOrganizer: document.getElementById('sub-org').checked,
      src: 'Pending review'
    };
    if (!isStrictlySoberEvent(row)) {
      return showToast('Blocked by sober guardrail. Please submit alcohol free events only.');
    }
    state.pendingSubmissions.unshift(row);
    saveLocal('so_pending', state.pendingSubmissions);
    await insertV3Row('event_submissions', {
      city_slug: state.citySlug,
      title: row.title,
      category: row.cat,
      event_date: row.date,
      start_time: row.time,
      venue: row.place,
      organizer_url: row.url || null,
      claim_organizer: row.claimOrganizer
    });
    subForm.reset();
    showToast('Submitted for sober review.');
  });

  const lfcForm = document.getElementById('lfc-form');
  if (lfcForm) lfcForm.addEventListener('submit', async e => {
    e.preventDefault();
    const ev = document.getElementById('lfc-event').value;
    const note = document.getElementById('lfc-note').value.trim();
    const size = Number(document.getElementById('lfc-size').value);
    const name = document.getElementById('lfc-name').value.trim() || 'Member';
    const post = { id: `lfc-${Date.now()}`, name, c: '#121318', badge: 'Posted just now', ev, when: 'Upcoming', note, size, joined: 0 };
    state.lfc.unshift(post);
    saveLocal('so_lfc', state.lfc);
    await insertV3Row('company_posts', { city_slug: state.citySlug, author_name: name, event_title: ev, note, max_size: size, user_id: state.user?.id || null });
    state.modal = null;
    render();
    showToast('Posted to Looking for company.');
  });

  const fbForm = document.getElementById('fb-form');
  if (fbForm) fbForm.addEventListener('submit', async e => {
    e.preventDefault();
    const text = document.getElementById('fb-text').value.trim();
    const ctx = `${getCity().short}, ${state.device}`;
    state.inbox.unshift({ id: `fb-${Date.now()}`, type: state.fbType, ctx, text, done: false });
    saveLocal('so_inbox', state.inbox);
    await insertV3Row('feedback_reports', { kind: state.fbType, city_slug: state.citySlug, context: ctx, body: text, user_id: state.user?.id || null });
    state.modal = null;
    render();
    showToast(`${state.fbType} sent. Thank you.`);
  });

  const betaForm = document.getElementById('beta-form');
  if (betaForm) betaForm.addEventListener('submit', async e => {
    e.preventDefault();
    const email = document.getElementById('beta-email').value.trim();
    await insertV3Row('feedback_reports', { kind: 'App beta', city_slug: state.citySlug, context: state.device, body: `Beta waitlist: ${email}` });
    betaForm.reset();
    showToast('Added to the mobile app beta list.');
  });

  const authForm = document.getElementById('auth-form');
  if (authForm) authForm.addEventListener('submit', async e => {
    e.preventDefault();
    const email = document.getElementById('auth-email').value.trim();
    if (state.authTab === 'reset') {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname });
      if (error) return showToast(error.message);
      state.modal = null;
      render();
      return showToast('Password reset link sent.');
    }
    const password = document.getElementById('auth-password').value;
    if (state.authTab === 'join') {
      const { error } = await supabase.auth.signUp({ email, password });
      if (error) return showToast(error.message);
      state.modal = null;
      render();
      return showToast('Check your email to confirm your account.');
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return showToast(error.message);
    state.session = data.session;
    state.user = data.user;
    state.modal = null;
    await hydrateMember();
    state.view = 'app';
    state.appSub = 'people';
    render();
    showToast('Signed in to SoberOnly.');
  });

  on('[data-signout]', 'click', async () => {
    await supabase.auth.signOut();
    state.session = null;
    state.user = null;
    state.membership = null;
    state.profile = null;
    state.drawerOpen = false;
    state.view = 'home';
    if (state.appSub === 'founder') state.appSub = 'people';
    render();
    showToast('Signed out.');
  });

  // Member App events
  on('[data-app-sub]', 'click', e => {
    const nextSub = e.currentTarget.dataset.appSub;
    if (nextSub === 'founder' && !isFounder()) return;
    state.appSub = nextSub;
    render();
    scrollToTopInstant();
  });
  const appFree = document.getElementById('app-free-toggle');
  if (appFree) appFree.addEventListener('change', e => { state.freeTonight = e.target.checked; render(); showToast(state.freeTonight ? 'Free tonight is on' : 'Free tonight is off'); });
  const appDisc = document.getElementById('app-disc-toggle');
  if (appDisc) appDisc.addEventListener('change', e => { state.discovery = e.target.checked; showToast(state.discovery ? 'Discovery is on' : 'Discovery is off'); });
  on('[data-go-with]', 'click', e => {
    const id = e.currentTarget.dataset.goWith;
    state.goTogether.has(id) ? state.goTogether.delete(id) : state.goTogether.add(id);
    showToast(state.goTogether.has(id) ? 'Go together invite sent' : 'Invite canceled');
    render();
  });
  on('[data-int-filter]', 'click', e => { state.interestFilter = e.currentTarget.dataset.intFilter; render(); });
  on('[data-add-friend]', 'click', e => {
    const id = e.currentTarget.dataset.addFriend;
    state.friendReqs.has(id) ? state.friendReqs.delete(id) : state.friendReqs.add(id);
    showToast(state.friendReqs.has(id) ? 'Friend request sent' : 'Request canceled');
    render();
  });
  on('[data-thread]', 'click', e => { state.activeThread = e.currentTarget.dataset.thread; render(); });
  const chatForm = document.getElementById('chat-form');
  if (chatForm) chatForm.addEventListener('submit', e => {
    e.preventDefault();
    const txt = document.getElementById('chat-input').value.trim();
    if (!txt) return;
    state.threads[state.activeThread].push({ who: 'You', text: txt });
    render();
  });
  const hg = document.getElementById('home-group-select');
  if (hg) hg.addEventListener('change', e => { state.homeGroup = e.target.value; saveLocal('so_home_group', state.homeGroup); showToast('Home group saved privately.'); });
  const ca = document.getElementById('cal-alerts-toggle');
  if (ca) ca.addEventListener('change', e => { state.calAlerts = e.target.checked; showToast(state.calAlerts ? 'Calendar alerts on' : 'Calendar alerts off'); });
  on('[data-toggle-weekly]', 'click', e => {
    const id = e.currentTarget.dataset.toggleWeekly;
    state.weeklyIds.has(id) ? state.weeklyIds.delete(id) : state.weeklyIds.add(id);
    saveLocal('so_weekly', [...state.weeklyIds]);
    render();
  });
  on('[data-remove-saved]', 'click', e => {
    state.savedIds.delete(e.currentTarget.dataset.removeSaved);
    saveLocal('so_saved', [...state.savedIds]);
    render();
  });
  const vt = document.getElementById('visiting-toggle');
  if (vt) vt.addEventListener('change', e => { state.visiting = e.target.checked; render(); showToast(state.visiting ? 'Visiting broadcast is live' : 'Visiting broadcast off'); });
  const bt = document.getElementById('backup-toggle');
  if (bt) bt.addEventListener('change', e => { state.backupReviewer = e.target.checked; render(); });
  const orgBtn = document.getElementById('org-verify-btn');
  if (orgBtn) orgBtn.addEventListener('click', () => { state.orgVerified = !state.orgVerified; render(); showToast(state.orgVerified ? 'Organizer verified' : 'Organizer access removed'); });
  on('[data-approve-sub]', 'click', e => {
    const id = e.currentTarget.dataset.approveSub;
    const idx = state.pendingSubmissions.findIndex(x => x.id === id);
    if (idx >= 0) {
      const [approved] = state.pendingSubmissions.splice(idx, 1);
      saveLocal('so_pending', state.pendingSubmissions);
      state.liveEvents.unshift({ ...approved, source: 'Community submitted' });
      showToast(`Approved and published ${approved.title}`);
      render();
    }
  });
  on('[data-decline-sub]', 'click', e => {
    const id = e.currentTarget.dataset.declineSub;
    state.pendingSubmissions = state.pendingSubmissions.filter(x => x.id !== id);
    saveLocal('so_pending', state.pendingSubmissions);
    showToast('Submission declined');
    render();
  });
  on('[data-resolve-inbox]', 'click', e => {
    const item = state.inbox.find(x => x.id === e.currentTarget.dataset.resolveInbox);
    if (item) item.done = !item.done;
    saveLocal('so_inbox', state.inbox);
    render();
  });
}

async function hydrateMember() {
  if (!state.user) return;
  const bundle = await loadMemberBundle(state.user.id);
  state.membership = bundle.membership;
  state.profile = bundle.profile;
  for (const p of bundle.plans) {
    if (p.reference_id) {
      state.savedIds.add(p.reference_id);
      state.savedMap.set(p.reference_id, p.entry_id);
    }
  }
}

async function init() {
  render();

  const [citiesRes, meetingsRes, liveRes, statusRes, sessRes] = await Promise.all([
    fetch('./data/cities.json').then(r => r.json()).catch(() => state.citiesData),
    fetch('./data/omaha-meetings.json').then(r => r.json()).catch(() => []),
    fetchOfficialUpdates(),
    fetchListingStatus(),
    supabase.auth.getSession().catch(() => ({ data: { session: null } }))
  ]);

  state.citiesData = citiesRes;
  state.meetings = meetingsRes;
  state.liveEvents = liveRes.events;
  state.filteredByGuardrail = liveRes.filteredCount;
  state.supabaseLive = liveRes.live;
  state.listingStatus = statusRes;

  if (sessRes?.data?.session?.user) {
    state.session = sessRes.data.session;
    state.user = sessRes.data.session.user;
    await hydrateMember();
  }

  // Upgrade gracefully once 001_v3_nationwide_automation.sql is applied and V3_TABLES_ENABLED is set to true
  if (V3_TABLES_ENABLED) {
    const v3Cities = await fetchV3Table('cities');
    if (v3Cities.ok && v3Cities.data.length > 0) {
      const liveHubs = v3Cities.data.filter(c => c.status === 'live').map(c => ({
        slug: c.slug, name: c.display_name, short: c.short_name, state: c.state,
        timeZone: c.time_zone, lat: c.lat, lng: c.lng, tier: c.is_flagship ? 'Flagship' : 'Live',
        plans: c.plans_count || 20, freeTonight: c.free_tonight_count || 5, spot: c.neighborhood || c.short_name
      }));
      if (liveHubs.length) state.citiesData.liveHubs = liveHubs;
    }
  }

  render();

  supabase.auth.onAuthStateChange(async (_evt, session) => {
    state.session = session;
    state.user = session?.user || null;
    if (state.user) {
      await hydrateMember();
    } else {
      state.membership = null;
      state.profile = null;
      if (state.appSub === 'founder') state.appSub = 'people';
    }
    render();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && (state.modal || state.drawerOpen)) {
      state.modal = null;
      state.drawerOpen = false;
      render();
    }
  });
}

init();

import { state, isFounder, saveLocal } from './state.js';
import { placeFor } from './markets.js';

const VALID_VIEWS = new Set(['home', 'explore', 'social', 'cities', 'app']);
const VALID_PERIODS = new Set(['today', 'tonight', 'tomorrow', 'weekend', 'week', 'upcoming']);
const VALID_APP_SUBS = new Set(['people', 'calendar', 'contribute', 'profile', 'founder']);
const VALID_CAL_SUBS = new Set(['list', 'week']);
const VALID_SOCIAL_SUBS = new Set(['company', 'crews', 'milestones']);
const NAV_TAB_KEY = 'so_nav_tab';

export function saveNavTab() {
  try {
    const payload = {
      appSub: state.appSub === 'founder' ? 'people' : state.appSub,
      calendarSub: state.calendarSub,
      socialSub: state.socialSub
    };
    sessionStorage.setItem(NAV_TAB_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage restrictions
  }
}

export function loadNavTab() {
  try {
    const raw = sessionStorage.getItem(NAV_TAB_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      appSub: VALID_APP_SUBS.has(parsed.appSub) ? parsed.appSub : null,
      calendarSub: VALID_CAL_SUBS.has(parsed.calendarSub) ? parsed.calendarSub : null,
      socialSub: VALID_SOCIAL_SUBS.has(parsed.socialSub) ? parsed.socialSub : null
    };
  } catch {
    return null;
  }
}

export function clearNavTab() {
  try {
    sessionStorage.removeItem(NAV_TAB_KEY);
  } catch {
    // Ignore storage restrictions
  }
}

export function updateRobotsMeta() {
  const el = document.querySelector('meta[name="robots"]');
  if (!el) return;
  el.setAttribute('content', state.view === 'app' ? 'noindex,nofollow' : 'index,follow,max-image-preview:large');
}

export function readRouteFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const cityParam = params.get('city');
    const stateParam = params.get('state');

    if (cityParam && stateParam) {
      const p = placeFor(cityParam, stateParam);
      if (p) {
        state.selectedPlace = { name: p.name, state: p.state, confirmed: true };
        saveLocal('so_place', state.selectedPlace);
      }
    } else if (cityParam && /^[a-z0-9-]+$/i.test(cityParam)) {
      // Support slug links like ?city=chicago-il or ?city=omaha-ne
      const parts = cityParam.split('-');
      if (parts.length >= 2) {
        const st = parts.pop().toUpperCase();
        const nm = parts.map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        const p = placeFor(nm, st);
        if (p) {
          state.selectedPlace = { name: p.name, state: p.state, confirmed: true };
          saveLocal('so_place', state.selectedPlace);
        }
      }
    }

    const viewParam = params.get('view');
    const modalParam = params.get('modal');
    const savedTab = loadNavTab();

    if (viewParam === 'privacy' || viewParam === 'guidelines' || viewParam === 'story') {
      state.modal = 'legal';
      state.legalTab = viewParam;
    } else if (viewParam === 'login' || viewParam === 'join') {
      state.modal = 'auth';
      state.authTab = viewParam;
    } else if (viewParam && VALID_PERIODS.has(viewParam)) {
      state.view = 'explore';
      state.period = viewParam;
    } else if (viewParam === 'app') {
      state.view = 'app';
      if (savedTab?.appSub) state.appSub = savedTab.appSub;
      if (savedTab?.calendarSub) state.calendarSub = savedTab.calendarSub;
    } else if (viewParam === 'social') {
      state.view = 'social';
      if (savedTab?.socialSub) state.socialSub = savedTab.socialSub;
    } else if (viewParam && VALID_VIEWS.has(viewParam)) {
      state.view = viewParam;
    }

    if (modalParam === 'privacy' || modalParam === 'guidelines' || modalParam === 'story') {
      state.modal = 'legal';
      state.legalTab = modalParam;
    }

    if (params.get('setup') === 'password') {
      state.view = 'app';
      const hasRecoveryHash = (window.location.hash || '').includes('type=recovery');
      if (!state.user && !hasRecoveryHash && state.authTab !== 'newpass') {
        state.modal = 'auth';
        state.authTab = 'reset';
      }
    }

    // Never read private member sub-views or searches from public URLs.
    if (state.view === 'app' && state.appSub === 'founder' && !isFounder()) {
      state.appSub = 'people';
    }
    updateRobotsMeta();
  } catch {
    // Ignore malformed query strings
  }
}

export function syncUrlFromState(replace = false) {
  try {
    const url = new URL(window.location.href);
    const params = new URLSearchParams(url.search);
    const cacheBust = params.get('v');
    const next = new URLSearchParams();
    if (cacheBust) next.set('v', cacheBust);

    // Keep public routes clean; never persist private member sub-tabs, searches, or personal data.
    if (state.selectedPlace?.name && state.selectedPlace?.state) {
      const isDefault = state.selectedPlace.name.toLowerCase() === 'omaha' && state.selectedPlace.state === 'NE';
      if (!isDefault) {
        const slug = `${state.selectedPlace.name}-${state.selectedPlace.state}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        next.set('city', slug);
      }
    }
    if (state.view === 'explore') {
      next.set('view', VALID_PERIODS.has(state.period) && state.period !== 'today' ? state.period : 'explore');
    } else if (state.view === 'social' || state.view === 'cities' || state.view === 'app') {
      next.set('view', state.view);
    }
    if (state.modal === 'legal') {
      next.set('modal', state.legalTab);
    }

    saveNavTab();

    const qs = next.toString();
    const target = `${url.pathname}${qs ? `?${qs}` : ''}${url.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    updateRobotsMeta();
    if (target === current) return;

    if (replace) window.history.replaceState({}, '', target);
    else window.history.pushState({}, '', target);
  } catch {
    // Ignore history API restrictions
  }
}

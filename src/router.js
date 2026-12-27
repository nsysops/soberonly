import { state, isFounder, saveLocal } from './state.js';

const VALID_VIEWS = new Set(['home', 'explore', 'social', 'cities', 'app']);
const VALID_SOCIAL_SUBS = new Set(['company', 'crews', 'milestones']);
const VALID_APP_SUBS = new Set(['people', 'calendar', 'contribute', 'profile', 'founder']);

export function readRouteFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const cityParam = params.get('city');
    if (cityParam && state.citiesData.liveHubs.some(h => h.slug === cityParam)) {
      state.citySlug = cityParam;
      saveLocal('so_city', cityParam);
    }

    const viewParam = params.get('view');
    const modalParam = params.get('modal');

    // Legacy ?view=privacy and ?view=guidelines deep links
    if (viewParam === 'privacy' || viewParam === 'guidelines') {
      state.modal = 'legal';
      state.legalTab = viewParam;
    } else if (viewParam && VALID_VIEWS.has(viewParam)) {
      state.view = viewParam;
    }

    if (modalParam === 'privacy' || modalParam === 'guidelines') {
      state.modal = 'legal';
      state.legalTab = modalParam;
    }

    const subParam = params.get('sub');
    if (state.view === 'social' && subParam && VALID_SOCIAL_SUBS.has(subParam)) {
      state.socialSub = subParam;
    }
    if (state.view === 'app' && subParam && VALID_APP_SUBS.has(subParam)) {
      state.appSub = (subParam === 'founder' && !isFounder()) ? 'people' : subParam;
    }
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

    if (state.citySlug && state.citySlug !== 'omaha-ne') next.set('city', state.citySlug);
    if (state.view && state.view !== 'home') next.set('view', state.view);
    if (state.view === 'social' && state.socialSub && state.socialSub !== 'company') next.set('sub', state.socialSub);
    if (state.view === 'app' && state.appSub && state.appSub !== 'people') {
      if (state.appSub !== 'founder' || isFounder()) next.set('sub', state.appSub);
    }
    if (state.modal === 'legal') next.set('modal', state.legalTab);

    const qs = next.toString();
    const target = `${url.pathname}${qs ? `?${qs}` : ''}${url.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (target === current) return;

    if (replace) window.history.replaceState({}, '', target);
    else window.history.pushState({}, '', target);
  } catch {
    // Ignore history API restrictions
  }
}

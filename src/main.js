import './styles/main.css';
import { RULES_VERSION } from './config.js';
import { isStrictlySoberEvent } from './guardrails-client.js';
import {
  supabase,
  fetchOfficialUpdates,
  fetchListingStatus,
  insertV3Row,
  loadMemberBundle,
  saveCalendarEntry,
  saveHomeGroupEntry,
  deleteCalendarEntry,
  saveMemberProfile,
  callMemberAction,
  fetchPeople,
  fetchThread,
  sendDirectMessage,
  fetchCrews,
  createCrew,
  joinCrew,
  leaveCrew,
  inviteToCrew,
  createCrewOuting,
  cancelCrewOuting,
  reserveCrewSeat,
  releaseCrewSeat,
  fetchOutingDiscussion,
  postOutingComment,
  removeOutingComment,
  fetchSharedPlans,
  shareAvailability,
  hideAvailability,
  proposeGoTogether,
  agreeGoTogether,
  withdrawGoTogether,
  fetchCommunityStatus,
  fetchFounderDashboard,
  toggleFounderSwitch,
  grantFoundingCode,
  cancelFoundingCode,
  markFeedbackDone,
  submitMemberFeedback,
  fetchCalendarAlerts,
  enableCalendarAlerts,
  disableCalendarAlerts,
  ackCalendarAlerts,
  claimRecognitionCode,
  submitFeatureVote,
  fetchOrganizers,
  claimOrganizerEvent,
  founderOrganizerAction,
  fetchBlocked,
  exportAccountData,
  requestAccountDeletion,
  fetchFounderQueue,
  signOutOtherSessions
} from './supabase.js';
import {
  US_STATES,
  placeFor,
  suggestFromCoords,
  loadUsPlaces,
  searchUsPlaces,
  marketSlugForPlace
} from './markets.js';
import {
  state,
  saveLocal,
  downloadIcs,
  isFounder,
  getCity,
  allEvents,
  filteredSchedule,
  getHomePreview,
  resolveNextMeetingDate,
  localNowParts,
  createEmptyProfileDraft,
  readLegacyLocalCalendar,
  clearLegacyLocalCalendar,
  loadMemberPending,
  saveMemberPending,
  loadGuestCalendarState,
  saveGuestCalendarState,
  hydrateCalendarRows,
  queuePendingOp,
  removePendingOp,
  showToast
} from './state.js';
import { readRouteFromUrl, syncUrlFromState, saveNavTab, clearNavTab } from './router.js';
import { renderBanner, renderHome } from './views/home.js';
import { renderExplore } from './views/explore.js';
import { renderSocial } from './views/social.js';
import { renderCities } from './views/cities.js';
import { renderMemberApp } from './views/app.js';
import {
  renderHeader,
  renderFooter,
  renderBottomNav,
  renderDrawer,
  renderModal
} from './components/chrome.js';

function scrollToTopInstant() {
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

let authEpoch = 0;
let currentAuthUserId = null;
let recoveryUserId = null;
let recoveryForm = null;

function recovering() {
  return !!recoveryUserId && recoveryUserId === state.user?.id &&
    state.authTab === 'newpass' && state.modal === 'auth';
}

function clearRecovery() {
  recoveryUserId = null;
  recoveryForm = null;
  if (state.authTab === 'newpass') {
    state.authTab = 'login';
    state.modal = null;
  }
}

// Register before the first await. Only a Supabase recovery event opens
// the password editor. A URL hint or an existing sign-in is insufficient.
function watchRecovery() {
  supabase.auth.onAuthStateChange((event, session) => {
    const id = session?.user?.id;
    if (event === 'PASSWORD_RECOVERY' && id) {
      if (currentAuthUserId !== id) resetMemberState({ loadGuest: false });
      currentAuthUserId = id;
      state.session = session;
      state.user = session.user;
      recoveryUserId = id;
      state.authError = '';
      state.authSuccess = '';
      state.drawerOpen = false;
      state.view = 'app';
      state.modal = 'auth';
      state.authTab = 'newpass';
      render();
    } else if (recoveryUserId && (event === 'SIGNED_OUT' || (id && id !== recoveryUserId))) {
      resetMemberState({ loadGuest: true });
      currentAuthUserId = null;
      state.session = null;
      state.user = null;
      render();
    }
  });
}

async function submitRecovery(password, form) {
  const id = recoveryUserId;
  const stillOpen = () => recovering() && recoveryUserId === id &&
    document.getElementById('auth-form') === form;
  if (!stillOpen()) return;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (!stillOpen()) return;
    if (error || data?.user?.id !== id) {
      clearRecovery();
      state.modal = 'auth';
      state.authTab = 'reset';
      state.authError = 'Your session changed or expired. Request a new reset email for the intended account.';
      render();
      return;
    }
    const result = await supabase.auth.updateUser({ password });
    if (!stillOpen()) return;
    if (result.error) return showAuthInline('error', result.error.message || 'Could not update password.');
    clearRecovery();
    state.authError = '';
    state.authSuccess = '';
    render();
    showToast('Password updated.');
  } catch {
    if (stillOpen()) showAuthInline('error', 'Could not confirm the password change. Check your connection and try again.');
  }
}

function isStaleAuth(epoch, uid) {
  return epoch !== authEpoch || (state.user?.id || null) !== uid;
}

function makeUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => {
    const r = Math.floor(Math.random() * 16);
    const v = ch === 'x' ? r : ((r & 0x3) | 0x8);
    return v.toString(16);
  });
}

function resetMemberState({ loadGuest = true } = {}) {
  clearRecovery();
  authEpoch += 1;
  clearNavTab();
  state.membership = null;
  state.profile = null;
  state.profileDraft = createEmptyProfileDraft();
  state.safetyStatus = null;
  state.faithEnabled = false;
  state.faithData = null;
  state.discovery = false;
  state.travelTrip = null;
  state.modal = null;
  state.icsDraft = null;
  state.authError = '';
  state.authSuccess = '';
  state.peopleList = [];
  state.peopleSearch = '';
  state.peopleLoaded = false;
  state.activePersonId = null;
  state.activeMessages = [];
  state.sharedPlans = { mine: null, friends: [], plans: [] };
  state.sharedPlansLoaded = false;
  state.proposePersonId = '';
  state.communityOpen = true;
  state.crewsList = [];
  state.crewsLoaded = false;
  state.activeOutingCrewId = null;
  state.activeDiscussionOuting = null;
  state.activeDiscussionComments = [];
  state.calendarSub = 'list';
  state.calendarAlerts = null;
  state.organizersData = null;
  state.organizersLoaded = false;
  state.blockedList = [];
  state.founderReports = [];
  state.founderAppeals = [];
  state.founderDashboard = null;
  state.lastGrantedCode = null;
  state.founderLoaded = false;
  state.savedIds = new Set();
  state.savedMap = new Map();
  state.weeklyIds = new Set();
  state.weeklyMap = new Map();
  state.personalPlans = [];
  state.homeGroup = '';
  state.homeGroupEntryId = null;
  state.calendarPending = [];
  state.calendarLoaded = false;
  state.calendarLoadError = '';
  state.calendarSyncError = '';
  if (state.appSub === 'founder') state.appSub = 'people';
  if (loadGuest) loadGuestCalendarState();
}

function persistPendingOp(op) {
  const uid = state.user?.id;
  if (!uid) return;
  state.calendarPending = queuePendingOp(state.calendarPending, op);
  saveMemberPending(uid, state.calendarPending);
}

function clearPendingOp(opKey) {
  const uid = state.user?.id;
  if (!uid) return;
  state.calendarPending = removePendingOp(state.calendarPending, opKey);
  saveMemberPending(uid, state.calendarPending);
  if (state.calendarPending.length === 0) state.calendarSyncError = '';
}

function applyPendingOverlay() {
  for (const op of state.calendarPending) {
    if (!op || !op.type) continue;
    if (op.type === 'plan_add' && op.item) {
      if (!state.personalPlans.some(p => p.id === op.item.id || (op.item.entryId && p.entryId === op.item.entryId))) {
        state.personalPlans.unshift({ ...op.item, synced: false });
      }
    } else if (op.type === 'plan_delete') {
      state.personalPlans = state.personalPlans.filter(p => p.id !== op.localId && p.entryId !== op.entryId);
    } else if (op.type === 'date_add' && op.item?.id) {
      state.savedIds.add(op.item.id);
      if (!state.savedMap.has(op.item.id)) {
        state.savedMap.set(op.item.id, {
          entryId: null,
          date: op.item.date || '',
          time: op.item.time || '',
          title: op.item.title || '',
          place: op.item.place || '',
          zone: op.zone || 'America/Chicago'
        });
      }
    } else if (op.type === 'date_delete' && op.refId) {
      state.savedIds.delete(op.refId);
      state.savedMap.delete(op.refId);
    } else if (op.type === 'weekly_add' && op.item?.id) {
      state.savedIds.add(op.item.id);
      state.weeklyIds.add(op.item.id);
    } else if (op.type === 'weekly_delete' && op.refId) {
      state.weeklyIds.delete(op.refId);
    } else if (op.type === 'home_group_set') {
      state.homeGroup = op.label || '';
    }
  }
}

async function replayPendingCalendarOps() {
  const uid = state.user?.id;
  if (!uid) return;
  const epoch = authEpoch;
  if (!state.calendarLoaded) {
    await hydrateMember({ respectUrlCity: new URLSearchParams(window.location.search).has('city') });
    if (isStaleAuth(epoch, uid)) return;
  }
  const queue = [...state.calendarPending];
  if (queue.length === 0) {
    if (state.calendarLoadError) {
      state.calendarSyncError = '';
      render();
      return;
    }
    state.calendarSyncError = '';
    render();
    showToast('Your calendar is already synced.');
    return;
  }

  let failed = 0;
  let lastError = '';
  for (const op of queue) {
    if (isStaleAuth(epoch, uid)) return;
    if (op.type === 'plan_add') {
      const { data, error } = await saveCalendarEntry(uid, op.item, 'plan', op.zone || 'America/Chicago');
      if (isStaleAuth(epoch, uid)) return;
      if (error) { failed += 1; lastError = error.message || 'Could not sync personal plan.'; continue; }
      const target = state.personalPlans.find(p => p.id === op.item.id || p.entryId === op.item.entryId);
      if (target && data) {
        target.id = data.entry_id;
        target.entryId = data.entry_id;
        target.synced = true;
      }
      clearPendingOp(op.opKey);
    } else if (op.type === 'plan_delete') {
      if (!op.entryId) { clearPendingOp(op.opKey); continue; }
      const { error } = await deleteCalendarEntry(uid, op.entryId);
      if (isStaleAuth(epoch, uid)) return;
      if (error) { failed += 1; lastError = error.message || 'Could not remove personal plan.'; continue; }
      clearPendingOp(op.opKey);
    } else if (op.type === 'date_add') {
      const { data, error } = await saveCalendarEntry(uid, op.item, 'date', op.zone || 'America/Chicago');
      if (isStaleAuth(epoch, uid)) return;
      if (error) { failed += 1; lastError = error.message || 'Could not save calendar item.'; continue; }
      if (data) {
        state.savedMap.set(op.item.id, {
          entryId: data.entry_id,
          date: data.local_day || op.item.date || '',
          time: data.local_time ? String(data.local_time).slice(0, 5) : (op.item.time || ''),
          title: data.title || op.item.title || '',
          place: data.place || op.item.place || '',
          zone: data.zone || op.zone || 'America/Chicago'
        });
      }
      clearPendingOp(op.opKey);
    } else if (op.type === 'date_delete') {
      if (!op.entryId) { clearPendingOp(op.opKey); continue; }
      const { error } = await deleteCalendarEntry(uid, op.entryId);
      if (isStaleAuth(epoch, uid)) return;
      if (error) { failed += 1; lastError = error.message || 'Could not remove calendar item.'; continue; }
      clearPendingOp(op.opKey);
    } else if (op.type === 'weekly_add') {
      const { data, error } = await saveCalendarEntry(uid, op.item, 'weekly', op.zone || 'America/Chicago');
      if (isStaleAuth(epoch, uid)) return;
      if (error) { failed += 1; lastError = error.message || 'Could not save weekly repeat.'; continue; }
      if (data) {
        state.weeklyMap.set(op.item.id, {
          entryId: data.entry_id,
          date: data.local_day || op.item.date || '',
          time: data.local_time ? String(data.local_time).slice(0, 5) : (op.item.time || ''),
          title: data.title || op.item.title || '',
          place: data.place || op.item.place || '',
          zone: data.zone || op.zone || 'America/Chicago'
        });
      }
      clearPendingOp(op.opKey);
    } else if (op.type === 'weekly_delete') {
      if (!op.entryId) { clearPendingOp(op.opKey); continue; }
      const { error } = await deleteCalendarEntry(uid, op.entryId);
      if (isStaleAuth(epoch, uid)) return;
      if (error) { failed += 1; lastError = error.message || 'Could not remove weekly repeat.'; continue; }
      clearPendingOp(op.opKey);
    } else if (op.type === 'home_group_set') {
      const { data, error } = await saveHomeGroupEntry(uid, op.label, state.homeGroupEntryId, op.zone || 'America/Chicago');
      if (isStaleAuth(epoch, uid)) return;
      if (error) { failed += 1; lastError = error.message || 'Could not save home group.'; continue; }
      state.homeGroupEntryId = data?.entry_id || null;
      clearPendingOp(op.opKey);
    }
  }

  state.calendarSyncError = failed > 0 ? (lastError || 'Some changes could not sync yet.') : '';
  render();
  if (failed > 0) showToast(`Still pending: ${failed} calendar change${failed === 1 ? '' : 's'}.`);
  else showToast('Calendar synced with your account.');
}

let homeGroupSaving = false;
async function saveMemberHomeGroup(label) {
  const trimmed = String(label || '').trim();
  state.homeGroup = trimmed;
  if (!state.user) {
    saveGuestCalendarState();
    render();
    showToast('Home group saved on this device only.');
    return;
  }
  if (homeGroupSaving) return;
  homeGroupSaving = true;
  const uid = state.user.id;
  const epoch = authEpoch;
  const zone = getCity().timeZone || 'America/Chicago';
  try {
    const { data, error } = await saveHomeGroupEntry(uid, trimmed, state.homeGroupEntryId, zone);
    if (isStaleAuth(epoch, uid)) return;
    if (error) {
      persistPendingOp({ opKey: 'home_group', type: 'home_group_set', label: trimmed, zone });
      state.calendarSyncError = error.message || 'Could not sync home group.';
      render();
      showToast('Could not sync home group right now. Kept on this device until synced.');
      return;
    }
    state.homeGroupEntryId = data?.entry_id || null;
    clearPendingOp('home_group');
    render();
    showToast(trimmed ? 'Home group saved privately on your account.' : 'Home group cleared from your account.');
  } finally {
    homeGroupSaving = false;
  }
}

async function refreshCalendarAlerts() {
  const uid = state.user?.id;
  if (!uid) return;
  const epoch = authEpoch;
  const { data, error } = await fetchCalendarAlerts();
  if (isStaleAuth(epoch, uid)) return;
  if (!error && data && typeof data === 'object') {
    state.calendarAlerts = data;
  }
}

async function refreshOrganizers() {
  const uid = state.user?.id;
  if (!uid) return;
  const epoch = authEpoch;
  const { data, error } = await fetchOrganizers();
  if (isStaleAuth(epoch, uid)) return;
  if (!error && data && typeof data === 'object') {
    state.organizersData = data;
    state.organizersLoaded = true;
  }
}

async function refreshPeople(search = state.peopleSearch) {
  const uid = state.user?.id;
  if (!uid) return;
  const epoch = authEpoch;
  const { data, error } = await fetchPeople(search || '');
  if (isStaleAuth(epoch, uid)) return;
  if (!error && Array.isArray(data)) {
    state.peopleList = data;
    state.peopleLoaded = true;
    if (state.activePersonId && !state.peopleList.some(p => p.id === state.activePersonId && p.relation === 'friend')) {
      state.activePersonId = null;
      state.activeMessages = [];
    }
  } else if (error) {
    showToast(error.message || 'Could not load people right now.');
  }
}

async function refreshSharedPlans() {
  const uid = state.user?.id;
  if (!uid) return;
  const epoch = authEpoch;
  const { data, error } = await fetchSharedPlans();
  if (isStaleAuth(epoch, uid)) return;
  if (!error && data && typeof data === 'object') {
    state.sharedPlans = {
      mine: data.mine || null,
      friends: Array.isArray(data.friends) ? data.friends : [],
      plans: Array.isArray(data.plans) ? data.plans : []
    };
    state.sharedPlansLoaded = true;
  }
}

async function refreshThread(personId = state.activePersonId) {
  const uid = state.user?.id;
  if (!uid || !personId) return;
  const epoch = authEpoch;
  const { data, error } = await fetchThread(personId);
  if (isStaleAuth(epoch, uid)) return;
  if (!error && Array.isArray(data)) {
    state.activePersonId = personId;
    state.activeMessages = data;
  } else if (error) {
    showToast(error.message || 'Could not load messages.');
  }
}

async function refreshCrews() {
  const uid = state.user?.id;
  if (!uid) return;
  const epoch = authEpoch;
  const { data, error } = await fetchCrews();
  if (isStaleAuth(epoch, uid)) return;
  if (!error && Array.isArray(data)) {
    state.crewsList = data;
    state.crewsLoaded = true;
  } else if (error) {
    showToast(error.message || 'Could not load crews.');
  }
}

async function refreshBlocked() {
  const uid = state.user?.id;
  if (!uid) return;
  const epoch = authEpoch;
  const { data, error } = await fetchBlocked();
  if (isStaleAuth(epoch, uid)) return;
  if (!error && Array.isArray(data)) {
    state.blockedList = data;
  }
}

async function refreshFounder() {
  if (!isFounder()) return;
  const uid = state.user?.id;
  const epoch = authEpoch;
  const [[reportsRes, appealsRes], dashRes] = await Promise.all([
    fetchFounderQueue(),
    fetchFounderDashboard()
  ]);
  if (isStaleAuth(epoch, uid)) return;
  state.founderReports = !reportsRes.error && Array.isArray(reportsRes.data) ? reportsRes.data : [];
  state.founderAppeals = !appealsRes.error && Array.isArray(appealsRes.data) ? appealsRes.data : [];
  if (!dashRes.error && dashRes.data && typeof dashRes.data === 'object') {
    state.founderDashboard = dashRes.data;
    if (typeof dashRes.data.settings?.community_open === 'boolean') {
      state.communityOpen = dashRes.data.settings.community_open;
    }
  }
  state.founderLoaded = true;
}

async function loadAuthenticatedViews(force = false) {
  const uid = state.user?.id;
  if (!uid) return;
  const epoch = authEpoch;
  const tasks = [];
  if (state.view === 'app' && state.appSub === 'people' && (force || !state.peopleLoaded)) {
    tasks.push(refreshPeople(state.peopleSearch));
  }
  if (state.view === 'app' && state.appSub === 'people' && (force || !state.sharedPlansLoaded)) {
    tasks.push(refreshSharedPlans());
  }
  if (state.view === 'app' && state.appSub === 'calendar') {
    tasks.push(refreshCalendarAlerts());
    if (force || !state.crewsLoaded) tasks.push(refreshCrews());
  }
  if (state.view === 'app' && state.appSub === 'contribute' && (force || !state.organizersLoaded)) {
    tasks.push(refreshOrganizers());
  }
  if (state.view === 'social' && state.socialSub === 'crews') {
    if (force || !state.crewsLoaded) tasks.push(refreshCrews());
    if (force || !state.peopleLoaded) tasks.push(refreshPeople(''));
  }
  if (state.view === 'social' && state.socialSub === 'milestones' && (force || !state.peopleLoaded)) {
    tasks.push(refreshPeople(''));
  }
  if (state.view === 'app' && state.appSub === 'profile') {
    tasks.push(refreshBlocked());
  }
  if (state.view === 'app' && state.appSub === 'founder' && isFounder() && (force || !state.founderLoaded)) {
    tasks.push(refreshFounder());
    tasks.push(refreshOrganizers());
  }
  if (tasks.length) {
    await Promise.all(tasks);
    if (isStaleAuth(epoch, uid)) return;
    render();
  }
}

function setView(view, sub = null, scrollTarget = null) {
  state.view = view;
  if (sub && view === 'social') state.socialSub = sub;
  if (sub && view === 'app') {
    state.appSub = (sub === 'founder' && !isFounder()) ? 'people' : sub;
  }
  state.drawerOpen = false;
  syncUrlFromState(false);
  render();
  loadAuthenticatedViews(false);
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

function mountShell() {
  const root = document.getElementById('app');
  if (!root || document.getElementById('slot-body')) return;
  root.innerHTML = `
    <div id="slot-header"></div>
    <div id="slot-body" class="app-body"></div>
    <div id="slot-bottom-nav"></div>
    <div id="slot-overlay"></div>
    <div id="so-toast" class="toast" role="status" aria-live="polite"><span class="toast-dot"></span><span id="so-toast-msg"></span></div>
  `;
}

function syncActiveChipScroll() {
  document.querySelectorAll('.chips-scroll').forEach(container => {
    const active = container.querySelector('.chip.active, .chip.active-ink, .chip.active-sky, .chip[aria-pressed="true"]');
    if (!active || active === container.firstElementChild) {
      container.scrollLeft = 0;
      return;
    }
    const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
    if (maxScroll <= 0) {
      container.scrollLeft = 0;
      return;
    }
    const cRect = container.getBoundingClientRect();
    const aRect = active.getBoundingClientRect();
    const relLeft = (aRect.left - cRect.left) + container.scrollLeft;
    const centered = relLeft - (container.clientWidth - aRect.width) / 2;
    container.scrollLeft = Math.max(0, Math.min(maxScroll, Math.round(centered)));
  });
}

function render() {
  // Replacing the overlay mid-entry would erase the user's password.
  if (recovering() && recoveryForm && recoveryForm === document.getElementById('auth-form')) return;
  if (recoveryUserId && !recovering()) clearRecovery();
  mountShell();
  const activeId = document.activeElement?.id;
  const cursor = document.activeElement?.selectionStart;

  let mainHtml = '';
  if (state.view === 'home') mainHtml = renderHome();
  else if (state.view === 'explore') mainHtml = renderExplore();
  else if (state.view === 'social') mainHtml = renderSocial();
  else if (state.view === 'cities') mainHtml = renderCities();
  else mainHtml = renderMemberApp();

  document.getElementById('slot-header').innerHTML = renderHeader();
  document.getElementById('slot-body').innerHTML = `
    ${state.view === 'home' ? renderBanner() : ''}
    <main>${mainHtml}</main>
    ${renderFooter()}
  `;
  document.getElementById('slot-bottom-nav').innerHTML = renderBottomNav();
  document.getElementById('slot-overlay').innerHTML = `${renderDrawer()}${renderModal()}`;

  if (recovering()) recoveryForm = document.getElementById('auth-form');
  bindEvents();
  syncActiveChipScroll();
  requestAnimationFrame(syncActiveChipScroll);

  if (activeId && ['schedule-search', 'people-search-input', 'city-input-name', 'modal-city-name', 'home-group-input'].includes(activeId)) {
    const el = document.getElementById(activeId);
    if (el) {
      el.focus();
      try { el.setSelectionRange(cursor, cursor); } catch { /* ignore */ }
    }
  }
}

function applyPlace(name, stateCode, { closeModal = true } = {}) {
  const resolved = placeFor(name, stateCode);
  if (!resolved) {
    showToast('Please enter a valid U.S. city and state.');
    return false;
  }
  const confirmed = { name: resolved.name, state: resolved.state, confirmed: true };
  state.selectedPlace = confirmed;
  state.citySlug = marketSlugForPlace(confirmed);
  state.cityFormName = resolved.name;
  state.cityFormState = resolved.state;
  state.citySuggestMsg = '';
  saveLocal('so_place', confirmed);
  state.category = 'all';
  state.formatFilter = '';
  state.search = '';
  state.selectedDate = '';
  state.period = 'today';
  state.limit = 12;
  if (closeModal) state.modal = null;
  syncUrlFromState(false);
  render();
  showToast(`Now showing ${resolved.name}, ${resolved.state}`);
  return true;
}

function updateDatalistOptions(inputEl, stateEl, listEl) {
  if (!inputEl || !listEl) return;
  const raw = inputEl.value.trim();
  const stateCode = stateEl ? stateEl.value.trim().toUpperCase() : '';
  const matches = searchUsPlaces(raw, stateCode);
  listEl.innerHTML = matches
    .map(p => `<option value="${p.name.replace(/"/g, '&quot;')}, ${p.state}"></option>`)
    .join('');
}

function bindCityAutocomplete(inputId, stateId, listId) {
  const inputEl = document.getElementById(inputId);
  const stateEl = document.getElementById(stateId);
  const listEl = document.getElementById(listId);
  if (!inputEl || !listEl) return;

  inputEl.addEventListener('focus', () => {
    loadUsPlaces().then(loaded => {
      if (loaded) updateDatalistOptions(inputEl, stateEl, listEl);
    });
  }, { once: true });

  inputEl.addEventListener('input', e => {
    const val = e.target.value;
    const commaMatch = val.match(/^(.+?),\s*([A-Za-z]{2})$/);
    if (commaMatch) {
      const st = commaMatch[2].toUpperCase();
      if (US_STATES.includes(st)) {
        inputEl.value = commaMatch[1].trim();
        state.cityFormName = inputEl.value;
        if (stateEl) {
          stateEl.value = st;
          state.cityFormState = st;
        }
        listEl.innerHTML = '';
        return;
      }
    }
    state.cityFormName = val;
    loadUsPlaces().then(() => updateDatalistOptions(inputEl, stateEl, listEl));
  });

  if (stateEl) {
    stateEl.addEventListener('change', e => {
      state.cityFormState = e.target.value;
      loadUsPlaces().then(() => updateDatalistOptions(inputEl, stateEl, listEl));
    });
  }
}

function handleSuggestCity() {
  if (!navigator.geolocation) {
    state.citySuggestMsg = 'Location lookup is not available in this browser. Type your city and state instead.';
    render();
    return;
  }
  state.citySuggestMsg = 'Checking approximate location on this device...';
  render();
  navigator.geolocation.getCurrentPosition(
    async pos => {
      await loadUsPlaces();
      const suggested = suggestFromCoords(pos.coords);
      if (!suggested) {
        state.citySuggestMsg = 'Location was too approximate to suggest a city. Please type your city and state.';
        render();
        return;
      }
      state.cityFormName = suggested.name;
      state.cityFormState = suggested.state;
      state.citySuggestMsg = `Suggested ${suggested.name}, ${suggested.state}. Confirm to switch. No location was stored or sent.`;
      render();
    },
    () => {
      state.citySuggestMsg = 'Location permission was declined. Please type your city and state.';
      render();
    },
    { timeout: 6500, maximumAge: 0, enableHighAccuracy: false }
  );
}

function downloadJsonFile(filename, payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function showAuthInline(type, msg) {
  const errEl = document.getElementById('auth-error');
  const okEl = document.getElementById('auth-status');
  if (type === 'error') {
    state.authError = msg || '';
    state.authSuccess = '';
  } else {
    state.authSuccess = msg || '';
    state.authError = '';
  }
  if (errEl) {
    errEl.textContent = state.authError;
    errEl.hidden = !state.authError;
  }
  if (okEl) {
    okEl.textContent = state.authSuccess;
    okEl.hidden = !state.authSuccess;
  }
}

function openIcsModal(item, overrideDate = '', overrideTime = '') {
  if (!item) return;
  const city = getCity();
  const isIso = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  let resolvedDate = isIso(overrideDate) ? overrideDate : (isIso(item.date) ? item.date : '');
  if (!resolvedDate && typeof item.day === 'number') {
    resolvedDate = resolveNextMeetingDate(item, localNowParts(city.timeZone));
  }
  const resolvedTime = overrideTime || item.time || '';
  const isRecovery = Boolean(
    item.isRecovery
    || item.type === 'meeting'
    || item.kind === 'AA'
    || item.kind === 'NA'
    || item.kind === 'Recovery'
    || item.cat === 'AA'
    || item.cat === 'NA'
    || item.cat === 'recovery'
  );
  state.icsDraft = {
    id: item.id || '',
    title: item.title || '',
    venue: [item.place, item.address, item.city].filter(Boolean).join(', '),
    date: resolvedDate,
    time: resolvedTime,
    endDate: isIso(item.endDate) ? item.endDate : '',
    endTime: item.end || '',
    timeZone: city.timeZone || 'America/Chicago',
    discreet: isRecovery
  };
  state.modal = 'ics';
  render();
}

function renderAuthPolicyBox(kind) {
  const box = document.getElementById('auth-policy-box');
  if (!box) return;
  if (!kind || (box.dataset.policy === kind && !box.hidden)) {
    box.hidden = true;
    box.dataset.policy = '';
    return;
  }
  box.dataset.policy = kind;
  if (kind === 'guidelines') {
    box.innerHTML = `<div class="auth-policy-head"><strong>Community guidelines (${RULES_VERSION})</strong><button type="button" class="link-inline" id="auth-policy-close">Close</button></div>
      <p>1. Strictly alcohol free. Every event, hangout, and submission must be free of alcohol, bars, breweries, and BYOB.</p>
      <p>2. Respect recovery and anonymity. Never share someone else's attendance, sober date, or story without permission.</p>
      <p>3. Adults 18+ only. Use Report and Block if anyone crosses a boundary. Reports are reviewed manually and are not monitored for emergencies.</p>`;
  } else {
    box.innerHTML = `<div class="auth-policy-head"><strong>Privacy notice</strong><button type="button" class="link-inline" id="auth-policy-close">Close</button></div>
      <p>SoberOnly uses encrypted cloud storage for accounts, profiles, calendars, crews, and moderation, and secure transactional email for account alerts and resets.</p>
      <p>Discovery starts off. Your Home Group, saved calendar, and sobriety date remain private unless you explicitly choose to share them. You can export your data or request account deletion anytime in Profile &amp; Privacy.</p>`;
  }
  box.hidden = false;
  const closeBtn = document.getElementById('auth-policy-close');
  if (closeBtn) closeBtn.addEventListener('click', () => { box.hidden = true; box.dataset.policy = ''; });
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
    const periodNav = e.currentTarget.dataset.periodNav || null;
    if (periodNav) {
      state.period = periodNav;
      state.selectedDate = '';
      state.limit = 12;
    }
    setView(view, sub, scrollTarget);
  });
  on('[data-go-download]', 'click', () => setView('home', null, 'download'));
  on('[data-social-sub]', 'click', e => {
    state.socialSub = e.currentTarget.dataset.socialSub;
    syncUrlFromState(false);
    render();
    loadAuthenticatedViews(false);
    scrollToTopInstant();
  });

  on('[data-toggle-drawer]', 'click', () => { state.drawerOpen = !state.drawerOpen; render(); });
  on('[data-close-drawer]', 'click', () => { state.drawerOpen = false; render(); });
  on('[data-close-drawer-backdrop]', 'click', e => { if (e.target === e.currentTarget) { state.drawerOpen = false; render(); } });
  on('[data-drawer-auth]', 'click', e => {
    state.drawerOpen = false;
    state.authError = '';
    state.authSuccess = '';
    state.authTab = e.currentTarget.dataset.drawerAuth;
    state.modal = 'auth';
    render();
  });
  on('[data-drawer-fb]', 'click', e => { state.drawerOpen = false; state.fbType = e.currentTarget.dataset.drawerFb; state.modal = 'fb'; render(); });
  on('[data-drawer-legal]', 'click', e => {
    state.drawerOpen = false;
    state.legalTab = e.currentTarget.dataset.drawerLegal;
    state.modal = 'legal';
    syncUrlFromState(true);
    render();
  });

  on('[data-open-modal]', 'click', e => {
    const next = e.currentTarget.dataset.openModal;
    state.modal = next;
    state.lfcPresetEvent = '';
    if (next === 'city') {
      state.cityFormName = state.selectedPlace?.name || '';
      state.cityFormState = state.selectedPlace?.state || '';
      state.citySuggestMsg = '';
    }
    render();
  });
  on('[data-auth-open]', 'click', e => {
    state.authError = '';
    state.authSuccess = '';
    state.authTab = e.currentTarget.dataset.authOpen;
    state.modal = 'auth';
    render();
  });
  on('[data-auth-tab]', 'click', e => {
    state.authError = '';
    state.authSuccess = '';
    state.authTab = e.currentTarget.dataset.authTab;
    render();
  });
  on('[data-auth-policy]', 'click', e => {
    e.preventDefault();
    e.stopPropagation();
    renderAuthPolicyBox(e.currentTarget.dataset.authPolicy);
  });
  on('[data-fb-open]', 'click', e => { state.fbType = e.currentTarget.dataset.fbOpen; state.modal = 'fb'; render(); });
  on('[data-fb-type]', 'click', e => { state.fbType = e.currentTarget.dataset.fbType; render(); });
  on('[data-legal-open]', 'click', e => {
    state.legalTab = e.currentTarget.dataset.legalOpen;
    state.modal = 'legal';
    syncUrlFromState(true);
    render();
  });
  on('[data-legal-tab]', 'click', e => {
    state.legalTab = e.currentTarget.dataset.legalTab;
    syncUrlFromState(true);
    render();
  });
  on('[data-close-modal]', 'click', () => {
    state.modal = null;
    state.authError = '';
    state.authSuccess = '';
    syncUrlFromState(true);
    render();
  });
  on('[data-backdrop]', 'click', e => {
    if (e.target === e.currentTarget) {
      state.modal = null;
      state.authError = '';
      state.authSuccess = '';
      syncUrlFromState(true);
      render();
    }
  });
  on('[data-toast]', 'click', e => showToast(e.currentTarget.dataset.toast));

  // City picker (page & modal) + on-device autocomplete
  bindCityAutocomplete('city-input-name', 'city-input-state', 'us-city-choices');
  bindCityAutocomplete('modal-city-name', 'modal-city-state', 'modal-us-cities');

  const cityPickerForm = document.getElementById('city-picker-form');
  if (cityPickerForm) cityPickerForm.addEventListener('submit', e => {
    e.preventDefault();
    const name = document.getElementById('city-input-name')?.value.trim() || '';
    const st = document.getElementById('city-input-state')?.value.trim().toUpperCase() || '';
    applyPlace(name, st, { closeModal: false });
  });

  const modalCityForm = document.getElementById('modal-city-form');
  if (modalCityForm) modalCityForm.addEventListener('submit', e => {
    e.preventDefault();
    const name = document.getElementById('modal-city-name')?.value.trim() || '';
    const st = document.getElementById('modal-city-state')?.value.trim().toUpperCase() || '';
    applyPlace(name, st, { closeModal: true });
  });

  on('[data-pick-place]', 'click', e => {
    const raw = e.currentTarget.dataset.pickPlace || '';
    const [name, st] = raw.split('|');
    if (name && st) applyPlace(name, st, { closeModal: true });
  });

  on('[data-suggest-city]', 'click', handleSuggestCity);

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

  // Explore schedule controls
  on('[data-period]', 'click', e => {
    state.period = e.currentTarget.dataset.period;
    state.selectedDate = '';
    state.limit = 12;
    syncUrlFromState(true);
    render();
  });
  on('[data-cat]', 'click', e => { state.category = e.currentTarget.dataset.cat; state.limit = 12; render(); });
  on('[data-format]', 'click', e => { state.formatFilter = e.currentTarget.dataset.format; state.limit = 12; render(); });
  const scheduleDateEl = document.getElementById('schedule-date');
  if (scheduleDateEl) scheduleDateEl.addEventListener('change', e => {
    const val = e.target.value;
    state.selectedDate = val;
    state.period = val ? 'date' : 'today';
    state.limit = 12;
    render();
  });
  const searchEl = document.getElementById('schedule-search');
  if (searchEl) searchEl.addEventListener('input', e => { state.search = e.target.value; state.limit = 12; render(); });

  const showMoreBtn = document.getElementById('show-more-btn');
  if (showMoreBtn) showMoreBtn.addEventListener('click', () => { state.limit += 18; render(); });
  const resetBtn = document.getElementById('reset-filters-btn');
  if (resetBtn) resetBtn.addEventListener('click', () => {
    state.period = 'week';
    state.selectedDate = '';
    state.formatFilter = '';
    state.category = 'all';
    state.search = '';
    state.limit = 12;
    render();
  });

  // Private Calendar save / remove / discreet .ics
  on('[data-save-item]', 'click', async e => {
    const id = e.currentTarget.dataset.saveItem;
    const isGuest = !state.user;
    if (state.savedIds.has(id)) {
      if (isGuest) {
        state.savedIds.delete(id);
        state.weeklyIds.delete(id);
        saveGuestCalendarState();
        render();
        return showToast('Removed from My Calendar (device only)');
      }
      const uid = state.user.id;
      const epoch = authEpoch;
      const existing = state.savedMap.get(id);
      const existingWeekly = state.weeklyMap.get(id);
      state.savedIds.delete(id);
      state.savedMap.delete(id);
      state.weeklyIds.delete(id);
      state.weeklyMap.delete(id);
      if (existing?.entryId) {
        const { error } = await deleteCalendarEntry(uid, existing.entryId);
        if (isStaleAuth(epoch, uid)) return;
        if (error) {
          persistPendingOp({ opKey: `date:${id}`, type: 'date_delete', refId: id, entryId: existing.entryId });
          state.calendarSyncError = error.message || 'Could not remove saved item from your account.';
          render();
          return showToast('Could not sync removal. Marked pending sync.');
        }
        clearPendingOp(`date:${id}`);
      } else {
        clearPendingOp(`date:${id}`);
      }
      if (existingWeekly?.entryId) {
        const { error } = await deleteCalendarEntry(uid, existingWeekly.entryId);
        if (isStaleAuth(epoch, uid)) return;
        if (error) {
          persistPendingOp({ opKey: `weekly:${id}`, type: 'weekly_delete', refId: id, entryId: existingWeekly.entryId });
          state.calendarSyncError = error.message || 'Could not remove weekly repeat.';
          render();
          return showToast('Could not sync weekly removal. Marked pending sync.');
        }
        clearPendingOp(`weekly:${id}`);
      } else {
        clearPendingOp(`weekly:${id}`);
      }
      render();
      return showToast('Removed from your account calendar.');
    }

    const city = getCity();
    const rawEntry = filteredSchedule().find(x => x.id === id)
      || getHomePreview().find(x => x.id === id)
      || allEvents().find(x => x.id === id)
      || state.meetings.find(x => x.id === id);
    const entry = rawEntry && !rawEntry.date && typeof rawEntry.day === 'number'
      ? { ...rawEntry, date: resolveNextMeetingDate(rawEntry, localNowParts(city.timeZone)) }
      : (rawEntry || { id, date: localNowParts(city.timeZone).isoDate, title: id });

    state.savedIds.add(id);
    if (isGuest) {
      saveGuestCalendarState();
      render();
      return showToast('Saved on this device only.');
    }

    const uid = state.user.id;
    const epoch = authEpoch;
    const zone = city.timeZone || 'America/Chicago';
    state.savedMap.set(id, {
      entryId: null,
      date: entry.date || '',
      time: entry.time || '',
      title: entry.title || '',
      place: entry.place || '',
      zone
    });
    const { data, error } = await saveCalendarEntry(uid, entry, 'date', zone);
    if (isStaleAuth(epoch, uid)) return;
    if (error) {
      persistPendingOp({ opKey: `date:${id}`, type: 'date_add', item: { id: entry.id, title: entry.title, date: entry.date, time: entry.time, place: entry.place }, zone });
      state.calendarSyncError = error.message || 'Could not sync this item to your account.';
      render();
      return showToast('Could not sync right now. Kept on this device until synced.');
    }
    state.savedMap.set(id, {
      entryId: data.entry_id,
      date: data.local_day || entry.date || '',
      time: data.local_time ? String(data.local_time).slice(0, 5) : (entry.time || ''),
      title: data.title || entry.title || '',
      place: data.place || entry.place || '',
      zone: data.zone || zone
    });
    clearPendingOp(`date:${id}`);
    render();
    showToast('Saved to your SoberOnly account.');
  });

  on('[data-ics-item]', 'click', e => {
    const id = e.currentTarget.dataset.icsItem;
    const d = e.currentTarget.dataset.icsDate || '';
    const t = e.currentTarget.dataset.icsTime || '';
    const item = filteredSchedule().find(x => x.id === id)
      || getHomePreview().find(x => x.id === id)
      || allEvents().find(x => x.id === id)
      || state.meetings.find(x => x.id === id);
    if (item) openIcsModal(item, d, t);
  });
  on('[data-ics-saved]', 'click', e => {
    const id = e.currentTarget.dataset.icsSaved;
    const d = e.currentTarget.dataset.icsDate || '';
    const t = e.currentTarget.dataset.icsTime || '';
    const item = allEvents().find(x => x.id === id) || state.meetings.find(x => x.id === id);
    if (item) openIcsModal(item, d, t);
  });
  const icsDiscreet = document.getElementById('ics-discreet');
  if (icsDiscreet) icsDiscreet.addEventListener('change', e => {
    const preview = document.getElementById('ics-summary-preview');
    const draft = state.icsDraft || {};
    if (state.icsDraft) state.icsDraft.discreet = Boolean(e.target.checked);
    if (preview) preview.textContent = e.target.checked ? 'Personal plan' : (draft.title || 'Personal plan');
  });
  const icsForm = document.getElementById('ics-form');
  if (icsForm) icsForm.addEventListener('submit', e => {
    e.preventDefault();
    const draft = state.icsDraft || {};
    const isoDate = document.getElementById('ics-date')?.value || '';
    const timeStr = document.getElementById('ics-time')?.value || '';
    const discreet = Boolean(document.getElementById('ics-discreet')?.checked);
    const ok = downloadIcs({
      id: draft.id,
      title: draft.title,
      venue: draft.venue,
      isoDate,
      timeStr,
      endDate: draft.endDate,
      endTime: draft.endTime,
      timeZone: draft.timeZone || getCity().timeZone,
      discreet
    });
    if (ok) {
      state.modal = null;
      state.icsDraft = null;
      render();
    }
  });

  // Looking for company drafts (local until live server table is connected)
  on('[data-lfc-for]', 'click', e => { state.lfcPresetEvent = e.currentTarget.dataset.lfcFor; state.modal = 'lfc'; render(); });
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

  // Crews v2 (live signed-in operations)
  const refreshCrewsBtn = document.getElementById('refresh-crews-btn');
  if (refreshCrewsBtn) refreshCrewsBtn.addEventListener('click', async () => {
    await refreshCrews();
    render();
  });
  const createCrewForm = document.getElementById('create-crew-form');
  if (createCrewForm) createCrewForm.addEventListener('submit', async e => {
    e.preventDefault();
    const title = document.getElementById('crew-title-input')?.value.trim() || '';
    if (!title) return;
    const { error } = await createCrew(title);
    if (error) return showToast(error.message || 'Could not create crew.');
    createCrewForm.reset();
    await refreshCrews();
    render();
    showToast('Crew created.');
  });
  on('[data-join-crew]', 'click', async e => {
    const id = e.currentTarget.dataset.joinCrew;
    const { error } = await joinCrew(id);
    if (error) return showToast(error.message || 'Could not join crew.');
    await refreshCrews();
    render();
    showToast('Joined crew.');
  });
  on('[data-leave-crew]', 'click', async e => {
    const id = e.currentTarget.dataset.leaveCrew;
    const { error } = await leaveCrew(id);
    if (error) return showToast(error.message || 'Could not update crew.');
    await refreshCrews();
    render();
    showToast('Updated crew membership.');
  });
  on('[data-open-outing]', 'click', e => {
    state.activeOutingCrewId = e.currentTarget.dataset.openOuting;
    state.modal = 'outing';
    render();
  });
  document.querySelectorAll('[data-invite-crew-form]').forEach(form => {
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const crewId = form.dataset.inviteCrewForm;
      const personId = form.elements.person?.value || '';
      if (!crewId || !personId) return;
      const { error } = await inviteToCrew(crewId, personId);
      if (error) return showToast(error.message || 'Could not send crew invite.');
      showToast('Crew invite sent.');
      await refreshCrews();
      render();
    });
  });
  const outingForm = document.getElementById('crew-outing-form');
  if (outingForm) outingForm.addEventListener('submit', async e => {
    e.preventDefault();
    if (!state.activeOutingCrewId) return;
    const payload = {
      crew: state.activeOutingCrewId,
      title: document.getElementById('outing-title')?.value.trim() || '',
      place: document.getElementById('outing-place')?.value.trim() || '',
      starts: document.getElementById('outing-starts')?.value || '',
      capacity: Number(document.getElementById('outing-capacity')?.value || 8),
      cost: document.getElementById('outing-cost')?.value.trim() || 'Ask host',
      accessibility: document.getElementById('outing-access')?.value.trim() || 'Check with host'
    };
    const { error } = await createCrewOuting(payload);
    if (error) return showToast(error.message || 'Could not create outing.');
    state.modal = null;
    state.activeOutingCrewId = null;
    await refreshCrews();
    render();
    showToast('Crew outing shared.');
  });
  on('[data-reserve-outing]', 'click', async e => {
    const id = e.currentTarget.dataset.reserveOuting;
    const rev = Number(e.currentTarget.dataset.rev || 1);
    const { error } = await reserveCrewSeat(id, rev);
    if (error) return showToast(error.message || 'Could not reserve seat.');
    await refreshCrews();
    render();
    showToast('Your seat is saved.');
  });
  on('[data-release-outing]', 'click', async e => {
    const id = e.currentTarget.dataset.releaseOuting;
    const { error } = await releaseCrewSeat(id);
    if (error) return showToast(error.message || 'Could not release seat.');
    await refreshCrews();
    render();
    showToast('Seat released.');
  });
  on('[data-cancel-outing]', 'click', async e => {
    const id = e.currentTarget.dataset.cancelOuting;
    if (!window.confirm('Cancel this crew outing and clear all reservations?')) return;
    const { error } = await cancelCrewOuting(id);
    if (error) return showToast(error.message || 'Could not cancel outing.');
    await refreshCrews();
    render();
    showToast('Outing cancelled.');
  });
  on('[data-open-discussion]', 'click', async e => {
    const id = e.currentTarget.dataset.openDiscussion;
    const allOutings = state.crewsList.flatMap(g => (g.outings || []).map(o => ({ ...o, crewName: g.title })));
    state.activeDiscussionOuting = allOutings.find(o => o.id === id) || { id, title: 'Outing discussion' };
    const { data, error } = await fetchOutingDiscussion(id);
    if (error) return showToast(error.message || 'Could not load discussion.');
    state.activeDiscussionComments = Array.isArray(data) ? [...data].reverse() : [];
    state.modal = 'discussion';
    render();
  });
  const commentForm = document.getElementById('outing-comment-form');
  if (commentForm) commentForm.addEventListener('submit', async e => {
    e.preventDefault();
    const outingId = state.activeDiscussionOuting?.id;
    const body = document.getElementById('outing-comment-input')?.value.trim() || '';
    if (!outingId || !body) return;
    const { error } = await postOutingComment(outingId, body);
    if (error) return showToast(error.message || 'Could not post comment.');
    const { data } = await fetchOutingDiscussion(outingId);
    state.activeDiscussionComments = Array.isArray(data) ? [...data].reverse() : [];
    render();
    showToast('Comment posted.');
  });
  on('[data-remove-comment]', 'click', async e => {
    const commentId = e.currentTarget.dataset.removeComment;
    const outingId = state.activeDiscussionOuting?.id;
    if (!outingId || !commentId) return;
    if (!window.confirm('Remove this comment from the discussion?')) return;
    const { error } = await removeOutingComment(outingId, commentId);
    if (error) return showToast(error.message || 'Could not remove comment.');
    const { data } = await fetchOutingDiscussion(outingId);
    state.activeDiscussionComments = Array.isArray(data) ? [...data].reverse() : [];
    render();
    showToast('Comment removed.');
  });

  // Free Tonight & Go Together (live shared_plans)
  on('[data-hide-avail]', 'click', async () => {
    const { error } = await hideAvailability();
    if (error) return showToast(error.message || 'Could not hide availability.');
    await refreshSharedPlans();
    render();
    showToast('Availability hidden.');
  });
  on('[data-open-propose]', 'click', async e => {
    state.proposePersonId = e.currentTarget.dataset.openPropose || '';
    if (!state.peopleLoaded) await refreshPeople('');
    state.modal = 'propose';
    render();
  });
  on('[data-agree-plan]', 'click', async e => {
    const id = e.currentTarget.dataset.agreePlan;
    if (!window.confirm('Agree to go together and reveal the destination? You can still withdraw.')) return;
    const { error } = await agreeGoTogether(id);
    if (error) return showToast(error.message || 'Could not confirm plan.');
    await refreshSharedPlans();
    render();
    showToast('Plan agreed. Destination is now visible.');
  });
  on('[data-withdraw-plan]', 'click', async e => {
    const id = e.currentTarget.dataset.withdrawPlan;
    const { error } = await withdrawGoTogether(id);
    if (error) return showToast(error.message || 'Could not update invitation.');
    await refreshSharedPlans();
    render();
    showToast('Invitation removed.');
  });
  const availForm = document.getElementById('available-form');
  if (availForm) availForm.addEventListener('submit', async e => {
    e.preventDefault();
    const activity = document.getElementById('avail-activity')?.value || 'Coffee';
    const area = document.getElementById('avail-area')?.value || 'Omaha area';
    const until = document.getElementById('avail-until')?.value || '';
    const { error } = await shareAvailability({ activity, area, until });
    if (error) return showToast(error.message || 'Could not share availability.');
    state.modal = null;
    await refreshSharedPlans();
    render();
    showToast('Availability shared with accepted friends.');
  });
  const proposeForm = document.getElementById('propose-form');
  if (proposeForm) proposeForm.addEventListener('submit', async e => {
    e.preventDefault();
    const person = document.getElementById('propose-person')?.value || '';
    const area = document.getElementById('propose-area')?.value || 'Omaha area';
    const destination = document.getElementById('propose-dest')?.value.trim() || '';
    const starts = document.getElementById('propose-starts')?.value || '';
    const hours = document.getElementById('propose-hours')?.value || '2';
    const consent = Boolean(document.getElementById('propose-consent')?.checked);
    if (!consent) return showToast('Please confirm you agree to reveal the destination upon acceptance.');
    const { error } = await proposeGoTogether({ person, area, destination, starts, hours });
    if (error) return showToast(error.message || 'Could not send invitation.');
    state.modal = null;
    await refreshSharedPlans();
    render();
    showToast('Go Together invitation sent.');
  });

  // Milestone cheer reactions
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

  // Submit & Digest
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
    showToast(`Added to digest waitlist (${state.digestDay}).`);
  });

  const subForm = document.getElementById('submit-event-form');
  if (subForm) subForm.addEventListener('submit', async e => {
    e.preventDefault();
    const cat = document.getElementById('sub-cat').value;
    const row = {
      id: `sub-${Date.now()}`,
      cat,
      kind: cat === 'activity' ? 'Activity' : cat === 'meeting' ? 'Recovery' : 'Social',
      title: document.getElementById('sub-title').value.trim(),
      date: document.getElementById('sub-date').value,
      time: document.getElementById('sub-time').value,
      place: document.getElementById('sub-place').value.trim(),
      url: document.getElementById('sub-url').value.trim(),
      city: getCity().short,
      claimOrganizer: document.getElementById('sub-org').checked,
      src: 'Pending review'
    };
    if (!isStrictlySoberEvent(row)) return showToast('Blocked by sober guardrail. Please submit alcohol free events only.');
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
    state.lfc.unshift({ id: `lfc-${Date.now()}`, name, c: '#121318', badge: 'Draft post', ev, when: 'Upcoming', note, size, joined: 0 });
    saveLocal('so_lfc', state.lfc);
    await insertV3Row('company_posts', { city_slug: state.citySlug, author_name: name, event_title: ev, note, max_size: size, user_id: state.user?.id || null });
    state.modal = null;
    render();
    showToast('Saved draft to Looking for company.');
  });

  const fbForm = document.getElementById('fb-form');
  if (fbForm) fbForm.addEventListener('submit', async e => {
    e.preventDefault();
    const text = document.getElementById('fb-text').value.trim();
    const ctx = `${getCity().name}, ${state.device}`;
    if (state.user) {
      const { error } = await submitMemberFeedback(`${state.fbType} | ${text}`);
      if (error) return showToast(error.message || 'Could not send feedback right now.');
    } else {
      state.inbox.unshift({ id: `fb-${Date.now()}`, type: state.fbType, ctx, text, done: false });
      saveLocal('so_inbox', state.inbox);
      await insertV3Row('feedback_reports', { kind: state.fbType, city_slug: state.citySlug, context: ctx, body: text, user_id: null });
    }
    state.modal = null;
    render();
    showToast(`${state.fbType} sent. Thank you.`);
  });

  // Authentication
  const authForm = document.getElementById('auth-form');
  if (authForm) authForm.addEventListener('submit', async e => {
    e.preventDefault();
    const submitBtn = document.getElementById('auth-submit-btn');
    if (submitBtn?.disabled) return;

    const setBusy = busy => {
      if (submitBtn) submitBtn.disabled = busy;
    };

    if (state.authTab === 'newpass') {
      const password = document.getElementById('auth-password')?.value || '';
      if (password.length < 8) return showAuthInline('error', 'Choose a password with at least 8 characters.');
      setBusy(true);
      try {
        return await submitRecovery(password, authForm);
      } finally {
        setBusy(false);
      }
    }

    const email = (document.getElementById('auth-email')?.value || '').trim();
    if (!email) return showAuthInline('error', 'Enter a valid email address.');

    if (state.authTab === 'reset') {
      setBusy(true);
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname });
        if (error) return showAuthInline('error', error.message || 'Could not send reset email.');
        showAuthInline('ok', 'If an account exists for ' + email + ', check that inbox for the newest reset link.');
        return showToast('Check the exact address, including any +alias.');
      } finally {
        setBusy(false);
      }
    }

    const password = document.getElementById('auth-password')?.value || '';
    if (password.length < 8) return showAuthInline('error', 'Password must be at least 8 characters.');

    if (state.authTab === 'join') {
      const consent = Boolean(document.getElementById('auth-consent')?.checked);
      if (!consent) {
        return showAuthInline('error', 'Confirm that you are 18 or older and agree to the Community guidelines and Privacy notice before creating an account.');
      }
      setBusy(true);
      try {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin + window.location.pathname,
            data: { adult: true, rules: RULES_VERSION }
          }
        });
        if (error) {
          const rawMsg = String(error.message || '');
          if (/enrollment closed|database error saving new user/i.test(rawMsg)) {
            return showAuthInline('error', 'Account signup could not be completed. Confirm the 18+ and Community guidelines box and try again, or contact soberonlyapp@gmail.com for help.');
          }
          return showAuthInline('error', rawMsg || 'Could not create your account right now.');
        }
        if (!data?.session && Array.isArray(data?.user?.identities) && data.user.identities.length === 0) {
          return showAuthInline('error', 'An account with this email may already exist. Try signing in or resetting your password.');
        }
        if (data?.session?.user) {
          resetMemberState({ loadGuest: false });
          state.session = data.session;
          state.user = data.session.user;
          currentAuthUserId = data.session.user.id;
          state.modal = null;
          state.authError = '';
          state.authSuccess = '';
          await hydrateMember();
          state.view = 'app';
          state.appSub = 'profile';
          syncUrlFromState(false);
          render();
          await loadAuthenticatedViews(true);
          return showToast('Account created. Set your display name below.');
        }
        const pwInput = document.getElementById('auth-password');
        if (pwInput) pwInput.value = '';
        showAuthInline('ok', 'Account created. Check your email to confirm your address, then sign in to set your display name.');
        return showToast('Check your email to confirm your account.');
      } finally {
        setBusy(false);
      }
    }

    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return showAuthInline('error', error.message || 'Could not sign in.');
      resetMemberState({ loadGuest: false });
      state.session = data.session;
      state.user = data.user;
      currentAuthUserId = data.user?.id || null;
      state.modal = null;
      state.authError = '';
      state.authSuccess = '';
      await hydrateMember();
      state.view = 'app';
      state.appSub = state.profile?.display_name ? 'people' : 'profile';
      syncUrlFromState(false);
      render();
      await loadAuthenticatedViews(true);
      showToast('Signed in to SoberOnly.');
    } finally {
      setBusy(false);
    }
  });

  on('[data-signout]', 'click', async () => {
    currentAuthUserId = null;
    state.session = null;
    state.user = null;
    resetMemberState({ loadGuest: true });
    state.drawerOpen = false;
    state.view = 'home';
    syncUrlFromState(false);
    render();
    try {
      localStorage.setItem('so_auth_sync', String(Date.now()));
    } catch {
      // Ignore storage restrictions
    }
    await supabase.auth.signOut().catch(() => {});
    showToast('Signed out.');
  });

  // Member App sub-navigation
  on('[data-app-sub]', 'click', e => {
    const nextSub = e.currentTarget.dataset.appSub;
    if (nextSub === 'founder' && !isFounder()) return;
    state.appSub = nextSub;
    syncUrlFromState(false);
    render();
    loadAuthenticatedViews(false);
    scrollToTopInstant();
  });

  // People & Chat live actions
  const peopleSearchForm = document.getElementById('people-search-form');
  if (peopleSearchForm) peopleSearchForm.addEventListener('submit', async e => {
    e.preventDefault();
    const val = document.getElementById('people-search-input')?.value.trim() || '';
    state.peopleSearch = val;
    await refreshPeople(val);
    render();
  });
  const peopleClearBtn = document.getElementById('people-clear-btn');
  if (peopleClearBtn) peopleClearBtn.addEventListener('click', async () => {
    state.peopleSearch = '';
    await refreshPeople('');
    render();
  });
  const refreshPeopleBtn = document.getElementById('refresh-people-btn');
  if (refreshPeopleBtn) refreshPeopleBtn.addEventListener('click', async () => {
    await refreshPeople(state.peopleSearch);
    render();
  });
  on('[data-open-thread]', 'click', async e => {
    const personId = e.currentTarget.dataset.openThread;
    await refreshThread(personId);
    render();
  });
  const refreshThreadBtn = document.getElementById('refresh-thread-btn');
  if (refreshThreadBtn) refreshThreadBtn.addEventListener('click', async () => {
    await refreshThread(state.activePersonId);
    render();
  });
  const chatForm = document.getElementById('chat-form');
  if (chatForm) chatForm.addEventListener('submit', async e => {
    e.preventDefault();
    const txt = document.getElementById('chat-input')?.value.trim() || '';
    if (!txt || !state.activePersonId) return;
    const { error } = await sendDirectMessage(state.activePersonId, txt);
    if (error) return showToast(error.message || 'Could not send message.');
    await refreshThread(state.activePersonId);
    render();
  });

  on('[data-person-op]', 'click', async e => {
    const op = e.currentTarget.dataset.personOp;
    const personId = e.currentTarget.dataset.personId;
    if (!state.user || !personId) return;
    if (op === 'block' && !window.confirm('Block this member and remove any connection or conversation?')) return;
    if (op === 'disconnect' && !window.confirm('Remove this connection or cancel the request?')) return;
    let params = { person: personId };
    if (op === 'report') {
      const reason = window.prompt('Briefly explain what happened (reports are reviewed manually and are not monitored for emergencies).');
      if (!reason || !reason.trim()) return;
      params = { person: personId, category: 'safety', reason: reason.trim() };
    }
    const { error } = await callMemberAction(op, params);
    if (error) return showToast(error.message || `Could not complete ${op}.`);
    const messages = {
      request: 'Friend request sent.',
      accept: 'Friend request accepted.',
      disconnect: 'Connection removed.',
      mute: 'Member muted.',
      unmute: 'Member unmuted.',
      block: 'Member blocked.',
      unblock: 'Member unblocked.',
      report: 'Report submitted for manual review.'
    };
    showToast(messages[op] || 'Updated.');
    if (op === 'block' && state.activePersonId === personId) {
      state.activePersonId = null;
      state.activeMessages = [];
    }
    await Promise.all([refreshPeople(state.peopleSearch), refreshBlocked()]);
    render();
  });

  // Profile & Privacy
  const syncProfileDraftFromDom = () => {
    const nameEl = document.getElementById('prof-name');
    if (!nameEl) return;
    state.profileDraft = {
      ...state.profileDraft,
      displayName: nameEl.value,
      handle: document.getElementById('prof-handle')?.value || '',
      city: document.getElementById('prof-city')?.value || '',
      bio: document.getElementById('prof-bio')?.value || '',
      discoverable: Boolean(document.getElementById('prof-discoverable')?.checked),
      showFounding: document.getElementById('prof-show-founding') ? document.getElementById('prof-show-founding').checked : state.profileDraft.showFounding,
      showTester: document.getElementById('prof-show-tester') ? document.getElementById('prof-show-tester').checked : state.profileDraft.showTester,
      showOriginal: document.getElementById('prof-show-original') ? document.getElementById('prof-show-original').checked : state.profileDraft.showOriginal,
      sobrietyDate: document.getElementById('prof-sober-date')?.value || '',
      sobrietyVisibility: document.getElementById('prof-sober-vis')?.value || 'private',
      sharingConfirmed: Boolean(document.getElementById('prof-consent')?.checked)
    };
  };

  on('[data-prof-interest]', 'click', e => {
    const btn = e.currentTarget;
    const tag = btn.dataset.profInterest;
    syncProfileDraftFromDom();
    const list = Array.isArray(state.profileDraft.interests) ? [...state.profileDraft.interests] : [];
    const idx = list.indexOf(tag);
    let selected = false;
    if (idx >= 0) {
      list.splice(idx, 1);
      selected = false;
    } else {
      list.push(tag);
      selected = true;
    }
    state.profileDraft.interests = list;
    btn.classList.toggle('active-sky', selected);
    btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
  });

  const profFaithToggle = document.getElementById('prof-faith-toggle');
  if (profFaithToggle) profFaithToggle.addEventListener('change', async e => {
    if (!state.user) return;
    const checked = e.target.checked;
    const { data, error } = await callMemberAction('set_content_options', { faith: checked });
    if (error) {
      e.target.checked = !checked;
      return showToast(error.message || 'Could not update preference.');
    }
    state.faithEnabled = data?.enabled === true;
    state.faithData = state.faithEnabled ? data : null;
    render();
    showToast(state.faithEnabled ? 'Private faith resources turned on.' : 'Private faith resources turned off.');
  });

  const profForm = document.getElementById('profile-form');
  if (profForm) {
    profForm.addEventListener('input', syncProfileDraftFromDom);
    profForm.addEventListener('change', syncProfileDraftFromDom);
  }
  if (profForm) profForm.addEventListener('submit', async e => {
    e.preventDefault();
    if (!state.user) return showToast('Sign in to save your profile.');
    const handle = (document.getElementById('prof-handle')?.value || '').trim().toLowerCase();
    if (!/^[a-z][a-z0-9_]{2,29}$/.test(handle)) {
      return showToast('Handle must start with a letter and use 3 to 30 lowercase letters, numbers, or underscores.');
    }
    const draft = {
      ...state.profileDraft,
      handle,
      displayName: (document.getElementById('prof-name')?.value || '').trim(),
      city: (document.getElementById('prof-city')?.value || '').trim() || getCity().short,
      bio: (document.getElementById('prof-bio')?.value || '').trim(),
      discoverable: Boolean(document.getElementById('prof-discoverable')?.checked),
      showFounding: document.getElementById('prof-show-founding') ? document.getElementById('prof-show-founding').checked : state.profileDraft.showFounding,
      showTester: document.getElementById('prof-show-tester') ? document.getElementById('prof-show-tester').checked : state.profileDraft.showTester,
      showOriginal: document.getElementById('prof-show-original') ? document.getElementById('prof-show-original').checked : state.profileDraft.showOriginal,
      sobrietyDate: document.getElementById('prof-sober-date')?.value || '',
      sobrietyVisibility: document.getElementById('prof-sober-vis')?.value || 'private',
      sharingConfirmed: Boolean(document.getElementById('prof-consent')?.checked)
    };
    const visibility = draft.sharingConfirmed ? draft.sobrietyVisibility : 'private';
    const card = {
      handle: draft.handle,
      display_name: draft.displayName,
      city: draft.city,
      bio: draft.bio,
      interests: Array.isArray(draft.interests) ? draft.interests : [],
      discoverable: draft.discoverable,
      show_founding: draft.showFounding,
      show_tester: draft.showTester,
      show_original: draft.showOriginal
    };
    const preferences = {
      sobriety_date: draft.sobrietyDate || null,
      display_mode: draft.displayMode || 'duration',
      sobriety_visibility: visibility,
      sharing_confirmed_at: visibility === 'private' ? null : new Date().toISOString()
    };
    if (state.selectedPlace?.confirmed === true) {
      preferences.home_city = {
        name: state.selectedPlace.name,
        state: state.selectedPlace.state,
        confirmed: true
      };
    }
    const { ok, error } = await saveMemberProfile(state.user.id, card, preferences);
    if (!ok) return showToast(error?.message || 'Could not save profile right now.');
    state.profileDraft = draft;
    state.discovery = draft.discoverable;
    state.profile = { ...(state.profile || {}), ...card, ...preferences };
    showToast('Profile and privacy settings saved.');
    render();
  });

  // Account management actions
  on('[data-account-action]', 'click', async e => {
    const action = e.currentTarget.dataset.accountAction;
    if (!state.user) return showToast('Sign in to manage your account.');
    if (action === 'others') {
      const { error } = await signOutOtherSessions();
      return showToast(error ? (error.message || 'Could not sign out other devices.') : 'Signed out of other devices.');
    }
    if (action === 'export') {
      const { data, error } = await exportAccountData();
      if (error || !data) return showToast(error?.message || 'Could not export account data.');
      downloadJsonFile('private-export.json', data);
      return showToast('Downloaded private-export.json.');
    }
    if (action === 'delete') {
      if (isFounder()) return showToast('Founder accounts cannot self delete.');
      const confirmed = window.prompt('Type DELETE in all caps to request deletion of your SoberOnly account.');
      if (confirmed !== 'DELETE') return;
      const { error } = await requestAccountDeletion('DELETE');
      if (error) return showToast(error.message || 'Could not submit deletion request.');
      await supabase.auth.signOut();
      state.session = null;
      currentAuthUserId = null;
      state.user = null;
      resetMemberState({ loadGuest: true });
      state.view = 'home';
      syncUrlFromState(false);
      render();
      try { localStorage.setItem('so_auth_sync', String(Date.now())); } catch { /* ignore */ }
      showToast('Account deletion request submitted.');
    }
  });

  // Private Calendar settings & truthful sync handlers
  const hgInput = document.getElementById('home-group-input');
  const hgSaveBtn = document.getElementById('home-group-save-btn');
  if (hgInput) hgInput.addEventListener('change', e => {
    saveMemberHomeGroup(e.target.value);
  });
  if (hgSaveBtn) hgSaveBtn.addEventListener('click', () => {
    saveMemberHomeGroup(document.getElementById('home-group-input')?.value || '');
  });

  const retrySyncBtn = document.getElementById('retry-calendar-sync-btn');
  if (retrySyncBtn) retrySyncBtn.addEventListener('click', () => {
    replayPendingCalendarOps();
  });

  const importLegacyBtn = document.getElementById('import-legacy-cal-btn');
  if (importLegacyBtn) importLegacyBtn.addEventListener('click', async () => {
    const uid = state.user?.id;
    if (!uid) return;
    const legacy = readLegacyLocalCalendar();
    const zone = getCity().timeZone || 'America/Chicago';
    if (legacy.homeGroup && !state.homeGroup) {
      persistPendingOp({ opKey: 'home_group', type: 'home_group_set', label: legacy.homeGroup, zone });
    }
    for (const pp of legacy.personalPlans) {
      const entryId = makeUuid();
      const item = { id: entryId, entryId, title: pp.title || 'Plan', date: pp.date || '', time: pp.time || '12:00', place: pp.place || '', zone, synced: false };
      if (item.date) {
        persistPendingOp({ opKey: `plan:${entryId}`, type: 'plan_add', item, zone });
      }
    }
    for (const refId of legacy.savedIds) {
      if (state.savedIds.has(refId)) continue;
      const found = allEvents().find(x => x.id === refId) || state.meetings.find(x => x.id === refId);
      const date = found?.date || (typeof found?.day === 'number' ? resolveNextMeetingDate(found, localNowParts(zone)) : localNowParts(zone).isoDate);
      const item = { id: refId, title: found?.title || refId, date, time: found?.time || '', place: found?.place || '' };
      persistPendingOp({ opKey: `date:${refId}`, type: 'date_add', item, zone });
    }
    for (const refId of legacy.weeklyIds) {
      if (state.weeklyIds.has(refId)) continue;
      const found = allEvents().find(x => x.id === refId) || state.meetings.find(x => x.id === refId);
      const date = found?.date || (typeof found?.day === 'number' ? resolveNextMeetingDate(found, localNowParts(zone)) : localNowParts(zone).isoDate);
      const item = { id: refId, title: found?.title || refId, date, time: found?.time || '', place: found?.place || '' };
      persistPendingOp({ opKey: `weekly:${refId}`, type: 'weekly_add', item, zone });
    }
    applyPendingOverlay();
    clearLegacyLocalCalendar();
    await replayPendingCalendarOps();
  });

  const discardLegacyBtn = document.getElementById('discard-legacy-cal-btn');
  if (discardLegacyBtn) discardLegacyBtn.addEventListener('click', () => {
    if (!window.confirm('Discard the earlier device-only calendar copies from this browser?')) return;
    clearLegacyLocalCalendar();
    render();
    showToast('Old device-only copies discarded.');
  });

  const ca = document.getElementById('cal-alerts-toggle');
  if (ca) ca.addEventListener('change', async e => {
    const checked = e.target.checked;
    if (state.user) {
      const uid = state.user.id;
      const epoch = authEpoch;
      const { data, error } = checked ? await enableCalendarAlerts() : await disableCalendarAlerts();
      if (isStaleAuth(epoch, uid)) return;
      if (error) {
        e.target.checked = !checked;
        return showToast(error.message || 'Could not update schedule alerts.');
      }
      state.calendarAlerts = data || { enabled: checked, items: [] };
      render();
      return showToast(checked ? 'Schedule alerts turned on.' : 'Schedule alerts turned off.');
    }
    state.calAlerts = checked;
    showToast(state.calAlerts ? 'Calendar alerts on' : 'Calendar alerts off');
  });
  on('[data-cal-sub]', 'click', e => {
    state.calendarSub = e.currentTarget.dataset.calSub;
    saveNavTab();
    render();
  });
  on('[data-ack-alerts]', 'click', async e => {
    const uid = state.user?.id;
    const epoch = authEpoch;
    const rev = Number(e.currentTarget.dataset.ackAlerts || 0);
    const { data, error } = await ackCalendarAlerts(rev);
    if (isStaleAuth(epoch, uid)) return;
    if (error) return showToast(error.message || 'Could not clear alerts.');
    state.calendarAlerts = data || { enabled: true, items: [] };
    render();
    showToast('Alerts marked reviewed.');
  });
  const planForm = document.getElementById('personal-plan-form');
  if (planForm) planForm.addEventListener('submit', async e => {
    e.preventDefault();
    const title = document.getElementById('plan-title')?.value.trim() || '';
    const date = document.getElementById('plan-date')?.value || '';
    const time = document.getElementById('plan-time')?.value || '18:00';
    const place = document.getElementById('plan-place')?.value.trim() || '';
    if (!title || !date) return;
    const zone = getCity().timeZone || 'America/Chicago';

    if (!state.user) {
      const item = { id: `plan-${Date.now()}`, title, date, time, place, zone, synced: false };
      state.personalPlans.unshift(item);
      saveGuestCalendarState();
      state.modal = null;
      render();
      return showToast('Personal plan saved on this device only.');
    }

    const uid = state.user.id;
    const epoch = authEpoch;
    const entryId = makeUuid();
    const item = { id: entryId, entryId, title, date, time, place, zone, synced: false };
    state.personalPlans.unshift(item);
    state.modal = null;

    const { data, error } = await saveCalendarEntry(uid, item, 'plan', zone);
    if (isStaleAuth(epoch, uid)) return;
    if (error) {
      persistPendingOp({ opKey: `plan:${entryId}`, type: 'plan_add', item, zone });
      state.calendarSyncError = error.message || 'Could not sync personal plan.';
      render();
      return showToast('Could not sync plan right now. Kept on this device until synced.');
    }
    item.id = data.entry_id;
    item.entryId = data.entry_id;
    item.synced = true;
    clearPendingOp(`plan:${entryId}`);
    render();
    showToast('Personal plan saved privately on your account.');
  });
  on('[data-remove-personal]', 'click', async e => {
    const id = e.currentTarget.dataset.removePersonal;
    const found = state.personalPlans.find(x => x.id === id);
    state.personalPlans = state.personalPlans.filter(x => x.id !== id);
    if (!state.user) {
      saveGuestCalendarState();
      render();
      return showToast('Personal plan removed.');
    }
    const uid = state.user.id;
    const epoch = authEpoch;
    const entryId = found?.entryId || id;
    if (found?.synced === false) {
      clearPendingOp(`plan:${entryId}`);
      render();
      return showToast('Unsynced personal plan removed.');
    }
    if (entryId) {
      const { error } = await deleteCalendarEntry(uid, entryId);
      if (isStaleAuth(epoch, uid)) return;
      if (error) {
        persistPendingOp({ opKey: `plan:${entryId}`, type: 'plan_delete', localId: id, entryId });
        state.calendarSyncError = error.message || 'Could not remove personal plan from your account.';
        render();
        return showToast('Could not sync removal. Marked pending sync.');
      }
      clearPendingOp(`plan:${entryId}`);
    }
    render();
    showToast('Personal plan removed from your account.');
  });

  // Travel mode (temporary destination and time zone, never changes home city)
  const travelDest = document.getElementById('travel-dest');
  if (travelDest) travelDest.addEventListener('change', e => {
    const val = e.target.value;
    const customBox = document.getElementById('travel-custom-fields');
    const presetZoneEl = document.getElementById('travel-preset-zone');
    const zoneSelect = document.getElementById('travel-zone');
    const isCustom = val === 'custom';
    if (customBox) customBox.hidden = !isCustom;
    if (presetZoneEl) presetZoneEl.hidden = isCustom;
    if (!isCustom) {
      const [, zone] = val.split('|');
      const nextZone = zone || 'America/Chicago';
      if (zoneSelect) zoneSelect.value = nextZone;
      if (presetZoneEl) presetZoneEl.textContent = `Time zone: ${nextZone.replace(/_/g, ' ')}`;
    }
  });
  const travelForm = document.getElementById('travel-form');
  if (travelForm) travelForm.addEventListener('submit', e => {
    e.preventDefault();
    const sel = document.getElementById('travel-dest')?.value || '';
    if (sel === 'custom') {
      const city = document.getElementById('travel-city-name')?.value.trim() || '';
      const zone = document.getElementById('travel-zone')?.value || 'America/Chicago';
      if (!city) return showToast('Enter a destination city.');
      state.travelTrip = { city, zone };
    } else {
      const [city, zone] = sel.split('|');
      state.travelTrip = { city, zone: zone || 'America/Chicago' };
    }
    state.modal = null;
    render();
    showToast(`Travel mode active: ${state.travelTrip.city}`);
  });
  on('[data-end-travel]', 'click', () => {
    state.travelTrip = null;
    if (state.modal === 'travel') state.modal = null;
    render();
    showToast('Returned to your home city.');
  });

  // Recognition code claim & early member feature vote
  const claimCodeForm = document.getElementById('claim-code-form');
  if (claimCodeForm) claimCodeForm.addEventListener('submit', async e => {
    e.preventDefault();
    const uid = state.user?.id;
    const epoch = authEpoch;
    const code = document.getElementById('claim-code-input')?.value.trim().toLowerCase() || '';
    if (!/^[0-9a-f]{64}$/.test(code)) return showToast('Enter the full 64-character code.');
    const { error } = await claimRecognitionCode(code);
    if (isStaleAuth(epoch, uid)) return;
    if (error) return showToast(error.message || 'Could not claim code.');
    await hydrateMember({ respectUrlCity: true });
    if (isStaleAuth(epoch, uid)) return;
    const hasFounding = Boolean(state.membership?.founding_member);
    const hasTester = Boolean(state.membership?.tester);
    if (hasFounding || hasTester) {
      state.profileDraft.showFounding = hasFounding;
      state.profileDraft.showTester = hasTester;
      if (state.profile?.handle) {
        const card = {
          handle: state.profile.handle,
          display_name: state.profile.display_name || '',
          city: state.profile.city || getCity().short,
          bio: state.profile.bio || '',
          interests: Array.isArray(state.profile.interests) ? state.profile.interests : [],
          discoverable: Boolean(state.profile.discoverable),
          show_founding: hasFounding,
          show_tester: hasTester,
          show_original: Boolean(state.profile.show_original)
        };
        const prefs = {
          sobriety_date: state.profile.sobriety_date || null,
          display_mode: state.profile.display_mode === 'date' ? 'date' : 'duration',
          sobriety_visibility: state.profile.sobriety_visibility || 'private',
          sharing_confirmed_at: state.profile.sharing_confirmed_at || null
        };
        await saveMemberProfile(uid, card, prefs);
        if (isStaleAuth(epoch, uid)) return;
        state.profile = { ...state.profile, ...card };
      }
    }
    render();
    showToast('Badges claimed. Eligible Founding and Beta Tester badges default to visible.');
  });
  const voteForm = document.getElementById('feature-vote-form');
  if (voteForm) voteForm.addEventListener('submit', async e => {
    e.preventDefault();
    const choice = document.getElementById('feature-vote-choice')?.value || 'Activities';
    const { error } = await submitFeatureVote(choice);
    if (error) return showToast(error.message || 'Could not save vote.');
    showToast(`Vote saved: ${choice}`);
  });

  // Event organizer editor requests (signed in & owner)
  on('[data-claim-event]', 'click', async e => {
    const eventId = e.currentTarget.dataset.claimEvent;
    if (!window.confirm('I represent this organizer. Request verification for this event?')) return;
    const { error } = await claimOrganizerEvent(eventId);
    if (error) return showToast(error.message || 'Could not submit request.');
    await refreshOrganizers();
    render();
    showToast('Organizer request submitted.');
  });
  on('[data-org-op]', 'click', async e => {
    const op = e.currentTarget.dataset.orgOp;
    const id = e.currentTarget.dataset.orgId;
    const rev = Number(e.currentTarget.dataset.orgRev || 1);
    const prompts = {
      approve_editor: 'Confirm verification for this organizer handle?',
      publish_edit: 'Approve and publish this verified correction?',
      reject_edit: 'Reject this proposed correction?',
      revoke_editor: 'End this request and any access for this event?'
    };
    if (!window.confirm(prompts[op] || 'Apply this change?')) return;
    const { error } = await founderOrganizerAction(op, id, rev);
    if (error) return showToast(error.message || 'Could not complete organizer action.');
    await refreshOrganizers();
    render();
    showToast('Organizer status updated.');
  });

  on('[data-toggle-weekly]', 'click', async e => {
    const id = e.currentTarget.dataset.toggleWeekly;
    const removing = state.weeklyIds.has(id);
    if (!state.user) {
      removing ? state.weeklyIds.delete(id) : state.weeklyIds.add(id);
      saveGuestCalendarState();
      render();
      return showToast(removing ? 'Weekly repeat turned off.' : 'Weekly repeat saved on this device.');
    }
    const uid = state.user.id;
    const epoch = authEpoch;
    const zone = getCity().timeZone || 'America/Chicago';
    if (removing) {
      const existing = state.weeklyMap.get(id);
      state.weeklyIds.delete(id);
      state.weeklyMap.delete(id);
      if (existing?.entryId) {
        const { error } = await deleteCalendarEntry(uid, existing.entryId);
        if (isStaleAuth(epoch, uid)) return;
        if (error) {
          persistPendingOp({ opKey: `weekly:${id}`, type: 'weekly_delete', refId: id, entryId: existing.entryId });
          state.calendarSyncError = error.message || 'Could not remove weekly repeat.';
          render();
          return showToast('Could not sync weekly removal. Marked pending sync.');
        }
      }
      clearPendingOp(`weekly:${id}`);
      render();
      return showToast('Weekly repeat turned off.');
    }
    const found = allEvents().find(x => x.id === id) || state.meetings.find(x => x.id === id);
    const meta = state.savedMap.get(id);
    const date = meta?.date || found?.date || (typeof found?.day === 'number' ? resolveNextMeetingDate(found, localNowParts(zone)) : localNowParts(zone).isoDate);
    const item = { id, title: found?.title || meta?.title || id, date, time: found?.time || meta?.time || '', place: found?.place || meta?.place || '' };
    state.weeklyIds.add(id);
    const { data, error } = await saveCalendarEntry(uid, item, 'weekly', zone);
    if (isStaleAuth(epoch, uid)) return;
    if (error) {
      persistPendingOp({ opKey: `weekly:${id}`, type: 'weekly_add', item, zone });
      state.calendarSyncError = error.message || 'Could not sync weekly repeat.';
      render();
      return showToast('Could not sync weekly repeat. Kept on this device until synced.');
    }
    state.weeklyMap.set(id, {
      entryId: data.entry_id,
      date: data.local_day || date,
      time: data.local_time ? String(data.local_time).slice(0, 5) : (item.time || ''),
      title: data.title || item.title,
      place: data.place || item.place,
      zone: data.zone || zone
    });
    clearPendingOp(`weekly:${id}`);
    render();
    showToast('Weekly repeat saved to your account.');
  });
  on('[data-remove-saved]', 'click', async e => {
    const id = e.currentTarget.dataset.removeSaved;
    if (!state.user) {
      state.savedIds.delete(id);
      state.weeklyIds.delete(id);
      saveGuestCalendarState();
      render();
      return showToast('Removed from My Calendar (device only).');
    }
    const uid = state.user.id;
    const epoch = authEpoch;
    const existing = state.savedMap.get(id);
    const existingWeekly = state.weeklyMap.get(id);
    state.savedIds.delete(id);
    state.savedMap.delete(id);
    state.weeklyIds.delete(id);
    state.weeklyMap.delete(id);
    if (existing?.entryId) {
      const { error } = await deleteCalendarEntry(uid, existing.entryId);
      if (isStaleAuth(epoch, uid)) return;
      if (error) {
        persistPendingOp({ opKey: `date:${id}`, type: 'date_delete', refId: id, entryId: existing.entryId });
        state.calendarSyncError = error.message || 'Could not remove saved item.';
        render();
        return showToast('Could not sync removal. Marked pending sync.');
      }
    }
    clearPendingOp(`date:${id}`);
    if (existingWeekly?.entryId) {
      const { error } = await deleteCalendarEntry(uid, existingWeekly.entryId);
      if (isStaleAuth(epoch, uid)) return;
      if (error) {
        persistPendingOp({ opKey: `weekly:${id}`, type: 'weekly_delete', refId: id, entryId: existingWeekly.entryId });
        state.calendarSyncError = error.message || 'Could not remove weekly repeat.';
        render();
        return showToast('Could not sync weekly removal. Marked pending sync.');
      }
    }
    clearPendingOp(`weekly:${id}`);
    render();
    showToast('Removed from your account calendar.');
  });

  // Founder Desk (strictly owner only)
  const refreshFounderBtn = document.getElementById('refresh-founder-btn');
  if (refreshFounderBtn) refreshFounderBtn.addEventListener('click', async () => {
    await refreshFounder();
    render();
    showToast('Founder queues refreshed.');
  });
  on('[data-founder-resolve]', 'click', async e => {
    if (!isFounder()) return;
    const flag = e.currentTarget.dataset.founderResolve;
    const { error } = await callMemberAction('resolve', { flag });
    if (error) return showToast(error.message || 'Could not resolve report.');
    await refreshFounder();
    render();
    showToast('Report marked reviewed.');
  });
  on('[data-founder-appeal]', 'click', async e => {
    if (!isFounder()) return;
    const op = e.currentTarget.dataset.founderAppeal;
    const flag = e.currentTarget.dataset.appealId;
    const { error } = await callMemberAction(op, { flag });
    if (error) return showToast(error.message || 'Could not update appeal.');
    await refreshFounder();
    render();
    showToast(op === 'restore' ? 'Account restored.' : 'Suspension upheld.');
  });
  on('[data-approve-sub]', 'click', e => {
    if (!isFounder()) return;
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
    if (!isFounder()) return;
    const id = e.currentTarget.dataset.declineSub;
    state.pendingSubmissions = state.pendingSubmissions.filter(x => x.id !== id);
    saveLocal('so_pending', state.pendingSubmissions);
    showToast('Submission declined');
    render();
  });
  on('[data-founder-switch]', 'click', async e => {
    if (!isFounder()) return;
    const name = e.currentTarget.dataset.founderSwitch;
    const nextEnabled = e.currentTarget.dataset.next === 'on';
    const msg = name === 'community_open'
      ? (nextEnabled ? 'Resume community activity for all members?' : 'Pause new messages, connections, comments and shared plans for everyone?')
      : `${nextEnabled ? 'Resume' : 'Pause'} ${name}?`;
    if (!window.confirm(msg)) return;
    const { error } = await toggleFounderSwitch(name, nextEnabled);
    if (error) return showToast(error.message || 'Could not update setting.');
    await refreshFounder();
    render();
    showToast('Setting updated.');
  });
  const grantCodeForm = document.getElementById('grant-code-form');
  if (grantCodeForm) grantCodeForm.addEventListener('submit', async e => {
    e.preventDefault();
    if (!isFounder()) return;
    const email = document.getElementById('grant-code-email')?.value.trim() || '';
    if (!email) return;
    const { data, error } = await grantFoundingCode(email);
    if (error || !data) return showToast(error?.message || 'Could not create code.');
    state.lastGrantedCode = data;
    await refreshFounder();
    render();
    showToast('Founding code created.');
  });
  on('[data-cancel-code]', 'click', async e => {
    if (!isFounder()) return;
    const id = e.currentTarget.dataset.cancelCode;
    if (!window.confirm('Revoke this founding code?')) return;
    const { error } = await cancelFoundingCode(id);
    if (error) return showToast(error.message || 'Could not revoke code.');
    await refreshFounder();
    render();
    showToast('Code revoked.');
  });
  on('[data-feedback-done]', 'click', async e => {
    if (!isFounder()) return;
    const id = e.currentTarget.dataset.feedbackDone;
    const { error } = await markFeedbackDone(id);
    if (error) return showToast(error.message || 'Could not update feedback.');
    await refreshFounder();
    render();
    showToast('Feedback marked read.');
  });
}

async function hydrateMember({ respectUrlCity = false } = {}) {
  const uid = state.user?.id;
  if (!uid) return;
  const epoch = authEpoch;
  const [bundle, statusRes] = await Promise.all([
    loadMemberBundle(uid),
    fetchCommunityStatus().catch(() => ({ data: null }))
  ]);
  if (isStaleAuth(epoch, uid)) return;

  state.membership = bundle.membership;
  state.profile = bundle.profile;
  state.safetyStatus = bundle.safetyStatus;
  if (typeof statusRes?.data?.open === 'boolean') {
    state.communityOpen = statusRes.data.open;
  }
  state.faithEnabled = bundle.contentOptions?.enabled === true;
  state.faithData = state.faithEnabled ? bundle.contentOptions : null;
  if (bundle.profile) {
    state.profileDraft = {
      handle: bundle.profile.handle || '',
      displayName: bundle.profile.display_name || '',
      city: bundle.profile.city || getCity().short,
      bio: bundle.profile.bio || '',
      interests: Array.isArray(bundle.profile.interests) ? bundle.profile.interests : [],
      discoverable: Boolean(bundle.profile.discoverable),
      showFounding: bundle.profile.show_founding !== false,
      showTester: bundle.profile.show_tester !== false,
      showOriginal: Boolean(bundle.profile.show_original),
      sobrietyDate: bundle.profile.sobriety_date || '',
      displayMode: bundle.profile.display_mode === 'date' ? 'date' : 'duration',
      sobrietyVisibility: bundle.profile.sobriety_visibility || 'private',
      sharingConfirmed: Boolean(bundle.profile.sharing_confirmed_at)
    };
    state.discovery = state.profileDraft.discoverable;

    if (!respectUrlCity && bundle.profile.home_city?.confirmed === true) {
      const resolved = placeFor(bundle.profile.home_city.name, bundle.profile.home_city.state);
      if (resolved) {
        state.selectedPlace = { name: resolved.name, state: resolved.state, confirmed: true };
        state.citySlug = marketSlugForPlace(state.selectedPlace);
        saveLocal('so_place', state.selectedPlace);
      }
    }
  } else {
    state.profileDraft = createEmptyProfileDraft();
  }

  const cal = hydrateCalendarRows(bundle.plans);
  state.savedIds = cal.savedIds;
  state.savedMap = cal.savedMap;
  state.weeklyIds = cal.weeklyIds;
  state.weeklyMap = cal.weeklyMap;
  state.personalPlans = cal.personalPlans;
  state.homeGroup = cal.homeGroup;
  state.homeGroupEntryId = cal.homeGroupEntryId;
  state.calendarLoaded = !bundle.calendarError;
  state.calendarLoadError = bundle.calendarError ? (bundle.calendarError.message || 'Could not load your synced calendar.') : '';
  state.calendarPending = loadMemberPending(uid);
  if (state.calendarPending.length > 0) {
    applyPendingOverlay();
  }
}

async function init() {
  // Read error indicators only. Supabase handles the callback itself.
  const callbackFailed = params => params.has('error') || params.has('error_code');
  const failedLink = callbackFailed(new URLSearchParams(window.location.hash.slice(1))) ||
    callbackFailed(new URLSearchParams(window.location.search));
  watchRecovery();
  const initialEpoch = authEpoch;
  const hasUrlCity = new URLSearchParams(window.location.search).has('city');
  readRouteFromUrl();
  render();

  const [citiesRes, meetingsRes, directoryRes, liveRes, statusRes, sessRes] = await Promise.all([
    fetch('./data/cities.json').then(r => r.json()).catch(() => state.citiesData),
    fetch('./data/omaha-meetings.json').then(r => r.json()).catch(() => []),
    fetch('./data/city-listings.json').then(r => r.json()).catch(() => state.directoryData),
    fetchOfficialUpdates(),
    fetchListingStatus(),
    supabase.auth.getSession().catch(() => ({ data: { session: null } }))
  ]);

  state.citiesData = citiesRes;
  state.meetings = meetingsRes;
  state.directoryData = directoryRes;
  state.liveEvents = liveRes.events;
  state.filteredByGuardrail = liveRes.filteredCount;
  state.feedLive = liveRes.live;
  state.listingStatus = statusRes;

  // The session returned by the initial request may already be stale.
  if (initialEpoch === authEpoch && !recovering() && sessRes?.data?.session?.user) {
    resetMemberState({ loadGuest: false });
    state.session = sessRes.data.session;
    state.user = sessRes.data.session.user;
    currentAuthUserId = state.user.id;
  }
  if (state.user) {
    await hydrateMember({ respectUrlCity: hasUrlCity });
  } else {
    currentAuthUserId = null;
    loadGuestCalendarState();
  }

  if (!recovering()) {
    readRouteFromUrl();
    if (failedLink) {
      state.modal = 'auth';
      state.authTab = 'reset';
      state.authError = 'This sign-in link could not be used. To reset your password, request a new email.';
    }
  }
  render();
  await loadAuthenticatedViews(false);

  window.addEventListener('popstate', () => {
    state.modal = null;
    readRouteFromUrl();
    render();
    loadAuthenticatedViews(false);
    scrollToTopInstant();
  });

  window.addEventListener('storage', async e => {
    if (e.key !== 'so_auth_sync' && !(e.key && e.key.includes('auth-token') && !e.newValue)) return;
    const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
    const nextUser = data?.session?.user || null;
    const nextUid = nextUser?.id || null;
    if (nextUid === currentAuthUserId) return;
    if (!nextUser) {
      currentAuthUserId = null;
      state.session = null;
      state.user = null;
      resetMemberState({ loadGuest: true });
      state.view = 'home';
      syncUrlFromState(false);
      render();
      return;
    }
    resetMemberState({ loadGuest: false });
    state.session = data.session;
    state.user = nextUser;
    currentAuthUserId = nextUid;
    await hydrateMember({ respectUrlCity: new URLSearchParams(window.location.search).has('city') });
    await loadAuthenticatedViews(true);
    render();
  });

  supabase.auth.onAuthStateChange(async (evt, session) => {
    const nextUser = session?.user || null;
    const nextUid = nextUser?.id || null;
    const identityChanged = nextUid !== currentAuthUserId;

    // The early listener owns recovery. Preserve the form and avoid
    // duplicating initialization or erasing a guest reset dialog.
    if (evt === 'PASSWORD_RECOVERY' || recovering()) return;
    if (evt === 'INITIAL_SESSION' && !identityChanged) return;

    if (!nextUser) {
      currentAuthUserId = null;
      state.session = null;
      state.user = null;
      resetMemberState({ loadGuest: true });
      render();
      return;
    }

    if (identityChanged) {
      resetMemberState({ loadGuest: false });
    }
    state.session = session;
    state.user = nextUser;
    currentAuthUserId = nextUid;
    const epoch = authEpoch;
    await hydrateMember({ respectUrlCity: new URLSearchParams(window.location.search).has('city') });
    if (isStaleAuth(epoch, nextUid)) return;
    await loadAuthenticatedViews(identityChanged);
    if (isStaleAuth(epoch, nextUid)) return;
    render();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && (state.modal || state.drawerOpen)) {
      state.modal = null;
      state.drawerOpen = false;
      state.authError = '';
      state.authSuccess = '';
      syncUrlFromState(true);
      render();
    }
  });
}

init();

import './styles/main.css';
import { V3_TABLES_ENABLED } from './config.js';
import { isStrictlySoberEvent } from './guardrails-client.js';
import {
  supabase,
  fetchOfficialUpdates,
  fetchListingStatus,
  fetchV3Table,
  insertV3Row,
  loadMemberBundle,
  saveCalendarEntry,
  deleteCalendarEntry,
  saveMemberProfile,
  callMemberAction
} from './supabase.js';
import {
  state,
  saveLocal,
  nearestHub,
  downloadIcs,
  isFounder,
  getCity,
  allEvents,
  filteredSchedule,
  showToast
} from './state.js';
import { readRouteFromUrl, syncUrlFromState } from './router.js';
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

function setView(view, sub = null, scrollTarget = null) {
  state.view = view;
  if (sub && view === 'social') state.socialSub = sub;
  if (sub && view === 'app') {
    state.appSub = (sub === 'founder' && !isFounder()) ? 'people' : sub;
  }
  state.drawerOpen = false;
  syncUrlFromState(false);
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

function render() {
  mountShell();
  const activeSearch = document.activeElement?.id;
  const searchCursor = document.activeElement?.selectionStart;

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
  on('[data-social-sub]', 'click', e => {
    state.socialSub = e.currentTarget.dataset.socialSub;
    syncUrlFromState(false);
    render();
    scrollToTopInstant();
  });

  on('[data-toggle-drawer]', 'click', () => { state.drawerOpen = !state.drawerOpen; render(); });
  on('[data-close-drawer]', 'click', () => { state.drawerOpen = false; render(); });
  on('[data-close-drawer-backdrop]', 'click', e => { if (e.target === e.currentTarget) { state.drawerOpen = false; render(); } });
  on('[data-drawer-auth]', 'click', e => { state.drawerOpen = false; state.authTab = e.currentTarget.dataset.drawerAuth; state.modal = 'auth'; render(); });
  on('[data-drawer-fb]', 'click', e => { state.drawerOpen = false; state.fbType = e.currentTarget.dataset.drawerFb; state.modal = 'fb'; render(); });
  on('[data-drawer-legal]', 'click', e => {
    state.drawerOpen = false;
    state.legalTab = e.currentTarget.dataset.drawerLegal;
    state.modal = 'legal';
    syncUrlFromState(true);
    render();
  });

  on('[data-open-modal]', 'click', e => {
    state.modal = e.currentTarget.dataset.openModal;
    state.lfcPresetEvent = '';
    render();
  });
  on('[data-auth-open]', 'click', e => { state.authTab = e.currentTarget.dataset.authOpen; state.modal = 'auth'; render(); });
  on('[data-auth-tab]', 'click', e => { state.authTab = e.currentTarget.dataset.authTab; render(); });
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
  on('[data-close-modal]', 'click', () => { state.modal = null; syncUrlFromState(true); render(); });
  on('[data-backdrop]', 'click', e => { if (e.target === e.currentTarget) { state.modal = null; syncUrlFromState(true); render(); } });
  on('[data-toast]', 'click', e => showToast(e.currentTarget.dataset.toast));

  on('[data-pick-city]', 'click', e => {
    state.citySlug = e.currentTarget.dataset.pickCity;
    saveLocal('so_city', state.citySlug);
    state.modal = null;
    state.limit = 12;
    state.category = 'all';
    state.search = '';
    syncUrlFromState(false);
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
      syncUrlFromState(false);
      render();
      showToast(`Nearest hub selected: ${nearest.name}`);
    }, () => showToast('Location permission declined'));
  });

  const handleFaithToggle = async checked => {
    state.faithEnabled = checked;
    saveLocal('so_faith', state.faithEnabled);
    if (!state.faithEnabled && state.category === 'faith') state.category = 'all';
    if (state.user) await callMemberAction('set_content_options', { faith: state.faithEnabled });
    render();
    showToast(state.faithEnabled ? 'Faith listings turned on' : 'Faith listings hidden');
  };
  const faithToggle = document.getElementById('faith-toggle');
  if (faithToggle) faithToggle.addEventListener('change', e => handleFaithToggle(e.target.checked));
  const profFaithToggle = document.getElementById('prof-faith-toggle');
  if (profFaithToggle) profFaithToggle.addEventListener('change', e => handleFaithToggle(e.target.checked));

  const showMoreBtn = document.getElementById('show-more-btn');
  if (showMoreBtn) showMoreBtn.addEventListener('click', () => { state.limit += 18; render(); });
  const resetBtn = document.getElementById('reset-filters-btn');
  if (resetBtn) resetBtn.addEventListener('click', () => { state.period = 'week'; state.category = 'all'; state.search = ''; render(); });

  on('[data-save-item]', 'click', async e => {
    const id = e.currentTarget.dataset.saveItem;
    if (state.savedIds.has(id)) {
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
    state.lfc.unshift({ id: `lfc-${Date.now()}`, name, c: '#121318', badge: 'Posted just now', ev, when: 'Upcoming', note, size, joined: 0 });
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
    syncUrlFromState(false);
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
    syncUrlFromState(false);
    render();
    showToast('Signed out.');
  });

  // Member App events
  on('[data-app-sub]', 'click', e => {
    const nextSub = e.currentTarget.dataset.appSub;
    if (nextSub === 'founder' && !isFounder()) return;
    state.appSub = nextSub;
    syncUrlFromState(false);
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

  on('[data-safety-action]', 'click', async e => {
    const action = e.currentTarget.dataset.safetyAction;
    if (!state.user) return showToast('Sign in to use safety controls.');
    if (action === 'block' && !window.confirm('Block this member and remove the conversation?')) return;
    const { error } = await callMemberAction(action === 'report' ? 'report' : action, action === 'report' ? { category: 'safety', reason: 'Reported from plan chat' } : {});
    showToast(error ? `Could not complete ${action}.` : action === 'mute' ? 'Thread muted' : action === 'block' ? 'Member blocked' : 'Report submitted for review');
  });

  on('[data-account-action]', 'click', async e => {
    const action = e.currentTarget.dataset.accountAction;
    if (!state.user) return showToast('Sign in to manage your account.');
    if (action === 'delete' && !window.confirm('Request deletion of your SoberOnly account?')) return;
    const { error } = await callMemberAction(action);
    showToast(error ? 'Could not complete request right now.' : action === 'export' ? 'Data export requested.' : 'Account deletion request submitted.');
  });

  const profForm = document.getElementById('profile-form');
  if (profForm) profForm.addEventListener('submit', async e => {
    e.preventDefault();
    const draft = {
      displayName: document.getElementById('prof-name').value.trim(),
      city: document.getElementById('prof-city').value.trim() || getCity().short,
      bio: document.getElementById('prof-bio').value.trim(),
      discoverable: document.getElementById('prof-discoverable').checked,
      sobrietyDate: document.getElementById('prof-sober-date').value,
      sobrietyVisibility: document.getElementById('prof-sober-vis').value,
      sharingConfirmed: document.getElementById('prof-consent').checked
    };
    state.profileDraft = draft;
    state.discovery = draft.discoverable;
    saveLocal('so_profile_draft', draft);
    if (state.user) {
      const card = { display_name: draft.displayName, city: draft.city, bio: draft.bio, discoverable: draft.discoverable };
      const preferences = {
        sobriety_date: draft.sobrietyDate || null,
        sobriety_visibility: draft.sharingConfirmed ? draft.sobrietyVisibility : 'private',
        sharing_confirmed_at: draft.sharingConfirmed ? new Date().toISOString() : null
      };
      const { ok } = await saveMemberProfile(card, preferences);
      if (ok) state.profile = { ...(state.profile || {}), ...card, ...preferences };
      showToast(ok ? 'Profile and privacy settings saved.' : 'Saved locally. Sign in again to sync.');
    } else {
      showToast('Preview saved on this device. Sign in to sync.');
    }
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
  state.safetyStatus = bundle.safetyStatus;
  if (typeof bundle.contentOptions?.faith === 'boolean') {
    state.faithEnabled = bundle.contentOptions.faith;
    saveLocal('so_faith', state.faithEnabled);
  }
  if (bundle.profile) {
    state.profileDraft = {
      displayName: bundle.profile.display_name || '',
      city: bundle.profile.city || getCity().short,
      bio: bundle.profile.bio || '',
      discoverable: bundle.profile.discoverable !== false,
      sobrietyDate: bundle.profile.sobriety_date || '',
      sobrietyVisibility: bundle.profile.sobriety_visibility || 'private',
      sharingConfirmed: Boolean(bundle.profile.sharing_confirmed_at)
    };
    state.discovery = state.profileDraft.discoverable;
  }
  for (const p of bundle.plans) {
    if (p.reference_id) {
      state.savedIds.add(p.reference_id);
      state.savedMap.set(p.reference_id, p.entry_id);
    }
  }
}

async function init() {
  render();

  const [citiesRes, meetingsRes, cityListingsRes, liveRes, statusRes, sessRes] = await Promise.all([
    fetch('./data/cities.json').then(r => r.json()).catch(() => state.citiesData),
    fetch('./data/omaha-meetings.json').then(r => r.json()).catch(() => []),
    fetch('./data/city-listings.json').then(r => r.json()).catch(() => ({})),
    fetchOfficialUpdates(),
    fetchListingStatus(),
    supabase.auth.getSession().catch(() => ({ data: { session: null } }))
  ]);

  state.citiesData = citiesRes;
  state.meetings = meetingsRes;
  state.cityListings = cityListingsRes;
  state.liveEvents = liveRes.events;
  state.filteredByGuardrail = liveRes.filteredCount;
  state.feedLive = liveRes.live;
  state.listingStatus = statusRes;

  if (sessRes?.data?.session?.user) {
    state.session = sessRes.data.session;
    state.user = sessRes.data.session.user;
    await hydrateMember();
  }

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

  readRouteFromUrl();
  render();

  window.addEventListener('popstate', () => {
    state.modal = null;
    readRouteFromUrl();
    render();
    scrollToTopInstant();
  });

  supabase.auth.onAuthStateChange(async (_evt, session) => {
    state.session = session;
    state.user = session?.user || null;
    if (state.user) {
      await hydrateMember();
    } else {
      state.membership = null;
      state.profile = null;
      state.safetyStatus = null;
      if (state.appSub === 'founder') state.appSub = 'people';
    }
    render();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && (state.modal || state.drawerOpen)) {
      state.modal = null;
      state.drawerOpen = false;
      syncUrlFromState(true);
      render();
    }
  });
}

init();

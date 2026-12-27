import { SOCIAL_LINKS, RULES_VERSION } from '../config.js';
import { US_STATES } from '../markets.js';
import {
  state,
  logoSvg,
  escapeHtml,
  isFounder,
  getCity,
  getCityDirectories,
  allEvents
} from '../state.js';

export function renderHeader() {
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
            <button class="btn btn-soft btn-sm" data-view="app" data-sub="profile">${escapeHtml(displayName || 'Account')}</button>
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

export function renderFooter() {
  const dirs = getCityDirectories();
  return `<footer class="site-footer">
    <div class="container footer-grid">
      <div class="footer-col footer-brand">
        <div class="row-gap">${logoSvg(24, '#FF5A2C', '#121318')}<strong style="font-style:italic;font-size:18px;margin:0">SoberOnly</strong></div>
        <p class="text-sm" style="max-width:280px">The strictly sober social network. Started in Omaha, expanding city by city.</p>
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
        ${dirs.map(d => `<a href="${escapeHtml(d.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(d.label)}</a>`).join('')}
      </div>
      <div class="footer-col">
        <strong>Help &amp; Legal</strong>
        <button data-legal-open="story">Our story</button>
        <button data-fb-open="Feedback">Feedback</button>
        <button data-fb-open="Bug report">Report a bug</button>
        <button data-legal-open="privacy">Privacy</button>
        <button data-legal-open="guidelines">Community guidelines</button>
        <a href="${SOCIAL_LINKS.youtube}" target="_blank" rel="noopener noreferrer">YouTube</a>
      </div>
    </div>
    <div class="footer-bottom">SoberOnly, 18+, strictly alcohol free.</div>
  </footer>`;
}

export function renderBottomNav() {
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

export function renderDrawer() {
  if (!state.drawerOpen) return '';
  const displayName = state.profile?.display_name || (state.user?.email ? state.user.email.split('@')[0] : 'Member');
  const openCount = state.founderReports.length + state.founderAppeals.length + state.pendingSubmissions.length;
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
          <button class="drawer-item ${state.view === 'cities' ? 'active' : ''}" data-view="cities"><span>Cities</span><span class="pill pill-mint">Omaha live</span></button>
        </div>

        <div class="drawer-group">
          <p class="drawer-group-label">Shortcuts</p>
          <button class="drawer-item" data-view="app" data-sub="contribute"><span>Submit an event</span></button>
          <button class="drawer-item" data-view="app" data-sub="people"><span>People &amp; Chat</span></button>
          <button class="drawer-item" data-view="app" data-sub="profile"><span>Profile &amp; Privacy</span></button>
          ${isFounder() ? `<button class="drawer-item" data-view="app" data-sub="founder"><span>Founder Desk</span><span class="pill pill-amber">${openCount}</span></button>` : ''}
          <a class="drawer-item" href="${SOCIAL_LINKS.facebook}" target="_blank" rel="noopener noreferrer"><span>Facebook community</span></a>
        </div>

        <div class="drawer-group">
          <p class="drawer-group-label">About &amp; Support</p>
          <button class="drawer-item" data-drawer-legal="story"><span>Our story</span></button>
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

export function renderModal() {
  if (!state.modal) return '';
  const closeBtn = `<button class="icon-close" data-close-modal aria-label="Close modal">×</button>`;

  if (state.modal === 'city') {
    const comingSoon = state.citiesData.comingSoon || [];
    return `<div class="modal-backdrop" data-backdrop>
      <div class="modal-card wide" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div><p class="eyebrow eyebrow-sun">U.S. city picker</p><h2 class="tight" style="font-size:24px;font-weight:800;margin-top:4px">Choose your city</h2></div>
          ${closeBtn}
        </div>
        <div class="modal-body">
          <form id="modal-city-form" class="stack-sm">
            <div class="grid-2">
              <label class="field">City
                <input class="input input-paper" id="modal-city-name" list="modal-us-cities" autocomplete="off" required maxlength="74" value="${escapeHtml(state.cityFormName || '')}" placeholder="Start typing any U.S. city" />
                <datalist id="modal-us-cities"></datalist>
              </label>
              <label class="field">State
                <select class="select" id="modal-city-state" required>
                  <option value="">Select state</option>
                  ${US_STATES.map(s => `<option value="${s}" ${state.cityFormState === s ? 'selected' : ''}>${s}</option>`).join('')}
                </select>
              </label>
            </div>
            <div class="row-gap">
              <button type="submit" class="btn btn-sun btn-sm">Confirm city</button>
              <button type="button" class="btn btn-outline btn-sm" data-suggest-city>Suggest my city</button>
            </div>
            ${state.citySuggestMsg ? `<p class="muted" role="status">${escapeHtml(state.citySuggestMsg)}</p>` : '<p class="muted">Optional location suggestion stays on your device only.</p>'}
          </form>

          <p class="eyebrow" style="color:var(--ink-3);margin-top:4px">Live now</p>
          <button class="hub-btn ${getCity().status === 'live' ? 'active' : ''}" data-pick-place="Omaha|NE" style="width:100%">
            <div class="row-between"><strong>Omaha metro, NE &amp; Council Bluffs, IA</strong><span class="pill pill-mint">Live</span></div>
            <small>500 verified AA and NA meetings plus live sober event updates</small>
          </button>

          <p class="eyebrow" style="color:var(--ink-3);margin-top:6px">Coming soon</p>
          <div class="chips">
            ${comingSoon.slice(0, 8).map(c => `<button class="chip" data-pick-place="${escapeHtml(c.name)}|${escapeHtml(c.state)}">${escapeHtml(c.name)}, ${escapeHtml(c.state)}</button>`).join('')}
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
          <div><h2 class="tight" style="font-size:20px;font-weight:800">I am looking for company</h2><p class="muted">Draft a plan note for ${escapeHtml(getCity().short)}.</p></div>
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
            <label class="field">Your first name<input class="input input-paper" id="lfc-name" required value="${escapeHtml(state.profile?.display_name || '')}" placeholder="Your name" /></label>
          </div>
          <p class="muted">Every plan must be strictly alcohol free.</p>
          <button type="submit" class="btn btn-sky btn-block">Save draft post</button>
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
            <span class="muted">Context</span>
            <strong style="font-size:12px">${escapeHtml(city.name)}, ${escapeHtml(state.device)}</strong>
          </div>
          <button type="submit" class="btn btn-sun btn-block">Send to review team</button>
        </form>
      </div>
    </div>`;
  }

  if (state.modal === 'auth') {
    const isJoin = state.authTab === 'join';
    const isReset = state.authTab === 'reset';
    const isNewPass = state.authTab === 'newpass';
    return `<div class="modal-backdrop" data-backdrop>
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-head">
          ${isNewPass ? `<strong style="font-size:16px">Account recovery</strong>` : `
          <div class="chips">
            <button class="chip ${!isJoin && !isReset ? 'active-ink' : ''}" data-auth-tab="login">Sign in</button>
            <button class="chip ${isJoin ? 'active-ink' : ''}" data-auth-tab="join">Join free</button>
          </div>`}
          ${closeBtn}
        </div>
        <form class="modal-body" id="auth-form">
          <div>
            <h2 class="tight" style="font-size:22px;font-weight:800">${isNewPass ? 'Set a new password' : isReset ? 'Reset password' : isJoin ? 'Join SoberOnly' : 'Welcome back'}</h2>
            <p class="muted" style="margin-top:4px">${isNewPass ? 'Choose a strong password with at least 8 characters.' : isReset ? 'We will email you a secure password reset link.' : isJoin ? 'Create a free SoberOnly account. Adults 18+ only.' : 'Sign in with your SoberOnly account.'}</p>
          </div>
          ${isNewPass ? `<p id="recovery-account" style="overflow-wrap:anywhere">Changing password for <strong>${escapeHtml(state.user?.email || '')}</strong>. If this is the wrong account, close this window.</p>` : ''}
          <div id="auth-error" class="form-alert form-alert-error" role="alert" ${state.authError ? '' : 'hidden'}>${escapeHtml(state.authError)}</div>
          <div id="auth-status" class="form-alert form-alert-ok" role="status" ${state.authSuccess ? '' : 'hidden'}>${escapeHtml(state.authSuccess)}</div>
          ${isNewPass ? '' : `<label class="field">Email<input class="input input-paper" id="auth-email" type="email" autocomplete="email" required placeholder="you@example.com" /></label>`}
          ${isReset ? '' : `<label class="field">${isNewPass ? 'New password' : 'Password'}<input class="input input-paper" id="auth-password" type="password" autocomplete="${isJoin || isNewPass ? 'new-password' : 'current-password'}" required minlength="8" placeholder="${isNewPass ? 'At least 8 characters' : 'Your password'}" /></label>`}
          ${isJoin ? `
            <label class="check-row"><input type="checkbox" id="auth-consent" required /> <span>I am 18 or older and agree to the <button type="button" class="link-inline" data-auth-policy="guidelines">Community guidelines (${RULES_VERSION})</button> and <button type="button" class="link-inline" data-auth-policy="privacy">Privacy notice</button>.</span></label>
            <div id="auth-policy-box" class="auth-policy-box" hidden></div>
          ` : ''}
          <button type="submit" id="auth-submit-btn" class="btn btn-sun btn-block">${isNewPass ? 'Update password' : isReset ? 'Send reset email' : isJoin ? 'Create account' : 'Sign in'}</button>
          ${!isJoin && !isReset && !isNewPass ? `<button type="button" class="muted" style="text-align:center;text-decoration:underline" data-auth-tab="reset">Forgot password?</button>` : ''}
        </form>
      </div>
    </div>`;
  }

  if (state.modal === 'available') {
    const areas = ['Central Omaha', 'North Omaha', 'South Omaha', 'West Omaha', 'Downtown', 'Omaha area'];
    const activities = ['Coffee', 'Walk', 'Games', 'Food', 'Something else'];
    return `<div class="modal-backdrop" data-backdrop>
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div><h2 class="tight" style="font-size:20px;font-weight:800">I am free tonight</h2><p class="muted">Visible only to accepted friends. No live location.</p></div>
          ${closeBtn}
        </div>
        <form class="modal-body" id="available-form">
          <label class="field">Activity
            <select class="select" id="avail-activity">${activities.map(x => `<option>${x}</option>`).join('')}</select>
          </label>
          <label class="field">General area
            <select class="select" id="avail-area">${areas.map(x => `<option>${x}</option>`).join('')}</select>
          </label>
          <label class="field">Until today (Omaha CT)
            <input class="input input-paper" id="avail-until" type="time" required value="22:00" />
          </label>
          <button type="submit" class="btn btn-sky btn-block">Share with friends</button>
        </form>
      </div>
    </div>`;
  }

  if (state.modal === 'propose') {
    const friends = state.peopleList.filter(p => p.relation === 'friend');
    const areas = ['Central Omaha', 'North Omaha', 'South Omaha', 'West Omaha', 'Downtown', 'Omaha area'];
    return `<div class="modal-backdrop" data-backdrop>
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div><h2 class="tight" style="font-size:20px;font-weight:800">Go together</h2><p class="muted">Destination stays hidden until you both agree.</p></div>
          ${closeBtn}
        </div>
        ${friends.length ? `
        <form class="modal-body" id="propose-form">
          <label class="field">Accepted friend
            <select class="select" id="propose-person">
              ${friends.map(p => `<option value="${escapeHtml(p.id)}" ${state.proposePersonId === p.id ? 'selected' : ''}>@${escapeHtml(p.handle)}</option>`).join('')}
            </select>
          </label>
          <label class="field">General area
            <select class="select" id="propose-area">${areas.map(x => `<option>${x}</option>`).join('')}</select>
          </label>
          <label class="field">Public destination
            <input class="input input-paper" id="propose-dest" required minlength="2" maxlength="140" autocomplete="off" placeholder="Coffee shop, park, or public venue" />
          </label>
          <div class="grid-2">
            <label class="field">Start (Omaha CT)
              <input class="input input-paper" id="propose-starts" type="datetime-local" required />
            </label>
            <label class="field">Duration
              <select class="select" id="propose-hours">
                ${[1, 2, 3, 4, 5, 6].map(h => `<option value="${h}">${h} hour${h > 1 ? 's' : ''}</option>`).join('')}
              </select>
            </label>
          </div>
          <label class="check-row"><input type="checkbox" id="propose-consent" required /> <span>I agree to reveal the destination if my friend accepts.</span></label>
          <button type="submit" class="btn btn-sun btn-block">Send invitation</button>
        </form>` : `
        <div class="modal-body">
          <p class="text-sm">Add and accept a friend in People &amp; Chat before sending a Go Together invitation.</p>
          <button type="button" class="btn btn-sky btn-block" data-close-modal>Got it</button>
        </div>`}
      </div>
    </div>`;
  }

  if (state.modal === 'outing') {
    return `<div class="modal-backdrop" data-backdrop>
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div><h2 class="tight" style="font-size:20px;font-weight:800">New crew outing</h2><p class="muted">Choose a public alcohol free place.</p></div>
          ${closeBtn}
        </div>
        <form class="modal-body" id="crew-outing-form">
          <label class="field">Plan title
            <input class="input input-paper" id="outing-title" required maxlength="90" placeholder="Example: Sunday Coffee Walk" />
          </label>
          <label class="field">Public place
            <input class="input input-paper" id="outing-place" required maxlength="150" placeholder="Venue name and street" />
          </label>
          <div class="grid-2">
            <label class="field">When (Central time)
              <input class="input input-paper" id="outing-starts" type="datetime-local" required />
            </label>
            <label class="field">Seats (including you)
              <input class="input input-paper" id="outing-capacity" type="number" min="2" max="20" required value="8" />
            </label>
          </div>
          <div class="grid-2">
            <label class="field">Cost per person
              <input class="input input-paper" id="outing-cost" required maxlength="70" value="Free" />
            </label>
            <label class="field">Accessibility note
              <input class="input input-paper" id="outing-access" required maxlength="150" placeholder="Step free entry, parking, or ask host" />
            </label>
          </div>
          <button type="submit" class="btn btn-ink btn-block">Share with crew</button>
        </form>
      </div>
    </div>`;
  }

  if (state.modal === 'discussion') {
    const outing = state.activeDiscussionOuting;
    return `<div class="modal-backdrop" data-backdrop>
      <div class="modal-card wide" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div>
            <h2 class="tight" style="font-size:20px;font-weight:800">${escapeHtml(outing?.title || 'Outing discussion')}</h2>
            <p class="muted">${outing ? `${escapeHtml(outing.crewName || '')}, ${escapeHtml(String(outing.starts || '').replace('T', ' ').slice(0, 16))} CT` : 'Private crew comments'}</p>
          </div>
          ${closeBtn}
        </div>
        <div class="modal-body">
          <form id="outing-comment-form" class="row-gap" style="align-items:stretch">
            <input class="input input-paper" id="outing-comment-input" required maxlength="600" placeholder="Write a comment for joined crew members" style="flex:1;min-width:180px" />
            <button type="submit" class="btn btn-ink btn-sm">Post</button>
          </form>
          <div class="stack-sm" style="max-height:320px;overflow-y:auto">
            ${state.activeDiscussionComments.length ? state.activeDiscussionComments.map(x => `<div class="card card-paper" style="padding:12px;gap:6px">
              <div class="row-between">
                <strong style="font-size:13px">@${escapeHtml(x.handle)}</strong>
                <span class="muted">${escapeHtml(new Date(x.created).toLocaleString())}</span>
              </div>
              <p class="text-sm">${escapeHtml(x.body)}</p>
              <div class="row-gap">
                ${x.removable ? `<button type="button" class="btn-danger-ghost" data-remove-comment="${escapeHtml(x.id)}">Remove</button>` : ''}
                ${!x.mine ? `<button type="button" class="muted" data-person-op="report" data-person-id="${escapeHtml(x.author)}">Report</button>
                <button type="button" style="color:var(--sun-dark);font-size:12px;font-weight:700" data-person-op="block" data-person-id="${escapeHtml(x.author)}">Block</button>` : ''}
              </div>
            </div>`).join('') : `<p class="text-sm">No comments yet. Start the conversation.</p>`}
          </div>
        </div>
      </div>
    </div>`;
  }

  if (state.modal === 'legal') {
    const tab = state.legalTab;
    return `<div class="modal-backdrop" data-backdrop>
      <div class="modal-card wide" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div class="chips">
            <button class="chip ${tab === 'story' ? 'active-ink' : ''}" data-legal-tab="story">Our story</button>
            <button class="chip ${tab === 'privacy' ? 'active-ink' : ''}" data-legal-tab="privacy">Privacy notice</button>
            <button class="chip ${tab === 'guidelines' ? 'active-ink' : ''}" data-legal-tab="guidelines">Community guidelines</button>
          </div>
          ${closeBtn}
        </div>
        <div class="modal-body text-sm" style="line-height:1.6">
          ${tab === 'story' ? `
            <p><strong>I started SoberOnly in Omaha to answer two questions that come up after a meeting:</strong> Who can I call? What can we go do tonight?</p>
            <p>Adults living sober deserve an easy way to build real friendships, make plans, and feel part of their city. Someone should find a useful thing to do on the first visit.</p>
            <p>SoberOnly works alongside existing recovery groups and links directly to their official information. It is independent and does not run those programs or provide treatment. People of every background are welcome.</p>
          ` : tab === 'privacy' ? `
            <p>SoberOnly uses encrypted cloud storage for accounts, profiles, calendars, crews, and moderation, and secure transactional email for account alerts and resets.</p>
            <p>Discovery starts off. Your Home Group, saved calendar, and sobriety date remain private unless you explicitly choose to share your sobriety date. You can export your data or request account deletion inside Profile &amp; Privacy anytime.</p>
            <p>Optional city suggestions run only on your device when you click Suggest my city. No coordinates are stored or sent to any server.</p>
          ` : `
            <p class="muted">Effective ${RULES_VERSION}</p>
            <p><strong>1. Strictly alcohol free.</strong> Every event, hangout, and submission must be free of alcohol, bars, breweries, and BYOB.</p>
            <p><strong>2. Respect recovery and anonymity.</strong> Never share someone else's attendance, sober date, or story without permission.</p>
            <p><strong>3. Be welcoming and safe.</strong> Adults 18+ only. Use Report and Block if anyone crosses a boundary. Reports are reviewed manually and are not monitored for emergencies.</p>
          `}
        </div>
      </div>
    </div>`;
  }

  if (state.modal === 'plan') {
    return `<div class="modal-backdrop" data-backdrop>
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div><h2 class="tight" style="font-size:20px;font-weight:800">Add personal plan</h2><p class="muted">Saved privately on your calendar.</p></div>
          ${closeBtn}
        </div>
        <form class="modal-body" id="personal-plan-form">
          <label class="field">Plan title
            <input class="input input-paper" id="plan-title" required maxlength="90" placeholder="Example: Coffee with a friend" />
          </label>
          <div class="grid-2">
            <label class="field">Date
              <input class="input input-paper" id="plan-date" type="date" required />
            </label>
            <label class="field">Time
              <input class="input input-paper" id="plan-time" type="time" required value="18:00" />
            </label>
          </div>
          <label class="field">Place (optional)
            <input class="input input-paper" id="plan-place" maxlength="120" placeholder="Cafe, park, or venue" />
          </label>
          <button type="submit" class="btn btn-ink btn-block">Save to My Calendar</button>
        </form>
      </div>
    </div>`;
  }

  if (state.modal === 'travel') {
    const presets = [
      ['Denver, CO', 'America/Denver'],
      ['Chicago, IL', 'America/Chicago'],
      ['New York, NY', 'America/New_York'],
      ['Phoenix, AZ', 'America/Phoenix'],
      ['Los Angeles, CA', 'America/Los_Angeles'],
      ['Seattle, WA', 'America/Los_Angeles'],
      ['Minneapolis, MN', 'America/Chicago'],
      ['Kansas City, MO', 'America/Chicago'],
      ['Des Moines, IA', 'America/Chicago'],
      ['Lincoln, NE', 'America/Chicago']
    ];
    const zones = [
      'America/New_York',
      'America/Chicago',
      'America/Denver',
      'America/Phoenix',
      'America/Los_Angeles',
      'America/Anchorage',
      'Pacific/Honolulu',
      'UTC'
    ];
    const current = state.travelTrip;
    const selectedPreset = presets.find(([label]) => label === current?.city) || presets[0];
    const isCustom = Boolean(current && !presets.some(([label]) => label === current.city));
    const activeZone = isCustom ? (current?.zone || 'America/Chicago') : selectedPreset[1];
    return `<div class="modal-backdrop" data-backdrop>
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div><h2 class="tight" style="font-size:20px;font-weight:800">Travel mode</h2><p class="muted">Temporary time zone and directories. Your home city stays unchanged.</p></div>
          ${closeBtn}
        </div>
        <form class="modal-body" id="travel-form">
          <label class="field">Destination
            <select class="select" id="travel-dest">
              ${presets.map(([label, tz]) => `<option value="${escapeHtml(label)}|${escapeHtml(tz)}" ${current?.city === label ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('')}
              <option value="custom" ${isCustom ? 'selected' : ''}>Another city</option>
            </select>
          </label>
          <p class="muted" id="travel-preset-zone" ${isCustom ? 'hidden' : ''}>Time zone: ${escapeHtml(activeZone.replace(/_/g, ' '))}</p>
          <div id="travel-custom-fields" class="stack-sm" ${isCustom ? '' : 'hidden'}>
            <label class="field">City name
              <input class="input input-paper" id="travel-city-name" maxlength="70" value="${escapeHtml(isCustom ? current.city : '')}" placeholder="City, State" />
            </label>
            <label class="field">Time zone
              <select class="select" id="travel-zone">
                ${zones.map(z => `<option value="${z}" ${activeZone === z ? 'selected' : ''}>${z.replace(/_/g, ' ')}</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="row-gap">
            <button type="submit" class="btn btn-sky" style="flex:1">Start travel mode</button>
            ${current ? `<button type="button" class="btn btn-outline" data-end-travel>End travel mode</button>` : ''}
          </div>
        </form>
      </div>
    </div>`;
  }

  if (state.modal === 'ics') {
    const draft = state.icsDraft || {};
    const missingDateOrTime = !draft.date || !draft.time;
    const discreet = Boolean(draft.discreet);
    const previewSummary = discreet ? 'Personal plan' : (draft.title || 'Personal plan');
    const tzLabel = draft.timeZone || getCity().timeZone;
    return `<div class="modal-backdrop" data-backdrop>
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div>
            <h2 class="tight" style="font-size:20px;font-weight:800">Add calendar reminder</h2>
            <p class="muted">Creates a one-time .ics file on your device in ${escapeHtml(tzLabel)}.</p>
          </div>
          ${closeBtn}
        </div>
        <form class="modal-body" id="ics-form">
          ${missingDateOrTime ? `<div class="form-alert form-alert-error" role="alert">Choose the occurrence date and time before downloading.</div>` : ''}
          <div class="grid-2">
            <label class="field">Date
              <input class="input input-paper" id="ics-date" type="date" required value="${escapeHtml(draft.date || '')}" />
            </label>
            <label class="field">Start time
              <input class="input input-paper" id="ics-time" type="time" required value="${escapeHtml(draft.time || '')}" />
            </label>
          </div>
          <label class="check-row">
            <input type="checkbox" id="ics-discreet" ${discreet ? 'checked' : ''} />
            <span>Discreet reminder (saves as Personal plan without event title or venue)</span>
          </label>
          <div class="meta-row" style="padding:10px 12px;border-radius:12px;background:var(--paper);border:1px solid var(--line)">
            <span class="muted">Summary on calendar</span>
            <strong id="ics-summary-preview" style="font-size:12px">${escapeHtml(previewSummary)}</strong>
          </div>
          <button type="submit" class="btn btn-ink btn-block">Download reminder .ics</button>
        </form>
      </div>
    </div>`;
  }

  return '';
}

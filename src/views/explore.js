import {
  state,
  escapeHtml,
  catPillClass,
  getCity,
  getCityContext,
  getCityDirectories,
  filteredSchedule
} from '../state.js';

export function renderEventCard(item) {
  const saved = state.savedIds.has(item.id);
  const barColor = item.cat === 'AA' || item.cat === 'NA' || item.cat === 'recovery' ? 'var(--sky)' : item.cat === 'activity' ? 'var(--mint)' : 'var(--sun)';
  return `<article class="card card-flush lift">
    ${item.img ? `<img class="card-media" src="${item.img}" alt="${escapeHtml(item.title)}" />` : `<div class="card-bar" style="background:${barColor}"></div>`}
    <div class="card-body">
      <div class="meta-row">
        <span class="pill ${catPillClass(item.cat)}">${escapeHtml(item.tag)}</span>
        <span class="muted">${escapeHtml(item.source || 'Source listed')}</span>
      </div>
      <p class="muted" style="font-weight:700">${escapeHtml(item.when)}</p>
      <h3 class="tight" style="font-size:17px;font-weight:800;line-height:1.25">${escapeHtml(item.title)}</h3>
      <p class="text-sm truncate">${escapeHtml([item.place, item.city].filter(Boolean).join(', '))}</p>
      ${item.address ? `<p class="muted truncate">${escapeHtml(item.address)}</p>` : ''}
      ${item.formats?.length ? `<div class="chips" style="margin-top:2px">${item.formats.slice(0, 3).map(f => `<span class="pill pill-soft">${escapeHtml(f)}</span>`).join('')}</div>` : ''}
      ${item.note ? `<p class="text-sm" style="margin-top:2px">${escapeHtml(item.note)}</p>` : ''}
      ${item.checked ? `<p class="muted">Last checked ${escapeHtml(item.checked)}</p>` : ''}
      <div class="card-actions">
        <button class="action-btn ${saved ? 'saved' : ''}" data-save-item="${escapeHtml(item.id)}">${saved ? 'Saved' : 'Save'}</button>
        <button class="action-btn sky" data-lfc-for="${escapeHtml(item.title)}">Find company</button>
        <button class="action-btn" data-ics-item="${escapeHtml(item.id)}" data-ics-date="${escapeHtml(item.date || '')}" data-ics-time="${escapeHtml(item.time || '')}">Reminder .ics</button>
      </div>
      ${item.url ? `<a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;font-weight:700;color:var(--sky);margin-top:2px">Official source</a>` : ''}
    </div>
  </article>`;
}

export function renderExplore() {
  const ctx = getCityContext();
  const city = getCity();
  const directories = getCityDirectories(city);

  if (ctx.status !== 'live') {
    return `
    <section class="section" style="padding-top:28px">
      <div class="container stack-md">
        <div class="card" style="padding:28px;gap:14px">
          <p class="eyebrow eyebrow-sun">Coming soon</p>
          <h1 class="h2" style="font-size:clamp(26px, 3.4vw, 38px)">${escapeHtml(city.name)} is not live yet.</h1>
          <p class="lead">SoberOnly currently publishes local calendars for the Omaha metro area only. We never show events from another city by default.</p>
          <div class="row-gap" style="margin-top:4px">
            <button class="btn btn-sun" data-fb-open="City request">Request ${escapeHtml(city.short)}</button>
            ${city.nearby ? `<button class="btn btn-outline" data-pick-place="${escapeHtml(city.nearby.name)}|${escapeHtml(city.nearby.state)}">Browse ${escapeHtml(city.nearby.name)} (~${city.nearby.miles} mi)</button>` : ''}
            <button class="btn btn-soft" data-open-modal="city">Change city</button>
            <button class="btn btn-ghost" data-fb-open="Bug report">Report a bug</button>
          </div>
        </div>

        <div class="recovery-strip" style="margin-top:0">
          <strong>${escapeHtml(city.short)} recovery directories:</strong>
          ${directories.map(d => `<a href="${escapeHtml(d.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(d.label)}</a>`).join('')}
        </div>
      </div>
    </section>`;
  }

  const scheduleAll = filteredSchedule();
  const shown = scheduleAll.slice(0, state.limit);
  const remaining = Math.max(0, scheduleAll.length - shown.length);

  return `
  <section class="section" style="padding-top:28px">
    <div class="container">
      <div class="section-head">
        <div>
          <p class="eyebrow eyebrow-sun">Explore without an account</p>
          <h1 class="h2" style="font-size:clamp(26px, 3.4vw, 38px)">Schedule in ${escapeHtml(city.short)}</h1>
          <p class="lead">Includes ${state.meetings.length} Omaha and Council Bluffs AA and NA meetings plus local event updates. Always confirm venue policies directly with the organizer.</p>
        </div>
        <div class="chips-scroll">
          ${[['today', 'Today'], ['tonight', 'Tonight'], ['tomorrow', 'Tomorrow'], ['weekend', 'Weekend'], ['week', 'All week'], ['upcoming', 'Upcoming']].map(([k, l]) =>
            `<button class="chip ${state.period === k ? 'active-ink' : ''}" data-period="${k}" aria-pressed="${state.period === k ? 'true' : 'false'}">${l}</button>`
          ).join('')}
        </div>
      </div>

      <div class="explorer-bar">
        <div class="explorer-row">
          <div class="search-wrap">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input class="input" id="schedule-search" type="search" value="${escapeHtml(state.search)}" placeholder="Search event, meeting, venue, Spanish, online, wheelchair access" />
          </div>
          <label class="row-gap" style="font-size:12px;font-weight:700">
            <span>Date</span>
            <input class="input" id="schedule-date" type="date" value="${escapeHtml(state.selectedDate)}" style="width:160px;height:38px" />
          </label>
        </div>
        <div class="explorer-row">
          <div class="chips-scroll">
            ${[['all', 'All'], ['outings', 'Outings & events'], ['social', 'Sober socials'], ['recovery', 'Recovery events'], ['activity', 'Activities'], ['AA', 'AA'], ['NA', 'NA']].map(([k, l]) =>
              `<button class="chip ${state.category === k ? 'active' : ''}" data-cat="${k}" aria-pressed="${state.category === k ? 'true' : 'false'}">${l}</button>`
            ).join('')}
          </div>
          <span class="muted">${scheduleAll.length} ${scheduleAll.length === 1 ? 'listing' : 'listings'}${state.filteredByGuardrail > 0 ? ` (${state.filteredByGuardrail} mixed alcohol blocked)` : ''}</span>
        </div>
        <div class="chips-scroll">
          ${[['', 'All formats'], ['open', 'Open or newcomer'], ['wheelchair', 'Wheelchair access'], ['online', 'Online option'], ['spanish', 'Spanish']].map(([k, l]) =>
            `<button class="chip ${state.formatFilter === k ? 'active-sky' : ''}" data-format="${k}" aria-pressed="${state.formatFilter === k ? 'true' : 'false'}">${l}</button>`
          ).join('')}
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
          <p class="text-sm">Try switching to All week or clearing your search or format filter.</p>
          <div style="margin-top:8px"><button class="btn btn-ink btn-sm" id="reset-filters-btn">Reset filters</button></div>
        </div>
      `}

      <div class="recovery-strip">
        <strong>${escapeHtml(city.short)} recovery directories:</strong>
        ${directories.map(d => `<a href="${escapeHtml(d.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(d.label)}</a>`).join('')}
      </div>
    </div>
  </section>`;
}

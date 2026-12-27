import {
  state,
  escapeHtml,
  catPillClass,
  getCity,
  getCityDirectories,
  filteredSchedule
} from '../state.js';

export function renderEventCard(item) {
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

export function renderExplore() {
  const city = getCity();
  const isOmahaMetro = city.slug === 'omaha-ne' || city.slug === 'council-bluffs-ia';
  const scheduleAll = filteredSchedule();
  const shown = scheduleAll.slice(0, state.limit);
  const remaining = Math.max(0, scheduleAll.length - shown.length);
  const directories = getCityDirectories(city);

  return `
  <section class="section" style="padding-top:28px">
    <div class="container">
      <div class="section-head">
        <div>
          <p class="eyebrow eyebrow-sun">Explore without an account</p>
          <h1 class="h2" style="font-size:clamp(26px, 3.4vw, 38px)">Sober schedule in ${escapeHtml(city.short)}</h1>
          <p class="lead">${isOmahaMetro ? `Includes ${state.meetings.length} verified Omaha area AA and NA meetings plus live sober event updates.` : `Showing sober socials, activities, and local recovery directories for ${escapeHtml(city.short)}. Automated local meeting feeds roll out city by city.`}</p>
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
          <span class="muted">${scheduleAll.length} sober listings${state.filteredByGuardrail > 0 && isOmahaMetro ? ` (${state.filteredByGuardrail} mixed alcohol blocked)` : ''}</span>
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
          <p class="text-sm">${!isOmahaMetro && (state.category === 'AA' || state.category === 'NA') ? `Live ${escapeHtml(state.category)} meetings for ${escapeHtml(city.short)} are linked in the official recovery directory below while automated feeds connect.` : 'Try switching to All week or clearing your search.'}</p>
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

import { US_STATES } from '../markets.js';
import { state, escapeHtml, getCity, getCityContext, getCityDirectories } from '../state.js';

export function renderCities() {
  const ctx = getCityContext();
  const city = getCity();
  const isLive = ctx.status === 'live';
  const directories = getCityDirectories(city);
  const comingSoon = state.citiesData.comingSoon || [];

  return `
  <section class="section" style="padding-top:28px">
    <div class="container stack-md">
      <div class="section-head" style="margin-bottom:4px">
        <div>
          <p class="eyebrow eyebrow-sun">Started in Omaha. Expanding city by city.</p>
          <h1 class="h2" style="font-size:clamp(26px, 3.4vw, 38px)">Choose your city.</h1>
          <p class="lead">Search any U.S. city and state using our on-device directory. Your coordinates are never stored or sent to any server.</p>
        </div>
        <div class="row-gap">
          <button class="btn btn-outline btn-sm" data-open-modal="travel">Travel mode</button>
          <button class="btn btn-ink btn-sm" data-fb-open="City request">Request a city</button>
        </div>
      </div>

      ${state.travelTrip ? `
        <div class="card" style="background:var(--sky-soft,#EEF3FF);border-color:#B7C9FA;gap:8px">
          <div class="row-between">
            <div>
              <p class="eyebrow eyebrow-sky">Travel mode active</p>
              <strong style="font-size:17px">${escapeHtml(state.travelTrip.city)}</strong>
              <p class="muted">Local time: ${escapeHtml(new Intl.DateTimeFormat('en-US', { timeZone: state.travelTrip.zone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date()))}</p>
            </div>
            <div class="row-gap">
              <button class="btn btn-sm btn-outline" data-open-modal="travel">Change city</button>
              <button class="btn btn-sm btn-ink" data-end-travel>Return to ${escapeHtml(city.short)}</button>
            </div>
          </div>
          <div class="row-gap">
            <a href="https://www.aa.org/find-aa" target="_blank" rel="noopener noreferrer" style="font-size:12px;font-weight:700;color:var(--sky)">Find AA meetings</a>
            <a href="https://www.na.org/meetingsearch/" target="_blank" rel="noopener noreferrer" style="font-size:12px;font-weight:700;color:var(--sky)">Find NA meetings</a>
          </div>
        </div>
      ` : ''}

      <form id="city-picker-form" class="card stack-sm" style="padding:20px">
        <div class="grid-2">
          <label class="field">City
            <input class="input" id="city-input-name" list="us-city-choices" autocomplete="off" required maxlength="74" value="${escapeHtml(state.cityFormName || '')}" placeholder="Start typing a city (e.g. Lincoln, Chicago, Los Angeles)" />
            <datalist id="us-city-choices"></datalist>
          </label>
          <label class="field">State or territory
            <select class="select" id="city-input-state" required>
              <option value="">Select state</option>
              ${US_STATES.map(s => `<option value="${s}" ${state.cityFormState === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="row-gap">
          <button type="submit" class="btn btn-sun btn-sm">Set city</button>
          <button type="button" class="btn btn-outline btn-sm" data-suggest-city>Suggest my city</button>
          <button type="button" class="btn btn-soft btn-sm" data-pick-place="Omaha|NE">Use Omaha metro (Live)</button>
        </div>
        ${state.citySuggestMsg ? `<p class="muted" role="status">${escapeHtml(state.citySuggestMsg)}</p>` : '<p class="muted">Optional location lookup runs locally in your browser only.</p>'}
      </form>

      <div class="card" style="${isLive ? 'background:var(--mint-soft);border-color:#9fd3bc' : 'background:var(--paper)'}">
        <div class="row-between">
          <div>
            <p class="eyebrow" style="color:${isLive ? 'var(--mint)' : 'var(--sun)'}">${isLive ? 'Live service area' : 'Coming soon'}</p>
            <h2 class="tight" style="font-size:21px;font-weight:800;margin-top:4px">${escapeHtml(city.name)}</h2>
            <p class="text-sm" style="margin-top:4px">${isLive
              ? 'Full local schedule covering Omaha, Council Bluffs IA, Bellevue, Papillion, Ralston, La Vista, Gretna, Blair, Fremont, Bennington, and Ashland.'
              : 'Not live yet. We do not display Omaha events in unsupported cities. Official recovery directories are linked below.'}</p>
          </div>
          ${isLive
            ? `<button class="btn btn-mint btn-sm" data-view="explore">Explore ${escapeHtml(city.short)}</button>`
            : `<button class="btn btn-ink btn-sm" data-fb-open="City request">Request ${escapeHtml(city.short)}</button>`}
        </div>
        ${!isLive && city.nearby ? `
          <div style="margin-top:8px;padding-top:10px;border-top:1px solid var(--line)" class="row-between">
            <span class="text-sm">Nearby live area: <strong>${escapeHtml(city.nearby.name)}, ${escapeHtml(city.nearby.state)}</strong> (~${city.nearby.miles} miles away)</span>
            <button class="btn btn-outline btn-sm" data-pick-place="${escapeHtml(city.nearby.name)}|${escapeHtml(city.nearby.state)}">Browse ${escapeHtml(city.nearby.name)}</button>
          </div>
        ` : ''}
      </div>

      <div class="recovery-strip" style="margin-top:0">
        <strong>${escapeHtml(city.short)} recovery directories:</strong>
        ${directories.map(d => `<a href="${escapeHtml(d.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(d.label)}</a>`).join('')}
      </div>

      <div>
        <p class="eyebrow" style="color:var(--ink-3);margin-bottom:10px">Future cities to request</p>
        <div class="grid-3">
          ${comingSoon.map(n => {
            const voted = Boolean(state.votes[n.slug]);
            return `<div class="card">
              <div class="row-between">
                <div>
                  <strong style="font-size:15px">${escapeHtml(n.name)}, ${escapeHtml(n.state)}</strong>
                  <p class="muted">Coming soon</p>
                </div>
                <div class="row-gap">
                  <button class="btn btn-sm btn-outline" data-pick-place="${escapeHtml(n.name)}|${escapeHtml(n.state)}">View</button>
                  <button class="btn btn-sm ${voted ? 'btn-mint' : 'btn-ink'}" data-vote-city="${escapeHtml(n.slug)}">${voted ? 'Requested' : 'Request'}</button>
                </div>
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>
    </div>
  </section>`;
}

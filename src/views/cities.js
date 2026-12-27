import { state, escapeHtml, getCity } from '../state.js';

export function renderCities() {
  const city = getCity();
  return `
  <section class="section" style="padding-top:28px">
    <div class="container stack-md">
      <div class="section-head" style="margin-bottom:4px">
        <div>
          <p class="eyebrow eyebrow-sun">Started in Omaha. Expanding nationwide.</p>
          <h1 class="h2" style="font-size:clamp(26px, 3.4vw, 38px)">Your city, or the next one you visit.</h1>
          <p class="lead">Every city runs its own AA, NA, and strictly sober event feeds automatically. New hubs unlock as requests hit ${state.citiesData.goalRequests}.</p>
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

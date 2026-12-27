import { CHEER_REACTIONS } from '../data/seed.js';
import { state, logoSvg, escapeHtml, avatarHtml, getCity } from '../state.js';

export function renderSocial() {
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

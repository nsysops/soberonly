import { CHEER_REACTIONS } from '../data/seed.js';
import { state, logoSvg, escapeHtml, avatarHtml, getCity, getCityContext } from '../state.js';

export function renderSocial() {
  const ctx = getCityContext();
  const city = getCity();
  const isLive = ctx.status === 'live';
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
        <p class="lead">${isLive
          ? `Going to a sober event or activity in ${escapeHtml(city.short)}? Draft a plan or invite accepted friends privately in the Member App.`
          : `Community plans are not live in ${escapeHtml(city.short)} yet. Request your city to help us launch there next.`}</p>
      </div>
      ${isLive
        ? `<button class="btn btn-sky" data-open-modal="lfc">+ Post that you are looking</button>`
        : `<button class="btn btn-sun" data-fb-open="City request">Request ${escapeHtml(city.short)}</button>`}
    </div>
    ${state.lfc.length ? `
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
                <p class="muted">${escapeHtml(p.badge || 'Member')}</p>
              </div>
            </div>
            <div>
              <p style="font-size:12px;font-weight:800;color:var(--sky)">${escapeHtml(p.ev)}</p>
              <p class="muted">${escapeHtml(p.when)}</p>
            </div>
            <p class="text-sm">${escapeHtml(p.note)}</p>
            <div class="meta-row" style="margin-top:auto;padding-top:12px;border-top:1px solid var(--soft)">
              <span style="font-weight:700;color:var(--ink-2)">${count + 1} of ${p.size} spots</span>
              <button class="btn btn-sm ${joined ? 'btn-ink' : full ? 'btn-soft' : 'btn-sky'}" data-join-lfc="${escapeHtml(p.id)}" ${full ? 'disabled' : ''}>${joined ? 'You are in' : full ? 'Full' : 'Join plan'}</button>
            </div>
          </article>`;
        }).join('')}
      </div>
    ` : `
      <div class="card" style="padding:28px;gap:12px;max-width:640px">
        <h2 class="tight" style="font-size:20px;font-weight:800">${isLive ? `No posts in ${escapeHtml(city.short)} yet` : `${escapeHtml(city.short)} is coming soon`}</h2>
        <p class="text-sm">${isLive
          ? 'Start the first draft note for an upcoming plan, or browse the schedule to pick something to attend.'
          : 'We do not show example member posts or events from another city. Request your city or check official recovery directories in Explore.'}</p>
        <div class="row-gap" style="margin-top:4px">
          ${isLive
            ? `<button class="btn btn-sky btn-sm" data-open-modal="lfc">Post that you are looking</button>
               <button class="btn btn-outline btn-sm" data-view="explore" data-period-nav="upcoming">Explore schedule</button>`
            : `<button class="btn btn-sun btn-sm" data-fb-open="City request">Request ${escapeHtml(city.short)}</button>
               <button class="btn btn-outline btn-sm" data-view="cities">Explore cities</button>`}
        </div>
      </div>
    `}`;
  } else if (state.socialSub === 'crews') {
    if (!state.user) {
      body = `<div class="stack-md">
        <div class="card" style="background:var(--ink);color:#fff;padding:28px;border-color:var(--ink);gap:14px">
          <p class="eyebrow eyebrow-gold">Private crews</p>
          <h1 class="h2" style="color:#fff">Turn strangers into regulars.</h1>
          <p class="lead" style="color:#C9CAD1">Private crews hold up to 20 sober friends for recurring outings with seat counts and zero public attendee rosters. Sign in to create or join a crew.</p>
          <div class="row-gap">
            <button class="btn btn-gold" data-auth-open="login">Sign in</button>
            <button class="btn btn-outline" style="background:rgba(255,255,255,0.1);color:#fff;border-color:rgba(255,255,255,0.28)" data-auth-open="join">Join free</button>
          </div>
        </div>
        <div class="card" style="padding:22px;gap:8px;max-width:640px">
          <strong style="font-size:16px">Private by design</strong>
          <p class="text-sm">Crews are never listed publicly and only invited friends can view outings or discussions. Create an account to start your own crew.</p>
        </div>
      </div>`;
    } else {
      const friends = state.peopleList.filter(p => p.relation === 'friend');
      const allOutings = state.crewsList
        .flatMap(g => (Array.isArray(g.outings) ? g.outings : []).map(o => ({ ...o, crewName: g.title, mine: g.mine, host: g.host })))
        .sort((a, b) => String(a.starts || '').localeCompare(String(b.starts || '')));
      body = `<div class="stack-md">
        <div class="section-head" style="margin-bottom:0">
          <div>
            <p class="eyebrow eyebrow-gold">Private crews</p>
            <h1 class="h2">Your crews</h1>
            <p class="lead">Up to 20 members per crew. Only members who join see outings and discussions.</p>
          </div>
          <button class="btn btn-outline btn-sm" id="refresh-crews-btn">Refresh</button>
        </div>
        <form id="create-crew-form" class="card" style="flex-direction:row;flex-wrap:wrap;gap:10px;align-items:center">
          <input class="input" id="crew-title-input" required maxlength="60" placeholder="New crew name (up to 60 characters)" style="flex:1;min-width:200px" />
          <button type="submit" class="btn btn-ink btn-sm">Create crew</button>
        </form>
        ${state.crewsList.length ? `
          <div class="grid-3">
            ${state.crewsList.map(c => `<article class="card">
              <div class="row-between">
                <strong style="font-size:16px">${escapeHtml(c.title)}</strong>
                <span class="pill pill-soft">@${escapeHtml(c.host || 'host')}</span>
              </div>
              <p class="muted">${c.mine ? 'Hosted by you' : c.joined ? 'Member' : 'Invited'}</p>
              ${c.mine && friends.length ? `
                <form data-invite-crew-form="${escapeHtml(c.id)}" class="row-gap" style="margin-top:4px">
                  <select class="select" name="person" style="flex:1;min-width:120px;height:34px;font-size:12px">
                    ${friends.map(f => `<option value="${escapeHtml(f.id)}">@${escapeHtml(f.handle)}</option>`).join('')}
                  </select>
                  <button type="submit" class="btn btn-sm btn-outline">Invite</button>
                </form>
              ` : ''}
              <div class="row-gap" style="margin-top:auto">
                ${c.mine
                  ? `<span class="pill pill-gold-soft">Host</span>
                     <button class="btn btn-sm btn-sky" data-open-outing="${escapeHtml(c.id)}">New outing</button>`
                  : c.joined
                    ? `<button class="btn btn-sm btn-outline" data-leave-crew="${escapeHtml(c.id)}">Leave crew</button>`
                    : `<button class="btn btn-sm btn-sky" data-join-crew="${escapeHtml(c.id)}">Join crew</button>
                       <button class="btn btn-sm btn-soft" data-leave-crew="${escapeHtml(c.id)}">Decline</button>`}
              </div>
            </article>`).join('')}
          </div>
          <div class="stack-sm">
            <h2 class="tight" style="font-size:20px;font-weight:800">Upcoming crew outings (${allOutings.length})</h2>
            ${allOutings.length ? allOutings.map(o => `<article class="card">
              <div class="row-between">
                <span class="pill pill-soft">${escapeHtml(o.crewName)}</span>
                <span class="muted">Host @${escapeHtml(o.host)}</span>
              </div>
              <h3 class="tight" style="font-size:17px;font-weight:800">${escapeHtml(o.title)}</h3>
              <p class="muted" style="font-weight:700">${escapeHtml(String(o.starts || '').replace('T', ' ').slice(0, 16))} CT</p>
              ${o.cancelled ? `<p style="font-size:13px;font-weight:700;color:var(--sun-dark)">Cancelled by host</p>` : `
                <p class="text-sm"><strong>${escapeHtml(o.place)}</strong></p>
                <p class="muted">Cost: ${escapeHtml(o.cost || 'Ask host')} | Access: ${escapeHtml(o.accessibility || 'Check with host')}</p>
                <p class="text-sm"><strong>${Number(o.reserved || 0)} of ${Number(o.capacity || 0)} seats reserved</strong></p>
                <div class="row-gap" style="margin-top:4px">
                  ${o.mine ? '' : o.going
                    ? `<button class="btn btn-sm btn-outline" data-release-outing="${escapeHtml(o.id)}">Release my seat</button>`
                    : Number(o.reserved || 0) >= Number(o.capacity || 0)
                      ? `<span class="pill pill-soft">Full</span>`
                      : `<button class="btn btn-sm btn-mint" data-reserve-outing="${escapeHtml(o.id)}" data-rev="${Number(o.revision || 1)}">Save my seat</button>`}
                  <button class="btn btn-sm btn-ink" data-open-discussion="${escapeHtml(o.id)}">Discussion</button>
                  ${o.mine ? `<button class="btn-danger-ghost" data-cancel-outing="${escapeHtml(o.id)}">Cancel outing</button>` : ''}
                </div>
              `}
            </article>`).join('') : `<div class="card"><p class="text-sm">No upcoming outings yet. Hosts can click New outing on a crew above.</p></div>`}
          </div>
        ` : `<div class="card" style="padding:22px;gap:8px">
          <strong style="font-size:16px">No crews yet</strong>
          <p class="text-sm">Create your first crew above, then invite accepted friends from People &amp; Chat.</p>
        </div>`}
      </div>`;
    }
  } else {
    const milestones = state.peopleList.filter(p => Boolean(p.milestone));
    body = `
    <div class="split">
      <div class="stack-md">
        <div>
          <p class="eyebrow eyebrow-sun">Milestone celebrations</p>
          <h1 class="h2">Every day counts. Celebrate together.</h1>
          <p class="lead">Add an optional sobriety date in Profile &amp; Privacy. It stays strictly private unless you explicitly choose to share it with friends or members.</p>
        </div>
        <div class="milestone-card">
          <div class="milestone-watermark">${logoSvg(170, '#FFC93C', '#FFFFFF')}</div>
          <p class="eyebrow eyebrow-gold">Consent first</p>
          <p class="tight" style="font-size:28px;font-weight:800;margin-top:12px">Your date, your rules.</p>
          <p style="font-size:14px;color:#C9CAD1;margin-top:6px">Share only with accepted friends, signed in members, or keep it completely private.</p>
          <div class="row-gap" style="margin-top:18px">
            <button class="btn btn-sm" style="background:#fff;color:var(--ink)" data-view="app" data-sub="profile">Manage privacy</button>
          </div>
        </div>
      </div>
      <div class="list-card">
        <div class="list-row" style="background:var(--paper)">
          <strong style="font-size:14px">Shared milestones</strong>
          <span class="muted">${milestones.length ? 'Opted in members' : 'None shared yet'}</span>
        </div>
        ${milestones.length ? milestones.map(m => {
          const mine = state.cheered[m.id];
          return `<div class="list-row">
            <div class="row-gap">
              <span class="milestone-avatar-wrap">${avatarHtml((m.display_name || 'M')[0], '#FF5A2C', 44)}<span class="milestone-badge">${logoSvg(12, '#FF5A2C', '#121318')}</span></span>
              <div>
                <p style="font-size:14px"><strong>${escapeHtml(m.display_name)}</strong> · <strong style="color:var(--sun-dark)">${escapeHtml(m.milestone)}</strong></p>
                <p class="muted">@${escapeHtml(m.handle)}</p>
              </div>
            </div>
            <div class="chips">
              ${CHEER_REACTIONS.map(r => `<button class="btn btn-sm ${mine === r ? 'btn-sun' : 'btn-outline'}" data-cheer="${escapeHtml(m.id)}" data-react="${escapeHtml(r)}">${escapeHtml(r)}</button>`).join('')}
            </div>
          </div>`;
        }).join('') : `
          <div class="list-row">
            <div class="stack-sm">
              <p class="text-sm">No shared milestones yet. Milestones only appear here when members opt in inside Profile &amp; Privacy.</p>
              <div><button class="btn btn-sm btn-outline" data-view="app" data-sub="profile">Manage privacy</button></div>
            </div>
          </div>
        `}
      </div>
    </div>`;
  }

  return `
  <div class="sub-nav">
    <div class="sub-nav-inner">
      <div class="chips-scroll">
        ${subTabs.map(([k, l]) => `<button class="chip ${state.socialSub === k ? 'active-ink' : ''}" data-social-sub="${k}" aria-pressed="${state.socialSub === k ? 'true' : 'false'}">${l}</button>`).join('')}
      </div>
      <div class="row-gap">
        ${isLive
          ? `<button class="btn btn-sky btn-sm" data-open-modal="lfc">+ Looking for company</button>`
          : `<button class="btn btn-sun btn-sm" data-fb-open="City request">Request ${escapeHtml(city.short)}</button>`}
      </div>
    </div>
  </div>
  <section class="section" style="padding-top:28px">
    <div class="container">${body}</div>
  </section>`;
}

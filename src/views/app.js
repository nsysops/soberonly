import { SOCIAL_LINKS } from '../config.js';
import {
  SEED_PEOPLE,
  SEED_FB_POSTS,
  DIGEST_INTERESTS
} from '../data/seed.js';
import {
  state,
  logoSvg,
  escapeHtml,
  avatarHtml,
  localNowParts,
  formatTime12,
  formatShortDate,
  catPillClass,
  isFounder,
  getCity,
  allEvents
} from '../state.js';

export function renderMemberApp() {
  const city = getCity();
  const founder = isFounder();
  if (state.appSub === 'founder' && !founder) state.appSub = 'people';
  const openCount = state.pendingSubmissions.length + state.inbox.filter(i => !i.done).length;
  const subTabs = [
    ['people', 'People & Chat'],
    ['calendar', 'My Calendar'],
    ['contribute', 'Submit & Digest'],
    ['profile', 'Profile & Privacy']
  ];
  if (founder) subTabs.push(['founder', `Founder Desk (${openCount})`]);

  let body = '';
  if (state.appSub === 'people') {
    const interests = ['All', 'Pickleball', 'Coffee', 'Live music', 'Outdoors', 'Board games'];
    const ppl = SEED_PEOPLE.filter(p => state.interestFilter === 'All' || p.interests.includes(state.interestFilter));
    const msgs = state.threads[state.activeThread] || [];
    body = `<div class="split-app">
      <div class="stack-md">
        <div class="card" style="${state.freeTonight ? 'background:var(--mint);color:#fff;border-color:var(--mint)' : ''}">
          <div class="row-between">
            <div>
              <p class="eyebrow" style="color:${state.freeTonight ? 'rgba(255,255,255,0.85)' : 'var(--mint)'}">Free tonight and Go together</p>
              <h2 class="tight" style="font-size:21px;font-weight:800;margin-top:4px">${state.freeTonight ? 'Friends can see you are free until 11 PM' : 'Let friends know you are free tonight'}</h2>
            </div>
            <input type="checkbox" class="switch" id="app-free-toggle" ${state.freeTonight ? 'checked' : ''} />
          </div>
        </div>

        <div class="row-between">
          <h3 class="tight" style="font-size:19px;font-weight:800">Friends in ${escapeHtml(city.short)}</h3>
          <label class="row-gap" style="font-size:12px;font-weight:700;cursor:pointer">
            <span>Discovery</span>
            <input type="checkbox" class="switch" id="app-disc-toggle" ${state.discovery ? 'checked' : ''} />
          </label>
        </div>

        <div class="grid-2">
          ${SEED_PEOPLE.slice(0, 4).map(p => {
            const sent = state.goTogether.has(p.id);
            return `<div class="card">
              <div class="row-gap">${avatarHtml(p.name[0], p.c, 38)}<div><strong>${escapeHtml(p.name)}</strong><p class="muted">${escapeHtml(p.free)}</p></div></div>
              <div class="meta-row" style="margin-top:auto;padding-top:10px;border-top:1px solid var(--soft)">
                <span class="pill pill-soft">${escapeHtml(p.ride)}</span>
                <button class="btn btn-sm ${sent ? 'btn-ink' : 'btn-sun'}" data-go-with="${escapeHtml(p.id)}">${sent ? 'Invite sent' : 'Go together'}</button>
              </div>
            </div>`;
          }).join('')}
        </div>

        <div class="row-between">
          <h3 class="tight" style="font-size:19px;font-weight:800">Find friends by interest</h3>
          <div class="chips-scroll">
            ${interests.map(i => `<button class="chip ${state.interestFilter === i ? 'active-sky' : ''}" data-int-filter="${i}">${i}</button>`).join('')}
          </div>
        </div>

        <div class="stack-sm">
          ${ppl.map(p => {
            const req = state.friendReqs.has(p.id);
            return `<div class="card" style="flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap">
              <div class="row-gap">
                ${avatarHtml(p.name[0], p.c, 38)}
                <div>
                  <div class="row-gap"><strong>${escapeHtml(p.name)}</strong><span class="pill pill-gold-soft">${escapeHtml(p.badge)}</span></div>
                  <p class="muted">${escapeHtml(p.interests.join(', '))}</p>
                </div>
              </div>
              <button class="btn btn-sm ${req ? 'btn-mint' : 'btn-ink'}" data-add-friend="${escapeHtml(p.id)}">${req ? 'Request sent' : 'Add friend'}</button>
            </div>`;
          }).join('')}
        </div>
      </div>

      <aside class="card card-flush sticky-aside">
        <div style="padding:16px 18px;border-bottom:1px solid var(--line)" class="stack-sm">
          <div class="row-between">
            <strong style="font-size:16px">Messages &amp; Plan Chat</strong>
            <div class="row-gap" style="font-size:12px">
              <button class="muted" data-safety-action="mute">Mute</button>
              <button class="muted" data-safety-action="report">Report</button>
              <button style="color:var(--sun-dark);font-weight:700" data-safety-action="block">Block</button>
            </div>
          </div>
          <div class="grid-2" style="gap:8px">
            <button class="btn btn-sm ${state.activeThread === 'plan' ? 'btn-sky' : 'btn-soft'}" data-thread="plan">Candlelight Chat</button>
            <button class="btn btn-sm ${state.activeThread === 'dm' ? 'btn-ink' : 'btn-soft'}" data-thread="dm">Maya (DM)</button>
          </div>
        </div>
        <div class="chat-box">
          ${msgs.map(m => `<div class="bubble ${m.who === 'You' ? 'bubble-out' : 'bubble-in'}">
            <p style="font-size:12px;font-weight:800;margin-bottom:2px;color:${m.who === 'You' ? 'var(--gold)' : 'var(--sky)'}">${escapeHtml(m.who)}</p>
            <p>${escapeHtml(m.text)}</p>
          </div>`).join('')}
        </div>
        <form class="chat-form" id="chat-form">
          <input class="input input-paper" id="chat-input" required placeholder="Write a message" />
          <button type="submit" class="btn btn-sun btn-sm">Send</button>
        </form>
      </aside>
    </div>`;
  } else if (state.appSub === 'calendar') {
    const savedEvents = [];
    for (const id of state.savedIds) {
      const ev = allEvents().find(x => x.id === id);
      if (ev) { savedEvents.push({ id: ev.id, title: ev.title, when: `${formatShortDate(ev.date)} ${formatTime12(ev.time)}`, place: ev.place, date: ev.date, time: ev.time, tag: ev.social || ev.kind, cat: 'social' }); continue; }
      const mt = state.meetings.find(x => x.id === id);
      if (mt) savedEvents.push({ id: mt.id, title: mt.title, when: `${mt.dayName} ${formatTime12(mt.time)}`, place: mt.place, date: localNowParts(city.timeZone).isoDate, time: mt.time, tag: mt.kind, cat: mt.kind });
    }
    body = `<div class="split">
      <div class="stack-md">
        <div class="card">
          <p class="eyebrow eyebrow-sky">Private home group</p>
          <h2 class="tight" style="font-size:21px;font-weight:800">Your home group</h2>
          <p class="muted">Saved privately on your account.</p>
          <select class="select" id="home-group-select">
            ${['Saturday Candlelight, Alano Club', 'Sunday Serenity NA, Primary Purpose Hall', 'Sunrise Attitude Adjustment, Hamilton Club'].map(g => `<option ${state.homeGroup === g ? 'selected' : ''}>${g}</option>`).join('')}
          </select>
          <div class="row-between" style="padding-top:12px;border-top:1px solid var(--soft)">
            <div><strong style="font-size:14px">Calendar alerts</strong><p class="muted">Reminder 60 minutes before saved plans</p></div>
            <input type="checkbox" class="switch" id="cal-alerts-toggle" ${state.calAlerts ? 'checked' : ''} />
          </div>
        </div>
        <div class="card" style="background:var(--ink);color:#fff">
          <p class="eyebrow eyebrow-gold">Sync status</p>
          <p style="font-size:14px;font-weight:700">${state.user ? 'Synced with your SoberOnly account' : 'Preview saved on this device. Sign in to sync across devices.'}</p>
        </div>
      </div>

      <div class="stack-sm">
        <div class="row-between">
          <h2 class="tight" style="font-size:24px;font-weight:800">My Calendar (${savedEvents.length})</h2>
          <button class="btn btn-outline btn-sm" data-view="explore">+ Add plans</button>
        </div>
        ${savedEvents.length ? savedEvents.map(ev => {
          const rep = state.weeklyIds.has(ev.id);
          return `<div class="card">
            <div class="meta-row">
              <span class="pill ${catPillClass(ev.cat)}">${escapeHtml(ev.tag)}</span>
              <span class="muted">${escapeHtml(ev.when)}</span>
            </div>
            <h3 class="tight" style="font-size:17px;font-weight:800">${escapeHtml(ev.title)}</h3>
            <p class="text-sm">${escapeHtml(ev.place)}</p>
            <div class="row-gap" style="margin-top:6px">
              <button class="btn btn-sm ${rep ? 'btn-mint' : 'btn-outline'}" data-toggle-weekly="${escapeHtml(ev.id)}">${rep ? 'Repeats weekly' : 'Repeat weekly'}</button>
              <button class="btn btn-sm btn-ink" data-ics-saved="${escapeHtml(ev.id)}">Download .ics</button>
              <button class="btn-danger-ghost" data-remove-saved="${escapeHtml(ev.id)}">Remove</button>
            </div>
          </div>`;
        }).join('') : `<div class="card"><p class="text-sm">No saved plans yet. Tap Save on any event or meeting to add it here.</p></div>`}
      </div>
    </div>`;
  } else if (state.appSub === 'contribute') {
    body = `<div class="stack-md" style="gap:32px">
      <div class="split" id="submit-section">
        <div>
          <p class="eyebrow eyebrow-mint">Community event submissions</p>
          <h2 class="h2">Know something sober happening? Add it.</h2>
          <p class="lead">Every submission passes our sober only guardrail review before going live. Organizers can request verification to manage their listings.</p>
          <ol class="steps-list">
            <li><span class="step-num" style="background:var(--ink);color:#fff">1</span><div><strong style="font-size:14px">Submit details</strong><p class="muted">Include time, venue, and an official link.</p></div></li>
            <li><span class="step-num" style="background:var(--gold);color:var(--ink)">2</span><div><strong style="font-size:14px">Guardrail review</strong><p class="muted">Automated alcohol check plus moderator review.</p></div></li>
            <li><span class="step-num" style="background:var(--mint);color:#fff">3</span><div><strong style="font-size:14px">Published live</strong><p class="muted">Shows up across the city feed and future apps.</p></div></li>
          </ol>
        </div>
        <form id="submit-event-form" class="card" style="padding:22px;gap:14px">
          <label class="field">Event name<input class="input" id="sub-title" required placeholder="Example: Friday Sober Bowling Night" /></label>
          <div class="grid-2">
            <label class="field">Date<input class="input" id="sub-date" type="date" required value="2027-01-08" /></label>
            <label class="field">Time<input class="input" id="sub-time" type="time" required value="19:00" /></label>
          </div>
          <div class="grid-2">
            <label class="field">Category
              <select class="select" id="sub-cat">
                <option value="social">Sober social</option>
                <option value="activity">Activity</option>
                <option value="meeting">Recovery meeting</option>
                <option value="faith">Faith based</option>
              </select>
            </label>
            <label class="field">Venue<input class="input" id="sub-place" required placeholder="Venue name and street" /></label>
          </div>
          <label class="field">Organizer link<input class="input" id="sub-url" type="url" placeholder="https://" /></label>
          <label class="check-row"><input type="checkbox" required /> <span>This event is strictly alcohol free. No bar, no BYOB, no alcohol vendors.</span></label>
          <label class="check-row"><input type="checkbox" id="sub-org" /> <span>I represent the organizer and want to claim this listing.</span></label>
          <button type="submit" class="btn btn-mint btn-block">Submit for review</button>
        </form>
      </div>

      <div class="split-even" id="digest-section" style="align-items:center;padding-top:24px;border-top:1px solid var(--line)">
        <div class="stack-md">
          <div>
            <p class="eyebrow eyebrow-sky">Weekly digest</p>
            <h2 class="h2">Your sober week, in one email.</h2>
            <p class="lead">Pick your interests and preferred day. Delivered straight to your inbox every week.</p>
          </div>
          <div class="chips">
            ${DIGEST_INTERESTS.filter(i => state.faithEnabled || i !== 'Faith').map(i =>
              `<button class="chip ${state.digestInterests.has(i) ? 'active-sky' : ''}" data-digest-int="${i}">${i}</button>`
            ).join('')}
          </div>
          <form id="digest-form" class="row-gap" style="align-items:stretch">
            <select class="select" id="digest-day" style="max-width:170px">
              ${['Sunday morning', 'Thursday evening', 'Friday noon'].map(d => `<option ${state.digestDay === d ? 'selected' : ''}>${d}</option>`).join('')}
            </select>
            <input class="input" id="digest-email" type="email" required placeholder="you@example.com" style="flex:1;min-width:170px" />
            <button type="submit" class="btn btn-ink">Subscribe</button>
          </form>
        </div>
        <div class="digest-preview">
          <div class="meta-row" style="padding:12px 18px;border-bottom:1px solid var(--line);color:var(--ink-3)">
            <span>From: SoberOnly</span>
            <span>${escapeHtml(state.digestDay)}</span>
          </div>
          <div style="padding:20px" class="stack-md">
            <div class="row-gap">${logoSvg(24, '#FF5A2C', '#121318')}<strong style="font-style:italic">SoberOnly</strong></div>
            <h3 class="tight" style="font-size:22px;font-weight:800">Your ${escapeHtml(city.short)} week</h3>
            <div class="digest-stats">
              <div class="digest-stat" style="background:var(--sun-soft)"><strong style="color:var(--sun-dark)">14</strong><span>new plans</span></div>
              <div class="digest-stat" style="background:var(--sky-soft)"><strong style="color:var(--sky-dark)">6</strong><span>friends out</span></div>
              <div class="digest-stat" style="background:var(--mint-soft)"><strong style="color:var(--mint)">3</strong><span>milestones</span></div>
            </div>
            <div class="stack-sm">
              ${(() => {
                const pool = [
                  { k: 'Nightlife', t: 'NYE Soul Orbit', s: '4 friends going, Thu 7:30 PM' },
                  { k: 'Coffee', t: 'Sunday Espresso & Mocktails', s: 'Maya and 14 others, Sun 11 AM' },
                  { k: 'Outdoors', t: 'First Day Hike', s: 'Mahoney State Park, Fri 1 PM' },
                  { k: 'Games', t: 'Game Night Regulars', s: 'Crew outing, Thu 7 PM' },
                  { k: 'Fitness', t: 'Saturday Sober Pickleball', s: '12 going, Sat 10:30 AM' },
                  { k: 'Music', t: 'Sober Concert Squad', s: 'Jan 9 show, 5 seats left' },
                  { k: 'Meetings', t: 'Saturday Candlelight', s: 'Home group, 3 looking for company' },
                  { k: 'Faith', t: 'Celebrate Recovery Night', s: 'Thu 7 PM, 22 going' }
                ];
                const picks = pool.filter(p => state.digestInterests.has(p.k)).slice(0, 3);
                return (picks.length ? picks : pool.slice(0, 2)).map(p => `<div class="meta-row" style="padding:10px 12px;border:1px solid var(--line);border-radius:12px"><div style="min-width:0"><strong style="font-size:13px;display:block" class="truncate">${escapeHtml(p.t)}</strong><span class="muted">${escapeHtml(p.s)}</span></div><span class="pill pill-sky">${escapeHtml(p.k)}</span></div>`).join('');
              })()}
              <div class="row-gap" style="padding:11px 12px;border-radius:12px;background:var(--sun-soft)">
                ${logoSvg(20, '#FF5A2C', '#121318')}
                <span style="font-size:12px;color:var(--ink)"><strong>Jordan</strong> celebrates 1 year tomorrow. Send a cheer.</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div style="padding-top:24px;border-top:1px solid var(--line)">
        <div class="section-head-inline">
          <div>
            <p class="eyebrow eyebrow-sky">Facebook community</p>
            <h2 class="h2-sm">Join the conversation.</h2>
          </div>
          <a href="${SOCIAL_LINKS.facebook}" target="_blank" rel="noopener noreferrer" class="btn btn-sky btn-sm">Follow SoberOnly</a>
        </div>
        <div class="grid-3">
          ${SEED_FB_POSTS.map(p => `<article class="card lift">
            <div class="row-gap">
              <span class="avatar" style="width:36px;height:36px;background:var(--ink)">${logoSvg(22, '#FF5A2C', '#FFFFFF')}</span>
              <div><strong style="font-size:14px">SoberOnly</strong><p class="muted">${escapeHtml(p.when)}, Facebook</p></div>
            </div>
            <h3 class="tight" style="font-size:16px;font-weight:800">${escapeHtml(p.title)}</h3>
            <p class="text-sm">${escapeHtml(p.body)}</p>
            <div class="meta-row" style="margin-top:auto;padding-top:10px;border-top:1px solid var(--soft)">
              <span class="muted">${p.likes} likes, ${p.comments} comments</span>
              <a href="${SOCIAL_LINKS.facebook}" target="_blank" rel="noopener noreferrer" style="font-weight:700;color:var(--sky)">View post</a>
            </div>
          </article>`).join('')}
        </div>
      </div>
    </div>`;
  } else if (state.appSub === 'profile') {
    const pd = state.profileDraft;
    const displayCity = pd.city || city.short;
    body = `<div class="split">
      <form id="profile-form" class="card stack-md" style="padding:22px">
        <div>
          <p class="eyebrow eyebrow-sky">Profile &amp; Privacy</p>
          <h2 class="h2-sm">Control what others see.</h2>
          <p class="text-sm" style="margin-top:4px">${state.user ? 'Changes save directly to your private SoberOnly account.' : 'Preview your settings now. Sign in to save them across devices.'}</p>
        </div>
        <div class="grid-2">
          <label class="field">Display name<input class="input" id="prof-name" maxlength="40" value="${escapeHtml(pd.displayName || '')}" placeholder="Example: Alex" /></label>
          <label class="field">Home city<input class="input" id="prof-city" maxlength="60" value="${escapeHtml(displayCity)}" placeholder="Omaha" /></label>
        </div>
        <label class="field">Short bio<textarea class="textarea" id="prof-bio" rows="3" maxlength="240" placeholder="Interests, favorite sober activities, or what you are looking to do">${escapeHtml(pd.bio || '')}</textarea></label>
        <div class="row-between" style="padding:12px 14px;border-radius:12px;background:var(--paper);border:1px solid var(--line)">
          <div>
            <strong style="font-size:14px">Allow member discovery</strong>
            <p class="muted">Let sober locals in your city find your profile card.</p>
          </div>
          <input type="checkbox" class="switch" id="prof-discoverable" ${pd.discoverable ? 'checked' : ''} />
        </div>
        <div style="padding-top:12px;border-top:1px solid var(--soft)" class="stack-sm">
          <p class="eyebrow eyebrow-sun">Optional sobriety date</p>
          <div class="grid-2">
            <label class="field">Sobriety date<input class="input" id="prof-sober-date" type="date" value="${escapeHtml(pd.sobrietyDate || '')}" /></label>
            <label class="field">Who can see it
              <select class="select" id="prof-sober-vis">
                <option value="private" ${pd.sobrietyVisibility === 'private' ? 'selected' : ''}>Only me</option>
                <option value="friends" ${pd.sobrietyVisibility === 'friends' ? 'selected' : ''}>Friends only</option>
                <option value="members" ${pd.sobrietyVisibility === 'members' ? 'selected' : ''}>Signed in members</option>
              </select>
            </label>
          </div>
          <label class="check-row"><input type="checkbox" id="prof-consent" ${pd.sharingConfirmed ? 'checked' : ''} /> <span>I choose to share my sobriety date with the audience selected above.</span></label>
        </div>
        <button type="submit" class="btn btn-ink btn-block">${state.user ? 'Save profile & privacy' : 'Save preview'}</button>
      </form>

      <div class="stack-md">
        <div class="card">
          <p class="eyebrow eyebrow-mint">Safety &amp; content</p>
          <h3 class="tight" style="font-size:18px;font-weight:800">Content preferences</h3>
          <div class="row-between" style="padding-top:8px">
            <div><strong style="font-size:14px">Show faith based listings</strong><p class="muted">Optional filter synced to your account.</p></div>
            <input type="checkbox" class="switch" id="prof-faith-toggle" ${state.faithEnabled ? 'checked' : ''} />
          </div>
          <div class="row-between" style="padding-top:8px;border-top:1px solid var(--soft)">
            <div><strong style="font-size:14px">Private Home Group</strong><p class="muted">${escapeHtml(state.homeGroup)}</p></div>
            <button class="btn btn-sm btn-outline" data-app-sub="calendar">Manage</button>
          </div>
        </div>

        <div class="card">
          <p class="eyebrow" style="color:var(--ink-3)">Your data &amp; account</p>
          <h3 class="tight" style="font-size:18px;font-weight:800">Export or manage account</h3>
          <p class="text-sm">Your home group, saved calendar, and safety settings stay private and under your control.</p>
          <div class="row-gap" style="margin-top:6px">
            <button class="btn btn-sm btn-outline" data-account-action="export">Export my data</button>
            ${!founder && state.user ? `<button class="btn-danger-ghost" data-account-action="delete">Request account deletion</button>` : ''}
          </div>
          ${!state.user ? `<div style="margin-top:6px"><button class="btn btn-sm btn-sun" data-auth-open="login">Sign in to manage your account</button></div>` : ''}
        </div>
      </div>
    </div>`;
  } else if (state.appSub === 'founder' && founder) {
    body = `<div class="stack-md">
      <div class="card" style="${state.backupReviewer ? 'background:var(--mint-soft);border-color:#9fd3bc' : 'background:var(--amber-soft);border-color:#e5c37a'}">
        <div class="row-between">
          <div>
            <p class="eyebrow" style="color:${state.backupReviewer ? 'var(--mint)' : 'var(--amber)'}">Founder Desk</p>
            <h2 class="tight" style="font-size:21px;font-weight:800;margin-top:4px">${state.backupReviewer ? 'Backup reviewer coverage active (30 days)' : 'Founder only. No backup reviewer active.'}</h2>
          </div>
          <input type="checkbox" class="switch" id="backup-toggle" ${state.backupReviewer ? 'checked' : ''} />
        </div>
      </div>

      <div class="split-even">
        <div class="stack-sm">
          <h3 class="tight" style="font-size:19px;font-weight:800">Event submissions (${state.pendingSubmissions.length})</h3>
          ${state.pendingSubmissions.length ? state.pendingSubmissions.map(sub => `<div class="card">
            <div class="meta-row"><span class="pill pill-amber">Pending review</span><span class="muted">${escapeHtml(sub.date)} ${escapeHtml(sub.time)}</span></div>
            <h4 class="tight" style="font-size:16px;font-weight:800">${escapeHtml(sub.title)}</h4>
            <p class="text-sm">${escapeHtml(sub.place)}, ${escapeHtml(sub.city || city.short)}</p>
            <div class="row-gap" style="margin-top:6px">
              <button class="btn btn-mint btn-sm" data-approve-sub="${escapeHtml(sub.id)}">Approve &amp; publish</button>
              <button class="btn btn-outline btn-sm" data-decline-sub="${escapeHtml(sub.id)}">Decline</button>
            </div>
          </div>`).join('') : `<div class="card"><p class="muted">No pending submissions. Submit one from Submit &amp; Digest to test this queue.</p></div>`}

          <div class="card">
            <div class="meta-row"><span class="pill pill-sky">Organizer claim</span><span class="muted">${state.orgVerified ? 'Verified' : 'Waiting'}</span></div>
            <strong>The Church Arthouse, NYE Soul Orbit</strong>
            <p class="text-sm">Requested verified editor access to keep hours and ticket notes accurate.</p>
            <button class="btn btn-sm ${state.orgVerified ? 'btn-mint' : 'btn-ink'}" id="org-verify-btn">${state.orgVerified ? 'Editor access approved' : 'Approve editor access'}</button>
          </div>
        </div>

        <div class="stack-sm">
          <h3 class="tight" style="font-size:19px;font-weight:800">Feedback, bugs &amp; city requests (${state.inbox.filter(i => !i.done).length} open)</h3>
          ${state.inbox.map(item => `<div class="card" style="${item.done ? 'opacity:0.6' : ''}">
            <div class="meta-row">
              <span class="pill ${item.type === 'Bug report' ? 'pill-sun' : 'pill-soft'}">${escapeHtml(item.type)}</span>
              <span class="muted">${escapeHtml(item.ctx)}</span>
            </div>
            <p class="text-sm" style="color:var(--ink)">${escapeHtml(item.text)}</p>
            <div style="text-align:right">
              <button class="btn btn-sm ${item.done ? 'btn-mint' : 'btn-ink'}" data-resolve-inbox="${escapeHtml(item.id)}">${item.done ? 'Resolved' : 'Resolve'}</button>
            </div>
          </div>`).join('')}

          <div class="card">
            <h4 class="tight" style="font-size:16px;font-weight:800">Live feed status</h4>
            <p class="text-sm">${state.feedLive ? `Connected. ${state.liveEvents.length} live sober events loaded, ${state.filteredByGuardrail} mixed alcohol rows blocked automatically.` : 'Using baseline listings while offline.'}</p>
          </div>
        </div>
      </div>
    </div>`;
  }

  const memberName = state.profile?.display_name || (state.user?.email ? state.user.email.split('@')[0] : 'Member');
  return `
  <div class="sub-nav">
    <div class="sub-nav-inner" style="flex-direction:column;align-items:stretch;gap:10px">
      <div class="row-between" style="flex-wrap:nowrap">
        <div class="row-gap" style="flex-wrap:nowrap;min-width:0">
          <strong class="tight" style="font-size:17px">Member App</strong>
          ${state.user ? `<span class="pill pill-mint truncate">${escapeHtml(memberName)}</span>` : ''}
        </div>
        ${state.user
          ? `<button class="btn btn-sky btn-sm" data-open-modal="lfc">+ Looking for company</button>`
          : `<button class="btn btn-ink btn-sm" data-auth-open="login">Sign in</button>`}
      </div>
      <div class="chips-scroll">
        ${subTabs.map(([k, l]) => `<button class="chip ${state.appSub === k ? 'active-ink' : ''}" data-app-sub="${k}">${l}</button>`).join('')}
      </div>
    </div>
  </div>
  <section class="section" style="padding-top:24px">
    <div class="container">${body}</div>
  </section>`;
}

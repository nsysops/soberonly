import { SOCIAL_LINKS } from '../config.js';
import { DIGEST_INTERESTS, PROFILE_INTERESTS } from '../data/seed.js';
import {
  state,
  escapeHtml,
  avatarHtml,
  localNowParts,
  shiftIsoDate,
  dayIndexFromIso,
  formatTime12,
  formatShortDate,
  formatTravelTime,
  catPillClass,
  classifyEvent,
  resolveNextMeetingDate,
  eventOverlapsDate,
  getCalendarSyncSummary,
  readLegacyLocalCalendar,
  isFounder,
  getCity,
  allEvents
} from '../state.js';

export function renderMemberApp() {
  const city = getCity();
  const founder = isFounder();
  if (state.appSub === 'founder' && !founder) state.appSub = 'people';
  const openCount = state.founderReports.length + state.founderAppeals.length + state.pendingSubmissions.length;
  const subTabs = [
    ['people', 'People & Chat'],
    ['calendar', 'My Calendar'],
    ['contribute', 'Submit & Digest'],
    ['profile', 'Profile & Privacy']
  ];
  if (founder) subTabs.push(['founder', `Founder Desk (${openCount})`]);

  let body = '';
  if (state.appSub === 'people') {
    if (!state.user) {
      body = `<div class="card" style="padding:28px;gap:14px;max-width:640px">
        <p class="eyebrow eyebrow-sky">Private member community</p>
        <h2 class="h2-sm">Connect with sober locals on your terms.</h2>
        <p class="text-sm">Sign in to discover members who turned on discovery, send friend requests, exchange private direct messages, and coordinate Free Tonight or Go Together plans. Your home group and calendar stay private.</p>
        <div class="row-gap">
          <button class="btn btn-sun" data-auth-open="login">Sign in</button>
          <button class="btn btn-outline" data-auth-open="join">Join free</button>
        </div>
      </div>`;
    } else {
      const activePerson = state.peopleList.find(p => p.id === state.activePersonId);
      const sp = state.sharedPlans || { mine: null, friends: [], plans: [] };
      const stampCt = iso => {
        try {
          return new Date(iso).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' CT';
        } catch {
          return String(iso || '');
        }
      };
      body = `<div class="stack-md">
        <div class="card" style="padding:18px;gap:12px">
          <div class="row-between">
            <div>
              <p class="eyebrow eyebrow-sky">Free Tonight &amp; Go Together</p>
              <h2 class="tight" style="font-size:19px;font-weight:800">Private plans with accepted friends</h2>
            </div>
            <div class="row-gap">
              ${sp.mine
                ? `<button class="btn btn-sm btn-outline" data-hide-avail>Hide now</button>`
                : `<button class="btn btn-sm btn-sky" data-open-modal="available">I am free tonight</button>`}
              <button class="btn btn-sm btn-ink" data-open-propose="">Invite a friend</button>
            </div>
          </div>
          ${sp.mine ? `<p class="text-sm"><strong>Sharing:</strong> ${escapeHtml(sp.mine.activity)}, ${escapeHtml(sp.mine.area)}, until ${escapeHtml(stampCt(sp.mine.until_at))}</p>` : ''}
          ${sp.friends?.length ? `
            <div class="stack-sm" style="padding-top:8px;border-top:1px solid var(--soft)">
              <strong style="font-size:13px">Friends who are free</strong>
              <div class="chips">
                ${sp.friends.map(f => `<button class="btn btn-sm btn-soft" data-open-propose="${escapeHtml(f.id)}">@${escapeHtml(f.handle)}: ${escapeHtml(f.activity)} (${escapeHtml(f.area)})</button>`).join('')}
              </div>
            </div>
          ` : ''}
          ${sp.plans?.length ? `
            <div class="stack-sm" style="padding-top:8px;border-top:1px solid var(--soft)">
              <strong style="font-size:13px">Active invitations</strong>
              ${sp.plans.map(p => `<div class="card card-paper" style="padding:12px;gap:6px">
                <div class="row-between">
                  <span class="pill ${p.agreed ? 'pill-mint' : 'pill-amber'}">${p.agreed ? 'Agreed' : p.mine ? 'Waiting for reply' : 'Invitation'}</span>
                  <span class="muted">@${escapeHtml(p.handle)}</span>
                </div>
                <p class="text-sm">${escapeHtml(p.area)}, ${escapeHtml(stampCt(p.starts))} to ${escapeHtml(stampCt(p.until_at))}</p>
                ${p.destination ? `<p class="text-sm"><strong>${escapeHtml(p.destination)}</strong></p>` : `<p class="muted">Destination stays hidden until you both agree.</p>`}
                <div class="row-gap">
                  ${!p.mine && !p.agreed ? `<button class="btn btn-sm btn-sun" data-agree-plan="${escapeHtml(p.id)}">Agree and see place</button>` : ''}
                  <button class="btn btn-sm btn-outline" data-withdraw-plan="${escapeHtml(p.id)}">${p.mine || p.agreed ? 'Withdraw' : 'Decline quietly'}</button>
                </div>
              </div>`).join('')}
            </div>
          ` : ''}
        </div>

        <div class="split-app">
        <div class="stack-md">
          <form id="people-search-form" class="card" style="flex-direction:row;flex-wrap:wrap;gap:10px;align-items:center">
            <input class="input" id="people-search-input" type="search" minlength="2" maxlength="80" value="${escapeHtml(state.peopleSearch)}" placeholder="Search by handle, public city, or interest" style="flex:1;min-width:190px" />
            <button type="submit" class="btn btn-ink btn-sm">Search</button>
            ${state.peopleSearch ? `<button type="button" class="btn btn-ghost btn-sm" id="people-clear-btn">Clear</button>` : ''}
            <button type="button" class="btn btn-outline btn-sm" id="refresh-people-btn">Refresh</button>
          </form>

          <div class="stack-sm">
            ${state.peopleList.length ? state.peopleList.map(p => {
              const badges = [
                p.founder ? 'Founder' : '',
                p.founding_member ? 'Founding Member' : '',
                p.tester ? 'Beta Tester' : '',
                p.original_tester ? 'Original Tester' : ''
              ].filter(Boolean);
              return `<article class="card">
                <div class="row-between">
                  <div class="row-gap">
                    ${avatarHtml((p.display_name || p.handle || 'M')[0], '#FF5A2C', 38)}
                    <div>
                      <div class="row-gap"><strong>${escapeHtml(p.display_name)}</strong><span class="muted">@${escapeHtml(p.handle)}</span></div>
                      <p class="muted">${escapeHtml(p.city || '')}</p>
                    </div>
                  </div>
                  ${badges.length ? `<div class="chips">${badges.map(b => `<span class="pill pill-gold-soft">${escapeHtml(b)}</span>`).join('')}</div>` : ''}
                </div>
                ${p.bio ? `<p class="text-sm">${escapeHtml(p.bio)}</p>` : ''}
                ${p.interests?.length ? `<p class="muted">${p.interests.map(escapeHtml).join(', ')}</p>` : ''}
                ${p.milestone ? `<p style="font-size:12px;font-weight:700;color:var(--sun-dark)">${escapeHtml(p.milestone)}</p>` : ''}
                <div class="row-gap" style="margin-top:4px;padding-top:10px;border-top:1px solid var(--soft)">
                  ${p.relation === 'friend'
                    ? `<button class="btn btn-sm btn-sun" data-open-thread="${escapeHtml(p.id)}">${p.unread > 0 ? `Message (${p.unread} new)` : 'Message'}</button>
                       <button class="btn btn-sm btn-outline" data-person-op="${p.muted ? 'unmute' : 'mute'}" data-person-id="${escapeHtml(p.id)}">${p.muted ? 'Unmute' : 'Mute'}</button>
                       <button class="btn btn-sm btn-soft" data-person-op="disconnect" data-person-id="${escapeHtml(p.id)}">Unfriend</button>`
                    : p.relation === 'incoming'
                      ? `<button class="btn btn-sm btn-mint" data-person-op="accept" data-person-id="${escapeHtml(p.id)}">Accept</button>
                         <button class="btn btn-sm btn-soft" data-person-op="disconnect" data-person-id="${escapeHtml(p.id)}">Decline</button>`
                      : p.relation === 'sent'
                        ? `<button class="btn btn-sm btn-soft" data-person-op="disconnect" data-person-id="${escapeHtml(p.id)}">Cancel request</button>`
                        : `<button class="btn btn-sm btn-ink" data-person-op="request" data-person-id="${escapeHtml(p.id)}">Add friend</button>`}
                  <button class="muted" data-person-op="report" data-person-id="${escapeHtml(p.id)}">Report</button>
                  <button style="color:var(--sun-dark);font-size:12px;font-weight:700" data-person-op="block" data-person-id="${escapeHtml(p.id)}">Block</button>
                </div>
              </article>`;
            }).join('') : `<div class="card"><p class="text-sm">${state.peopleSearch ? 'No matching profiles found in your local area.' : 'No connections yet. Search for a friend who turned on discovery, or check Profile & Privacy to choose your own visibility.'}</p></div>`}
          </div>
        </div>

        <aside class="card card-flush sticky-aside">
          <div style="padding:16px 18px;border-bottom:1px solid var(--line)" class="row-between">
            <strong style="font-size:16px">${activePerson ? `@${escapeHtml(activePerson.handle)}` : 'Direct Messages'}</strong>
            ${activePerson ? `<button class="muted" id="refresh-thread-btn">Refresh</button>` : ''}
          </div>
          ${activePerson ? `
            <div class="chat-box">
              ${state.activeMessages.length ? state.activeMessages.map(m => `<div class="bubble ${m.mine ? 'bubble-out' : 'bubble-in'}">
                <p>${escapeHtml(m.body)}</p>
                <p class="muted" style="margin-top:2px;color:${m.mine ? 'rgba(255,255,255,0.72)' : 'var(--ink-3)'}">${escapeHtml(new Date(m.created).toLocaleString())}</p>
              </div>`).join('') : '<p class="muted">No messages yet. Say hello.</p>'}
            </div>
            <form class="chat-form" id="chat-form">
              <input class="input input-paper" id="chat-input" required maxlength="1000" placeholder="Write a message" />
              <button type="submit" class="btn btn-sun btn-sm">Send</button>
            </form>
          ` : `<div style="padding:20px"><p class="text-sm">Select Message on an accepted friend to view your private conversation (last 100 messages).</p></div>`}
        </aside>
        </div>
      </div>`;
    }
  } else if (state.appSub === 'calendar') {
    const nowLocal = localNowParts(city.timeZone);
    const savedEvents = [];
    for (const id of state.savedIds) {
      const meta = state.savedMap.get(id) || null;
      const ev = allEvents().find(x => x.id === id);
      if (ev) {
        const { cat, tag } = classifyEvent(ev);
        savedEvents.push({
          id: ev.id,
          title: ev.title,
          when: ev.date ? `${formatShortDate(ev.date)}${ev.time ? `, ${formatTime12(ev.time)}` : ''}` : 'Upcoming',
          place: ev.place,
          address: ev.address || '',
          city: ev.city || city.short,
          date: ev.date,
          endDate: ev.endDate || ev.date,
          end: ev.end || '',
          time: ev.time || '',
          zone: meta?.zone || city.timeZone || 'America/Chicago',
          tag,
          cat,
          isRecovery: cat === 'recovery',
          dayIdx: null,
          pending: state.calendarPending.some(op => op.opKey === `date:${id}` || op.opKey === `weekly:${id}`)
        });
        continue;
      }
      const mt = state.meetings.find(x => x.id === id);
      if (mt) {
        const nextDate = resolveNextMeetingDate(mt, nowLocal);
        savedEvents.push({
          id: mt.id,
          title: mt.title,
          when: `${formatShortDate(nextDate)}, ${formatTime12(mt.time)}`,
          place: mt.place,
          address: mt.address || '',
          city: mt.city || '',
          date: nextDate,
          time: mt.time,
          zone: meta?.zone || city.timeZone || 'America/Chicago',
          tag: mt.kind,
          cat: mt.kind,
          isRecovery: true,
          dayIdx: mt.day,
          pending: state.calendarPending.some(op => op.opKey === `date:${id}` || op.opKey === `weekly:${id}`)
        });
        continue;
      }
      if (meta && (meta.title || meta.date)) {
        savedEvents.push({
          id,
          title: meta.title || id,
          when: meta.date ? `${formatShortDate(meta.date)}${meta.time ? `, ${formatTime12(meta.time)}` : ''}` : 'Saved',
          place: meta.place || '',
          address: '',
          city: '',
          date: meta.date || '',
          time: meta.time || '',
          zone: meta.zone || city.timeZone || 'America/Chicago',
          tag: 'Saved item',
          cat: 'social',
          isRecovery: false,
          dayIdx: null,
          pending: state.calendarPending.some(op => op.opKey === `date:${id}` || op.opKey === `weekly:${id}`)
        });
      }
    }
    const personal = Array.isArray(state.personalPlans) ? state.personalPlans : [];
    const alertsState = state.user ? state.calendarAlerts : null;
    const alertsEnabled = state.user ? Boolean(alertsState?.enabled) : state.calAlerts;
    const alertItems = Array.isArray(alertsState?.items) ? alertsState.items : [];
    const syncSummary = getCalendarSyncSummary({
      isSignedIn: Boolean(state.user),
      loaded: state.calendarLoaded,
      loadError: state.calendarLoadError,
      pendingCount: state.calendarPending.length,
      syncError: state.calendarSyncError
    });
    const showLegacyPrompt = Boolean(state.user && readLegacyLocalCalendar().hasLegacy);
    const homeGroupPending = state.calendarPending.some(op => op.opKey === 'home_group');

    // Build 7-day My Week schedule merging saved dates, weekly repeats, personal plans, and confirmed/hosted crew outings.
    const weekDays = Array.from({ length: 7 }, (_, i) => {
      const iso = shiftIsoDate(nowLocal.isoDate, i);
      const dayIdx = dayIndexFromIso(iso);
      const rows = [];
      for (const ev of savedEvents) {
        const isWeekly = state.weeklyIds.has(ev.id);
        if (ev.dayIdx !== null) {
          if (ev.dayIdx === dayIdx) rows.push({ title: ev.title, time: ev.time, place: ev.place, zone: ev.zone || city.timeZone, label: isWeekly ? 'Weekly meeting' : 'Saved meeting' });
        } else if (eventOverlapsDate(ev, iso)) {
          const rowTime = ev.date === iso ? (ev.time || '00:00') : '00:00';
          rows.push({ title: ev.title, time: rowTime, place: ev.place, zone: ev.zone || city.timeZone, label: ev.isRecovery ? 'Recovery event' : 'Saved event' });
        }
      }
      for (const pp of personal) {
        if (pp.date === iso) rows.push({ title: pp.title, time: pp.time || '12:00', place: pp.place || '', zone: pp.zone || city.timeZone, label: 'Personal plan' });
      }
      for (const crew of state.crewsList) {
        for (const o of (Array.isArray(crew.outings) ? crew.outings : [])) {
          if ((crew.mine || o.going) && !o.cancelled && String(o.starts || '').slice(0, 10) === iso) {
            rows.push({ title: o.title, time: String(o.starts || '').slice(11, 16), place: o.place || '', zone: 'America/Chicago', label: 'Crew outing' });
          }
        }
      }
      rows.sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
      return { iso, rows };
    });

    const formatDestTime = (iso, hhmm, sourceZone) => {
      if (!state.travelTrip || !hhmm) return '';
      return formatTravelTime({
        isoDate: iso,
        hhmm,
        sourceZone: sourceZone || city.timeZone || 'America/Chicago',
        targetZone: state.travelTrip.zone,
        targetCity: state.travelTrip.city
      });
    };

    const isSyncWarning = syncSummary.status === 'pending' || syncSummary.status === 'error';

    body = `<div class="stack-md">
      ${state.travelTrip ? `
        <div class="card" style="background:var(--sky-soft,#EEF3FF);border-color:#B7C9FA">
          <div class="row-between">
            <div>
              <p class="eyebrow eyebrow-sky">Travel mode active</p>
              <strong style="font-size:16px">${escapeHtml(state.travelTrip.city)}</strong>
              <p class="muted">Local time: ${escapeHtml(new Intl.DateTimeFormat('en-US', { timeZone: state.travelTrip.zone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date()))}</p>
            </div>
            <div class="row-gap">
              <button class="btn btn-sm btn-outline" data-open-modal="travel">Change city</button>
              <button class="btn btn-sm btn-ink" data-end-travel>Return to ${escapeHtml(city.short)}</button>
            </div>
          </div>
        </div>
      ` : ''}

      ${showLegacyPrompt ? `
        <div class="card" style="background:var(--amber-soft);border-color:#E7C37B">
          <div class="row-between">
            <div>
              <p class="eyebrow" style="color:var(--amber)">Device storage</p>
              <strong style="font-size:15px">Earlier device-only calendar items were found on this browser.</strong>
              <p class="text-sm">Import them into your signed-in account or discard the old copies. They are never shown to guests or merged automatically.</p>
            </div>
            <div class="row-gap">
              <button class="btn btn-sm btn-ink" id="import-legacy-cal-btn">Import to my account</button>
              <button class="btn btn-sm btn-outline" id="discard-legacy-cal-btn">Discard old copies</button>
            </div>
          </div>
        </div>
      ` : ''}

      <div class="split">
        <div class="stack-md">
          <div class="card">
            <div class="row-between">
              <p class="eyebrow eyebrow-sky">Private home group</p>
              ${homeGroupPending ? `<span class="pill pill-amber">Pending sync</span>` : ''}
            </div>
            <h2 class="tight" style="font-size:21px;font-weight:800">Your home group</h2>
            <p class="muted">${state.user ? 'Saved privately on your account. Never visible to other members.' : 'Saved on this device only. Sign in to store it privately on your account.'}</p>
            <div class="row-gap" style="align-items:stretch">
              <input class="input" id="home-group-input" maxlength="80" value="${escapeHtml(state.homeGroup)}" placeholder="Example: Saturday Candlelight, Alano Club" style="flex:1;min-width:160px" />
              <button type="button" class="btn btn-ink btn-sm" id="home-group-save-btn">Save</button>
            </div>
            <div class="row-between" style="padding-top:12px;border-top:1px solid var(--soft)">
              <div><strong style="font-size:14px">Schedule alerts</strong><p class="muted">In-app notice when saved listings change</p></div>
              <input type="checkbox" class="switch" id="cal-alerts-toggle" ${alertsEnabled ? 'checked' : ''} />
            </div>
            ${state.user && alertsEnabled ? `
              <div style="padding-top:10px;border-top:1px solid var(--soft)" class="stack-sm">
                ${alertItems.length ? alertItems.map(({ item }) => `
                  <div class="card card-paper" style="padding:10px;gap:4px">
                    <strong style="font-size:13px">${escapeHtml(item?.title || item?.id || 'Saved plan')}</strong>
                    <p class="muted">${item?.type === 'skip' ? (item.cancelled ? `Cancelled on ${escapeHtml(item.date)}` : `Reinstated on ${escapeHtml(item.date)}`) : item?.withdrawn ? 'Withdrawn by organizer' : 'Details updated'}</p>
                    ${item?.url ? `<a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;font-weight:700;color:var(--sky)">Check organizer</a>` : ''}
                  </div>
                `).join('') + `<button class="btn btn-sm btn-outline" data-ack-alerts="${Number(alertsState?.revision || 0)}">Mark these reviewed</button>`
                : `<p class="muted">No new changes to saved dates, weekly repeats, or home groups.</p>`}
              </div>
            ` : ''}
          </div>
          <div class="card" style="${isSyncWarning ? 'background:var(--amber-soft);color:var(--ink);border-color:#E7C37B' : 'background:var(--ink);color:#fff'}">
            <p class="eyebrow" style="${isSyncWarning ? 'color:var(--amber)' : 'color:var(--gold)'}">Sync status</p>
            <p style="font-size:14px;font-weight:700">${escapeHtml(syncSummary.label)}</p>
            ${syncSummary.detail ? `<p class="text-sm" style="${isSyncWarning ? '' : 'color:#D6D8E0'}">${escapeHtml(syncSummary.detail)}</p>` : ''}
            ${syncSummary.canRetry ? `<div><button type="button" class="btn btn-sm btn-ink" id="retry-calendar-sync-btn">Retry sync now</button></div>` : ''}
          </div>
        </div>

        <div class="stack-sm">
          <div class="row-between">
            <h2 class="tight" style="font-size:24px;font-weight:800">My Calendar (${savedEvents.length + personal.length})</h2>
            <div class="row-gap">
              <button class="btn btn-outline btn-sm" data-open-modal="travel">Travel mode</button>
              <button class="btn btn-ink btn-sm" data-open-modal="plan">+ Personal plan</button>
              <button class="btn btn-outline btn-sm" data-view="explore">Explore</button>
            </div>
          </div>
          <div class="chips">
            <button class="chip ${state.calendarSub === 'list' ? 'active-ink' : ''}" data-cal-sub="list" aria-pressed="${state.calendarSub === 'list' ? 'true' : 'false'}">Saved list</button>
            <button class="chip ${state.calendarSub === 'week' ? 'active-ink' : ''}" data-cal-sub="week" aria-pressed="${state.calendarSub === 'week' ? 'true' : 'false'}">My Week</button>
          </div>

          ${state.calendarSub === 'week' ? `
            <div class="stack-sm">
              ${weekDays.map(day => `<div class="card" style="padding:14px;gap:8px">
                <strong style="font-size:15px">${escapeHtml(formatShortDate(day.iso))}</strong>
                ${day.rows.length ? day.rows.map(r => `
                  <div style="padding-top:6px;border-top:1px solid var(--soft)">
                    <div class="row-between">
                      <strong style="font-size:13px">${escapeHtml(formatTime12(r.time))} | ${escapeHtml(r.title)}</strong>
                      <span class="pill pill-soft">${escapeHtml(r.label)}</span>
                    </div>
                    ${r.place ? `<p class="muted">${escapeHtml(r.place)}</p>` : ''}
                    ${state.travelTrip ? `<p class="muted">${escapeHtml(formatDestTime(day.iso, r.time, r.zone))}</p>` : ''}
                  </div>
                `).join('') : `<p class="muted">Nothing planned yet.</p>`}
              </div>`).join('')}
            </div>
          ` : `
            ${personal.map(pp => `<div class="card">
              <div class="meta-row">
                <div class="row-gap">
                  <span class="pill pill-mint">Personal plan</span>
                  ${state.user && pp.synced === false ? `<span class="pill pill-amber">Pending sync</span>` : ''}
                </div>
                <span class="muted">${escapeHtml(formatShortDate(pp.date))} ${escapeHtml(formatTime12(pp.time))}</span>
              </div>
              <h3 class="tight" style="font-size:17px;font-weight:800">${escapeHtml(pp.title)}</h3>
              ${pp.place ? `<p class="text-sm">${escapeHtml(pp.place)}</p>` : ''}
              <div class="row-gap" style="margin-top:6px">
                <button class="btn-danger-ghost" data-remove-personal="${escapeHtml(pp.id)}">Remove</button>
              </div>
            </div>`).join('')}
            ${savedEvents.length ? savedEvents.map(ev => {
              const rep = state.weeklyIds.has(ev.id);
              return `<div class="card">
                <div class="meta-row">
                  <div class="row-gap">
                    <span class="pill ${catPillClass(ev.cat)}">${escapeHtml(ev.tag)}</span>
                    ${state.user && ev.pending ? `<span class="pill pill-amber">Pending sync</span>` : ''}
                  </div>
                  <span class="muted">${escapeHtml(ev.when)}</span>
                </div>
                <h3 class="tight" style="font-size:17px;font-weight:800">${escapeHtml(ev.title)}</h3>
                <p class="text-sm">${escapeHtml(ev.place)}</p>
                <div class="row-gap" style="margin-top:6px">
                  <button class="btn btn-sm ${rep ? 'btn-mint' : 'btn-outline'}" data-toggle-weekly="${escapeHtml(ev.id)}">${rep ? 'Repeats weekly' : 'Repeat weekly'}</button>
                  <button class="btn btn-sm btn-ink" data-ics-saved="${escapeHtml(ev.id)}" data-ics-date="${escapeHtml(ev.date || '')}" data-ics-time="${escapeHtml(ev.time || '')}">Reminder .ics</button>
                  <button class="btn-danger-ghost" data-remove-saved="${escapeHtml(ev.id)}">Remove</button>
                </div>
              </div>`;
            }).join('') : (!personal.length ? `<div class="card"><p class="text-sm">No saved plans yet. Tap Save on any event or meeting, or click Personal plan to add your own.</p></div>` : '')}
          `}
        </div>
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
            <li><span class="step-num" style="background:var(--mint);color:#fff">3</span><div><strong style="font-size:14px">Published live</strong><p class="muted">Shows up across the city feed once approved.</p></div></li>
          </ol>
        </div>
        <form id="submit-event-form" class="card" style="padding:22px;gap:14px">
          <label class="field">Event name<input class="input" id="sub-title" required placeholder="Example: Friday Sober Bowling Night" /></label>
          <div class="grid-2">
            <label class="field">Date<input class="input" id="sub-date" type="date" required /></label>
            <label class="field">Time<input class="input" id="sub-time" type="time" required value="19:00" /></label>
          </div>
          <div class="grid-2">
            <label class="field">Category
              <select class="select" id="sub-cat">
                <option value="social">Sober social</option>
                <option value="activity">Activity</option>
                <option value="meeting">Recovery meeting</option>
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

      <div class="card" id="digest-section" style="padding:22px;gap:14px">
        <div>
          <p class="eyebrow eyebrow-sky">Weekly digest (planned)</p>
          <h2 class="h2-sm">Your sober week, in one email.</h2>
          <p class="text-sm" style="margin-top:4px">Pick your interests and preferred day. Delivery turns on once the city rollout completes.</p>
        </div>
        <div class="chips">
          ${DIGEST_INTERESTS.map(i =>
            `<button class="chip ${state.digestInterests.has(i) ? 'active-sky' : ''}" data-digest-int="${i}">${i}</button>`
          ).join('')}
        </div>
        <form id="digest-form" class="row-gap" style="align-items:stretch">
          <select class="select" id="digest-day" style="max-width:170px">
            ${['Sunday morning', 'Thursday evening', 'Friday noon'].map(d => `<option ${state.digestDay === d ? 'selected' : ''}>${d}</option>`).join('')}
          </select>
          <input class="input" id="digest-email" type="email" required placeholder="you@example.com" style="flex:1;min-width:170px" />
          <button type="submit" class="btn btn-ink">Join digest waitlist</button>
        </form>
      </div>

      <div class="card" style="flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
        <div>
          <p class="eyebrow eyebrow-sky">Facebook community</p>
          <h3 class="tight" style="font-size:18px;font-weight:800;margin-top:2px">Follow SoberOnly for weekly public updates.</h3>
          <p class="muted">Verified public events and released features only. Never personal stories or attendance.</p>
        </div>
        <a href="${SOCIAL_LINKS.facebook}" target="_blank" rel="noopener noreferrer" class="btn btn-sky btn-sm">Open Facebook Page</a>
      </div>

      ${state.user ? (() => {
        const org = state.organizersData;
        const reqs = Array.isArray(org?.requests) ? org.requests : [];
        const listings = Array.isArray(org?.listings) ? org.listings : [];
        const available = listings.filter(x => !reqs.some(r => r.event_key === `event:${x.id}` && r.status !== 'expired'));
        return `<div class="card stack-sm" style="padding:22px">
          <div>
            <p class="eyebrow eyebrow-gold">Official organizer updates</p>
            <h3 class="tight" style="font-size:18px;font-weight:800">Manage an eligible public event</h3>
            <p class="muted">Request verified editor access for one public event. Verification uses the organization's published contact details.</p>
          </div>
          ${reqs.map(r => `
            <div class="row-between" style="padding-top:8px;border-top:1px solid var(--soft)">
              <div>
                <strong style="font-size:14px">${escapeHtml(r.item?.title || r.event_key)}</strong>
                <p class="muted">Status: ${escapeHtml(r.status)}</p>
              </div>
              <button class="btn-danger-ghost" data-org-op="revoke_editor" data-org-id="${escapeHtml(r.id)}" data-org-rev="${Number(r.revision || 1)}">Withdraw</button>
            </div>
          `).join('')}
          ${available.length ? `
            <div class="stack-sm" style="padding-top:8px;border-top:1px solid var(--soft)">
              ${available.slice(0, 6).map(e => `
                <div class="row-between">
                  <div style="min-width:0"><strong style="font-size:13px" class="truncate">${escapeHtml(e.title)}</strong><p class="muted">${escapeHtml(e.date || '')}</p></div>
                  <button class="btn btn-sm btn-outline" data-claim-event="${escapeHtml(e.id)}">Request access</button>
                </div>
              `).join('')}
            </div>
          ` : (!reqs.length ? `<p class="muted">No eligible events waiting for organizer access right now.</p>` : '')}
        </div>`;
      })() : ''}
    </div>`;
  } else if (state.appSub === 'profile') {
    const pd = state.profileDraft;
    const displayCity = pd.city || city.short;
    const hasFounding = Boolean(state.membership?.founding_member);
    const hasTester = Boolean(state.membership?.tester);
    const hasOriginal = Boolean(state.membership?.original_tester);
    const safeHttps = url => typeof url === 'string' && url.startsWith('https://');
    const fd = state.user && state.faithEnabled ? state.faithData : null;
    body = `<div class="split">
      <form id="profile-form" class="card stack-md" style="padding:22px">
        <div>
          <p class="eyebrow eyebrow-sky">Profile &amp; Privacy</p>
          <h2 class="h2-sm">Control what others see.</h2>
          <p class="text-sm" style="margin-top:4px">${state.user ? 'Changes save directly to your SoberOnly account.' : 'Sign in to create and save your private profile.'}</p>
        </div>
        <div class="grid-2">
          <label class="field">Display name<input class="input" id="prof-name" required maxlength="40" value="${escapeHtml(pd.displayName || '')}" placeholder="Your name or nickname" /></label>
          <label class="field">Handle<input class="input" id="prof-handle" required minlength="3" maxlength="30" value="${escapeHtml(pd.handle || '')}" placeholder="letters, numbers, _" /></label>
        </div>
        <label class="field">Public city or area<input class="input" id="prof-city" required maxlength="80" value="${escapeHtml(displayCity)}" placeholder="Omaha" /></label>
        <label class="field">Short bio<textarea class="textarea" id="prof-bio" rows="3" maxlength="240" placeholder="Interests or favorite sober activities">${escapeHtml(pd.bio || '')}</textarea></label>
        <div>
          <p class="field" style="margin-bottom:6px">Interests</p>
          <div class="chips">
            ${PROFILE_INTERESTS.map(tag => {
              const selected = Boolean(pd.interests?.includes(tag));
              return `<button type="button" class="chip ${selected ? 'active-sky' : ''}" data-prof-interest="${tag}" aria-pressed="${selected ? 'true' : 'false'}">${tag}</button>`;
            }).join('')}
          </div>
        </div>
        <div class="row-between" style="padding:12px 14px;border-radius:12px;background:var(--paper);border:1px solid var(--line)">
          <div>
            <strong style="font-size:14px">Allow member discovery</strong>
            <p class="muted">Starts off by default. Turn on only if you want local members to find your profile.</p>
          </div>
          <input type="checkbox" class="switch" id="prof-discoverable" ${pd.discoverable ? 'checked' : ''} />
        </div>
        ${(hasFounding || hasTester || hasOriginal) ? `
          <div style="padding-top:10px;border-top:1px solid var(--soft)" class="stack-sm">
            <p class="eyebrow" style="color:var(--ink-3)">Badge display</p>
            ${hasFounding ? `<label class="check-row"><input type="checkbox" id="prof-show-founding" ${pd.showFounding ? 'checked' : ''} /> <span>Show Founding Member badge</span></label>` : ''}
            ${hasTester ? `<label class="check-row"><input type="checkbox" id="prof-show-tester" ${pd.showTester ? 'checked' : ''} /> <span>Show Beta Tester badge</span></label>` : ''}
            ${hasOriginal ? `<label class="check-row"><input type="checkbox" id="prof-show-original" ${pd.showOriginal ? 'checked' : ''} /> <span>Show Original Tester badge</span></label>` : ''}
          </div>
        ` : ''}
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
        <button type="submit" class="btn btn-ink btn-block" ${state.user ? '' : 'disabled'}>${state.user ? 'Save profile & privacy' : 'Sign in to save profile'}</button>
      </form>

      <div class="stack-md">
        <div class="card">
          <p class="eyebrow eyebrow-mint">Content preferences</p>
          <h3 class="tight" style="font-size:18px;font-weight:800">Private options</h3>
          ${state.user ? `
            <div class="row-between" style="padding-top:8px">
              <div><strong style="font-size:14px">Optional faith &amp; service resources</strong><p class="muted">Starts off. Delivered privately only when you opt in.</p></div>
              <input type="checkbox" class="switch" id="prof-faith-toggle" ${state.faithEnabled ? 'checked' : ''} />
            </div>
          ` : `<p class="text-sm">Sign in to manage optional private content preferences.</p>`}
          <div class="row-between" style="padding-top:8px;border-top:1px solid var(--soft)">
            <div><strong style="font-size:14px">Private Home Group</strong><p class="muted">${escapeHtml(state.homeGroup || 'Not set')}</p></div>
            <button class="btn btn-sm btn-outline" data-app-sub="calendar">Manage</button>
          </div>
        </div>

        ${fd && Array.isArray(fd.resources) && fd.resources.length ? `
          <div class="card stack-sm">
            <p class="eyebrow eyebrow-mint">Private opt in</p>
            <h3 class="tight" style="font-size:18px;font-weight:800">Optional faith &amp; service resources</h3>
            <p class="muted">Visible only on your account. You can hide this section anytime using the switch above.</p>
            ${fd.resources.filter(r => Array.isArray(r) && safeHttps(r[3])).map(([label, name, desc, url]) => `
              <div style="padding-top:8px;border-top:1px solid var(--soft)">
                <strong style="font-size:13px">${escapeHtml(label)}</strong>
                <p class="text-sm">${escapeHtml(desc)}</p>
                <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;font-weight:700;color:var(--sky)">${escapeHtml(name)}</a>
              </div>
            `).join('')}
            ${Array.isArray(fd.directory) && safeHttps(fd.directory[1]) ? `
              <div style="padding-top:8px;border-top:1px solid var(--soft)">
                <strong style="font-size:13px">Directory</strong>
                <div><a href="${escapeHtml(fd.directory[1])}" target="_blank" rel="noopener noreferrer" style="font-size:12px;font-weight:700;color:var(--sky)">${escapeHtml(fd.directory[0])}</a></div>
              </div>
            ` : ''}
            ${fd.listing && fd.listing.title ? `
              <div style="padding-top:8px;border-top:1px solid var(--soft)">
                <strong style="font-size:13px">${escapeHtml(fd.listing.title)}</strong>
                <p class="muted">${escapeHtml([fd.listing.place, fd.listing.address].filter(Boolean).join(', '))}</p>
                ${safeHttps(fd.listing.url) ? `<a href="${escapeHtml(fd.listing.url)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;font-weight:700;color:var(--sky)">Official details</a>` : ''}
              </div>
            ` : ''}
          </div>
        ` : ''}

        ${state.user && (hasFounding || hasTester || hasOriginal) ? `
          <div class="card stack-sm">
            <p class="eyebrow eyebrow-gold">Early member voice</p>
            <h3 class="tight" style="font-size:18px;font-weight:800">Shape what comes next</h3>
            <p class="muted">Vote on the next priority. Your latest vote replaces any earlier vote.</p>
            <form id="feature-vote-form" class="row-gap" style="align-items:stretch">
              <select class="select" id="feature-vote-choice" style="flex:1;min-width:140px">
                <option value="Activities">Activities</option>
                <option value="Crews">Crews</option>
                <option value="Travel">Travel</option>
                <option value="Reminders">Reminders</option>
              </select>
              <button type="submit" class="btn btn-ink btn-sm">Save vote</button>
            </form>
          </div>
        ` : ''}

        ${state.user && !founder && !hasFounding && !hasTester && !hasOriginal ? `
          <div class="card stack-sm">
            <p class="eyebrow eyebrow-gold">Recognition</p>
            <h3 class="tight" style="font-size:18px;font-weight:800">Have a founding code?</h3>
            <p class="muted">Enter the one-use code issued for this email address. Founding Member and Beta Tester badges default to visible once claimed, and you can change visibility anytime in Profile &amp; Privacy.</p>
            <form id="claim-code-form" class="row-gap" style="align-items:stretch">
              <input class="input" id="claim-code-input" required maxlength="64" pattern="[0-9a-f]{64}" autocomplete="off" autocapitalize="none" placeholder="64-character code" style="flex:1;min-width:160px" />
              <button type="submit" class="btn btn-ink btn-sm">Claim</button>
            </form>
          </div>
        ` : ''}

        <div class="card">
          <p class="eyebrow" style="color:var(--ink-3)">Safety &amp; account access</p>
          <h3 class="tight" style="font-size:18px;font-weight:800">Manage your account</h3>
          <p class="text-sm">Reports are reviewed manually and are not monitored for emergencies.</p>
          <div class="row-gap" style="margin-top:6px">
            ${state.user ? `
              <button class="btn btn-sm btn-outline" data-account-action="others">Sign out other devices</button>
              <button class="btn btn-sm btn-outline" data-account-action="export">Export my data</button>
              ${!founder ? `<button class="btn-danger-ghost" data-account-action="delete">Request account deletion</button>` : ''}
            ` : `<button class="btn btn-sm btn-sun" data-auth-open="login">Sign in to manage your account</button>`}
          </div>
          ${state.user && state.blockedList.length ? `
            <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--soft)" class="stack-sm">
              <strong style="font-size:13px">Blocked accounts</strong>
              <div class="chips">
                ${state.blockedList.map(b => `<button class="btn btn-sm btn-soft" data-person-op="unblock" data-person-id="${escapeHtml(b.id)}">Unblock @${escapeHtml(b.handle)}</button>`).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    </div>`;
  } else if (state.appSub === 'founder' && founder) {
    const dash = state.founderDashboard;
    const settings = dash?.settings || {};
    const switches = [
      ['community_open', 'Community activity'],
      ['imports', 'Listing imports'],
      ['invitations', 'New codes'],
      ['posting', 'Facebook posts']
    ];
    body = `<div class="stack-md">
      <div class="row-between">
        <div>
          <p class="eyebrow eyebrow-sun">Owner only</p>
          <h2 class="h2-sm">Founder Desk</h2>
        </div>
        <button class="btn btn-outline btn-sm" id="refresh-founder-btn">Refresh queues</button>
      </div>

      ${dash ? `
        <div class="split-even">
          <div class="card stack-sm">
            <h3 class="tight" style="font-size:18px;font-weight:800">Site controls</h3>
            <p class="muted">Community activity: <strong>${settings.community_open === false ? 'Paused' : 'Open'}</strong></p>
            <div class="row-gap" style="flex-wrap:wrap">
              ${switches.map(([key, label]) => {
                const enabled = Boolean(settings[key]);
                return `<button class="btn btn-sm ${enabled ? 'btn-outline' : 'btn-sun'}" data-founder-switch="${key}" data-next="${enabled ? 'off' : 'on'}">${enabled ? 'Pause' : 'Resume'} ${label}</button>`;
              }).join('')}
            </div>
          </div>
          <div class="card stack-sm">
            <h3 class="tight" style="font-size:18px;font-weight:800">Founding codes</h3>
            ${settings.invitations !== false ? `
              <form id="grant-code-form" class="row-gap" style="align-items:stretch">
                <input class="input" id="grant-code-email" type="email" required maxlength="254" placeholder="Recipient email" style="flex:1;min-width:160px" />
                <button type="submit" class="btn btn-ink btn-sm">Create code</button>
              </form>
            ` : `<p class="muted">New codes are paused.</p>`}
            ${state.lastGrantedCode ? `
              <div class="card card-paper" style="padding:10px;gap:4px">
                <strong style="font-size:12px">One-time code (save now)</strong>
                <code style="font-size:12px;word-break:break-all">${escapeHtml(state.lastGrantedCode.code)}</code>
              </div>
            ` : ''}
            ${Array.isArray(dash.codes) && dash.codes.length ? dash.codes.map(c => `
              <div class="row-between" style="padding-top:6px;border-top:1px solid var(--soft)">
                <span class="muted">${escapeHtml(String(c.id || '').slice(0, 8))}</span>
                <button class="btn-danger-ghost" data-cancel-code="${escapeHtml(c.id)}">Revoke</button>
              </div>
            `).join('') : `<p class="muted">No active codes.</p>`}
          </div>
        </div>
      ` : ''}

      <div class="split-even">
        <div class="stack-sm">
          <h3 class="tight" style="font-size:19px;font-weight:800">Safety &amp; removal queue (${state.founderReports.length})</h3>
          ${state.founderReports.length ? state.founderReports.map(r => `<div class="card">
            <div class="meta-row"><span class="pill ${r.deletion ? 'pill-sun' : 'pill-amber'}">${r.deletion ? 'Deletion' : escapeHtml(r.category || 'Report')}</span><span class="muted">${escapeHtml(new Date(r.created).toLocaleString())}</span></div>
            <strong>${r.handle ? `@${escapeHtml(r.handle)}` : 'Removed account'}</strong>
            <p class="text-sm">${escapeHtml(r.reason)}</p>
            <div class="row-gap" style="margin-top:6px">
              ${!r.deletion ? `<button class="btn btn-sm btn-mint" data-founder-resolve="${escapeHtml(r.id)}">Mark reviewed</button>` : '<span class="muted">Verify removal in admin dashboard</span>'}
            </div>
          </div>`).join('') : `<div class="card"><p class="muted">No open reports or removal requests.</p></div>`}

          <h3 class="tight" style="font-size:19px;font-weight:800;margin-top:8px">Appeals (${state.founderAppeals.length})</h3>
          ${state.founderAppeals.length ? state.founderAppeals.map(x => `<div class="card">
            <strong>@${escapeHtml(x.handle)}</strong>
            <p class="text-sm">${escapeHtml(x.reason)}</p>
            <div class="row-gap">
              <button class="btn btn-sm btn-mint" data-founder-appeal="restore" data-appeal-id="${escapeHtml(x.id)}">Restore</button>
              <button class="btn btn-sm btn-outline" data-founder-appeal="uphold" data-appeal-id="${escapeHtml(x.id)}">Keep suspended</button>
            </div>
          </div>`).join('') : `<div class="card"><p class="muted">No appeals waiting.</p></div>`}

          ${(() => {
            const orgReqs = Array.isArray(state.organizersData?.requests) ? state.organizersData.requests : [];
            return `<h3 class="tight" style="font-size:19px;font-weight:800;margin-top:8px">Organizer requests (${orgReqs.length})</h3>
            ${orgReqs.length ? orgReqs.map(r => `<div class="card">
              <div class="meta-row"><span class="pill pill-soft">${escapeHtml(r.status)}</span><span class="muted">@${escapeHtml(r.handle)}</span></div>
              <strong>${escapeHtml(r.item?.title || r.event_key)}</strong>
              <div class="row-gap" style="margin-top:6px">
                ${r.status === 'pending' ? `<button class="btn btn-sm btn-mint" data-org-op="approve_editor" data-org-id="${escapeHtml(r.id)}" data-org-rev="${Number(r.revision || 1)}">Confirm verification</button>` : ''}
                ${r.status === 'verified' && r.proposal ? `<button class="btn btn-sm btn-sun" data-org-op="publish_edit" data-org-id="${escapeHtml(r.id)}" data-org-rev="${Number(r.revision || 1)}">Approve &amp; publish</button>
                <button class="btn btn-sm btn-outline" data-org-op="reject_edit" data-org-id="${escapeHtml(r.id)}" data-org-rev="${Number(r.revision || 1)}">Reject</button>` : ''}
                <button class="btn-danger-ghost" data-org-op="revoke_editor" data-org-id="${escapeHtml(r.id)}" data-org-rev="${Number(r.revision || 1)}">Revoke</button>
              </div>
            </div>`).join('') : `<div class="card"><p class="muted">No organizer requests.</p></div>`}`;
          })()}
        </div>

        <div class="stack-sm">
          ${dash ? `
            <h3 class="tight" style="font-size:19px;font-weight:800">Member feedback (${Array.isArray(dash.notes) ? dash.notes.length : 0})</h3>
            ${Array.isArray(dash.notes) && dash.notes.length ? dash.notes.map(n => `<div class="card">
              <p class="text-sm">${escapeHtml(n.body)}</p>
              <div class="row-between">
                <span class="muted">${escapeHtml(new Date(n.created).toLocaleString())}</span>
                <button class="btn btn-sm btn-outline" data-feedback-done="${escapeHtml(n.id)}">Mark read</button>
              </div>
            </div>`).join('') : `<div class="card"><p class="muted">No unread member feedback.</p></div>`}
          ` : ''}

          <h3 class="tight" style="font-size:19px;font-weight:800;margin-top:8px">Local submission queue (${state.pendingSubmissions.length})</h3>
          ${state.pendingSubmissions.length ? state.pendingSubmissions.map(sub => `<div class="card">
            <div class="meta-row"><span class="pill pill-amber">Pending review</span><span class="muted">${escapeHtml(sub.date)} ${escapeHtml(sub.time)}</span></div>
            <h4 class="tight" style="font-size:16px;font-weight:800">${escapeHtml(sub.title)}</h4>
            <p class="text-sm">${escapeHtml(sub.place)}, ${escapeHtml(sub.city || city.short)}</p>
            <div class="row-gap" style="margin-top:6px">
              <button class="btn btn-mint btn-sm" data-approve-sub="${escapeHtml(sub.id)}">Approve &amp; publish</button>
              <button class="btn btn-outline btn-sm" data-decline-sub="${escapeHtml(sub.id)}">Decline</button>
            </div>
          </div>`).join('') : `<div class="card"><p class="muted">No pending submissions.</p></div>`}

          <div class="card stack-sm">
            <h4 class="tight" style="font-size:16px;font-weight:800">Live feed health</h4>
            <p class="text-sm">${state.feedLive ? `Connected. ${state.liveEvents.length} live sober events loaded, ${state.filteredByGuardrail} mixed alcohol rows blocked automatically.` : 'Using baseline schedule while offline.'}</p>
            ${state.listingStatus.length ? state.listingStatus.map(s => `
              <div class="row-between" style="padding-top:6px;border-top:1px solid var(--soft);font-size:12px">
                <strong>${escapeHtml(s.source)}</strong>
                <span class="muted">${escapeHtml(s.result || 'unknown')}${s.last_success ? `, ${escapeHtml(String(s.last_success).slice(0, 10))}` : ''}</span>
              </div>
            `).join('') : `<p class="muted">No source status reported.</p>`}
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
        ${subTabs.map(([k, l]) => `<button class="chip ${state.appSub === k ? 'active-ink' : ''}" data-app-sub="${k}" aria-pressed="${state.appSub === k ? 'true' : 'false'}">${l}</button>`).join('')}
      </div>
    </div>
  </div>
  <section class="section" style="padding-top:24px">
    <div class="container">
      ${state.user && state.communityOpen === false ? `
        <div class="card" role="status" style="margin-bottom:16px;background:var(--amber-soft,#FFF5E6);border-color:#F0C987">
          <p class="text-sm"><strong>New messages, connections and shared plans are paused.</strong> You can still report, block, withdraw or use your private calendar.</p>
        </div>
      ` : ''}
      ${body}
    </div>
  </section>`;
}

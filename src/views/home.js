import { APP_STORES, SOCIAL_LINKS } from '../config.js';
import { AV_COLORS } from '../data/seed.js';
import {
  state,
  logoSvg,
  escapeHtml,
  avatarHtml,
  localNowParts,
  formatShortDate,
  catPillClass,
  getCity,
  allEvents,
  filteredSchedule,
  getHeroHighlights
} from '../state.js';

export function renderBanner() {
  if (state.bannerDismissed) return '';
  if (state.device === 'desktop') {
    return `<div class="app-banner">
      <div class="app-banner-inner">
        <span><strong>${APP_STORES.live ? 'SoberOnly is now on iPhone and Android.' : 'SoberOnly for iPhone and Android is coming soon.'}</strong> Save plans, get alerts when friends are free, and carry your meetings anywhere.</span>
        <div class="row-gap">
          <button class="btn btn-sm btn-ink" data-go-download>${APP_STORES.live ? 'Get the app' : 'Join beta'}</button>
          <button class="icon-close" data-dismiss-banner aria-label="Dismiss banner">×</button>
        </div>
      </div>
    </div>`;
  }
  const isIos = state.device === 'ios';
  return `<div class="app-banner mobile">
    <div class="app-banner-inner">
      <div class="app-banner-mobile-left">
        <span class="app-banner-tile">${logoSvg(24, '#FF5A2C', '#FFFFFF')}</span>
        <div style="min-width:0">
          <strong style="display:block;font-size:13px">SoberOnly</strong>
          <span class="muted truncate" style="display:block">${APP_STORES.live ? `Free on ${isIos ? 'App Store' : 'Google Play'}` : `${isIos ? 'iPhone' : 'Android'} app in beta`}</span>
        </div>
      </div>
      <div class="row-gap">
        <button class="btn btn-sm ${APP_STORES.live ? 'btn-sky' : 'btn-ink'}" data-go-download>${APP_STORES.live ? (isIos ? 'Get' : 'Install') : 'Join beta'}</button>
        <button class="icon-close" data-dismiss-banner aria-label="Dismiss banner">×</button>
      </div>
    </div>
  </div>`;
}

export function renderDownloadBlock() {
  if (!APP_STORES.live) {
    const label = state.device === 'ios' ? 'iPhone' : state.device === 'android' ? 'Android' : 'iPhone or Android';
    return `<form id="beta-form" class="row-gap" style="max-width:440px">
      <input class="input" id="beta-email" type="email" required placeholder="you@example.com" style="flex:1;min-width:190px;background:rgba(255,255,255,0.1);border-color:rgba(255,255,255,0.22);color:#fff" />
      <button type="submit" class="btn btn-gold">Notify me (${label})</button>
    </form>`;
  }
  const appleIcon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M16.37 12.6c-.02-2.13 1.74-3.15 1.82-3.2-1-1.45-2.54-1.65-3.08-1.67-1.31-.13-2.56.77-3.22.77-.67 0-1.69-.75-2.78-.73-1.43.02-2.75.83-3.49 2.11-1.49 2.58-.38 6.39 1.07 8.48.71 1.02 1.55 2.17 2.66 2.13 1.07-.04 1.47-.69 2.76-.69 1.29 0 1.65.69 2.78.67 1.15-.02 1.88-1.04 2.58-2.07.81-1.19 1.15-2.34 1.17-2.4-.03-.01-2.24-.86-2.27-3.4zM14.25 6.34c.59-.71.99-1.7.88-2.69-.85.03-1.88.57-2.49 1.28-.55.63-1.03 1.64-.9 2.61.95.07 1.92-.48 2.51-1.2z"/></svg>';
  const playIcon = '<svg width="16" height="16" viewBox="0 0 24 24"><path d="M4 2.5 14 12 4 21.5c-.4-.2-.6-.6-.6-1.1V3.6c0-.5.2-.9.6-1.1z" fill="#2F5BEA"/><path d="M17.3 8.8 14 12l3.3 3.2 3.2-1.8c.9-.5.9-1.8 0-2.3z" fill="#FFC93C"/><path d="M4 2.5c.3-.2.8-.2 1.2 0l12.1 6.3L14 12z" fill="#1E7A55"/><path d="M4 21.5 14 12l3.3 3.2-12.1 6.3c-.4.2-.9.2-1.2 0z" fill="#FF5A2C"/></svg>';
  const iosBtn = `<a href="${escapeHtml(APP_STORES.iosUrl)}" class="store-badge">${appleIcon}<span><small>Download on the</small><strong>App Store</strong></span></a>`;
  const androidBtn = `<a href="${escapeHtml(APP_STORES.androidUrl)}" class="store-badge">${playIcon}<span><small>Get it on</small><strong>Google Play</strong></span></a>`;
  if (state.device === 'ios') return iosBtn;
  if (state.device === 'android') return androidBtn;
  const pattern = '1111111100000110111011011101001010110110111010001111101011011000001111111';
  const qrCells = Array.from({ length: 49 }, (_, i) => `<span style="background:${pattern[i % pattern.length] === '1' ? '#121318' : '#fff'}"></span>`).join('');
  return `<div class="row-gap"><div class="qr-box">${qrCells}</div><div class="stack-sm">${iosBtn}${androidBtn}</div></div>`;
}

export function renderHome() {
  const city = getCity();
  const now = localNowParts(city.timeZone);
  const heroItems = getHeroHighlights(city);
  const scheduleAll = filteredSchedule();
  const previewItems = scheduleAll.filter(x => x.type === 'event').slice(0, 3);
  if (previewItems.length < 3) {
    for (const item of scheduleAll) {
      if (previewItems.length >= 3) break;
      if (!previewItems.some(p => p.id === item.id)) previewItems.push(item);
    }
  }
  const liveCountLabel = city.slug === 'omaha-ne' ? `${state.meetings.length + allEvents().length}` : `${city.plans}`;
  const arrowRight = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';

  return `
  <section class="hero">
    <div class="container hero-grid">
      <div>
        <p class="eyebrow eyebrow-sun">Strictly sober social network <span style="color:var(--line-2)">/</span> <span style="color:var(--sky)">${state.citiesData.liveHubs.length} cities and growing</span></p>
        <h1>Find your people.<br /><span>Live your life.</span></h1>
        <p class="hero-sub">See what is happening sober in <strong>${escapeHtml(city.short)}</strong> tonight, find someone to go with, and turn one good plan into a real crew of friends.</p>
        <div class="hero-actions">
          <button class="btn btn-sun btn-lg" data-view="explore">Explore Tonight ${arrowRight}</button>
          <button class="btn btn-outline btn-lg" data-open-modal="lfc">Looking for company</button>
        </div>
        <div class="hero-stats">
          <span class="row-gap">
            <span class="avatar-stack">${['M', 'J', 'D', 'T'].map((l, i) => avatarHtml(l, AV_COLORS[i], 22, '#F7F5F0')).join('')}</span>
            <span>${city.freeTonight} free tonight</span>
          </span>
          <span>${liveCountLabel} sober listings</span>
          <span>100% alcohol free</span>
        </div>
      </div>

      <div class="hero-card">
        <div class="hero-photo-wrap">
          <img class="hero-photo" src="./images/venue.jpg" alt="Warm brick loft prepared for a sober dance night with vinyl decks and sparkling water garnishes" />
          <div class="hero-photo-scrim"></div>
          <div class="hero-photo-meta">
            <div>
              <p class="eyebrow eyebrow-gold">Tonight in ${escapeHtml(city.short)}</p>
              <p class="tight" style="font-size:20px;font-weight:800;margin-top:2px">${formatShortDate(now.isoDate)}</p>
            </div>
            <span class="pill pill-glass">${escapeHtml(now.label)}</span>
          </div>
        </div>
        <div>
          ${heroItems.map(item => `
            <button class="hero-board-row" data-view="explore">
              <div style="min-width:0">
                <div class="row-gap">
                  <span class="pill ${catPillClass(item.cat)}">${escapeHtml(item.tag)}</span>
                  <span class="muted">${escapeHtml(item.when)}</span>
                </div>
                <p style="font-size:14px;font-weight:800;margin-top:4px" class="truncate">${escapeHtml(item.title)}</p>
              </div>
              <div style="text-align:right;flex-shrink:0">
                <p style="font-size:12px;font-weight:700;color:var(--mint)">${item.going} going</p>
                <p style="font-size:12px;font-weight:600;color:var(--sky)">${item.lfc} looking</p>
              </div>
            </button>
          `).join('')}
        </div>
      </div>
    </div>
  </section>

  <section class="section-compact section-white">
    <div class="container">
      <div class="section-head-inline">
        <div>
          <p class="eyebrow eyebrow-sky">Looking for company</p>
          <h2 class="h2-sm">Nobody has to go alone.</h2>
        </div>
        <button class="btn btn-ghost btn-sm" style="color:var(--sky);font-weight:700" data-view="social" data-sub="company">See all ${arrowRight}</button>
      </div>
      <div class="h-strip">
        ${state.lfc.slice(0, 3).map(p => {
          const joined = state.joinedLfc.has(p.id);
          const count = p.joined + (joined ? 1 : 0);
          const full = count >= p.size - 1 && !joined;
          return `<article class="card card-paper lift" style="padding:16px;gap:8px">
            <div class="row-gap">
              ${avatarHtml(p.name[0], p.c, 34, '#F7F5F0')}
              <div style="min-width:0">
                <p style="font-size:14px;font-weight:800" class="truncate">${escapeHtml(p.name)}</p>
                <p class="muted truncate">${escapeHtml(p.badge)}</p>
              </div>
            </div>
            <div>
              <p style="font-size:12px;font-weight:800;color:var(--sky)" class="truncate">${escapeHtml(p.ev)}</p>
              <p class="muted truncate">${escapeHtml(p.when)}</p>
            </div>
            <p class="text-sm" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${escapeHtml(p.note)}</p>
            <div class="meta-row" style="margin-top:auto;padding-top:10px;border-top:1px solid var(--line)">
              <span style="font-weight:700;color:var(--ink-2)">${count + 1} of ${p.size} going</span>
              <button class="btn btn-sm ${joined ? 'btn-ink' : full ? 'btn-soft' : 'btn-sky'}" data-join-lfc="${escapeHtml(p.id)}" ${full ? 'disabled' : ''}>${joined ? 'You are in' : full ? 'Full' : `Join ${escapeHtml(p.name)}`}</button>
            </div>
          </article>`;
        }).join('')}
      </div>
    </div>
  </section>

  <section class="section-compact">
    <div class="container">
      <div class="section-head-inline">
        <div>
          <p class="eyebrow eyebrow-sun">Coming up in ${escapeHtml(city.short)}</p>
          <h2 class="h2-sm">Sober plans &amp; meetings.</h2>
        </div>
        <button class="btn btn-ghost btn-sm" style="color:var(--sun);font-weight:700" data-view="explore">See all ${liveCountLabel}+ ${arrowRight}</button>
      </div>
      <div class="h-strip">
        ${previewItems.map(item => {
          const saved = state.savedIds.has(item.id);
          const barColor = item.cat === 'AA' || item.cat === 'NA' ? 'var(--sky)' : item.cat === 'activity' ? 'var(--mint)' : 'var(--sun)';
          return `<article class="card card-flush lift">
            ${item.img ? `<img class="card-media" style="height:132px" src="${item.img}" alt="${escapeHtml(item.title)}" />` : `<div class="card-bar" style="background:${barColor}"></div>`}
            <div class="card-body" style="padding:14px;gap:6px">
              <div class="meta-row">
                <span class="pill ${catPillClass(item.cat)}">${escapeHtml(item.tag)}</span>
                <span class="muted">${escapeHtml(item.when)}</span>
              </div>
              <h3 class="tight truncate" style="font-size:16px;font-weight:800">${escapeHtml(item.title)}</h3>
              <p class="text-sm truncate">${escapeHtml([item.place, item.city].filter(Boolean).join(', '))}</p>
              <div class="card-actions" style="grid-template-columns:1fr 1fr;padding-top:10px">
                <button class="action-btn ${saved ? 'saved' : ''}" data-save-item="${escapeHtml(item.id)}">${saved ? 'Saved' : 'Save'}</button>
                <button class="action-btn sky" data-lfc-for="${escapeHtml(item.title)}">Find company</button>
              </div>
            </div>
          </article>`;
        }).join('')}
      </div>
      <div style="margin-top:14px">
        <button class="btn btn-outline btn-sm" data-view="explore">Browse all ${liveCountLabel}+ plans &amp; meetings ${arrowRight}</button>
      </div>
    </div>
  </section>

  <section id="download" class="section-compact section-white">
    <div class="container split-even" style="align-items:stretch">
      <div class="card" style="background:var(--ink);color:#fff;border-color:var(--ink);padding:22px;gap:14px">
        <div>
          <p class="eyebrow eyebrow-gold">SoberOnly mobile apps</p>
          <h2 class="h2-sm" style="color:#fff">Plans in your pocket.</h2>
          <p style="font-size:13px;color:#C9CAD1;margin-top:4px">Push alerts, home screen widgets, passkeys, and offline saved meetings for iPhone and Android.</p>
        </div>
        ${renderDownloadBlock()}
      </div>
      <div class="card" style="padding:22px;gap:14px">
        <div>
          <p class="eyebrow eyebrow-sun">Want more?</p>
          <h2 class="h2-sm">Explore everything SoberOnly offers.</h2>
          <p class="text-sm" style="margin-top:4px">Jump straight to community tools, crews, milestones, and city expansion without endless scrolling.</p>
        </div>
        <div class="quick-pills">
          <button class="quick-pill" data-view="app" data-sub="contribute"><span>Submit an event</span>${arrowRight}</button>
          <button class="quick-pill" data-view="app" data-sub="contribute" data-scroll="digest-section"><span>Weekly digest</span>${arrowRight}</button>
          <button class="quick-pill" data-view="cities"><span>Vote for your city</span>${arrowRight}</button>
          <a class="quick-pill" href="${SOCIAL_LINKS.facebook}" target="_blank" rel="noopener noreferrer"><span>Facebook community</span>${arrowRight}</a>
        </div>
      </div>
    </div>
  </section>`;
}

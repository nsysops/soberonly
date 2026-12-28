import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  RULES_VERSION,
  APP_STORES,
  buildFilteredSchedule,
  isStrictlySoberEvent,
  getCalendarSyncSummary,
  resolveCityContext,
} from '../../../packages/core/src/index.js';
import {
  createInitialRecoveryState,
  applyAuthEventToRecovery,
  applyExpiredLinkError,
  parseCallbackErrorFromUrl,
  executePasswordRecoverySubmit,
} from '../src/lib/authRecovery.ts';

const require = createRequire(import.meta.url);
const {
  DEFAULT_ICONS,
  applyDiscreetIconsToInfoPlist,
  applyDiscreetIconsToAndroidManifest,
  resolveXcodeIconResourcePath,
} = require('../plugins/withDiscreetAppIcons.js');

test('@soberonly/core exports match Launch v1.0 contracts', () => {
  assert.equal(RULES_VERSION, '2026-12-26');
  assert.equal(APP_STORES.live, false);
  assert.equal(isStrictlySoberEvent({ title: 'Downtown Happy Hour', place: 'Main St Bar' }), false);
  assert.equal(isStrictlySoberEvent({ title: 'Morning Coffee Walk', place: 'Heartland Park', kind: 'City' }), true);

  const omaha = resolveCityContext({ name: 'Omaha', state: 'NE', confirmed: true });
  assert.equal(omaha.status, 'live');
  const denver = resolveCityContext({ name: 'Denver', state: 'CO', confirmed: true });
  assert.equal(denver.status, 'coming');

  const outings = buildFilteredSchedule({
    events: [
      { id: 'ev1', title: 'Sober Coffee Social', kind: 'Social', social: 'Sober social', date: '2026-12-28', time: '18:00', city: 'Omaha' },
    ],
    meetings: [
      { id: 'm1', kind: 'AA', day: 1, time: '19:00', title: 'Monday Night Group', city: 'Omaha' },
    ],
    period: 'upcoming',
    category: 'outings',
    now: { weekday: 'Monday', dayIdx: 1, isoDate: '2026-12-28', hhmm: '10:00', label: '10:00 AM' },
  });
  assert.equal(outings.length, 1);
  assert.equal(outings[0].id, 'ev1');

  const pendingSummary = getCalendarSyncSummary({ isSignedIn: true, loaded: true, pendingCount: 2 });
  assert.equal(pendingSummary.status, 'pending');
  assert.equal(pendingSummary.canRetry, true);
});

test('authRecovery enforces cold recovery, URL-only rejection, mismatch fail-closed, mid-flight sign-out, account switch, and replay prevention', async () => {
  // 1. URL error hint offers retry without targeting existing session
  assert.equal(parseCallbackErrorFromUrl('soberonly://auth-callback#error=access_denied&error_code=otp_expired'), true);
  assert.equal(parseCallbackErrorFromUrl('soberonly://auth-callback#type=recovery'), false);

  const expired = applyExpiredLinkError(createInitialRecoveryState());
  assert.equal(expired.modalOpen, true);
  assert.equal(expired.mode, 'reset');
  assert.equal(expired.recoveryUserId, null);

  // 2. Cold recovery opens editor for linked account
  let state = createInitialRecoveryState();
  let activeUid = null;
  let updates = 0;

  const r1 = applyAuthEventToRecovery(state, 'PASSWORD_RECOVERY', { id: 'user-1', email: 'one@example.invalid' });
  state = r1.nextState;
  activeUid = 'user-1';
  assert.equal(state.mode, 'newpass');
  assert.equal(state.recoveryEmail, 'one@example.invalid');

  // 3. Session mismatch fails closed
  const mismatch = await executePasswordRecoverySubmit({
    password: 'new-strong-password',
    expectedToken: state.recoveryToken,
    getState: () => state,
    getActiveUserId: () => activeUid,
    setState: (next) => { state = next; },
    auth: {
      getUser: async () => ({ data: { user: { id: 'user-2', email: 'two@example.invalid' } } }),
      updateUser: async () => { updates += 1; return { data: {} }; },
    },
  });
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.reason, 'mismatch');
  assert.equal(updates, 0);
  assert.equal(state.mode, 'reset');

  // 4. Sign-out during getUser cancels update
  const r2 = applyAuthEventToRecovery(state, 'PASSWORD_RECOVERY', { id: 'user-1', email: 'one@example.invalid' });
  state = r2.nextState;
  activeUid = 'user-1';
  const signOutCancel = await executePasswordRecoverySubmit({
    password: 'new-strong-password',
    expectedToken: state.recoveryToken,
    getState: () => state,
    getActiveUserId: () => activeUid,
    setState: (next) => { state = next; },
    auth: {
      getUser: async () => {
        const out = applyAuthEventToRecovery(state, 'SIGNED_OUT', null);
        state = out.nextState;
        activeUid = null;
        return { data: { user: { id: 'user-1' } } };
      },
      updateUser: async () => { updates += 1; return { data: {} }; },
    },
  });
  assert.equal(signOutCancel.ok, false);
  assert.equal(signOutCancel.reason, 'stale');
  assert.equal(updates, 0);

  // 5. Account switch rejects stale submit token
  const r3 = applyAuthEventToRecovery(createInitialRecoveryState(), 'PASSWORD_RECOVERY', { id: 'user-1', email: 'one@example.invalid' });
  state = r3.nextState;
  activeUid = 'user-1';
  const staleToken = state.recoveryToken;
  const r4 = applyAuthEventToRecovery(state, 'PASSWORD_RECOVERY', { id: 'user-2', email: 'two@example.invalid' });
  state = r4.nextState;
  activeUid = 'user-2';
  const switchedReject = await executePasswordRecoverySubmit({
    password: 'new-strong-password',
    expectedToken: staleToken,
    getState: () => state,
    getActiveUserId: () => activeUid,
    setState: (next) => { state = next; },
    auth: {
      getUser: async () => ({ data: { user: { id: 'user-2' } } }),
      updateUser: async () => { updates += 1; return { data: {} }; },
    },
  });
  assert.equal(switchedReject.ok, false);
  assert.equal(switchedReject.reason, 'inactive');
  assert.equal(updates, 0);

  // 6. Successful update closes editor and cannot be replayed
  const goodToken = state.recoveryToken;
  const okRes = await executePasswordRecoverySubmit({
    password: 'new-strong-password',
    expectedToken: goodToken,
    getState: () => state,
    getActiveUserId: () => activeUid,
    setState: (next) => { state = next; },
    auth: {
      getUser: async () => ({ data: { user: { id: 'user-2' } } }),
      updateUser: async () => { updates += 1; return { data: { user: { id: 'user-2' } } }; },
    },
  });
  assert.equal(okRes.ok, true);
  assert.equal(updates, 1);
  assert.equal(state.modalOpen, false);

  const replayRes = await executePasswordRecoverySubmit({
    password: 'new-strong-password',
    expectedToken: goodToken,
    getState: () => state,
    getActiveUserId: () => activeUid,
    setState: (next) => { state = next; },
    auth: {
      getUser: async () => ({ data: { user: { id: 'user-2' } } }),
      updateUser: async () => { updates += 1; return { data: {} }; },
    },
  });
  assert.equal(replayRes.ok, false);
  assert.equal(updates, 1);
});

test('withDiscreetAppIcons configures iOS alternate icons and Android activity aliases', () => {
  const plist = applyDiscreetIconsToInfoPlist({}, DEFAULT_ICONS);
  const alt = plist.CFBundleIcons.CFBundleAlternateIcons;
  assert.ok(alt.QuietPath);
  assert.ok(alt.CalendarMark);
  assert.ok(alt.WarmHorizon);
  assert.equal(alt.ClassicSun, undefined);
  assert.ok(plist['CFBundleIcons~ipad'].CFBundleAlternateIcons.QuietPath);

  const manifest = applyDiscreetIconsToAndroidManifest(
    {
      manifest: {
        application: [
          {
            activity: [
              {
                $: { 'android:name': '.MainActivity', 'android:exported': 'true' },
                'intent-filter': [
                  {
                    action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
                    category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
                  },
                ],
              },
            ],
          },
        ],
      },
    },
    DEFAULT_ICONS
  );
  const aliases = manifest.manifest.application[0]['activity-alias'];
  assert.equal(aliases.length, 4);
  const classic = aliases.find((a) => a.$['android:name'] === '.MainActivityClassicSun');
  const quiet = aliases.find((a) => a.$['android:name'] === '.MainActivityQuietPath');
  assert.equal(classic.$['android:enabled'], 'true');
  assert.equal(quiet.$['android:enabled'], 'false');

  assert.equal(
    resolveXcodeIconResourcePath('SoberOnly', 'QuietPath', '@3x', true),
    'AlternateIcons/QuietPath@3x.png'
  );
  assert.equal(
    resolveXcodeIconResourcePath('SoberOnly', 'QuietPath', '@3x', false),
    'SoberOnly/AlternateIcons/QuietPath@3x.png'
  );
});

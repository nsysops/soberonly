import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalendarEntryPayload,
  hydrateCalendarRows,
  queuePendingOp,
  removePendingOp,
  getCalendarSyncSummary
} from '../src/calendar-sync.js';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const ENTRY_ID = '22222222-2222-4222-8222-222222222222';
const ENTRY_ID_2 = '33333333-3333-4333-8333-333333333333';
const ENTRY_ID_3 = '44444444-4444-4444-8444-444444444444';
const ENTRY_ID_4 = '55555555-5555-4555-8555-555555555555';

test('buildCalendarEntryPayload strictly matches live schema and never emits address', () => {
  const { payload: planPayload, error: planErr } = buildCalendarEntryPayload(
    USER_ID,
    { id: ENTRY_ID, title: 'QA calendar check', date: '2026-12-28', time: '14:25', place: 'Downtown Cafe', address: '123 Main St' },
    'plan',
    'America/Chicago'
  );
  assert.equal(planErr, null);
  assert.equal('address' in planPayload, false);
  assert.equal(planPayload.entry_id, ENTRY_ID);
  assert.equal(planPayload.category, 'plan');
  assert.equal(planPayload.reference_id, null);
  assert.equal(planPayload.local_day, '2026-12-28');
  assert.equal(planPayload.local_time, '14:25');
  assert.equal(planPayload.zone, 'America/Chicago');

  const { payload: datePayload, error: dateErr } = buildCalendarEntryPayload(
    USER_ID,
    { id: 'ev-opl-friends-strangers-20261228', title: 'Friends & Strangers Book Club', date: '2026-12-28', time: '18:30', place: 'Library', address: '215 S 15th St' },
    'date',
    'America/Chicago'
  );
  assert.equal(dateErr, null);
  assert.equal('address' in datePayload, false);
  assert.equal(datePayload.reference_id, 'ev-opl-friends-strangers-20261228');
  assert.equal(datePayload.category, 'date');
  assert.equal(datePayload.local_day, '2026-12-28');
  assert.equal(datePayload.local_time, '18:30');

  const { payload: hgPayload, error: hgErr } = buildCalendarEntryPayload(
    USER_ID,
    { title: 'Saturday Candlelight, Alano Club' },
    'home_group',
    'America/Chicago'
  );
  assert.equal(hgErr, null);
  assert.equal('address' in hgPayload, false);
  assert.equal(hgPayload.category, 'home_group');
  assert.equal(hgPayload.local_day, null);
  assert.equal(hgPayload.local_time, null);
  assert.equal(hgPayload.reference_id, 'Saturday Candlelight, Alano Club');

  const { error: badPlanErr } = buildCalendarEntryPayload(USER_ID, { title: '', date: '2026-12-28', time: '14:25' }, 'plan');
  assert.ok(badPlanErr);
  const { error: badDateErr } = buildCalendarEntryPayload(USER_ID, { id: 'abc', date: '' }, 'date');
  assert.ok(badDateErr);
});

test('hydrateCalendarRows rebuilds plan, date, weekly, and home_group entries cleanly', () => {
  const rows = [
    { entry_id: ENTRY_ID, category: 'plan', reference_id: null, local_day: '2026-12-28', local_time: '14:25:00', zone: 'America/Chicago', title: 'QA calendar check', place: 'Cafe' },
    { entry_id: ENTRY_ID_2, category: 'date', reference_id: 'ev-book-club', local_day: '2026-12-28', local_time: '18:30:00', zone: 'America/Chicago', title: 'Friends & Strangers Book Club', place: 'Library' },
    { entry_id: ENTRY_ID_3, category: 'weekly', reference_id: 'm-mon-noon', local_day: '2026-12-28', local_time: '12:00:00', zone: 'America/Chicago', title: 'Monday Noon', place: 'The 500 Club' },
    { entry_id: ENTRY_ID_4, category: 'home_group', reference_id: 'Alano Club', local_day: null, local_time: null, zone: 'America/Chicago', title: 'Alano Club', saved_at: '2026-12-27T18:00:00Z' }
  ];

  const hydrated = hydrateCalendarRows(rows);
  assert.equal(hydrated.personalPlans.length, 1);
  assert.equal(hydrated.personalPlans[0].id, ENTRY_ID);
  assert.equal(hydrated.personalPlans[0].time, '14:25');
  assert.equal(hydrated.personalPlans[0].synced, true);
  assert.equal(hydrated.savedIds.has('ev-book-club'), true);
  assert.equal(hydrated.savedIds.has('m-mon-noon'), true);
  assert.equal(hydrated.weeklyIds.has('m-mon-noon'), true);
  assert.equal(hydrated.savedMap.get('ev-book-club').entryId, ENTRY_ID_2);
  assert.equal(hydrated.weeklyMap.get('m-mon-noon').entryId, ENTRY_ID_3);
  assert.equal(hydrated.homeGroup, 'Alano Club');
  assert.equal(hydrated.homeGroupEntryId, ENTRY_ID_4);
});

test('queuePendingOp deduplicates retries and drops unsynced add on delete', () => {
  let queue = [];
  queue = queuePendingOp(queue, { opKey: 'plan:p1', type: 'plan_add', item: { id: 'p1', title: 'Coffee' } });
  queue = queuePendingOp(queue, { opKey: 'plan:p1', type: 'plan_add', item: { id: 'p1', title: 'Coffee Updated' } });
  assert.equal(queue.length, 1);
  assert.equal(queue[0].item.title, 'Coffee Updated');

  queue = queuePendingOp(queue, { opKey: 'plan:p1', type: 'plan_delete', entryId: null });
  assert.equal(queue.length, 0);

  queue = queuePendingOp(queue, { opKey: 'date:ev1', type: 'date_add', item: { id: 'ev1' } });
  queue = removePendingOp(queue, 'date:ev1');
  assert.equal(queue.length, 0);
});

test('getCalendarSyncSummary never reports Synced when pending, errored, unloaded, or guest', () => {
  assert.equal(getCalendarSyncSummary({ isSignedIn: false }).status, 'guest');
  assert.equal(getCalendarSyncSummary({ isSignedIn: true, loaded: false }).status, 'loading');
  assert.equal(getCalendarSyncSummary({ isSignedIn: true, loaded: true, pendingCount: 2 }).status, 'pending');
  assert.equal(getCalendarSyncSummary({ isSignedIn: true, loaded: true, loadError: 'Offline' }).status, 'error');
  assert.equal(getCalendarSyncSummary({ isSignedIn: true, loaded: true, syncError: '400 Bad Request' }).status, 'error');
  const ok = getCalendarSyncSummary({ isSignedIn: true, loaded: true, pendingCount: 0, loadError: '', syncError: '' });
  assert.equal(ok.status, 'synced');
  assert.equal(ok.canRetry, false);
});

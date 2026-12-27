import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateGuardrails, shouldPreserveExisting, isExpiredEvent } from './guardrails.mjs';
import { normalizeAndFilterEvents } from './connectors/sober-events.mjs';

test('auto-approves AA and NA meetings', async () => {
  const aa = await evaluateGuardrails({ kind: 'AA', city_slug: 'omaha-ne', title: 'Saturday Candlelight', day_of_week: 6, start_time: '21:30' });
  const na = await evaluateGuardrails({ kind: 'NA', city_slug: 'omaha-ne', title: 'Sunday Serenity', day_of_week: 0, start_time: '19:00' });
  assert.equal(aa.status, 'approved');
  assert.equal(na.status, 'approved');
});

test('auto-approves explicitly sober / zero-proof events', async () => {
  const ev = await evaluateGuardrails({
    kind: 'Social',
    city_slug: 'omaha-ne',
    title: 'NYE Soul Orbit',
    place: 'The Church Arthouse',
    notes: 'Alcohol-free nightlife and sober dance celebration.'
  });
  assert.equal(ev.status, 'approved');
});

test('rejects mixed-alcohol and brewery/bar events cleanly', async () => {
  const mixed = await evaluateGuardrails({
    kind: 'Social',
    title: 'Dry January Social',
    notes: 'Try nonalcoholic drinks. Some venues may serve alcohol.'
  });
  const brewery = await evaluateGuardrails({
    kind: 'Social',
    title: 'Trivia Night',
    place: 'Downtown Taproom & Brewery',
    notes: 'Weekly craft beer specials.'
  });
  const pubCrawl = await evaluateGuardrails({
    kind: 'Social',
    title: 'New Year Pub Crawl',
    notes: 'Stop at 5 bars.'
  });
  assert.equal(mixed.status, 'rejected');
  assert.equal(brewery.status, 'rejected');
  assert.equal(pubCrawl.status, 'rejected');
});

test('routes ambiguous public events to Founder Desk pending_review when no AI key is present', async () => {
  const res = await evaluateGuardrails({
    kind: 'Social',
    title: 'Winter Art Walk',
    place: 'Benson Gallery',
    notes: 'Free community gallery evening.'
  });
  assert.equal(res.status, 'pending_review');
});

test('preserves organizer-verified rows from automated overwrite', () => {
  assert.equal(shouldPreserveExisting({ organizer_verified: true }), true);
  assert.equal(shouldPreserveExisting({ organizer_locked: true }), true);
  assert.equal(shouldPreserveExisting({ organizer_verified: false, organizer_locked: false }), false);
});

test('filters expired dates and sorts candidates cleanly', async () => {
  const out = await normalizeAndFilterEvents([
    { title: 'Old Sober Meetup', date: '2025-01-01', note: 'Sober coffee' },
    { title: 'Future Sober Coffee', date: '2027-02-01', note: 'Zero-proof coffee hang' },
    { title: 'Wine & Paint Night', date: '2027-02-01', note: 'Sip and paint wine night' },
    { title: 'Library Book Swap', date: '2027-02-01', note: 'Swap paperback books' }
  ], { citySlug: 'omaha-ne' });
  assert.equal(out.approved.length, 1);
  assert.equal(out.rejected.length, 1);
  assert.equal(out.review.length, 1);
  assert.equal(isExpiredEvent({ event_date: '2025-01-01' }, '2026-12-26'), true);
});

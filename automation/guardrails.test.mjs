import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateGuardrails, shouldPreserveExisting, isExpiredEvent } from './guardrails.mjs';
import { normalizeAndFilterEvents } from './connectors/sober-events.mjs';
import { parseIcsEvents } from './connectors/ics-feed.mjs';
import { parseRssFeed, extractJsonLdEvents } from './connectors/rss-jsonld.mjs';
import { normalizePhoenixPayload } from './connectors/phoenix-feed.mjs';
import { normalizeWpTribeEvents } from './connectors/wp-tribe.mjs';
import { evaluateClientGuardrail } from '../src/guardrails-client.js';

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
  assert.equal(ev.tier, 'sober_social');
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

test('rejects subtle alcohol terms and zero-proof menus inside mixed bars', async () => {
  const subtleCases = [
    { title: 'Board Games at Irish Pub', notes: 'Come hang out.' },
    { title: 'Friday Tavern Trivia', notes: 'Open to adults.' },
    { title: 'Jazz Night', notes: 'Full bar inside the room.' },
    { title: 'Fundraiser Mixer', notes: 'Includes 1 drink ticket at entry.' },
    { title: 'Bourbon Heritage Talk', notes: 'Guided tasting session.' },
    { title: 'New Year Toast', notes: 'Complimentary prosecco at midnight.' },
    { title: 'Patio Yoga', notes: 'Hard seltzer social after class.' },
    { title: 'Sunset Patio', notes: 'Wine flight specials.' },
    { title: 'Zero-Proof Mocktail Menu', place: 'Old Market Taproom', notes: 'Sober friendly mocktails at our bar and grill.' }
  ];
  for (const item of subtleCases) {
    const res = await evaluateGuardrails(item);
    assert.equal(res.status, 'rejected', `Expected rejection for: ${item.title}`);
    assert.equal(evaluateClientGuardrail(item).allowed, false, `Expected client block for: ${item.title}`);
  }
});

test('auto-approves trusted dry civic institutions as city_activity', async () => {
  const res = await normalizeAndFilterEvents([
    {
      title: 'Winter Board Game Night',
      date: '2027-02-01',
      time: '18:00',
      place: 'Omaha Public Library',
      url: 'https://omaha.bibliocommons.com/events/rss/all',
      note: 'Free tabletop games for adults.'
    }
  ], { citySlug: 'omaha-ne' });
  assert.equal(res.approved.length, 1);
  assert.equal(res.approved[0].kind, 'City');
  assert.equal(res.approved[0].social, '');
  assert.equal(res.approved[0].source_tier, 'city_activity');
});

test('ambiguity override routes museum galas/fundraisers at trusted dry domains to pending_review', async () => {
  const res = await evaluateGuardrails({
    kind: 'City',
    title: 'After Hours Museum Gala',
    place: 'Joslyn Art Museum',
    url: 'https://joslyn.org/calendar/',
    notes: 'Annual fundraiser with beverages for purchase.'
  });
  assert.equal(res.status, 'pending_review');
});

test('auto-approves Tier 1 sober organizer (The Phoenix) as sober_social', async () => {
  const raw = normalizePhoenixPayload([
    {
      title: 'Morning Climbing Session',
      date: '2027-02-10',
      time: '09:00',
      venue: 'The Phoenix Omaha',
      url: 'https://thephoenix.org/find-a-class/in-person/'
    }
  ]);
  const res = await normalizeAndFilterEvents(raw, { citySlug: 'omaha-ne' });
  assert.equal(res.approved.length, 1);
  assert.equal(res.approved[0].social, 'Sober social');
  assert.equal(res.approved[0].source_tier, 'sober_social');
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

test('parses RFC 5545 .ics feeds including folded lines, TZID UTC conversion, and all-day events', () => {
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    'UID:evt-1@omaha.example',
    'SUMMARY:Winter Trail Walk ',
    ' and Coffee',
    'DTSTART;TZID=America/Chicago:20270115T150000Z',
    'DTEND;TZID=America/Chicago:20270115T163000Z',
    'LOCATION:Fontenelle Forest\\, 1111 Bellevue Blvd N',
    'DESCRIPTION:Guided winter walk\\nFree entry',
    'URL:https://fontenelleforest.org/events/',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:evt-2@omaha.example',
    'SUMMARY:Community Park Day',
    'DTSTART;VALUE=DATE:20270220',
    'LOCATION:The RiverFront',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const parsed = parseIcsEvents(ics);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].title, 'Winter Trail Walk and Coffee');
  assert.equal(parsed[0].date, '2027-01-15');
  assert.equal(parsed[0].time, '09:00');
  assert.equal(parsed[0].place, 'Fontenelle Forest');
  assert.equal(parsed[0].address, '1111 Bellevue Blvd N');
  assert.equal(parsed[1].date, '2027-02-20');
  assert.equal(parsed[1].time, '');
});

test('parses RSS event items and Schema.org JSON-LD Event blocks', () => {
  const rss = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0" xmlns:ev="http://purl.org/rss/1.0/modules/event/">
    <channel>
      <item>
        <title><![CDATA[Adult Chess Club]]></title>
        <link>https://omaha.bibliocommons.com/events/123</link>
        <description><![CDATA[<p>Friendly chess games.</p>]]></description>
        <ev:startdate>2027-01-18T17:30:00</ev:startdate>
        <ev:location>Omaha Public Library</ev:location>
      </item>
    </channel>
  </rss>`;
  const rssItems = parseRssFeed(rss);
  assert.equal(rssItems.length, 1);
  assert.equal(rssItems[0].title, 'Adult Chess Club');
  assert.equal(rssItems[0].date, '2027-01-18');
  assert.equal(rssItems[0].time, '17:30');
  assert.equal(rssItems[0].place, 'Omaha Public Library');

  const html = `<html><head><script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [{
      '@type': 'Event',
      name: 'Guided Bird Walk',
      startDate: '2027-01-22T08:30:00',
      endDate: '2027-01-22T10:00:00',
      location: {
        '@type': 'Place',
        name: 'Fontenelle Forest',
        address: { streetAddress: '1111 Bellevue Blvd N', addressLocality: 'Bellevue', addressRegion: 'NE' }
      },
      description: 'Binoculars provided.',
      url: 'https://fontenelleforest.org/events/bird-walk/'
    }]
  })}</script></head></html>`;
  const ldItems = extractJsonLdEvents(html);
  assert.equal(ldItems.length, 1);
  assert.equal(ldItems[0].title, 'Guided Bird Walk');
  assert.equal(ldItems[0].date, '2027-01-22');
  assert.equal(ldItems[0].time, '08:30');
  assert.equal(ldItems[0].city, 'Bellevue');
  assert.equal(ldItems[0].place, 'Fontenelle Forest');
});

test('normalizes WordPress Tribe Events API payloads and filters closures, kids camps, and >30d events', () => {
  const refNow = new Date('2026-12-28T12:00:00Z');
  const payload = {
    events: [
      {
        title: 'Omaha Alcathon',
        start_date: '2026-12-31 12:00:00',
        end_date: '2027-01-01 18:00:00',
        url: 'https://www.omahaaa.org/event/alcathon-2026-2027/',
        venue: { venue: 'Westside Community Center', address: '3534 S 108th St', city: 'Omaha' }
      },
      {
        title: 'NATURE CENTER CLOSED',
        start_date: '2027-01-01 00:00:00',
        url: 'https://fontenelleforest.org/event/nature-center-closed/'
      },
      {
        title: 'Winter Break Camp',
        start_date: '2026-12-29 08:30:00',
        url: 'https://fontenelleforest.org/event/winter-break-camp/'
      },
      {
        title: 'Far Future Walk',
        start_date: '2027-03-15 10:00:00',
        url: 'https://fontenelleforest.org/event/far-future/'
      },
      {
        title: 'Virtual Check-in',
        start_date: '2026-12-29 19:00:00',
        url: 'https://www.omahaaa.org/event/virtual/',
        venue: { venue: '\uD83D\uDEDF Virtual' }
      }
    ]
  };
  const out = normalizeWpTribeEvents(payload, { defaultKind: 'Recovery', adultOnly: true, maxDaysAhead: 30, refNow });
  assert.equal(out.length, 2);
  assert.equal(out[0].title, 'Omaha Alcathon');
  assert.equal(out[0].date, '2026-12-31');
  assert.equal(out[0].time, '12:00');
  assert.equal(out[0].kind, 'Recovery');
  assert.equal(out[1].place, 'Virtual');
});

test('filters BiblioCommons RSS by local time, cancelled status, branch location, and adult 30-day window', () => {
  const refNow = new Date('2026-12-28T12:00:00Z');
  const xml = `<?xml version="1.0" encoding="UTF-8" ?>
  <rss xmlns:bc="http://bibliocommons.com/rss/1.0/modules/event/">
    <channel>
      <item>
        <title>Writing Club</title>
        <link>https://omaha.bibliocommons.com/events/1</link>
        <description><![CDATA[<p>Free event for adults.</p>]]></description>
        <bc:start_date>2026-12-28T20:00:00Z</bc:start_date>
        <bc:start_date_local>2026-12-28T14:00</bc:start_date_local>
        <bc:end_date_local>2026-12-28T16:00</bc:end_date_local>
        <bc:is_cancelled>false</bc:is_cancelled>
        <category domain="Audience">Adults</category>
        <bc:location><bc:name>Central Library</bc:name></bc:location>
      </item>
      <item>
        <title>Cancelled Club</title>
        <link>https://omaha.bibliocommons.com/events/2</link>
        <bc:start_date_local>2026-12-29T14:00</bc:start_date_local>
        <bc:is_cancelled>true</bc:is_cancelled>
        <category domain="Audience">Adults</category>
      </item>
      <item>
        <title>Baby Storytime</title>
        <link>https://omaha.bibliocommons.com/events/3</link>
        <bc:start_date_local>2026-12-29T10:00</bc:start_date_local>
        <bc:is_cancelled>false</bc:is_cancelled>
        <category domain="Audience">Babies</category>
      </item>
      <item>
        <title>Summer Book Club</title>
        <link>https://omaha.bibliocommons.com/events/4</link>
        <bc:start_date_local>2027-06-15T18:00</bc:start_date_local>
        <bc:is_cancelled>false</bc:is_cancelled>
        <category domain="Audience">Adults</category>
      </item>
    </channel>
  </rss>`;

  const out = parseRssFeed(xml, { adultOnly: true, maxDaysAhead: 30, refNow });
  assert.equal(out.length, 1);
  assert.equal(out[0].title, 'Writing Club');
  assert.equal(out[0].date, '2026-12-28');
  assert.equal(out[0].time, '14:00');
  assert.equal(out[0].end, '16:00');
  assert.equal(out[0].place, 'Central Library');
});

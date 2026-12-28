import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyEvent,
  resolveNextMeetingDate,
  eventOverlapsDate,
  buildFilteredSchedule,
  buildHeroHighlights,
  buildHomePreview,
  buildIcsContent,
  shiftIsoDate,
  zonedWallTimeToUtc,
  formatTravelTime
} from '../src/schedule.js';

const NOW_SUN_DEC27 = {
  weekday: 'Sunday',
  dayIdx: 0,
  isoDate: '2026-12-27',
  hhmm: '10:00',
  label: '10:00 AM'
};

const MONDAY_NOON = {
  id: 'm-mon-noon-500',
  kind: 'AA',
  day: 1,
  dayName: 'Monday',
  time: '12:00',
  title: 'Monday Noon',
  place: 'The 500 Club',
  address: '500 W Broadway',
  city: 'Council Bluffs',
  formats: ['Open'],
  source: 'Omaha AA'
};

const SAMPLE_EVENTS = [
  {
    id: 'ev-opl-baby-storytime-20261228',
    title: 'Baby Storytime',
    kind: 'City',
    social: '',
    date: '2026-12-28',
    endDate: '2026-12-28',
    time: '09:15',
    end: '10:00',
    place: 'Omaha Public Library',
    city: 'Omaha',
    note: 'Family-friendly books and rhymes.'
  },
  {
    id: 'ev-opl-music-movement-20261228',
    title: 'Music & Movement',
    kind: 'City',
    social: '',
    date: '2026-12-28',
    endDate: '2026-12-28',
    time: '10:30',
    end: '11:15',
    place: 'Omaha Public Library',
    city: 'Omaha',
    note: 'Toddlers sing and dance.'
  },
  {
    id: 'ev-opl-friends-strangers-20261228',
    title: 'Friends & Strangers Book Club',
    kind: 'City',
    social: '',
    date: '2026-12-28',
    endDate: '2026-12-28',
    time: '18:30',
    end: '19:30',
    place: 'Omaha Public Library',
    city: 'Omaha',
    note: 'Book discussion.'
  },
  {
    id: 'alc',
    title: 'Omaha Alcathon',
    kind: 'Recovery',
    social: '',
    date: '2026-12-31',
    endDate: '2027-01-01',
    time: '12:00',
    end: '18:00',
    place: 'Alano Club',
    city: 'Omaha',
    note: '30-hour recovery gathering.'
  },
  {
    id: 'ev-soul-orbit-20261231',
    title: 'NYE Soul Orbit',
    kind: 'City',
    social: 'Sober dance',
    date: '2026-12-31',
    endDate: '2027-01-01',
    time: '19:30',
    end: '00:30',
    place: 'The Church Arthouse',
    city: 'Omaha',
    note: 'Sober dance celebration.'
  },
  {
    id: 'ev-millwork-january-refresh-20270123',
    title: 'The January Refresh',
    kind: 'City',
    social: '',
    date: '2027-01-23',
    endDate: '2027-01-23',
    time: '16:00',
    end: '18:00',
    place: 'Millwork Commons',
    city: 'Omaha',
    note: 'Yoga and Pilates.'
  },
  {
    id: 'ev-opl-writing-club-20261227',
    title: 'Writing Club',
    kind: 'City',
    social: '',
    date: '2026-12-27',
    endDate: '2026-12-27',
    time: '14:00',
    end: '15:30',
    place: 'W. Dale Clark Library',
    city: 'Omaha',
    note: 'Quiet adult writing session.'
  }
];

test('QA #2: Monday Noon resolves to 2026-12-28 across All week, Tomorrow, and Saved list', () => {
  const weekItems = buildFilteredSchedule({
    events: [],
    meetings: [MONDAY_NOON],
    cityShort: 'Council Bluffs',
    timeZone: 'America/Chicago',
    period: 'week',
    category: 'AA',
    now: NOW_SUN_DEC27
  });
  const tomorrowItems = buildFilteredSchedule({
    events: [],
    meetings: [MONDAY_NOON],
    cityShort: 'Council Bluffs',
    timeZone: 'America/Chicago',
    period: 'tomorrow',
    category: 'AA',
    now: NOW_SUN_DEC27
  });
  const savedDate = resolveNextMeetingDate(MONDAY_NOON, NOW_SUN_DEC27);

  assert.equal(weekItems[0].date, '2026-12-28');
  assert.equal(tomorrowItems[0].date, '2026-12-28');
  assert.equal(savedDate, '2026-12-28');

  const fixedNow = new Date('2026-12-27T16:00:00Z');
  const icsWeek = buildIcsContent({
    id: weekItems[0].id,
    title: weekItems[0].title,
    venue: weekItems[0].place,
    isoDate: weekItems[0].date,
    timeStr: weekItems[0].time,
    timeZone: 'America/Chicago',
    discreet: true,
    nowDate: fixedNow
  });
  const icsTomorrow = buildIcsContent({
    id: tomorrowItems[0].id,
    title: tomorrowItems[0].title,
    venue: tomorrowItems[0].place,
    isoDate: tomorrowItems[0].date,
    timeStr: tomorrowItems[0].time,
    timeZone: 'America/Chicago',
    discreet: true,
    nowDate: fixedNow
  });
  const icsSaved = buildIcsContent({
    id: MONDAY_NOON.id,
    title: MONDAY_NOON.title,
    venue: MONDAY_NOON.place,
    isoDate: savedDate,
    timeStr: MONDAY_NOON.time,
    timeZone: 'America/Chicago',
    discreet: true,
    nowDate: fixedNow
  });

  assert.equal(icsWeek, icsTomorrow);
  assert.equal(icsWeek, icsSaved);
  assert.match(icsWeek, /DTSTART;TZID=America\/Chicago:20261228T120000/);
  assert.match(icsWeek, /DTEND;TZID=America\/Chicago:20261228T130000/);
  assert.match(icsWeek, /BEGIN:VTIMEZONE/);
  assert.match(icsWeek, /UID:[0-9a-f]{8}@local\.calendar/);
  assert.match(icsWeek, /DTSTAMP:20261227T160000Z/);
  assert.match(icsWeek, /SUMMARY:Personal plan/);
  assert.doesNotMatch(icsWeek, /LOCATION:/);
  assert.doesNotMatch(icsWeek, /Monday Noon/);
  assert.doesNotMatch(icsWeek, /500 Club/);
});

test('ICS full mode includes title and venue, midnight/year rollover, DST dates, and rejects invalid dates', () => {
  assert.equal(buildIcsContent({ title: 'Test', isoDate: '', timeStr: '12:00' }), null);
  assert.equal(buildIcsContent({ title: 'Test', isoDate: '2026-12-28', timeStr: '' }), null);

  const nye = buildIcsContent({
    id: 'ev-nye',
    title: 'NYE Celebration, Late',
    venue: 'Main Hall; Floor 2',
    isoDate: '2026-12-31',
    timeStr: '23:30',
    timeZone: 'America/Chicago',
    discreet: false,
    nowDate: new Date('2026-12-31T20:00:00Z')
  });
  assert.match(nye, /DTSTART;TZID=America\/Chicago:20261231T233000/);
  assert.match(nye, /DTEND;TZID=America\/Chicago:20270101T003000/);
  assert.match(nye, /SUMMARY:NYE Celebration\\, Late/);
  assert.match(nye, /LOCATION:Main Hall\\; Floor 2/);

  const springDst = buildIcsContent({
    id: 'm-dst-spring',
    title: 'Early Bird',
    isoDate: '2027-03-14',
    timeStr: '01:30',
    timeZone: 'America/Chicago',
    discreet: true,
    nowDate: new Date('2027-03-10T12:00:00Z')
  });
  assert.match(springDst, /DTSTART;TZID=America\/Chicago:20270314T013000/);
  assert.match(springDst, /BYMONTH=3;BYDAY=2SU/);

  const fallDst = buildIcsContent({
    id: 'm-dst-fall',
    title: 'Evening Group',
    isoDate: '2027-11-07',
    timeStr: '19:00',
    timeZone: 'America/Chicago',
    discreet: true,
    nowDate: new Date('2027-11-01T12:00:00Z')
  });
  assert.match(fallDst, /DTSTART;TZID=America\/Chicago:20271107T190000/);
  assert.match(fallDst, /BYMONTH=11;BYDAY=1SU/);
});

test('Month and year rollover in resolveNextMeetingDate and shiftIsoDate', () => {
  assert.equal(shiftIsoDate('2026-12-31', 1), '2027-01-01');
  const wedEveningNow = { weekday: 'Wednesday', dayIdx: 3, isoDate: '2026-12-30', hhmm: '20:00', label: '8:00 PM' };
  const friMeeting = { day: 5, time: '18:00' };
  const wedNoonMeeting = { day: 3, time: '12:00' };
  assert.equal(resolveNextMeetingDate(friMeeting, wedEveningNow), '2027-01-01');
  assert.equal(resolveNextMeetingDate(wedNoonMeeting, wedEveningNow), '2027-01-06');
});

test('QA #3: Today/Tonight exclude future dates, Tomorrow matches Date picker identically, and sorts chronologically', () => {
  const today = buildFilteredSchedule({
    events: SAMPLE_EVENTS,
    meetings: [MONDAY_NOON],
    cityShort: 'Omaha',
    timeZone: 'America/Chicago',
    period: 'today',
    category: 'all',
    now: NOW_SUN_DEC27
  });
  assert.deepEqual(today.map(x => x.id), ['ev-opl-writing-club-20261227']);

  const tonight = buildFilteredSchedule({
    events: SAMPLE_EVENTS,
    meetings: [MONDAY_NOON],
    cityShort: 'Omaha',
    timeZone: 'America/Chicago',
    period: 'tonight',
    category: 'all',
    now: NOW_SUN_DEC27
  });
  assert.equal(tonight.length, 0);

  const tomorrow = buildFilteredSchedule({
    events: SAMPLE_EVENTS,
    meetings: [MONDAY_NOON],
    cityShort: 'Omaha',
    timeZone: 'America/Chicago',
    period: 'tomorrow',
    category: 'all',
    now: NOW_SUN_DEC27
  });
  const explicitDate = buildFilteredSchedule({
    events: SAMPLE_EVENTS,
    meetings: [MONDAY_NOON],
    cityShort: 'Omaha',
    timeZone: 'America/Chicago',
    period: 'date',
    selectedDate: '2026-12-28',
    category: 'all',
    now: NOW_SUN_DEC27
  });
  assert.deepEqual(tomorrow.map(x => x.id), explicitDate.map(x => x.id));
  assert.deepEqual(tomorrow.map(x => x.id), [
    'ev-opl-baby-storytime-20261228',
    'ev-opl-music-movement-20261228',
    'm-mon-noon-500',
    'ev-opl-friends-strangers-20261228'
  ]);

  assert.equal(eventOverlapsDate(SAMPLE_EVENTS.find(e => e.id === 'alc'), '2026-12-31'), true);
  assert.equal(eventOverlapsDate(SAMPLE_EVENTS.find(e => e.id === 'alc'), '2027-01-01'), true);
  assert.equal(eventOverlapsDate(SAMPLE_EVENTS.find(e => e.id === 'alc'), '2027-01-02'), false);
});

test('QA #4: classifyEvent separates Sober socials, Recovery events, and City activities', () => {
  const alc = classifyEvent(SAMPLE_EVENTS.find(e => e.id === 'alc'));
  const story = classifyEvent(SAMPLE_EVENTS.find(e => e.id === 'ev-opl-baby-storytime-20261228'));
  const orbit = classifyEvent(SAMPLE_EVENTS.find(e => e.id === 'ev-soul-orbit-20261231'));

  assert.deepEqual(alc, { cat: 'recovery', tag: 'Recovery event' });
  assert.deepEqual(story, { cat: 'activity', tag: 'City activity' });
  assert.deepEqual(orbit, { cat: 'social', tag: 'Sober dance' });

  const socials = buildFilteredSchedule({
    events: SAMPLE_EVENTS,
    meetings: [],
    cityShort: 'Omaha',
    timeZone: 'America/Chicago',
    period: 'upcoming',
    category: 'social',
    now: NOW_SUN_DEC27
  });
  assert.deepEqual(socials.map(x => x.id), ['ev-soul-orbit-20261231']);

  const recovery = buildFilteredSchedule({
    events: SAMPLE_EVENTS,
    meetings: [],
    cityShort: 'Omaha',
    timeZone: 'America/Chicago',
    period: 'upcoming',
    category: 'recovery',
    now: NOW_SUN_DEC27
  });
  assert.deepEqual(recovery.map(x => x.id), ['alc']);
});

test('buildHeroHighlights switches between today and upcoming honestly', () => {
  const withToday = buildHeroHighlights({
    events: SAMPLE_EVENTS,
    meetings: [],
    cityShort: 'Omaha',
    timeZone: 'America/Chicago',
    now: NOW_SUN_DEC27
  });
  assert.equal(withToday.mode, 'today');
  assert.deepEqual(withToday.items.map(x => x.id), ['ev-opl-writing-club-20261227']);

  const noToday = buildHeroHighlights({
    events: SAMPLE_EVENTS.filter(e => e.date !== '2026-12-27'),
    meetings: [MONDAY_NOON],
    cityShort: 'Omaha',
    timeZone: 'America/Chicago',
    now: NOW_SUN_DEC27
  });
  assert.equal(noToday.mode, 'upcoming');
  assert.equal(noToday.items[0].id, 'ev-opl-baby-storytime-20261228');

  const preview = buildHomePreview({
    events: SAMPLE_EVENTS,
    meetings: [MONDAY_NOON],
    cityShort: 'Omaha',
    timeZone: 'America/Chicago',
    now: NOW_SUN_DEC27
  });
  assert.equal(preview.length, 3);
  assert.equal(preview[0].id, 'ev-opl-writing-club-20261227');
});

test('Member QA #3: Travel mode converts Omaha CST wall time accurately regardless of browser timezone', () => {
  // Dec 28, 2026 2:25 PM CST (UTC-6) = 20:25 UTC
  const instant = zonedWallTimeToUtc('2026-12-28', '14:25', 'America/Chicago');
  assert.equal(instant.toISOString(), '2026-12-28T20:25:00.000Z');

  assert.equal(
    formatTravelTime({ isoDate: '2026-12-28', hhmm: '14:25', sourceZone: 'America/Chicago', targetZone: 'America/Denver', targetCity: 'Denver, CO' }),
    'Denver, CO: 1:25 PM MST'
  );
  assert.equal(
    formatTravelTime({ isoDate: '2026-12-28', hhmm: '14:25', sourceZone: 'America/Chicago', targetZone: 'America/Los_Angeles', targetCity: 'Los Angeles, CA' }),
    'Los Angeles, CA: 12:25 PM PST'
  );

  // Midnight crossing forward: Dec 28 11:30 PM CST -> Dec 29 12:30 AM EST
  assert.equal(
    formatTravelTime({ isoDate: '2026-12-28', hhmm: '23:30', sourceZone: 'America/Chicago', targetZone: 'America/New_York', targetCity: 'New York, NY' }),
    'New York, NY: Tue, Dec 29, 12:30 AM EST'
  );

  // Midnight crossing backward: Dec 29 12:30 AM CST -> Dec 28 10:30 PM PST
  assert.equal(
    formatTravelTime({ isoDate: '2026-12-29', hhmm: '00:30', sourceZone: 'America/Chicago', targetZone: 'America/Los_Angeles', targetCity: 'Los Angeles, CA' }),
    'Los Angeles, CA: Mon, Dec 28, 10:30 PM PST'
  );

  // DST summer check: Omaha CDT (UTC-5) vs Phoenix MST (UTC-7, no DST) = 2-hour diff
  assert.equal(
    formatTravelTime({ isoDate: '2027-07-15', hhmm: '14:25', sourceZone: 'America/Chicago', targetZone: 'America/Phoenix', targetCity: 'Phoenix, AZ' }),
    'Phoenix, AZ: 12:25 PM MST'
  );

  // DST winter check: Omaha CST (UTC-6) vs Phoenix MST (UTC-7) = 1-hour diff
  assert.equal(
    formatTravelTime({ isoDate: '2026-12-28', hhmm: '14:25', sourceZone: 'America/Chicago', targetZone: 'America/Phoenix', targetCity: 'Phoenix, AZ' }),
    'Phoenix, AZ: 1:25 PM MST'
  );

  assert.equal(zonedWallTimeToUtc('', '14:25', 'America/Chicago'), null);
  assert.equal(formatTravelTime({ isoDate: '2026-12-28', hhmm: '14:25', targetZone: '' }), '');
});

test('Outings & events category includes social, recovery, and activity events while excluding AA/NA meetings', () => {
  const meetings = [
    MONDAY_NOON,
    { id: 'm-na-1', kind: 'NA', day: 1, dayName: 'Monday', time: '19:00', title: 'Monday NA', place: 'Community Room', address: '123 Main St', city: 'Omaha', formats: ['Open'], source: 'Omaha NA' }
  ];
  const outings = buildFilteredSchedule({
    events: SAMPLE_EVENTS,
    meetings,
    cityShort: 'Omaha',
    timeZone: 'America/Chicago',
    period: 'upcoming',
    category: 'outings',
    now: NOW_SUN_DEC27
  });
  assert.ok(outings.length > 0, 'Expected at least one outing');
  assert.ok(outings.every(x => x.type === 'event'), 'Expected zero AA/NA meetings in outings');
  const cats = new Set(outings.map(x => x.cat));
  assert.ok(cats.has('social'), 'Expected social event in outings');
  assert.ok(cats.has('recovery'), 'Expected recovery event in outings');
  assert.ok(cats.has('activity'), 'Expected city activity in outings');
  assert.ok(!cats.has('AA') && !cats.has('NA'), 'Meetings must be excluded from outings');
});

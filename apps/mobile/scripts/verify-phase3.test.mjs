import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REDACTED_PUSH_COPY,
  sanitizePushPayload,
  buildRedactedPushDisplay,
  routeForPushPayload,
} from '../src/lib/pushContract.ts';
import {
  parseAppDeepLink,
  isShareablePublicEvent,
  buildPublicEventSharePayload,
} from '../src/lib/deepLinks.ts';

test('pushContract returns exact generic lock-screen copy for all 5 trigger types', () => {
  assert.deepEqual(REDACTED_PUSH_COPY, {
    msg: 'New message',
    req: 'New connection request',
    plan: 'Shared plan updated',
    crew: 'Group plan update',
    alert: 'Schedule notice',
  });

  const triggers = Object.keys(REDACTED_PUSH_COPY);
  for (const type of triggers) {
    const display = buildRedactedPushDisplay({
      type,
      id: 'item-123',
      title: 'Sensitive Meeting Name',
      place: 'Alano Club',
      address: '1523 Vinton St',
      body: 'Private message body',
      message: 'Another private message',
      sobrietyDate: '2024-01-15',
    });
    assert.equal(display.title, 'SoberOnly');
    assert.equal(display.body, REDACTED_PUSH_COPY[type]);
    assert.deepEqual(Object.keys(display.data).sort(), ['id', 'type']);
    assert.equal(display.data.type, type);
    assert.equal(display.data.id, 'item-123');
    assert.equal(display.body.includes('Sensitive'), false);
    assert.equal(display.body.includes('Alano'), false);
    assert.equal(display.body.includes('Private'), false);
    assert.equal(display.body.includes('2024'), false);
  }
});

test('sanitizePushPayload strips all sensitive fields and falls back safely', () => {
  const sanitized = sanitizePushPayload({
    type: 'unknown_kind',
    id: 'a'.repeat(200),
    title: 'AA Step Meeting',
    place: 'Church Basement',
    address: '123 Main St',
    body: 'See you tonight',
    message: 'Call me',
    sobrietyDate: '2022-05-01',
  });
  assert.deepEqual(Object.keys(sanitized).sort(), ['id', 'type']);
  assert.equal(sanitized.type, 'alert');
  assert.equal(sanitized.id.length, 128);

  const empty = sanitizePushPayload(null);
  assert.deepEqual(empty, { type: 'alert', id: '' });
});

test('routeForPushPayload maps each trigger type to the accurate route and params', () => {
  assert.deepEqual(routeForPushPayload({ type: 'msg', id: 'person-7' }), {
    pathname: '/(tabs)/social',
    params: { sub: 'chat', person: 'person-7' },
  });
  assert.deepEqual(routeForPushPayload({ type: 'msg' }), {
    pathname: '/(tabs)/social',
    params: { sub: 'chat' },
  });
  assert.deepEqual(routeForPushPayload({ type: 'req', id: 'req-2' }), {
    pathname: '/(tabs)/social',
    params: { sub: 'chat' },
  });
  assert.deepEqual(routeForPushPayload({ type: 'plan', id: 'plan-9' }), {
    pathname: '/(tabs)/social',
    params: { sub: 'go', plan: 'plan-9' },
  });
  assert.deepEqual(routeForPushPayload({ type: 'crew', id: 'crew-4' }), {
    pathname: '/(tabs)/social',
    params: { sub: 'crews', crew: 'crew-4' },
  });
  assert.deepEqual(routeForPushPayload({ type: 'alert', id: 'sched-5' }), {
    pathname: '/(tabs)/my-week',
    params: { item: 'sched-5' },
  });
  assert.deepEqual(routeForPushPayload({ type: 'alert' }), {
    pathname: '/(tabs)/my-week',
    params: undefined,
  });
});

test('parseAppDeepLink handles universal and custom scheme links and ignores auth callbacks', () => {
  assert.deepEqual(
    parseAppDeepLink('https://soberonly.com/app/explore?event=evt-42'),
    {
      pathname: '/(tabs)/explore',
      params: { event: 'evt-42' },
    }
  );
  assert.deepEqual(
    parseAppDeepLink('https://www.soberonly.com/app/social?sub=crews&invite=abc123'),
    {
      pathname: '/(tabs)/social',
      params: { sub: 'crews', invite: 'abc123' },
    }
  );
  assert.deepEqual(parseAppDeepLink('https://soberonly.com/app/my-week'), {
    pathname: '/(tabs)/my-week',
  });
  assert.deepEqual(parseAppDeepLink('https://soberonly.com/app/me'), {
    pathname: '/(tabs)/me',
  });
  assert.deepEqual(parseAppDeepLink('soberonly://chat'), {
    pathname: '/(tabs)/social',
    params: { sub: 'chat' },
  });
  assert.deepEqual(parseAppDeepLink('soberonly://crews?invite=xyz'), {
    pathname: '/(tabs)/social',
    params: { sub: 'crews', invite: 'xyz' },
  });
  assert.deepEqual(parseAppDeepLink('soberonly://explore?event=coffee-1'), {
    pathname: '/(tabs)/explore',
    params: { event: 'coffee-1' },
  });
  assert.deepEqual(parseAppDeepLink('soberonly://calendar'), {
    pathname: '/(tabs)/my-week',
  });
  assert.deepEqual(parseAppDeepLink('soberonly://privacy'), {
    pathname: '/(tabs)/me',
  });
  assert.deepEqual(parseAppDeepLink('https://soberonly.com/app'), {
    pathname: '/(tabs)',
  });

  // Non-app universal paths and foreign hosts are ignored
  assert.equal(parseAppDeepLink('https://soberonly.com/privacy'), null);
  assert.equal(parseAppDeepLink('https://example.com/app/explore'), null);
  assert.equal(parseAppDeepLink('not-a-url'), null);
  assert.equal(parseAppDeepLink(null), null);

  // Auth callbacks are strictly ignored so AuthContext owns them
  assert.equal(
    parseAppDeepLink('https://soberonly.com/app/reset#access_token=tok123&type=recovery'),
    null
  );
  assert.equal(
    parseAppDeepLink('soberonly://social?error_code=otp_expired'),
    null
  );
  assert.equal(
    parseAppDeepLink('soberonly://auth-callback?code=abc'),
    null
  );
});

test('isShareablePublicEvent and buildPublicEventSharePayload enforce public-only sharing', () => {
  const publicEvent = {
    id: 'evt-open-coffee',
    type: 'event',
    cat: 'social',
    title: 'Saturday Morning Coffee Social',
    when: 'Sat, Jan 2, 9:00 AM',
    place: 'Midtown Coffee Roasters',
    city: 'Omaha',
  };
  assert.equal(isShareablePublicEvent(publicEvent), true);
  const payload = buildPublicEventSharePayload(publicEvent);
  assert.ok(payload);
  assert.equal(payload.link, 'https://soberonly.com/app/explore?event=evt-open-coffee');
  assert.match(payload.message, /Saturday Morning Coffee Social/);
  assert.match(payload.message, /https:\/\/soberonly\.com\/app\/explore\?event=evt-open-coffee/);

  // Activity / recovery public events are also shareable
  assert.equal(
    isShareablePublicEvent({ id: 'evt-hike', cat: 'activity', title: 'Morning Trail Walk' }),
    true
  );
  assert.equal(
    isShareablePublicEvent({ id: 'evt-panel', cat: 'recovery', title: 'Community Recovery Forum' }),
    true
  );

  // Strictly reject private meetings, AA, NA, home_group, and personal plans
  const blockedItems = [
    { id: 'm1', type: 'meeting', cat: 'aa', title: 'Open Big Book' },
    { id: 'm2', type: 'event', cat: 'AA', title: 'AA Anniversary' },
    { id: 'm3', type: 'event', cat: 'NA', title: 'NA Speaker Night' },
    { id: 'm4', type: 'home_group', cat: 'recovery', title: 'My Home Group' },
    { id: 'm5', type: 'event', cat: 'home_group', title: 'Home Group Potluck' },
    { id: 'm6', type: 'plan', cat: 'social', title: 'Personal Dinner Plan' },
    { id: 'm7', type: 'meeting', title: 'Noon Meeting' },
    { id: '', type: 'event', cat: 'social', title: 'Missing ID' },
    null,
  ];
  for (const item of blockedItems) {
    assert.equal(isShareablePublicEvent(item), false);
    assert.equal(buildPublicEventSharePayload(item), null);
  }
});

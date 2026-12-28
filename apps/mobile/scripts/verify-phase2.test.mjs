import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { buildCalendarEntryPayload } from '../../../packages/core/src/calendar-sync.js';
import {
  evaluateTimezoneChange,
  formatTimeComparison,
} from '../src/lib/travelTimezone.ts';
import {
  DEFAULT_WIDGET_PREFS,
  buildWidgetSnapshot,
} from '../src/lib/widgetBridge.ts';

const require = createRequire(import.meta.url);
const {
  applyWidgetEntitlements,
  applyAndroidWidgetManifest,
  buildIosWidgetSwift,
  buildAndroidWidgetLayoutXml,
  buildAndroidWidgetKotlin,
} = require('../plugins/withSoberOnlyWidgets.js');

test('calendar_entries payloads strictly exclude address across every category', () => {
  const uid = '11111111-1111-4111-8111-111111111111';
  const dateRes = buildCalendarEntryPayload(
    uid,
    { id: 'mtg-1', date: '2026-12-28', time: '19:00', title: 'Test Meeting', place: 'Alano Club', address: '1523 Vinton St' },
    'date',
    'America/Chicago'
  );
  assert.equal(dateRes.error, null);
  assert.equal('address' in dateRes.payload, false);

  const planRes = buildCalendarEntryPayload(
    uid,
    { title: 'Coffee', date: '2026-12-29', time: '09:30', place: 'Midtown', address: '999 Test Ave' },
    'plan',
    'America/Chicago'
  );
  assert.equal(planRes.error, null);
  assert.equal('address' in planRes.payload, false);

  const hgRes = buildCalendarEntryPayload(
    uid,
    { title: 'Millard Morning Group', address: '5035 S 134th St' },
    'home_group',
    'America/Chicago'
  );
  assert.equal(hgRes.error, null);
  assert.equal('address' in hgRes.payload, false);
});

test('travelTimezone detects device timezone changes without GPS and converts wall time accurately', () => {
  const same = evaluateTimezoneChange({
    homeZone: 'America/Chicago',
    deviceZone: 'America/Chicago',
    activeTravelZone: '',
    dismissedZone: '',
  });
  assert.equal(same.shouldPrompt, false);

  const changed = evaluateTimezoneChange({
    homeZone: 'America/Chicago',
    deviceZone: 'America/Denver',
    activeTravelZone: '',
    dismissedZone: '',
  });
  assert.equal(changed.shouldPrompt, true);
  assert.equal(changed.shortLabel, 'MT');
  assert.equal(changed.displayName, 'Mountain Time');

  const dismissed = evaluateTimezoneChange({
    homeZone: 'America/Chicago',
    deviceZone: 'America/Denver',
    activeTravelZone: '',
    dismissedZone: 'America/Denver',
  });
  assert.equal(dismissed.shouldPrompt, false);

  const cmp = formatTimeComparison({
    isoDate: '2026-12-28',
    hhmm: '19:00',
    sourceZone: 'America/Chicago',
    targetZone: 'America/Denver',
    targetLabel: 'MT',
  });
  assert.equal(cmp.utcIso, '2026-12-29T01:00:00.000Z');
  assert.match(cmp.convertedLabel, /6:00\s*PM\s*MST/i);
});

test('widgetBridge defaults strictly to Discreet Mode ON and hides sensitive titles/venues', () => {
  assert.equal(DEFAULT_WIDGET_PREFS.discreetMode, true);
  assert.equal(DEFAULT_WIDGET_PREFS.showDayCounter, false);

  const discreet = buildWidgetSnapshot({
    nextPlan: {
      title: 'Sunday Evening Step Group',
      when: 'Sun, Dec 27, 7:00 PM',
      time: '19:00',
      place: 'Alano Club',
    },
    discreetMode: true,
    showDayCounter: true,
    daysSober: 120,
  });
  assert.equal(discreet.planTitle, 'Evening plan');
  assert.equal(discreet.planDetail.includes('Alano'), false);
  assert.equal(discreet.planDetail.includes('Step Group'), false);
  assert.equal(discreet.counterTitle, 'Hidden');

  const revealed = buildWidgetSnapshot({
    nextPlan: {
      title: 'Sunday Evening Step Group',
      when: 'Sun, Dec 27, 7:00 PM',
      time: '19:00',
      place: 'Alano Club',
    },
    discreetMode: false,
    showDayCounter: true,
    daysSober: 120,
  });
  assert.equal(revealed.planTitle, 'Sunday Evening Step Group');
  assert.match(revealed.planDetail, /Alano Club/);
  assert.equal(revealed.counterTitle, '120 days');
});

test('withSoberOnlyWidgets configures iOS App Group entitlements, Android Glance receiver, and widget source templates', () => {
  const ent = applyWidgetEntitlements({}, 'group.com.soberonly.app');
  assert.deepEqual(ent['com.apple.security.application-groups'], ['group.com.soberonly.app']);

  const manifest = applyAndroidWidgetManifest({
    manifest: { application: [{}] },
  });
  const receivers = manifest.manifest.application[0].receiver;
  assert.equal(receivers.length, 1);
  assert.equal(receivers[0].$['android:name'], '.widgets.SoberOnlyWidgetReceiver');
  assert.equal(receivers[0]['meta-data'][0].$['android:resource'], '@xml/soberonly_widget_info');

  const swift = buildIosWidgetSwift('group.com.soberonly.app');
  assert.match(swift, /WidgetBundle/);
  assert.match(swift, /group\.com\.soberonly\.app/);
  assert.match(swift, /accessoryRectangular/);

  const layoutXml = buildAndroidWidgetLayoutXml();
  assert.match(layoutXml, /widget_title/);
  assert.match(layoutXml, /widget_detail/);
  assert.match(layoutXml, /#F7F5F0/);

  const kt = buildAndroidWidgetKotlin('com.soberonly.app');
  assert.match(kt, /AppWidgetProvider/);
  assert.match(kt, /RemoteViews/);
  assert.match(kt, /discreet_mode/);
  assert.match(kt, /R\.layout\.soberonly_widget/);
  assert.equal(/androidx\.glance/.test(kt), false);
});

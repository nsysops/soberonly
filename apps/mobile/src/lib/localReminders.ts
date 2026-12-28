import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { zonedWallTimeToUtc, type ScheduleItem } from '@soberonly/core';
import { readCacheJson, writeCacheJson } from '@/lib/offlineCache';
import { getDiscreetPlanTitle } from '@/lib/nativeCalendar';

const REMINDERS_KEY = 'scheduled_reminders_v1';
const REMINDERS_CHANNEL_ID = 'reminders';

export interface StoredReminder {
  itemId: string;
  notificationId: string;
  leadMinutes: 30 | 60;
  discreet: boolean;
  fireAtIso: string;
}

let handlerInitialized = false;

export function ensureNotificationHandler(): void {
  if (handlerInitialized) return;
  handlerInitialized = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(REMINDERS_CHANNEL_ID, {
    name: 'Plan reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
  }).catch(() => undefined);
}

export async function loadScheduledReminders(): Promise<Record<string, StoredReminder>> {
  const { value } = await readCacheJson<Record<string, StoredReminder>>(REMINDERS_KEY);
  return value && typeof value === 'object' ? value : {};
}

async function saveScheduledReminders(map: Record<string, StoredReminder>): Promise<void> {
  await writeCacheJson(REMINDERS_KEY, map);
}

export async function scheduleLocalReminder(params: {
  item: ScheduleItem;
  sourceZone: string;
  leadMinutes: 30 | 60;
  discreet: boolean;
}): Promise<{ ok: boolean; reminder?: StoredReminder; message: string }> {
  const { item, sourceZone, leadMinutes, discreet } = params;
  ensureNotificationHandler();

  if (!item.date || !item.time) {
    return { ok: false, message: 'This listing needs a valid date and time for a reminder.' };
  }

  const startDate = zonedWallTimeToUtc(item.date, item.time, sourceZone || 'America/Chicago');
  if (!startDate) {
    return { ok: false, message: 'Could not calculate reminder time.' };
  }

  const fireDate = new Date(startDate.getTime() - leadMinutes * 60 * 1000);
  if (fireDate.getTime() <= Date.now() + 5000) {
    return { ok: false, message: `That reminder time (${leadMinutes} min prior) has already passed.` };
  }

  try {
    await ensureAndroidChannel();
    const currentPerm = await Notifications.getPermissionsAsync();
    let granted = currentPerm.granted;
    if (!granted) {
      const requested = await Notifications.requestPermissionsAsync();
      granted = requested.granted;
    }
    if (!granted) {
      return {
        ok: false,
        message: 'Notification permission is off. Turn it on in device settings for local reminders.',
      };
    }

    const existingMap = await loadScheduledReminders();
    const existing = existingMap[item.id];
    if (existing?.notificationId) {
      await Notifications.cancelScheduledNotificationAsync(existing.notificationId).catch(() => undefined);
    }

    const leadLabel = leadMinutes === 60 ? '1 hour' : '30 minutes';
    const title = discreet ? 'Schedule notice' : item.title;
    const body = discreet
      ? `${getDiscreetPlanTitle(item.time)} starts in ${leadLabel}.`
      : `Starts in ${leadLabel}${item.place ? ` at ${item.place}` : ''}.`;

    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: { type: 'alert', id: item.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: fireDate,
        channelId: Platform.OS === 'android' ? REMINDERS_CHANNEL_ID : undefined,
      },
    });

    const reminder: StoredReminder = {
      itemId: item.id,
      notificationId,
      leadMinutes,
      discreet,
      fireAtIso: fireDate.toISOString(),
    };
    existingMap[item.id] = reminder;
    await saveScheduledReminders(existingMap);

    return {
      ok: true,
      reminder,
      message: `Offline reminder set (${leadMinutes} min prior)`,
    };
  } catch {
    return {
      ok: false,
      message: 'Could not schedule local reminder on this device.',
    };
  }
}

export async function cancelLocalReminder(itemId: string): Promise<void> {
  const existingMap = await loadScheduledReminders();
  const existing = existingMap[itemId];
  if (existing?.notificationId) {
    await Notifications.cancelScheduledNotificationAsync(existing.notificationId).catch(() => undefined);
  }
  delete existingMap[itemId];
  await saveScheduledReminders(existingMap);
}

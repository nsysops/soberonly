import { Platform } from 'react-native';
import * as Calendar from 'expo-calendar';
import { zonedWallTimeToUtc, type ScheduleItem } from '@soberonly/core';

export interface NativeCalendarResult {
  ok: boolean;
  eventId?: string;
  message: string;
}

export function getDiscreetPlanTitle(hhmm?: string): string {
  const hour = Number((hhmm || '18:00').split(':')[0]);
  if (Number.isFinite(hour) && hour < 17) {
    return 'Personal plan';
  }
  return 'Evening plan';
}

export async function addEventToNativeCalendar(params: {
  item: ScheduleItem;
  sourceZone: string;
  discreetTitle: boolean;
  leadMinutes: 30 | 60;
}): Promise<NativeCalendarResult> {
  const { item, sourceZone, discreetTitle, leadMinutes } = params;
  const platformName = Platform.OS === 'ios' ? 'Apple Calendar' : 'Google Calendar';

  if (!item.date || !item.time) {
    return { ok: false, message: 'This listing does not have a confirmed start time yet.' };
  }

  const startDate = zonedWallTimeToUtc(item.date, item.time, sourceZone || 'America/Chicago');
  if (!startDate) {
    return { ok: false, message: 'Could not compute the local start time for this plan.' };
  }

  const endDate =
    item.endDate && item.end
      ? zonedWallTimeToUtc(item.endDate, item.end, sourceZone || 'America/Chicago') ||
        new Date(startDate.getTime() + 60 * 60 * 1000)
      : new Date(startDate.getTime() + 60 * 60 * 1000);

  try {
    const perm = await Calendar.requestCalendarPermissions(false);
    if (!perm.granted) {
      return {
        ok: false,
        message: `Calendar access is off. Allow access in device settings to add plans to ${platformName}.`,
      };
    }

    let targetCalendar = null;
    if (Platform.OS === 'ios') {
      try {
        targetCalendar = Calendar.getDefaultCalendarSync();
      } catch {
        targetCalendar = null;
      }
    }

    if (!targetCalendar) {
      const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
      targetCalendar =
        calendars.find((c) => c.allowsModifications && c.isPrimary) ||
        calendars.find((c) => c.allowsModifications) ||
        calendars[0] ||
        null;
    }

    if (!targetCalendar) {
      return {
        ok: false,
        message: `No writable calendar was found on this device for ${platformName}.`,
      };
    }

    const title = discreetTitle ? getDiscreetPlanTitle(item.time) : item.title;
    const location = discreetTitle
      ? undefined
      : [item.place, item.address, item.city].filter(Boolean).join(', ') || undefined;
    const notes = discreetTitle
      ? 'Reminder saved on your device.'
      : 'One-time reminder saved from SoberOnly. Confirm details directly with the organizer.';

    const created = await targetCalendar.createEvent({
      title,
      startDate,
      endDate,
      location,
      notes,
      timeZone: sourceZone || 'America/Chicago',
      alarms: [{ relativeOffset: -leadMinutes }],
    });

    return {
      ok: true,
      eventId: created.id,
      message: `Added "${title}" to ${platformName}`,
    };
  } catch {
    return {
      ok: false,
      message: `Could not write to ${platformName}. Check device calendar permissions and try again.`,
    };
  }
}

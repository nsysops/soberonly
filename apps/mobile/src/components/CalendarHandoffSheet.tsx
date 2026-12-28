import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { ScheduleItem } from '@soberonly/core';
import { BottomSheet } from '@/components/BottomSheet';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { useToast } from '@/context/ToastContext';
import { addEventToNativeCalendar, getDiscreetPlanTitle } from '@/lib/nativeCalendar';
import {
  cancelLocalReminder,
  loadScheduledReminders,
  scheduleLocalReminder,
} from '@/lib/localReminders';
import { COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

interface CalendarHandoffSheetProps {
  item: ScheduleItem | null;
  sourceZone?: string;
  onSaveItem: (item: ScheduleItem) => void;
  isSaved: boolean;
  onClose: () => void;
}

// Direct Apple Calendar / Google Calendar handoff + offline 30m/1h local reminders (zero .ics downloads)
export function CalendarHandoffSheet({
  item,
  sourceZone = 'America/Chicago',
  onSaveItem,
  isSaved,
  onClose,
}: CalendarHandoffSheetProps) {
  const { showToast } = useToast();
  const [discreetTitle, setDiscreetTitle] = useState(true);
  const [leadMinutes, setLeadMinutes] = useState<30 | 60>(30);
  const [hasExistingReminder, setHasExistingReminder] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!item) return;
    void loadScheduledReminders().then((map) => {
      const existing = map[item.id];
      setHasExistingReminder(Boolean(existing));
      if (existing) {
        setLeadMinutes(existing.leadMinutes);
        setDiscreetTitle(existing.discreet);
      }
    });
  }, [item]);

  if (!item) return null;

  const platformCal = Platform.OS === 'ios' ? 'Apple Calendar' : 'Google Calendar';
  const savedTitle = discreetTitle ? getDiscreetPlanTitle(item.time) : item.title;

  const handleAddToCalendar = async () => {
    setBusy(true);
    try {
      if (!isSaved) {
        onSaveItem(item);
      }
      const calRes = await addEventToNativeCalendar({
        item,
        sourceZone,
        discreetTitle,
        leadMinutes,
      });
      if (calRes.ok) {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      }
      const remRes = await scheduleLocalReminder({
        item,
        sourceZone,
        leadMinutes,
        discreet: discreetTitle,
      });
      onClose();
      if (calRes.ok && remRes.ok) {
        showToast(`${calRes.message} with ${leadMinutes} min reminder`);
      } else if (calRes.ok) {
        showToast(calRes.message);
      } else {
        showToast(calRes.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleReminderOnly = async () => {
    setBusy(true);
    try {
      if (hasExistingReminder) {
        await cancelLocalReminder(item.id);
        setHasExistingReminder(false);
        onClose();
        showToast('Offline reminder removed');
        return;
      }
      const remRes = await scheduleLocalReminder({
        item,
        sourceZone,
        leadMinutes,
        discreet: discreetTitle,
      });
      if (remRes.ok) {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      }
      onClose();
      showToast(remRes.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={Boolean(item)} onClose={onClose}>
      <View style={styles.header}>
        <Text style={styles.title}>Add to {platformCal}</Text>
        <Pressable onPress={onClose} hitSlop={8}>
          <Text style={styles.cancel}>Cancel</Text>
        </Pressable>
      </View>

      <View style={styles.previewBox}>
        <Text style={styles.previewEyebrow}>Title saved to device calendar</Text>
        <Text style={styles.previewTitle}>{savedTitle}</Text>
        <Text style={styles.previewWhen}>
          {item.when} ({leadMinutes === 60 ? '1 hour' : '30 min'} reminder)
        </Text>
      </View>

      <View style={styles.leadRow}>
        <Text style={styles.toggleTitle}>Offline reminder</Text>
        <View style={styles.leadPills}>
          {([30, 60] as const).map((mins) => {
            const active = leadMinutes === mins;
            return (
              <Pressable
                key={mins}
                onPress={() => setLeadMinutes(mins)}
                style={[styles.leadPill, active && styles.leadPillActive]}
              >
                <Text style={[styles.leadPillText, active && styles.leadPillTextActive]}>
                  {mins === 60 ? '1 hour' : '30 min'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.toggleRow}>
        <View style={styles.toggleTextWrap}>
          <Text style={styles.toggleTitle}>Discreet title</Text>
          <Text style={styles.toggleSub}>Hides meeting name on shared calendars</Text>
        </View>
        <ToggleSwitch
          value={discreetTitle}
          onValueChange={setDiscreetTitle}
          accessibilityLabel="Discreet title"
        />
      </View>

      <Pressable
        onPress={() => void handleAddToCalendar()}
        disabled={busy}
        style={({ pressed }) => [styles.ctaBtn, busy && styles.disabled, pressed && styles.ctaBtnPressed]}
      >
        <Text style={styles.ctaText}>
          {busy ? 'Saving...' : `Save directly to ${platformCal}`}
        </Text>
      </Pressable>

      <Pressable
        onPress={() => void handleReminderOnly()}
        disabled={busy}
        style={({ pressed }) => [styles.outlineBtn, busy && styles.disabled, pressed && styles.outlinePressed]}
      >
        <Text style={styles.outlineText}>
          {hasExistingReminder ? 'Remove offline reminder' : 'Offline reminder only'}
        </Text>
      </Pressable>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: FONT_SIZE.lg,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '800',
    color: COLORS.ink,
  },
  cancel: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  previewBox: {
    backgroundColor: COLORS.softFill,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 3,
  },
  previewEyebrow: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  previewTitle: {
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  previewWhen: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkSecondary,
  },
  leadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  leadPills: {
    flexDirection: 'row',
    gap: 6,
  },
  leadPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.softFill,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  leadPillActive: {
    backgroundColor: COLORS.sunSoft,
    borderColor: COLORS.sun,
  },
  leadPillText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  leadPillTextActive: {
    color: COLORS.sunPillText,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  toggleTextWrap: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  toggleSub: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
  },
  ctaBtn: {
    backgroundColor: COLORS.ink,
    borderRadius: RADII.lg,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 2,
  },
  ctaBtnPressed: {
    backgroundColor: COLORS.inkHover,
  },
  ctaText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.surface,
  },
  outlineBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.lg,
    paddingVertical: 11,
    alignItems: 'center',
  },
  outlinePressed: {
    backgroundColor: COLORS.softFill,
  },
  outlineText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  disabled: {
    opacity: 0.65,
  },
});

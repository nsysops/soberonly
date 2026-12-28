import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { BottomSheet } from '@/components/BottomSheet';
import { useAuth } from '@/context/AuthContext';
import { useSchedule } from '@/context/ScheduleContext';
import { useToast } from '@/context/ToastContext';
import { shareAvailability } from '@/lib/memberApi';
import { COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

const WINDOWS: Array<{ label: string; hours: number }> = [
  { label: 'Next 2 hours', hours: 2 },
  { label: 'Tonight until 10 PM', hours: 4 },
  { label: 'Weekend afternoon', hours: 6 },
];

const ACTIVITIES = ['Coffee', 'Walk', 'Meeting', 'Hang out'] as const;

interface FreeTonightSheetProps {
  visible: boolean;
  onShared?: () => void;
  onClose: () => void;
}

export function FreeTonightSheet({ visible, onShared, onClose }: FreeTonightSheetProps) {
  const { user, openAuthModal } = useAuth();
  const { cityShort } = useSchedule();
  const { showToast } = useToast();

  const [windowLabel, setWindowLabel] = useState<string>('Tonight until 10 PM');
  const [activity, setActivity] = useState<string>('Coffee');
  const [area, setArea] = useState<string>(cityShort || 'Omaha');
  const [busy, setBusy] = useState(false);

  const handleShare = async () => {
    if (!user) {
      onClose();
      openAuthModal('login');
      return;
    }

    const picked = WINDOWS.find((w) => w.label === windowLabel) || WINDOWS[1];
    const until = new Date(Date.now() + picked.hours * 60 * 60 * 1000).toISOString();
    setBusy(true);
    try {
      const { error } = await shareAvailability({
        activity,
        area: area.trim() || cityShort || 'Omaha',
        until,
      });
      if (error) {
        showToast(error.message || 'Could not update availability.');
        return;
      }
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onShared?.();
      onClose();
      showToast(`Free Tonight shared (${windowLabel})`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.header}>
        <Text style={styles.title}>Free Tonight (2 taps)</Text>
        <Pressable onPress={onClose} hitSlop={8}>
          <Text style={styles.cancel}>Cancel</Text>
        </Pressable>
      </View>

      <Text style={styles.subtitle}>
        Visible only to accepted friends. Auto-expires when the window ends.
      </Text>

      <View style={styles.chipWrap}>
        {ACTIVITIES.map((act) => {
          const active = activity === act;
          return (
            <Pressable
              key={act}
              onPress={() => setActivity(act)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{act}</Text>
            </Pressable>
          );
        })}
      </View>

      <TextInput
        style={styles.input}
        value={area}
        onChangeText={setArea}
        placeholder="Broad area (example: Midtown Omaha)"
        placeholderTextColor={COLORS.inkMuted}
        maxLength={60}
      />

      <View style={styles.options}>
        {WINDOWS.map((win) => {
          const active = windowLabel === win.label;
          return (
            <Pressable
              key={win.label}
              onPress={() => setWindowLabel(win.label)}
              style={[styles.optionBtn, active && styles.optionBtnActive]}
            >
              <Text style={[styles.optionText, active && styles.optionTextActive]}>
                {win.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable
        onPress={() => void handleShare()}
        disabled={busy}
        style={({ pressed }) => [styles.ctaBtn, busy && styles.disabled, pressed && styles.ctaBtnPressed]}
      >
        <Text style={styles.ctaText}>
          {busy
            ? 'Sharing...'
            : user
            ? 'Share with accepted friends'
            : 'Sign in to share availability'}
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
  subtitle: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
    lineHeight: 18,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.softFill,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  chipText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  chipTextActive: {
    color: COLORS.surface,
  },
  input: {
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    height: 42,
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.ink,
  },
  options: {
    gap: SPACING.sm,
  },
  optionBtn: {
    backgroundColor: COLORS.softFill,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  optionBtnActive: {
    backgroundColor: COLORS.sunSoft,
    borderColor: COLORS.sun,
  },
  optionText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  optionTextActive: {
    color: COLORS.sunPillText,
  },
  ctaBtn: {
    backgroundColor: COLORS.ink,
    borderRadius: RADII.lg,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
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
  disabled: {
    opacity: 0.65,
  },
});

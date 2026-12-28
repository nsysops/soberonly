import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandMark } from '@/components/BrandMark';
import { PinIcon } from '@/components/Icons';
import { COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';
import { useSchedule } from '@/context/ScheduleContext';

interface TopBarProps {
  onPressCityPill: () => void;
}

export function TopBar({ onPressCityPill }: TopBarProps) {
  const insets = useSafeAreaInsets();
  const { cityShort, travelZone, travelShortLabel, isOffline } = useSchedule();
  const pillText = travelZone && travelShortLabel ? `${cityShort} (${travelShortLabel})` : cityShort;

  return (
    <View style={styles.outer}>
      <View style={[styles.container, { paddingTop: Math.max(insets.top, SPACING.sm) + 4 }]}>
        <View style={styles.brandRow}>
          <BrandMark size={24} />
          <Text style={styles.wordmark} numberOfLines={1}>
            SoberOnly
          </Text>
        </View>

        <Pressable
          onPress={onPressCityPill}
          accessibilityRole="button"
          accessibilityLabel={`City and Travel Mode: ${pillText}`}
          style={({ pressed }) => [styles.cityPill, pressed && styles.cityPillPressed]}
        >
          <PinIcon size={13} color={COLORS.mint} strokeWidth={2.4} />
          <Text style={styles.cityPillText} numberOfLines={1}>
            {pillText}
          </Text>
        </Pressable>
      </View>

      {isOffline ? (
        <View style={styles.offlineBanner}>
          <Text style={styles.offlineText} numberOfLines={1}>
            Offline mode: showing cached Omaha schedule
          </Text>
          <View style={styles.offlinePill}>
            <Text style={styles.offlinePillText}>Cached</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    backgroundColor: COLORS.surface,
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingBottom: 10,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: SPACING.sm,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flexShrink: 0,
  },
  wordmark: {
    fontSize: 18,
    fontFamily: FONT_FAMILY.extraBoldItalic,
    fontWeight: '800',
    fontStyle: 'italic',
    color: COLORS.ink,
    letterSpacing: -0.3,
  },
  cityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.softFill,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: '52%',
  },
  cityPillPressed: {
    backgroundColor: COLORS.border,
  },
  cityPillText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.ink,
    flexShrink: 1,
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 8,
    backgroundColor: COLORS.goldSoft,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  offlineText: {
    flex: 1,
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.amberText,
  },
  offlinePill: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  offlinePillText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.amberText,
  },
});


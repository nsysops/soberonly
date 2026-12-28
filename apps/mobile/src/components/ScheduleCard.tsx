import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatTravelTime, type ScheduleItem } from '@soberonly/core';
import { CARD_SHADOW, COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

interface ScheduleCardProps {
  item: ScheduleItem;
  saved: boolean;
  sourceZone: string;
  travelZone: string;
  travelShortLabel: string;
  onToggleSave: (id: string) => void;
  onPress: (item: ScheduleItem) => void;
  onPressCalendar?: (item: ScheduleItem) => void;
}

function pillColorsForCat(cat: string): { bg: string; text: string } {
  if (cat === 'AA' || cat === 'NA' || cat === 'recovery') {
    return { bg: COLORS.skySoft, text: COLORS.skyDark };
  }
  if (cat === 'activity') {
    return { bg: COLORS.mintSoft, text: COLORS.mint };
  }
  return { bg: COLORS.sunSoft, text: COLORS.sunPillText };
}

// Flat .so-surface card matching soberonly-mobile-app-mockup.html Explore cards
export function ScheduleCard({
  item,
  saved,
  sourceZone,
  travelZone,
  travelShortLabel,
  onToggleSave,
  onPress,
  onPressCalendar,
}: ScheduleCardProps) {
  const pill = pillColorsForCat(item.cat);
  const travelPreview =
    travelZone && travelZone !== sourceZone && item.date && item.time
      ? formatTravelTime({
          isoDate: item.date,
          hhmm: item.time,
          sourceZone,
          targetZone: travelZone,
          targetCity: travelShortLabel,
        })
      : '';

  const locationParts = [item.place, item.address].filter(Boolean).join(', ');
  const locationLine = locationParts || item.city || '';

  return (
    <Pressable
      onPress={() => onPress(item)}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.topRow}>
        <View style={[styles.pill, { backgroundColor: pill.bg }]}>
          <Text style={[styles.pillText, { color: pill.text }]} numberOfLines={1}>
            {item.tag}
          </Text>
        </View>
        <Text style={styles.whenText} numberOfLines={1}>
          {item.when}
        </Text>
      </View>

      <View style={styles.body}>
        <Text style={styles.title}>{item.title}</Text>
        {locationLine ? (
          <Text style={styles.placeText} numberOfLines={1}>
            {locationLine}
          </Text>
        ) : null}
        {travelPreview ? (
          <Text style={styles.travelText}>{travelPreview}</Text>
        ) : null}
        {item.note ? (
          <Text style={styles.noteText} numberOfLines={3}>
            {item.note}
          </Text>
        ) : item.formats && item.formats.length > 0 ? (
          <Text style={styles.noteText} numberOfLines={2}>
            {item.formats.join(', ')}
          </Text>
        ) : null}
      </View>

      <View style={styles.actionsRow}>
        <Pressable
          onPress={() => onToggleSave(item.id)}
          hitSlop={4}
          style={({ pressed }) => [
            styles.actionBtn,
            saved ? styles.savedBtn : styles.saveBtn,
            pressed && styles.btnPressed,
          ]}
        >
          <Text style={[styles.actionText, saved ? styles.savedText : styles.saveText]}>
            {saved ? 'Saved in My Week' : 'Save to My Week'}
          </Text>
        </Pressable>

        {onPressCalendar ? (
          <Pressable
            onPress={() => onPressCalendar(item)}
            hitSlop={4}
            style={({ pressed }) => [styles.actionBtn, styles.outlineBtn, pressed && styles.outlinePressed]}
          >
            <Text style={styles.outlineText}>Add to Phone Calendar</Text>
          </Pressable>
        ) : item.url ? (
          <Pressable
            onPress={() => void Linking.openURL(item.url!)}
            hitSlop={4}
            style={({ pressed }) => [styles.actionBtn, styles.outlineBtn, pressed && styles.outlinePressed]}
          >
            <Text style={styles.outlineText}>Official source</Text>
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 10,
    ...CARD_SHADOW,
  },
  cardPressed: {
    backgroundColor: '#FAF9F5',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    maxWidth: '58%',
  },
  pillText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
  },
  whenText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.inkMuted,
    flexShrink: 1,
    textAlign: 'right',
  },
  body: {
    gap: 3,
  },
  title: {
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
    lineHeight: 20,
  },
  placeText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.medium,
    fontWeight: '500',
    color: COLORS.inkSecondary,
  },
  travelText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.sky,
  },
  noteText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
    lineHeight: 18,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  actionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.sm,
  },
  saveBtn: {
    backgroundColor: COLORS.ink,
  },
  savedBtn: {
    backgroundColor: COLORS.mintSoft,
  },
  outlineBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
  },
  btnPressed: {
    opacity: 0.88,
  },
  outlinePressed: {
    backgroundColor: COLORS.softFill,
  },
  actionText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
  },
  saveText: {
    color: COLORS.surface,
  },
  savedText: {
    color: COLORS.mint,
  },
  outlineText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.ink,
  },
});

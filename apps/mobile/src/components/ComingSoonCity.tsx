import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { ExternalLinkIcon } from '@/components/Icons';
import { useSchedule } from '@/context/ScheduleContext';
import { COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

interface ComingSoonCityProps {
  onOpenCityPicker: () => void;
}

export function ComingSoonCity({ onOpenCityPicker }: ComingSoonCityProps) {
  const { cityShort, cityContext, directories, setSelectedPlace } = useSchedule();

  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <Text style={styles.eyebrow}>Coming soon</Text>
        <Text style={styles.title}>{cityShort} is not live yet.</Text>
        <Text style={styles.body}>
          SoberOnly currently publishes verified local calendars for the Omaha metro area only. We never show events from another city by default.
        </Text>

        <View style={styles.actions}>
          {cityContext.nearby ? (
            <Pressable
              onPress={() => setSelectedPlace(cityContext.nearby!.name, cityContext.nearby!.state)}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>
                Browse {cityContext.nearby.name} (~{cityContext.nearby.miles} mi)
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => setSelectedPlace('Omaha', 'NE')}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>Switch to Omaha, NE</Text>
            </Pressable>
          )}

          <Pressable onPress={onOpenCityPicker} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>Change city</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.dirCard}>
        <Text style={styles.dirHeading}>{cityShort} recovery directories</Text>
        {directories.map((dir) => (
          <Pressable
            key={dir.url}
            onPress={() => void Linking.openURL(dir.url)}
            style={styles.dirRow}
          >
            <Text style={styles.dirLabel}>{dir.label}</Text>
            <ExternalLinkIcon size={14} color={COLORS.sky} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    padding: SPACING.lg,
    gap: SPACING.lg,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  eyebrow: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.sun,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  title: {
    fontSize: FONT_SIZE.xxl,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  body: {
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkSecondary,
    lineHeight: 21,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  primaryBtn: {
    backgroundColor: COLORS.sun,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 11,
  },
  primaryBtnText: {
    fontSize: FONT_SIZE.sm,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.surface,
  },
  secondaryBtn: {
    backgroundColor: COLORS.softFill,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 11,
  },
  secondaryBtnText: {
    fontSize: FONT_SIZE.sm,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  dirCard: {
    backgroundColor: COLORS.skySoft,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  dirHeading: {
    fontSize: FONT_SIZE.md,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  dirRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
  },
  dirLabel: {
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.skyDark,
  },
});

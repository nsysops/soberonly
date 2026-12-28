import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  LIVE_MARKETS,
  searchUsPlaces,
  US_STATES,
} from '@soberonly/core';
import { CheckIcon, ClockIcon, CloseIcon, PinIcon, SearchIcon } from '@/components/Icons';
import { TRAVEL_ZONES, useSchedule } from '@/context/ScheduleContext';
import { COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

interface CityTravelModalProps {
  visible: boolean;
  onClose: () => void;
}

export function CityTravelModal({ visible, onClose }: CityTravelModalProps) {
  const insets = useSafeAreaInsets();
  const {
    cityShort,
    selectedPlace,
    travelZone,
    setSelectedPlace,
    setTravelZone,
  } = useSchedule();

  const [query, setQuery] = useState('');
  const [manualState, setManualState] = useState('');

  const results = useMemo(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return [
        { name: 'Omaha', state: 'NE' },
        { name: 'Council Bluffs', state: 'IA' },
        { name: 'Bellevue', state: 'NE' },
        { name: 'Lincoln', state: 'NE' },
        { name: 'Des Moines', state: 'IA' },
        { name: 'Kansas City', state: 'MO' },
        { name: 'Denver', state: 'CO' },
        { name: 'Chicago', state: 'IL' },
      ];
    }
    const cleanState = US_STATES.includes(manualState.trim().toUpperCase())
      ? manualState.trim().toUpperCase()
      : '';
    return searchUsPlaces(trimmed, cleanState);
  }, [query, manualState]);

  const handlePickPlace = (name: string, stateCode: string) => {
    setSelectedPlace(name, stateCode);
    setQuery('');
    setManualState('');
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.container, { paddingTop: Math.max(insets.top, SPACING.lg) }]}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>Location and time</Text>
            <Text style={styles.title}>City and Travel Mode</Text>
          </View>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close City and Travel Mode"
            style={styles.closeBtn}
          >
            <CloseIcon size={20} color={COLORS.ink} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, SPACING.xl) }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <View style={styles.rowHeader}>
              <PinIcon size={16} color={COLORS.sun} />
              <Text style={styles.sectionTitle}>Choose your city</Text>
            </View>
            <Text style={styles.bodyText}>
              City lookup runs on your device. SoberOnly never sends GPS coordinates to a server. Live calendars cover the Omaha metro area only.
            </Text>

            <View style={styles.inputRow}>
              <View style={styles.searchWrap}>
                <SearchIcon size={16} color={COLORS.inkMuted} />
                <TextInput
                  style={styles.searchInput}
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search a US city"
                  placeholderTextColor={COLORS.inkMuted}
                  autoCapitalize="words"
                  autoCorrect={false}
                />
              </View>
              <TextInput
                style={styles.stateInput}
                value={manualState}
                onChangeText={(t) => setManualState(t.toUpperCase().slice(0, 2))}
                placeholder="ST"
                placeholderTextColor={COLORS.inkMuted}
                autoCapitalize="characters"
                maxLength={2}
              />
            </View>

            <View style={styles.list}>
              {results.map((item) => {
                const isSelected =
                  cityShort.toLowerCase() === item.name.toLowerCase() &&
                  selectedPlace.state.toUpperCase() === item.state.toUpperCase();
                const isLive = LIVE_MARKETS.some(
                  (m) =>
                    m.live &&
                    m.name.toLowerCase() === item.name.toLowerCase() &&
                    m.state.toUpperCase() === item.state.toUpperCase()
                ) || (item.state === 'IA' && item.name === 'Council Bluffs') || (item.state === 'NE' && item.name === 'Bellevue');

                return (
                  <Pressable
                    key={`${item.name}-${item.state}`}
                    onPress={() => handlePickPlace(item.name, item.state)}
                    style={[styles.optionRow, isSelected && styles.optionRowSelected]}
                  >
                    <View style={styles.optionTextWrap}>
                      <Text style={styles.optionTitle}>
                        {item.name}, {item.state}
                      </Text>
                      <Text style={[styles.optionMeta, isLive && styles.optionMetaLive]}>
                        {isLive ? 'Live schedule' : 'Coming soon (directories only)'}
                      </Text>
                    </View>
                    {isSelected ? <CheckIcon size={16} color={COLORS.mint} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.rowHeader}>
              <ClockIcon size={16} color={COLORS.sky} />
              <Text style={styles.sectionTitle}>Travel Mode timezone</Text>
            </View>
            <Text style={styles.bodyText}>
              Preview meeting and event times in another timezone while traveling. Original venue time always remains visible.
            </Text>

            <View style={styles.tzGrid}>
              {TRAVEL_ZONES.map((tz) => {
                const active = travelZone === tz.zone;
                return (
                  <Pressable
                    key={tz.label}
                    onPress={() => setTravelZone(tz.zone)}
                    style={[styles.tzRow, active && styles.tzRowActive]}
                  >
                    <View style={styles.tzTextWrap}>
                      <Text style={[styles.tzTitle, active && styles.tzTitleActive]}>{tz.label}</Text>
                      <Text style={styles.tzSub}>{tz.shortLabel}</Text>
                    </View>
                    {active ? <CheckIcon size={16} color={COLORS.sky} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.paper,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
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
    fontSize: FONT_SIZE.xl,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.softFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: SPACING.lg,
    gap: SPACING.lg,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  sectionTitle: {
    fontSize: FONT_SIZE.lg,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  bodyText: {
    fontSize: FONT_SIZE.sm,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkSecondary,
    lineHeight: 19,
  },
  inputRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  searchWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.ink,
  },
  stateInput: {
    width: 56,
    height: 44,
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.md,
    textAlign: 'center',
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.ink,
  },
  list: {
    gap: SPACING.xs,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  optionRowSelected: {
    backgroundColor: COLORS.mintSoft,
    borderColor: COLORS.mint,
  },
  optionTextWrap: {
    flex: 1,
    gap: 2,
  },
  optionTitle: {
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.ink,
  },
  optionMeta: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
  },
  optionMetaLive: {
    color: COLORS.mint,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
  },
  tzGrid: {
    gap: SPACING.xs,
  },
  tzRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tzRowActive: {
    backgroundColor: COLORS.skySoft,
    borderColor: COLORS.sky,
  },
  tzTextWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginRight: SPACING.sm,
  },
  tzTitle: {
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.medium,
    fontWeight: '500',
    color: COLORS.ink,
  },
  tzTitleActive: {
    color: COLORS.skyDark,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
  },
  tzSub: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
});

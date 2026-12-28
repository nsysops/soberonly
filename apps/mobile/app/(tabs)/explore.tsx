import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import {
  buildFilteredSchedule,
  localNowParts,
  type FormatFilter,
  type ScheduleCategory,
  type ScheduleItem,
  type SchedulePeriod,
} from '@soberonly/core';
import { CalendarHandoffSheet } from '@/components/CalendarHandoffSheet';
import { CityTravelModal } from '@/components/CityTravelModal';
import { ComingSoonCity } from '@/components/ComingSoonCity';
import { SearchIcon } from '@/components/Icons';
import { ScheduleCard } from '@/components/ScheduleCard';
import { ScheduleDetailModal } from '@/components/ScheduleDetailModal';
import { useCalendar } from '@/context/CalendarContext';
import { useSchedule } from '@/context/ScheduleContext';
import { useToast } from '@/context/ToastContext';
import { COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

const PERIODS: Array<[SchedulePeriod, string]> = [
  ['today', 'Today'],
  ['tonight', 'Tonight'],
  ['tomorrow', 'Tomorrow'],
  ['weekend', 'Weekend'],
  ['week', 'All week'],
  ['upcoming', 'Upcoming'],
];

const CATEGORIES: Array<[ScheduleCategory, string]> = [
  ['all', 'All'],
  ['outings', 'Outings & events'],
  ['social', 'Sober socials'],
  ['recovery', 'Recovery events'],
  ['activity', 'Activities'],
  ['AA', 'AA'],
  ['NA', 'NA'],
];

const FORMATS: Array<[FormatFilter, string]> = [
  ['', 'All formats'],
  ['open', 'Open or newcomer'],
  ['wheelchair', 'Wheelchair access'],
  ['online', 'Online option'],
  ['spanish', 'Spanish'],
];

export default function ExploreScreen() {
  const params = useLocalSearchParams<{ event?: string }>();
  const { showToast } = useToast();
  const { savedIds, toggleSaveItem } = useCalendar();
  const {
    meetings,
    events,
    filteredCount,
    cityContext,
    cityShort,
    cityZone,
    travelZone,
    travelShortLabel,
    freshnessLabel,
    freshnessTone,
    refreshing,
    refresh,
  } = useSchedule();

  const [period, setPeriod] = useState<SchedulePeriod>('today');
  const [category, setCategory] = useState<ScheduleCategory>('all');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(20);
  const [selectedItem, setSelectedItem] = useState<ScheduleItem | null>(null);
  const [calendarItem, setCalendarItem] = useState<ScheduleItem | null>(null);
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const handledEventRef = useRef('');

  const now = useMemo(() => localNowParts(cityZone), [cityZone, refreshing]);

  useEffect(() => {
    const incomingId = typeof params.event === 'string' ? params.event.trim() : '';
    if (!incomingId || incomingId === handledEventRef.current) return;
    const upcomingAll = buildFilteredSchedule({
      events,
      meetings,
      cityShort,
      timeZone: cityZone,
      period: 'upcoming',
      category: 'all',
      now,
    });
    const match = upcomingAll.find((item) => item.id === incomingId);
    if (match) {
      handledEventRef.current = incomingId;
      setSelectedItem(match);
    }
  }, [params.event, events, meetings, cityShort, cityZone, now]);

  const scheduleAll = useMemo(
    () =>
      buildFilteredSchedule({
        events,
        meetings,
        cityShort,
        timeZone: cityZone,
        period,
        category,
        formatFilter,
        search,
        now,
      }),
    [events, meetings, cityShort, cityZone, period, category, formatFilter, search, now]
  );

  const shown = useMemo(() => scheduleAll.slice(0, limit), [scheduleAll, limit]);
  const remaining = Math.max(0, scheduleAll.length - shown.length);

  if (cityContext.status !== 'live') {
    return (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={COLORS.sun} />
        }
      >
        <ComingSoonCity onOpenCityPicker={() => setCityPickerOpen(true)} />
        <CityTravelModal visible={cityPickerOpen} onClose={() => setCityPickerOpen(false)} />
      </ScrollView>
    );
  }

  const freshPillStyle =
    freshnessTone === 'live'
      ? { bg: COLORS.mintSoft, text: COLORS.mint }
      : { bg: COLORS.goldSoft, text: COLORS.amberText };

  const resetFilters = () => {
    setPeriod('week');
    setCategory('all');
    setFormatFilter('');
    setSearch('');
    setLimit(20);
  };

  const handleToggleSave = async (item: ScheduleItem) => {
    const res = await toggleSaveItem(item, cityZone);
    if (!res.saved) {
      showToast('Removed from My Week');
    } else if (res.synced) {
      showToast('Saved and synced to My Week');
    } else {
      showToast('Saved offline on this device');
    }
  };

  const handleToggleSaveById = (id: string) => {
    const found =
      (selectedItem?.id === id ? selectedItem : null) ||
      scheduleAll.find((i) => i.id === id);
    if (found) {
      void handleToggleSave(found);
    }
  };

  return (
    <View style={styles.screen}>
      <FlatList
        data={shown}
        keyExtractor={(item) => `${item.type}-${item.id}-${item.date}-${item.time}`}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={COLORS.sun} />
        }
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <View style={styles.topRow}>
              <View style={styles.headText}>
                <Text style={styles.pageTitle}>Explore {cityShort}</Text>
                <Text style={styles.pageSubtitle}>
                  Distinct labels for socials, meetings, and city outings.
                </Text>
              </View>
              <View style={[styles.freshPill, { backgroundColor: freshPillStyle.bg }]}>
                <Text style={[styles.freshPillText, { color: freshPillStyle.text }]}>
                  {freshnessLabel}
                </Text>
              </View>
            </View>

            <View style={styles.searchWrap}>
              <SearchIcon size={16} color={COLORS.inkMuted} />
              <TextInput
                style={styles.searchInput}
                value={search}
                onChangeText={(txt) => {
                  setSearch(txt);
                  setLimit(20);
                }}
                placeholder="Search event, meeting, venue, Spanish, online"
                placeholderTextColor={COLORS.inkMuted}
                clearButtonMode="while-editing"
              />
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsRow}
            >
              {PERIODS.map(([key, label]) => {
                const active = period === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => {
                      setPeriod(key);
                      setLimit(20);
                    }}
                    style={[styles.periodChip, active && styles.periodChipActive]}
                  >
                    <Text style={[styles.periodChipText, active && styles.periodChipTextActive]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsRow}
            >
              {CATEGORIES.map(([key, label]) => {
                const active = category === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => {
                      setCategory(key);
                      setLimit(20);
                    }}
                    style={[styles.catChip, active && styles.catChipActive]}
                  >
                    <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsRow}
            >
              {FORMATS.map(([key, label]) => {
                const active = formatFilter === key;
                return (
                  <Pressable
                    key={label}
                    onPress={() => {
                      setFormatFilter(key);
                      setLimit(20);
                    }}
                    style={[styles.fmtChip, active && styles.fmtChipActive]}
                  >
                    <Text style={[styles.fmtChipText, active && styles.fmtChipTextActive]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={styles.countText}>
              {scheduleAll.length} {scheduleAll.length === 1 ? 'listing' : 'listings'}
              {filteredCount > 0 ? ` (${filteredCount} mixed alcohol blocked)` : ''}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <ScheduleCard
            item={item}
            saved={savedIds.has(item.id)}
            sourceZone={cityZone}
            travelZone={travelZone}
            travelShortLabel={travelShortLabel}
            onToggleSave={() => void handleToggleSave(item)}
            onPress={setSelectedItem}
            onPressCalendar={setCalendarItem}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No matching listings</Text>
            <Text style={styles.emptyBody}>
              Try another period or switch category back to All. SoberOnly shows only verified entries.
            </Text>
            <Pressable onPress={resetFilters} style={styles.resetBtn}>
              <Text style={styles.resetBtnText}>Reset filters</Text>
            </Pressable>
          </View>
        }
        ListFooterComponent={
          remaining > 0 ? (
            <Pressable
              onPress={() => setLimit((prev) => prev + 20)}
              style={styles.showMoreBtn}
            >
              <Text style={styles.showMoreText}>Show more ({remaining} left)</Text>
            </Pressable>
          ) : undefined
        }
      />

      <CalendarHandoffSheet
        item={calendarItem}
        sourceZone={cityZone}
        isSaved={calendarItem ? savedIds.has(calendarItem.id) : false}
        onSaveItem={(item) => void handleToggleSave(item)}
        onClose={() => setCalendarItem(null)}
      />

      <ScheduleDetailModal
        item={selectedItem}
        saved={selectedItem ? savedIds.has(selectedItem.id) : false}
        sourceZone={cityZone}
        travelZone={travelZone}
        travelShortLabel={travelShortLabel}
        onToggleSave={handleToggleSaveById}
        onClose={() => setSelectedItem(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.paper,
  },
  listContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  separator: {
    height: 10,
  },
  headerBlock: {
    gap: 10,
    marginBottom: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  headText: {
    flex: 1,
    gap: 2,
  },
  pageTitle: {
    fontSize: FONT_SIZE.xl,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.3,
  },
  pageSubtitle: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
  },
  freshPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  freshPillText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    height: 40,
  },
  searchInput: {
    flex: 1,
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.ink,
  },
  chipsRow: {
    gap: 6,
    paddingVertical: 1,
  },
  periodChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.softFill,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  periodChipActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  periodChipText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  periodChipTextActive: {
    color: COLORS.surface,
  },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  catChipActive: {
    backgroundColor: COLORS.sunSoft,
    borderColor: COLORS.sun,
  },
  catChipText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  catChipTextActive: {
    color: COLORS.sunPillText,
  },
  fmtChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  fmtChipActive: {
    backgroundColor: COLORS.skySoft,
    borderColor: COLORS.sky,
  },
  fmtChipText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.medium,
    fontWeight: '500',
    color: COLORS.inkSecondary,
  },
  fmtChipTextActive: {
    color: COLORS.skyDark,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
  },
  countText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.medium,
    fontWeight: '500',
    color: COLORS.inkMuted,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
    textAlign: 'center',
  },
  emptyBody: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  resetBtn: {
    marginTop: 4,
    backgroundColor: COLORS.ink,
    borderRadius: RADII.sm,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  resetBtnText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.surface,
  },
  showMoreBtn: {
    marginTop: SPACING.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.md,
    paddingVertical: 11,
    alignItems: 'center',
  },
  showMoreText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
});

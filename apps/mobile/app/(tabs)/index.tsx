import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  buildFilteredSchedule,
  buildHeroHighlights,
  formatTravelTime,
  localNowParts,
  type ScheduleItem,
} from '@soberonly/core';
import { CalendarHandoffSheet } from '@/components/CalendarHandoffSheet';
import { CityTravelModal } from '@/components/CityTravelModal';
import { ComingSoonCity } from '@/components/ComingSoonCity';
import { FreeTonightSheet } from '@/components/FreeTonightSheet';
import { QuickSupportModal } from '@/components/QuickSupportModal';
import { ScheduleDetailModal } from '@/components/ScheduleDetailModal';
import { useCalendar } from '@/context/CalendarContext';
import { useSchedule } from '@/context/ScheduleContext';
import { useToast } from '@/context/ToastContext';
import { openNativeMaps } from '@/lib/nativeMaps';
import { buildPublicEventSharePayload, isShareablePublicEvent } from '@/lib/deepLinks';
import { CARD_SHADOW, COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

export default function TodayScreen() {
  const router = useRouter();
  const { showToast } = useToast();
  const { savedIds, toggleSaveItem } = useCalendar();
  const {
    meetings,
    events,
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

  const [selectedItem, setSelectedItem] = useState<ScheduleItem | null>(null);
  const [calendarItem, setCalendarItem] = useState<ScheduleItem | null>(null);
  const [supportOpen, setSupportOpen] = useState(false);
  const [freeOpen, setFreeOpen] = useState(false);
  const [cityPickerOpen, setCityPickerOpen] = useState(false);

  const now = useMemo(() => localNowParts(cityZone), [cityZone, refreshing]);

  const highlights = useMemo(
    () =>
      buildHeroHighlights({
        events,
        meetings,
        cityShort,
        timeZone: cityZone,
        now,
      }),
    [events, meetings, cityShort, cityZone, now]
  );

  const outingsPreview = useMemo(
    () =>
      buildFilteredSchedule({
        events,
        meetings,
        cityShort,
        timeZone: cityZone,
        period: 'upcoming',
        category: 'outings',
        now,
      }),
    [events, meetings, cityShort, cityZone, now]
  );

  const upcomingMeetings = useMemo(
    () =>
      buildFilteredSchedule({
        events: [],
        meetings,
        cityShort,
        timeZone: cityZone,
        period: 'today',
        category: 'all',
        now,
      }).filter((m) => (m.time || '00:00') >= now.hhmm),
    [meetings, cityShort, cityZone, now]
  );

  const nextOpenMeeting = useMemo(
    () =>
      upcomingMeetings.find((m) =>
        (m.formats || []).some((f) => /open|newcomer|beginner/i.test(f))
      ) ||
      upcomingMeetings[0] ||
      null,
    [upcomingMeetings]
  );

  const featuredItem: ScheduleItem | null =
    outingsPreview[0] || highlights.items[0] || null;

  if (cityContext.status !== 'live') {
    return (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={COLORS.sun} />
        }
      >
        <ComingSoonCity onOpenCityPicker={() => setCityPickerOpen(true)} />
        <CityTravelModal visible={cityPickerOpen} onClose={() => setCityPickerOpen(false)} />
      </ScrollView>
    );
  }

  const platformCal = Platform.OS === 'ios' ? 'Apple Calendar' : 'Google Calendar';
  const freshPillStyle =
    freshnessTone === 'live'
      ? { bg: COLORS.mintSoft, text: COLORS.mint }
      : { bg: COLORS.goldSoft, text: COLORS.amberText };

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
      (featuredItem?.id === id ? featuredItem : null) ||
      upcomingMeetings.find((m) => m.id === id) ||
      outingsPreview.find((e) => e.id === id);
    if (found) {
      void handleToggleSave(found);
    }
  };

  const handleShareFeatured = async (item: ScheduleItem) => {
    const payload = buildPublicEventSharePayload(item);
    if (!payload) {
      showToast('Only public sober events can be shared.');
      return;
    }
    try {
      await Share.share({ message: payload.message });
    } catch {
      // Ignore cancel
    }
  };

  const featuredTravel =
    featuredItem && travelZone && travelZone !== cityZone && featuredItem.date && featuredItem.time
      ? formatTravelTime({
          isoDate: featuredItem.date,
          hhmm: featuredItem.time,
          sourceZone: cityZone,
          targetZone: travelZone,
          targetCity: travelShortLabel,
        })
      : '';

  const featuredSaved = featuredItem ? savedIds.has(featuredItem.id) : false;

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={COLORS.sun} />
        }
      >
        <View style={styles.headRow}>
          <View style={styles.headText}>
            <Text style={styles.pageTitle}>{cityShort} Today</Text>
            <Text style={styles.pageSubtitle}>Sober plans and meetings in one calm view.</Text>
          </View>
          <View style={[styles.freshPill, { backgroundColor: freshPillStyle.bg }]}>
            <Text style={[styles.freshPillText, { color: freshPillStyle.text }]}>
              {freshnessLabel}
            </Text>
          </View>
        </View>

        <View style={styles.quickGrid}>
          <Pressable
            onPress={() => setFreeOpen(true)}
            style={({ pressed }) => [styles.quickCard, pressed && styles.cardPressed]}
          >
            <View style={[styles.miniPill, { backgroundColor: COLORS.sunSoft }]}>
              <Text style={[styles.miniPillText, { color: COLORS.sunPillText }]}>Quick</Text>
            </View>
            <Text style={styles.quickTitle}>Free Tonight</Text>
            <Text style={styles.quickSub}>2-tap friend share</Text>
          </Pressable>

          <Pressable
            onPress={() => setSupportOpen(true)}
            style={({ pressed }) => [styles.quickCard, pressed && styles.cardPressed]}
          >
            <View style={[styles.miniPill, { backgroundColor: COLORS.skySoft }]}>
              <Text style={[styles.miniPillText, { color: COLORS.skyDark }]}>Calm</Text>
            </View>
            <Text style={styles.quickTitle}>Quick Support</Text>
            <Text style={styles.quickSub}>Call friend or meeting</Text>
          </Pressable>
        </View>

        {featuredItem ? (
          <Pressable
            onPress={() => setSelectedItem(featuredItem)}
            style={({ pressed }) => [styles.featuredCard, pressed && styles.cardPressed]}
          >
            <View style={styles.cardTopRow}>
              <View
                style={[
                  styles.miniPill,
                  {
                    backgroundColor:
                      featuredItem.cat === 'activity'
                        ? COLORS.mintSoft
                        : featuredItem.isRecovery
                        ? COLORS.skySoft
                        : COLORS.sunSoft,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.miniPillText,
                    {
                      color:
                        featuredItem.cat === 'activity'
                          ? COLORS.mint
                          : featuredItem.isRecovery
                          ? COLORS.skyDark
                          : COLORS.sunPillText,
                    },
                  ]}
                >
                  {featuredItem.tag}
                </Text>
              </View>
              <Text style={styles.metaWhen}>{featuredItem.when}</Text>
            </View>

            <View style={styles.featuredBody}>
              <Text style={styles.featuredTitle}>{featuredItem.title}</Text>
              <Text style={styles.featuredPlace}>
                {[featuredItem.place, featuredItem.address].filter(Boolean).join(', ') || featuredItem.city}
              </Text>
              {featuredTravel ? (
                <Text style={styles.travelText}>{featuredTravel}</Text>
              ) : null}
              {featuredItem.note ? (
                <Text style={styles.featuredNote} numberOfLines={3}>
                  {featuredItem.note}
                </Text>
              ) : null}
            </View>

            <View style={styles.featuredActions}>
              <Pressable
                onPress={() => void handleToggleSave(featuredItem)}
                style={[
                  styles.featBtn,
                  featuredSaved ? styles.featBtnSun : styles.featBtnInk,
                ]}
              >
                <Text style={styles.featBtnLightText}>
                  {featuredSaved ? 'Saved' : 'Save'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  void openNativeMaps(featuredItem.place || featuredItem.title, featuredItem.address, featuredItem.city)
                }
                style={[styles.featBtn, styles.featBtnOutline]}
              >
                <Text style={styles.featBtnOutlineText}>Maps</Text>
              </Pressable>
              {isShareablePublicEvent(featuredItem) ? (
                <Pressable
                  onPress={() => void handleShareFeatured(featuredItem)}
                  style={[styles.featBtn, styles.featBtnOutline]}
                >
                  <Text style={styles.featBtnOutlineText}>Share</Text>
                </Pressable>
              ) : null}
            </View>
          </Pressable>
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              Pull down to refresh the schedule or open Explore to browse the full week.
            </Text>
          </View>
        )}

        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Tonight&apos;s {cityShort} Meetings</Text>
            <Pressable onPress={() => router.push('/(tabs)/explore')} hitSlop={8}>
              <Text style={styles.seeAll}>See all</Text>
            </Pressable>
          </View>

          {upcomingMeetings.length > 0 ? (
            <View style={styles.meetingList}>
              {upcomingMeetings.slice(0, 4).map((mtg, idx) => (
                <Pressable
                  key={`mtg-${mtg.id}-${mtg.date}`}
                  onPress={() => setSelectedItem(mtg)}
                  style={({ pressed }) => [styles.meetingCard, pressed && styles.cardPressed]}
                >
                  <View style={styles.meetingTop}>
                    <View style={styles.meetingTextWrap}>
                      <Text style={styles.meetingTitle}>{mtg.title}</Text>
                      <Text style={styles.meetingSub}>
                        {mtg.when}
                        {mtg.place ? ` at ${mtg.place}` : ''}
                        {mtg.address ? `, ${mtg.address}` : ''}
                      </Text>
                    </View>
                    <View style={[styles.miniPill, { backgroundColor: COLORS.skySoft }]}>
                      <Text style={[styles.miniPillText, { color: COLORS.skyDark }]}>
                        {mtg.cat}
                      </Text>
                    </View>
                  </View>

                  {idx === 0 ? (
                    <View style={styles.meetingActions}>
                      <Pressable
                        onPress={() => setCalendarItem(mtg)}
                        style={({ pressed }) => [styles.outlineChipBtn, pressed && styles.outlinePressed]}
                      >
                        <Text style={styles.outlineChipText}>Add to {platformCal}</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => void openNativeMaps(mtg.place || mtg.title, mtg.address, mtg.city)}
                        style={({ pressed }) => [styles.outlineChipBtn, pressed && styles.outlinePressed]}
                      >
                        <Text style={styles.outlineChipText}>Directions</Text>
                      </Pressable>
                    </View>
                  ) : mtg.formats && mtg.formats.length > 0 ? (
                    <Text style={styles.meetingFormats} numberOfLines={1}>
                      {mtg.formats.join(', ')}
                    </Text>
                  ) : null}
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                No remaining meetings are listed for today in {cityShort}. Check Explore for tomorrow.
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      <FreeTonightSheet visible={freeOpen} onClose={() => setFreeOpen(false)} />

      <QuickSupportModal
        visible={supportOpen}
        nextMeeting={nextOpenMeeting}
        onSelectMeeting={(item) => setSelectedItem(item)}
        onClose={() => setSupportOpen(false)}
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
  scrollContent: {
    padding: SPACING.lg,
    gap: 14,
    paddingBottom: SPACING.xxxl,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  headText: {
    flex: 1,
    gap: 2,
  },
  pageTitle: {
    fontSize: FONT_SIZE.xxl,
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
  quickGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  quickCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    gap: 4,
    ...CARD_SHADOW,
  },
  cardPressed: {
    backgroundColor: '#FAF9F5',
  },
  miniPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADII.pill,
  },
  miniPillText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
  },
  quickTitle: {
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
    marginTop: 2,
  },
  quickSub: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
  },
  featuredCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: 12,
    ...CARD_SHADOW,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  metaWhen: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  featuredBody: {
    gap: 4,
  },
  featuredTitle: {
    fontSize: FONT_SIZE.lg,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '800',
    color: COLORS.ink,
  },
  featuredPlace: {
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
  featuredNote: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
    lineHeight: 18,
  },
  featuredActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  featBtn: {
    flex: 1,
    borderRadius: RADII.md,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featBtnInk: {
    backgroundColor: COLORS.ink,
  },
  featBtnSun: {
    backgroundColor: COLORS.sun,
  },
  featBtnOutline: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
  },
  featBtnLightText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.surface,
  },
  featBtnOutlineText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  section: {
    gap: SPACING.sm,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  seeAll: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.sky,
  },
  meetingList: {
    gap: SPACING.sm,
  },
  meetingCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 8,
  },
  meetingTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  meetingTextWrap: {
    flex: 1,
    gap: 2,
  },
  meetingTitle: {
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  meetingSub: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
    lineHeight: 17,
  },
  meetingFormats: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
  },
  meetingActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  outlineChipBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  outlinePressed: {
    backgroundColor: COLORS.softFill,
  },
  outlineChipText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.ink,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
  },
  emptyText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkSecondary,
    lineHeight: 18,
  },
});

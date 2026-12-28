import React, { useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  buildFilteredSchedule,
  localNowParts,
  type ScheduleItem,
} from '@soberonly/core';
import { CalendarHandoffSheet } from '@/components/CalendarHandoffSheet';
import { CityTravelModal } from '@/components/CityTravelModal';
import { HomeGroupSheet } from '@/components/HomeGroupSheet';
import { PrivateNoteSheet } from '@/components/PrivateNoteSheet';
import { ScheduleDetailModal } from '@/components/ScheduleDetailModal';
import { useAuth } from '@/context/AuthContext';
import { useCalendar } from '@/context/CalendarContext';
import { usePrivacy } from '@/context/PrivacyContext';
import { useSchedule } from '@/context/ScheduleContext';
import { useToast } from '@/context/ToastContext';
import {
  authenticateForNotes,
  loadPrivateNotes,
  savePrivateNote,
} from '@/lib/privateNotes';
import { CARD_SHADOW, COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

export default function MyWeekScreen() {
  const router = useRouter();
  const { showToast } = useToast();
  const { user, openAuthModal } = useAuth();
  const { biometricLabel } = usePrivacy();
  const {
    savedIds,
    homeGroup,
    personalPlans,
    syncSummary,
    syncing,
    toggleSaveItem,
    saveHomeGroup,
    retrySyncNow,
  } = useCalendar();
  const {
    meetings,
    events,
    cityShort,
    cityZone,
    travelZone,
    travelShortLabel,
    timezonePrompt,
    acceptTimezonePrompt,
    dismissTimezonePrompt,
  } = useSchedule();

  const noteScope = user?.id || 'guest';
  const [selectedItem, setSelectedItem] = useState<ScheduleItem | null>(null);
  const [calendarItem, setCalendarItem] = useState<ScheduleItem | null>(null);
  const [travelModalOpen, setTravelModalOpen] = useState(false);
  const [homeGroupSheetOpen, setHomeGroupSheetOpen] = useState(false);
  const [notesUnlocked, setNotesUnlocked] = useState(false);
  const [homeGroupNote, setHomeGroupNote] = useState('');
  const [noteEditorOpen, setNoteEditorOpen] = useState(false);

  useEffect(() => {
    setNotesUnlocked(false);
    setNoteEditorOpen(false);
    void loadPrivateNotes(noteScope).then((map) => {
      setHomeGroupNote(map['home_group'] || '');
    });
  }, [noteScope]);

  // Automatically re-lock protected notes whenever app backgrounds.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        setNotesUnlocked(false);
        setNoteEditorOpen(false);
      }
    });
    return () => sub.remove();
  }, []);

  const savedListings = useMemo(() => {
    if (savedIds.size === 0) return [];
    const now = localNowParts(cityZone);
    const all = buildFilteredSchedule({
      events,
      meetings,
      cityShort,
      timeZone: cityZone,
      period: 'upcoming',
      category: 'all',
      now,
    });
    const seen = new Set<string>();
    return all.filter((item) => {
      if (!savedIds.has(item.id) || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [savedIds, events, meetings, cityShort, cityZone]);

  const isSynced = syncSummary.status === 'synced';
  const syncCardStyle = isSynced
    ? { bg: COLORS.mintSoft, text: COLORS.mint, badge: 'Synced' }
    : syncSummary.status === 'error'
    ? { bg: COLORS.errorBg, text: COLORS.errorText, badge: 'Sync error' }
    : syncSummary.status === 'pending'
    ? { bg: COLORS.goldSoft, text: COLORS.amberText, badge: 'Pending' }
    : { bg: COLORS.goldSoft, text: COLORS.amberText, badge: 'On device' };

  const handleRetrySync = async () => {
    const res = await retrySyncNow();
    if (res.remainingCount === 0) {
      showToast('Calendar synced with your account');
    } else {
      showToast(`${res.remainingCount} pending change(s) still queued`);
    }
  };

  const handleToggleNotesLock = async () => {
    if (notesUnlocked) {
      setNotesUnlocked(false);
      return;
    }
    const auth = await authenticateForNotes(biometricLabel);
    if (auth.ok) {
      setNotesUnlocked(true);
    }
    showToast(auth.message);
  };

  const handleSaveHomeGroupNote = async (text: string) => {
    const updated = await savePrivateNote(noteScope, 'home_group', text);
    setHomeGroupNote(updated['home_group'] || '');
    showToast(text.trim() ? 'Home Group note saved on device' : 'Private note deleted');
  };

  const handleSaveHomeGroup = async (label: string) => {
    const res = await saveHomeGroup(label, cityZone);
    if (!label.trim()) {
      showToast('Home Group cleared');
    } else if (res.synced) {
      showToast('Home Group saved and synced');
    } else {
      showToast('Home Group saved on this device');
    }
  };

  const handleToggleSaveById = (id: string) => {
    const found =
      (selectedItem?.id === id ? selectedItem : null) ||
      savedListings.find((i) => i.id === id);
    if (!found) return;
    void toggleSaveItem(found, cityZone).then((res) => {
      showToast(res.saved ? (res.synced ? 'Saved and synced' : 'Saved offline') : 'Removed from My Week');
    });
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.pageTitle}>My Week</Text>
          <Text style={styles.pageSubtitle}>
            Private calendar, Home Group, and protected notes.
          </Text>
        </View>

        {timezonePrompt.shouldPrompt ? (
          <View style={styles.tzPromptCard}>
            <Text style={styles.tzPromptTitle}>
              Phone clock detected in {timezonePrompt.displayName}
            </Text>
            <Text style={styles.tzPromptBody}>
              Detected on your device with zero GPS. Preview Omaha times in {timezonePrompt.shortLabel}?
            </Text>
            <View style={styles.tzPromptActions}>
              <Pressable
                onPress={() => {
                  acceptTimezonePrompt();
                  showToast(`Travel Mode active: ${timezonePrompt.shortLabel}`);
                }}
                style={styles.tzPromptPrimary}
              >
                <Text style={styles.tzPromptPrimaryText}>Turn on Travel Mode</Text>
              </Pressable>
              <Pressable onPress={dismissTimezonePrompt} style={styles.outlineSmallBtn}>
                <Text style={styles.outlineSmallText}>Keep Omaha time</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <View style={[styles.syncCard, { backgroundColor: syncCardStyle.bg }]}>
          <View style={styles.syncTop}>
            <Text style={[styles.syncTitle, { color: syncCardStyle.text }]}>
              {syncing ? 'Syncing your calendar...' : syncSummary.label}
            </Text>
            <View style={styles.syncBadge}>
              <Text style={[styles.syncBadgeText, { color: syncCardStyle.text }]}>
                {syncing ? 'Syncing' : syncCardStyle.badge}
              </Text>
            </View>
          </View>
          {syncSummary.detail ? (
            <Text style={[styles.syncDetail, { color: syncCardStyle.text }]}>
              {syncSummary.detail}
            </Text>
          ) : null}
          {!user ? (
            <Pressable onPress={() => openAuthModal('login')} style={styles.syncBtn}>
              <Text style={styles.syncBtnText}>Sign in to sync</Text>
            </Pressable>
          ) : syncSummary.canRetry ? (
            <Pressable
              onPress={() => void handleRetrySync()}
              disabled={syncing}
              style={styles.syncBtn}
            >
              <Text style={styles.syncBtnText}>{syncing ? 'Syncing...' : 'Retry sync now'}</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.travelCard}>
          <View style={styles.travelTextWrap}>
            <Text style={styles.travelTitle}>
              {travelZone ? `Travel Mode: ${travelShortLabel}` : 'Timezone check (no GPS)'}
            </Text>
            <Text style={styles.travelSub}>
              {travelZone
                ? 'Home Omaha friendships and saves stay intact.'
                : 'Preview an optional out-of-town timezone switch.'}
            </Text>
          </View>
          <Pressable
            onPress={() => setTravelModalOpen(true)}
            style={travelZone ? styles.inkSmallBtn : styles.outlineSmallBtn}
          >
            <Text style={travelZone ? styles.inkSmallText : styles.outlineSmallText}>
              {travelZone ? 'Change' : 'Preview'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.homeGroupCard}>
          <View style={styles.hgTop}>
            <View style={[styles.pill, { backgroundColor: COLORS.skySoft }]}>
              <Text style={[styles.pillText, { color: COLORS.skyDark }]}>
                Home Group (Private)
              </Text>
            </View>
            <Pressable onPress={() => setHomeGroupSheetOpen(true)} hitSlop={6}>
              <Text style={styles.calLink}>{homeGroup ? 'Edit' : 'Choose'}</Text>
            </Pressable>
          </View>

          <View style={styles.hgBody}>
            <Text style={styles.hgTitle}>{homeGroup || 'No Home Group selected'}</Text>
            <Text style={styles.hgSub}>
              {homeGroup
                ? 'Visible only to you. Never shared publicly.'
                : 'Pick your regular meeting to keep it pinned privately on this device.'}
            </Text>
          </View>

          <View style={styles.notesBox}>
            <View style={styles.notesTop}>
              <Text style={styles.notesTitle}>Protected Private Notes</Text>
              <Pressable onPress={() => void handleToggleNotesLock()} style={styles.notesBtn}>
                <Text style={styles.notesBtnText}>
                  {notesUnlocked ? 'Lock Notes' : `Unlock (${biometricLabel})`}
                </Text>
              </Pressable>
            </View>
            {notesUnlocked ? (
              <View style={styles.notesUnlockedWrap}>
                <Text style={styles.notesSub}>
                  {homeGroupNote || 'No private Home Group note saved yet.'}
                </Text>
                <Pressable onPress={() => setNoteEditorOpen(true)} style={styles.inkSmallBtn}>
                  <Text style={styles.inkSmallText}>
                    {homeGroupNote ? 'Edit note' : 'Add note'}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <Text style={styles.notesSub}>
                {homeGroupNote
                  ? `Notes hidden behind ${biometricLabel}. Tap Unlock to reveal on this device.`
                  : `Protected behind ${biometricLabel}. Tap Unlock to add a private note.`}
              </Text>
            )}
          </View>
        </View>

        {personalPlans.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Personal Plans ({personalPlans.length})</Text>
            <View style={styles.savedList}>
              {personalPlans.map((plan) => (
                <View key={plan.entryId} style={styles.savedRow}>
                  <View style={styles.savedText}>
                    <Text style={styles.savedTitle} numberOfLines={1}>
                      {plan.title}
                    </Text>
                    <Text style={styles.savedMeta} numberOfLines={1}>
                      {[plan.date, plan.time, plan.place].filter(Boolean).join(', ')}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Saved Plans ({savedListings.length})</Text>
          {savedListings.length > 0 ? (
            <View style={styles.savedList}>
              {savedListings.map((item) => (
                <Pressable
                  key={`saved-${item.id}`}
                  onPress={() => setSelectedItem(item)}
                  style={({ pressed }) => [styles.savedRow, pressed && styles.rowPressed]}
                >
                  <View style={styles.savedText}>
                    <Text style={styles.savedTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.savedMeta} numberOfLines={1}>
                      {item.when}
                      {item.place ? ` at ${item.place}` : ''}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setCalendarItem(item)}
                    style={({ pressed }) => [styles.outlineSmallBtn, pressed && styles.outlinePressed]}
                  >
                    <Text style={styles.outlineSmallText}>Remind</Text>
                  </Pressable>
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No saved plans yet</Text>
              <Text style={styles.emptyBody}>
                Tap Save on any meeting or outing in Today or Explore to keep it right here.
              </Text>
              <Pressable onPress={() => router.push('/(tabs)/explore')} style={styles.sunBtn}>
                <Text style={styles.sunBtnText}>Browse Explore</Text>
              </Pressable>
            </View>
          )}
        </View>
      </ScrollView>

      <CityTravelModal visible={travelModalOpen} onClose={() => setTravelModalOpen(false)} />

      <HomeGroupSheet
        visible={homeGroupSheetOpen}
        currentHomeGroup={homeGroup}
        meetings={meetings}
        onSave={(label) => void handleSaveHomeGroup(label)}
        onClose={() => setHomeGroupSheetOpen(false)}
      />

      <PrivateNoteSheet
        visible={noteEditorOpen}
        title="Home Group Note"
        initialNote={homeGroupNote}
        onSave={(txt) => void handleSaveHomeGroupNote(txt)}
        onClose={() => setNoteEditorOpen(false)}
      />

      <CalendarHandoffSheet
        item={calendarItem}
        sourceZone={cityZone}
        isSaved={calendarItem ? savedIds.has(calendarItem.id) : false}
        onSaveItem={(item) => void toggleSaveItem(item, cityZone)}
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
  content: {
    padding: SPACING.lg,
    gap: 14,
    paddingBottom: SPACING.xxxl,
  },
  header: {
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
  tzPromptCard: {
    backgroundColor: COLORS.skySoft,
    borderWidth: 1,
    borderColor: COLORS.sky,
    borderRadius: RADII.lg,
    padding: 14,
    gap: 8,
  },
  tzPromptTitle: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.skyDark,
  },
  tzPromptBody: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkSecondary,
    lineHeight: 17,
  },
  tzPromptActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  tzPromptPrimary: {
    backgroundColor: COLORS.sky,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  tzPromptPrimaryText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.surface,
  },
  syncCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 8,
  },
  syncTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  syncTitle: {
    flex: 1,
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    lineHeight: 17,
  },
  syncBadge: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  syncBadgeText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
  },
  syncDetail: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    lineHeight: 17,
  },
  syncBtn: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.ink,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  syncBtnText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.surface,
  },
  travelCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    ...CARD_SHADOW,
  },
  travelTextWrap: {
    flex: 1,
    gap: 2,
  },
  travelTitle: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  travelSub: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
    lineHeight: 17,
  },
  homeGroupCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: 10,
    ...CARD_SHADOW,
  },
  hgTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  pillText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
  },
  calLink: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.sky,
  },
  hgBody: {
    gap: 2,
  },
  hgTitle: {
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  hgSub: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
    lineHeight: 17,
  },
  notesBox: {
    backgroundColor: COLORS.softFill,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: 12,
    gap: 8,
  },
  notesTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  notesTitle: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  notesBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  notesBtnText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  notesUnlockedWrap: {
    gap: 8,
    alignItems: 'flex-start',
  },
  notesSub: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkSecondary,
    lineHeight: 17,
  },
  section: {
    gap: SPACING.sm,
  },
  sectionTitle: {
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  savedList: {
    gap: SPACING.sm,
  },
  savedRow: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  rowPressed: {
    backgroundColor: '#FAF9F5',
  },
  savedText: {
    flex: 1,
    gap: 2,
  },
  savedTitle: {
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  savedMeta: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
  },
  inkSmallBtn: {
    backgroundColor: COLORS.ink,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  inkSmallText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.surface,
  },
  outlineSmallBtn: {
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
  outlineSmallText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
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
  },
  emptyBody: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  sunBtn: {
    marginTop: 4,
    backgroundColor: COLORS.sun,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.xl,
    paddingVertical: 10,
  },
  sunBtnText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.surface,
  },
});

import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { buildFilteredSchedule, localNowParts } from '@soberonly/core';
import { DiscreetIconPreview } from '@/components/BrandMark';
import { DeleteAccountSheet } from '@/components/DeleteAccountSheet';
import { FounderDeskModal } from '@/components/FounderDeskModal';
import { BookmarkIcon } from '@/components/Icons';
import { LegalSheet, type LegalTab } from '@/components/LegalSheet';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { useAuth } from '@/context/AuthContext';
import { useCalendar } from '@/context/CalendarContext';
import { usePrivacy } from '@/context/PrivacyContext';
import { useSchedule } from '@/context/ScheduleContext';
import { useToast } from '@/context/ToastContext';
import {
  DISCREET_APP_ICONS,
  loadSelectedAppIcon,
  selectDiscreetAppIcon,
  type DiscreetIconId,
} from '@/lib/appIcon';
import {
  exportAccountData,
  saveMemberProfile,
  signOutOtherSessions,
} from '@/lib/memberApi';
import {
  loadReadingBookmarks,
  OFFICIAL_READING_SHELF,
  toggleReadingBookmark,
} from '@/lib/readingShelf';
import { buildWidgetSnapshot, DEFAULT_WIDGET_PREFS, type WidgetPrefs } from '@/lib/widgetBridge';
import { loadWidgetPrefs, saveWidgetPrefs } from '@/lib/widgetPrefs';
import { CARD_SHADOW, COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

export default function MeScreen() {
  const { showToast } = useToast();
  const { user, membership, profile, openAuthModal, signOut, refreshMember } = useAuth();
  const { savedIds } = useCalendar();
  const { meetings, events, cityShort, cityZone } = useSchedule();
  const {
    biometricLabel,
    biometricLockEnabled,
    appSwitcherBlurEnabled,
    redactedPushEnabled,
    setBiometricLockEnabled,
    setAppSwitcherBlurEnabled,
    setRedactedPushEnabled,
  } = usePrivacy();

  const [selectedIcon, setSelectedIcon] = useState<DiscreetIconId>('classic_sun');
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [widgetPrefs, setWidgetPrefs] = useState<WidgetPrefs>(DEFAULT_WIDGET_PREFS);
  const [founderDeskOpen, setFounderDeskOpen] = useState(false);
  const [deleteSheetOpen, setDeleteSheetOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab | null>(null);

  useEffect(() => {
    void loadSelectedAppIcon().then(setSelectedIcon);
    void loadReadingBookmarks().then(setBookmarks);
    void loadWidgetPrefs().then(setWidgetPrefs);
  }, []);

  const nextSavedPlan = useMemo(() => {
    if (savedIds.size === 0) return null;
    const now = localNowParts(cityZone);
    const list = buildFilteredSchedule({
      events,
      meetings,
      cityShort,
      timeZone: cityZone,
      period: 'upcoming',
      category: 'all',
      now,
    });
    return list.find((item) => savedIds.has(item.id)) || null;
  }, [savedIds, events, meetings, cityShort, cityZone]);

  const widgetSnapshot = useMemo(
    () =>
      buildWidgetSnapshot({
        nextPlan: nextSavedPlan
          ? {
              title: nextSavedPlan.title,
              when: nextSavedPlan.when,
              time: nextSavedPlan.time,
              place: nextSavedPlan.place,
            }
          : null,
        discreetMode: widgetPrefs.discreetMode,
        showDayCounter: widgetPrefs.showDayCounter,
        daysSober: null,
      }),
    [nextSavedPlan, widgetPrefs]
  );

  const activeIcon =
    DISCREET_APP_ICONS.find((i) => i.id === selectedIcon) || DISCREET_APP_ICONS[0];

  const isFounder = Boolean(membership?.founder);
  const hasFounding = Boolean(membership?.founding_member);
  const hasTester = Boolean(membership?.tester);
  const hasOriginal = Boolean(membership?.original_tester);

  const handleToggleLock = async (next: boolean) => {
    const result = await setBiometricLockEnabled(next);
    showToast(result.message);
  };

  const handleToggleBlur = async (next: boolean) => {
    await setAppSwitcherBlurEnabled(next);
    showToast(next ? 'App-switcher blur turned on' : 'App-switcher blur turned off');
  };

  const handleToggleRedactedPush = async (next: boolean) => {
    await setRedactedPushEnabled(next);
    showToast(next ? 'Redacted lock-screen push turned on' : 'Redacted lock-screen push turned off');
  };

  const handleSelectIcon = async (iconId: DiscreetIconId) => {
    const result = await selectDiscreetAppIcon(iconId);
    if (result.saved) setSelectedIcon(iconId);
    showToast(result.message);
  };

  const handleToggleBookmark = async (id: string, label: string) => {
    const next = await toggleReadingBookmark(id);
    setBookmarks(next);
    showToast(next.includes(id) ? `Bookmarked ${label}` : `Removed ${label} bookmark`);
  };

  const handleUpdateWidgetPrefs = async (patch: Partial<WidgetPrefs>) => {
    const next = { ...widgetPrefs, ...patch };
    setWidgetPrefs(next);
    await saveWidgetPrefs(next);
    showToast(
      patch.discreetMode !== undefined
        ? next.discreetMode
          ? 'Widget Discreet Mode turned on'
          : 'Widget Discreet Mode turned off'
        : next.showDayCounter
        ? 'Private day counter opted in for widgets'
        : 'Private day counter hidden on widgets'
    );
  };

  const handleBadgeToggle = async (
    field: 'show_founding' | 'show_tester' | 'show_original',
    nextVal: boolean
  ) => {
    if (!user) return;
    const handle = String(profile?.handle || '').trim();
    if (!handle) {
      showToast('Set your handle on soberonly.com/app/ before updating badge visibility.');
      return;
    }
    const res = await saveMemberProfile(
      user.id,
      {
        handle,
        display_name: String(profile?.display_name || ''),
        city: String(profile?.city || cityShort),
        bio: String(profile?.bio || ''),
        interests: Array.isArray(profile?.interests) ? (profile.interests as string[]) : [],
        discoverable: Boolean(profile?.discoverable),
        show_founding: field === 'show_founding' ? nextVal : profile?.show_founding !== false,
        show_tester: field === 'show_tester' ? nextVal : profile?.show_tester !== false,
        show_original: field === 'show_original' ? nextVal : Boolean(profile?.show_original),
      },
      {
        sobriety_date: typeof profile?.sobriety_date === 'string' ? profile.sobriety_date : null,
        display_mode: profile?.display_mode === 'date' ? 'date' : 'duration',
        sobriety_visibility:
          profile?.sobriety_visibility === 'friends' || profile?.sobriety_visibility === 'members'
            ? profile.sobriety_visibility
            : 'private',
        sharing_confirmed_at:
          typeof profile?.sharing_confirmed_at === 'string' ? profile.sharing_confirmed_at : null,
      }
    );
    if (!res.ok) return showToast(res.error?.message || 'Could not save badge preference.');
    await refreshMember();
    showToast('Badge visibility updated');
  };

  const handleOpenFounderDesk = async () => {
    if (!isFounder) return;
    const auth = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock Founder Desk',
      fallbackLabel: 'Use passcode',
      disableDeviceFallback: false,
    }).catch(() => ({ success: false as const }));
    if (!auth.success) {
      showToast(`${biometricLabel} verification canceled. Founder Desk remains locked.`);
      return;
    }
    setFounderDeskOpen(true);
  };

  const handleExportData = async () => {
    const { data, error } = await exportAccountData();
    if (error || !data) return showToast(error?.message || 'Could not export account data.');
    try {
      await Share.share({
        title: 'SoberOnly personal export',
        message: JSON.stringify(data, null, 2),
      });
    } catch {
      // Ignore cancel
    }
  };

  const handleSignOutOthers = async () => {
    const { error } = await signOutOtherSessions();
    showToast(error ? error.message : 'Signed out of other devices.');
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.pageTitle}>Me and Privacy</Text>
        <Text style={styles.pageSubtitle}>
          Defaults stay private until you choose to share.
        </Text>
      </View>

      <View style={styles.pillStrip}>
        <View style={styles.softPill}>
          <Text style={styles.softPillText}>Discovery: Off</Text>
        </View>
        <View style={styles.softPill}>
          <Text style={styles.softPillText}>Sobriety date: Private</Text>
        </View>
        <View style={styles.softPill}>
          <Text style={styles.softPillText}>No background GPS</Text>
        </View>
        {hasFounding ? (
          <View style={styles.goldPill}>
            <Text style={styles.goldPillText}>Founding Member</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Account</Text>
        {user ? (
          <View style={styles.accountBody}>
            <Text style={styles.accountEmail}>{user.email}</Text>
            <Text style={styles.accountMeta}>
              {membership?.is_active ? 'Active SoberOnly member' : 'Signed in'}
            </Text>
            <Pressable
              onPress={() => void signOut()}
              style={({ pressed }) => [styles.outlineFullBtn, pressed && styles.outlinePressed]}
            >
              <Text style={styles.outlineFullText}>Sign out</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.accountBody}>
            <Text style={styles.bodyText}>
              Browse Omaha meetings without an account. Sign in to sync your week and connect with accepted friends.
            </Text>
            <View style={styles.btnRow}>
              <Pressable onPress={() => openAuthModal('login')} style={styles.sunBtn}>
                <Text style={styles.sunBtnText}>Sign in</Text>
              </Pressable>
              <Pressable onPress={() => openAuthModal('join')} style={styles.outlineFlexBtn}>
                <Text style={styles.outlineFullText}>Join</Text>
              </Pressable>
            </View>
            <Pressable onPress={() => openAuthModal('reset')} hitSlop={6}>
              <Text style={styles.linkText}>Reset password</Text>
            </Pressable>
          </View>
        )}
      </View>

      {user && (hasFounding || hasTester || hasOriginal) ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Badge Visibility</Text>
          {hasFounding ? (
            <View style={styles.toggleRow}>
              <View style={styles.toggleText}>
                <Text style={styles.toggleTitle}>Founding Member badge</Text>
                <Text style={styles.toggleSub}>Show on your member card</Text>
              </View>
              <ToggleSwitch
                value={profile?.show_founding !== false}
                onValueChange={(v) => void handleBadgeToggle('show_founding', v)}
                accessibilityLabel="Show Founding Member badge"
              />
            </View>
          ) : null}
          {hasTester ? (
            <View style={styles.toggleRow}>
              <View style={styles.toggleText}>
                <Text style={styles.toggleTitle}>Beta Tester badge</Text>
                <Text style={styles.toggleSub}>Show on your member card</Text>
              </View>
              <ToggleSwitch
                value={profile?.show_tester !== false}
                onValueChange={(v) => void handleBadgeToggle('show_tester', v)}
                accessibilityLabel="Show Beta Tester badge"
              />
            </View>
          ) : null}
          {hasOriginal ? (
            <View style={styles.toggleRow}>
              <View style={styles.toggleText}>
                <Text style={styles.toggleTitle}>Original Tester badge</Text>
                <Text style={styles.toggleSub}>Show on your member card</Text>
              </View>
              <ToggleSwitch
                value={Boolean(profile?.show_original)}
                onValueChange={(v) => void handleBadgeToggle('show_original', v)}
                accessibilityLabel="Show Original Tester badge"
              />
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Native Privacy and Discretion</Text>

        <View style={styles.toggleRow}>
          <View style={styles.toggleText}>
            <Text style={styles.toggleTitle}>Biometric Lock ({biometricLabel})</Text>
            <Text style={styles.toggleSub}>Require unlock when reopening app</Text>
          </View>
          <ToggleSwitch
            value={biometricLockEnabled}
            onValueChange={(val) => void handleToggleLock(val)}
            accessibilityLabel={`Biometric Lock (${biometricLabel})`}
          />
        </View>

        <View style={styles.toggleRow}>
          <View style={styles.toggleText}>
            <Text style={styles.toggleTitle}>App-Switcher Blur</Text>
            <Text style={styles.toggleSub}>Hide screen inside recent apps tray</Text>
          </View>
          <ToggleSwitch
            value={appSwitcherBlurEnabled}
            onValueChange={(val) => void handleToggleBlur(val)}
            accessibilityLabel="App-Switcher Blur"
          />
        </View>

        <View style={styles.toggleRow}>
          <View style={styles.toggleText}>
            <Text style={styles.toggleTitle}>Redacted Push Alerts</Text>
            <Text style={styles.toggleSub}>Generic text on locked screen</Text>
          </View>
          <ToggleSwitch
            value={redactedPushEnabled}
            onValueChange={(val) => void handleToggleRedactedPush(val)}
            accessibilityLabel="Redacted Push Alerts"
          />
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeadRow}>
          <Text style={styles.cardTitle}>Alternate App Icon</Text>
          <Text style={styles.activeLabel}>Active: {activeIcon.label}</Text>
        </View>

        <View style={styles.iconGrid}>
          {DISCREET_APP_ICONS.map((icon) => {
            const active = selectedIcon === icon.id;
            const shortName = icon.label.split(' ')[0];
            return (
              <Pressable
                key={icon.id}
                onPress={() => void handleSelectIcon(icon.id)}
                style={[styles.iconTile, active && styles.iconTileActive]}
              >
                <DiscreetIconPreview iconId={icon.id} size={48} />
                <Text style={styles.iconTileLabel} numberOfLines={1}>
                  {shortName}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Home and Lock Screen Widgets</Text>
        <View style={styles.toggleRow}>
          <View style={styles.toggleText}>
            <Text style={styles.toggleTitle}>Discreet Mode (Default)</Text>
            <Text style={styles.toggleSub}>Hide meeting names and venues on widgets</Text>
          </View>
          <ToggleSwitch
            value={widgetPrefs.discreetMode}
            onValueChange={(val) => void handleUpdateWidgetPrefs({ discreetMode: val })}
            accessibilityLabel="Widget Discreet Mode"
          />
        </View>

        <View style={styles.toggleRow}>
          <View style={styles.toggleText}>
            <Text style={styles.toggleTitle}>Private Day Counter</Text>
            <Text style={styles.toggleSub}>Opt-in only when Discreet Mode is off</Text>
          </View>
          <ToggleSwitch
            value={widgetPrefs.showDayCounter}
            onValueChange={(val) => void handleUpdateWidgetPrefs({ showDayCounter: val })}
            accessibilityLabel="Private Day Counter Widget"
          />
        </View>

        <View style={styles.widgetPreviewRow}>
          <View style={styles.widgetTile}>
            <Text style={[styles.widgetLabel, { color: COLORS.sun }]}>
              {widgetSnapshot.planHeader}
            </Text>
            <Text style={styles.widgetValue} numberOfLines={1}>
              {widgetSnapshot.planTitle}
            </Text>
            <Text style={styles.widgetSub} numberOfLines={1}>
              {widgetSnapshot.planDetail}
            </Text>
          </View>
          <View style={styles.widgetTile}>
            <Text style={[styles.widgetLabel, { color: COLORS.mint }]}>
              {widgetSnapshot.counterHeader}
            </Text>
            <Text style={styles.widgetValue} numberOfLines={1}>
              {widgetSnapshot.counterTitle}
            </Text>
            <Text style={styles.widgetSub} numberOfLines={1}>
              {widgetSnapshot.counterDetail}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeadRow}>
          <Text style={styles.cardTitle}>Reading Shelf</Text>
          <View style={styles.mintPill}>
            <Text style={styles.mintPillText}>
              {bookmarks.length} {bookmarks.length === 1 ? 'bookmark' : 'bookmarks'}
            </Text>
          </View>
        </View>
        <Text style={styles.bodyText}>
          Direct links to official literature with private on-device bookmarks. No unlicensed bundled books.
        </Text>
        <View style={styles.shelfList}>
          {OFFICIAL_READING_SHELF.map((item) => {
            const isBookmarked = bookmarks.includes(item.id);
            return (
              <View key={item.id} style={styles.shelfRow}>
                <Pressable
                  onPress={() => void Linking.openURL(item.url)}
                  style={styles.shelfTextWrap}
                >
                  <Text style={styles.shelfTitle}>{item.label}</Text>
                  <Text style={styles.shelfNote}>{item.note}</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleToggleBookmark(item.id, item.label)}
                  hitSlop={6}
                  style={[styles.bookmarkBtn, isBookmarked && styles.bookmarkBtnActive]}
                  accessibilityLabel={`${isBookmarked ? 'Remove bookmark for' : 'Bookmark'} ${item.label}`}
                >
                  <BookmarkIcon
                    size={15}
                    color={isBookmarked ? COLORS.mint : COLORS.inkMuted}
                    filled={isBookmarked}
                  />
                </Pressable>
              </View>
            );
          })}
        </View>
      </View>

      {isFounder ? (
        <View style={styles.card}>
          <View style={styles.cardHeadRow}>
            <Text style={styles.cardTitle}>Founder Desk</Text>
            <View style={styles.goldPill}>
              <Text style={styles.goldPillText}>Owner only</Text>
            </View>
          </View>
          <Text style={styles.bodyText}>
            Biometric-gated triage for source health, safety reports, appeals, founding codes, and organizer reviews.
          </Text>
          <Pressable
            onPress={() => void handleOpenFounderDesk()}
            style={({ pressed }) => [styles.inkFullBtn, pressed && styles.outlinePressed]}
          >
            <Text style={styles.sunBtnText}>Open Founder Desk ({biometricLabel})</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Account Controls</Text>
        <View style={styles.controlsList}>
          {user ? (
            <>
              <Pressable
                onPress={() => void handleExportData()}
                style={({ pressed }) => [styles.outlineFullBtn, pressed && styles.outlinePressed]}
              >
                <Text style={styles.outlineFullText}>Export personal data</Text>
              </Pressable>
              <Pressable
                onPress={() => void handleSignOutOthers()}
                style={({ pressed }) => [styles.outlineFullBtn, pressed && styles.outlinePressed]}
              >
                <Text style={styles.outlineFullText}>Sign out other devices</Text>
              </Pressable>
              {!isFounder ? (
                <Pressable
                  onPress={() => setDeleteSheetOpen(true)}
                  style={styles.deletePillBtn}
                >
                  <Text style={styles.deletePillText}>Request account deletion</Text>
                </Pressable>
              ) : null}
            </>
          ) : null}
          <Pressable
            onPress={() => setLegalTab('guidelines')}
            style={({ pressed }) => [styles.outlineFullBtn, pressed && styles.outlinePressed]}
          >
            <Text style={styles.outlineFullText}>Community guidelines</Text>
          </Pressable>
          <Pressable
            onPress={() => setLegalTab('privacy')}
            style={({ pressed }) => [styles.outlineFullBtn, pressed && styles.outlinePressed]}
          >
            <Text style={styles.outlineFullText}>Privacy notice</Text>
          </Pressable>
        </View>
        <Text style={styles.versionText}>SoberOnly version 1.0.0</Text>
      </View>

      {isFounder ? (
        <FounderDeskModal visible={founderDeskOpen} onClose={() => setFounderDeskOpen(false)} />
      ) : null}

      <DeleteAccountSheet visible={deleteSheetOpen} onClose={() => setDeleteSheetOpen(false)} />
      <LegalSheet
        visible={legalTab !== null}
        initialTab={legalTab ?? 'guidelines'}
        onClose={() => setLegalTab(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.paper },
  content: { padding: SPACING.lg, gap: 14, paddingBottom: SPACING.xxxl },
  header: { gap: 2 },
  pageTitle: {
    fontSize: FONT_SIZE.xl,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.3,
  },
  pageSubtitle: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.regular, color: COLORS.inkMuted },
  pillStrip: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  softPill: { backgroundColor: COLORS.softFill, borderRadius: RADII.pill, paddingHorizontal: 10, paddingVertical: 5 },
  softPillText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.semiBold, fontWeight: '600', color: COLORS.inkSecondary },
  goldPill: { backgroundColor: COLORS.goldSoft, borderRadius: RADII.pill, paddingHorizontal: 10, paddingVertical: 5 },
  goldPillText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.amberText },
  mintPill: { backgroundColor: COLORS.mintSoft, borderRadius: RADII.pill, paddingHorizontal: 8, paddingVertical: 3 },
  mintPillText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.mint },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: 12,
    ...CARD_SHADOW,
  },
  cardHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  cardTitle: { fontSize: FONT_SIZE.base, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.ink },
  activeLabel: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.semiBold, fontWeight: '600', color: COLORS.inkMuted },
  accountBody: { gap: 8 },
  accountEmail: { fontSize: FONT_SIZE.base, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.ink },
  accountMeta: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.semiBold, fontWeight: '600', color: COLORS.mint },
  bodyText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.regular, color: COLORS.inkMuted, lineHeight: 18 },
  btnRow: { flexDirection: 'row', gap: SPACING.sm },
  sunBtn: { flex: 1, backgroundColor: COLORS.sun, borderRadius: RADII.md, paddingVertical: 11, alignItems: 'center' },
  inkFullBtn: { backgroundColor: COLORS.ink, borderRadius: RADII.md, paddingVertical: 11, alignItems: 'center' },
  sunBtnText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.surface },
  outlineFlexBtn: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.md,
    paddingVertical: 11,
    alignItems: 'center',
  },
  outlineFullBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.md,
    paddingVertical: 10,
    alignItems: 'center',
  },
  outlinePressed: { backgroundColor: COLORS.softFill },
  outlineFullText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.semiBold, fontWeight: '600', color: COLORS.ink },
  deletePillBtn: {
    backgroundColor: COLORS.sunSoft,
    borderRadius: RADII.md,
    paddingVertical: 10,
    alignItems: 'center',
  },
  deletePillText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.sunPillText },
  linkText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.semiBold, fontWeight: '600', color: COLORS.sky, alignSelf: 'flex-start' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.md },
  toggleText: { flex: 1, gap: 1 },
  toggleTitle: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.ink },
  toggleSub: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.regular, color: COLORS.inkMuted },
  iconGrid: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  iconTile: {
    flex: 1,
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  iconTileActive: { borderColor: COLORS.sun },
  iconTileLabel: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.semiBold, fontWeight: '600', color: COLORS.inkSecondary, textAlign: 'center' },
  widgetPreviewRow: { flexDirection: 'row', gap: 10 },
  widgetTile: {
    flex: 1,
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.lg,
    padding: 12,
    gap: 3,
  },
  widgetLabel: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700' },
  widgetValue: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '800', color: COLORS.ink },
  widgetSub: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.regular, color: COLORS.inkMuted },
  shelfList: { gap: SPACING.sm },
  shelfRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  shelfTextWrap: { flex: 1, gap: 1 },
  shelfTitle: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.ink },
  shelfNote: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.regular, color: COLORS.inkMuted },
  bookmarkBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookmarkBtnActive: { backgroundColor: COLORS.mintSoft, borderColor: COLORS.mint },
  controlsList: { gap: SPACING.sm },
  versionText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.regular, color: COLORS.inkMuted },
});

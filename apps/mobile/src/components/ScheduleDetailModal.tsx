import React, { useEffect, useState } from 'react';
import { AppState, Linking, Modal, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatTravelTime, type ScheduleItem } from '@soberonly/core';
import { BookmarkIcon, CloseIcon, ExternalLinkIcon, LockIcon } from '@/components/Icons';
import { PrivateNoteSheet } from '@/components/PrivateNoteSheet';
import { useAuth } from '@/context/AuthContext';
import { usePrivacy } from '@/context/PrivacyContext';
import { useToast } from '@/context/ToastContext';
import { buildPublicEventSharePayload, isShareablePublicEvent } from '@/lib/deepLinks';
import { getMapsAppName, openNativeMaps } from '@/lib/nativeMaps';
import {
  authenticateForNotes,
  loadPrivateNotes,
  savePrivateNote,
} from '@/lib/privateNotes';
import { COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

interface ScheduleDetailModalProps {
  item: ScheduleItem | null;
  saved: boolean;
  sourceZone: string;
  travelZone: string;
  travelShortLabel: string;
  onToggleSave: (id: string) => void;
  onClose: () => void;
}

export function ScheduleDetailModal({
  item,
  saved,
  sourceZone,
  travelZone,
  travelShortLabel,
  onToggleSave,
  onClose,
}: ScheduleDetailModalProps) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { biometricLabel } = usePrivacy();
  const { showToast } = useToast();

  const noteScope = user?.id || 'guest';
  const [unlocked, setUnlocked] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);

  useEffect(() => {
    setUnlocked(false);
    setEditorOpen(false);
    if (!item) {
      setNoteText('');
      return;
    }
    void loadPrivateNotes(noteScope).then((map) => {
      setNoteText(map[`item:${item.id}`] || '');
    });
  }, [item, noteScope]);

  // Automatically re-lock private note whenever app leaves active state.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        setUnlocked(false);
        setEditorOpen(false);
      }
    });
    return () => sub.remove();
  }, []);

  if (!item) return null;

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

  const handleToggleUnlock = async () => {
    if (unlocked) {
      setUnlocked(false);
      return;
    }
    const auth = await authenticateForNotes(biometricLabel);
    if (auth.ok) {
      setUnlocked(true);
    }
    showToast(auth.message);
  };

  const handleSaveNote = async (text: string) => {
    const updated = await savePrivateNote(noteScope, `item:${item.id}`, text);
    setNoteText(updated[`item:${item.id}`] || '');
    showToast(text.trim() ? 'Private note saved on device' : 'Private note deleted');
  };

  const mapsAppName = getMapsAppName();

  return (
    <Modal
      visible={Boolean(item)}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.container, { paddingTop: Math.max(insets.top, SPACING.lg) }]}>
        <View style={styles.header}>
          <Text style={styles.eyebrow}>{item.tag}</Text>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close listing details"
            style={styles.closeBtn}
          >
            <CloseIcon size={20} color={COLORS.ink} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, SPACING.xxl) },
          ]}
        >
          <Text style={styles.title}>{item.title}</Text>

          <View style={styles.infoCard}>
            <Text style={styles.infoLabel}>When</Text>
            <Text style={styles.infoValue}>{item.when}</Text>
            {travelPreview ? (
              <Text style={styles.travelText}>{travelPreview}</Text>
            ) : null}
          </View>

          {item.place || item.address || item.city ? (
            <View style={styles.infoCard}>
              <Text style={styles.infoLabel}>Location</Text>
              {item.place ? <Text style={styles.infoValue}>{item.place}</Text> : null}
              {item.address ? <Text style={styles.infoSub}>{item.address}</Text> : null}
              {item.city ? <Text style={styles.infoSub}>{item.city}</Text> : null}
              <Pressable
                onPress={() => void openNativeMaps(item.place || item.title, item.address, item.city)}
                style={styles.mapsBtn}
              >
                <Text style={styles.mapsBtnText}>Directions in {mapsAppName}</Text>
              </Pressable>
            </View>
          ) : null}

          {item.formats && item.formats.length > 0 ? (
            <View style={styles.infoCard}>
              <Text style={styles.infoLabel}>Formats</Text>
              <View style={styles.formatsRow}>
                {item.formats.map((fmt) => (
                  <View key={fmt} style={styles.formatPill}>
                    <Text style={styles.formatText}>{fmt}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {item.note ? (
            <View style={styles.infoCard}>
              <Text style={styles.infoLabel}>Details</Text>
              <Text style={styles.noteText}>{item.note}</Text>
            </View>
          ) : null}

          <View style={styles.infoCard}>
            <View style={styles.privateNoteHeader}>
              <View style={styles.privateTitleRow}>
                <LockIcon size={15} color={COLORS.ink} />
                <Text style={styles.infoLabel}>Protected private note</Text>
              </View>
              <Pressable onPress={() => void handleToggleUnlock()} style={styles.unlockChip}>
                <Text style={styles.unlockChipText}>
                  {unlocked ? 'Lock' : `Unlock (${biometricLabel})`}
                </Text>
              </Pressable>
            </View>

            {unlocked ? (
              <View style={styles.unlockedNoteWrap}>
                <Text style={styles.noteText}>
                  {noteText || 'No private note saved for this listing yet.'}
                </Text>
                <Pressable onPress={() => setEditorOpen(true)} style={styles.editNoteBtn}>
                  <Text style={styles.editNoteText}>
                    {noteText ? 'Edit private note' : 'Add private note'}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <Text style={styles.lockedHint}>
                {noteText
                  ? `Note hidden behind ${biometricLabel}. Tap Unlock to reveal on this device.`
                  : `Protected behind ${biometricLabel}. Stored encrypted on this device only.`}
              </Text>
            )}
          </View>

          <View style={styles.infoCard}>
            <Text style={styles.infoLabel}>Source</Text>
            <Text style={styles.infoValue}>{item.source || 'Source listed'}</Text>
            {item.checked ? (
              <Text style={styles.infoSub}>Last checked {item.checked}</Text>
            ) : null}
            <Text style={styles.disclaimer}>
              Always confirm schedule times and venue policies directly with the organizer before heading out.
            </Text>
          </View>

          <Pressable
            onPress={() => onToggleSave(item.id)}
            style={[styles.primaryBtn, saved && styles.primaryBtnSaved]}
          >
            <BookmarkIcon
              size={16}
              color={saved ? COLORS.ink : COLORS.surface}
              filled={saved}
            />
            <Text style={[styles.primaryBtnText, saved && styles.primaryBtnTextSaved]}>
              {saved ? 'Saved in My Week' : 'Save to My Week'}
            </Text>
          </Pressable>

          {item.url ? (
            <Pressable
              onPress={() => void Linking.openURL(item.url!)}
              style={styles.secondaryBtn}
            >
              <Text style={styles.secondaryBtnText}>Open official source</Text>
              <ExternalLinkIcon size={15} color={COLORS.sky} />
            </Pressable>
          ) : null}

          {isShareablePublicEvent(item) ? (
            <Pressable
              onPress={() => {
                const payload = buildPublicEventSharePayload(item);
                if (!payload) return;
                void Share.share({ message: payload.message }).catch(() => undefined);
              }}
              style={styles.mapsBtn}
            >
              <Text style={styles.mapsBtnText}>Share public event</Text>
            </Pressable>
          ) : null}
        </ScrollView>

        <PrivateNoteSheet
          visible={editorOpen}
          title={item.title}
          initialNote={noteText}
          onSave={(txt) => void handleSaveNote(txt)}
          onClose={() => setEditorOpen(false)}
        />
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
    gap: SPACING.md,
  },
  title: {
    fontSize: FONT_SIZE.xxl,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
    lineHeight: 30,
    marginBottom: SPACING.xs,
  },
  infoCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: 6,
  },
  infoLabel: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  infoValue: {
    fontSize: FONT_SIZE.md,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.ink,
  },
  infoSub: {
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkSecondary,
  },
  mapsBtn: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.softFill,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginTop: 4,
  },
  mapsBtnText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  travelText: {
    fontSize: FONT_SIZE.sm,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.sky,
    marginTop: 2,
  },
  formatsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    marginTop: 4,
  },
  formatPill: {
    backgroundColor: COLORS.softFill,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: 5,
  },
  formatText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  noteText: {
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkSecondary,
    lineHeight: 21,
  },
  privateNoteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  privateTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  unlockChip: {
    backgroundColor: COLORS.softFill,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  unlockChipText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  unlockedNoteWrap: {
    gap: 8,
  },
  editNoteBtn: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.ink,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  editNoteText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.surface,
  },
  lockedHint: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
    lineHeight: 18,
  },
  disclaimer: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
    lineHeight: 18,
    marginTop: SPACING.xs,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.ink,
    borderRadius: RADII.pill,
    height: 48,
    marginTop: SPACING.sm,
  },
  primaryBtnSaved: {
    backgroundColor: COLORS.softFill,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
  },
  primaryBtnText: {
    fontSize: FONT_SIZE.md,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.surface,
  },
  primaryBtnTextSaved: {
    color: COLORS.ink,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    backgroundColor: COLORS.skySoft,
    borderWidth: 1,
    borderColor: COLORS.sky,
    borderRadius: RADII.pill,
    height: 46,
  },
  secondaryBtnText: {
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.skyDark,
  },
});

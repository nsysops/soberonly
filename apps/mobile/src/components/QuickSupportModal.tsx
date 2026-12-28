import React, { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SOCIAL_LINKS, type ScheduleItem } from '@soberonly/core';
import { BottomSheet } from '@/components/BottomSheet';
import { useToast } from '@/context/ToastContext';
import {
  callTrustedFriend,
  loadTrustedFriend,
  saveTrustedFriend,
  type TrustedFriend,
} from '@/lib/trustedFriend';
import { COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

interface QuickSupportModalProps {
  visible: boolean;
  nextMeeting: ScheduleItem | null;
  onSelectMeeting: (item: ScheduleItem) => void;
  onClose: () => void;
}

const OFFICIAL_DIRECTORIES = [
  { label: 'Omaha AA', url: SOCIAL_LINKS.omahaAA },
  { label: 'Omaha NA', url: SOCIAL_LINKS.omahaNA },
  { label: 'SMART Recovery', url: SOCIAL_LINKS.smart },
  { label: 'Recovery Dharma', url: SOCIAL_LINKS.dharma },
];

export function QuickSupportModal({
  visible,
  nextMeeting,
  onSelectMeeting,
  onClose,
}: QuickSupportModalProps) {
  const router = useRouter();
  const { showToast } = useToast();

  const [friend, setFriend] = useState<TrustedFriend | null>(null);
  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [phoneDraft, setPhoneDraft] = useState('');

  useEffect(() => {
    if (!visible) return;
    setEditing(false);
    void loadTrustedFriend().then((saved) => {
      setFriend(saved);
      setNameDraft(saved?.name || '');
      setPhoneDraft(saved?.phone || '');
    });
  }, [visible]);

  const handleCallFriend = async () => {
    if (!friend) {
      setEditing(true);
      return;
    }
    const ok = await callTrustedFriend(friend.phone);
    if (!ok) {
      showToast('Could not open the phone dialer on this device.');
    } else {
      onClose();
    }
  };

  const handleSaveFriend = async () => {
    const cleanPhone = phoneDraft.trim();
    if (!cleanPhone) {
      showToast('Enter a phone number to save locally.');
      return;
    }
    const next: TrustedFriend = {
      name: nameDraft.trim() || 'Trusted friend',
      phone: cleanPhone,
    };
    await saveTrustedFriend(next);
    setFriend(next);
    setEditing(false);
    showToast(`Saved ${next.name} on this device only`);
  };

  const handleRemoveFriend = async () => {
    await saveTrustedFriend(null);
    setFriend(null);
    setNameDraft('');
    setPhoneDraft('');
    setEditing(false);
    showToast('Removed trusted friend from this device');
  };

  const handleOpenNextMeeting = () => {
    onClose();
    if (nextMeeting) {
      onSelectMeeting(nextMeeting);
    } else {
      router.push('/(tabs)/explore');
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.header}>
        <Text style={styles.title}>Quick Support</Text>
        <Pressable onPress={onClose} hitSlop={8}>
          <Text style={styles.closeText}>Close</Text>
        </Pressable>
      </View>

      <Text style={styles.subtitle}>
        Calm tools for tonight. SoberOnly is independent and links directly to official directories.
      </Text>

      {editing ? (
        <View style={styles.editBox}>
          <Text style={styles.editLabel}>Trusted friend (stored on this device only)</Text>
          <TextInput
            style={styles.input}
            value={nameDraft}
            onChangeText={setNameDraft}
            placeholder="First name or label"
            placeholderTextColor={COLORS.inkMuted}
          />
          <TextInput
            style={styles.input}
            value={phoneDraft}
            onChangeText={setPhoneDraft}
            placeholder="Phone number"
            placeholderTextColor={COLORS.inkMuted}
            keyboardType="phone-pad"
          />
          <View style={styles.editBtnRow}>
            {friend ? (
              <Pressable onPress={() => void handleRemoveFriend()} style={styles.removeBtn}>
                <Text style={styles.removeText}>Remove</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={() => void handleSaveFriend()} style={styles.saveBtn}>
              <Text style={styles.saveText}>Save on this device</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.friendRow}>
          <Pressable
            onPress={() => void handleCallFriend()}
            style={({ pressed }) => [styles.sunBtn, styles.flex1, pressed && styles.sunBtnPressed]}
          >
            <Text style={styles.sunBtnText}>
              {friend ? `Call ${friend.name}` : 'Set up a trusted friend to call'}
            </Text>
          </Pressable>
          {friend ? (
            <Pressable onPress={() => setEditing(true)} style={styles.editIconBtn}>
              <Text style={styles.editIconText}>Edit</Text>
            </Pressable>
          ) : null}
        </View>
      )}

      <Pressable
        onPress={handleOpenNextMeeting}
        style={({ pressed }) => [styles.inkBtn, pressed && styles.inkBtnPressed]}
      >
        <Text style={styles.inkBtnText}>
          {nextMeeting ? `Jump to next meeting: ${nextMeeting.title}` : 'Jump to Omaha meetings today'}
        </Text>
      </Pressable>

      <View style={styles.dirGrid}>
        {OFFICIAL_DIRECTORIES.map((dir) => (
          <Pressable
            key={dir.url}
            onPress={() => void Linking.openURL(dir.url)}
            style={({ pressed }) => [styles.dirBtn, pressed && styles.outlinePressed]}
          >
            <Text style={styles.dirBtnText}>{dir.label}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.noteText}>
        Your trusted friend number never leaves this device. For urgent safety needs in the US, call 988 or local emergency services.
      </Text>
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
  closeText: {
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
  friendRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    alignItems: 'center',
  },
  flex1: {
    flex: 1,
  },
  sunBtn: {
    backgroundColor: COLORS.sun,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 13,
  },
  sunBtnPressed: {
    backgroundColor: COLORS.sunDark,
  },
  sunBtnText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.surface,
  },
  editIconBtn: {
    backgroundColor: COLORS.softFill,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  editIconText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  editBox: {
    backgroundColor: COLORS.softFill,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  editLabel: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    height: 42,
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.ink,
  },
  editBtnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  removeBtn: {
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.errorBorder,
    borderRadius: RADII.sm,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  removeText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.errorText,
  },
  saveBtn: {
    flex: 1,
    backgroundColor: COLORS.ink,
    borderRadius: RADII.sm,
    paddingVertical: 10,
    alignItems: 'center',
  },
  saveText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.surface,
  },
  inkBtn: {
    backgroundColor: COLORS.ink,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 13,
  },
  inkBtnPressed: {
    backgroundColor: COLORS.inkHover,
  },
  inkBtnText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.surface,
  },
  dirGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    paddingTop: 2,
  },
  dirBtn: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.md,
    paddingVertical: 11,
    alignItems: 'center',
  },
  outlinePressed: {
    backgroundColor: COLORS.softFill,
  },
  dirBtnText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.ink,
  },
  noteText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
    lineHeight: 17,
  },
});

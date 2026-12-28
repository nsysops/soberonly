import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { BottomSheet } from '@/components/BottomSheet';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { requestAccountDeletion } from '@/lib/memberApi';
import { COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

interface DeleteAccountSheetProps {
  visible: boolean;
  onClose: () => void;
}

export function DeleteAccountSheet({ visible, onClose }: DeleteAccountSheetProps) {
  const { signOut } = useAuth();
  const { showToast } = useToast();
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (visible) setConfirmText('');
  }, [visible]);

  const handleConfirm = async () => {
    if (confirmText.trim() !== 'DELETE') {
      showToast('Type DELETE in all caps to confirm.');
      return;
    }
    setBusy(true);
    try {
      const { error } = await requestAccountDeletion('DELETE');
      if (error) {
        showToast(error.message || 'Could not submit deletion request.');
        return;
      }
      onClose();
      await signOut();
      showToast('Account deletion request submitted.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.header}>
        <Text style={styles.title}>Request account deletion</Text>
        <Pressable onPress={onClose} hitSlop={8}>
          <Text style={styles.cancel}>Cancel</Text>
        </Pressable>
      </View>

      <Text style={styles.subtitle}>
        Type DELETE in all caps to request permanent deletion of your SoberOnly account and sign out on this device.
      </Text>

      <TextInput
        style={styles.input}
        value={confirmText}
        onChangeText={setConfirmText}
        placeholder="Type DELETE"
        placeholderTextColor={COLORS.inkMuted}
        autoCapitalize="characters"
        autoCorrect={false}
      />

      <Pressable
        onPress={() => void handleConfirm()}
        disabled={busy || confirmText.trim() !== 'DELETE'}
        style={[
          styles.deleteBtn,
          (busy || confirmText.trim() !== 'DELETE') && styles.disabled,
        ]}
      >
        <Text style={styles.deleteText}>
          {busy ? 'Submitting...' : 'Confirm deletion request'}
        </Text>
      </Pressable>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: FONT_SIZE.lg, fontFamily: FONT_FAMILY.bold, fontWeight: '800', color: COLORS.ink },
  cancel: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.inkMuted },
  subtitle: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.regular, color: COLORS.inkSecondary, lineHeight: 18 },
  input: {
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    height: 44,
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  deleteBtn: {
    backgroundColor: COLORS.errorText,
    borderRadius: RADII.lg,
    paddingVertical: 13,
    alignItems: 'center',
  },
  deleteText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.surface },
  disabled: { opacity: 0.45 },
});

import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { BottomSheet } from '@/components/BottomSheet';
import { COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

interface PrivateNoteSheetProps {
  visible: boolean;
  title: string;
  initialNote: string;
  onSave: (text: string) => void;
  onClose: () => void;
}

export function PrivateNoteSheet({
  visible,
  title,
  initialNote,
  onSave,
  onClose,
}: PrivateNoteSheetProps) {
  const [draft, setDraft] = useState(initialNote);

  useEffect(() => {
    if (visible) setDraft(initialNote);
  }, [visible, initialNote]);

  const handleSave = () => {
    onSave(draft);
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.header}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Pressable onPress={onClose} hitSlop={8}>
          <Text style={styles.cancel}>Cancel</Text>
        </Pressable>
      </View>

      <Text style={styles.subtitle}>
        Stored encrypted on this device only. Protected by biometrics and never shared.
      </Text>

      <TextInput
        style={styles.input}
        value={draft}
        onChangeText={setDraft}
        placeholder="Add a private reminder, parking tip, or check-in note"
        placeholderTextColor={COLORS.inkMuted}
        multiline
        textAlignVertical="top"
        maxLength={1000}
      />

      <View style={styles.btnRow}>
        {initialNote ? (
          <Pressable
            onPress={() => {
              onSave('');
              onClose();
            }}
            style={styles.clearBtn}
          >
            <Text style={styles.clearText}>Delete</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={handleSave} style={styles.saveBtn}>
          <Text style={styles.saveText}>Save note</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  title: {
    flex: 1,
    fontSize: FONT_SIZE.lg,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '800',
    color: COLORS.ink,
  },
  cancel: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  subtitle: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
    lineHeight: 17,
  },
  input: {
    minHeight: 112,
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.md,
    padding: 12,
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.ink,
  },
  btnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  clearBtn: {
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.errorBorder,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 13,
    alignItems: 'center',
  },
  clearText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.errorText,
  },
  saveBtn: {
    flex: 1,
    backgroundColor: COLORS.ink,
    borderRadius: RADII.lg,
    paddingVertical: 13,
    alignItems: 'center',
  },
  saveText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.surface,
  },
});

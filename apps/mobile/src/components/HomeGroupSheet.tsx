import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { RawMeeting } from '@soberonly/core';
import { BottomSheet } from '@/components/BottomSheet';
import { COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

interface HomeGroupSheetProps {
  visible: boolean;
  currentHomeGroup: string;
  meetings: RawMeeting[];
  onSave: (label: string) => void;
  onClose: () => void;
}

export function HomeGroupSheet({
  visible,
  currentHomeGroup,
  meetings,
  onSave,
  onClose,
}: HomeGroupSheetProps) {
  const [query, setQuery] = useState(currentHomeGroup);

  useEffect(() => {
    if (visible) setQuery(currentHomeGroup);
  }, [visible, currentHomeGroup]);

  const suggestions = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    const seen = new Set<string>();
    const out: RawMeeting[] = [];
    for (const m of meetings) {
      if (!m?.title) continue;
      if (seen.has(m.title)) continue;
      if (trimmed && !`${m.title} ${m.place || ''} ${m.city || ''}`.toLowerCase().includes(trimmed)) {
        continue;
      }
      seen.add(m.title);
      out.push(m);
      if (out.length >= 6) break;
    }
    return out;
  }, [meetings, query]);

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.header}>
        <Text style={styles.title}>Private Home Group</Text>
        <Pressable onPress={onClose} hitSlop={8}>
          <Text style={styles.cancel}>Cancel</Text>
        </Pressable>
      </View>

      <Text style={styles.subtitle}>
        Your Home Group stays private to your account and is never shown publicly.
      </Text>

      <TextInput
        style={styles.input}
        value={query}
        onChangeText={setQuery}
        placeholder="Search Omaha meetings or enter a name"
        placeholderTextColor={COLORS.inkMuted}
      />

      <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
        {suggestions.map((m) => (
          <Pressable
            key={m.id}
            onPress={() => {
              onSave(m.title);
              onClose();
            }}
            style={styles.row}
          >
            <Text style={styles.rowTitle} numberOfLines={1}>
              {m.title}
            </Text>
            <Text style={styles.rowSub} numberOfLines={1}>
              {[m.dayName, m.place].filter(Boolean).join(', ')}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.btnRow}>
        {currentHomeGroup ? (
          <Pressable
            onPress={() => {
              onSave('');
              onClose();
            }}
            style={styles.clearBtn}
          >
            <Text style={styles.clearText}>Clear</Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => {
            onSave(query.trim());
            onClose();
          }}
          style={styles.saveBtn}
        >
          <Text style={styles.saveText}>Save Home Group</Text>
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
  },
  title: {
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
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    height: 44,
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.ink,
  },
  list: {
    maxHeight: 190,
  },
  listContent: {
    gap: 6,
  },
  row: {
    backgroundColor: COLORS.softFill,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2,
  },
  rowTitle: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  rowSub: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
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

import React, { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RULES_VERSION } from '@soberonly/core';
import { BottomSheet } from '@/components/BottomSheet';
import { COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

export type LegalTab = 'guidelines' | 'privacy';

interface LegalSheetProps {
  visible: boolean;
  initialTab?: LegalTab;
  onClose: () => void;
}

const PRIVACY_WEB_URL = 'https://soberonly.com/privacy.html';

export function LegalSheet({
  visible,
  initialTab = 'guidelines',
  onClose,
}: LegalSheetProps) {
  const [tab, setTab] = useState<LegalTab>(initialTab);

  useEffect(() => {
    if (visible) {
      setTab(initialTab);
    }
  }, [visible, initialTab]);

  const webUrl = tab === 'guidelines' ? `${PRIVACY_WEB_URL}#guidelines` : `${PRIVACY_WEB_URL}#privacy`;

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.header}>
        <Text style={styles.title}>
          {tab === 'guidelines' ? 'Community guidelines' : 'Privacy notice'}
        </Text>
        <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close legal sheet">
          <Text style={styles.closeText}>Done</Text>
        </Pressable>
      </View>

      <View style={styles.tabRow}>
        <Pressable
          onPress={() => setTab('guidelines')}
          style={[styles.tabPill, tab === 'guidelines' && styles.tabPillActive]}
        >
          <Text style={[styles.tabText, tab === 'guidelines' && styles.tabTextActive]}>
            Guidelines
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab('privacy')}
          style={[styles.tabPill, tab === 'privacy' && styles.tabPillActive]}
        >
          <Text style={[styles.tabText, tab === 'privacy' && styles.tabTextActive]}>
            Privacy notice
          </Text>
        </Pressable>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
        {tab === 'guidelines' ? (
          <>
            <Text style={styles.meta}>Effective {RULES_VERSION}</Text>
            <View style={styles.ruleCard}>
              <Text style={styles.ruleTitle}>1. Strictly alcohol free</Text>
              <Text style={styles.ruleBody}>
                Every event, hangout, and submission must be free of alcohol, bars, breweries, and BYOB.
              </Text>
            </View>
            <View style={styles.ruleCard}>
              <Text style={styles.ruleTitle}>2. Respect recovery and anonymity</Text>
              <Text style={styles.ruleBody}>
                Never share someone else&apos;s attendance, sober date, or story without permission.
              </Text>
            </View>
            <View style={styles.ruleCard}>
              <Text style={styles.ruleTitle}>3. Be welcoming and safe</Text>
              <Text style={styles.ruleBody}>
                Adults 18+ only. Use Report and Block if anyone crosses a boundary. Reports are reviewed manually and are not monitored for emergencies.
              </Text>
            </View>
            <Text style={styles.note}>
              SoberOnly works alongside existing recovery groups and links directly to their official information. It is independent and does not run those programs or provide treatment.
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.meta}>Updated {RULES_VERSION}</Text>
            <Text style={styles.paragraph}>
              SoberOnly uses encrypted cloud storage for accounts, profiles, saved calendars, private crews, messages, and moderation, plus secure email for sign-in alerts and password resets.
            </Text>
            <Text style={styles.paragraph}>
              Discovery starts off. Your Home Group, saved calendar, and sobriety date stay private unless you explicitly choose to share your sobriety date. Street addresses are never written to synced calendar entries.
            </Text>
            <Text style={styles.paragraph}>
              Zero background GPS is collected, and no advertising or cross-app tracking SDKs are included. Travel Mode reads only your device timezone to compare local times.
            </Text>
            <Text style={styles.paragraph}>
              Push notifications stay redacted by default with generic lock-screen text only. You can export your personal data or request permanent account deletion inside Me, Account Controls.
            </Text>
          </>
        )}
      </ScrollView>

      <Pressable
        onPress={() => void Linking.openURL(webUrl)}
        style={({ pressed }) => [styles.webBtn, pressed && styles.webBtnPressed]}
        accessibilityRole="link"
      >
        <Text style={styles.webBtnText}>Open full notice on soberonly.com</Text>
      </Pressable>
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
    fontSize: FONT_SIZE.lg,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '800',
    color: COLORS.ink,
  },
  closeText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.sun,
  },
  tabRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.softFill,
  },
  tabPillActive: {
    backgroundColor: COLORS.ink,
  },
  tabText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  tabTextActive: {
    color: COLORS.surface,
  },
  scroll: {
    maxHeight: 340,
  },
  body: {
    gap: 10,
    paddingBottom: SPACING.xs,
  },
  meta: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  ruleCard: {
    backgroundColor: COLORS.paper,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    gap: 4,
  },
  ruleTitle: {
    fontSize: FONT_SIZE.sm,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  ruleBody: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkSecondary,
    lineHeight: 18,
  },
  paragraph: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkSecondary,
    lineHeight: 19,
  },
  note: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
    lineHeight: 18,
  },
  webBtn: {
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.md,
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: COLORS.surface,
  },
  webBtnPressed: {
    backgroundColor: COLORS.softFill,
  },
  webBtnText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.sky,
  },
});

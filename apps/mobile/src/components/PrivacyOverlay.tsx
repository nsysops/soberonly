import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { BrandMark } from '@/components/BrandMark';
import { usePrivacy } from '@/context/PrivacyContext';
import { COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

// Matches biometric lock overlay in soberonly-mobile-app-mockup.html
export function PrivacyOverlay() {
  const { isLocked, isObscured, biometricLabel, authError, unlockWithBiometrics } = usePrivacy();

  if (!isLocked && !isObscured) return null;

  return (
    <View style={[StyleSheet.absoluteFill, styles.overlayRoot]} pointerEvents="auto">
      <BlurView intensity={95} tint="light" style={StyleSheet.absoluteFill} />
      <View style={styles.tint}>
        <View style={styles.badge}>
          <BrandMark size={38} sunColor={COLORS.sun} pathColor={COLORS.surface} />
        </View>

        {isLocked ? (
          <View style={styles.copyWrap}>
            <Text style={styles.title}>SoberOnly Locked</Text>
            <Text style={styles.subtitle}>
              Content hidden in app switcher. Unlock with {biometricLabel} to view your calendar and messages.
            </Text>
            {authError ? <Text style={styles.errorText}>{authError}</Text> : null}
            <Pressable
              onPress={() => void unlockWithBiometrics()}
              accessibilityRole="button"
              style={({ pressed }) => [styles.unlockBtn, pressed && styles.unlockBtnPressed]}
            >
              <Text style={styles.unlockText}>Unlock with {biometricLabel}</Text>
            </Pressable>
          </View>
        ) : (
          <Text style={styles.obscuredLabel}>SoberOnly</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlayRoot: {
    zIndex: 9999,
    elevation: 9999,
  },
  tint: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xxxl,
    backgroundColor: 'rgba(247, 245, 240, 0.92)',
    gap: SPACING.xl,
  },
  badge: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#121318',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 5,
  },
  copyWrap: {
    width: '100%',
    alignItems: 'center',
    gap: SPACING.sm + 2,
  },
  obscuredLabel: {
    fontSize: 20,
    fontFamily: FONT_FAMILY.extraBoldItalic,
    fontWeight: '800',
    fontStyle: 'italic',
    color: COLORS.ink,
  },
  title: {
    fontSize: 20,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkSecondary,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
  errorText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.medium,
    fontWeight: '500',
    color: COLORS.errorText,
    textAlign: 'center',
  },
  unlockBtn: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.ink,
    borderRadius: RADII.lg,
    paddingVertical: 13,
    paddingHorizontal: SPACING.xl,
    width: '100%',
    maxWidth: 240,
    alignItems: 'center',
  },
  unlockBtnPressed: {
    backgroundColor: COLORS.inkHover,
  },
  unlockText: {
    fontSize: FONT_SIZE.base,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.surface,
  },
});

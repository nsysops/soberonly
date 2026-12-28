import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandMark } from '@/components/BrandMark';
import { CheckIcon, CloseIcon } from '@/components/Icons';
import { LegalSheet, type LegalTab } from '@/components/LegalSheet';
import { useAuth } from '@/context/AuthContext';
import { COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

export function AuthModal() {
  const insets = useSafeAreaInsets();
  const {
    authModalOpen,
    authMode,
    authError,
    authNotice,
    recoveryEmail,
    closeAuthModal,
    setAuthMode,
    signIn,
    signUp,
    sendResetEmail,
    submitNewPassword,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localMsg, setLocalMsg] = useState('');
  const [legalTab, setLegalTab] = useState<LegalTab | null>(null);

  useEffect(() => {
    setLocalMsg('');
    if (authMode === 'newpass') {
      setPassword('');
    }
  }, [authMode, authModalOpen]);

  const handleSubmit = async () => {
    setLocalMsg('');
    setBusy(true);
    try {
      if (authMode === 'newpass') {
        const res = await submitNewPassword(password);
        if (res.ok) setPassword('');
        return;
      }
      if (authMode === 'reset') {
        await sendResetEmail(email);
        return;
      }
      if (authMode === 'join') {
        const res = await signUp(email, password, acceptedRules);
        if (res.ok && res.needsEmailConfirmation) {
          setPassword('');
        }
        return;
      }
      await signIn(email, password);
    } finally {
      setBusy(false);
    }
  };

  const title =
    authMode === 'join'
      ? 'Create your account'
      : authMode === 'reset'
      ? 'Reset your password'
      : authMode === 'newpass'
      ? 'Set a new password'
      : 'Sign in to SoberOnly';

  const submitLabel =
    authMode === 'join'
      ? 'Create account'
      : authMode === 'reset'
      ? 'Send reset email'
      : authMode === 'newpass'
      ? 'Update password'
      : 'Sign in';

  return (
    <Modal
      visible={authModalOpen}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={closeAuthModal}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.container, { paddingTop: Math.max(insets.top, SPACING.lg) }]}>
          <View style={styles.header}>
            <View style={styles.brandRow}>
              <BrandMark size={24} />
              <Text style={styles.wordmark}>SoberOnly</Text>
            </View>
            <Pressable
              onPress={closeAuthModal}
              accessibilityRole="button"
              accessibilityLabel="Close sign in screen"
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
            keyboardShouldPersistTaps="handled"
          >
            {authMode !== 'newpass' ? (
              <View style={styles.tabRow}>
                <Pressable
                  onPress={() => setAuthMode('login')}
                  style={[styles.tabPill, authMode === 'login' && styles.tabPillActive]}
                >
                  <Text style={[styles.tabText, authMode === 'login' && styles.tabTextActive]}>
                    Sign in
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setAuthMode('join')}
                  style={[styles.tabPill, authMode === 'join' && styles.tabPillActive]}
                >
                  <Text style={[styles.tabText, authMode === 'join' && styles.tabTextActive]}>
                    Join
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setAuthMode('reset')}
                  style={[styles.tabPill, authMode === 'reset' && styles.tabPillActive]}
                >
                  <Text style={[styles.tabText, authMode === 'reset' && styles.tabTextActive]}>
                    Reset
                  </Text>
                </Pressable>
              </View>
            ) : null}

            <Text style={styles.title}>{title}</Text>

            {authMode === 'newpass' ? (
              <View style={styles.recoveryBox}>
                <Text style={styles.recoveryLabel}>Password reset verified for:</Text>
                <Text style={styles.recoveryEmail}>{recoveryEmail || 'Your SoberOnly account'}</Text>
                <Text style={styles.helperText}>
                  Choose a new password with at least 8 characters. If this is not your account, close this screen and request a new link.
                </Text>
              </View>
            ) : null}

            {authError ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{authError}</Text>
              </View>
            ) : null}

            {authNotice || localMsg ? (
              <View style={styles.noticeBox}>
                <Text style={styles.noticeText}>{authNotice || localMsg}</Text>
              </View>
            ) : null}

            {authMode !== 'newpass' ? (
              <View style={styles.field}>
                <Text style={styles.label}>Email address</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor={COLORS.inkMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  textContentType="emailAddress"
                />
              </View>
            ) : null}

            {authMode !== 'reset' ? (
              <View style={styles.field}>
                <Text style={styles.label}>
                  {authMode === 'newpass' ? 'New password' : 'Password'}
                </Text>
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="At least 8 characters"
                  placeholderTextColor={COLORS.inkMuted}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  textContentType={authMode === 'login' ? 'password' : 'newPassword'}
                />
              </View>
            ) : null}

            {authMode === 'join' ? (
              <Pressable
                onPress={() => setAcceptedRules((v) => !v)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: acceptedRules }}
                style={styles.consentRow}
              >
                <View style={[styles.checkbox, acceptedRules && styles.checkboxChecked]}>
                  {acceptedRules ? <CheckIcon size={14} color={COLORS.surface} strokeWidth={3} /> : null}
                </View>
                <Text style={styles.consentText}>
                  I am 18 or older and agree to the{' '}
                  <Text
                    style={styles.linkText}
                    onPress={() => setLegalTab('guidelines')}
                  >
                    Community guidelines
                  </Text>{' '}
                  and{' '}
                  <Text
                    style={styles.linkText}
                    onPress={() => setLegalTab('privacy')}
                  >
                    Privacy notice
                  </Text>
                  .
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={handleSubmit}
              disabled={busy}
              style={({ pressed }) => [
                styles.submitBtn,
                busy && styles.submitBtnDisabled,
                pressed && styles.submitBtnPressed,
              ]}
            >
              {busy ? (
                <ActivityIndicator color={COLORS.surface} />
              ) : (
                <Text style={styles.submitText}>{submitLabel}</Text>
              )}
            </Pressable>

            {authMode === 'login' ? (
              <Pressable onPress={() => setAuthMode('reset')} style={styles.inlineLinkBtn}>
                <Text style={styles.inlineLinkText}>Forgot your password?</Text>
              </Pressable>
            ) : null}

            {authMode === 'reset' ? (
              <Text style={styles.helperText}>
                Enter the exact email used for your account, including any +alias. If the link expires, you can request a fresh email here.
              </Text>
            ) : null}

            <View style={styles.privacyFooter}>
              <Text style={styles.footerText}>
                Privacy defaults stay off: discovery is off, your sobriety date is private, and no background GPS is collected.
              </Text>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
      <LegalSheet
        visible={legalTab !== null}
        initialTab={legalTab ?? 'guidelines'}
        onClose={() => setLegalTab(null)}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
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
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  wordmark: {
    fontSize: 19,
    fontFamily: FONT_FAMILY.extraBoldItalic,
    fontWeight: '800',
    fontStyle: 'italic',
    color: COLORS.ink,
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
    gap: SPACING.lg,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.softFill,
    borderRadius: RADII.pill,
    padding: 4,
    gap: 4,
  },
  tabPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: RADII.pill,
  },
  tabPillActive: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabText: {
    fontSize: FONT_SIZE.sm,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  tabTextActive: {
    color: COLORS.ink,
  },
  title: {
    fontSize: FONT_SIZE.xxl,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  recoveryBox: {
    backgroundColor: COLORS.skySoft,
    borderWidth: 1,
    borderColor: COLORS.sky,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 4,
  },
  recoveryLabel: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.skyDark,
  },
  recoveryEmail: {
    fontSize: FONT_SIZE.md,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  errorBox: {
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.errorBorder,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  errorText: {
    fontSize: FONT_SIZE.sm,
    fontFamily: FONT_FAMILY.medium,
    fontWeight: '500',
    color: COLORS.errorText,
    lineHeight: 19,
  },
  noticeBox: {
    backgroundColor: COLORS.mintSoft,
    borderWidth: 1,
    borderColor: COLORS.mint,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  noticeText: {
    fontSize: FONT_SIZE.sm,
    fontFamily: FONT_FAMILY.medium,
    fontWeight: '500',
    color: COLORS.mint,
    lineHeight: 19,
  },
  field: {
    gap: SPACING.xs,
  },
  label: {
    fontSize: FONT_SIZE.sm,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.ink,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    height: 48,
    fontSize: FONT_SIZE.md,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.ink,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.strongLine,
    backgroundColor: COLORS.paper,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxChecked: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  consentText: {
    flex: 1,
    fontSize: FONT_SIZE.sm,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkSecondary,
    lineHeight: 19,
  },
  linkText: {
    color: COLORS.sky,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  submitBtn: {
    backgroundColor: COLORS.sun,
    borderRadius: RADII.pill,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnPressed: {
    backgroundColor: COLORS.sunDark,
  },
  submitBtnDisabled: {
    opacity: 0.7,
  },
  submitText: {
    fontSize: FONT_SIZE.md,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.surface,
  },
  inlineLinkBtn: {
    alignSelf: 'center',
    paddingVertical: SPACING.xs,
  },
  inlineLinkText: {
    fontSize: FONT_SIZE.sm,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.sky,
  },
  helperText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkSecondary,
    lineHeight: 18,
  },
  privacyFooter: {
    backgroundColor: COLORS.softFill,
    borderRadius: RADII.md,
    padding: SPACING.md,
    marginTop: SPACING.xs,
  },
  footerText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkSecondary,
    lineHeight: 18,
  },
});

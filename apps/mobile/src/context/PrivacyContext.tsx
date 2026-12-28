import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform, type AppStateStatus } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const BIOMETRIC_LOCK_KEY = 'so_biometric_lock_enabled';
const SWITCHER_BLUR_KEY = 'so_app_switcher_blur_enabled';
const REDACTED_PUSH_KEY = 'so_redacted_push_enabled';

interface PrivacyContextValue {
  biometricAvailable: boolean;
  biometricLabel: string;
  biometricLockEnabled: boolean;
  appSwitcherBlurEnabled: boolean;
  redactedPushEnabled: boolean;
  isLocked: boolean;
  isObscured: boolean;
  authError: string;
  setBiometricLockEnabled: (enabled: boolean) => Promise<{ ok: boolean; message: string }>;
  setAppSwitcherBlurEnabled: (enabled: boolean) => Promise<void>;
  setRedactedPushEnabled: (enabled: boolean) => Promise<void>;
  unlockWithBiometrics: () => Promise<boolean>;
}

const PrivacyContext = createContext<PrivacyContextValue | null>(null);

function resolveBiometricLabel(types: LocalAuthentication.AuthenticationType[]): string {
  if (Platform.OS === 'ios') {
    if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
      return 'Face ID';
    }
    if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
      return 'Touch ID';
    }
    return 'Passcode';
  }
  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
    return 'Fingerprint';
  }
  if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
    return 'Face Unlock';
  }
  return 'Device lock';
}

export function PrivacyProvider({ children }: { children: React.ReactNode }) {
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricLabel, setBiometricLabel] = useState(Platform.OS === 'ios' ? 'Face ID' : 'Fingerprint');
  const [biometricLockEnabled, setBiometricLockState] = useState(false);
  const [appSwitcherBlurEnabled, setAppSwitcherBlurState] = useState(true);
  const [redactedPushEnabled, setRedactedPushState] = useState(true);
  const [isLocked, setIsLocked] = useState(false);
  const [isObscured, setIsObscured] = useState(false);
  const [authError, setAuthError] = useState('');

  const lockEnabledRef = useRef(false);
  const blurEnabledRef = useRef(true);
  const prevAppStateRef = useRef<AppStateStatus>((AppState.currentState ?? 'active') as AppStateStatus);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [hasHardware, isEnrolled, types, savedLock, savedBlur, savedRedacted] = await Promise.all([
          LocalAuthentication.hasHardwareAsync().catch(() => false),
          LocalAuthentication.isEnrolledAsync().catch(() => false),
          LocalAuthentication.supportedAuthenticationTypesAsync().catch(() => []),
          SecureStore.getItemAsync(BIOMETRIC_LOCK_KEY).catch(() => null),
          SecureStore.getItemAsync(SWITCHER_BLUR_KEY).catch(() => null),
          SecureStore.getItemAsync(REDACTED_PUSH_KEY).catch(() => null),
        ]);
        if (!mounted) return;
        const available = Boolean(hasHardware && isEnrolled);
        setBiometricAvailable(available);
        setBiometricLabel(resolveBiometricLabel(types));

        const lockOn = savedLock === 'true';
        const blurOn = savedBlur === null ? true : savedBlur === 'true';
        const redactedOn = savedRedacted === null ? true : savedRedacted === 'true';
        lockEnabledRef.current = lockOn;
        blurEnabledRef.current = blurOn;
        setBiometricLockState(lockOn);
        setAppSwitcherBlurState(blurOn);
        setRedactedPushState(redactedOn);

        if (lockOn) {
          setIsLocked(true);
        }
      } catch {
        // Keep app usable if biometric query fails
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      const prev = prevAppStateRef.current;
      prevAppStateRef.current = nextState;

      if (nextState === 'inactive' || nextState === 'background') {
        if (blurEnabledRef.current) {
          setIsObscured(true);
        }
        if (nextState === 'background' && lockEnabledRef.current) {
          setIsLocked(true);
          setAuthError('');
        }
      } else if (nextState === 'active') {
        setIsObscured(false);
        if (prev === 'background' && lockEnabledRef.current) {
          setIsLocked(true);
        }
      }
    });
    return () => sub.remove();
  }, []);

  const unlockWithBiometrics = useCallback(async (): Promise<boolean> => {
    setAuthError('');
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock SoberOnly',
        fallbackLabel: 'Use passcode',
        disableDeviceFallback: false,
      });
      if (result.success) {
        setIsLocked(false);
        setIsObscured(false);
        setAuthError('');
        return true;
      }
      setAuthError('Unlock was canceled. Tap Unlock to try again.');
      return false;
    } catch {
      setAuthError('Could not verify your device lock. Try again.');
      return false;
    }
  }, []);

  const setBiometricLockEnabled = useCallback(
    async (enabled: boolean): Promise<{ ok: boolean; message: string }> => {
      if (enabled) {
        const result = await LocalAuthentication.authenticateAsync({
          promptMessage: `Confirm ${biometricLabel} to turn on App Lock`,
          fallbackLabel: 'Use passcode',
          disableDeviceFallback: false,
        }).catch(() => ({ success: false as const }));

        if (!result.success) {
          return {
            ok: false,
            message: `${biometricLabel} verification was not completed. App Lock stays off.`,
          };
        }
      }
      try {
        await SecureStore.setItemAsync(BIOMETRIC_LOCK_KEY, enabled ? 'true' : 'false');
      } catch {
        return { ok: false, message: 'Could not save App Lock setting.' };
      }
      lockEnabledRef.current = enabled;
      setBiometricLockState(enabled);
      if (!enabled) {
        setIsLocked(false);
        setAuthError('');
      }
      return {
        ok: true,
        message: enabled ? `App Lock turned on using ${biometricLabel}.` : 'App Lock turned off.',
      };
    },
    [biometricLabel]
  );

  const setAppSwitcherBlurEnabled = useCallback(async (enabled: boolean) => {
    blurEnabledRef.current = enabled;
    setAppSwitcherBlurState(enabled);
    await SecureStore.setItemAsync(SWITCHER_BLUR_KEY, enabled ? 'true' : 'false').catch(() => undefined);
    if (!enabled) setIsObscured(false);
  }, []);

  const setRedactedPushEnabled = useCallback(async (enabled: boolean) => {
    setRedactedPushState(enabled);
    await SecureStore.setItemAsync(REDACTED_PUSH_KEY, enabled ? 'true' : 'false').catch(() => undefined);
  }, []);

  return (
    <PrivacyContext.Provider
      value={{
        biometricAvailable,
        biometricLabel,
        biometricLockEnabled,
        appSwitcherBlurEnabled,
        redactedPushEnabled,
        isLocked,
        isObscured,
        authError,
        setBiometricLockEnabled,
        setAppSwitcherBlurEnabled,
        setRedactedPushEnabled,
        unlockWithBiometrics,
      }}
    >
      {children}
    </PrivacyContext.Provider>
  );
}

export function usePrivacy(): PrivacyContextValue {
  const ctx = useContext(PrivacyContext);
  if (!ctx) throw new Error('usePrivacy must be used inside PrivacyProvider');
  return ctx;
}

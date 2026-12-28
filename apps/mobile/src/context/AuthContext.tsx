import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import * as Linking from 'expo-linking';
import type { Session, User } from '@supabase/supabase-js';
import {
  supabase,
  RULES_VERSION,
  joinSoberOnly,
  loadMemberBundle,
  type MemberMembership,
} from '@/lib/supabase';
import { clearUserScopedKeys } from '@/lib/secureStorage';
import { clearUserSqliteCache } from '@/lib/offlineCache';
import {
  createInitialRecoveryState,
  clearRecoveryState,
  parseCallbackErrorFromUrl,
  parseAuthTokensFromUrl,
  applyExpiredLinkError,
  applyAuthEventToRecovery,
  executePasswordRecoverySubmit,
  isRecoveryActive,
  type RecoveryState,
} from '@/lib/authRecovery';

export type AuthModalMode = 'login' | 'join' | 'reset' | 'newpass';

interface AuthActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  needsEmailConfirmation?: boolean;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  membership: MemberMembership | null;
  profile: Record<string, unknown> | null;
  memberPlansCount: number;
  memberCalendarError: string;
  loading: boolean;
  authModalOpen: boolean;
  authMode: AuthModalMode;
  authError: string;
  authNotice: string;
  recoveryEmail: string;
  openAuthModal: (mode?: Exclude<AuthModalMode, 'newpass'>) => void;
  closeAuthModal: () => void;
  setAuthMode: (mode: Exclude<AuthModalMode, 'newpass'>) => void;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signUp: (email: string, password: string, acceptedRules: boolean) => Promise<AuthActionResult>;
  sendResetEmail: (email: string) => Promise<AuthActionResult>;
  submitNewPassword: (password: string) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
  refreshMember: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [membership, setMembership] = useState<MemberMembership | null>(null);
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [memberPlansCount, setMemberPlansCount] = useState(0);
  const [memberCalendarError, setMemberCalendarError] = useState('');
  const [loading, setLoading] = useState(true);
  const [recovery, setRecovery] = useState<RecoveryState>(() => createInitialRecoveryState());

  const recoveryRef = useRef<RecoveryState>(recovery);
  const activeUserIdRef = useRef<string | null>(null);
  const authEpochRef = useRef(0);
  const didAttachListenerRef = useRef(false);

  const commitRecovery = useCallback((next: RecoveryState) => {
    recoveryRef.current = next;
    setRecovery(next);
  }, []);

  const resetMemberStateSync = useCallback(() => {
    authEpochRef.current += 1;
    setMembership(null);
    setProfile(null);
    setMemberPlansCount(0);
    setMemberCalendarError('');
  }, []);

  const hydrateMember = useCallback(async (uid: string) => {
    const epoch = authEpochRef.current;
    const bundle = await loadMemberBundle(uid);
    if (epoch !== authEpochRef.current || activeUserIdRef.current !== uid) return;
    setMembership(bundle.membership);
    setProfile(bundle.profile);
    setMemberPlansCount(bundle.plans.length);
    setMemberCalendarError(bundle.calendarError ? bundle.calendarError.message : '');
  }, []);

  // Attach synchronous auth listener before any initial session/data await.
  useEffect(() => {
    if (!didAttachListenerRef.current) {
      didAttachListenerRef.current = true;
    }
    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      const nextUser = nextSession?.user || null;
      const nextUid = nextUser?.id || null;
      const { nextState, identityResetRequired } = applyAuthEventToRecovery(
        recoveryRef.current,
        event,
        nextUser ? { id: nextUser.id, email: nextUser.email } : null
      );

      if (event === 'PASSWORD_RECOVERY' && nextUid) {
        if (activeUserIdRef.current !== nextUid) {
          resetMemberStateSync();
        }
        activeUserIdRef.current = nextUid;
        setSession(nextSession);
        setUser(nextUser);
        commitRecovery(nextState);
        setLoading(false);
        return;
      }

      if (identityResetRequired) {
        resetMemberStateSync();
        activeUserIdRef.current = null;
        setSession(null);
        setUser(null);
        commitRecovery(nextState);
        return;
      }

      if (isRecoveryActive(recoveryRef.current, activeUserIdRef.current)) {
        return;
      }

      if (!nextUser) {
        if (activeUserIdRef.current !== null) {
          resetMemberStateSync();
        }
        activeUserIdRef.current = null;
        setSession(null);
        setUser(null);
        return;
      }

      const identityChanged = nextUid !== activeUserIdRef.current;
      if (identityChanged) {
        resetMemberStateSync();
      }
      activeUserIdRef.current = nextUid;
      setSession(nextSession);
      setUser(nextUser);
      if (identityChanged && event !== 'INITIAL_SESSION') {
        void hydrateMember(nextUid!);
      }
    });

    const handleIncomingUrl = async (url: string | null) => {
      if (!url) return;
      if (parseCallbackErrorFromUrl(url)) {
        commitRecovery(applyExpiredLinkError(recoveryRef.current));
        return;
      }
      // Tokens in callback URLs are forwarded to Supabase so only a real PASSWORD_RECOVERY
      // event from the auth client can open the password editor.
      const tokens = parseAuthTokensFromUrl(url);
      if (tokens) {
        await supabase.auth.setSession({
          access_token: tokens.accessToken,
          refresh_token: tokens.refreshToken,
        }).catch(() => undefined);
      }
    };

    const linkSub = Linking.addEventListener('url', ({ url }) => {
      void handleIncomingUrl(url);
    });

    const initialEpoch = authEpochRef.current;
    (async () => {
      const initialUrl = await Linking.getInitialURL().catch(() => null);
      if (initialUrl && parseCallbackErrorFromUrl(initialUrl)) {
        commitRecovery(applyExpiredLinkError(recoveryRef.current));
      } else if (initialUrl) {
        await handleIncomingUrl(initialUrl);
      }

      const sessRes = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
      const restored = sessRes?.data?.session || null;

      if (
        initialEpoch === authEpochRef.current &&
        !isRecoveryActive(recoveryRef.current, activeUserIdRef.current) &&
        restored?.user
      ) {
        activeUserIdRef.current = restored.user.id;
        setSession(restored);
        setUser(restored.user);
        await hydrateMember(restored.user.id);
      } else if (
        initialEpoch === authEpochRef.current &&
        !isRecoveryActive(recoveryRef.current, activeUserIdRef.current) &&
        !restored?.user
      ) {
        activeUserIdRef.current = null;
      }
      setLoading(false);
    })();

    return () => {
      subscription.subscription.unsubscribe();
      linkSub.remove();
    };
  }, [commitRecovery, hydrateMember, resetMemberStateSync]);

  const openAuthModal = useCallback(
    (mode: Exclude<AuthModalMode, 'newpass'> = 'login') => {
      if (isRecoveryActive(recoveryRef.current, activeUserIdRef.current)) return;
      commitRecovery({
        ...recoveryRef.current,
        modalOpen: true,
        mode,
        error: '',
        notice: '',
      });
    },
    [commitRecovery]
  );

  const closeAuthModal = useCallback(() => {
    commitRecovery({
      ...clearRecoveryState(recoveryRef.current),
      modalOpen: false,
      error: '',
      notice: '',
    });
  }, [commitRecovery]);

  const setAuthMode = useCallback(
    (mode: Exclude<AuthModalMode, 'newpass'>) => {
      commitRecovery({
        ...clearRecoveryState(recoveryRef.current),
        modalOpen: true,
        mode,
        error: '',
        notice: '',
      });
    },
    [commitRecovery]
  );

  const signIn = useCallback(
    async (emailInput: string, password: string): Promise<AuthActionResult> => {
      const email = emailInput.trim();
      if (!email) return { ok: false, error: 'Enter a valid email address.' };
      if (password.length < 8) return { ok: false, error: 'Password must be at least 8 characters.' };

      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        const msg = error.message || 'Could not sign in.';
        commitRecovery({ ...recoveryRef.current, error: msg, notice: '' });
        return { ok: false, error: msg };
      }

      if (data.session?.user) {
        resetMemberStateSync();
        activeUserIdRef.current = data.session.user.id;
        setSession(data.session);
        setUser(data.session.user);
        commitRecovery({
          ...clearRecoveryState(recoveryRef.current),
          modalOpen: false,
          mode: 'login',
          error: '',
          notice: '',
        });
        await hydrateMember(data.session.user.id);
      }
      return { ok: true, message: 'Signed in to SoberOnly.' };
    },
    [commitRecovery, hydrateMember, resetMemberStateSync]
  );

  const signUp = useCallback(
    async (emailInput: string, password: string, acceptedRules: boolean): Promise<AuthActionResult> => {
      const email = emailInput.trim();
      if (!email) return { ok: false, error: 'Enter a valid email address.' };
      if (password.length < 8) return { ok: false, error: 'Password must be at least 8 characters.' };
      if (!acceptedRules) {
        const msg =
          'Confirm that you are 18 or older and agree to the Community guidelines and Privacy notice before creating an account.';
        commitRecovery({ ...recoveryRef.current, error: msg, notice: '' });
        return { ok: false, error: msg };
      }

      const redirectUrl = Linking.createURL('auth-callback');
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: redirectUrl,
          data: { adult: true, rules: RULES_VERSION },
        },
      });

      if (error) {
        const rawMsg = error.message || '';
        const msg = /enrollment closed|database error saving new user/i.test(rawMsg)
          ? 'Account signup could not be completed. Confirm the 18+ and Community guidelines box and try again, or email soberonlyapp@gmail.com.'
          : rawMsg || 'Could not create your account right now.';
        commitRecovery({ ...recoveryRef.current, error: msg, notice: '' });
        return { ok: false, error: msg };
      }

      if (!data?.session && Array.isArray(data?.user?.identities) && data.user.identities.length === 0) {
        const msg = 'An account with this email may already exist. Try signing in or resetting your password.';
        commitRecovery({ ...recoveryRef.current, error: msg, notice: '' });
        return { ok: false, error: msg };
      }

      if (data?.session?.user) {
        resetMemberStateSync();
        activeUserIdRef.current = data.session.user.id;
        setSession(data.session);
        setUser(data.session.user);
        await joinSoberOnly();
        await hydrateMember(data.session.user.id);
        commitRecovery({
          ...clearRecoveryState(recoveryRef.current),
          modalOpen: false,
          mode: 'login',
          error: '',
          notice: '',
        });
        return { ok: true, message: 'Account created.' };
      }

      const notice =
        'Account created. Check your email to confirm your address, then sign in to finish setup.';
      commitRecovery({ ...recoveryRef.current, error: '', notice });
      return { ok: true, needsEmailConfirmation: true, message: notice };
    },
    [commitRecovery, hydrateMember, resetMemberStateSync]
  );

  const sendResetEmail = useCallback(
    async (emailInput: string): Promise<AuthActionResult> => {
      const email = emailInput.trim();
      if (!email) return { ok: false, error: 'Enter a valid email address.' };
      const redirectTo = 'https://soberonly.com/app/';
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) {
        const msg = error.message || 'Could not send reset email.';
        commitRecovery({ ...recoveryRef.current, error: msg, notice: '' });
        return { ok: false, error: msg };
      }
      const notice = `If an account exists for ${email}, check that inbox for the newest reset link.`;
      commitRecovery({ ...recoveryRef.current, error: '', notice });
      return { ok: true, message: notice };
    },
    [commitRecovery]
  );

  const submitNewPassword = useCallback(
    async (password: string): Promise<AuthActionResult> => {
      if (password.length < 8) {
        const msg = 'Choose a password with at least 8 characters.';
        commitRecovery({ ...recoveryRef.current, error: msg, notice: '' });
        return { ok: false, error: msg };
      }
      const expectedToken = recoveryRef.current.recoveryToken;
      const result = await executePasswordRecoverySubmit({
        password,
        expectedToken,
        getState: () => recoveryRef.current,
        getActiveUserId: () => activeUserIdRef.current,
        setState: commitRecovery,
        auth: {
          getUser: async () => supabase.auth.getUser(),
          updateUser: async (attrs) => supabase.auth.updateUser(attrs),
        },
      });
      if (result.ok) {
        return { ok: true, message: result.message || 'Password updated.' };
      }
      return { ok: false, error: recoveryRef.current.error || result.message || 'Could not update password.' };
    },
    [commitRecovery]
  );

  const signOut = useCallback(async () => {
    const previousUid = activeUserIdRef.current;
    // Synchronously clear all member state before awaiting remote sign-out.
    activeUserIdRef.current = null;
    setSession(null);
    setUser(null);
    resetMemberStateSync();
    commitRecovery(createInitialRecoveryState());
    if (previousUid) {
      await Promise.all([
        clearUserScopedKeys(previousUid).catch(() => undefined),
        clearUserSqliteCache(previousUid).catch(() => undefined),
      ]);
    }
    await supabase.auth.signOut().catch(() => undefined);
  }, [commitRecovery, resetMemberStateSync]);

  const refreshMember = useCallback(async () => {
    const uid = activeUserIdRef.current;
    if (!uid) return;
    await hydrateMember(uid);
  }, [hydrateMember]);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        membership,
        profile,
        memberPlansCount,
        memberCalendarError,
        loading,
        authModalOpen: recovery.modalOpen,
        authMode: recovery.mode,
        authError: recovery.error,
        authNotice: recovery.notice,
        recoveryEmail: recovery.recoveryEmail,
        openAuthModal,
        closeAuthModal,
        setAuthMode,
        signIn,
        signUp,
        sendResetEmail,
        submitNewPassword,
        signOut,
        refreshMember,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

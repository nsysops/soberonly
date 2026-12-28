// Pure password recovery state machine matching all qa/recovery.test.mjs security invariants.
// Zero React Native or DOM imports so Node unit tests can verify it directly.

export interface AuthUserLite {
  id: string;
  email?: string;
}

export interface RecoveryState {
  recoveryUserId: string | null;
  recoveryEmail: string;
  recoveryToken: number;
  modalOpen: boolean;
  mode: 'login' | 'join' | 'reset' | 'newpass';
  error: string;
  notice: string;
}

export function createInitialRecoveryState(): RecoveryState {
  return {
    recoveryUserId: null,
    recoveryEmail: '',
    recoveryToken: 0,
    modalOpen: false,
    mode: 'login',
    error: '',
    notice: '',
  };
}

export function isRecoveryActive(state: RecoveryState, activeUserId: string | null): boolean {
  return Boolean(
    state.recoveryUserId &&
      activeUserId &&
      state.recoveryUserId === activeUserId &&
      state.modalOpen &&
      state.mode === 'newpass'
  );
}

export function clearRecoveryState(state: RecoveryState): RecoveryState {
  return {
    ...state,
    recoveryUserId: null,
    recoveryEmail: '',
    recoveryToken: state.recoveryToken + 1,
    modalOpen: state.mode === 'newpass' ? false : state.modalOpen,
    mode: state.mode === 'newpass' ? 'login' : state.mode,
  };
}

export function parseCallbackErrorFromUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const hashIdx = rawUrl.indexOf('#');
  const queryIdx = rawUrl.indexOf('?');
  const parts: string[] = [];
  if (hashIdx >= 0) parts.push(rawUrl.slice(hashIdx + 1));
  if (queryIdx >= 0) {
    const end = hashIdx > queryIdx ? hashIdx : rawUrl.length;
    parts.push(rawUrl.slice(queryIdx + 1, end));
  }
  for (const raw of parts) {
    const params = new URLSearchParams(raw);
    if (params.has('error') || params.has('error_code')) return true;
  }
  return false;
}

export function parseAuthTokensFromUrl(
  rawUrl: string | null | undefined
): { accessToken: string; refreshToken: string } | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const hashIdx = rawUrl.indexOf('#');
  const queryIdx = rawUrl.indexOf('?');
  const fragments: string[] = [];
  if (hashIdx >= 0) fragments.push(rawUrl.slice(hashIdx + 1));
  if (queryIdx >= 0) {
    const end = hashIdx > queryIdx ? hashIdx : rawUrl.length;
    fragments.push(rawUrl.slice(queryIdx + 1, end));
  }
  for (const raw of fragments) {
    const params = new URLSearchParams(raw);
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    if (accessToken && refreshToken) {
      return { accessToken, refreshToken };
    }
  }
  return null;
}

export function applyExpiredLinkError(state: RecoveryState): RecoveryState {
  if (state.recoveryUserId && state.mode === 'newpass' && state.modalOpen) {
    return state;
  }
  return {
    ...state,
    recoveryUserId: null,
    recoveryEmail: '',
    recoveryToken: state.recoveryToken + 1,
    modalOpen: true,
    mode: 'reset',
    error: 'This sign-in link could not be used. To reset your password, request a new email.',
    notice: '',
  };
}

export function applyAuthEventToRecovery(
  state: RecoveryState,
  event: string,
  user: AuthUserLite | null | undefined
): { nextState: RecoveryState; identityResetRequired: boolean } {
  const id = user?.id || null;

  if (event === 'PASSWORD_RECOVERY' && id) {
    const switched = state.recoveryUserId !== id;
    return {
      nextState: {
        recoveryUserId: id,
        recoveryEmail: user?.email || '',
        recoveryToken: switched ? state.recoveryToken + 1 : state.recoveryToken,
        modalOpen: true,
        mode: 'newpass',
        error: '',
        notice: '',
      },
      identityResetRequired: true,
    };
  }

  if (state.recoveryUserId && (event === 'SIGNED_OUT' || (id && id !== state.recoveryUserId))) {
    return {
      nextState: createInitialRecoveryState(),
      identityResetRequired: true,
    };
  }

  return { nextState: state, identityResetRequired: false };
}

export interface RecoveryAuthClient {
  getUser: () => Promise<{ data?: { user?: AuthUserLite | null }; error?: { message?: string } | null }>;
  updateUser: (attrs: { password: string }) => Promise<{ data?: { user?: AuthUserLite | null }; error?: { message?: string } | null }>;
}

export interface SubmitRecoveryResult {
  ok: boolean;
  reason?: 'inactive' | 'stale' | 'mismatch' | 'update_error' | 'network_error';
  message?: string;
}

export async function executePasswordRecoverySubmit(params: {
  password: string;
  expectedToken: number;
  getState: () => RecoveryState;
  getActiveUserId: () => string | null;
  setState: (next: RecoveryState) => void;
  auth: RecoveryAuthClient;
}): Promise<SubmitRecoveryResult> {
  const { password, expectedToken, getState, getActiveUserId, setState, auth } = params;
  const initial = getState();
  const targetUserId = initial.recoveryUserId;

  const stillOpen = () => {
    const cur = getState();
    return (
      isRecoveryActive(cur, getActiveUserId()) &&
      cur.recoveryUserId === targetUserId &&
      cur.recoveryToken === expectedToken
    );
  };

  if (!stillOpen() || !targetUserId) {
    return { ok: false, reason: 'inactive' };
  }

  try {
    const { data, error } = await auth.getUser();
    if (!stillOpen()) {
      return { ok: false, reason: 'stale' };
    }
    if (error || data?.user?.id !== targetUserId) {
      setState({
        ...getState(),
        recoveryUserId: null,
        recoveryEmail: '',
        recoveryToken: getState().recoveryToken + 1,
        modalOpen: true,
        mode: 'reset',
        error: 'Your session changed or expired. Request a new reset email for the intended account.',
        notice: '',
      });
      return { ok: false, reason: 'mismatch' };
    }

    const result = await auth.updateUser({ password });
    if (!stillOpen()) {
      return { ok: false, reason: 'stale' };
    }
    if (result.error) {
      const msg = result.error.message || 'Could not update password.';
      setState({ ...getState(), error: msg, notice: '' });
      return { ok: false, reason: 'update_error', message: msg };
    }

    setState({
      ...clearRecoveryState(getState()),
      modalOpen: false,
      mode: 'login',
      error: '',
      notice: '',
    });
    return { ok: true, message: 'Password updated.' };
  } catch {
    if (stillOpen()) {
      const msg = 'Could not confirm the password change. Check your connection and try again.';
      setState({ ...getState(), error: msg, notice: '' });
    }
    return { ok: false, reason: 'network_error' };
  }
}

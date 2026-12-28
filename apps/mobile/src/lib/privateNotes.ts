import * as LocalAuthentication from 'expo-local-authentication';
import { SecureStoreAdapter } from '@/lib/secureStorage';

export type PrivateNotesMap = Record<string, string>;

function notesStorageKey(scope: string): string {
  const safe = scope || 'guest';
  return `so_private_notes_${safe}`;
}

export async function loadPrivateNotes(scope: string): Promise<PrivateNotesMap> {
  try {
    const raw = await SecureStoreAdapter.getItem(notesStorageKey(scope));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: PrivateNotesMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export async function savePrivateNote(
  scope: string,
  noteKey: string,
  text: string
): Promise<PrivateNotesMap> {
  const current = await loadPrivateNotes(scope);
  const trimmed = text.trim();
  const next: PrivateNotesMap = { ...current };
  if (trimmed) {
    next[noteKey] = trimmed.slice(0, 1000);
  } else {
    delete next[noteKey];
  }
  if (Object.keys(next).length === 0) {
    await SecureStoreAdapter.removeItem(notesStorageKey(scope));
  } else {
    await SecureStoreAdapter.setItem(notesStorageKey(scope), JSON.stringify(next));
  }
  return next;
}

export async function deletePrivateNote(
  scope: string,
  noteKey: string
): Promise<PrivateNotesMap> {
  return savePrivateNote(scope, noteKey, '');
}

export async function authenticateForNotes(
  biometricLabel: string
): Promise<{ ok: boolean; message: string }> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: `Unlock private notes with ${biometricLabel}`,
      fallbackLabel: 'Use passcode',
      disableDeviceFallback: false,
    });
    if (result.success) {
      return { ok: true, message: 'Private notes unlocked' };
    }
    return { ok: false, message: 'Verification canceled. Notes remain hidden.' };
  } catch {
    return { ok: false, message: 'Could not verify your device lock.' };
  }
}

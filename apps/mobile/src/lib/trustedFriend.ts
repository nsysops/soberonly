import { Linking } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export interface TrustedFriend {
  name: string;
  phone: string;
}

const TRUSTED_FRIEND_KEY = 'so_trusted_friend_v1';

export async function loadTrustedFriend(): Promise<TrustedFriend | null> {
  try {
    const raw = await SecureStore.getItemAsync(TRUSTED_FRIEND_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TrustedFriend>;
    if (typeof parsed.name === 'string' && typeof parsed.phone === 'string' && parsed.phone.trim()) {
      return { name: parsed.name.trim(), phone: parsed.phone.trim() };
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export async function saveTrustedFriend(friend: TrustedFriend | null): Promise<void> {
  try {
    if (!friend || !friend.phone.trim()) {
      await SecureStore.deleteItemAsync(TRUSTED_FRIEND_KEY);
      return;
    }
    await SecureStore.setItemAsync(
      TRUSTED_FRIEND_KEY,
      JSON.stringify({
        name: friend.name.trim() || 'Trusted friend',
        phone: friend.phone.trim(),
      })
    );
  } catch {
    // Ignore storage write errors
  }
}

export async function callTrustedFriend(phone: string): Promise<boolean> {
  const digits = phone.replace(/[^\d+]/g, '');
  if (!digits) return false;
  try {
    await Linking.openURL(`tel:${digits}`);
    return true;
  } catch {
    return false;
  }
}

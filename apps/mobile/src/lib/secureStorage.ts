import * as SecureStore from 'expo-secure-store';

const CHUNK_SIZE = 1800;

function countKey(key: string): string {
  return `${key}.__chunks`;
}

function chunkKey(key: string, index: number): string {
  return `${key}.__c${index}`;
}

async function clearChunks(key: string): Promise<void> {
  try {
    const rawCount = await SecureStore.getItemAsync(countKey(key));
    const count = rawCount ? Number.parseInt(rawCount, 10) : 0;
    if (Number.isFinite(count) && count > 0) {
      await Promise.all(
        Array.from({ length: count }, (_, idx) =>
          SecureStore.deleteItemAsync(chunkKey(key, idx)).catch(() => undefined)
        )
      );
    }
    await SecureStore.deleteItemAsync(countKey(key)).catch(() => undefined);
  } catch {
    // Ignore cleanup errors
  }
}

// Chunked adapter so session JWT payloads never exceed the 2048-byte SecureStore limit.
export const SecureStoreAdapter = {
  async getItem(key: string): Promise<string | null> {
    try {
      const rawCount = await SecureStore.getItemAsync(countKey(key));
      if (rawCount) {
        const count = Number.parseInt(rawCount, 10);
        if (!Number.isFinite(count) || count <= 0) return null;
        const parts: string[] = [];
        for (let i = 0; i < count; i += 1) {
          const part = await SecureStore.getItemAsync(chunkKey(key, i));
          if (part === null) return null;
          parts.push(part);
        }
        return parts.join('');
      }
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    await clearChunks(key);
    if (value.length <= CHUNK_SIZE) {
      await SecureStore.setItemAsync(key, value);
      return;
    }
    await SecureStore.deleteItemAsync(key).catch(() => undefined);
    const chunks: string[] = [];
    for (let offset = 0; offset < value.length; offset += CHUNK_SIZE) {
      chunks.push(value.slice(offset, offset + CHUNK_SIZE));
    }
    for (let i = 0; i < chunks.length; i += 1) {
      await SecureStore.setItemAsync(chunkKey(key, i), chunks[i]);
    }
    await SecureStore.setItemAsync(countKey(key), String(chunks.length));
  },

  async removeItem(key: string): Promise<void> {
    await clearChunks(key);
    await SecureStore.deleteItemAsync(key).catch(() => undefined);
  },
};

export async function clearUserScopedKeys(userId: string): Promise<void> {
  if (!userId) return;
  const keys = [
    `so_member_pending_${userId}`,
    `so_private_notes_${userId}`,
    `so_member_cache_${userId}`,
  ];
  await Promise.all(keys.map((k) => SecureStoreAdapter.removeItem(k)));
}

import * as SQLite from 'expo-sqlite';
import type {
  CalendarEntryRow,
  PendingCalendarOp,
  RawEvent,
  RawMeeting,
} from '@soberonly/core';
import type { ListingStatusRow } from '@/lib/supabase';

const DB_NAME = 'soberonly_cache.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync(
        `CREATE TABLE IF NOT EXISTS kv_cache (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS omaha_meetings_cache (
          id TEXT PRIMARY KEY NOT NULL,
          payload TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS official_updates_cache (
          id TEXT PRIMARY KEY NOT NULL,
          payload TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS calendar_entries_cache (
          scope TEXT NOT NULL,
          entry_key TEXT NOT NULL,
          payload TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (scope, entry_key)
        );
        CREATE TABLE IF NOT EXISTS pending_sync_ops (
          user_id TEXT NOT NULL,
          op_key TEXT NOT NULL,
          payload TEXT NOT NULL,
          queued_at TEXT NOT NULL,
          PRIMARY KEY (user_id, op_key)
        );`
      );
      return db;
    })();
  }
  return dbPromise;
}

export async function readCacheJson<T>(
  key: string
): Promise<{ value: T | null; updatedAt: string | null }> {
  try {
    const db = await getDb();
    const row = await db.getFirstAsync<{ value: string; updated_at: string }>(
      'SELECT value, updated_at FROM kv_cache WHERE key = ?;',
      key
    );
    if (!row) return { value: null, updatedAt: null };
    return {
      value: JSON.parse(row.value) as T,
      updatedAt: row.updated_at || null,
    };
  } catch {
    return { value: null, updatedAt: null };
  }
}

export async function writeCacheJson<T>(
  key: string,
  value: T,
  updatedAt = new Date().toISOString()
): Promise<void> {
  try {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO kv_cache (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;`,
      key,
      JSON.stringify(value),
      updatedAt
    );
  } catch {
    // Keep app responsive offline if SQLite write fails
  }
}

export async function saveCachedMeetings(
  meetings: RawMeeting[],
  updatedAt = new Date().toISOString()
): Promise<void> {
  try {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.execAsync('DELETE FROM omaha_meetings_cache;');
      for (const meeting of meetings) {
        if (!meeting?.id) continue;
        await db.runAsync(
          `INSERT INTO omaha_meetings_cache (id, payload, updated_at) VALUES (?, ?, ?);`,
          String(meeting.id),
          JSON.stringify(meeting),
          updatedAt
        );
      }
      await db.runAsync(
        `INSERT INTO kv_cache (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;`,
        'omaha_meetings_synced_at_v1',
        JSON.stringify(updatedAt),
        updatedAt
      );
    });
  } catch {
    // Ignore cache write errors
  }
}

export async function loadCachedMeetings(): Promise<RawMeeting[]> {
  try {
    const db = await getDb();
    const rows = await db.getAllAsync<{ payload: string }>(
      'SELECT payload FROM omaha_meetings_cache;'
    );
    if (!Array.isArray(rows)) return [];
    return rows.map((r) => JSON.parse(r.payload) as RawMeeting);
  } catch {
    return [];
  }
}

export interface CachedScheduleSnapshot {
  events: RawEvent[];
  filteredCount: number;
  listingStatus: ListingStatusRow[];
  lastSyncedAt: string;
}

const SCHEDULE_META_KEY = 'official_updates_snapshot_v1';
const SAVED_IDS_KEY = 'guest_saved_ids_v1';

export async function loadCachedSchedule(): Promise<CachedScheduleSnapshot | null> {
  try {
    const db = await getDb();
    const meta = await readCacheJson<Omit<CachedScheduleSnapshot, 'events'>>(SCHEDULE_META_KEY);
    const rows = await db.getAllAsync<{ payload: string }>(
      'SELECT payload FROM official_updates_cache;'
    );
    if (Array.isArray(rows) && rows.length > 0 && meta.value) {
      return {
        events: rows.map((r) => JSON.parse(r.payload) as RawEvent),
        filteredCount: meta.value.filteredCount || 0,
        listingStatus: Array.isArray(meta.value.listingStatus) ? meta.value.listingStatus : [],
        lastSyncedAt: meta.value.lastSyncedAt || meta.updatedAt || '',
      };
    }
    const legacy = await readCacheJson<CachedScheduleSnapshot>(SCHEDULE_META_KEY);
    return legacy.value;
  } catch {
    return null;
  }
}

export async function saveCachedSchedule(snapshot: CachedScheduleSnapshot): Promise<void> {
  try {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.execAsync('DELETE FROM official_updates_cache;');
      for (const ev of snapshot.events) {
        if (!ev?.id) continue;
        await db.runAsync(
          'INSERT INTO official_updates_cache (id, payload, updated_at) VALUES (?, ?, ?);',
          String(ev.id),
          JSON.stringify(ev),
          snapshot.lastSyncedAt
        );
      }
      await db.runAsync(
        `INSERT INTO kv_cache (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;`,
        SCHEDULE_META_KEY,
        JSON.stringify({
          filteredCount: snapshot.filteredCount,
          listingStatus: snapshot.listingStatus,
          lastSyncedAt: snapshot.lastSyncedAt,
        }),
        snapshot.lastSyncedAt
      );
    });
  } catch {
    // Ignore cache write errors
  }
}

export async function loadCachedCalendarRows(scope: string): Promise<CalendarEntryRow[]> {
  try {
    const db = await getDb();
    const rows = await db.getAllAsync<{ payload: string }>(
      'SELECT payload FROM calendar_entries_cache WHERE scope = ?;',
      scope
    );
    if (!Array.isArray(rows)) return [];
    return rows.map((r) => JSON.parse(r.payload) as CalendarEntryRow);
  } catch {
    return [];
  }
}

export async function saveCachedCalendarRows(
  scope: string,
  rows: CalendarEntryRow[],
  updatedAt = new Date().toISOString()
): Promise<void> {
  try {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM calendar_entries_cache WHERE scope = ?;', scope);
      for (const row of rows) {
        const entryKey = String(
          row.entry_id || `${row.category}:${row.reference_id || ''}:${row.local_day || ''}`
        );
        await db.runAsync(
          `INSERT INTO calendar_entries_cache (scope, entry_key, payload, updated_at)
           VALUES (?, ?, ?, ?);`,
          scope,
          entryKey,
          JSON.stringify(row),
          updatedAt
        );
      }
    });
  } catch {
    // Ignore cache write errors
  }
}

export async function loadPendingSyncOps(userId: string): Promise<PendingCalendarOp[]> {
  if (!userId) return [];
  try {
    const db = await getDb();
    const rows = await db.getAllAsync<{ payload: string }>(
      'SELECT payload FROM pending_sync_ops WHERE user_id = ? ORDER BY queued_at ASC;',
      userId
    );
    if (!Array.isArray(rows)) return [];
    return rows.map((r) => JSON.parse(r.payload) as PendingCalendarOp);
  } catch {
    return [];
  }
}

export async function savePendingSyncOps(
  userId: string,
  ops: PendingCalendarOp[]
): Promise<void> {
  if (!userId) return;
  try {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM pending_sync_ops WHERE user_id = ?;', userId);
      for (const op of ops) {
        if (!op?.opKey) continue;
        await db.runAsync(
          `INSERT INTO pending_sync_ops (user_id, op_key, payload, queued_at)
           VALUES (?, ?, ?, ?);`,
          userId,
          String(op.opKey),
          JSON.stringify(op),
          String(op.queuedAt || new Date().toISOString())
        );
      }
    });
  } catch {
    // Ignore cache write errors
  }
}

export async function clearUserSqliteCache(userId: string): Promise<void> {
  if (!userId) return;
  try {
    const db = await getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM calendar_entries_cache WHERE scope = ?;', `user:${userId}`);
      await db.runAsync('DELETE FROM pending_sync_ops WHERE user_id = ?;', userId);
      await db.runAsync('DELETE FROM kv_cache WHERE key = ?;', `milestone_keepsake_${userId}`);
    });
  } catch {
    // Ignore cleanup errors
  }
}

export async function loadLocalSavedIds(): Promise<string[]> {
  const { value } = await readCacheJson<string[]>(SAVED_IDS_KEY);
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

export async function saveLocalSavedIds(ids: string[]): Promise<void> {
  await writeCacheJson(SAVED_IDS_KEY, ids);
}

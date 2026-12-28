import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  getCalendarSyncSummary,
  hydrateCalendarRows,
  queuePendingOp,
  removePendingOp,
  type CalendarEntryRow,
  type CalendarSyncSummary,
  type PendingCalendarOp,
  type PersonalPlan,
  type SavedCalendarRef,
  type ScheduleItem,
} from '@soberonly/core';
import { useAuth } from '@/context/AuthContext';
import {
  deleteCalendarEntry,
  fetchCalendarEntries,
  saveCalendarEntry,
  saveHomeGroupEntry,
} from '@/lib/supabase';
import {
  loadCachedCalendarRows,
  loadLocalSavedIds,
  loadPendingSyncOps,
  saveCachedCalendarRows,
  saveLocalSavedIds,
  savePendingSyncOps,
} from '@/lib/offlineCache';

interface CalendarContextValue {
  savedIds: Set<string>;
  savedMap: Map<string, SavedCalendarRef>;
  personalPlans: PersonalPlan[];
  homeGroup: string;
  homeGroupEntryId: string | null;
  pendingOps: PendingCalendarOp[];
  syncSummary: CalendarSyncSummary;
  syncing: boolean;
  toggleSaveItem: (item: ScheduleItem, zone?: string) => Promise<{ saved: boolean; synced: boolean }>;
  saveHomeGroup: (label: string, zone?: string) => Promise<{ ok: boolean; synced: boolean }>;
  addPersonalPlan: (input: {
    title: string;
    date: string;
    time: string;
    place?: string;
    notes?: string;
    zone?: string;
  }) => Promise<{ ok: boolean; synced: boolean; error?: string }>;
  deletePersonalPlan: (entryId: string) => Promise<void>;
  retrySyncNow: () => Promise<{ syncedCount: number; remainingCount: number }>;
}

const CalendarContext = createContext<CalendarContextValue | null>(null);

function makeTempUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = Math.floor(Math.random() * 16);
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function scopeForUser(userId: string | null): string {
  return userId ? `user:${userId}` : 'guest';
}

export function CalendarProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id || null;
  const scope = scopeForUser(userId);

  const [rows, setRows] = useState<CalendarEntryRow[]>([]);
  const [guestSavedIds, setGuestSavedIds] = useState<Set<string>>(() => new Set());
  const [pendingOps, setPendingOps] = useState<PendingCalendarOp[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [syncError, setSyncError] = useState('');
  const [syncing, setSyncing] = useState(false);

  const activeUserRef = useRef<string | null>(userId);
  const rowsRef = useRef<CalendarEntryRow[]>(rows);
  const pendingRef = useRef<PendingCalendarOp[]>(pendingOps);

  rowsRef.current = rows;
  pendingRef.current = pendingOps;

  const persistRows = useCallback(async (targetScope: string, nextRows: CalendarEntryRow[]) => {
    rowsRef.current = nextRows;
    setRows(nextRows);
    await saveCachedCalendarRows(targetScope, nextRows);
  }, []);

  const persistPending = useCallback(async (uid: string, nextOps: PendingCalendarOp[]) => {
    pendingRef.current = nextOps;
    setPendingOps(nextOps);
    await savePendingSyncOps(uid, nextOps);
  }, []);

  const replayPendingOps = useCallback(
    async (uid: string, initialOps: PendingCalendarOp[]) => {
      let currentOps = [...initialOps];
      let lastErr = '';
      let syncedCount = 0;

      for (const op of initialOps) {
        if (activeUserRef.current !== uid) break;
        if (op.type === 'date_add' || op.type === 'plan_add') {
          const category = op.type === 'plan_add' ? 'plan' : 'date';
          const { error } = await saveCalendarEntry(
            uid,
            (op.item as Record<string, unknown>) || {},
            category,
            typeof op.zone === 'string' ? op.zone : 'America/Chicago'
          );
          if (!error) {
            currentOps = removePendingOp(currentOps, op.opKey);
            syncedCount += 1;
          } else {
            lastErr = error.message;
          }
        } else if (op.type === 'date_delete' || op.type === 'plan_delete') {
          if (!op.entryId) {
            currentOps = removePendingOp(currentOps, op.opKey);
            syncedCount += 1;
          } else {
            const { error } = await deleteCalendarEntry(uid, op.entryId);
            if (!error) {
              currentOps = removePendingOp(currentOps, op.opKey);
              syncedCount += 1;
            } else {
              lastErr = error.message;
            }
          }
        } else if (op.type === 'home_group_set') {
          const { error } = await saveHomeGroupEntry(
            uid,
            String(op.label || ''),
            op.entryId || null,
            typeof op.zone === 'string' ? op.zone : 'America/Chicago'
          );
          if (!error) {
            currentOps = removePendingOp(currentOps, op.opKey);
            syncedCount += 1;
          } else {
            lastErr = error.message;
          }
        }
      }

      if (activeUserRef.current === uid) {
        await persistPending(uid, currentOps);
        setSyncError(lastErr);
      }
      return { syncedCount, remainingCount: currentOps.length, lastErr };
    },
    [persistPending]
  );

  // Hydrate calendar rows whenever active user changes (synchronously reset on switch/sign-out).
  useEffect(() => {
    activeUserRef.current = userId;
    setRows([]);
    rowsRef.current = [];
    setPendingOps([]);
    pendingRef.current = [];
    setLoadError('');
    setSyncError('');
    setLoaded(false);

    let mounted = true;
    (async () => {
      if (!userId) {
        const [cachedGuest, legacyIds] = await Promise.all([
          loadCachedCalendarRows('guest'),
          loadLocalSavedIds(),
        ]);
        if (!mounted || activeUserRef.current !== null) return;
        setRows(cachedGuest);
        rowsRef.current = cachedGuest;
        const merged = new Set(legacyIds);
        for (const row of cachedGuest) {
          if (row.reference_id) merged.add(row.reference_id);
        }
        setGuestSavedIds(merged);
        setLoaded(true);
        return;
      }

      const targetScope = `user:${userId}`;
      const [cachedRows, cachedPending] = await Promise.all([
        loadCachedCalendarRows(targetScope),
        loadPendingSyncOps(userId),
      ]);
      if (!mounted || activeUserRef.current !== userId) return;
      setRows(cachedRows);
      rowsRef.current = cachedRows;
      setPendingOps(cachedPending);
      pendingRef.current = cachedPending;

      if (cachedPending.length > 0) {
        setSyncing(true);
        await replayPendingOps(userId, cachedPending);
        setSyncing(false);
      }

      const { rows: remoteRows, error } = await fetchCalendarEntries(userId);
      if (!mounted || activeUserRef.current !== userId) return;
      if (error) {
        setLoadError(error.message || 'Could not verify synced calendar');
        setLoaded(true);
        return;
      }
      setLoadError('');
      await persistRows(targetScope, remoteRows);
      setLoaded(true);
    })();

    return () => {
      mounted = false;
    };
  }, [userId, persistRows, replayPendingOps]);

  const hydrated = useMemo(() => hydrateCalendarRows(rows), [rows]);

  const savedIds = useMemo(() => {
    if (!userId) return guestSavedIds;
    return hydrated.savedIds;
  }, [userId, guestSavedIds, hydrated.savedIds]);

  const syncSummary = useMemo(
    () =>
      getCalendarSyncSummary({
        isSignedIn: Boolean(userId),
        loaded,
        loadError,
        pendingCount: pendingOps.length,
        syncError,
      }),
    [userId, loaded, loadError, pendingOps.length, syncError]
  );

  const toggleSaveItem = useCallback(
    async (item: ScheduleItem, zone = 'America/Chicago'): Promise<{ saved: boolean; synced: boolean }> => {
      const refId = item.id;
      if (!userId) {
        const currentlySaved = guestSavedIds.has(refId);
        const nextIds = new Set(guestSavedIds);
        if (currentlySaved) nextIds.delete(refId);
        else nextIds.add(refId);
        setGuestSavedIds(nextIds);
        await saveLocalSavedIds(Array.from(nextIds));

        if (currentlySaved) {
          const nextRows = rowsRef.current.filter((r) => r.reference_id !== refId);
          await persistRows('guest', nextRows);
          return { saved: false, synced: false };
        }
        const localRow: CalendarEntryRow = {
          user_id: 'guest',
          entry_id: makeTempUuid(),
          category: 'date',
          reference_id: refId,
          local_day: item.date || null,
          local_time: item.time || null,
          zone,
          title: item.title || null,
          place: item.place || null,
          notes: null,
          saved_at: new Date().toISOString(),
        };
        await persistRows('guest', [...rowsRef.current, localRow]);
        return { saved: true, synced: false };
      }

      const existing = hydrated.savedMap.get(refId);
      const opKey = `date:${refId}:${item.date || 'any'}`;

      if (existing) {
        const nextRows = rowsRef.current.filter((r) => r.reference_id !== refId);
        await persistRows(scope, nextRows);

        const isTemp = existing.entryId.startsWith('local-');
        if (isTemp) {
          const nextOps = queuePendingOp(pendingRef.current, { opKey, type: 'date_delete', entryId: null });
          await persistPending(userId, nextOps);
          return { saved: false, synced: nextOps.length === 0 };
        }
        const { error } = await deleteCalendarEntry(userId, existing.entryId);
        if (!error) {
          const nextOps = removePendingOp(pendingRef.current, opKey);
          await persistPending(userId, nextOps);
          setSyncError('');
          return { saved: false, synced: true };
        }
        const nextOps = queuePendingOp(pendingRef.current, {
          opKey,
          type: 'date_delete',
          entryId: existing.entryId,
        });
        await persistPending(userId, nextOps);
        setSyncError(error.message);
        return { saved: false, synced: false };
      }

      const tempRow: CalendarEntryRow = {
        user_id: userId,
        entry_id: `local-${makeTempUuid()}`,
        category: 'date',
        reference_id: refId,
        local_day: item.date || null,
        local_time: item.time || null,
        zone,
        title: item.title || null,
        place: item.place || null,
        notes: null,
        saved_at: new Date().toISOString(),
      };
      await persistRows(scope, [...rowsRef.current, tempRow]);

      const payloadItem: Record<string, unknown> = {
        reference_id: refId,
        local_day: item.date,
        local_time: item.time,
        zone,
        title: item.title,
        place: item.place,
      };
      const { data, error } = await saveCalendarEntry(userId, payloadItem, 'date', zone);
      if (!error && data) {
        const replaced = rowsRef.current.map((r) =>
          r.entry_id === tempRow.entry_id ? data : r
        );
        await persistRows(scope, replaced);
        const nextOps = removePendingOp(pendingRef.current, opKey);
        await persistPending(userId, nextOps);
        setSyncError('');
        return { saved: true, synced: true };
      }

      const nextOps = queuePendingOp(pendingRef.current, {
        opKey,
        type: 'date_add',
        item: payloadItem,
        zone,
      });
      await persistPending(userId, nextOps);
      setSyncError(error?.message || 'Saved offline until connection returns.');
      return { saved: true, synced: false };
    },
    [userId, scope, guestSavedIds, hydrated.savedMap, persistRows, persistPending]
  );

  const saveHomeGroup = useCallback(
    async (label: string, zone = 'America/Chicago'): Promise<{ ok: boolean; synced: boolean }> => {
      const trimmed = label.trim();
      const targetScope = scopeForUser(userId);
      const existingId = hydrated.homeGroupEntryId;

      if (!userId) {
        const withoutOld = rowsRef.current.filter((r) => r.category !== 'home_group');
        if (!trimmed) {
          await persistRows('guest', withoutOld);
          return { ok: true, synced: false };
        }
        const localRow: CalendarEntryRow = {
          user_id: 'guest',
          entry_id: existingId || `local-${makeTempUuid()}`,
          category: 'home_group',
          reference_id: trimmed,
          local_day: null,
          local_time: null,
          zone,
          title: trimmed,
          place: null,
          notes: null,
          saved_at: new Date().toISOString(),
        };
        await persistRows('guest', [...withoutOld, localRow]);
        return { ok: true, synced: false };
      }

      const withoutOld = rowsRef.current.filter((r) => r.category !== 'home_group');
      const localRow: CalendarEntryRow | null = trimmed
        ? {
            user_id: userId,
            entry_id: existingId || `local-${makeTempUuid()}`,
            category: 'home_group',
            reference_id: trimmed,
            local_day: null,
            local_time: null,
            zone,
            title: trimmed,
            place: null,
            notes: null,
            saved_at: new Date().toISOString(),
          }
        : null;
      await persistRows(targetScope, localRow ? [...withoutOld, localRow] : withoutOld);

      const safeExistingId = existingId && !existingId.startsWith('local-') ? existingId : null;
      const { data, error } = await saveHomeGroupEntry(userId, trimmed, safeExistingId, zone);
      const opKey = 'home_group:primary';
      if (!error) {
        if (data) {
          const syncedRows = [...withoutOld, data];
          await persistRows(targetScope, syncedRows);
        }
        const nextOps = removePendingOp(pendingRef.current, opKey);
        await persistPending(userId, nextOps);
        setSyncError('');
        return { ok: true, synced: true };
      }

      const nextOps = queuePendingOp(pendingRef.current, {
        opKey,
        type: 'home_group_set',
        label: trimmed,
        entryId: safeExistingId,
        zone,
      });
      await persistPending(userId, nextOps);
      setSyncError(error.message);
      return { ok: true, synced: false };
    },
    [userId, hydrated.homeGroupEntryId, persistRows, persistPending]
  );

  const addPersonalPlan = useCallback(
    async (input: {
      title: string;
      date: string;
      time: string;
      place?: string;
      notes?: string;
      zone?: string;
    }): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
      const zone = input.zone || 'America/Chicago';
      const title = input.title.trim();
      if (!title) return { ok: false, synced: false, error: 'Enter a plan title.' };
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
        return { ok: false, synced: false, error: 'Use YYYY-MM-DD for the date.' };
      }
      if (!/^\d{2}:\d{2}$/.test(input.time)) {
        return { ok: false, synced: false, error: 'Use HH:MM (24-hour) for the time.' };
      }

      const newId = makeTempUuid();
      const row: CalendarEntryRow = {
        user_id: userId || 'guest',
        entry_id: newId,
        category: 'plan',
        reference_id: null,
        local_day: input.date,
        local_time: input.time,
        zone,
        title,
        place: input.place?.trim() || null,
        notes: input.notes?.trim() || null,
        saved_at: new Date().toISOString(),
      };
      await persistRows(scope, [...rowsRef.current, row]);

      if (!userId) return { ok: true, synced: false };

      const payloadItem: Record<string, unknown> = {
        entry_id: newId,
        title,
        date: input.date,
        time: input.time,
        place: input.place?.trim() || '',
        notes: input.notes?.trim() || '',
        zone,
      };
      const opKey = `plan:${newId}`;
      const { data, error } = await saveCalendarEntry(userId, payloadItem, 'plan', zone);
      if (!error && data) {
        const replaced = rowsRef.current.map((r) => (r.entry_id === newId ? data : r));
        await persistRows(scope, replaced);
        await persistPending(userId, removePendingOp(pendingRef.current, opKey));
        setSyncError('');
        return { ok: true, synced: true };
      }

      const nextOps = queuePendingOp(pendingRef.current, {
        opKey,
        type: 'plan_add',
        item: payloadItem,
        zone,
      });
      await persistPending(userId, nextOps);
      setSyncError(error?.message || 'Saved offline until connection returns.');
      return { ok: true, synced: false };
    },
    [userId, scope, persistRows, persistPending]
  );

  const deletePersonalPlan = useCallback(
    async (entryId: string) => {
      const nextRows = rowsRef.current.filter((r) => r.entry_id !== entryId);
      await persistRows(scope, nextRows);
      if (!userId) return;

      const opKey = `plan:${entryId}`;
      const { error } = await deleteCalendarEntry(userId, entryId);
      if (!error) {
        await persistPending(userId, removePendingOp(pendingRef.current, opKey));
        setSyncError('');
      } else {
        const nextOps = queuePendingOp(pendingRef.current, {
          opKey,
          type: 'plan_delete',
          entryId,
        });
        await persistPending(userId, nextOps);
        setSyncError(error.message);
      }
    },
    [userId, scope, persistRows, persistPending]
  );

  const retrySyncNow = useCallback(async () => {
    if (!userId) return { syncedCount: 0, remainingCount: 0 };
    setSyncing(true);
    try {
      const result = await replayPendingOps(userId, pendingRef.current);
      const { rows: remoteRows, error } = await fetchCalendarEntries(userId);
      if (!error) {
        setLoadError('');
        await persistRows(`user:${userId}`, remoteRows);
      } else {
        setLoadError(error.message);
      }
      return { syncedCount: result.syncedCount, remainingCount: result.remainingCount };
    } finally {
      setSyncing(false);
    }
  }, [userId, replayPendingOps, persistRows]);

  return (
    <CalendarContext.Provider
      value={{
        savedIds,
        savedMap: hydrated.savedMap,
        personalPlans: hydrated.personalPlans,
        homeGroup: hydrated.homeGroup,
        homeGroupEntryId: hydrated.homeGroupEntryId,
        pendingOps,
        syncSummary,
        syncing,
        toggleSaveItem,
        saveHomeGroup,
        addPersonalPlan,
        deletePersonalPlan,
        retrySyncNow,
      }}
    >
      {children}
    </CalendarContext.Provider>
  );
}

export function useCalendar(): CalendarContextValue {
  const ctx = useContext(CalendarContext);
  if (!ctx) throw new Error('useCalendar must be used inside CalendarProvider');
  return ctx;
}

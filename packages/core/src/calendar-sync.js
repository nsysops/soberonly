// Pure calendar schema alignment, hydration, pending-op queue, and sync-status logic.
// Zero DOM, window, or storage dependencies so Node tests can import this module directly.

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_RE = /^\d{2}:\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function clip(val, max) {
  const s = String(val ?? '').trim();
  return s ? s.slice(0, max) : '';
}

function isValidTime(val) {
  if (typeof val !== 'string' || !HHMM_RE.test(val)) return false;
  const [h, m] = val.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

export function isUuid(val) {
  return typeof val === 'string' && UUID_RE.test(val);
}

// Matches live public.calendar_entries schema strictly:
// user_id, entry_id, category, reference_id, local_day, local_time, zone, title, place, notes
// Never emits `address` or other unknown columns.
export function buildCalendarEntryPayload(userId, item = {}, category = 'date', defaultZone = 'America/Chicago') {
  if (!userId) return { payload: null, error: 'Sign in required.' };
  const allowedCats = new Set(['plan', 'date', 'weekly', 'saved', 'home_group']);
  if (!allowedCats.has(category)) {
    return { payload: null, error: 'Unsupported calendar entry category.' };
  }

  const zone = clip(item.zone || defaultZone || 'America/Chicago', 64) || 'America/Chicago';

  if (category === 'plan') {
    const title = clip(item.title, 100);
    const localDay = typeof item.date === 'string' && ISO_DATE_RE.test(item.date) ? item.date : '';
    const rawTime = typeof item.time === 'string' ? item.time.slice(0, 5) : '';
    const localTime = isValidTime(rawTime) ? rawTime : '';
    if (!title) return { payload: null, error: 'Enter a plan title.' };
    if (!localDay) return { payload: null, error: 'Choose a valid plan date.' };
    if (!localTime) return { payload: null, error: 'Choose a valid plan time.' };

    const payload = {
      user_id: userId,
      category: 'plan',
      reference_id: null,
      local_day: localDay,
      local_time: localTime,
      zone,
      title,
      place: clip(item.place, 160) || null,
      notes: clip(item.notes, 500) || null
    };
    const candidateId = item.entryId || item.entry_id || item.id;
    if (isUuid(candidateId)) {
      payload.entry_id = candidateId;
    }
    return { payload, error: null };
  }

  if (category === 'home_group') {
    const rawRef = clip(item.reference_id || item.label || item.title || item.id, 128);
    if (!rawRef) return { payload: null, error: 'Enter a home group name.' };
    return {
      payload: {
        user_id: userId,
        category: 'home_group',
        reference_id: rawRef,
        local_day: null,
        local_time: null,
        zone,
        title: clip(item.title || rawRef, 100) || null,
        place: null,
        notes: null
      },
      error: null
    };
  }

  // 'date' | 'weekly' | 'saved'
  const refId = clip(item.reference_id || item.id, 128);
  const localDay = typeof (item.date || item.local_day) === 'string' && ISO_DATE_RE.test(item.date || item.local_day)
    ? (item.date || item.local_day)
    : '';
  const rawTime = typeof (item.time || item.local_time) === 'string'
    ? String(item.time || item.local_time).slice(0, 5)
    : '';
  const localTime = isValidTime(rawTime) ? rawTime : null;

  if (!refId) return { payload: null, error: 'Missing listing identifier.' };
  if (!localDay) return { payload: null, error: 'Choose a valid date before saving.' };

  return {
    payload: {
      user_id: userId,
      category,
      reference_id: refId,
      local_day: localDay,
      local_time: localTime,
      zone,
      title: clip(item.title, 100) || null,
      place: clip(item.place, 160) || null,
      notes: clip(item.notes, 500) || null
    },
    error: null
  };
}

export function hydrateCalendarRows(rows = []) {
  const savedIds = new Set();
  const savedMap = new Map();
  const weeklyIds = new Set();
  const weeklyMap = new Map();
  const personalPlans = [];
  let homeGroup = '';
  let homeGroupEntryId = null;
  let homeGroupSavedAt = '';

  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || typeof row !== 'object') continue;
    const cat = row.category;
    if (cat === 'plan') {
      personalPlans.push({
        id: row.entry_id,
        entryId: row.entry_id,
        title: row.title || '',
        date: row.local_day || '',
        time: row.local_time ? String(row.local_time).slice(0, 5) : '',
        place: row.place || '',
        notes: row.notes || '',
        zone: row.zone || 'America/Chicago',
        synced: true
      });
    } else if (cat === 'date' || cat === 'saved') {
      if (row.reference_id) {
        savedIds.add(row.reference_id);
        savedMap.set(row.reference_id, {
          entryId: row.entry_id,
          date: row.local_day || '',
          time: row.local_time ? String(row.local_time).slice(0, 5) : '',
          title: row.title || '',
          place: row.place || '',
          zone: row.zone || 'America/Chicago'
        });
      }
    } else if (cat === 'weekly') {
      if (row.reference_id) {
        savedIds.add(row.reference_id);
        weeklyIds.add(row.reference_id);
        weeklyMap.set(row.reference_id, {
          entryId: row.entry_id,
          date: row.local_day || '',
          time: row.local_time ? String(row.local_time).slice(0, 5) : '',
          title: row.title || '',
          place: row.place || '',
          zone: row.zone || 'America/Chicago'
        });
      }
    } else if (cat === 'home_group') {
      const ts = String(row.saved_at || '');
      if (!homeGroupEntryId || ts >= homeGroupSavedAt) {
        homeGroup = row.title || row.reference_id || '';
        homeGroupEntryId = row.entry_id || null;
        homeGroupSavedAt = ts;
      }
    }
  }

  personalPlans.sort((a, b) => {
    const dCmp = String(a.date || '').localeCompare(String(b.date || ''));
    if (dCmp !== 0) return dCmp;
    return String(a.time || '').localeCompare(String(b.time || ''));
  });

  return {
    savedIds,
    savedMap,
    weeklyIds,
    weeklyMap,
    personalPlans,
    homeGroup,
    homeGroupEntryId
  };
}

export function queuePendingOp(pendingList = [], op) {
  if (!op || !op.opKey || !op.type) return Array.isArray(pendingList) ? [...pendingList] : [];
  const existing = (Array.isArray(pendingList) ? pendingList : []).filter(item => item && item.opKey !== op.opKey);
  const hadAdd = (Array.isArray(pendingList) ? pendingList : []).some(item => item?.opKey === op.opKey && item.type.endsWith('_add'));

  // If deleting an item that was never synced to the server (no entryId), drop the pending add cleanly.
  if (op.type.endsWith('_delete') && hadAdd && !op.entryId) {
    return existing;
  }

  return [...existing, { ...op, queuedAt: op.queuedAt || new Date().toISOString() }];
}

export function removePendingOp(pendingList = [], opKey) {
  return (Array.isArray(pendingList) ? pendingList : []).filter(item => item && item.opKey !== opKey);
}

export function getCalendarSyncSummary({
  isSignedIn = false,
  loaded = false,
  loadError = '',
  pendingCount = 0,
  syncError = ''
}) {
  if (!isSignedIn) {
    return {
      status: 'guest',
      label: 'Saved on this device only. Sign in to sync across devices.',
      detail: '',
      canRetry: false
    };
  }
  if (pendingCount > 0) {
    const noun = pendingCount === 1 ? 'change' : 'changes';
    return {
      status: 'pending',
      label: `Not synced (${pendingCount} pending ${noun})`,
      detail: syncError || 'Saved on this device until your account confirms the update.',
      canRetry: true
    };
  }
  if (loadError) {
    return {
      status: 'error',
      label: 'Could not verify synced calendar',
      detail: loadError,
      canRetry: true
    };
  }
  if (syncError) {
    return {
      status: 'error',
      label: 'Sync failed',
      detail: syncError,
      canRetry: true
    };
  }
  if (!loaded) {
    return {
      status: 'loading',
      label: 'Checking your synced calendar...',
      detail: '',
      canRetry: false
    };
  }
  return {
    status: 'synced',
    label: 'Synced with your SoberOnly account',
    detail: '',
    canRetry: false
  };
}

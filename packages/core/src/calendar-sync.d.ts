export type CalendarCategory = 'plan' | 'date' | 'weekly' | 'saved' | 'home_group';

export interface CalendarEntryPayload {
  user_id: string;
  entry_id?: string;
  category: CalendarCategory;
  reference_id: string | null;
  local_day: string | null;
  local_time: string | null;
  zone: string;
  title: string | null;
  place: string | null;
  notes: string | null;
}

export interface CalendarEntryRow extends CalendarEntryPayload {
  entry_id: string;
  saved_at?: string;
}

export interface PersonalPlan {
  id: string;
  entryId: string;
  title: string;
  date: string;
  time: string;
  place: string;
  notes: string;
  zone: string;
  synced: boolean;
}

export interface SavedCalendarRef {
  entryId: string;
  date: string;
  time: string;
  title: string;
  place: string;
  zone: string;
}

export interface HydratedCalendar {
  savedIds: Set<string>;
  savedMap: Map<string, SavedCalendarRef>;
  weeklyIds: Set<string>;
  weeklyMap: Map<string, SavedCalendarRef>;
  personalPlans: PersonalPlan[];
  homeGroup: string;
  homeGroupEntryId: string | null;
}

export interface PendingCalendarOp {
  opKey: string;
  type: string;
  entryId?: string | null;
  queuedAt?: string;
  [key: string]: unknown;
}

export interface CalendarSyncSummary {
  status: 'guest' | 'pending' | 'error' | 'loading' | 'synced';
  label: string;
  detail: string;
  canRetry: boolean;
}

export function isUuid(val: unknown): val is string;
export function buildCalendarEntryPayload(
  userId: string,
  item?: Record<string, unknown>,
  category?: CalendarCategory,
  defaultZone?: string
): { payload: CalendarEntryPayload | null; error: string | null };
export function hydrateCalendarRows(rows?: CalendarEntryRow[]): HydratedCalendar;
export function queuePendingOp(pendingList: PendingCalendarOp[] | undefined, op: PendingCalendarOp): PendingCalendarOp[];
export function removePendingOp(pendingList: PendingCalendarOp[] | undefined, opKey: string): PendingCalendarOp[];
export function getCalendarSyncSummary(params: {
  isSignedIn?: boolean;
  loaded?: boolean;
  loadError?: string;
  pendingCount?: number;
  syncError?: string;
}): CalendarSyncSummary;

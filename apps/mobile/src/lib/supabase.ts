import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import {
  SUPABASE_URL,
  SUPABASE_KEY,
  RULES_VERSION,
  isStrictlySoberEvent,
  buildCalendarEntryPayload,
  type CalendarCategory,
  type CalendarEntryRow,
  type RawEvent,
} from '@soberonly/core';
import { SecureStoreAdapter } from '@/lib/secureStorage';

export { RULES_VERSION };

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: SecureStoreAdapter,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

export interface ListingStatusRow {
  source: string;
  result: string;
  last_success: string | null;
  repeated_failure: boolean | null;
}

export interface OfficialUpdatesResult {
  events: RawEvent[];
  filteredCount: number;
  live: boolean;
}

export interface MemberMembership {
  user_id: string;
  is_active: boolean;
  founder: boolean;
  founding_member: boolean;
  tester: boolean;
  original_tester: boolean;
}

export interface MemberBundle {
  membership: MemberMembership | null;
  profile: Record<string, unknown> | null;
  plans: Array<Record<string, unknown>>;
  calendarError: Error | null;
}

export async function fetchOfficialUpdates(): Promise<OfficialUpdatesResult> {
  try {
    const { data, error } = await supabase
      .from('official_updates')
      .select('record_key,item,organizer_reviewed,change_no')
      .order('record_key')
      .limit(500);
    if (error || !Array.isArray(data)) {
      return { events: [], filteredCount: 0, live: false };
    }

    let filteredCount = 0;
    const events: RawEvent[] = [];
    const seenTitles = new Set<string>();

    for (const row of data) {
      const it = row.item as Record<string, unknown> | null | undefined;
      if (!it || it.type !== 'event' || it.withdrawn) continue;
      if (!isStrictlySoberEvent(it)) {
        filteredCount += 1;
        continue;
      }
      const titleStr = typeof it.title === 'string' ? it.title : '';
      const dateStr = typeof it.date === 'string' ? it.date : '';
      const timeStr = typeof it.time === 'string' ? it.time : '';
      const normTitle = titleStr.trim().toLowerCase();
      const dedupeKey = `${normTitle}|${dateStr}|${timeStr}`;
      if (normTitle && seenTitles.has(dedupeKey)) continue;
      if (normTitle) seenTitles.add(dedupeKey);

      events.push({
        id: String(it.id || row.record_key),
        title: titleStr || 'Community event',
        kind: typeof it.kind === 'string' ? it.kind : 'City',
        social: typeof it.social === 'string' ? it.social.trim() : '',
        date: dateStr,
        time: timeStr,
        endDate: typeof it.endDate === 'string' ? it.endDate : dateStr,
        end: typeof it.end === 'string' ? it.end : '',
        place: typeof it.place === 'string' ? it.place : '',
        address: typeof it.address === 'string' ? it.address : '',
        city: typeof it.city === 'string' ? it.city : 'Omaha',
        note: typeof it.note === 'string' ? it.note : '',
        source: typeof it.source === 'string' ? it.source : 'SoberOnly',
        checked: typeof it.checked === 'string' ? it.checked : '',
        url: typeof it.url === 'string' ? it.url : '',
        marketId: typeof it.marketId === 'string' ? it.marketId : 'omaha-ne',
        organizerReviewed: Boolean(row.organizer_reviewed),
        liveSource: 'cloud',
      });
    }

    return { events, filteredCount, live: true };
  } catch {
    return { events: [], filteredCount: 0, live: false };
  }
}

export async function fetchListingStatus(): Promise<ListingStatusRow[]> {
  try {
    const { data, error } = await supabase
      .from('listing_status')
      .select('source,result,last_success,repeated_failure');
    if (error || !Array.isArray(data)) return [];
    return data as ListingStatusRow[];
  } catch {
    return [];
  }
}

export async function joinSoberOnly(): Promise<{ ok: boolean; error: Error | null }> {
  try {
    const { data, error } = await supabase.rpc('join_soberonly');
    if (error) return { ok: false, error: new Error(error.message) };
    return { ok: data === true, error: null };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err : new Error('Could not activate membership.'),
    };
  }
}

export async function loadMemberBundle(userId: string): Promise<MemberBundle> {
  try {
    let mRes = await supabase
      .from('membership')
      .select('user_id,is_active,founder,founding_member,tester,original_tester')
      .eq('user_id', userId)
      .eq('is_active', true)
      .maybeSingle();

    if (!mRes.data) {
      const joined = await joinSoberOnly();
      if (joined.ok) {
        mRes = await supabase
          .from('membership')
          .select('user_id,is_active,founder,founding_member,tester,original_tester')
          .eq('user_id', userId)
          .eq('is_active', true)
          .maybeSingle();
      }
    }

    const loadPrefs = async () => {
      const withCity = await supabase
        .from('member_preferences')
        .select('sobriety_date,display_mode,sobriety_visibility,sharing_confirmed_at,home_city')
        .eq('user_id', userId)
        .maybeSingle();
      if (!withCity.error) return withCity;
      return supabase
        .from('member_preferences')
        .select('sobriety_date,display_mode,sobriety_visibility,sharing_confirmed_at')
        .eq('user_id', userId)
        .maybeSingle();
    };

    const [pRes, prRes, cRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
      loadPrefs(),
      supabase
        .from('calendar_entries')
        .select('*')
        .eq('user_id', userId)
        .in('category', ['plan', 'date', 'weekly', 'home_group']),
    ]);

    return {
      membership: (mRes.data as MemberMembership | null) || null,
      profile: pRes.data
        ? { ...(pRes.data as Record<string, unknown>), ...((prRes.data as Record<string, unknown>) || {}) }
        : null,
      plans: Array.isArray(cRes.data) ? (cRes.data as Array<Record<string, unknown>>) : [],
      calendarError: cRes.error ? new Error(cRes.error.message) : null,
    };
  } catch (err) {
    return {
      membership: null,
      profile: null,
      plans: [],
      calendarError: err instanceof Error ? err : new Error('Could not load account data.'),
    };
  }
}

export async function fetchCalendarEntries(
  userId: string
): Promise<{ rows: CalendarEntryRow[]; error: Error | null }> {
  try {
    const { data, error } = await supabase
      .from('calendar_entries')
      .select('*')
      .eq('user_id', userId)
      .in('category', ['plan', 'date', 'weekly', 'saved', 'home_group']);
    if (error) return { rows: [], error: new Error(error.message) };
    return {
      rows: Array.isArray(data) ? (data as CalendarEntryRow[]) : [],
      error: null,
    };
  } catch (err) {
    return {
      rows: [],
      error: err instanceof Error ? err : new Error('Could not load your synced calendar.'),
    };
  }
}

export async function saveCalendarEntry(
  userId: string,
  item: Record<string, unknown>,
  category: CalendarCategory = 'date',
  zone = 'America/Chicago'
): Promise<{ data: CalendarEntryRow | null; error: Error | null }> {
  try {
    const { payload, error: validationError } = buildCalendarEntryPayload(
      userId,
      item,
      category,
      zone
    );
    if (validationError || !payload) {
      return { data: null, error: new Error(validationError || 'Invalid calendar entry.') };
    }

    if (category === 'plan' && payload.entry_id) {
      const { data, error } = await supabase
        .from('calendar_entries')
        .upsert(payload, { onConflict: 'user_id,entry_id' })
        .select('*')
        .single();
      if (error) return { data: null, error: new Error(error.message) };
      return { data: data as CalendarEntryRow, error: null };
    }

    const { data, error } = await supabase
      .from('calendar_entries')
      .insert(payload)
      .select('*')
      .single();
    if (!error) return { data: data as CalendarEntryRow, error: null };

    // Handle idempotent retry on unique constraint (user_id, category, reference_id, local_day).
    if (error.code === '23505' && category !== 'plan') {
      let query = supabase
        .from('calendar_entries')
        .select('*')
        .eq('user_id', userId)
        .eq('category', payload.category)
        .eq('reference_id', payload.reference_id);
      if (payload.local_day === null) query = query.is('local_day', null);
      else query = query.eq('local_day', payload.local_day);
      const { data: existing, error: fetchErr } = await query.maybeSingle();
      if (!fetchErr && existing) {
        return { data: existing as CalendarEntryRow, error: null };
      }
    }

    return { data: null, error: new Error(error.message) };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err : new Error('Could not save calendar entry.'),
    };
  }
}

export async function saveHomeGroupEntry(
  userId: string,
  label: string,
  existingEntryId: string | null = null,
  zone = 'America/Chicago'
): Promise<{ data: CalendarEntryRow | null; error: Error | null }> {
  try {
    const trimmed = label.trim();
    if (!trimmed) {
      if (existingEntryId) {
        const { error } = await deleteCalendarEntry(userId, existingEntryId);
        return { data: null, error };
      }
      return { data: null, error: null };
    }

    const { payload, error: validationError } = buildCalendarEntryPayload(
      userId,
      { reference_id: trimmed, title: trimmed, zone },
      'home_group',
      zone
    );
    if (validationError || !payload) {
      return { data: null, error: new Error(validationError || 'Invalid home group.') };
    }

    if (existingEntryId) {
      const { data, error } = await supabase
        .from('calendar_entries')
        .update({
          reference_id: payload.reference_id,
          title: payload.title,
          zone: payload.zone,
        })
        .eq('user_id', userId)
        .eq('entry_id', existingEntryId)
        .select('*')
        .single();
      if (!error) return { data: data as CalendarEntryRow, error: null };
    }

    const { data, error } = await supabase
      .from('calendar_entries')
      .insert(payload)
      .select('*')
      .single();
    if (!error) return { data: data as CalendarEntryRow, error: null };

    if (error.code === '23505') {
      const { data: existing, error: fetchErr } = await supabase
        .from('calendar_entries')
        .select('*')
        .eq('user_id', userId)
        .eq('category', 'home_group')
        .eq('reference_id', payload.reference_id)
        .maybeSingle();
      if (!fetchErr && existing) {
        return { data: existing as CalendarEntryRow, error: null };
      }
    }

    return { data: null, error: new Error(error.message) };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err : new Error('Could not save home group.'),
    };
  }
}

export async function deleteCalendarEntry(
  userId: string,
  entryId: string
): Promise<{ error: Error | null }> {
  try {
    const { error } = await supabase
      .from('calendar_entries')
      .delete()
      .eq('user_id', userId)
      .eq('entry_id', entryId);
    return { error: error ? new Error(error.message) : null };
  } catch (err) {
    return {
      error: err instanceof Error ? err : new Error('Could not remove calendar entry.'),
    };
  }
}


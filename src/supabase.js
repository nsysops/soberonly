import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { isStrictlySoberEvent } from './guardrails-client.js';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});

// Public live feed loaders. Existing tables work immediately.
// New v3 tables gracefully activate once V3_TABLES_ENABLED is turned on.
export async function fetchOfficialUpdates() {
  try {
    const { data, error } = await supabase
      .from('official_updates')
      .select('record_key,item,organizer_reviewed,change_no')
      .order('record_key')
      .limit(500);
    if (error || !Array.isArray(data)) return { events: [], filteredCount: 0, live: false };

    let filteredCount = 0;
    const events = [];
    const seenTitles = new Set();
    for (const row of data) {
      const it = row.item;
      if (!it || it.type !== 'event' || it.withdrawn) continue;
      if (!isStrictlySoberEvent(it)) {
        filteredCount += 1;
        continue;
      }
      const normTitle = String(it.title || '').trim().toLowerCase();
      if (normTitle && seenTitles.has(normTitle)) continue;
      if (normTitle) seenTitles.add(normTitle);
      events.push({
        id: it.id || row.record_key,
        title: it.title || 'Sober Event',
        kind: it.kind === 'Recovery' ? 'Recovery' : 'Social',
        social: it.social || (it.kind === 'Recovery' ? 'Recovery event' : 'Sober event'),
        date: it.date || '',
        time: it.time || '',
        endDate: it.endDate || it.date || '',
        end: it.end || '',
        place: it.place || '',
        address: it.address || '',
        city: it.city || 'Omaha',
        note: it.note || '',
        source: it.source || 'SoberOnly',
        checked: it.checked || '',
        url: it.url || '',
        organizerReviewed: Boolean(row.organizer_reviewed),
        liveSource: 'cloud'
      });
    }
    return { events, filteredCount, live: true };
  } catch {
    return { events: [], filteredCount: 0, live: false };
  }
}

export async function fetchListingStatus() {
  try {
    const { data, error } = await supabase
      .from('listing_status')
      .select('source,result,last_success,repeated_failure');
    if (error || !Array.isArray(data)) return [];
    return data;
  } catch {
    return [];
  }
}

export async function fetchV3Table(table, queryFn) {
  try {
    const q = queryFn ? queryFn(supabase.from(table)) : supabase.from(table).select('*').limit(100);
    const { data, error } = await q;
    if (error || !Array.isArray(data)) return { data: null, ok: false };
    return { data, ok: true };
  } catch {
    return { data: null, ok: false };
  }
}

export async function insertV3Row(table, row) {
  try {
    const { data, error } = await supabase.from(table).insert(row).select('*').maybeSingle();
    if (error) return { data: null, error, synced: false };
    return { data, error: null, synced: true };
  } catch (error) {
    return { data: null, error, synced: false };
  }
}

export async function joinSoberOnly() {
  try {
    const { data, error } = await supabase.rpc('join_soberonly');
    if (error) return { ok: false, error };
    return { ok: data === true, error: null };
  } catch (error) {
    return { ok: false, error };
  }
}

export async function callMemberAction(op, params = {}) {
  try {
    const { data, error } = await supabase.rpc('member_action', { op, params });
    if (error) return { data: null, error };
    return { data, error: null };
  } catch (error) {
    return { data: null, error };
  }
}

export async function saveMemberProfile(card, preferences) {
  try {
    const { data, error } = await supabase.rpc('save_member_profile', { card, preferences });
    if (error) return { ok: false, error };
    return { ok: data === true, error: null };
  } catch (error) {
    return { ok: false, error };
  }
}

export async function loadMemberBundle(userId) {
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

    const [pRes, prRes, cRes, contentRes, safetyRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
      supabase
        .from('member_preferences')
        .select('sobriety_date,display_mode,sobriety_visibility,sharing_confirmed_at')
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('calendar_entries')
        .select('*')
        .eq('user_id', userId)
        .in('category', ['plan', 'date', 'weekly', 'home_group']),
      mRes.data ? callMemberAction('content_options') : Promise.resolve({ data: null }),
      mRes.data ? callMemberAction('safety_status') : Promise.resolve({ data: null })
    ]);

    return {
      membership: mRes.data || null,
      profile: pRes.data ? { ...pRes.data, ...(prRes.data || {}) } : null,
      plans: Array.isArray(cRes.data) ? cRes.data : [],
      contentOptions: contentRes?.data || null,
      safetyStatus: safetyRes?.data || null
    };
  } catch {
    return { membership: null, profile: null, plans: [], contentOptions: null, safetyStatus: null };
  }
}

export async function saveCalendarEntry(userId, item, category = 'date') {
  try {
    const payload = {
      user_id: userId,
      category,
      reference_id: String(item.id),
      title: item.title,
      local_day: item.date || null,
      local_time: item.time || null,
      place: item.place || null,
      address: item.address || null
    };
    const { data, error } = await supabase.from('calendar_entries').insert(payload).select('*').single();
    if (error) return { data: null, error };
    return { data, error: null };
  } catch (error) {
    return { data: null, error };
  }
}

export async function deleteCalendarEntry(userId, entryId) {
  try {
    const { error } = await supabase
      .from('calendar_entries')
      .delete()
      .eq('user_id', userId)
      .eq('entry_id', entryId);
    return { error };
  } catch (error) {
    return { error };
  }
}

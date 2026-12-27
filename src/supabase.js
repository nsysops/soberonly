import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { isStrictlySoberEvent } from './guardrails-client.js';
import { buildCalendarEntryPayload } from './calendar-sync.js';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});

// Public live feed loaders.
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
      const dedupeKey = `${normTitle}|${it.date || ''}|${it.time || ''}`;
      if (normTitle && seenTitles.has(dedupeKey)) continue;
      if (normTitle) seenTitles.add(dedupeKey);
      events.push({
        id: it.id || row.record_key,
        title: it.title || 'Community event',
        kind: it.kind || 'City',
        social: typeof it.social === 'string' ? it.social.trim() : '',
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
        marketId: it.marketId || 'omaha-ne',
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

// Matches live v27/v29 save_member_profile(card jsonb, preferences jsonb) contract strictly.
export async function saveMemberProfile(userId, card, preferences) {
  try {
    const safeCard = {
      user_id: userId,
      handle: String(card.handle || '').trim().toLowerCase(),
      display_name: String(card.display_name || '').trim(),
      city: String(card.city || '').trim(),
      bio: String(card.bio || '').trim(),
      interests: Array.isArray(card.interests) ? card.interests : [],
      discoverable: Boolean(card.discoverable),
      show_badges: true,
      show_founding: Boolean(card.show_founding),
      show_tester: Boolean(card.show_tester),
      show_original: Boolean(card.show_original)
    };
    const safePrefs = {
      user_id: userId,
      sobriety_date: preferences.sobriety_date || null,
      display_mode: preferences.display_mode === 'date' ? 'date' : 'duration',
      sobriety_visibility: preferences.sobriety_visibility || 'private',
      sharing_confirmed_at: preferences.sobriety_visibility === 'private' ? null : (preferences.sharing_confirmed_at || new Date().toISOString())
    };
    if (preferences.home_city?.confirmed === true) {
      safePrefs.home_city = preferences.home_city;
    }
    const { data, error } = await supabase.rpc('save_member_profile', {
      card: safeCard,
      preferences: safePrefs
    });
    if (error) return { ok: false, error };
    return { ok: data === true, error: null };
  } catch (error) {
    return { ok: false, error };
  }
}

// Convenience wrappers for exact live member_action operations
export const fetchPeople = (search = '') => callMemberAction('people', { search });
export const fetchThread = personId => callMemberAction('thread', { person: personId });
export const sendDirectMessage = (personId, body) => callMemberAction('send', { person: personId, body });
export const fetchCrews = () => callMemberAction('crews', { version: 2 });
export const createCrew = title => callMemberAction('crew', { title });
export const joinCrew = crewId => callMemberAction('join', { crew: crewId });
export const leaveCrew = crewId => callMemberAction('leave', { crew: crewId });
export const inviteToCrew = (crew, person) => callMemberAction('invite', { crew, person });
export const createCrewOuting = ({ crew, title, place, starts, capacity, cost, accessibility }) =>
  callMemberAction('outing', { crew, title, place, starts, capacity: Number(capacity), cost, accessibility });
export const cancelCrewOuting = outing => callMemberAction('cancel', { outing });
export const reserveCrewSeat = (outing, revision) => callMemberAction('reserve', { outing, revision: Number(revision) });
export const releaseCrewSeat = outing => callMemberAction('release', { outing });
export const fetchOutingDiscussion = outing => callMemberAction('discuss', { outing });
export const postOutingComment = (outing, body) => callMemberAction('comment', { outing, body });
export const removeOutingComment = (outing, id) => callMemberAction('remove_comment', { outing, id });
export const fetchSharedPlans = () => callMemberAction('shared_plans');
export const shareAvailability = ({ activity, area, until }) => callMemberAction('available', { activity, area, until });
export const hideAvailability = () => callMemberAction('hide_status');
export const proposeGoTogether = ({ person, area, destination, starts, hours }) =>
  callMemberAction('propose', { person, area, destination, starts, hours: String(hours), consent: 'yes' });
export const agreeGoTogether = id => callMemberAction('agree', { id, consent: 'yes' });
export const withdrawGoTogether = id => callMemberAction('withdraw', { id });
export const fetchCommunityStatus = () => callMemberAction('community_status');
export const fetchFounderDashboard = () => callMemberAction('dashboard');
export const toggleFounderSwitch = (name, enabled) =>
  callMemberAction('switch', name === 'community_open' ? { name, enabled, confirm: 'yes' } : { name, enabled });
export const grantFoundingCode = email => callMemberAction('grant_code', { email });
export const cancelFoundingCode = id => callMemberAction('cancel_code', { id });
export const markFeedbackDone = id => callMemberAction('feedback_done', { id });
export const submitMemberFeedback = body => callMemberAction('feedback', { body });
export const fetchCalendarAlerts = () => callMemberAction('alerts');
export const enableCalendarAlerts = () => callMemberAction('enable_alerts');
export const disableCalendarAlerts = () => callMemberAction('disable_alerts');
export const ackCalendarAlerts = revision => callMemberAction('ack_alerts', { revision: Number(revision) });
export const claimRecognitionCode = code => callMemberAction('recognition', { code });
export const submitFeatureVote = choice => callMemberAction('vote', { choice });
export const fetchOrganizers = () => callMemberAction('organizers');
export const claimOrganizerEvent = event => callMemberAction('claim_event', { event });
export const proposeOrganizerEdit = (id, revision, changes) =>
  callMemberAction('propose_edit', { id, revision: Number(revision), changes });
export const founderOrganizerAction = (op, id, revision) =>
  callMemberAction(op, { id, revision: Number(revision), verified: 'yes' });
export const fetchBlocked = () => callMemberAction('blocked');
export const exportAccountData = () => callMemberAction('export');
export const requestAccountDeletion = confirmation => callMemberAction('request_deletion', { confirmation });
export const fetchFounderQueue = () => Promise.all([callMemberAction('review'), callMemberAction('appeals')]);
export const signOutOtherSessions = () => supabase.auth.signOut({ scope: 'others' });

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

    // Retry member_preferences without home_city if v29 migration is not yet applied on live v27.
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

    const [pRes, prRes, cRes, contentRes, safetyRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
      loadPrefs(),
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
      calendarError: cRes.error || null,
      contentOptions: contentRes?.data || null,
      safetyStatus: safetyRes?.data || null
    };
  } catch (err) {
    return { membership: null, profile: null, plans: [], calendarError: err || new Error('Could not load account data.'), contentOptions: null, safetyStatus: null };
  }
}

export async function saveCalendarEntry(userId, item, category = 'date', zone = 'America/Chicago') {
  try {
    const { payload, error: validationError } = buildCalendarEntryPayload(userId, item, category, zone);
    if (validationError || !payload) {
      return { data: null, error: new Error(validationError || 'Invalid calendar entry.') };
    }

    if (category === 'plan' && payload.entry_id) {
      const { data, error } = await supabase
        .from('calendar_entries')
        .upsert(payload, { onConflict: 'user_id,entry_id' })
        .select('*')
        .single();
      if (error) return { data: null, error };
      return { data, error: null };
    }

    const { data, error } = await supabase
      .from('calendar_entries')
      .insert(payload)
      .select('*')
      .single();
    if (!error) return { data, error: null };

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
      if (!fetchErr && existing) return { data: existing, error: null };
    }

    return { data: null, error };
  } catch (error) {
    return { data: null, error };
  }
}

export async function saveHomeGroupEntry(userId, label, existingEntryId = null, zone = 'America/Chicago') {
  try {
    const trimmed = String(label || '').trim();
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
          zone: payload.zone
        })
        .eq('user_id', userId)
        .eq('entry_id', existingEntryId)
        .select('*')
        .single();
      if (!error) return { data, error: null };
    }
    const { data, error } = await supabase
      .from('calendar_entries')
      .insert(payload)
      .select('*')
      .single();
    if (!error) return { data, error: null };
    if (error.code === '23505') {
      const { data: existing, error: fetchErr } = await supabase
        .from('calendar_entries')
        .select('*')
        .eq('user_id', userId)
        .eq('category', 'home_group')
        .eq('reference_id', payload.reference_id)
        .maybeSingle();
      if (!fetchErr && existing) return { data: existing, error: null };
    }
    return { data: null, error };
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

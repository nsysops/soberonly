import { supabase } from '@/lib/supabase';

export interface RpcResult<T = unknown> {
  data: T | null;
  error: Error | null;
}

export async function callMemberAction<T = unknown>(
  op: string,
  params: Record<string, unknown> = {}
): Promise<RpcResult<T>> {
  try {
    const { data, error } = await supabase.rpc('member_action', { op, params });
    if (error) return { data: null, error: new Error(error.message) };
    return { data: (data as T) ?? null, error: null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err : new Error(`Could not complete ${op}.`),
    };
  }
}

export interface ProfileCardInput {
  handle: string;
  display_name: string;
  city: string;
  bio: string;
  interests: string[];
  discoverable: boolean;
  show_founding: boolean;
  show_tester: boolean;
  show_original: boolean;
}

export interface ProfilePreferencesInput {
  sobriety_date: string | null;
  display_mode: 'duration' | 'date';
  sobriety_visibility: 'private' | 'friends' | 'members';
  sharing_confirmed_at: string | null;
  home_city?: { name: string; state: string; confirmed: true };
}

export async function saveMemberProfile(
  userId: string,
  card: ProfileCardInput,
  preferences: ProfilePreferencesInput
): Promise<{ ok: boolean; error: Error | null }> {
  try {
    const safeCard = {
      user_id: userId,
      handle: card.handle.trim().toLowerCase(),
      display_name: card.display_name.trim(),
      city: card.city.trim(),
      bio: card.bio.trim(),
      interests: Array.isArray(card.interests) ? card.interests : [],
      discoverable: Boolean(card.discoverable),
      show_badges: true,
      show_founding: Boolean(card.show_founding),
      show_tester: Boolean(card.show_tester),
      show_original: Boolean(card.show_original),
    };
    const safePrefs: Record<string, unknown> = {
      user_id: userId,
      sobriety_date: preferences.sobriety_date || null,
      display_mode: preferences.display_mode === 'date' ? 'date' : 'duration',
      sobriety_visibility: preferences.sobriety_visibility || 'private',
      sharing_confirmed_at:
        preferences.sobriety_visibility === 'private'
          ? null
          : preferences.sharing_confirmed_at || new Date().toISOString(),
    };
    if (preferences.home_city?.confirmed === true) {
      safePrefs.home_city = preferences.home_city;
    }
    const { data, error } = await supabase.rpc('save_member_profile', {
      card: safeCard,
      preferences: safePrefs,
    });
    if (error) return { ok: false, error: new Error(error.message) };
    return { ok: data === true, error: null };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err : new Error('Could not save profile.'),
    };
  }
}

// Types matching live member_action payloads
export interface MemberPerson {
  id: string;
  handle: string;
  display_name?: string;
  city?: string;
  bio?: string;
  interests?: string[];
  relation?: 'friend' | 'incoming' | 'sent' | 'none' | string;
  unread?: number;
  muted?: boolean;
  milestone?: string;
  founder?: boolean;
  founding_member?: boolean;
  tester?: boolean;
  original_tester?: boolean;
}

export interface DirectMessage {
  id?: string;
  mine: boolean;
  body: string;
  created: string;
}

export interface AvailabilityEntry {
  id?: string;
  handle?: string;
  activity: string;
  area: string;
  until_at: string;
}

export interface SharedPlanInvite {
  id: string;
  handle: string;
  area: string;
  destination?: string | null;
  starts: string;
  until_at: string;
  mine?: boolean;
  agreed?: boolean;
}

export interface SharedPlansResponse {
  mine: AvailabilityEntry | null;
  friends: AvailabilityEntry[];
  plans: SharedPlanInvite[];
}

export interface CrewOuting {
  id: string;
  title: string;
  place: string;
  starts: string;
  capacity: number;
  reserved?: number;
  revision?: number;
  cost?: string;
  accessibility?: string;
  going?: boolean;
  cancelled?: boolean;
  mine?: boolean;
  host?: string;
  crewName?: string;
}

export interface CrewSummary {
  id: string;
  title: string;
  host?: string;
  mine?: boolean;
  joined?: boolean;
  outings?: CrewOuting[];
}

export interface DiscussionComment {
  id: string;
  handle?: string;
  body: string;
  mine?: boolean;
  created?: string;
}

export interface FounderDashboardData {
  settings?: Record<string, boolean>;
  codes?: Array<{ id: string }>;
  notes?: Array<{ id: string; body: string; created: string }>;
}

export interface FounderReportItem {
  id: string;
  handle?: string;
  category?: string;
  reason?: string;
  deletion?: boolean;
  created: string;
}

export interface FounderAppealItem {
  id: string;
  handle?: string;
  reason?: string;
}

export interface OrganizerRequestItem {
  id: string;
  event_key?: string;
  handle?: string;
  status?: string;
  revision?: number;
  proposal?: unknown;
  item?: { title?: string };
}

export interface OrganizersPayload {
  requests?: OrganizerRequestItem[];
  listings?: Array<{ id: string; title?: string; date?: string }>;
}

// People & Safety
export const fetchPeople = (search = '') =>
  callMemberAction<MemberPerson[]>('people', { search });

export const personSafetyAction = (
  op: 'request' | 'accept' | 'disconnect' | 'mute' | 'unmute' | 'block' | 'unblock' | 'report',
  params: { person: string; category?: string; reason?: string }
) => callMemberAction(op, params);

export const fetchBlocked = () =>
  callMemberAction<Array<{ id: string; handle: string }>>('blocked');

export const fetchCommunityStatus = () =>
  callMemberAction<{ open?: boolean }>('community_status');

// Direct Messaging
export const fetchThread = (personId: string) =>
  callMemberAction<DirectMessage[]>('thread', { person: personId });

export const sendDirectMessage = (personId: string, body: string) =>
  callMemberAction('send', { person: personId, body });

// Shared Plans (Free Tonight & Go Together)
export const fetchSharedPlans = () =>
  callMemberAction<SharedPlansResponse>('shared_plans');

export const shareAvailability = (params: { activity: string; area: string; until: string }) =>
  callMemberAction('available', params);

export const hideAvailability = () => callMemberAction('hide_status');

export const proposeGoTogether = (params: {
  person: string;
  area: string;
  destination: string;
  starts: string;
  hours: string;
}) => callMemberAction('propose', { ...params, consent: 'yes' });

export const agreeGoTogether = (id: string) =>
  callMemberAction('agree', { id, consent: 'yes' });

export const withdrawGoTogether = (id: string) =>
  callMemberAction('withdraw', { id });

// Private Crews v2
export const fetchCrews = () =>
  callMemberAction<CrewSummary[]>('crews', { version: 2 });

export const createCrew = (title: string) =>
  callMemberAction('crew', { title });

export const joinCrew = (crew: string) =>
  callMemberAction('join', { crew });

export const leaveCrew = (crew: string) =>
  callMemberAction('leave', { crew });

export const inviteToCrew = (crew: string, person: string) =>
  callMemberAction('invite', { crew, person });

export const createCrewOuting = (params: {
  crew: string;
  title: string;
  place: string;
  starts: string;
  capacity: number;
  cost: string;
  accessibility: string;
}) => callMemberAction('outing', { ...params, capacity: Number(params.capacity) });

export const cancelCrewOuting = (outing: string) =>
  callMemberAction('cancel', { outing });

export const reserveCrewSeat = (outing: string, revision: number) =>
  callMemberAction('reserve', { outing, revision: Number(revision) });

export const releaseCrewSeat = (outing: string) =>
  callMemberAction('release', { outing });

export const fetchOutingDiscussion = (outing: string) =>
  callMemberAction<DiscussionComment[]>('discuss', { outing });

export const postOutingComment = (outing: string, body: string) =>
  callMemberAction('comment', { outing, body });

export const removeOutingComment = (outing: string, id: string) =>
  callMemberAction('remove_comment', { outing, id });

// Account Controls
export const exportAccountData = () =>
  callMemberAction<Record<string, unknown>>('export');

export const requestAccountDeletion = (confirmation: 'DELETE') =>
  callMemberAction('request_deletion', { confirmation });

export const signOutOtherSessions = async (): Promise<{ error: Error | null }> => {
  try {
    const { error } = await supabase.auth.signOut({ scope: 'others' });
    return { error: error ? new Error(error.message) : null };
  } catch (err) {
    return {
      error: err instanceof Error ? err : new Error('Could not sign out other devices.'),
    };
  }
};

// Founder Desk (role-gated owner only)
export const fetchFounderDashboard = () =>
  callMemberAction<FounderDashboardData>('dashboard');

export const toggleFounderSwitch = (name: string, enabled: boolean) =>
  callMemberAction(
    'switch',
    name === 'community_open' ? { name, enabled, confirm: 'yes' } : { name, enabled }
  );

export const fetchFounderQueue = () =>
  Promise.all([
    callMemberAction<FounderReportItem[]>('review'),
    callMemberAction<FounderAppealItem[]>('appeals'),
  ]);

export const resolveFounderReport = (flag: string) =>
  callMemberAction('resolve', { flag });

export const handleFounderAppeal = (op: 'restore' | 'uphold', flag: string) =>
  callMemberAction(op, { flag });

export const grantFoundingCode = (email: string) =>
  callMemberAction<{ code: string }>('grant_code', { email });

export const cancelFoundingCode = (id: string) =>
  callMemberAction('cancel_code', { id });

export const markFeedbackDone = (id: string) =>
  callMemberAction('feedback_done', { id });

export const fetchOrganizers = () =>
  callMemberAction<OrganizersPayload>('organizers');

export const founderOrganizerAction = (
  op: 'approve_editor' | 'publish_edit' | 'reject_edit' | 'revoke_editor',
  id: string,
  revision: number
) => callMemberAction(op, { id, revision: Number(revision), verified: 'yes' });

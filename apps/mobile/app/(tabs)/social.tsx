import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import { buildFilteredSchedule, localNowParts, type ScheduleItem } from '@soberonly/core';
import { CalendarHandoffSheet } from '@/components/CalendarHandoffSheet';
import { FreeTonightSheet } from '@/components/FreeTonightSheet';
import {
  CreateCrewOutingSheet,
  CrewDiscussionSheet,
  ProposeGoTogetherSheet,
  ReportMemberSheet,
} from '@/components/SocialSheets';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { useAuth } from '@/context/AuthContext';
import { useCalendar } from '@/context/CalendarContext';
import { useSchedule } from '@/context/ScheduleContext';
import { useToast } from '@/context/ToastContext';
import { buildPublicEventSharePayload, isShareablePublicEvent } from '@/lib/deepLinks';
import {
  agreeGoTogether,
  cancelCrewOuting,
  createCrew,
  fetchCommunityStatus,
  fetchCrews,
  fetchPeople,
  fetchSharedPlans,
  fetchThread,
  hideAvailability,
  inviteToCrew,
  joinCrew,
  leaveCrew,
  personSafetyAction,
  releaseCrewSeat,
  reserveCrewSeat,
  saveMemberProfile,
  sendDirectMessage,
  withdrawGoTogether,
  type CrewOuting,
  type CrewSummary,
  type DirectMessage,
  type MemberPerson,
  type SharedPlansResponse,
} from '@/lib/memberApi';
import { openNativeMaps } from '@/lib/nativeMaps';
import { readCacheJson, writeCacheJson } from '@/lib/offlineCache';
import { CARD_SHADOW, COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

type SocialSubTab = 'free' | 'go' | 'crews' | 'chat' | 'milestones';

const SUB_TABS: Array<[SocialSubTab, string]> = [
  ['free', 'Free Tonight'],
  ['go', 'Go Together'],
  ['crews', 'Crews'],
  ['chat', 'Chat'],
  ['milestones', 'Milestones'],
];

const CHEER_OPTIONS = ['Proud of you', 'Coffee on me', 'Let us celebrate'] as const;

function formatStamp(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export default function SocialScreen() {
  const params = useLocalSearchParams<{ sub?: string; person?: string }>();
  const { showToast } = useToast();
  const { user, profile, openAuthModal, refreshMember } = useAuth();
  const { savedIds, toggleSaveItem } = useCalendar();
  const { events, meetings, cityShort, cityZone } = useSchedule();

  const [sub, setSub] = useState<SocialSubTab>('go');
  const [refreshing, setRefreshing] = useState(false);
  const [communityOpen, setCommunityOpen] = useState(true);

  // Live RPC state
  const [people, setPeople] = useState<MemberPerson[]>([]);
  const [peopleSearch, setPeopleSearch] = useState('');
  const [activePersonId, setActivePersonId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [showPublicPicker, setShowPublicPicker] = useState(false);

  const [sharedPlans, setSharedPlans] = useState<SharedPlansResponse>({
    mine: null,
    friends: [],
    plans: [],
  });
  const [crews, setCrews] = useState<CrewSummary[]>([]);
  const [newCrewTitle, setNewCrewTitle] = useState('');
  const [cheers, setCheers] = useState<Record<string, string>>({});
  const [keepsakeSaved, setKeepsakeSaved] = useState(false);

  // Sheets
  const [freeOpen, setFreeOpen] = useState(false);
  const [proposeOpen, setProposeOpen] = useState(false);
  const [proposeTargetId, setProposeTargetId] = useState<string | undefined>(undefined);
  const [outingCrew, setOutingCrew] = useState<{ id: string; title: string } | null>(null);
  const [discussionOuting, setDiscussionOuting] = useState<CrewOuting | null>(null);
  const [reportTarget, setReportTarget] = useState<{ id: string; handle: string } | null>(null);
  const [calendarItem, setCalendarItem] = useState<ScheduleItem | null>(null);

  useEffect(() => {
    const incoming = params.sub;
    if (incoming === 'free' || incoming === 'go' || incoming === 'crews' || incoming === 'chat' || incoming === 'milestones') {
      setSub(incoming);
    }
    if (typeof params.person === 'string' && params.person) {
      setActivePersonId(params.person);
    }
  }, [params.sub, params.person]);

  const loadSocialData = useCallback(
    async (searchQuery = peopleSearch) => {
      if (!user) {
        setPeople([]);
        setSharedPlans({ mine: null, friends: [], plans: [] });
        setCrews([]);
        setMessages([]);
        setActivePersonId(null);
        return;
      }
      setRefreshing(true);
      try {
        const [statusRes, peopleRes, spRes, crewsRes] = await Promise.all([
          fetchCommunityStatus(),
          fetchPeople(searchQuery),
          fetchSharedPlans(),
          fetchCrews(),
        ]);
        if (typeof statusRes.data?.open === 'boolean') {
          setCommunityOpen(statusRes.data.open);
        }
        setPeople(Array.isArray(peopleRes.data) ? peopleRes.data : []);
        setSharedPlans(
          spRes.data && typeof spRes.data === 'object'
            ? {
                mine: spRes.data.mine || null,
                friends: Array.isArray(spRes.data.friends) ? spRes.data.friends : [],
                plans: Array.isArray(spRes.data.plans) ? spRes.data.plans : [],
              }
            : { mine: null, friends: [], plans: [] }
        );
        setCrews(Array.isArray(crewsRes.data) ? crewsRes.data : []);
      } finally {
        setRefreshing(false);
      }
    },
    [user, peopleSearch]
  );

  useEffect(() => {
    void loadSocialData('');
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    void readCacheJson<{ savedAt?: string }>(`milestone_keepsake_${user.id}`).then((res) => {
      setKeepsakeSaved(Boolean(res.value?.savedAt));
    });
  }, [user?.id]);

  const loadThreadFor = useCallback(
    async (personId: string) => {
      setActivePersonId(personId);
      const { data, error } = await fetchThread(personId);
      if (error) {
        showToast(error.message || 'Could not load messages.');
        return;
      }
      setMessages(Array.isArray(data) ? data : []);
    },
    [showToast]
  );

  useEffect(() => {
    if (user && activePersonId && sub === 'chat') {
      void loadThreadFor(activePersonId);
    }
  }, [user, activePersonId, sub]);

  const friends = useMemo(() => people.filter((p) => p.relation === 'friend'), [people]);
  const milestoneMembers = useMemo(() => people.filter((p) => Boolean(p.milestone)), [people]);
  const activePerson = useMemo(
    () => people.find((p) => p.id === activePersonId) || null,
    [people, activePersonId]
  );

  const shareableEvents = useMemo(() => {
    const now = localNowParts(cityZone);
    return buildFilteredSchedule({
      events,
      meetings,
      cityShort,
      timeZone: cityZone,
      period: 'upcoming',
      category: 'outings',
      now,
    })
      .filter((item) => isShareablePublicEvent(item))
      .slice(0, 6);
  }, [events, meetings, cityShort, cityZone]);

  const allOutings = useMemo(
    () =>
      crews
        .flatMap((c) =>
          (Array.isArray(c.outings) ? c.outings : []).map((o) => ({
            ...o,
            crewName: c.title,
            mine: c.mine,
            host: c.host,
          }))
        )
        .sort((a, b) => String(a.starts || '').localeCompare(String(b.starts || ''))),
    [crews]
  );

  const milestoneSharingOn =
    String(profile?.sobriety_visibility || 'private') !== 'private' &&
    Boolean(profile?.sharing_confirmed_at);

  const handleToggleMilestoneShare = async (nextOn: boolean) => {
    if (!user) return openAuthModal('login');
    const handle = String(profile?.handle || '').trim();
    if (!handle) {
      showToast('Set your profile handle on soberonly.com/app/ first before sharing milestones.');
      return;
    }
    const res = await saveMemberProfile(
      user.id,
      {
        handle,
        display_name: String(profile?.display_name || ''),
        city: String(profile?.city || cityShort),
        bio: String(profile?.bio || ''),
        interests: Array.isArray(profile?.interests) ? (profile.interests as string[]) : [],
        discoverable: Boolean(profile?.discoverable),
        show_founding: profile?.show_founding !== false,
        show_tester: profile?.show_tester !== false,
        show_original: Boolean(profile?.show_original),
      },
      {
        sobriety_date: typeof profile?.sobriety_date === 'string' ? profile.sobriety_date : null,
        display_mode: profile?.display_mode === 'date' ? 'date' : 'duration',
        sobriety_visibility: nextOn ? 'friends' : 'private',
        sharing_confirmed_at: nextOn ? new Date().toISOString() : null,
      }
    );
    if (!res.ok) {
      showToast(res.error?.message || 'Could not update milestone preference.');
      return;
    }
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    await refreshMember();
    showToast(nextOn ? 'Milestone sharing turned on for accepted friends' : 'Milestone returned to private');
  };

  const handleSaveKeepsake = async () => {
    if (!user) return;
    await writeCacheJson(`milestone_keepsake_${user.id}`, {
      savedAt: new Date().toISOString(),
      mode: milestoneSharingOn ? 'friends' : 'private',
    });
    setKeepsakeSaved(true);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    showToast('Private keepsake card saved on this device');
  };

  const handleSendMessage = async (overrideBody?: string) => {
    if (!activePersonId) return;
    const text = (overrideBody ?? chatDraft).trim();
    if (!text) return;
    const { error } = await sendDirectMessage(activePersonId, text);
    if (error) return showToast(error.message || 'Could not send message.');
    if (!overrideBody) setChatDraft('');
    setShowPublicPicker(false);
    await loadThreadFor(activePersonId);
  };

  const handleSafetyOp = async (
    op: 'request' | 'accept' | 'disconnect' | 'mute' | 'unmute' | 'block',
    personId: string
  ) => {
    if (op === 'block') {
      Alert.alert(
        'Block member',
        'Block this member and remove any connection or conversation?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Block',
            style: 'destructive',
            onPress: () => {
              void personSafetyAction('block', { person: personId }).then(({ error }) => {
                if (error) return showToast(error.message);
                if (activePersonId === personId) {
                  setActivePersonId(null);
                  setMessages([]);
                }
                void loadSocialData();
                showToast('Member blocked.');
              });
            },
          },
        ]
      );
      return;
    }
    const { error } = await personSafetyAction(op, { person: personId });
    if (error) return showToast(error.message || `Could not complete ${op}.`);
    await loadSocialData();
    showToast(
      op === 'request'
        ? 'Friend request sent'
        : op === 'accept'
        ? 'Friend request accepted'
        : op === 'disconnect'
        ? 'Connection updated'
        : op === 'mute'
        ? 'Member muted'
        : 'Member unmuted'
    );
  };

  const handleCreateCrew = async () => {
    const title = newCrewTitle.trim();
    if (!title) return showToast('Enter a crew name first.');
    const { error } = await createCrew(title);
    if (error) return showToast(error.message || 'Could not create crew.');
    setNewCrewTitle('');
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    await loadSocialData();
    showToast('Crew created');
  };

  const renderSignedOutCard = (title: string, body: string) => (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardBody}>{body}</Text>
      <View style={styles.btnRow}>
        <Pressable onPress={() => openAuthModal('login')} style={styles.sunBtn}>
          <Text style={styles.sunBtnText}>Sign in</Text>
        </Pressable>
        <Pressable onPress={() => openAuthModal('join')} style={styles.outlineBtn}>
          <Text style={styles.outlineBtnText}>Create account</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadSocialData()}
            tintColor={COLORS.sun}
          />
        }
      >
        <View style={styles.header}>
          <Text style={styles.pageTitle}>Social</Text>
          <Text style={styles.pageSubtitle}>
            Accepted friends only. Discovery starts off until you turn it on.
          </Text>
        </View>

        {user && !communityOpen ? (
          <View style={styles.pausedBanner}>
            <Text style={styles.pausedText}>
              New messages, connections, and shared plans are paused right now. You can still report, block, or withdraw.
            </Text>
          </View>
        ) : null}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {SUB_TABS.map(([key, label]) => {
            const active = sub === key;
            return (
              <Pressable
                key={key}
                onPress={() => setSub(key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {!user ? (
          renderSignedOutCard(
            'Private sober network',
            'Sign in to share Free Tonight availability, propose Go Together plans, join private Crews, exchange direct messages, and manage opt-in milestones. Zero fictional profiles are displayed.'
          )
        ) : sub === 'free' ? (
          <View style={styles.stack}>
            <View style={styles.card}>
              <View style={styles.cardTopRow}>
                <Text style={styles.cardTitle}>Your availability</Text>
                <View style={[styles.pill, sharedPlans.mine ? styles.pillMint : styles.pillSoft]}>
                  <Text style={[styles.pillText, sharedPlans.mine ? styles.textMint : styles.textSec]}>
                    {sharedPlans.mine ? 'Live' : 'Hidden'}
                  </Text>
                </View>
              </View>
              {sharedPlans.mine ? (
                <Text style={styles.cardBody}>
                  {sharedPlans.mine.activity} in {sharedPlans.mine.area} until {formatStamp(sharedPlans.mine.until_at)}.
                </Text>
              ) : (
                <Text style={styles.cardBody}>
                  Shared strictly with accepted friends. Expires automatically so old availability never lingers.
                </Text>
              )}
              <View style={styles.btnRow}>
                <Pressable onPress={() => setFreeOpen(true)} style={styles.inkBtnFlex}>
                  <Text style={styles.inkBtnText}>
                    {sharedPlans.mine ? 'Update window' : 'Share Free Tonight (2 taps)'}
                  </Text>
                </Pressable>
                {sharedPlans.mine ? (
                  <Pressable
                    onPress={() => {
                      void hideAvailability().then(({ error }) => {
                        if (error) return showToast(error.message);
                        void loadSocialData();
                        showToast('Availability hidden');
                      });
                    }}
                    style={styles.outlineBtn}
                  >
                    <Text style={styles.outlineBtnText}>Hide now</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Friends free now ({sharedPlans.friends.length})</Text>
              {sharedPlans.friends.length > 0 ? (
                sharedPlans.friends.map((f, idx) => (
                  <View key={`${f.id || f.handle}-${idx}`} style={styles.itemRow}>
                    <View style={styles.flex1}>
                      <Text style={styles.rowTitle}>@{f.handle}</Text>
                      <Text style={styles.rowSub}>
                        {f.activity}, {f.area}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        setProposeTargetId(f.id);
                        setProposeOpen(true);
                      }}
                      style={styles.sunSmallBtn}
                    >
                      <Text style={styles.sunBtnText}>Invite</Text>
                    </Pressable>
                  </View>
                ))
              ) : (
                <Text style={styles.emptyText}>
                  No accepted friends are sharing availability right now.
                </Text>
              )}
            </View>
          </View>
        ) : sub === 'go' ? (
          <View style={styles.stack}>
            <View style={styles.card}>
              <View style={styles.cardTopRow}>
                <View style={[styles.pill, styles.pillSky]}>
                  <Text style={[styles.pillText, styles.textSky]}>Mutual reveal</Text>
                </View>
                <Pressable
                  onPress={() => {
                    setProposeTargetId(undefined);
                    setProposeOpen(true);
                  }}
                  style={styles.inkSmallBtn}
                >
                  <Text style={styles.inkBtnText}>Propose plan</Text>
                </Pressable>
              </View>
              <Text style={styles.cardBody}>
                Share only a broad area and time first. The exact venue is revealed only when both accepted friends agree.
              </Text>
            </View>

            {sharedPlans.plans.length > 0 ? (
              sharedPlans.plans.map((p) => (
                <View key={p.id} style={styles.card}>
                  <View style={styles.cardTopRow}>
                    <View style={[styles.pill, p.agreed ? styles.pillMint : styles.pillGold]}>
                      <Text style={[styles.pillText, p.agreed ? styles.textMint : styles.textAmber]}>
                        {p.agreed ? 'Agreed' : p.mine ? 'Waiting for reply' : 'Invitation'}
                      </Text>
                    </View>
                    <Text style={styles.metaText}>@{p.handle}</Text>
                  </View>
                  <Text style={styles.cardTitle}>
                    {p.agreed && p.destination ? p.destination : `${p.area}`}
                  </Text>
                  <Text style={styles.cardBody}>
                    {formatStamp(p.starts)} to {formatStamp(p.until_at)}
                  </Text>
                  {!p.destination ? (
                    <Text style={styles.metaText}>Exact venue stays hidden until both agree.</Text>
                  ) : null}
                  <View style={styles.btnWrapRow}>
                    {!p.mine && !p.agreed ? (
                      <Pressable
                        onPress={() => {
                          void agreeGoTogether(p.id).then(async ({ error }) => {
                            if (error) return showToast(error.message);
                            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
                            await loadSocialData();
                            showToast('Both agreed: destination revealed');
                          });
                        }}
                        style={styles.sunSmallBtn}
                      >
                        <Text style={styles.sunBtnText}>Agree to reveal destination</Text>
                      </Pressable>
                    ) : null}
                    {p.agreed && p.destination ? (
                      <>
                        <Pressable
                          onPress={() => void openNativeMaps(p.destination!, undefined, cityShort)}
                          style={styles.outlineSmallBtn}
                        >
                          <Text style={styles.outlineBtnText}>Directions</Text>
                        </Pressable>
                        <Pressable
                          onPress={() =>
                            setCalendarItem({
                              id: `go-${p.id}`,
                              type: 'event',
                              cat: 'social',
                              tag: 'Go Together',
                              isRecovery: false,
                              title: p.destination || 'Shared plan',
                              when: formatStamp(p.starts),
                              place: p.destination || p.area,
                              date: String(p.starts || '').slice(0, 10),
                              time: String(p.starts || '').slice(11, 16) || '19:00',
                            })
                          }
                          style={styles.outlineSmallBtn}
                        >
                          <Text style={styles.outlineBtnText}>Calendar</Text>
                        </Pressable>
                      </>
                    ) : null}
                    <Pressable
                      onPress={() => {
                        void withdrawGoTogether(p.id).then(({ error }) => {
                          if (error) return showToast(error.message);
                          void loadSocialData();
                          showToast(p.mine || p.agreed ? 'Plan withdrawn' : 'Invitation declined');
                        });
                      }}
                      style={styles.outlineSmallBtn}
                    >
                      <Text style={styles.outlineBtnText}>
                        {p.mine || p.agreed ? 'Withdraw' : 'Decline quietly'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ))
            ) : (
              <View style={styles.card}>
                <Text style={styles.emptyText}>
                  No active Go Together invitations yet. Tap Propose plan to invite an accepted friend.
                </Text>
              </View>
            )}
          </View>
        ) : sub === 'crews' ? (
          <View style={styles.stack}>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Private Crews (up to 20)</Text>
              <Text style={styles.cardBody}>
                Shows seat counts only. Public attendee rosters stay hidden for privacy.
              </Text>
              <View style={styles.btnRow}>
                <TextInput
                  style={[styles.input, styles.flex1]}
                  value={newCrewTitle}
                  onChangeText={setNewCrewTitle}
                  placeholder="New crew name"
                  placeholderTextColor={COLORS.inkMuted}
                  maxLength={60}
                />
                <Pressable onPress={() => void handleCreateCrew()} style={styles.inkSmallBtn}>
                  <Text style={styles.inkBtnText}>Create</Text>
                </Pressable>
              </View>
            </View>

            {crews.length > 0 ? (
              crews.map((c) => (
                <View key={c.id} style={styles.card}>
                  <View style={styles.cardTopRow}>
                    <View style={[styles.pill, styles.pillGold]}>
                      <Text style={[styles.pillText, styles.textAmber]}>Private Crew</Text>
                    </View>
                    <Text style={styles.metaText}>@{c.host || 'host'}</Text>
                  </View>
                  <Text style={styles.cardTitle}>{c.title}</Text>
                  <Text style={styles.metaText}>
                    {c.mine ? 'Hosted by you' : c.joined ? 'Member' : 'Invited'}
                  </Text>
                  <View style={styles.btnWrapRow}>
                    {c.mine ? (
                      <>
                        <Pressable
                          onPress={() => setOutingCrew({ id: c.id, title: c.title })}
                          style={styles.sunSmallBtn}
                        >
                          <Text style={styles.sunBtnText}>New outing</Text>
                        </Pressable>
                        {friends[0] ? (
                          <Pressable
                            onPress={() => {
                              void inviteToCrew(c.id, friends[0].id).then(({ error }) => {
                                if (error) return showToast(error.message);
                                showToast(`Invited @${friends[0].handle}`);
                              });
                            }}
                            style={styles.outlineSmallBtn}
                          >
                            <Text style={styles.outlineBtnText}>Invite @{friends[0].handle}</Text>
                          </Pressable>
                        ) : null}
                      </>
                    ) : c.joined ? (
                      <Pressable
                        onPress={() => {
                          void leaveCrew(c.id).then(({ error }) => {
                            if (error) return showToast(error.message);
                            void loadSocialData();
                            showToast('Left crew');
                          });
                        }}
                        style={styles.outlineSmallBtn}
                      >
                        <Text style={styles.outlineBtnText}>Leave crew</Text>
                      </Pressable>
                    ) : (
                      <>
                        <Pressable
                          onPress={() => {
                            void joinCrew(c.id).then(({ error }) => {
                              if (error) return showToast(error.message);
                              void loadSocialData();
                              showToast('Joined crew');
                            });
                          }}
                          style={styles.sunSmallBtn}
                        >
                          <Text style={styles.sunBtnText}>Join crew</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            void leaveCrew(c.id).then(({ error }) => {
                              if (error) return showToast(error.message);
                              void loadSocialData();
                            });
                          }}
                          style={styles.outlineSmallBtn}
                        >
                          <Text style={styles.outlineBtnText}>Decline</Text>
                        </Pressable>
                      </>
                    )}
                  </View>
                </View>
              ))
            ) : (
              <View style={styles.card}>
                <Text style={styles.emptyText}>
                  No crews yet. Create one above and invite accepted friends.
                </Text>
              </View>
            )}

            {allOutings.length > 0 ? (
              <View style={styles.stack}>
                <Text style={styles.sectionTitle}>Crew outings ({allOutings.length})</Text>
                {allOutings.map((o) => (
                  <View key={o.id} style={styles.card}>
                    <View style={styles.cardTopRow}>
                      <View style={[styles.pill, styles.pillSoft]}>
                        <Text style={[styles.pillText, styles.textSec]}>{o.crewName || 'Crew'}</Text>
                      </View>
                      <Text style={styles.metaText}>
                        {Number(o.reserved || 0)} of {Number(o.capacity || 0)} seats
                      </Text>
                    </View>
                    <Text style={styles.cardTitle}>{o.title}</Text>
                    <Text style={styles.cardBody}>
                      {formatStamp(o.starts)}, {o.place}
                    </Text>
                    {o.cancelled ? (
                      <Text style={styles.cancelledText}>Cancelled by host (discussion closed)</Text>
                    ) : (
                      <>
                        {Number(o.revision || 1) > 1 ? (
                          <Text style={styles.reconfirmText}>
                            Details updated (rev {o.revision}). Confirm your seat before heading out.
                          </Text>
                        ) : null}
                        <View style={styles.btnWrapRow}>
                          {!o.mine ? (
                            o.going ? (
                              <Pressable
                                onPress={() => {
                                  void releaseCrewSeat(o.id).then(({ error }) => {
                                    if (error) return showToast(error.message);
                                    void loadSocialData();
                                    showToast('Seat released');
                                  });
                                }}
                                style={styles.outlineSmallBtn}
                              >
                                <Text style={styles.outlineBtnText}>Release seat</Text>
                              </Pressable>
                            ) : (
                              <Pressable
                                onPress={() => {
                                  void reserveCrewSeat(o.id, Number(o.revision || 1)).then(async ({ error }) => {
                                    if (error) return showToast(error.message);
                                    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
                                    await loadSocialData();
                                    showToast('Seat reserved privately');
                                  });
                                }}
                                style={styles.inkSmallBtn}
                              >
                                <Text style={styles.inkBtnText}>Reserve seat</Text>
                              </Pressable>
                            )
                          ) : null}
                          <Pressable
                            onPress={() => setDiscussionOuting(o)}
                            style={styles.outlineSmallBtn}
                          >
                            <Text style={styles.outlineBtnText}>Discussion</Text>
                          </Pressable>
                          {o.mine ? (
                            <Pressable
                              onPress={() => {
                                void cancelCrewOuting(o.id).then(({ error }) => {
                                  if (error) return showToast(error.message);
                                  void loadSocialData();
                                  showToast('Outing cancelled');
                                });
                              }}
                              style={styles.outlineSmallBtn}
                            >
                              <Text style={styles.dangerText}>Cancel</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      </>
                    )}
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : sub === 'chat' ? (
          <View style={styles.stack}>
            {activePerson ? (
              <View style={styles.card}>
                <View style={styles.threadHeader}>
                  <Pressable onPress={() => setActivePersonId(null)} hitSlop={8}>
                    <Text style={styles.backLink}>Back</Text>
                  </Pressable>
                  <Text style={styles.threadTitle} numberOfLines={1}>
                    @{activePerson.handle}
                  </Text>
                  <View style={styles.safetyRow}>
                    <Pressable
                      onPress={() =>
                        void handleSafetyOp(activePerson.muted ? 'unmute' : 'mute', activePerson.id)
                      }
                      style={styles.miniSafetyBtn}
                    >
                      <Text style={styles.miniSafetyText}>
                        {activePerson.muted ? 'Unmute' : 'Mute'}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void handleSafetyOp('block', activePerson.id)}
                      style={styles.miniSafetyBtn}
                    >
                      <Text style={styles.miniSafetyText}>Block</Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        setReportTarget({ id: activePerson.id, handle: activePerson.handle })
                      }
                      style={styles.miniReportBtn}
                    >
                      <Text style={styles.miniReportText}>Report</Text>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.messagesList}>
                  {messages.length === 0 ? (
                    <Text style={styles.emptyText}>No messages yet. Say hello.</Text>
                  ) : (
                    messages.map((m, idx) => (
                      <View
                        key={m.id || `${m.created}-${idx}`}
                        style={[styles.bubbleRow, m.mine ? styles.bubbleRight : styles.bubbleLeft]}
                      >
                        <View style={[styles.bubble, m.mine ? styles.bubbleMine : styles.bubbleThem]}>
                          <Text style={[styles.bubbleText, m.mine && styles.bubbleTextMine]}>
                            {m.body}
                          </Text>
                        </View>
                      </View>
                    ))
                  )}
                </View>

                <Text style={styles.metaText}>
                  Lock-screen preview when redacted push is on: &quot;New message&quot;
                </Text>

                {showPublicPicker ? (
                  <View style={styles.pickerBox}>
                    <Text style={styles.rowTitle}>Share a public sober event</Text>
                    {shareableEvents.length > 0 ? (
                      shareableEvents.map((ev) => (
                        <Pressable
                          key={ev.id}
                          onPress={() => {
                            const payload = buildPublicEventSharePayload(ev);
                            if (payload) void handleSendMessage(payload.message);
                          }}
                          style={styles.pickerRow}
                        >
                          <Text style={styles.rowTitle} numberOfLines={1}>{ev.title}</Text>
                          <Text style={styles.rowSub}>{ev.when}</Text>
                        </Pressable>
                      ))
                    ) : (
                      <Text style={styles.emptyText}>No public sober events cached right now.</Text>
                    )}
                  </View>
                ) : null}

                <View style={styles.btnRow}>
                  <TextInput
                    style={[styles.input, styles.flex1]}
                    value={chatDraft}
                    onChangeText={setChatDraft}
                    placeholder="Write a message"
                    placeholderTextColor={COLORS.inkMuted}
                    maxLength={1000}
                  />
                  <Pressable onPress={() => void handleSendMessage()} style={styles.sunSmallBtn}>
                    <Text style={styles.sunBtnText}>Send</Text>
                  </Pressable>
                </View>

                <Pressable onPress={() => setShowPublicPicker((v) => !v)}>
                  <Text style={styles.backLink}>
                    {showPublicPicker ? 'Hide public event picker' : 'Share public event card'}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <>
                <View style={styles.card}>
                  <View style={styles.btnRow}>
                    <TextInput
                      style={[styles.input, styles.flex1]}
                      value={peopleSearch}
                      onChangeText={setPeopleSearch}
                      placeholder="Search by handle, city, or interest"
                      placeholderTextColor={COLORS.inkMuted}
                    />
                    <Pressable onPress={() => void loadSocialData(peopleSearch)} style={styles.inkSmallBtn}>
                      <Text style={styles.inkBtnText}>Search</Text>
                    </Pressable>
                  </View>
                </View>

                {people.length > 0 ? (
                  people.map((p) => (
                    <View key={p.id} style={styles.card}>
                      <View style={styles.cardTopRow}>
                        <View style={styles.flex1}>
                          <Text style={styles.cardTitle}>
                            {p.display_name || `@${p.handle}`}
                          </Text>
                          <Text style={styles.metaText}>
                            @{p.handle}
                            {p.city ? `, ${p.city}` : ''}
                          </Text>
                        </View>
                        {p.unread && p.unread > 0 ? (
                          <View style={[styles.pill, styles.pillSun]}>
                            <Text style={[styles.pillText, styles.textSun]}>{p.unread} new</Text>
                          </View>
                        ) : null}
                      </View>
                      <View style={styles.btnWrapRow}>
                        {p.relation === 'friend' ? (
                          <>
                            <Pressable onPress={() => void loadThreadFor(p.id)} style={styles.sunSmallBtn}>
                              <Text style={styles.sunBtnText}>Message</Text>
                            </Pressable>
                            <Pressable
                              onPress={() => void handleSafetyOp(p.muted ? 'unmute' : 'mute', p.id)}
                              style={styles.outlineSmallBtn}
                            >
                              <Text style={styles.outlineBtnText}>{p.muted ? 'Unmute' : 'Mute'}</Text>
                            </Pressable>
                          </>
                        ) : p.relation === 'incoming' ? (
                          <>
                            <Pressable
                              onPress={() => void handleSafetyOp('accept', p.id)}
                              style={styles.sunSmallBtn}
                            >
                              <Text style={styles.sunBtnText}>Accept</Text>
                            </Pressable>
                            <Pressable
                              onPress={() => void handleSafetyOp('disconnect', p.id)}
                              style={styles.outlineSmallBtn}
                            >
                              <Text style={styles.outlineBtnText}>Decline</Text>
                            </Pressable>
                          </>
                        ) : p.relation === 'sent' ? (
                          <Pressable
                            onPress={() => void handleSafetyOp('disconnect', p.id)}
                            style={styles.outlineSmallBtn}
                          >
                            <Text style={styles.outlineBtnText}>Cancel request</Text>
                          </Pressable>
                        ) : (
                          <Pressable
                            onPress={() => void handleSafetyOp('request', p.id)}
                            style={styles.inkSmallBtn}
                          >
                            <Text style={styles.inkBtnText}>Add friend</Text>
                          </Pressable>
                        )}
                        <Pressable
                          onPress={() => setReportTarget({ id: p.id, handle: p.handle })}
                          style={styles.outlineSmallBtn}
                        >
                          <Text style={styles.outlineBtnText}>Report</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => void handleSafetyOp('block', p.id)}
                          style={styles.outlineSmallBtn}
                        >
                          <Text style={styles.dangerText}>Block</Text>
                        </Pressable>
                      </View>
                    </View>
                  ))
                ) : (
                  <View style={styles.card}>
                    <Text style={styles.emptyText}>
                      No connections yet. Search for a friend who turned on discovery. Zero sample accounts are displayed.
                    </Text>
                  </View>
                )}
              </>
            )}
          </View>
        ) : (
          <View style={styles.stack}>
            <View style={styles.card}>
              <View style={styles.cardTopRow}>
                <View style={[styles.pill, styles.pillMint]}>
                  <Text style={[styles.pillText, styles.textMint]}>Opt-in only</Text>
                </View>
                <View style={[styles.pill, styles.pillSoft]}>
                  <Text style={[styles.pillText, styles.textSec]}>
                    {milestoneSharingOn ? 'Shared with friends' : 'Private by default'}
                  </Text>
                </View>
              </View>
              <Text style={styles.cardBody}>
                Sobriety dates stay hidden unless you choose to share a milestone with accepted friends.
              </Text>
              <View style={styles.toggleRow}>
                <View style={styles.flex1}>
                  <Text style={styles.rowTitle}>Share milestone with accepted friends</Text>
                  <Text style={styles.rowSub}>
                    {milestoneSharingOn ? 'Visible to accepted friends' : 'Off by default'}
                  </Text>
                </View>
                <ToggleSwitch
                  value={milestoneSharingOn}
                  onValueChange={(val) => void handleToggleMilestoneShare(val)}
                  accessibilityLabel="Share milestone with accepted friends"
                />
              </View>
            </View>

            <View style={[styles.card, styles.keepsakeCard]}>
              <Text style={styles.rowTitle}>Private Keepsake Card</Text>
              <Text style={styles.cardBody}>
                {keepsakeSaved
                  ? 'Saved privately on this device. Never posted publicly.'
                  : 'Save a quiet keepsake card strictly on this device.'}
              </Text>
              <Pressable onPress={() => void handleSaveKeepsake()} style={styles.inkSmallBtn}>
                <Text style={styles.inkBtnText}>
                  {keepsakeSaved ? 'Update keepsake card' : 'Save private keepsake card'}
                </Text>
              </Pressable>
            </View>

            {milestoneMembers.length > 0 ? (
              milestoneMembers.map((m) => (
                <View key={m.id} style={styles.card}>
                  <Text style={styles.cardTitle}>
                    {m.display_name || `@${m.handle}`}: {m.milestone}
                  </Text>
                  <View style={styles.btnWrapRow}>
                    {CHEER_OPTIONS.map((c) => {
                      const active = cheers[m.id] === c;
                      return (
                        <Pressable
                          key={c}
                          onPress={() => {
                            setCheers((prev) => ({ ...prev, [m.id]: c }));
                            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
                            showToast(`Sent reaction: ${c}`);
                          }}
                          style={[active ? styles.inkSmallBtn : styles.outlineSmallBtn]}
                        >
                          <Text style={active ? styles.inkBtnText : styles.outlineBtnText}>{c}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))
            ) : (
              <View style={styles.card}>
                <Text style={styles.emptyText}>
                  No shared milestones yet. Milestones appear here only when members opt in.
                </Text>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      <FreeTonightSheet
        visible={freeOpen}
        onShared={() => void loadSocialData()}
        onClose={() => setFreeOpen(false)}
      />

      <ProposeGoTogetherSheet
        visible={proposeOpen}
        friends={friends}
        defaultPersonId={proposeTargetId}
        onCreated={() => void loadSocialData()}
        onClose={() => setProposeOpen(false)}
      />

      <CreateCrewOutingSheet
        visible={Boolean(outingCrew)}
        crewId={outingCrew?.id || null}
        crewTitle={outingCrew?.title || ''}
        onCreated={() => void loadSocialData()}
        onClose={() => setOutingCrew(null)}
      />

      <CrewDiscussionSheet
        outing={discussionOuting}
        onClose={() => setDiscussionOuting(null)}
      />

      <ReportMemberSheet
        visible={Boolean(reportTarget)}
        personId={reportTarget?.id || null}
        handle={reportTarget?.handle || ''}
        onSubmitted={() => void loadSocialData()}
        onClose={() => setReportTarget(null)}
      />

      <CalendarHandoffSheet
        item={calendarItem}
        sourceZone={cityZone}
        isSaved={calendarItem ? savedIds.has(calendarItem.id) : false}
        onSaveItem={(item) => void toggleSaveItem(item, cityZone)}
        onClose={() => setCalendarItem(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.paper },
  content: { padding: SPACING.lg, gap: 14, paddingBottom: SPACING.xxxl },
  stack: { gap: 10 },
  header: { gap: 2 },
  pageTitle: {
    fontSize: FONT_SIZE.xl,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: -0.3,
  },
  pageSubtitle: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
  },
  pausedBanner: {
    backgroundColor: COLORS.goldSoft,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: 12,
  },
  pausedText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.amberText,
    lineHeight: 17,
  },
  chipsRow: { gap: 6, paddingVertical: 1 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.softFill,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.ink, borderColor: COLORS.ink },
  chipText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.inkSecondary },
  chipTextActive: { color: COLORS.surface },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: 10,
    ...CARD_SHADOW,
  },
  keepsakeCard: { backgroundColor: COLORS.goldSoft },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  cardTitle: { fontSize: FONT_SIZE.base, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.ink },
  cardBody: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.regular, color: COLORS.inkSecondary, lineHeight: 18 },
  sectionTitle: { fontSize: FONT_SIZE.base, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.ink, marginTop: 4 },
  metaText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.semiBold, fontWeight: '600', color: COLORS.inkMuted },
  emptyText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.regular, color: COLORS.inkMuted, lineHeight: 18 },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADII.pill },
  pillSoft: { backgroundColor: COLORS.softFill },
  pillMint: { backgroundColor: COLORS.mintSoft },
  pillSky: { backgroundColor: COLORS.skySoft },
  pillGold: { backgroundColor: COLORS.goldSoft },
  pillSun: { backgroundColor: COLORS.sunSoft },
  pillText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700' },
  textSec: { color: COLORS.inkSecondary },
  textMint: { color: COLORS.mint },
  textSky: { color: COLORS.skyDark },
  textAmber: { color: COLORS.amberText },
  textSun: { color: COLORS.sunPillText },
  btnRow: { flexDirection: 'row', gap: SPACING.sm, alignItems: 'center' },
  btnWrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, alignItems: 'center' },
  flex1: { flex: 1 },
  sunBtn: { flex: 1, backgroundColor: COLORS.sun, borderRadius: RADII.md, paddingVertical: 11, alignItems: 'center' },
  sunSmallBtn: { backgroundColor: COLORS.sun, borderRadius: RADII.sm, paddingHorizontal: 12, paddingVertical: 8 },
  sunBtnText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.surface },
  inkBtnFlex: { flex: 1, backgroundColor: COLORS.ink, borderRadius: RADII.md, paddingVertical: 11, alignItems: 'center' },
  inkSmallBtn: { backgroundColor: COLORS.ink, borderRadius: RADII.sm, paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'flex-start' },
  inkBtnText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.surface },
  outlineBtn: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.md,
    paddingVertical: 11,
    alignItems: 'center',
  },
  outlineSmallBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.sm,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  outlineBtnText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.ink },
  dangerText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.errorText },
  input: {
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    height: 40,
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.ink,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  rowTitle: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.ink },
  rowSub: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.regular, color: COLORS.inkMuted },
  cancelledText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.errorText },
  reconfirmText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.semiBold, fontWeight: '600', color: COLORS.amberText },
  threadHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backLink: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.sky },
  threadTitle: { flex: 1, fontSize: FONT_SIZE.base, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.ink },
  safetyRow: { flexDirection: 'row', gap: 4 },
  miniSafetyBtn: { backgroundColor: COLORS.softFill, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  miniSafetyText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.semiBold, fontWeight: '600', color: COLORS.inkSecondary },
  miniReportBtn: { backgroundColor: COLORS.sunSoft, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  miniReportText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.sunPillText },
  messagesList: { gap: 8, paddingVertical: 4 },
  bubbleRow: { flexDirection: 'row' },
  bubbleRight: { justifyContent: 'flex-end' },
  bubbleLeft: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '85%', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  bubbleMine: { backgroundColor: COLORS.ink },
  bubbleThem: { backgroundColor: COLORS.softFill },
  bubbleText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.regular, color: COLORS.ink, lineHeight: 17 },
  bubbleTextMine: { color: COLORS.surface },
  pickerBox: { backgroundColor: COLORS.paper, borderRadius: RADII.md, padding: 10, gap: 6 },
  pickerRow: { backgroundColor: COLORS.surface, borderRadius: 8, padding: 8, borderWidth: 1, borderColor: COLORS.border },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.md },
});

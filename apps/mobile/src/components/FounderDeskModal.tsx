import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  AppState,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CloseIcon } from '@/components/Icons';
import { useSchedule } from '@/context/ScheduleContext';
import { useToast } from '@/context/ToastContext';
import {
  cancelFoundingCode,
  fetchFounderDashboard,
  fetchFounderQueue,
  fetchOrganizers,
  founderOrganizerAction,
  grantFoundingCode,
  handleFounderAppeal,
  markFeedbackDone,
  resolveFounderReport,
  toggleFounderSwitch,
  type FounderAppealItem,
  type FounderDashboardData,
  type FounderReportItem,
  type OrganizerRequestItem,
} from '@/lib/memberApi';
import { COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

interface FounderDeskModalProps {
  visible: boolean;
  onClose: () => void;
}

const SITE_SWITCHES: Array<[string, string]> = [
  ['community_open', 'Community activity'],
  ['imports', 'Listing imports'],
  ['invitations', 'New codes'],
  ['posting', 'Facebook posts'],
];

export function FounderDeskModal({ visible, onClose }: FounderDeskModalProps) {
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const { listingStatus, events, filteredCount } = useSchedule();

  const [refreshing, setRefreshing] = useState(false);
  const [dashboard, setDashboard] = useState<FounderDashboardData | null>(null);
  const [reports, setReports] = useState<FounderReportItem[]>([]);
  const [appeals, setAppeals] = useState<FounderAppealItem[]>([]);
  const [organizers, setOrganizers] = useState<OrganizerRequestItem[]>([]);
  const [codeEmail, setCodeEmail] = useState('');
  const [lastCode, setLastCode] = useState<string | null>(null);

  const refreshQueues = useCallback(async () => {
    setRefreshing(true);
    try {
      const [[repRes, appRes], dashRes, orgRes] = await Promise.all([
        fetchFounderQueue(),
        fetchFounderDashboard(),
        fetchOrganizers(),
      ]);
      setReports(Array.isArray(repRes.data) ? repRes.data : []);
      setAppeals(Array.isArray(appRes.data) ? appRes.data : []);
      setDashboard(dashRes.data || null);
      setOrganizers(Array.isArray(orgRes.data?.requests) ? orgRes.data.requests : []);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    void refreshQueues();
  }, [visible, refreshQueues]);

  // Auto-close owner desk immediately when app leaves active state.
  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') onClose();
    });
    return () => sub.remove();
  }, [visible, onClose]);

  const settings = dashboard?.settings || {};

  const handleToggleSwitch = (key: string, label: string, enabled: boolean) => {
    const next = !enabled;
    const msg =
      key === 'community_open'
        ? next
          ? 'Resume community activity for all members?'
          : 'Pause new messages, connections, comments, and shared plans for everyone?'
        : `${next ? 'Resume' : 'Pause'} ${label}?`;
    Alert.alert('Confirm site control', msg, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: next ? 'Resume' : 'Pause',
        onPress: () => {
          void toggleFounderSwitch(key, next).then(({ error }) => {
            if (error) return showToast(error.message);
            void refreshQueues();
            showToast('Setting updated');
          });
        },
      },
    ]);
  };

  const handleGrantCode = async () => {
    const email = codeEmail.trim();
    if (!email) return;
    const { data, error } = await grantFoundingCode(email);
    if (error || !data?.code) return showToast(error?.message || 'Could not create code.');
    setLastCode(data.code);
    setCodeEmail('');
    await refreshQueues();
    showToast('One-time founding code created');
  };

  const handleOrganizer = (
    op: 'approve_editor' | 'publish_edit' | 'reject_edit' | 'revoke_editor',
    id: string,
    rev: number
  ) => {
    void founderOrganizerAction(op, id, rev).then(({ error }) => {
      if (error) return showToast(error.message);
      void refreshQueues();
      showToast('Organizer status updated');
    });
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.container, { paddingTop: Math.max(insets.top, SPACING.lg) }]}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>Owner only</Text>
            <Text style={styles.title}>Founder Desk</Text>
          </View>
          <Pressable onPress={onClose} style={styles.closeBtn}>
            <CloseIcon size={20} color={COLORS.ink} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, SPACING.xxl) }]}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void refreshQueues()} tintColor={COLORS.sun} />
          }
        >
          {/* Site Controls */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Site Controls</Text>
            <View style={styles.wrapRow}>
              {SITE_SWITCHES.map(([key, label]) => {
                const enabled = Boolean(settings[key]);
                return (
                  <Pressable
                    key={key}
                    onPress={() => handleToggleSwitch(key, label, enabled)}
                    style={enabled ? styles.outlineBtn : styles.sunBtn}
                  >
                    <Text style={enabled ? styles.outlineText : styles.lightText}>
                      {enabled ? 'Pause' : 'Resume'} {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Source Health */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Source Health</Text>
            <Text style={styles.mutedText}>
              {events.length} live sober events loaded, {filteredCount} mixed alcohol blocked.
            </Text>
            {listingStatus.length > 0 ? (
              listingStatus.map((s) => (
                <View key={s.source} style={styles.rowBetween}>
                  <Text style={styles.rowTitle}>{s.source}</Text>
                  <Text style={s.repeated_failure ? styles.errorText : styles.mutedText}>
                    {s.result || 'unknown'}
                    {s.last_success ? `, ${String(s.last_success).slice(0, 10)}` : ''}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={styles.mutedText}>No source status reported.</Text>
            )}
          </View>

          {/* Founding Codes */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Founding Codes</Text>
            <View style={styles.inputRow}>
              <TextInput
                style={[styles.input, styles.flex1]}
                value={codeEmail}
                onChangeText={setCodeEmail}
                placeholder="Recipient email"
                placeholderTextColor={COLORS.inkMuted}
                autoCapitalize="none"
                keyboardType="email-address"
              />
              <Pressable onPress={() => void handleGrantCode()} style={styles.inkBtn}>
                <Text style={styles.lightText}>Create</Text>
              </Pressable>
            </View>
            {lastCode ? (
              <View style={styles.codeBox}>
                <Text style={styles.rowTitle}>One-time code (save now)</Text>
                <Text style={styles.codeText} selectable>{lastCode}</Text>
              </View>
            ) : null}
            {Array.isArray(dashboard?.codes) && dashboard.codes.length > 0 ? (
              dashboard.codes.map((c) => (
                <View key={c.id} style={styles.rowBetween}>
                  <Text style={styles.mutedText}>{String(c.id).slice(0, 8)}</Text>
                  <Pressable
                    onPress={() => {
                      void cancelFoundingCode(c.id).then(({ error }) => {
                        if (error) return showToast(error.message);
                        void refreshQueues();
                        showToast('Code revoked');
                      });
                    }}
                  >
                    <Text style={styles.errorText}>Revoke</Text>
                  </Pressable>
                </View>
              ))
            ) : (
              <Text style={styles.mutedText}>No active codes.</Text>
            )}
          </View>

          {/* Safety Reports & Removal Queue */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Safety &amp; Removal ({reports.length})</Text>
            {reports.length > 0 ? (
              reports.map((r) => (
                <View key={r.id} style={styles.subCard}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.rowTitle}>{r.handle ? `@${r.handle}` : 'Removed account'}</Text>
                    <Text style={styles.mutedText}>{r.deletion ? 'Deletion' : r.category || 'Report'}</Text>
                  </View>
                  {r.reason ? <Text style={styles.bodyText}>{r.reason}</Text> : null}
                  {!r.deletion ? (
                    <Pressable
                      onPress={() => {
                        void resolveFounderReport(r.id).then(({ error }) => {
                          if (error) return showToast(error.message);
                          void refreshQueues();
                          showToast('Report marked reviewed');
                        });
                      }}
                      style={styles.mintBtn}
                    >
                      <Text style={styles.lightText}>Mark reviewed</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))
            ) : (
              <Text style={styles.mutedText}>No open reports or removal requests.</Text>
            )}
          </View>

          {/* Appeals */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Appeals ({appeals.length})</Text>
            {appeals.length > 0 ? (
              appeals.map((a) => (
                <View key={a.id} style={styles.subCard}>
                  <Text style={styles.rowTitle}>@{a.handle || 'member'}</Text>
                  {a.reason ? <Text style={styles.bodyText}>{a.reason}</Text> : null}
                  <View style={styles.wrapRow}>
                    <Pressable
                      onPress={() => {
                        void handleFounderAppeal('restore', a.id).then(({ error }) => {
                          if (error) return showToast(error.message);
                          void refreshQueues();
                          showToast('Account restored');
                        });
                      }}
                      style={styles.mintBtn}
                    >
                      <Text style={styles.lightText}>Restore</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        void handleFounderAppeal('uphold', a.id).then(({ error }) => {
                          if (error) return showToast(error.message);
                          void refreshQueues();
                          showToast('Suspension upheld');
                        });
                      }}
                      style={styles.outlineBtn}
                    >
                      <Text style={styles.outlineText}>Keep suspended</Text>
                    </Pressable>
                  </View>
                </View>
              ))
            ) : (
              <Text style={styles.mutedText}>No appeals waiting.</Text>
            )}
          </View>

          {/* Organizer Requests */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Organizer Requests ({organizers.length})</Text>
            {organizers.length > 0 ? (
              organizers.map((o) => {
                const rev = Number(o.revision || 1);
                return (
                  <View key={o.id} style={styles.subCard}>
                    <Text style={styles.rowTitle}>{o.item?.title || o.event_key || 'Event'}</Text>
                    <Text style={styles.mutedText}>
                      @{o.handle || 'member'}, {o.status || 'pending'}
                    </Text>
                    <View style={styles.wrapRow}>
                      {o.status === 'pending' ? (
                        <Pressable
                          onPress={() => handleOrganizer('approve_editor', o.id, rev)}
                          style={styles.mintBtn}
                        >
                          <Text style={styles.lightText}>Confirm verification</Text>
                        </Pressable>
                      ) : null}
                      {o.status === 'verified' && o.proposal ? (
                        <>
                          <Pressable
                            onPress={() => handleOrganizer('publish_edit', o.id, rev)}
                            style={styles.sunBtn}
                          >
                            <Text style={styles.lightText}>Approve &amp; publish</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => handleOrganizer('reject_edit', o.id, rev)}
                            style={styles.outlineBtn}
                          >
                            <Text style={styles.outlineText}>Reject</Text>
                          </Pressable>
                        </>
                      ) : null}
                      <Pressable
                        onPress={() => handleOrganizer('revoke_editor', o.id, rev)}
                        style={styles.outlineBtn}
                      >
                        <Text style={styles.errorText}>Revoke</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })
            ) : (
              <Text style={styles.mutedText}>No organizer requests.</Text>
            )}
          </View>

          {/* Member Feedback */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              Member Feedback ({Array.isArray(dashboard?.notes) ? dashboard.notes.length : 0})
            </Text>
            {Array.isArray(dashboard?.notes) && dashboard.notes.length > 0 ? (
              dashboard.notes.map((n) => (
                <View key={n.id} style={styles.subCard}>
                  <Text style={styles.bodyText}>{n.body}</Text>
                  <Pressable
                    onPress={() => {
                      void markFeedbackDone(n.id).then(({ error }) => {
                        if (error) return showToast(error.message);
                        void refreshQueues();
                        showToast('Feedback marked read');
                      });
                    }}
                    style={styles.outlineBtn}
                  >
                    <Text style={styles.outlineText}>Mark read</Text>
                  </Pressable>
                </View>
              ))
            ) : (
              <Text style={styles.mutedText}>No unread member feedback.</Text>
            )}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.paper },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  eyebrow: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.sun,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  title: { fontSize: FONT_SIZE.xl, fontFamily: FONT_FAMILY.bold, fontWeight: '800', color: COLORS.ink },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.softFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: SPACING.lg, gap: 12 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: 10,
  },
  subCard: {
    backgroundColor: COLORS.paper,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    gap: 6,
  },
  cardTitle: { fontSize: FONT_SIZE.base, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.ink },
  rowTitle: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.ink },
  bodyText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.regular, color: COLORS.inkSecondary, lineHeight: 17 },
  mutedText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.regular, color: COLORS.inkMuted },
  errorText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.errorText },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  inputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  flex1: { flex: 1 },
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
  codeBox: { backgroundColor: COLORS.goldSoft, borderRadius: RADII.md, padding: 10, gap: 4 },
  codeText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.semiBold, fontWeight: '600', color: COLORS.ink },
  sunBtn: { backgroundColor: COLORS.sun, borderRadius: RADII.sm, paddingHorizontal: 12, paddingVertical: 8 },
  inkBtn: { backgroundColor: COLORS.ink, borderRadius: RADII.sm, paddingHorizontal: 14, paddingVertical: 10 },
  mintBtn: { backgroundColor: COLORS.mint, borderRadius: RADII.sm, paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'flex-start' },
  outlineBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignSelf: 'flex-start',
  },
  lightText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.surface },
  outlineText: { fontSize: FONT_SIZE.xs, fontFamily: FONT_FAMILY.bold, fontWeight: '700', color: COLORS.ink },
});

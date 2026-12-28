import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { BottomSheet } from '@/components/BottomSheet';
import { useToast } from '@/context/ToastContext';
import {
  createCrewOuting,
  fetchOutingDiscussion,
  personSafetyAction,
  postOutingComment,
  proposeGoTogether,
  removeOutingComment,
  type CrewOuting,
  type DiscussionComment,
  type MemberPerson,
} from '@/lib/memberApi';
import { COLORS, FONT_FAMILY, FONT_SIZE, RADII, SPACING } from '@/theme/tokens';

export function ProposeGoTogetherSheet({
  visible,
  friends,
  defaultPersonId,
  onCreated,
  onClose,
}: {
  visible: boolean;
  friends: MemberPerson[];
  defaultPersonId?: string;
  onCreated: () => void;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const [personId, setPersonId] = useState(defaultPersonId || '');
  const [area, setArea] = useState('');
  const [destination, setDestination] = useState('');
  const [starts, setStarts] = useState('');
  const [hours, setHours] = useState('2');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setPersonId(defaultPersonId || friends[0]?.id || '');
    const defaultStart = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString().slice(0, 16);
    setStarts(defaultStart);
    setArea('');
    setDestination('');
    setHours('2');
  }, [visible, defaultPersonId, friends]);

  const handleSubmit = async () => {
    if (!personId) return showToast('Select an accepted friend first.');
    if (!area.trim() || !destination.trim() || !starts.trim()) {
      return showToast('Enter broad area, venue, and start time.');
    }
    setBusy(true);
    try {
      const { error } = await proposeGoTogether({
        person: personId,
        area: area.trim(),
        destination: destination.trim(),
        starts: starts.trim(),
        hours: hours.trim() || '2',
      });
      if (error) return showToast(error.message || 'Could not send invitation.');
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onCreated();
      onClose();
      showToast('Go Together invitation sent (venue stays hidden until agreed)');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.header}>
        <Text style={styles.title}>Propose Go Together</Text>
        <Pressable onPress={onClose} hitSlop={8}>
          <Text style={styles.cancel}>Cancel</Text>
        </Pressable>
      </View>
      <Text style={styles.subtitle}>
        Your friend sees only the broad area and time until both of you agree.
      </Text>

      {friends.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {friends.map((f) => {
            const active = personId === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setPersonId(f.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>@{f.handle}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : (
        <Text style={styles.emptyHint}>Add and accept a friend in Chat first.</Text>
      )}

      <TextInput
        style={styles.input}
        value={area}
        onChangeText={setArea}
        placeholder="Broad area (example: South Omaha)"
        placeholderTextColor={COLORS.inkMuted}
      />
      <TextInput
        style={styles.input}
        value={destination}
        onChangeText={setDestination}
        placeholder="Exact venue (hidden until mutual reveal)"
        placeholderTextColor={COLORS.inkMuted}
      />
      <View style={styles.row2}>
        <TextInput
          style={[styles.input, styles.flex1]}
          value={starts}
          onChangeText={setStarts}
          placeholder="YYYY-MM-DDTHH:MM"
          placeholderTextColor={COLORS.inkMuted}
        />
        <TextInput
          style={[styles.input, styles.hoursInput]}
          value={hours}
          onChangeText={setHours}
          placeholder="Hrs"
          placeholderTextColor={COLORS.inkMuted}
          keyboardType="number-pad"
        />
      </View>

      <Pressable
        onPress={() => void handleSubmit()}
        disabled={busy || friends.length === 0}
        style={[styles.ctaBtn, (busy || friends.length === 0) && styles.disabled]}
      >
        <Text style={styles.ctaText}>{busy ? 'Sending...' : 'Send private invite'}</Text>
      </Pressable>
    </BottomSheet>
  );
}

export function CreateCrewOutingSheet({
  visible,
  crewId,
  crewTitle,
  onCreated,
  onClose,
}: {
  visible: boolean;
  crewId: string | null;
  crewTitle: string;
  onCreated: () => void;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [starts, setStarts] = useState('');
  const [capacity, setCapacity] = useState('10');
  const [cost, setCost] = useState('Free');
  const [accessibility, setAccessibility] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setTitle('');
    setPlace('');
    setStarts(new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 16));
    setCapacity('10');
    setCost('Free');
    setAccessibility('');
  }, [visible]);

  const handleSubmit = async () => {
    if (!crewId) return;
    if (!title.trim() || !place.trim() || !starts.trim()) {
      return showToast('Enter title, venue, and start date/time.');
    }
    setBusy(true);
    try {
      const { error } = await createCrewOuting({
        crew: crewId,
        title: title.trim(),
        place: place.trim(),
        starts: starts.trim(),
        capacity: Math.max(1, Math.min(20, Number(capacity) || 10)),
        cost: cost.trim() || 'Free',
        accessibility: accessibility.trim() || 'Check with host',
      });
      if (error) return showToast(error.message || 'Could not create outing.');
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onCreated();
      onClose();
      showToast('Crew outing created');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.header}>
        <Text style={styles.title} numberOfLines={1}>New Outing: {crewTitle}</Text>
        <Pressable onPress={onClose} hitSlop={8}>
          <Text style={styles.cancel}>Cancel</Text>
        </Pressable>
      </View>

      <TextInput
        style={styles.input}
        value={title}
        onChangeText={setTitle}
        placeholder="Outing title"
        placeholderTextColor={COLORS.inkMuted}
      />
      <TextInput
        style={styles.input}
        value={place}
        onChangeText={setPlace}
        placeholder="Alcohol-free venue"
        placeholderTextColor={COLORS.inkMuted}
      />
      <View style={styles.row2}>
        <TextInput
          style={[styles.input, styles.flex1]}
          value={starts}
          onChangeText={setStarts}
          placeholder="YYYY-MM-DDTHH:MM"
          placeholderTextColor={COLORS.inkMuted}
        />
        <TextInput
          style={[styles.input, styles.hoursInput]}
          value={capacity}
          onChangeText={setCapacity}
          placeholder="Seats"
          placeholderTextColor={COLORS.inkMuted}
          keyboardType="number-pad"
        />
      </View>
      <View style={styles.row2}>
        <TextInput
          style={[styles.input, styles.flex1]}
          value={cost}
          onChangeText={setCost}
          placeholder="Cost (example: Free)"
          placeholderTextColor={COLORS.inkMuted}
        />
        <TextInput
          style={[styles.input, styles.flex1]}
          value={accessibility}
          onChangeText={setAccessibility}
          placeholder="Accessibility notes"
          placeholderTextColor={COLORS.inkMuted}
        />
      </View>

      <Pressable
        onPress={() => void handleSubmit()}
        disabled={busy}
        style={[styles.ctaBtn, busy && styles.disabled]}
      >
        <Text style={styles.ctaText}>{busy ? 'Creating...' : 'Create outing'}</Text>
      </Pressable>
    </BottomSheet>
  );
}

export function CrewDiscussionSheet({
  outing,
  onClose,
}: {
  outing: CrewOuting | null;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const [comments, setComments] = useState<DiscussionComment[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);

  const loadComments = async (outingId: string) => {
    setLoading(true);
    try {
      const { data, error } = await fetchOutingDiscussion(outingId);
      if (error) showToast(error.message || 'Could not load discussion.');
      setComments(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!outing) {
      setComments([]);
      setDraft('');
      return;
    }
    void loadComments(outing.id);
  }, [outing]);

  const handleSend = async () => {
    if (!outing || outing.cancelled) return;
    const body = draft.trim();
    if (!body) return;
    const { error } = await postOutingComment(outing.id, body);
    if (error) return showToast(error.message || 'Could not post comment.');
    setDraft('');
    await loadComments(outing.id);
  };

  const handleRemove = async (id: string) => {
    if (!outing) return;
    const { error } = await removeOutingComment(outing.id, id);
    if (error) return showToast(error.message || 'Could not remove comment.');
    await loadComments(outing.id);
  };

  if (!outing) return null;

  return (
    <BottomSheet visible={Boolean(outing)} onClose={onClose}>
      <View style={styles.header}>
        <Text style={styles.title} numberOfLines={1}>{outing.title}</Text>
        <Pressable onPress={onClose} hitSlop={8}>
          <Text style={styles.cancel}>Close</Text>
        </Pressable>
      </View>

      {outing.cancelled ? (
        <View style={styles.closedBanner}>
          <Text style={styles.closedText}>This outing was cancelled. Discussion is closed.</Text>
        </View>
      ) : null}

      <ScrollView style={styles.commentList} contentContainerStyle={styles.commentListInner}>
        {loading ? (
          <Text style={styles.emptyHint}>Loading discussion...</Text>
        ) : comments.length === 0 ? (
          <Text style={styles.emptyHint}>No comments yet.</Text>
        ) : (
          comments.map((c) => (
            <View key={c.id} style={styles.commentCard}>
              <View style={styles.commentTop}>
                <Text style={styles.commentAuthor}>@{c.handle || 'member'}</Text>
                {c.mine ? (
                  <Pressable onPress={() => void handleRemove(c.id)}>
                    <Text style={styles.removeLink}>Remove</Text>
                  </Pressable>
                ) : null}
              </View>
              <Text style={styles.commentBody}>{c.body}</Text>
            </View>
          ))
        )}
      </ScrollView>

      {!outing.cancelled ? (
        <View style={styles.row2}>
          <TextInput
            style={[styles.input, styles.flex1]}
            value={draft}
            onChangeText={setDraft}
            placeholder="Write a note to the crew"
            placeholderTextColor={COLORS.inkMuted}
            maxLength={500}
          />
          <Pressable onPress={() => void handleSend()} style={styles.sendBtn}>
            <Text style={styles.ctaText}>Send</Text>
          </Pressable>
        </View>
      ) : null}
    </BottomSheet>
  );
}

export function ReportMemberSheet({
  visible,
  personId,
  handle,
  onSubmitted,
  onClose,
}: {
  visible: boolean;
  personId: string | null;
  handle: string;
  onSubmitted: () => void;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (visible) setReason('');
  }, [visible]);

  const handleSubmit = async () => {
    if (!personId) return;
    if (!reason.trim()) return showToast('Briefly describe what happened.');
    setBusy(true);
    try {
      const { error } = await personSafetyAction('report', {
        person: personId,
        category: 'safety',
        reason: reason.trim(),
      });
      if (error) return showToast(error.message || 'Could not submit report.');
      onSubmitted();
      onClose();
      showToast('Report submitted for manual review.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.header}>
        <Text style={styles.title}>Report @{handle || 'member'}</Text>
        <Pressable onPress={onClose} hitSlop={8}>
          <Text style={styles.cancel}>Cancel</Text>
        </Pressable>
      </View>
      <Text style={styles.subtitle}>
        Reports are reviewed manually and are not monitored for emergencies.
      </Text>
      <TextInput
        style={styles.textArea}
        value={reason}
        onChangeText={setReason}
        placeholder="Briefly explain what happened"
        placeholderTextColor={COLORS.inkMuted}
        multiline
        textAlignVertical="top"
        maxLength={500}
      />
      <Pressable
        onPress={() => void handleSubmit()}
        disabled={busy}
        style={[styles.ctaBtn, styles.reportBtn, busy && styles.disabled]}
      >
        <Text style={styles.ctaText}>{busy ? 'Submitting...' : 'Submit report'}</Text>
      </Pressable>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  title: {
    flex: 1,
    fontSize: FONT_SIZE.lg,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '800',
    color: COLORS.ink,
  },
  cancel: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  subtitle: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
    lineHeight: 17,
  },
  chipsRow: {
    gap: 6,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.softFill,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  chipText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  chipTextActive: {
    color: COLORS.surface,
  },
  input: {
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    height: 42,
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.ink,
  },
  textArea: {
    minHeight: 96,
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.strongLine,
    borderRadius: RADII.md,
    padding: 12,
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.ink,
  },
  row2: {
    flexDirection: 'row',
    gap: SPACING.sm,
    alignItems: 'center',
  },
  flex1: { flex: 1 },
  hoursInput: { width: 72, textAlign: 'center' },
  ctaBtn: {
    backgroundColor: COLORS.ink,
    borderRadius: RADII.lg,
    paddingVertical: 13,
    alignItems: 'center',
  },
  reportBtn: {
    backgroundColor: COLORS.sun,
  },
  sendBtn: {
    backgroundColor: COLORS.sun,
    borderRadius: RADII.md,
    paddingHorizontal: 16,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.surface,
  },
  disabled: {
    opacity: 0.6,
  },
  emptyHint: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkMuted,
  },
  commentList: {
    maxHeight: 220,
  },
  commentListInner: {
    gap: 8,
  },
  commentCard: {
    backgroundColor: COLORS.softFill,
    borderRadius: RADII.md,
    padding: 10,
    gap: 3,
  },
  commentTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  commentAuthor: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.ink,
  },
  removeLink: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: '700',
    color: COLORS.errorText,
  },
  commentBody: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.regular,
    color: COLORS.inkSecondary,
    lineHeight: 17,
  },
  closedBanner: {
    backgroundColor: COLORS.errorBg,
    borderRadius: RADII.md,
    padding: 10,
  },
  closedText: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    color: COLORS.errorText,
  },
});

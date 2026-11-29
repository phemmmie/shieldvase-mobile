import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { Stack } from 'expo-router';
import {
  AdminErrorBox, ChipRow, Detail, SearchInput, SheetModal, StatusPill, formatDateTime,
} from '@/features/admin/payments';
import {
  useAddIssueNote, useAssignableAdmins, useBotErrorIssueNotes,
  useBotErrorIssues, useSetIssueSeverity, useUpdateIssueStatus, useAssignIssue,
  type BotErrorIssueRow, type IssueSeverity, type IssueStatus,
} from '@/features/admin/botops';
import { eventPhrase } from '@/features/admin/activityEvents';
import { useAuth } from '@/features/auth/AuthContext';
import { useToast } from '@/components/Toast';
import { LoadingState } from '@/components/States';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/botOps/ErrorsAndIssues.tsx — error fingerprints
// merged with issue records; status/severity/assignment/notes mutations.

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'new', label: 'New' },
  { value: 'acknowledged', label: 'Acknowledged' },
  { value: 'investigating', label: 'Investigating' },
  { value: 'resolved', label: 'Resolved' },
] as const;

const SEVERITY_OPTIONS = [
  { value: 'all', label: 'All severities' },
  { value: 'info', label: 'Info' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
] as const;

const CATEGORY_OPTIONS = [
  { value: 'all', label: 'All categories' },
  { value: 'AUTHENTICATION', label: 'Authentication' },
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'API', label: 'API' },
  { value: 'VALIDATION', label: 'Validation' },
  { value: 'OTHER', label: 'Other' },
] as const;

const STATUS_COLORS: Record<string, string> = {
  new: '#2563EB',
  acknowledged: '#B45309',
  investigating: '#7C3AED',
  resolved: '#16A34A',
};

const SEVERITY_COLORS: Record<string, string> = {
  info: colors.textMuted,
  low: '#2563EB',
  medium: '#B45309',
  high: '#EA580C',
  critical: '#DC2626',
};

export default function BotErrorsScreen() {
  const issues = useBotErrorIssues();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [category, setCategory] = useState('all');
  const [selected, setSelected] = useState<BotErrorIssueRow | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (issues.data ?? []).filter(
      (i) =>
        (status === 'all' || i.status === status) &&
        (severity === 'all' || i.severity === severity) &&
        (category === 'all' || i.category === category) &&
        (!q ||
          i.action.toLowerCase().includes(q) ||
          (i.code ?? '').toLowerCase().includes(q) ||
          i.fingerprint.toLowerCase().includes(q)),
    );
  }, [issues.data, search, status, severity, category]);

  if (issues.isLoading) return <LoadingState label="Loading error issues…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Bot Errors & Issues' }} />
      <Text style={styles.title}>Errors & Issues</Text>
      <Text style={styles.subtitle}>
        {filtered.length} error fingerprint{filtered.length === 1 ? '' : 's'}
      </Text>

      <SearchInput value={search} onChange={setSearch} placeholder="Search action, code, fingerprint…" />
      <ChipRow options={STATUS_OPTIONS as any} value={status} onChange={setStatus} />
      <ChipRow options={SEVERITY_OPTIONS as any} value={severity} onChange={setSeverity} />
      <ChipRow options={CATEGORY_OPTIONS as any} value={category} onChange={setCategory} />

      <AdminErrorBox error={issues.error} onRetry={() => issues.refetch()} />

      {filtered.length === 0 ? (
        <Text style={styles.empty}>No error issues match the filters.</Text>
      ) : (
        filtered.map((i) => (
          <Pressable key={i.fingerprint} style={styles.card} onPress={() => setSelected(i)}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>{eventPhrase(i.action)}{i.code ? ` (${i.code})` : ''}</Text>
            </View>
            <View style={styles.pillRow}>
              <StatusPill label={i.category} color={colors.textMuted} />
              <StatusPill label={i.severity} color={SEVERITY_COLORS[i.severity]} />
              <StatusPill label={i.status} color={STATUS_COLORS[i.status]} />
            </View>
            <Text style={styles.meta}>
              {i.occurrenceCount} occurrences · {i.affectedUsers} users · {i.affectedPhones} phones
            </Text>
            <Text style={styles.meta}>
              Last seen {formatDateTime(i.lastSeen)}
              {i.assignedToName ? ` · assigned to ${i.assignedToName}` : ' · unassigned'}
            </Text>
          </Pressable>
        ))
      )}

      <IssueDetailSheet issue={selected} onClose={() => setSelected(null)} />
    </ScrollView>
  );
}

function IssueDetailSheet({ issue, onClose }: { issue: BotErrorIssueRow | null; onClose: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const admins = useAssignableAdmins();
  const notes = useBotErrorIssueNotes(issue?.fingerprint ?? null);
  const updateStatus = useUpdateIssueStatus();
  const assignIssue = useAssignIssue();
  const setSeverity = useSetIssueSeverity();
  const addNote = useAddIssueNote();
  const [noteText, setNoteText] = useState('');

  if (!issue) {
    return <SheetModal visible={false} onClose={onClose} title="">{null}</SheetModal>;
  }

  const ctx: Parameters<typeof updateStatus.mutate>[0] = {
    fingerprint: issue.fingerprint,
    category: issue.category,
    severity: issue.severity,
    adminId: user?.id ?? '',
    adminName: 'admin',
    status: issue.status,
  };

  const err = (e: any) => toast.show('error', e?.message || 'Update failed');

  return (
    <SheetModal visible={!!issue} onClose={onClose} title={eventPhrase(issue.action)}>
      <Detail label="Fingerprint" value={issue.fingerprint} mono />
      <Detail label="Category" value={issue.category} />
      <Detail label="Occurrences" value={`${issue.occurrenceCount} · ${issue.affectedUsers} users · ${issue.affectedPhones} phones`} />
      <Detail label="First seen" value={formatDateTime(issue.firstSeen)} />
      <Detail label="Last seen" value={formatDateTime(issue.lastSeen)} />

      <Text style={styles.fieldLabel}>Status</Text>
      <View style={styles.chipWrap}>
        {(STATUS_OPTIONS.slice(1) as any).map((o: any) => (
          <Pressable
            key={o.value}
            style={[styles.chip, issue.status === o.value && styles.chipActive]}
            onPress={() =>
              updateStatus.mutate({ ...ctx, status: o.value as IssueStatus }, {
                onSuccess: () => toast.show('success', `Status set to ${o.value}`),
                onError: err,
              })
            }
          >
            <Text style={[styles.chipText, issue.status === o.value && styles.chipTextActive]}>{o.label}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.fieldLabel}>Severity</Text>
      <View style={styles.chipWrap}>
        {(SEVERITY_OPTIONS.slice(1) as any).map((o: any) => (
          <Pressable
            key={o.value}
            style={[styles.chip, issue.severity === o.value && styles.chipActive]}
            onPress={() =>
              setSeverity.mutate({ ...ctx, newSeverity: o.value as IssueSeverity }, {
                onSuccess: () => toast.show('success', `Severity set to ${o.value}`),
                onError: err,
              })
            }
          >
            <Text style={[styles.chipText, issue.severity === o.value && styles.chipTextActive]}>{o.label}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.fieldLabel}>Assigned to</Text>
      <View style={styles.chipWrap}>
        <Pressable
          style={[styles.chip, !issue.assignedTo && styles.chipActive]}
          onPress={() =>
            assignIssue.mutate({ ...ctx, assigneeId: null, assigneeName: '' }, {
              onSuccess: () => toast.show('success', 'Unassigned'),
              onError: err,
            })
          }
        >
          <Text style={[styles.chipText, !issue.assignedTo && styles.chipTextActive]}>Unassigned</Text>
        </Pressable>
        {(admins.data ?? []).map((a) => (
          <Pressable
            key={a.userId}
            style={[styles.chip, issue.assignedTo === a.userId && styles.chipActive]}
            onPress={() =>
              assignIssue.mutate({ ...ctx, assigneeId: a.userId, assigneeName: a.name }, {
                onSuccess: () => toast.show('success', `Assigned to ${a.name}`),
                onError: err,
              })
            }
          >
            <Text style={[styles.chipText, issue.assignedTo === a.userId && styles.chipTextActive]}>{a.name}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.fieldLabel}>Notes</Text>
      {notes.isLoading ? (
        <Text style={styles.empty}>Loading notes…</Text>
      ) : (notes.data ?? []).length === 0 ? (
        <Text style={styles.empty}>No notes yet.</Text>
      ) : (
        (notes.data ?? []).map((n: any) => (
          <View key={n.id} style={styles.noteRow}>
            <Text style={[styles.noteText, n.is_system && { fontStyle: 'italic' }]}>{n.note}</Text>
            <Text style={styles.noteMeta}>{formatDateTime(n.created_at)}{n.is_system ? ' · system' : ''}</Text>
          </View>
        ))
      )}
      <View style={styles.noteInputRow}>
        <TextInput
          style={styles.noteInput}
          value={noteText}
          onChangeText={setNoteText}
          placeholder="Add a note…"
          placeholderTextColor={colors.textFaint}
        />
        <Pressable
          style={styles.noteBtn}
          disabled={!noteText.trim() || addNote.isPending}
          onPress={() =>
            addNote.mutate({ ...ctx, note: noteText.trim() }, {
              onSuccess: () => { setNoteText(''); toast.show('success', 'Note added'); },
              onError: err,
            })
          }
        >
          {addNote.isPending ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text style={styles.noteBtnText}>Add</Text>
          )}
        </Pressable>
      </View>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  empty: { color: colors.textMuted, ...typography.caption, marginTop: spacing.sm },
  card: {
    backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md, marginTop: spacing.sm,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center' },
  cardTitle: { ...typography.caption, fontWeight: '700', color: colors.text, flex: 1 },
  pillRow: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.sm, flexWrap: 'wrap' },
  meta: { ...typography.micro, color: colors.textMuted, marginTop: 4 },
  fieldLabel: { ...typography.caption, fontWeight: '600', color: colors.text, marginTop: spacing.md, marginBottom: spacing.xs },
  chipWrap: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  chip: {
    borderWidth: 1, borderColor: colors.border, borderRadius: 16,
    paddingHorizontal: spacing.sm, paddingVertical: 5,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.micro, color: colors.text },
  chipTextActive: { color: '#fff' },
  noteRow: { paddingVertical: spacing.xs, borderBottomWidth: 1, borderBottomColor: colors.border },
  noteText: { ...typography.caption, color: colors.text },
  noteMeta: { ...typography.micro, color: colors.textFaint, marginTop: 2 },
  noteInputRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  noteInput: {
    flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 8,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    ...typography.caption, color: colors.text,
  },
  noteBtn: {
    backgroundColor: colors.primary, borderRadius: 8, justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  noteBtnText: { color: '#fff', fontWeight: '600', ...typography.caption },
});

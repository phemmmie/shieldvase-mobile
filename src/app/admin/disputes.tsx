import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAdminDisputes, useDisputeMutations, type Dispute } from '@/features/admin/queries';
import {
  AdminErrorBox,
  ChipRow,
  formatDateTime,
  RowLine,
  SearchInput,
  SheetModal,
  StatusPill,
} from '@/features/admin/payments';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

const DISPUTE_STATUSES = [
  { id: 'pending', name: 'Pending', color: colors.warning },
  { id: 'in-review', name: 'In Review', color: colors.info },
  { id: 'resolved', name: 'Resolved', color: colors.success },
  { id: 'escalated', name: 'Escalated', color: colors.destructive },
];

const ISSUE_TYPES = [
  { id: 'late-delivery', name: 'Late Delivery', color: colors.warning },
  { id: 'wrong-item', name: 'Wrong Item', color: '#EAB308' },
  { id: 'payment-issue', name: 'Payment Issue', color: '#7C3AED' },
  { id: 'quality-issue', name: 'Quality Issue', color: colors.destructive },
];

function statusMeta(status: string) {
  return DISPUTE_STATUSES.find((s) => s.id === status) || { name: status, color: colors.textMuted };
}

function issueName(id?: string) {
  return ISSUE_TYPES.find((t) => t.id === id)?.name || 'Quality Issue';
}

// Web parity: views/admin/orders/DisputesPage.tsx — searchable/filterable
// disputes list with a detail sheet (details, timeline, communications,
// evidence), status changes, admin notes, and archive.
export default function OrderDisputesScreen() {
  const { data: disputes = [], isLoading, error, refetch } = useAdminDisputes();
  const { updateStatus, saveAdminNotes, archiveDispute } = useDisputeMutations();
  const { show } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [issueTypeFilter, setIssueTypeFilter] = useState('all');
  const [vendorFilter, setVendorFilter] = useState('all');
  const [selected, setSelected] = useState<Dispute | null>(null);

  const vendorOptions = useMemo(() => {
    const map = new Map<string, string>();
    disputes.forEach((d) => {
      const name = d.vendor_name || 'N/A';
      map.set(name.toLowerCase().replace(/\s+/g, '-'), name);
    });
    return Array.from(map.entries());
  }, [disputes]);

  const filtered = useMemo(
    () =>
      disputes.filter((d) => {
        const term = searchTerm.toLowerCase();
        const matchesSearch =
          !term ||
          d.id.toLowerCase().includes(term) ||
          d.order_id.toLowerCase().includes(term) ||
          (d.customer_name || '').toLowerCase().includes(term) ||
          (d.vendor_name || '').toLowerCase().includes(term);
        const matchesStatus = statusFilter === 'all' || d.status === statusFilter;
        const matchesIssueType =
          issueTypeFilter === 'all' || (d.issue_type || 'quality-issue') === issueTypeFilter;
        const matchesVendor =
          vendorFilter === 'all' ||
          (d.vendor_name || 'N/A').toLowerCase().replace(/\s+/g, '-') === vendorFilter;
        return matchesSearch && matchesStatus && matchesIssueType && matchesVendor;
      }),
    [disputes, searchTerm, statusFilter, issueTypeFilter, vendorFilter],
  );

  const handleStatusChange = (id: string, status: string) => {
    updateStatus
      .mutateAsync({ id, status })
      .then(() => {
        show('success', `Dispute ${id} status updated to ${status}`);
        setSelected((prev) => (prev?.id === id ? { ...prev, status } : prev));
      })
      .catch((e: any) => show('error', e?.message || 'Failed to update dispute'));
  };

  const handleArchive = (id: string) => {
    Alert.alert(
      'Confirm Archive',
      `Are you sure you want to archive dispute ${id}? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          style: 'destructive',
          onPress: () =>
            archiveDispute
              .mutateAsync(id)
              .then(() => {
                show('success', 'Dispute archived');
                setSelected((prev) => (prev?.id === id ? null : prev));
              })
              .catch((e: any) => show('error', e?.message || 'Failed to archive dispute')),
        },
      ],
    );
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Order Disputes' }} />
      <Text style={styles.title}>Order Disputes</Text>
      <Text style={styles.subtitle}>Manage and resolve customer and vendor disputes</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Active Disputes</Text>
        <SearchInput
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder="Search by ID, order, customer or vendor..."
        />
        <ChipRow
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'All Statuses' },
            ...DISPUTE_STATUSES.map((s) => ({ value: s.id, label: s.name })),
          ]}
        />
        <ChipRow
          value={issueTypeFilter}
          onChange={setIssueTypeFilter}
          options={[
            { value: 'all', label: 'All Issue Types' },
            ...ISSUE_TYPES.map((t) => ({ value: t.id, label: t.name })),
          ]}
        />
        <ChipRow
          value={vendorFilter}
          onChange={setVendorFilter}
          options={[
            { value: 'all', label: 'All Vendors' },
            ...vendorOptions.map(([slug, name]) => ({ value: slug, label: name })),
          ]}
        />

        <AdminErrorBox error={error} title="Unable to load disputes" onRetry={() => refetch()} />
        {isLoading ? (
          <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
        ) : !filtered.length ? (
          <Text style={styles.empty}>No disputes found</Text>
        ) : (
          <View style={{ marginTop: spacing.xs }}>
            {filtered.map((d) => {
              const st = statusMeta(d.status);
              return (
                <Pressable key={d.id} style={styles.disputeRow} onPress={() => setSelected(d)}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.tdStrong, styles.mono]} numberOfLines={1}>
                      {d.id}
                    </Text>
                    <Text style={styles.meta}>
                      Order {d.order_id} · {issueName(d.issue_type)}
                    </Text>
                    <Text style={styles.meta} numberOfLines={1}>
                      {d.customer_name || 'N/A'} vs {d.vendor_name || 'N/A'}
                    </Text>
                    <Text style={styles.meta}>{formatDateTime(d.created_at)}</Text>
                  </View>
                  <StatusPill label={st.name} color={st.color} />
                  <Ionicons name="chevron-forward" size={14} color={colors.textFaint} />
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      {selected && (
      <DisputeDetailSheet
        key={selected.id}
        dispute={selected}
        onClose={() => setSelected(null)}
        onStatusChange={handleStatusChange}
        onArchive={handleArchive}
        onSaveNote={(id, notes) =>
          saveAdminNotes
            .mutateAsync({ id, notes })
            .then(() => show('success', 'Note saved'))
            .catch((e: any) => show('error', e?.message || 'Failed to save note'))
        }
        savingNote={saveAdminNotes.isPending}
      />
      )}
    </ScrollView>
  );
}

// Web parity: components/admin/orders/DisputesTable detail dialog — tabs for
// Details, Activity Timeline, Communications, and Evidence.
function DisputeDetailSheet({
  dispute,
  onClose,
  onStatusChange,
  onArchive,
  onSaveNote,
  savingNote,
}: {
  dispute: Dispute | null;
  onClose: () => void;
  onStatusChange: (id: string, status: string) => void;
  onArchive: (id: string) => void;
  onSaveNote: (id: string, notes: string) => void;
  savingNote: boolean;
}) {
  const [tab, setTab] = useState<'details' | 'timeline' | 'communications' | 'evidence'>('details');
  const [adminNote, setAdminNote] = useState(dispute?.admin_notes || '');

  if (!dispute) return null;
  const st = statusMeta(dispute.status);

  return (
    <SheetModal
      visible={!!dispute}
      onClose={onClose}
      title={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 }}>
          <Text style={styles.sheetTitle} numberOfLines={1}>Dispute {dispute.id}</Text>
          <StatusPill label={st.name} color={st.color} />
        </View>
      }
    >
      <Text style={styles.meta}>Created on {formatDateTime(dispute.created_at)}</Text>

      <ChipRow
        value={tab}
        onChange={setTab}
        options={[
          { value: 'details', label: 'Details' },
          { value: 'timeline', label: 'Timeline' },
          { value: 'communications', label: 'Communications' },
          { value: 'evidence', label: 'Evidence' },
        ]}
      />

      {tab === 'details' && (
        <View>
          <Text style={styles.sectionLabel}>Dispute Information</Text>
          <RowLine label="Order ID" value={dispute.order_id} />
          <RowLine label="Issue Type" value={issueName(dispute.issue_type)} />
          <RowLine label="Status" value={st.name} />
          <RowLine label="Last Updated" value={formatDateTime(dispute.updated_at)} />

          <Text style={[styles.sectionLabel, { marginTop: spacing.md }]}>Parties Involved</Text>
          <RowLine label="Customer" value={dispute.customer_name || 'N/A'} />
          <RowLine label="Vendor" value={dispute.vendor_name || 'N/A'} />

          <Text style={[styles.sectionLabel, { marginTop: spacing.md }]}>Issue Description</Text>
          <View style={styles.descriptionBox}>
            <Text style={styles.td}>{dispute.description || '—'}</Text>
          </View>

          {dispute.admin_notes ? (
            <View>
              <Text style={[styles.sectionLabel, { marginTop: spacing.md }]}>Admin Notes</Text>
              <View style={styles.notesBox}>
                <Text style={styles.td}>{dispute.admin_notes}</Text>
              </View>
            </View>
          ) : null}

          <Text style={[styles.sectionLabel, { marginTop: spacing.md }]}>Add Admin Note</Text>
          <TextInput
            style={[styles.input, { height: 72, textAlignVertical: 'top', paddingTop: spacing.sm }]}
            value={adminNote}
            onChangeText={setAdminNote}
            multiline
            placeholder="Add internal notes about this dispute..."
            placeholderTextColor={colors.textFaint}
          />
          <View style={{ marginTop: spacing.sm }}>
            <Button
              title={savingNote ? 'Saving…' : 'Save Note'}
              size="sm"
              fullWidth={false}
              disabled={savingNote || !adminNote.trim()}
              onPress={() => onSaveNote(dispute.id, adminNote)}
            />
          </View>

          <Text style={[styles.sectionLabel, { marginTop: spacing.md }]}>Change Status</Text>
          <View style={styles.statusActions}>
            {DISPUTE_STATUSES.map((s) => (
              <Pressable
                key={s.id}
                style={[styles.statusBtn, dispute.status === s.id && styles.statusBtnActive]}
                onPress={() => onStatusChange(dispute.id, s.id)}
              >
                <Text
                  style={[
                    styles.statusBtnText,
                    { color: dispute.status === s.id ? colors.textOnPrimary : s.color },
                  ]}
                >
                  {s.name}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {tab === 'timeline' && (
        <View>
          <Text style={styles.sectionLabel}>Activity Timeline</Text>
          {(dispute.action_logs || []).length === 0 ? (
            <Text style={styles.meta}>No activity recorded yet.</Text>
          ) : (
            (dispute.action_logs || []).map((log, i) => (
              <View key={i} style={[styles.logRow, i === 0 && styles.logRowFirst]}>
                <View style={styles.logHeader}>
                  <Text style={styles.tdStrong}>{log.action}</Text>
                  <Text style={styles.meta}>{formatDateTime(log.timestamp)}</Text>
                </View>
                <Text style={styles.meta}>By: {log.actor}</Text>
                {log.comment ? <Text style={styles.td}>{log.comment}</Text> : null}
              </View>
            ))
          )}
        </View>
      )}

      {tab === 'communications' && (
        <View style={styles.centerBox}>
          <Ionicons name="chatbubble-outline" size={40} color={colors.textFaint} />
          <Text style={styles.tdStrong}>No messages yet</Text>
          <Text style={styles.meta}>
            Start a conversation with the parties involved in this dispute
          </Text>
        </View>
      )}

      {tab === 'evidence' && (
        <View>
          {dispute.evidence_files && dispute.evidence_files.length > 0 ? (
            dispute.evidence_files.map((url, i) => (
              <View key={i} style={styles.evidenceRow}>
                <Ionicons name="document-outline" size={16} color={colors.textMuted} />
                <Text style={[styles.td, { flex: 1 }]} numberOfLines={2}>
                  Evidence #{i + 1}: {url}
                </Text>
              </View>
            ))
          ) : (
            <View style={styles.centerBox}>
              <Ionicons name="warning-outline" size={40} color={colors.textFaint} />
              <Text style={styles.tdStrong}>No evidence uploaded</Text>
              <Text style={styles.meta}>
                No files or evidence have been attached to this dispute
              </Text>
            </View>
          )}
        </View>
      )}

      <View style={styles.footerActions}>
        <Button
          title="Archive Dispute"
          variant="destructive"
          size="sm"
          fullWidth={false}
          onPress={() => onArchive(dispute.id)}
        />
        {dispute.status !== 'resolved' && (
          <Button
            title="Mark as Resolved"
            size="sm"
            fullWidth={false}
            onPress={() => onStatusChange(dispute.id, 'resolved')}
          />
        )}
      </View>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  cardTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.sm },
  disputeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  td: { ...typography.caption, color: colors.text },
  tdStrong: { ...typography.captionStrong, color: colors.text },
  meta: { ...typography.micro, color: colors.textMuted, marginTop: 2 },
  mono: { fontVariant: ['tabular-nums'] },
  sheetTitle: { ...typography.h3, color: colors.text },
  sectionLabel: { ...typography.captionStrong, color: colors.textMuted, marginBottom: spacing.xs },
  descriptionBox: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    padding: spacing.sm,
  },
  notesBox: {
    borderWidth: 1,
    borderColor: colors.warning + '55',
    borderRadius: radius.md,
    backgroundColor: colors.warningSoft,
    padding: spacing.sm,
  },
  statusActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  statusBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  statusBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  statusBtnText: { ...typography.caption, fontWeight: '600' },
  logRow: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  logRowFirst: { borderLeftWidth: 3, borderLeftColor: colors.info },
  logHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  centerBox: { alignItems: 'center', paddingVertical: spacing.xl, gap: spacing.xs },
  evidenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  footerActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  input: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    height: 42,
    marginTop: 4,
  },
  empty: { ...typography.body, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.lg },
});

import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { ChipRow, SearchInput, StatusPill, SheetModal, Detail } from '@/features/admin/payments';
import { formatTs } from '@/utils/time';
import { colors, spacing, typography } from '@/theme';

// Web parity: components/admin/logistics/issues/IssuesTable.tsx + IssuesFilters.
// Web ships this as mock data only — actions are menu stubs there too.

interface LogisticsIssue {
  id: string;
  orderId: string;
  customerName: string;
  vendorName: string;
  issueType: string;
  description: string;
  status: 'unresolved' | 'in_progress' | 'resolved';
  priority: 'low' | 'medium' | 'high';
  createdAt: string;
  updatedAt: string;
}

const MOCK_ISSUES: LogisticsIssue[] = [
  {
    id: 'ISS-1001', orderId: 'ORD-5678', customerName: 'Jane Cooper',
    vendorName: 'Steel Masters Ltd', issueType: 'Late Delivery',
    description: 'Order delivered 2 days after the promised date.',
    status: 'resolved', priority: 'medium',
    createdAt: '2023-06-15T10:30:00Z', updatedAt: '2023-06-16T14:45:00Z',
  },
  {
    id: 'ISS-1002', orderId: 'ORD-6543', customerName: 'Robert Johnson',
    vendorName: 'Polymer Solutions', issueType: 'Damaged Goods',
    description: 'Package arrived with visible damage to contents.',
    status: 'in_progress', priority: 'high',
    createdAt: '2023-06-16T09:15:00Z', updatedAt: '2023-06-16T15:20:00Z',
  },
  {
    id: 'ISS-1003', orderId: 'ORD-7890', customerName: 'Sarah Miller',
    vendorName: 'Chemical Industries Inc', issueType: 'Missing Items',
    description: 'Order missing 2 out of 5 items ordered.',
    status: 'unresolved', priority: 'high',
    createdAt: '2023-06-16T14:00:00Z', updatedAt: '2023-06-16T14:00:00Z',
  },
  {
    id: 'ISS-1004', orderId: 'ORD-8765', customerName: 'David Wilson',
    vendorName: 'Agriculture Supplies Co', issueType: 'Wrong Items',
    description: 'Received different specification than ordered.',
    status: 'in_progress', priority: 'medium',
    createdAt: '2023-06-15T16:45:00Z', updatedAt: '2023-06-16T11:30:00Z',
  },
  {
    id: 'ISS-1005', orderId: 'ORD-9876', customerName: 'Michael Brown',
    vendorName: 'Energy Systems Ltd', issueType: 'Delivery to Wrong Address',
    description: 'Package delivered to incorrect location.',
    status: 'unresolved', priority: 'low',
    createdAt: '2023-06-16T08:00:00Z', updatedAt: '2023-06-16T08:00:00Z',
  },
];

const STATUS_OPTIONS = [
  { value: 'all', label: 'All status' },
  { value: 'unresolved', label: 'Unresolved' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'resolved', label: 'Resolved' },
] as const;

const PRIORITY_OPTIONS = [
  { value: 'all', label: 'All priorities' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
] as const;

const STATUS_COLORS: Record<string, string> = {
  resolved: '#16A34A',
  in_progress: '#B45309',
  unresolved: '#DC2626',
};

const PRIORITY_COLORS: Record<string, string> = {
  high: '#DC2626',
  medium: '#B45309',
  low: '#2563EB',
};

export default function LogisticsIssuesScreen() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>('all');
  const [priority, setPriority] = useState<string>('all');
  const [selected, setSelected] = useState<LogisticsIssue | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return MOCK_ISSUES.filter(
      (i) =>
        (status === 'all' || i.status === status) &&
        (priority === 'all' || i.priority === priority) &&
        (!q ||
          i.id.toLowerCase().includes(q) ||
          i.orderId.toLowerCase().includes(q) ||
          i.customerName.toLowerCase().includes(q) ||
          i.vendorName.toLowerCase().includes(q) ||
          i.issueType.toLowerCase().includes(q)),
    );
  }, [search, status, priority]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Logistics Issues' }} />
      <Text style={styles.title}>Logistics Issues & Complaints</Text>
      <Text style={styles.subtitle}>Mock data — mirrors the web placeholder table.</Text>

      <SearchInput value={search} onChange={setSearch} placeholder="Search issues…" />
      <ChipRow options={STATUS_OPTIONS as any} value={status} onChange={setStatus} />
      <ChipRow options={PRIORITY_OPTIONS as any} value={priority} onChange={setPriority} />

      {filtered.length === 0 ? (
        <Text style={styles.empty}>No issues match the current filters.</Text>
      ) : (
        filtered.map((i) => (
          <Pressable key={i.id} style={styles.card} onPress={() => setSelected(i)}>
            <View style={styles.cardHeader}>
              <Text style={styles.issueId}>{i.id}</Text>
              <View style={styles.pills}>
                <StatusPill label={i.priority} color={PRIORITY_COLORS[i.priority]} />
                <StatusPill label={i.status.replace('_', ' ')} color={STATUS_COLORS[i.status]} />
              </View>
            </View>
            <Text style={styles.line}>{i.issueType} · {i.orderId}</Text>
            <Text style={styles.line}>{i.customerName} — {i.vendorName}</Text>
            <Text style={styles.date}>{formatTs(i.createdAt, false)}</Text>
          </Pressable>
        ))
      )}

      <SheetModal visible={!!selected} onClose={() => setSelected(null)} title={selected ? `Issue ${selected.id}` : ''}>
        {selected ? (
          <View>
            <Detail label="Order" value={selected.orderId} />
            <Detail label="Customer" value={selected.customerName} />
            <Detail label="Vendor" value={selected.vendorName} />
            <Detail label="Type" value={selected.issueType} />
            <Detail label="Status" value={selected.status.replace('_', ' ')} />
            <Detail label="Priority" value={selected.priority} />
            <Detail label="Created" value={formatTs(selected.createdAt)} />
            <Detail label="Updated" value={formatTs(selected.updatedAt)} />
            <Text style={styles.descTitle}>Description</Text>
            <Text style={styles.desc}>{selected.description}</Text>
            <View style={styles.actions}>
              {(['Escalate', 'Resolve', 'Assign'] as const).map((a) => (
                <Pressable
                  key={a}
                  style={styles.actionBtn}
                  onPress={() => Alert.alert(a, 'Placeholder — issue actions are not wired to a backend yet.')}
                >
                  <Text style={styles.actionText}>{a}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
      </SheetModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  empty: { color: colors.textMuted, ...typography.caption, marginTop: spacing.md },
  card: {
    backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md, marginTop: spacing.md,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  issueId: { ...typography.body, fontWeight: '700', color: colors.text },
  pills: { flexDirection: 'row', gap: spacing.xs },
  line: { ...typography.caption, color: colors.textMuted, marginTop: 4 },
  date: { ...typography.micro, color: colors.textFaint, marginTop: spacing.xs },
  descTitle: { ...typography.caption, fontWeight: '600', color: colors.text, marginTop: spacing.md },
  desc: { ...typography.caption, color: colors.textMuted, marginTop: 4 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  actionBtn: {
    borderWidth: 1, borderColor: colors.border, borderRadius: 8,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
  },
  actionText: { ...typography.caption, color: colors.text, fontWeight: '600' },
});

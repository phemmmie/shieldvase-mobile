import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  AdminErrorBox, ChipRow, SearchInput, StatusPill, formatDateTime,
} from '@/features/admin/payments';
import { useActivityCountSince, useActivityLogs, type ActivityLogRow } from '@/features/admin/activity';
import {
  IDENTITY_CONFLICT_EVENTS, PLATFORM_FAULT_EVENT, eventDetail, eventPhrase,
} from '@/features/admin/activityEvents';
import { LoadingState } from '@/components/States';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/ActivityLog.tsx — filterable activity_logs viewer
// with the identity-conflict / platform-fault counter cards. The order
// activity page reuses this with resourceType="order".

const USER_TYPE_OPTIONS = [
  { value: 'all', label: 'All users' },
  { value: 'admin', label: 'Admin' },
  { value: 'vendor', label: 'Vendor' },
  { value: 'sme', label: 'SME' },
  { value: 'business_developer', label: 'BizDev' },
  { value: 'system', label: 'System' },
] as const;

const SEVERITY_OPTIONS = [
  { value: 'all', label: 'All severities' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
] as const;

const CHANNEL_OPTIONS = [
  { value: 'all', label: 'All channels' },
  { value: 'bot', label: 'Bot' },
  { value: 'web', label: 'Web' },
  { value: 'admin', label: 'Admin' },
  { value: 'system', label: 'System' },
] as const;

const RANGE_OPTIONS = [
  { value: 'all', label: 'All time' },
  { value: '24h', label: '24h' },
  { value: '7days', label: '7 days' },
  { value: '30days', label: '30 days' },
] as const;

const SEVERITY_COLORS: Record<string, string> = {
  low: '#2563EB',
  medium: '#B45309',
  high: '#EA580C',
  critical: '#DC2626',
};

const CHANNEL_COLORS: Record<string, string> = {
  bot: '#7C3AED',
  web: '#2563EB',
  admin: '#0891B2',
  system: colors.textMuted,
};

export function ActivityLogView({ resourceType }: { resourceType?: string }) {
  const [search, setSearch] = useState('');
  const [userType, setUserType] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [channel, setChannel] = useState('all');
  const [range, setRange] = useState('all');
  const [expanded, setExpanded] = useState<string | null>(null);

  const filters = useMemo(
    () => ({
      searchQuery: search,
      userType,
      severity,
      channel,
      dateRange: range,
      resourceType,
      limit: 300,
    }),
    [search, userType, severity, channel, range, resourceType],
  );

  const logs = useActivityLogs(filters);
  // These two cards only make sense on the full log (not the order-scoped
  // variant); they're skipped when resourceType is fixed.
  const conflicts = useActivityCountSince(24 * 30, IDENTITY_CONFLICT_EVENTS, 'identityConflicts30d');
  const faults = useActivityCountSince(24 * 7, [PLATFORM_FAULT_EVENT], 'platformFaults7d');

  if (logs.isLoading) return <LoadingState label="Loading activity…" />;

  return (
    <View>
      {!resourceType ? (
        <View style={styles.counters}>
          <View style={styles.counter}>
            <Text style={styles.counterValue}>{conflicts.data ?? '…'}</Text>
            <Text style={styles.counterLabel}>Identity conflicts (30d)</Text>
          </View>
          <View style={styles.counter}>
            <Text style={[styles.counterValue, (faults.data ?? 0) > 0 && { color: '#DC2626' }]}>
              {faults.data ?? '…'}
            </Text>
            <Text style={styles.counterLabel}>Platform faults (7d)</Text>
          </View>
        </View>
      ) : null}

      <SearchInput value={search} onChange={setSearch} placeholder="Search user, action, resource, IP…" />
      <ChipRow options={USER_TYPE_OPTIONS as any} value={userType} onChange={setUserType} />
      <ChipRow options={SEVERITY_OPTIONS as any} value={severity} onChange={setSeverity} />
      <ChipRow options={CHANNEL_OPTIONS as any} value={channel} onChange={setChannel} />
      <ChipRow options={RANGE_OPTIONS as any} value={range} onChange={setRange} />

      <AdminErrorBox error={logs.error} onRetry={() => logs.refetch()} />

      {(logs.data ?? []).length === 0 ? (
        <Text style={styles.empty}>No activity matches the filters.</Text>
      ) : (
        (logs.data ?? []).map((row) => (
          <LogRow
            key={row.id}
            row={row}
            expanded={expanded === row.id}
            onToggle={() => setExpanded(expanded === row.id ? null : row.id)}
          />
        ))
      )}
    </View>
  );
}

function LogRow({ row, expanded, onToggle }: { row: ActivityLogRow; expanded: boolean; onToggle: () => void }) {
  const detail = eventDetail(row.action, row.metadata);
  return (
    <Pressable style={styles.row} onPress={onToggle}>
      <View style={styles.rowHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle}>{eventPhrase(row.action)}</Text>
          <Text style={styles.rowMeta}>
            {row.user_email} · {formatDateTime(row.created_at)}
          </Text>
        </View>
        <View style={styles.pills}>
          <StatusPill label={row.channel} color={CHANNEL_COLORS[row.channel] ?? colors.textMuted} />
          <StatusPill label={row.severity} color={SEVERITY_COLORS[row.severity] ?? colors.textMuted} />
        </View>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
      </View>
      {expanded ? (
        <View style={styles.detail}>
          <Text style={styles.detailLine}>Type: {row.user_type}{row.category ? ` · ${row.category}` : ''}</Text>
          {row.resource_type ? (
            <Text style={styles.detailLine}>Resource: {row.resource_type}{row.resource_id ? ` ${row.resource_id.slice(0, 8)}…` : ''}</Text>
          ) : null}
          {detail !== '—' ? <Text style={styles.detailLine}>{detail}</Text> : null}
          <Text style={styles.detailLine}>{row.detailsText}</Text>
          <Text style={styles.detailLine}>IP: {row.ip} · {row.location}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  counters: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  counter: {
    flex: 1, backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md, alignItems: 'center',
  },
  counterValue: { ...typography.h2, fontWeight: '700', color: colors.text },
  counterLabel: { ...typography.micro, color: colors.textMuted, marginTop: 2, textAlign: 'center' },
  empty: { color: colors.textMuted, ...typography.caption, marginTop: spacing.md },
  row: {
    backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md, marginTop: spacing.sm,
  },
  rowHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowTitle: { ...typography.caption, fontWeight: '600', color: colors.text },
  rowMeta: { ...typography.micro, color: colors.textMuted, marginTop: 2 },
  pills: { flexDirection: 'row', gap: spacing.xs },
  detail: { marginTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm },
  detailLine: { ...typography.micro, color: colors.textMuted, marginTop: 2 },
});

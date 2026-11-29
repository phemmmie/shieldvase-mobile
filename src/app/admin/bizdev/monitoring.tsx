import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import {
  AdminErrorBox, ChipRow, StatusPill, formatDateTime,
} from '@/features/admin/payments';
import { PaginationFooter } from '@/features/admin/Pagination';
import {
  BIZDEV_ACTION_OPTIONS,
  useAdminBizDevOrderActivity,
  useAdminBizDevVendorOptions,
  useBizDevFieldActivity,
  useBizDevNameMap,
  useBizDevOnboardingMonitor,
} from '@/features/admin/bizdev';
import { eventPhrase } from '@/features/admin/activityEvents';
import { GEO_STATUS_BADGE } from '@/features/admin/geo';
import { LoadingState } from '@/components/States';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/bizdev/BizDevMonitoring.tsx — three tabs:
// Onboarding Monitor, Order Operations, 360 Activity Log.

type Tab = 'onboarding' | 'orders' | 'activity';
const PAGE_SIZE = 20;

const RANGE_OPTIONS = [
  { value: 'all', label: 'All time' },
  { value: '24h', label: '24h' },
  { value: '7days', label: '7 days' },
  { value: '30days', label: '30 days' },
] as const;

function rangeFrom(range: string): string | undefined {
  const now = Date.now();
  if (range === '24h') return new Date(now - 24 * 3600 * 1000).toISOString();
  if (range === '7days') return new Date(now - 7 * 24 * 3600 * 1000).toISOString();
  if (range === '30days') return new Date(now - 30 * 24 * 3600 * 1000).toISOString();
  return undefined;
}

export default function BizDevMonitoringScreen() {
  const [tab, setTab] = useState<Tab>('onboarding');
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'BizDev Monitoring' }} />
      <Text style={styles.title}>BizDev Monitoring</Text>
      <Text style={styles.subtitle}>Field onboarding, order operations, and activity trail</Text>
      <ChipRow
        options={[
          { value: 'onboarding', label: 'Onboarding' },
          { value: 'orders', label: 'Order ops' },
          { value: 'activity', label: 'Activity log' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'onboarding' ? <OnboardingTab /> : null}
      {tab === 'orders' ? <OrderOpsTab /> : null}
      {tab === 'activity' ? <ActivityTab /> : null}
    </ScrollView>
  );
}

function OnboardingTab() {
  const monitor = useBizDevOnboardingMonitor(50);
  if (monitor.isLoading) return <LoadingState label="Loading onboardings…" />;
  return (
    <View style={styles.tabBody}>
      <AdminErrorBox error={monitor.error} onRetry={() => monitor.refetch()} />
      {(monitor.data ?? []).length === 0 ? (
        <Text style={styles.empty}>No bizdev-onboarded vendors yet.</Text>
      ) : (
        (monitor.data ?? []).map((v) => {
          const geo = GEO_STATUS_BADGE[v.geoStatus];
          return (
            <View key={v.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>{v.businessName}</Text>
                <StatusPill label={geo.label} color={geo.color} />
              </View>
              <Text style={styles.meta}>
                {[v.city, v.state, v.country].filter(Boolean).join(', ') || 'No location'}
                {v.geoDistanceKm != null ? ` · ${v.geoDistanceKm.toFixed(0)} km from centroid` : ''}
              </Text>
              <Text style={styles.meta}>
                Onboarded by {v.bizdevName} · {formatDateTime(v.createdAt)} · {v.verificationStatus}
              </Text>
            </View>
          );
        })
      )}
    </View>
  );
}

function OrderOpsTab() {
  const [page, setPage] = useState(0);
  const [bizdev, setBizdev] = useState('all');
  const [vendor, setVendor] = useState('all');
  const [range, setRange] = useState('all');

  const nameMap = useBizDevNameMap();
  const vendorOptions = useAdminBizDevVendorOptions();
  const activity = useAdminBizDevOrderActivity(page, PAGE_SIZE, {
    bizdevUserId: bizdev,
    vendorUserId: vendor,
    fromTs: rangeFrom(range),
  });

  const bizdevChips = useMemo(
    () => [
      { value: 'all', label: 'All bizdevs' },
      ...Object.entries(nameMap.data ?? {}).map(([id, name]) => ({ value: id, label: name })),
    ],
    [nameMap.data],
  );
  const vendorChips = useMemo(
    () => [
      { value: 'all', label: 'All vendors' },
      ...(vendorOptions.data ?? []).map((v) => ({ value: v.user_id, label: v.business_name || v.user_id.slice(0, 8) })),
    ],
    [vendorOptions.data],
  );

  return (
    <View style={styles.tabBody}>
      <ChipRow options={bizdevChips} value={bizdev} onChange={(v) => { setBizdev(v); setPage(0); }} />
      <ChipRow options={vendorChips} value={vendor} onChange={(v) => { setVendor(v); setPage(0); }} />
      <ChipRow options={RANGE_OPTIONS as any} value={range} onChange={(v) => { setRange(v); setPage(0); }} />

      {activity.isLoading ? (
        <LoadingState label="Loading order activity…" />
      ) : (
        <>
          <AdminErrorBox error={activity.error} onRetry={() => activity.refetch()} />
          {(activity.data?.rows ?? []).length === 0 ? (
            <Text style={styles.empty}>No bizdev order activity in this window.</Text>
          ) : (
            (activity.data?.rows ?? []).map((r) => (
              <View key={r.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>
                    {r.order_number || r.purchase_order_id || r.order_id.slice(0, 8)}
                  </Text>
                  <StatusPill label={r.status} color={colors.primary} />
                </View>
                <Text style={styles.meta}>
                  {r.vendor_name} · by {nameMap.data?.[r.changed_by] || r.changed_by.slice(0, 8)} · {formatDateTime(r.created_at)}
                </Text>
                {r.notes ? <Text style={styles.notes}>{r.notes}</Text> : null}
                <Text style={styles.meta}>Current order status: {r.current_order_status || '—'}</Text>
              </View>
            ))
          )}
          {activity.data ? (
            <PaginationFooter
              page={page}
              pageCount={activity.data.pageCount}
              totalCount={activity.data.totalCount}
              onPage={setPage}
            />
          ) : null}
        </>
      )}
    </View>
  );
}

function ActivityTab() {
  const [page, setPage] = useState(0);
  const [bizdev, setBizdev] = useState('all');
  const [action, setAction] = useState('all');
  const [range, setRange] = useState('all');
  const [includePageViews, setIncludePageViews] = useState(false);

  const nameMap = useBizDevNameMap();
  const logs = useBizDevFieldActivity(page, PAGE_SIZE, {
    bizdevUserId: bizdev,
    action,
    fromTs: rangeFrom(range),
    includePageViews,
  });

  const bizdevChips = useMemo(
    () => [
      { value: 'all', label: 'All bizdevs' },
      ...Object.entries(nameMap.data ?? {}).map(([id, name]) => ({ value: id, label: name })),
    ],
    [nameMap.data],
  );
  const actionChips = useMemo(
    () => [
      { value: 'all', label: 'All actions' },
      ...BIZDEV_ACTION_OPTIONS.map((a) => ({ value: a as string, label: a })),
    ],
    [],
  );

  return (
    <View style={styles.tabBody}>
      <ChipRow options={bizdevChips} value={bizdev} onChange={(v) => { setBizdev(v); setPage(0); }} />
      <ChipRow options={actionChips} value={action} onChange={(v) => { setAction(v); setPage(0); }} />
      <ChipRow options={RANGE_OPTIONS as any} value={range} onChange={(v) => { setRange(v); setPage(0); }} />
      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>Include page views</Text>
        <Switch
          value={includePageViews}
          onValueChange={(v) => { setIncludePageViews(v); setPage(0); }}
          trackColor={{ true: colors.primary }}
        />
      </View>

      {logs.isLoading ? (
        <LoadingState label="Loading activity…" />
      ) : (
        <>
          <AdminErrorBox error={logs.error} onRetry={() => logs.refetch()} />
          {(logs.data?.rows ?? []).length === 0 ? (
            <Text style={styles.empty}>No activity matches the filters.</Text>
          ) : (
            (logs.data?.rows ?? []).map((r) => (
              <View key={r.id} style={styles.card}>
                <Text style={styles.cardTitle}>{eventPhrase(r.action)}</Text>
                <Text style={styles.meta}>
                  {nameMap.data?.[r.user_id] || r.user_id.slice(0, 8)} · {formatDateTime(r.created_at)}
                  {r.resource_type ? ` · ${r.resource_type}` : ''}
                </Text>
              </View>
            ))
          )}
          {logs.data ? (
            <PaginationFooter
              page={page}
              pageCount={logs.data.pageCount}
              totalCount={logs.data.totalCount}
              onPage={setPage}
            />
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  tabBody: { marginTop: spacing.sm },
  empty: { color: colors.textMuted, ...typography.caption, marginTop: spacing.md },
  card: {
    backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md, marginTop: spacing.sm,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  cardTitle: { ...typography.caption, fontWeight: '700', color: colors.text, flex: 1 },
  meta: { ...typography.micro, color: colors.textMuted, marginTop: 4 },
  notes: { ...typography.micro, color: colors.text, marginTop: 4, fontStyle: 'italic' },
  switchRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },
  switchLabel: { ...typography.caption, color: colors.text },
});

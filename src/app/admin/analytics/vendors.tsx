import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import {
  AdminErrorBox, ChipRow, PaymentStatCard, SearchInput,
} from '@/features/admin/payments';
import {
  useAdminVendorComparison, useAdminVendorMetrics,
  useVendorFulfillment, useVendorSatisfaction,
} from '@/features/admin/analytics';
import { BarRow } from '@/features/admin/charts';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/analytics/VendorPerformancePage.tsx — platform-wide
// vendor KPIs plus a searchable comparison list and fulfillment/satisfaction
// breakdowns.

const RANGE_OPTIONS = [
  { value: '7days', label: '7 days' },
  { value: '30days', label: '30 days' },
  { value: '90days', label: '90 days' },
] as const;

export default function VendorPerformanceScreen() {
  const [dateRange, setDateRange] = useState<string>('30days');
  const [search, setSearch] = useState('');

  const metrics = useAdminVendorMetrics(dateRange);
  const comparison = useAdminVendorComparison(dateRange, 'all', search);
  const fulfillment = useVendorFulfillment(dateRange, '');
  const satisfaction = useVendorSatisfaction(dateRange, '');

  const m = metrics.data;
  const maxFulfillment = Math.max(100, ...(fulfillment.data ?? []).map((f) => f.onTime));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Vendor Performance' }} />
      <Text style={styles.title}>Vendor Performance</Text>
      <Text style={styles.subtitle}>Fulfillment, ratings, and response benchmarks</Text>

      <ChipRow options={RANGE_OPTIONS as any} value={dateRange} onChange={setDateRange} />

      <AdminErrorBox
        error={metrics.error ?? comparison.error ?? fulfillment.error ?? satisfaction.error}
        onRetry={() => { metrics.refetch(); comparison.refetch(); fulfillment.refetch(); satisfaction.refetch(); }}
      />

      <View style={styles.statsRow}>
        <PaymentStatCard label="Avg fulfillment" value={m ? `${m.avgFulfillmentRate.toFixed(1)}%` : '…'} />
        <PaymentStatCard label="Avg rating" value={m ? m.avgCustomerRating.toFixed(1) : '…'} />
      </View>
      <View style={styles.statsRow}>
        <PaymentStatCard label="Vendors" value={m?.totalVendors ?? '…'} />
        <PaymentStatCard label="Benchmark rating" value="4.2" hint="market average" />
      </View>

      <Text style={styles.sectionTitle}>Fulfillment (on-time delivery)</Text>
      <View style={styles.card}>
        {fulfillment.isLoading ? (
          <Text style={styles.empty}>Loading fulfillment…</Text>
        ) : (fulfillment.data ?? []).length === 0 ? (
          <Text style={styles.empty}>No delivered orders with delivery estimates in this window.</Text>
        ) : (
          (fulfillment.data ?? []).map((f) => (
            <BarRow
              key={f.vendor}
              label={f.vendor}
              value={f.onTime}
              max={maxFulfillment}
              right={`${f.onTime.toFixed(0)}% on-time · ${f.delayed.toFixed(0)}% delayed`}
              color={f.onTime >= 85 ? '#16A34A' : '#B45309'}
            />
          ))
        )}
      </View>

      <Text style={styles.sectionTitle}>Customer satisfaction</Text>
      <View style={styles.card}>
        {satisfaction.isLoading ? (
          <Text style={styles.empty}>Loading satisfaction…</Text>
        ) : (satisfaction.data ?? []).length === 0 ? (
          <Text style={styles.empty}>No reviews in this window.</Text>
        ) : (
          (satisfaction.data ?? []).map((s) => (
            <BarRow
              key={s.vendor}
              label={s.vendor}
              value={s.rating}
              max={5}
              right={`${s.rating.toFixed(1)} ★ · ${s.reviews} reviews · ${s.complaints} complaints`}
              color={s.rating >= 4 ? '#16A34A' : s.rating >= 3 ? '#B45309' : '#DC2626'}
            />
          ))
        )}
      </View>

      <Text style={styles.sectionTitle}>Vendor comparison</Text>
      <SearchInput value={search} onChange={setSearch} placeholder="Search vendors…" />
      {comparison.isLoading ? (
        <Text style={styles.empty}>Loading vendors…</Text>
      ) : (comparison.data ?? []).length === 0 ? (
        <Text style={styles.empty}>No vendors match.</Text>
      ) : (
        (comparison.data ?? []).map((v) => (
          <View key={v.id} style={styles.card}>
            <Text style={styles.vendorName}>{v.name}</Text>
            <Text style={styles.vendorMeta}>{v.category}</Text>
            <View style={styles.compareRow}>
              <Text style={styles.compareLabel}>Fulfillment</Text>
              <Text style={styles.compareValue}>
                {v.fulfillmentRate.toFixed(0)}% <Text style={styles.bench}>(avg {v.marketAvgFulfillment}%)</Text>
              </Text>
            </View>
            <View style={styles.compareRow}>
              <Text style={styles.compareLabel}>Rating</Text>
              <Text style={styles.compareValue}>
                {v.avgRating > 0 ? v.avgRating.toFixed(1) : '—'} <Text style={styles.bench}>(avg {v.marketAvgRating})</Text>
              </Text>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  statsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  sectionTitle: { ...typography.body, fontWeight: '700', color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  card: {
    backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md, marginBottom: spacing.sm,
  },
  empty: { color: colors.textMuted, ...typography.caption, marginTop: spacing.sm },
  vendorName: { ...typography.caption, fontWeight: '700', color: colors.text },
  vendorMeta: { ...typography.micro, color: colors.textMuted, marginBottom: spacing.sm },
  compareRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  compareLabel: { ...typography.caption, color: colors.textMuted },
  compareValue: { ...typography.caption, color: colors.text, fontWeight: '600' },
  bench: { ...typography.micro, color: colors.textFaint, fontWeight: '400' },
});

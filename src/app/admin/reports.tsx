import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import {
  AdminErrorBox, ChipRow, PaymentStatCard,
} from '@/features/admin/payments';
import { useCustomerMetrics, useOrderFulfillmentData } from '@/features/admin/analytics';
import { BarRow } from '@/features/admin/charts';
import { LoadingState } from '@/components/States';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/ReportsAndInsights.tsx — customer metrics
// (retention/distribution/satisfaction) + order fulfillment trends and the
// "needs attention" triage counts. Region/category are UI-only filters on web.

const RANGE_OPTIONS = [
  { value: '7days', label: '7 days' },
  { value: '30days', label: '30 days' },
  { value: '90days', label: '90 days' },
  { value: '1year', label: '1 year' },
] as const;

const REGION_OPTIONS = [
  { value: 'all', label: 'All regions' },
  { value: 'lagos', label: 'Lagos' },
  { value: 'abuja', label: 'Abuja' },
  { value: 'kano', label: 'Kano' },
] as const;

const CATEGORY_OPTIONS = [
  { value: 'all', label: 'All categories' },
  { value: 'materials', label: 'Building materials' },
  { value: 'metals', label: 'Metals' },
  { value: 'wood', label: 'Wood & finishing' },
] as const;

export default function ReportsScreen() {
  const [dateRange, setDateRange] = useState<string>('30days');
  const [region, setRegion] = useState<string>('all');
  const [category, setCategory] = useState<string>('all');

  const customers = useCustomerMetrics(dateRange, region, category);
  const fulfillment = useOrderFulfillmentData(dateRange, region, category);

  if (customers.isLoading && fulfillment.isLoading) {
    return <LoadingState label="Loading reports…" />;
  }

  const c = customers.data;
  const f = fulfillment.data;
  const maxRetention = Math.max(100, ...(c?.retentionData ?? []).map((r) => r.rate));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Reports & Insights' }} />
      <Text style={styles.title}>Reports & Insights</Text>
      <Text style={styles.subtitle}>Customer behaviour and order fulfillment trends</Text>

      <ChipRow options={RANGE_OPTIONS as any} value={dateRange} onChange={setDateRange} />
      <ChipRow options={REGION_OPTIONS as any} value={region} onChange={setRegion} />
      <ChipRow options={CATEGORY_OPTIONS as any} value={category} onChange={setCategory} />

      <AdminErrorBox
        error={customers.error ?? fulfillment.error}
        onRetry={() => { customers.refetch(); fulfillment.refetch(); }}
      />

      <Text style={styles.sectionTitle}>Customer metrics</Text>
      <View style={styles.statsRow}>
        <PaymentStatCard label="New customers" value={c?.metrics.newCustomers ?? '…'} hint="last 30 days" />
        <PaymentStatCard label="Active customers" value={c?.metrics.activeCustomers ?? '…'} />
      </View>
      <View style={styles.statsRow}>
        <PaymentStatCard label="Repeat purchase rate" value={c ? `${c.metrics.repeatPurchaseRate}%` : '…'} />
        <PaymentStatCard label="Avg lifetime value" value={c ? `₦${c.metrics.avgLifetimeValue}` : '…'} />
      </View>
      <View style={styles.statsRow}>
        <PaymentStatCard label="Retention rate" value={c ? `${c.metrics.retentionRate}%` : '…'} />
        <PaymentStatCard label="NPS score" value={c?.metrics.npsScore ?? '…'} />
      </View>

      <Text style={styles.sectionTitle}>Monthly retention</Text>
      <View style={styles.card}>
        {(c?.retentionData ?? []).length === 0 ? (
          <Text style={styles.empty}>No order history yet.</Text>
        ) : (
          c!.retentionData.map((r) => (
            <BarRow key={r.name} label={r.name} value={r.rate} max={maxRetention} right={`${r.rate}%`} />
          ))
        )}
      </View>

      <Text style={styles.sectionTitle}>Customer distribution</Text>
      <View style={styles.card}>
        {(c?.distributionData ?? []).map((d) => (
          <BarRow key={d.name} label={d.name} value={d.value} max={100} right={`${d.value}%`} color="#0EA5E9" />
        ))}
      </View>

      <Text style={styles.sectionTitle}>Satisfaction scores</Text>
      <View style={styles.card}>
        {(c?.satisfactionData ?? []).map((s) => (
          <BarRow key={s.name} label={s.name} value={s.score} max={5} right={`${s.score.toFixed(1)} / 5`} color="#16A34A" />
        ))}
      </View>

      <Text style={styles.sectionTitle}>Order fulfillment</Text>
      <View style={styles.statsRow}>
        <PaymentStatCard label="Fulfillment rate" value={f ? `${f.fulfillmentRate}%` : '…'} />
        <PaymentStatCard label="Avg processing" value={f ? `${f.avgProcessingTime} days` : '…'} />
      </View>
      <View style={styles.statsRow}>
        <PaymentStatCard label="Issue rate" value={f ? `${f.orderIssueRate}%` : '…'} tone="#DC2626" />
        <PaymentStatCard label="Needs attention" value={f ? f.needsAttention.unpaidStale + f.needsAttention.missingTracking + f.needsAttention.overdueDelivery : '…'} tone="#B45309" />
      </View>

      {f ? (
        <View style={styles.attentionCard}>
          <Text style={styles.attentionTitle}>Needs attention</Text>
          <Text style={styles.attentionLine}>• {f.needsAttention.unpaidStale} unpaid orders older than 3 days</Text>
          <Text style={styles.attentionLine}>• {f.needsAttention.missingTracking} shipped orders missing tracking</Text>
          <Text style={styles.attentionLine}>• {f.needsAttention.overdueDelivery} orders past estimated delivery</Text>
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>Monthly outcome trend</Text>
      <View style={styles.card}>
        {(f?.trendData ?? []).length === 0 ? (
          <Text style={styles.empty}>No orders yet.</Text>
        ) : (
          f!.trendData.slice(-8).map((t) => (
            <BarRow
              key={t.month}
              label={t.month}
              value={t.onTime}
              max={100}
              right={`${t.onTime}% on-time · ${t.failed}% failed`}
            />
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  sectionTitle: { ...typography.body, fontWeight: '700', color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  statsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  card: {
    backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md,
  },
  empty: { color: colors.textMuted, ...typography.caption },
  attentionCard: {
    backgroundColor: '#FEF3C7', borderRadius: 10, padding: spacing.md, marginTop: spacing.md,
  },
  attentionTitle: { ...typography.caption, fontWeight: '700', color: '#B45309', marginBottom: spacing.xs },
  attentionLine: { ...typography.caption, color: '#92400E', marginTop: 2 },
});

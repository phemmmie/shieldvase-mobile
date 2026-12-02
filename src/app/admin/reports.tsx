import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import {
  AdminErrorBox, ChipRow, PaymentStatCard,
} from '@/features/admin/payments';
import { useCustomerMetrics, useOrderFulfillmentData, useAdminRevenueTrends } from '@/features/admin/analytics';
import { BarRow } from '@/features/admin/charts';
import { LoadingState } from '@/components/States';
import { formatNaira } from '@/utils/money';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/ReportsAndInsights.tsx — 4 tabs: Revenue
// (revenue+refunds trend), Performance (top vendors + top SMEs),
// Fulfillment (outcomes + triage), Customers (retention/distribution/
// satisfaction). Region/category are UI-only filters on web.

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

const TABS = [
  { key: 'revenue', label: 'Revenue' },
  { key: 'performance', label: 'Performance' },
  { key: 'fulfillment', label: 'Fulfillment' },
  { key: 'customers', label: 'Customers' },
] as const;

// Web parity: hooks/admin/useTopPerformers.ts — per-vendor revenue/fulfillment
// + per-SME spend/repeat aggregates over orders (no FK joins; merged client
// side). Rating/loyalty placeholders on web are omitted — real data only.
const useTopPerformers = (enabled: boolean) =>
  useQuery({
    queryKey: ['admin-top-performers'],
    enabled,
    queryFn: async () => {
      const { data: orders, error } = await supabase
        .from('orders')
        .select('vendor_id, sme_id, total_amount, status')
        .not('vendor_id', 'is', null);
      if (error) throw error;

      const vendorMetrics = new Map<string, { revenue: number; fulfilled: number; total: number }>();
      const smeMetrics = new Map<string, { spent: number; total: number; repeat: number }>();
      (orders ?? []).forEach((o: any) => {
        if (o.vendor_id) {
          const v = vendorMetrics.get(o.vendor_id) ?? { revenue: 0, fulfilled: 0, total: 0 };
          v.revenue += Number(o.total_amount || 0);
          v.total++;
          if (o.status === 'delivered') v.fulfilled++;
          vendorMetrics.set(o.vendor_id, v);
        }
        if (o.sme_id) {
          const s = smeMetrics.get(o.sme_id) ?? { spent: 0, total: 0, repeat: 0 };
          s.spent += Number(o.total_amount || 0);
          s.total++;
          if (s.total > 1) s.repeat++;
          smeMetrics.set(o.sme_id, s);
        }
      });

      const vendorIds = [...vendorMetrics.keys()];
      const smeIds = [...smeMetrics.keys()];
      const [vendorRes, smeRes] = await Promise.all([
        vendorIds.length ? supabase.from('vendor_profiles').select('user_id, business_name, city, state, business_category').in('user_id', vendorIds) : { data: [] },
        smeIds.length ? supabase.from('sme_profiles').select('user_id, business_name, city, state, industry').in('user_id', smeIds) : { data: [] },
      ]);
      const vMap = new Map((vendorRes.data ?? []).map((v: any) => [v.user_id, v]));
      const sMap = new Map((smeRes.data ?? []).map((s: any) => [s.user_id, s]));

      const vendors = [...vendorMetrics.entries()]
        .map(([id, m]) => ({
          id,
          name: (vMap.get(id) as any)?.business_name || 'Unknown Vendor',
          location: (vMap.get(id) as any)?.city || (vMap.get(id) as any)?.state || 'Unknown',
          category: (vMap.get(id) as any)?.business_category || 'General',
          revenue: m.revenue,
          fulfilled: m.fulfilled,
          total: m.total,
          rate: m.total > 0 ? ((m.fulfilled / m.total) * 100).toFixed(1) : '0',
        }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 10);

      const smes = [...smeMetrics.entries()]
        .map(([id, m]) => ({
          id,
          name: (sMap.get(id) as any)?.business_name || 'Unknown SME',
          location: (sMap.get(id) as any)?.city || (sMap.get(id) as any)?.state || 'Unknown',
          category: (sMap.get(id) as any)?.industry || 'General',
          spent: m.spent,
          total: m.total,
          repeat: m.repeat,
        }))
        .sort((a, b) => b.spent - a.spent)
        .slice(0, 10);

      return { vendors, smes };
    },
    staleTime: 5 * 60 * 1000,
  });

export default function ReportsScreen() {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('revenue');
  const [dateRange, setDateRange] = useState<string>('30days');
  const [region, setRegion] = useState<string>('all');
  const [category, setCategory] = useState<string>('all');

  const customers = useCustomerMetrics(dateRange, region, category);
  const fulfillment = useOrderFulfillmentData(dateRange, region, category);
  const trends = useAdminRevenueTrends(dateRange);
  const performers = useTopPerformers(tab === 'performance');

  const isLoading = tab === 'revenue' ? trends.isLoading
    : tab === 'performance' ? performers.isLoading
    : tab === 'fulfillment' ? fulfillment.isLoading
    : customers.isLoading;

  const c = customers.data;
  const f = fulfillment.data;
  const t = trends.data ?? [];
  const maxRetention = Math.max(100, ...(c?.retentionData ?? []).map((r) => r.rate));
  const maxRevenue = Math.max(1, ...t.map((r) => r.revenue));

  const totals = useMemo(() => ({
    revenue: (trends.data ?? []).reduce((s, r) => s + r.revenue, 0),
    refunds: (trends.data ?? []).reduce((s, r) => s + r.refunds, 0),
    profit: (trends.data ?? []).reduce((s, r) => s + r.profit, 0),
  }), [trends.data]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Reports & Insights' }} />
      <Text style={styles.title}>Reports & Insights</Text>
      <Text style={styles.subtitle}>Revenue, performance, fulfillment and customer trends</Text>

      <View style={styles.tabRow}>
        {TABS.map((tb) => (
          <Pressable key={tb.key} style={[styles.tabBtn, tab === tb.key && styles.tabBtnOn]} onPress={() => setTab(tb.key)}>
            <Text style={[styles.tabText, tab === tb.key && styles.tabTextOn]}>{tb.label}</Text>
          </Pressable>
        ))}
      </View>

      <ChipRow options={RANGE_OPTIONS as any} value={dateRange} onChange={setDateRange} />
      <ChipRow options={REGION_OPTIONS as any} value={region} onChange={setRegion} />
      <ChipRow options={CATEGORY_OPTIONS as any} value={category} onChange={setCategory} />

      <AdminErrorBox
        error={customers.error ?? fulfillment.error ?? trends.error ?? performers.error}
        onRetry={() => { customers.refetch(); fulfillment.refetch(); trends.refetch(); performers.refetch(); }}
      />

      {isLoading && <LoadingState label="Loading reports…" />}

      {tab === 'revenue' && !isLoading && (
        <>
          <View style={styles.statsRow}>
            <PaymentStatCard label="Total revenue" value={formatNaira(totals.revenue)} />
            <PaymentStatCard label="Refunds" value={formatNaira(totals.refunds)} tone="#DC2626" />
          </View>
          <View style={styles.statsRow}>
            <PaymentStatCard label="Est. profit" value={formatNaira(totals.profit)} />
            <PaymentStatCard label="Days reported" value={`${t.length}`} />
          </View>
          <Text style={styles.sectionTitle}>Daily revenue trend</Text>
          <View style={styles.card}>
            {t.length === 0 ? (
              <Text style={styles.empty}>No paid orders in this range.</Text>
            ) : (
              t.slice(-14).map((r) => (
                <BarRow
                  key={r.date}
                  label={r.date}
                  value={r.revenue}
                  max={maxRevenue}
                  right={`${formatNaira(r.revenue)}${r.refunds ? ` · -${formatNaira(r.refunds)}` : ''}`}
                />
              ))
            )}
          </View>
        </>
      )}

      {tab === 'performance' && !isLoading && (
        <>
          <Text style={styles.sectionTitle}>Top vendors by revenue</Text>
          <View style={styles.card}>
            {(performers.data?.vendors ?? []).length === 0 ? (
              <Text style={styles.empty}>No vendor orders yet.</Text>
            ) : (
              performers.data!.vendors.map((v, i) => (
                <View key={v.id} style={styles.perfRow}>
                  <Text style={styles.perfRank}>{i + 1}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.perfName}>{v.name}</Text>
                    <Text style={styles.perfMeta}>{v.category} · {v.location}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.perfValue}>{formatNaira(v.revenue)}</Text>
                    <Text style={styles.perfMeta}>{v.fulfilled}/{v.total} fulfilled · {v.rate}%</Text>
                  </View>
                </View>
              ))
            )}
          </View>
          <Text style={styles.sectionTitle}>Top SMEs by spend</Text>
          <View style={styles.card}>
            {(performers.data?.smes ?? []).length === 0 ? (
              <Text style={styles.empty}>No SME orders yet.</Text>
            ) : (
              performers.data!.smes.map((s, i) => (
                <View key={s.id} style={styles.perfRow}>
                  <Text style={styles.perfRank}>{i + 1}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.perfName}>{s.name}</Text>
                    <Text style={styles.perfMeta}>{s.category} · {s.location}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.perfValue}>{formatNaira(s.spent)}</Text>
                    <Text style={styles.perfMeta}>{s.total} orders · {s.repeat} repeat</Text>
                  </View>
                </View>
              ))
            )}
          </View>
        </>
      )}

      {tab === 'fulfillment' && !isLoading && f && (
        <>
          <View style={styles.statsRow}>
            <PaymentStatCard label="Fulfillment rate" value={`${f.fulfillmentRate}%`} />
            <PaymentStatCard label="Avg processing" value={`${f.avgProcessingTime} days`} />
          </View>
          <View style={styles.statsRow}>
            <PaymentStatCard label="Issue rate" value={`${f.orderIssueRate}%`} tone="#DC2626" />
            <PaymentStatCard label="Needs attention" value={f.needsAttention.unpaidStale + f.needsAttention.missingTracking + f.needsAttention.overdueDelivery} tone="#B45309" />
          </View>
          <View style={styles.attentionCard}>
            <Text style={styles.attentionTitle}>Needs attention</Text>
            <Text style={styles.attentionLine}>• {f.needsAttention.unpaidStale} unpaid orders older than 3 days</Text>
            <Text style={styles.attentionLine}>• {f.needsAttention.missingTracking} shipped orders missing tracking</Text>
            <Text style={styles.attentionLine}>• {f.needsAttention.overdueDelivery} orders past estimated delivery</Text>
          </View>
          <Text style={styles.sectionTitle}>Monthly outcome trend</Text>
          <View style={styles.card}>
            {(f.trendData ?? []).length === 0 ? (
              <Text style={styles.empty}>No orders yet.</Text>
            ) : (
              f.trendData.slice(-8).map((tr) => (
                <BarRow
                  key={tr.month}
                  label={tr.month}
                  value={tr.onTime}
                  max={100}
                  right={`${tr.onTime}% on-time · ${tr.failed}% failed`}
                />
              ))
            )}
          </View>
        </>
      )}

      {tab === 'customers' && !isLoading && c && (
        <>
          <View style={styles.statsRow}>
            <PaymentStatCard label="New customers" value={c.metrics.newCustomers} hint="last 30 days" />
            <PaymentStatCard label="Active customers" value={c.metrics.activeCustomers} />
          </View>
          <View style={styles.statsRow}>
            <PaymentStatCard label="Repeat purchase rate" value={`${c.metrics.repeatPurchaseRate}%`} />
            <PaymentStatCard label="Avg lifetime value" value={`₦${c.metrics.avgLifetimeValue}`} />
          </View>
          <View style={styles.statsRow}>
            <PaymentStatCard label="Retention rate" value={`${c.metrics.retentionRate}%`} />
            <PaymentStatCard label="NPS score" value={c.metrics.npsScore} />
          </View>
          <Text style={styles.sectionTitle}>Monthly retention</Text>
          <View style={styles.card}>
            {(c.retentionData ?? []).length === 0 ? (
              <Text style={styles.empty}>No order history yet.</Text>
            ) : (
              c.retentionData.map((r) => (
                <BarRow key={r.name} label={r.name} value={r.rate} max={maxRetention} right={`${r.rate}%`} />
              ))
            )}
          </View>
          <Text style={styles.sectionTitle}>Customer distribution</Text>
          <View style={styles.card}>
            {(c.distributionData ?? []).map((d) => (
              <BarRow key={d.name} label={d.name} value={d.value} max={100} right={`${d.value}%`} color="#0EA5E9" />
            ))}
          </View>
          <Text style={styles.sectionTitle}>Satisfaction scores</Text>
          <View style={styles.card}>
            {(c.satisfactionData ?? []).map((s) => (
              <BarRow key={s.name} label={s.name} value={s.score} max={5} right={`${s.score.toFixed(1)} / 5`} color="#16A34A" />
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  tabRow: { flexDirection: 'row', gap: 6, marginBottom: spacing.sm },
  tabBtn: {
    borderWidth: 1, borderColor: colors.border, borderRadius: 10,
    paddingHorizontal: spacing.sm, paddingVertical: 7, backgroundColor: colors.surface,
  },
  tabBtnOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { ...typography.caption, color: colors.textMuted, fontWeight: '600' },
  tabTextOn: { color: colors.textOnPrimary },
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
  perfRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  perfRank: { ...typography.caption, fontWeight: '700', color: colors.textMuted, width: 18 },
  perfName: { ...typography.body, fontWeight: '600', color: colors.text },
  perfMeta: { ...typography.caption, fontSize: 11, color: colors.textMuted },
  perfValue: { ...typography.body, fontWeight: '700', color: colors.text },
});

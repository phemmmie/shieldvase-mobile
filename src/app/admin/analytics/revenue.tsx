import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AdminErrorBox, ChipRow, PaymentStatCard, exportCsvFile,
} from '@/features/admin/payments';
import {
  useAdminRevenueMetrics, useAdminRevenueTrends, useAdminTopProducts,
  useAdminTopVendors, useRevenueBreakdown,
} from '@/features/admin/analytics';
import { MiniBars, BarRow } from '@/features/admin/charts';
import { useToast } from '@/components/Toast';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/analytics/RevenueReportsPage.tsx — KPI cards,
// revenue trend chart, category breakdown, top products/vendors, CSV export.

const RANGE_OPTIONS = [
  { value: '7days', label: '7 days' },
  { value: '30days', label: '30 days' },
  { value: '90days', label: '90 days' },
  { value: '1year', label: '1 year' },
] as const;

const ngn = (n: number) => `₦${n.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
const pctChange = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(1)}% vs prev`;

export default function RevenueReportsScreen() {
  const toast = useToast();
  const [dateRange, setDateRange] = useState<string>('30days');
  const [tab, setTab] = useState<'products' | 'vendors'>('products');

  const metrics = useAdminRevenueMetrics(dateRange);
  const trends = useAdminRevenueTrends(dateRange);
  const breakdown = useRevenueBreakdown(dateRange);
  const topProducts = useAdminTopProducts(dateRange);
  const topVendors = useAdminTopVendors(dateRange);

  const m = metrics.data;
  const maxBreakdown = Math.max(1, ...(breakdown.data ?? []).map((b) => b.value));

  const handleExport = async () => {
    const rows =
      tab === 'products'
        ? (topProducts.data ?? []).map((p) => ({
            product: p.name, vendor: p.vendor, category: p.category,
            units_sold: p.unitsSold, revenue: p.revenue, growth_pct: p.growth.toFixed(1),
          }))
        : (topVendors.data ?? []).map((v) => ({
            vendor: v.name, category: v.category, orders: v.orders,
            revenue: v.revenue, growth_pct: v.growth.toFixed(1),
          }));
    if (rows.length === 0) {
      toast.show('info', 'Nothing to export yet');
      return;
    }
    try {
      await exportCsvFile(rows, `revenue-top-${tab}-${dateRange}.csv`, 'Revenue report');
    } catch (e: any) {
      toast.show('error', e?.message || 'Export failed');
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Revenue Reports' }} />
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Revenue Reports</Text>
          <Text style={styles.subtitle}>Paid orders, refunds, and platform fees</Text>
        </View>
        <Pressable style={styles.exportBtn} onPress={handleExport}>
          <Ionicons name="download-outline" size={16} color={colors.primary} />
          <Text style={styles.exportText}>CSV</Text>
        </Pressable>
      </View>

      <ChipRow options={RANGE_OPTIONS as any} value={dateRange} onChange={setDateRange} />

      <AdminErrorBox
        error={metrics.error ?? trends.error ?? breakdown.error}
        onRetry={() => { metrics.refetch(); trends.refetch(); breakdown.refetch(); }}
      />

      <View style={styles.statsRow}>
        <PaymentStatCard label="Total revenue" value={ngn(m?.totalRevenue ?? 0)} hint={m ? pctChange(m.revenueChange) : '…'} />
        <PaymentStatCard label="Net profit" value={ngn(m?.netProfit ?? 0)} hint={m ? pctChange(m.profitChange) : '…'} tone="#16A34A" />
      </View>
      <View style={styles.statsRow}>
        <PaymentStatCard label="Refunds" value={ngn(m?.totalRefunds ?? 0)} hint={m ? pctChange(m.refundsChange) : '…'} tone="#DC2626" />
        <PaymentStatCard label="Chargebacks" value={ngn(m?.totalChargebacks ?? 0)} hint={m ? pctChange(m.chargebacksChange) : '…'} tone="#DC2626" />
      </View>

      <Text style={styles.sectionTitle}>Revenue trend</Text>
      <View style={styles.card}>
        {trends.isLoading ? (
          <Text style={styles.empty}>Loading trend…</Text>
        ) : (trends.data ?? []).length === 0 ? (
          <Text style={styles.empty}>No revenue in this window.</Text>
        ) : (
          <MiniBars
            data={(trends.data ?? []).map((t) => ({ label: t.date, value: t.revenue }))}
          />
        )}
      </View>

      <Text style={styles.sectionTitle}>Revenue by category</Text>
      <View style={styles.card}>
        {breakdown.isLoading ? (
          <Text style={styles.empty}>Loading breakdown…</Text>
        ) : (breakdown.data ?? []).length === 0 ? (
          <Text style={styles.empty}>No category revenue in this window.</Text>
        ) : (
          (breakdown.data ?? []).map((b) => (
            <BarRow
              key={b.name}
              label={b.name}
              value={b.value}
              max={maxBreakdown}
              right={`${ngn(b.value)} (${b.percentage.toFixed(0)}%)`}
            />
          ))
        )}
      </View>

      <Text style={styles.sectionTitle}>Top performers</Text>
      <ChipRow
        options={[
          { value: 'products', label: 'Products' },
          { value: 'vendors', label: 'Vendors' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'products' ? (
        <View style={styles.card}>
          {(topProducts.data ?? []).length === 0 ? (
            <Text style={styles.empty}>{topProducts.isLoading ? 'Loading…' : 'No product sales in this window.'}</Text>
          ) : (
            (topProducts.data ?? []).map((p, i) => (
              <View key={p.id} style={styles.topRow}>
                <Text style={styles.rank}>{i + 1}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.topName}>{p.name}</Text>
                  <Text style={styles.topMeta}>{p.vendor} · {p.category} · {p.unitsSold} units</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.topValue}>{ngn(p.revenue)}</Text>
                  <Text style={[styles.topMeta, p.growth >= 0 ? styles.up : styles.down]}>
                    {p.growth >= 0 ? '+' : ''}{p.growth.toFixed(0)}%
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      ) : (
        <View style={styles.card}>
          {(topVendors.data ?? []).length === 0 ? (
            <Text style={styles.empty}>{topVendors.isLoading ? 'Loading…' : 'No vendor sales in this window.'}</Text>
          ) : (
            (topVendors.data ?? []).map((v, i) => (
              <View key={v.id} style={styles.topRow}>
                <Text style={styles.rank}>{i + 1}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.topName}>{v.name}</Text>
                  <Text style={styles.topMeta}>{v.category} · {v.orders} orders</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.topValue}>{ngn(v.revenue)}</Text>
                  <Text style={[styles.topMeta, v.growth >= 0 ? styles.up : styles.down]}>
                    {v.growth >= 0 ? '+' : ''}{v.growth.toFixed(0)}%
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  exportBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1,
    borderColor: colors.primary, borderRadius: 8,
    paddingHorizontal: spacing.sm, paddingVertical: 6,
  },
  exportText: { color: colors.primary, fontWeight: '600', ...typography.caption },
  statsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  sectionTitle: { ...typography.body, fontWeight: '700', color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  card: {
    backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md,
  },
  empty: { color: colors.textMuted, ...typography.caption },
  topRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  rank: { width: 20, ...typography.caption, fontWeight: '700', color: colors.textMuted },
  topName: { ...typography.caption, fontWeight: '600', color: colors.text },
  topMeta: { ...typography.micro, color: colors.textMuted, marginTop: 2 },
  topValue: { ...typography.caption, fontWeight: '700', color: colors.text },
  up: { color: '#16A34A' },
  down: { color: '#DC2626' },
});

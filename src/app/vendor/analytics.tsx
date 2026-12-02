import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { useAuth } from '@/features/auth/AuthContext';
import { useVendorOrders, useVendorStats } from '@/features/vendor/queries';
import { StatCard } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/vendor/Analytics.tsx — sales metrics + product
// performance. Mobile port surfaces the KPI cards and a per-status revenue
// breakdown plus top-selling products from the same orders query.
export default function VendorAnalyticsScreen() {
  const { user } = useAuth();
  const statsQuery = useVendorStats(user?.id);
  const ordersQuery = useVendorOrders(user?.id);
  const orders = useMemo(() => ordersQuery.data ?? [], [ordersQuery.data]);

  const productSales = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number }>();
    orders.forEach((o) =>
      o.items.forEach((item) => {
        const e = map.get(item.name) || { name: item.name, qty: 0, revenue: 0 };
        e.qty += item.quantity || 0;
        e.revenue += item.total_price || 0;
        map.set(item.name, e);
      })
    );
    return [...map.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 10);
  }, [orders]);

  const [tab, setTab] = useState<'overview' | 'products' | 'sales' | 'customers'>('overview');

  const monthly = useMemo(() => {
    const map = new Map<string, { key: string; label: string; revenue: number; count: number }>();
    orders.forEach((o) => {
      const d = new Date(o.created_at);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      const e = map.get(key) || {
        key,
        label: d.toLocaleDateString('en-US', { month: 'short' }),
        revenue: 0,
        count: 0,
      };
      e.revenue += o.amount;
      e.count += 1;
      map.set(key, e);
    });
    return [...map.values()].slice(-6);
  }, [orders]);

  const customers = useMemo(() => {
    const map = new Map<string, { name: string; orders: number; spend: number }>();
    orders.forEach((o) => {
      const e = map.get(o.clientName) || { name: o.clientName, orders: 0, spend: 0 };
      e.orders += 1;
      e.spend += o.amount;
      map.set(o.clientName, e);
    });
    return [...map.values()].sort((a, b) => b.spend - a.spend).slice(0, 10);
  }, [orders]);

  const maxMonthly = Math.max(1, ...monthly.map((m) => m.revenue));

  if (statsQuery.isLoading || ordersQuery.isLoading) {
    return <LoadingState label="Loading analytics…" />;
  }

  const stats = statsQuery.data;
  const revenue = orders
    .filter((o) => ['delivered', 'shipped', 'processing'].includes(o.status))
    .reduce((s, o) => s + o.amount, 0);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Analytics' }} />
      <Text style={styles.title}>Analytics</Text>
      <Text style={styles.subtitle}>View sales performance, inventory levels, customer activity, and more in one place</Text>

      <View style={styles.statGrid}>
        <StatCard label="Total products" value={String(stats?.totalProducts ?? 0)} icon="cube-outline" tone={colors.primary} />
        <StatCard label="Pending orders" value={String(stats?.pendingOrders ?? 0)} icon="cart-outline" tone={colors.info} />
        <StatCard label="Low stock" value={String(stats?.lowStockItems ?? 0)} icon="warning-outline" tone={colors.warning} />
        <StatCard label="Total revenue" value={formatNaira(revenue)} icon="trending-up-outline" tone={colors.success} />
      </View>

      {/* Web parity: AnalyticsTabs — Overview / Products / Sales / Customers */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
        {(['overview', 'products', 'sales', 'customers'] as const).map((k) => (
          <Pressable
            key={k}
            onPress={() => setTab(k)}
            style={[styles.tabChip, tab === k && styles.tabChipActive]}
          >
            <Text style={[styles.tabChipText, tab === k && styles.tabChipTextActive]}>
              {k[0].toUpperCase() + k.slice(1)}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {tab === 'overview' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Sales Performance</Text>
          {monthly.length === 0 ? (
            <Text style={styles.empty}>No sales data yet</Text>
          ) : (
            monthly.map((m) => (
              <View key={m.key} style={styles.barRow}>
                <Text style={styles.barLabel}>{m.label}</Text>
                <View style={styles.barTrack}>
                  <View
                    style={[styles.barFill, { width: `${Math.max(4, (m.revenue / maxMonthly) * 100)}%` }]}
                  />
                </View>
                <Text style={styles.barValue}>{formatNaira(m.revenue)}</Text>
              </View>
            ))
          )}
        </View>
      )}

      {tab === 'products' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Product Performance</Text>
          {productSales.length === 0 ? (
            <EmptyState title="No sales data" hint="Product performance appears after your first sales." />
          ) : (
            productSales.map((p, i) => (
              <View key={p.name} style={styles.row}>
                <Text style={styles.rank}>{i + 1}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{p.name}</Text>
                  <Text style={styles.rowMeta}>{p.qty} units sold</Text>
                </View>
                <Text style={styles.rowAmount}>{formatNaira(p.revenue)}</Text>
              </View>
            ))
          )}
        </View>
      )}

      {tab === 'sales' && (
        <View style={{ gap: spacing.md }}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Order Trends</Text>
            {monthly.length === 0 ? (
              <Text style={styles.empty}>No orders yet</Text>
            ) : (
              monthly.map((m) => (
                <View key={m.key} style={styles.barRow}>
                  <Text style={styles.barLabel}>{m.label}</Text>
                  <Text style={styles.rowMeta}>{m.count} orders</Text>
                  <Text style={styles.barValue}>{formatNaira(m.revenue)}</Text>
                </View>
              ))
            )}
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Sales by Region</Text>
            <Text style={styles.empty}>Regional breakdown coming in V2</Text>
            <Text style={styles.rowMeta}>Based on shipping address data</Text>
          </View>
        </View>
      )}

      {tab === 'customers' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Customer Insights</Text>
          {customers.length === 0 ? (
            <Text style={styles.empty}>No customer activity yet</Text>
          ) : (
            customers.map((c, i) => (
              <View key={c.name} style={styles.row}>
                <Text style={styles.rank}>{i + 1}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{c.name}</Text>
                  <Text style={styles.rowMeta}>{c.orders} orders</Text>
                </View>
                <Text style={styles.rowAmount}>{formatNaira(c.spend)}</Text>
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
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  sectionTitle: { ...typography.h3, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  rank: { ...typography.caption, color: colors.textFaint, width: 18 },
  rowTitle: { ...typography.bodyStrong, color: colors.text },
  rowMeta: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  rowAmount: { ...typography.bodyStrong, color: colors.text },
  tabRow: { gap: spacing.sm, paddingVertical: spacing.md },
  tabChip: {
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tabChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabChipText: { ...typography.caption, color: colors.textMuted },
  tabChipTextActive: { color: colors.textOnPrimary, fontWeight: '600' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  cardTitle: { ...typography.bodyStrong, color: colors.text, marginBottom: spacing.sm },
  empty: { ...typography.caption, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.md },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 4 },
  barLabel: { ...typography.caption, color: colors.textMuted, width: 36 },
  barTrack: { flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.background, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 5, backgroundColor: colors.primary },
  barValue: { ...typography.caption, color: colors.text, width: 90, textAlign: 'right' },
});


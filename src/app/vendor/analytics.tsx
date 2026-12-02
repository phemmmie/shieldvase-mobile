import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { useAuth } from '@/features/auth/AuthContext';
import { useVendorOrders, useVendorStats } from '@/features/vendor/queries';
import { StatCard, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { formatNaira } from '@/utils/money';
import { colors, spacing, typography } from '@/theme';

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

      <Text style={styles.sectionTitle}>Top products</Text>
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

      <Text style={styles.sectionTitle}>Recent orders</Text>
      {orders.slice(0, 5).map((o) => (
        <View key={o.id} style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle} numberOfLines={1}>{o.purchaseOrderId}</Text>
            <Text style={styles.rowMeta}>{o.clientName} · {formatDate(o.created_at)} · {o.status}</Text>
          </View>
          <Text style={styles.rowAmount}>{formatNaira(o.amount)}</Text>
        </View>
      ))}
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
});

import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAdminOrders, type AdminOrder } from '@/features/admin/queries';
import { EmptyState, LoadingState } from '@/components/States';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

const STATUS_TABS = ['all', 'pending', 'processing', 'shipped', 'delivered', 'cancelled'] as const;

// Web parity: app/(dashboard)/admin/orders — full order directory with
// search + status filter; rows drill into the shared order detail route.
export default function AdminOrdersScreen() {
  const ordersQuery = useAdminOrders();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<(typeof STATUS_TABS)[number]>('all');

  const orders = useMemo(() => ordersQuery.data ?? [], [ordersQuery.data]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (tab !== 'all' && o.status !== tab) return false;
      if (!q) return true;
      return (
        o.purchase_order_id.toLowerCase().includes(q) ||
        o.vendor_name.toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        o.customer_business_name.toLowerCase().includes(q)
      );
    });
  }, [orders, search, tab]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    orders.forEach((o) => m.set(o.status, (m.get(o.status) || 0) + 1));
    return m;
  }, [orders]);

  if (ordersQuery.isLoading) return <LoadingState label="Loading orders…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Admin · Orders' }} />
      <Text style={styles.title}>Orders</Text>
      <Text style={styles.subtitle}>{orders.length} orders across the platform</Text>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by PO, vendor, or customer…"
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs}>
        {STATUS_TABS.map((t) => (
          <Pressable key={t} style={[styles.tab, tab === t && styles.tabActive]} onPress={() => setTab(t)}>
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
              {t === 'all' ? `All (${orders.length})` : `${t} (${counts.get(t) || 0})`}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {filtered.length === 0 ? (
        <EmptyState title="No orders" hint="No orders match the current filters." />
      ) : (
        filtered.map((o) => <OrderCard key={o.order_id} order={o} />)
      )}
    </ScrollView>
  );
}

function OrderCard({ order }: { order: AdminOrder }) {
  return (
    <Pressable style={styles.card} onPress={() => router.push(`/order/${order.order_id}`)}>
      <View style={styles.cardTop}>
        <Text style={styles.orderNo}>{order.purchase_order_id}</Text>
        <StatusBadge status={order.status} />
      </View>
      <Text style={styles.line}>
        {order.customer_business_name} · {order.vendor_name}
      </Text>
      <View style={styles.cardBottom}>
        <Text style={styles.meta}>{formatDate(order.created_at)} · {order.total_items} items</Text>
        <Text style={styles.amount}>{formatNaira(order.total_amount)}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    marginTop: spacing.md,
  },
  searchInput: { flex: 1, ...typography.body, color: colors.text, paddingVertical: spacing.sm },
  tabs: { marginTop: spacing.sm, marginBottom: spacing.sm },
  tab: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    marginRight: spacing.sm,
    backgroundColor: colors.surface,
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { ...typography.caption, color: colors.textMuted },
  tabTextActive: { color: colors.textOnPrimary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNo: { ...typography.bodyStrong, color: colors.text },
  line: { ...typography.body, color: colors.textMuted, marginTop: 4 },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.sm },
  meta: { ...typography.caption, color: colors.textFaint },
  amount: { ...typography.bodyStrong, color: colors.text },
});

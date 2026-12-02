import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/AuthContext';
import {
  useDashboardOrders,
  useVendorInventory,
  useVendorProfile,
  useVendorStats,
  type VendorOrder,
} from '@/features/vendor/queries';
import { useNotifications } from '@/features/notifications/queries';
import { StatCard, StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/vendor/Dashboard.tsx — greeting header, privacy notice,
// DashboardStatsGrid (products / pending orders / low stock / month sales
// with month-over-month change), recent orders, and the vendor sidebar
// menu surfaced as link rows.

function VendorOrderRow({ order }: { order: VendorOrder }) {
  return (
    <Pressable style={styles.orderRow} onPress={() => router.push(`/vendor/orders`)}>
      <View style={styles.orderTop}>
        <Text style={styles.orderNumber} numberOfLines={1}>
          {order.purchaseOrderId}
        </Text>
        <StatusBadge status={order.status} />
      </View>
      <Text style={styles.orderProduct} numberOfLines={1}>
        {order.productName}
      </Text>
      <View style={styles.orderBottom}>
        <Text style={styles.orderMeta} numberOfLines={1}>
          {order.clientName} · {formatDate(order.created_at)}
        </Text>
        <Text style={styles.orderAmount}>{formatNaira(order.amount)}</Text>
      </View>
    </Pressable>
  );
}

export default function VendorDashboard() {
  const { user, userType, loading } = useAuth();
  const statsQuery = useVendorStats(user?.id);
  const ordersQuery = useDashboardOrders(user?.id);
  const profileQuery = useVendorProfile(user?.id);
  const inventoryQuery = useVendorInventory(user?.id);
  const notificationsQuery = useNotifications(user?.id);
  const [tab, setTab] = useState<'overview' | 'orders' | 'inventory' | 'notifications'>('overview');

  if (loading || statsQuery.isLoading) {
    return <LoadingState label="Loading vendor dashboard…" />;
  }

  if (!user) {
    return <EmptyState title="Sign in required" hint="Sign in to view your vendor dashboard." />;
  }

  if (userType !== 'vendor') {
    return (
      <EmptyState
        title="Vendor accounts only"
        hint="This dashboard is available to ShieldVase vendors."
      />
    );
  }

  const stats = statsQuery.data;
  const orders = ordersQuery.data ?? [];
  const inventory = inventoryQuery.data ?? [];
  const notifications = notificationsQuery.notifications ?? [];
  const lowStock = inventory.filter((i) => i.stockStatus !== 'healthy');
  const businessName =
    profileQuery.data?.business_name || profileQuery.data?.full_name || 'Vendor';

  const changeText = (value: number) =>
    `${value >= 0 ? '+' : ''}${value}% from last month`;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Vendor Dashboard' }} />

      <Text style={styles.greeting}>Vendor Dashboard</Text>
      <Text style={styles.greetingSub}>Welcome back, {businessName}</Text>

      <View style={styles.notice}>
        <Ionicons name="shield-checkmark-outline" size={16} color={colors.primary} />
        <Text style={styles.noticeText}>
          Your data is protected and only used to process orders and payouts.
        </Text>
      </View>

      <View style={styles.statGrid}>
        <StatCard
          label="Total Products"
          value={String(stats?.totalProducts ?? 0)}
          icon="cube-outline"
          tone={colors.primary}
        />
        <StatCard
          label="Pending Orders"
          value={String(stats?.pendingOrders ?? 0)}
          icon="cart-outline"
          tone={colors.info}
        />
        <StatCard
          label="Low Stock Items"
          value={String(stats?.lowStockItems ?? 0)}
          icon="warning-outline"
          tone={colors.warning}
        />
        <StatCard
          label="Sales This Month"
          value={formatNaira(stats?.salesThisMonth ?? 0)}
          icon="trending-up-outline"
          tone={colors.success}
        />
      </View>
      {stats ? (
        <Text style={styles.changeNote}>
          Products {changeText(stats.productChange)} · Orders {changeText(stats.orderChange)} · Sales{' '}
          {changeText(stats.salesChange)}
        </Text>
      ) : null}

      {/* Web parity: DashboardTabs — Overview / Orders / Inventory /
          Notifications */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabRow}
      >
        {([
          ['overview', 'Overview'],
          ['orders', 'Orders'],
          ['inventory', 'Inventory'],
          ['notifications', 'Notifications'],
        ] as const).map(([key, label]) => (
          <Pressable
            key={key}
            onPress={() => setTab(key)}
            style={[styles.tabChip, tab === key && styles.tabChipActive]}
          >
            <Text style={[styles.tabChipText, tab === key && styles.tabChipTextActive]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {tab === 'overview' && (
        <View style={{ gap: spacing.md }}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Recent Orders</Text>
            {orders.slice(0, 3).map((o) => (
              <VendorOrderRow key={o.id} order={o} />
            ))}
            {orders.length === 0 && (
              <Text style={styles.emptyText}>No orders yet</Text>
            )}
            <Pressable onPress={() => router.push('/vendor/orders' as any)}>
              <Text style={styles.linkText}>View All Orders</Text>
            </Pressable>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Inventory Alerts</Text>
            {lowStock.length === 0 ? (
              <Text style={styles.emptyText}>All products are healthy</Text>
            ) : (
              lowStock.map((i) => (
                <View key={i.id} style={styles.alertRow}>
                  <Ionicons
                    name={i.stockStatus === 'out' ? 'close-circle' : 'warning-outline'}
                    size={16}
                    color={i.stockStatus === 'out' ? colors.destructive : colors.warning}
                  />
                  <Text style={styles.alertText} numberOfLines={1}>
                    {i.productName} — {i.currentStock} in stock
                  </Text>
                </View>
              ))
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Stock Performance</Text>
            <Text style={styles.emptyText}>
              {inventory.filter((i) => i.stockStatus === 'healthy').length} healthy ·{' '}
              {inventory.filter((i) => i.stockStatus === 'low').length} low ·{' '}
              {inventory.filter((i) => i.stockStatus === 'out').length} out of stock
            </Text>
          </View>
        </View>
      )}

      {tab === 'orders' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Order Management</Text>
          {ordersQuery.isLoading ? (
            <LoadingState label="Loading orders…" />
          ) : orders.length === 0 ? (
            <EmptyState title="No orders yet" hint="New customer orders will appear here." />
          ) : (
            orders.map((o) => <VendorOrderRow key={o.id} order={o} />)
          )}
        </View>
      )}

      {tab === 'inventory' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Product Inventory</Text>
          {inventoryQuery.isLoading ? (
            <LoadingState label="Loading inventory…" />
          ) : inventory.length === 0 ? (
            <Text style={styles.emptyText}>No products in inventory</Text>
          ) : (
            inventory.map((i) => (
              <View key={i.id} style={styles.invRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.invName} numberOfLines={1}>{i.productName}</Text>
                  <Text style={styles.invMeta} numberOfLines={1}>
                    {i.sku} · {i.currentStock} units
                  </Text>
                </View>
                <StatusBadge status={i.stockStatus} />
              </View>
            ))
          )}
          <Text style={styles.invNote}>
            <Text style={{ color: colors.warning, fontWeight: '600' }}>Reserved</Text>
            {' = units locked by SMEs via deposits. '}
            <Text style={{ color: colors.success, fontWeight: '600' }}>Available</Text>
            {' = units free to sell now.'}
          </Text>
        </View>
      )}

      {tab === 'notifications' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Recent Notifications</Text>
          {notificationsQuery.isLoading ? (
            <LoadingState label="Loading notifications…" />
          ) : notifications.length === 0 ? (
            <Text style={styles.emptyText}>No notifications to display</Text>
          ) : (
            notifications.map((n) => (
              <View key={n.id} style={styles.notifRow}>
                <View
                  style={[
                    styles.notifIcon,
                    n.type === 'warning'
                      ? { backgroundColor: colors.warningSoft }
                      : n.type === 'error'
                        ? { backgroundColor: colors.destructiveSoft }
                        : { backgroundColor: colors.successSoft },
                  ]}
                >
                  <Ionicons
                    name={n.type === 'warning' ? 'warning-outline' : n.type === 'error' ? 'close-circle-outline' : 'checkmark-circle-outline'}
                    size={18}
                    color={n.type === 'warning' ? colors.warning : n.type === 'error' ? colors.destructive : colors.success}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.notifTitle}>{n.title}</Text>
                  <Text style={styles.notifMsg} numberOfLines={2}>{n.message}</Text>
                  <Text style={styles.notifDate}>{formatDate(n.createdAt)}</Text>
                </View>
                {!n.isRead && (
                  <View style={styles.newBadge}>
                    <Text style={styles.newBadgeText}>New</Text>
                  </View>
                )}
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
  greeting: { ...typography.h2, color: colors.text },
  greetingSub: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primary + '12',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.primary + '33',
    padding: spacing.sm,
    marginTop: spacing.md,
  },
  noticeText: { ...typography.caption, color: colors.textMuted, flex: 1 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  changeNote: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    marginTop: spacing.md,
  },
  sectionTitle: { ...typography.h3, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  orderRow: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNumber: { ...typography.bodyStrong, color: colors.text, flex: 1, marginRight: spacing.sm },
  orderProduct: { ...typography.body, color: colors.textMuted, marginTop: 4 },
  orderBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  orderMeta: { ...typography.caption, color: colors.textFaint, flex: 1, marginRight: spacing.sm },
  orderAmount: { ...typography.bodyStrong, color: colors.text },
  tabRow: { gap: spacing.sm, paddingBottom: spacing.sm },
  tabChip: {
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabChipText: { ...typography.caption, color: colors.textMuted },
  tabChipTextActive: { color: colors.textOnPrimary, fontWeight: '600' },
  cardTitle: { ...typography.bodyStrong, color: colors.text, marginBottom: spacing.sm },
  emptyText: { ...typography.caption, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.md },
  linkText: { ...typography.bodyStrong, color: colors.primary, marginTop: spacing.sm },
  alertRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 6 },
  alertText: { ...typography.caption, color: colors.text, flex: 1 },
  invRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  invName: { ...typography.bodyStrong, fontSize: 13, color: colors.text },
  invMeta: { ...typography.caption, color: colors.textMuted },
  invNote: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm },
  notifRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  notifIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  notifTitle: { ...typography.bodyStrong, fontSize: 13, color: colors.text },
  notifMsg: { ...typography.caption, color: colors.textMuted },
  notifDate: { ...typography.caption, color: colors.textFaint, marginTop: 2 },
  newBadge: { backgroundColor: colors.primarySoft, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2 },
  newBadgeText: { ...typography.caption, fontSize: 10, color: colors.primary, fontWeight: '600' },
});

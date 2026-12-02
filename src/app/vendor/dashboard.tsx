import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/AuthContext';
import {
  useDashboardOrders,
  useVendorProfile,
  useVendorStats,
  type VendorOrder,
} from '@/features/vendor/queries';
import { LinkRow, StatCard, StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { formatNaira } from '@/utils/money';
import { colors, spacing, typography } from '@/theme';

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

      <View style={styles.card}>
        <LinkRow icon="cube-outline" label="Product Management" hint="Manage your product catalog" href="/vendor/product-management" />
        <LinkRow icon="storefront-outline" label="My Storefront" hint="Your public branded page" href="/vendor/storefront" />
        <LinkRow icon="gift-outline" label="Refer & Earn" hint="Referral links, wallet & rewards" href="/vendor/refer-earn" />
        <LinkRow icon="people-outline" label="Group Buy" hint="Create group buy deals" href="/vendor/group-buy" />
        <LinkRow icon="lock-closed-outline" label="Price Lock" hint="Create price lock deals" href="/vendor/price-lock" />
        <LinkRow icon="server-outline" label="Inventory" hint="Manage your products" href="/vendor/inventory" />
        <LinkRow icon="pricetags-outline" label="Product Categories" hint="Browse product types" href="/vendor/product-categories" />
        <LinkRow icon="boat-outline" label="Shipping Partners" hint="Delivery collaborations" href="/vendor/shipping-partners" />
        <LinkRow icon="list-outline" label="RFQ Management" hint="Handle quote requests" href="/vendor/rfq" />
        <LinkRow icon="trending-up-outline" label="Analytics" hint="View sales performance" href="/vendor/analytics" />
        <LinkRow icon="cart-outline" label="Orders" hint="Process shipments" href="/vendor/orders" />
        <LinkRow icon="cash-outline" label="Invoices" hint="Transaction records" href="/vendor/invoices" />
        <LinkRow icon="wallet-outline" label="Settlements" hint="Track your payouts" href="/vendor/settlements" />
        <LinkRow icon="chatbubble-outline" label="Messages" hint="Chat with admin" href="/vendor/messages" />
        <LinkRow icon="settings-outline" label="Settings" hint="Account settings" href="/vendor/settings" />
      </View>

      <Text style={styles.sectionTitle}>Recent Orders</Text>
      {ordersQuery.isLoading ? (
        <LoadingState label="Loading orders…" />
      ) : orders.length === 0 ? (
        <EmptyState title="No orders yet" hint="New customer orders will appear here." />
      ) : (
        orders.map((o) => <VendorOrderRow key={o.id} order={o} />)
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
});

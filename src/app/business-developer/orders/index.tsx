import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/AuthContext';
import {
  FULFILMENT_OPEN,
  IN_TRANSIT,
  isPaid,
  useBizDevOrders,
} from '@/features/bizdev/queries';
import { StatCard, StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/bizdev/Orders.tsx — fulfilment-access notice, KPI cards
// (open / needs action / in transit / delivered), search + vendor/status
// filters, order rows linking to the manage detail screen.
const STATUS_FILTERS = [
  'all', 'needs_action', 'pending', 'confirmed', 'processing',
  'packed', 'shipped', 'in_transit', 'delivered', 'cancelled',
];

export default function BizDevOrdersScreen() {
  const { user } = useAuth();
  const query = useBizDevOrders(user?.id);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [vendorFilter, setVendorFilter] = useState('all');

  const orders = useMemo(() => query.data ?? [], [query.data]);

  const vendors = useMemo(() => {
    const map = new Map<string, string>();
    orders.forEach((o) => map.set(o.vendorId, o.vendorName));
    return [...map.entries()];
  }, [orders]);

  const stats = useMemo(
    () => ({
      open: orders.filter((o) => FULFILMENT_OPEN.includes(o.status)).length,
      needsAction: orders.filter((o) => isPaid(o.paymentStatus) && FULFILMENT_OPEN.includes(o.status)).length,
      inTransit: orders.filter((o) => IN_TRANSIT.includes(o.status)).length,
      delivered: orders.filter((o) => o.status === 'delivered').length,
      missingTracking: orders.filter((o) => IN_TRANSIT.includes(o.status) && !o.trackingNumber).length,
    }),
    [orders]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter === 'needs_action') {
        if (!(isPaid(o.paymentStatus) && FULFILMENT_OPEN.includes(o.status))) return false;
      } else if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (vendorFilter !== 'all' && o.vendorId !== vendorFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        (o.purchaseOrderId || '').toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.vendorName.toLowerCase().includes(q)
      );
    });
  }, [orders, search, statusFilter, vendorFilter]);

  if (query.isLoading) return <LoadingState label="Loading orders…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Order Management' }} />
      <Text style={styles.title}>Order Management</Text>
      <Text style={styles.subtitle}>Facilitate fulfilment and logistics for your assigned vendors</Text>

      <View style={styles.notice}>
        <Ionicons name="shield-checkmark-outline" size={16} color={colors.primary} />
        <Text style={styles.noticeText}>
          Fulfilment access only. You can help move orders, update logistics and escalate issues.
          Payments, payouts and settlements remain with the vendor and admin teams.
        </Text>
      </View>

      <View style={styles.statGrid}>
        <StatCard label="Open Orders" value={String(stats.open)} icon="clipboard-outline" tone={colors.warning} />
        <StatCard label="Needs Action" value={String(stats.needsAction)} icon="alert-circle-outline" tone={colors.destructive} />
        <StatCard label="In Transit" value={String(stats.inTransit)} icon="bus-outline" tone={colors.info} />
        <StatCard label="Delivered" value={String(stats.delivered)} icon="checkmark-done-outline" tone={colors.success} />
      </View>

      {stats.missingTracking > 0 ? (
        <Text style={styles.trackingNote}>
          {stats.missingTracking} shipped order(s) are missing a tracking number.
        </Text>
      ) : null}

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search order number, PO, contractor or vendor"
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters}>
        {STATUS_FILTERS.map((s) => (
          <Pressable
            key={s}
            style={[styles.chip, statusFilter === s && styles.chipActive]}
            onPress={() => setStatusFilter(s)}
          >
            <Text style={[styles.chipText, statusFilter === s && styles.chipTextActive]}>
              {s === 'all' ? 'All' : s.replace('_', ' ')}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {vendors.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters}>
          {[{ id: 'all', name: 'All vendors' }, ...vendors.map(([id, name]) => ({ id, name }))].map(
            (v) => (
              <Pressable
                key={v.id}
                style={[styles.chip, vendorFilter === v.id && styles.chipActive]}
                onPress={() => setVendorFilter(v.id)}
              >
                <Text style={[styles.chipText, vendorFilter === v.id && styles.chipTextActive]} numberOfLines={1}>
                  {v.name}
                </Text>
              </Pressable>
            )
          )}
        </ScrollView>
      ) : null}

      {filtered.length === 0 ? (
        <EmptyState title="No orders match" hint="Orders matching these filters will appear here." />
      ) : (
        filtered.map((o) => (
          <Pressable
            key={o.id}
            style={styles.card}
            onPress={() => router.push(`/business-developer/orders/${o.id}` as never)}
          >
            <View style={styles.cardTop}>
              <Text style={styles.cardTitle} numberOfLines={1}>{o.orderNumber}</Text>
              <StatusBadge status={o.status} />
            </View>
            <Text style={styles.meta} numberOfLines={1}>
              {o.vendorName} · {o.customerName} · {o.totalItems} items
            </Text>
            <View style={styles.cardBottom}>
              <Text style={styles.meta}>
                {formatDate(o.createdAt)} · {o.paymentStatus || 'unpaid'}
              </Text>
              <Text style={styles.amount}>{formatNaira(o.orderTotal)}</Text>
            </View>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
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
  trackingNote: { ...typography.caption, color: colors.warning, marginTop: spacing.sm },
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
  filters: { marginTop: spacing.sm },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    marginRight: spacing.sm,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.textMuted, textTransform: 'capitalize' },
  chipTextActive: { color: colors.textOnPrimary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { ...typography.bodyStrong, color: colors.text, flex: 1, marginRight: spacing.sm },
  meta: { ...typography.caption, color: colors.textMuted, marginTop: 4 },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  amount: { ...typography.bodyStrong, color: colors.text },
});

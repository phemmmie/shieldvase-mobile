import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/api/supabase';
import { useAuth } from '@/features/auth/AuthContext';
import { LoadingState } from '@/components/States';
import { formatNaira } from '@/utils/money';
import { colors, radius, shadows, spacing, typography } from '@/theme';

// Web parity: views/sme/Shipments.tsx — "Track Shipments". Six lifecycle
// stat cards (exact per-status DB counts, tap to filter), a filter
// indicator badge, and shipment cards carrying the OrderTrackingStepper
// (confirmed → processing → packed → dispatched → in transit → delivered)
// plus tracking-number / ETA / carrier badges.

// Mirrors the fulfilment ladder enforced by the vendor_update_order_status RPC.
const ORDER_STEPS = [
  { key: 'confirmed', label: 'Confirmed', icon: 'checkmark-circle-outline' as const },
  { key: 'processing', label: 'Processing', icon: 'cube-outline' as const },
  { key: 'packed', label: 'Packed', icon: 'cube-outline' as const },
  { key: 'shipped', label: 'Dispatched', icon: 'car-outline' as const },
  { key: 'in_transit', label: 'In Transit', icon: 'car-outline' as const },
  { key: 'delivered', label: 'Delivered', icon: 'location-outline' as const },
];

const SHIPMENT_STAGES = [
  { status: 'confirmed', label: 'Confirmed', icon: 'checkmark-circle-outline' as const, tile: { bg: '#D1FAE5', fg: '#059669' } },
  { status: 'processing', label: 'Processing', icon: 'time-outline' as const, tile: { bg: '#FEF3C7', fg: '#D97706' } },
  { status: 'packed', label: 'Packed', icon: 'cube-outline' as const, tile: { bg: '#FEF3C7', fg: '#D97706' } },
  { status: 'shipped', label: 'Shipped', icon: 'car-outline' as const, tile: { bg: '#DBEAFE', fg: '#2563EB' } },
  { status: 'in_transit', label: 'In Transit', icon: 'navigate-outline' as const, tile: { bg: '#DBEAFE', fg: '#2563EB' } },
  { status: 'delivered', label: 'Delivered', icon: 'location-outline' as const, tile: { bg: '#D1FAE5', fg: '#059669' } },
] as const;

type ShipmentStatus = (typeof SHIPMENT_STAGES)[number]['status'];
const SHIPMENT_STATUSES = SHIPMENT_STAGES.map((s) => s.status);

const STEP_INDEX: Record<string, number> = {
  pending: -1,
  confirmed: 0,
  processing: 1,
  packed: 2,
  shipped: 3,
  in_transit: 4,
  delivered: 5,
};

type ShipmentOrder = {
  id: string;
  order_number: string;
  product_name: string | null;
  status: string;
  total_amount: number | null;
  created_at: string;
  estimated_delivery_date: string | null;
  tracking_number: string | null;
  carrier: string | null;
};

const fmtShort = (iso: string) => {
  const d = new Date(iso);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')}, ${d.getFullYear()}`;
};
const fmtEta = (iso: string) => {
  const d = new Date(iso);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')}`;
};

// Web parity: OrderTrackingStepper — 6 steps, completed = filled primary,
// current = ring, connectors between.
function OrderTrackingStepper({ status }: { status: string }) {
  const current = STEP_INDEX[status] ?? -1;
  return (
    <View style={styles.stepper}>
      {ORDER_STEPS.map((step, i) => {
        const done = i <= current;
        const isCurrent = i === current;
        return (
          <React.Fragment key={step.key}>
            <View style={styles.stepItem}>
              <View style={[
                styles.stepDot,
                done ? styles.stepDotDone : styles.stepDotTodo,
                isCurrent && styles.stepDotCurrent,
              ]}>
                <Ionicons
                  name={step.icon}
                  size={13}
                  color={done ? colors.textOnPrimary : colors.textFaint}
                />
              </View>
              <Text style={[styles.stepLabel, done && styles.stepLabelDone]} numberOfLines={2}>
                {step.label}
              </Text>
            </View>
            {i < ORDER_STEPS.length - 1 && (
              <View style={[styles.stepLine, i < current && styles.stepLineDone]} />
            )}
          </React.Fragment>
        );
      })}
    </View>
  );
}

export function SmeShipmentsScreen() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [activeStatus, setActiveStatus] = useState<ShipmentStatus | null>(null);

  // Web parity: the list query — sme orders in the shipment statuses,
  // limit 20, 30s refetch (replaces useSmeRealtimeSync).
  const ordersQuery = useQuery({
    queryKey: ['sme-shipment-orders', user?.id, activeStatus],
    enabled: !!user?.id,
    refetchInterval: 30000,
    queryFn: async () => {
      let q = supabase
        .from('orders')
        .select('id, order_number, product_name, status, total_amount, created_at, estimated_delivery_date, tracking_number, carrier')
        .eq('sme_id', user!.id)
        .order('created_at', { ascending: false })
        .limit(20);
      if (activeStatus) q = q.eq('status', activeStatus);
      else q = q.in('status', [...SHIPMENT_STATUSES]);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as ShipmentOrder[];
    },
  });

  // Web parity: exact per-status counts straight from the DB —
  // independent of the 20-row list cap.
  const statsQuery = useQuery({
    queryKey: ['sme-shipment-stats', user?.id],
    enabled: !!user?.id,
    refetchInterval: 30000,
    queryFn: async () => {
      const counts = await Promise.all(
        SHIPMENT_STAGES.map(async ({ status }) => {
          const { count, error } = await supabase
            .from('orders')
            .select('id', { count: 'exact', head: true })
            .eq('sme_id', user!.id)
            .eq('status', status);
          if (error) throw error;
          return [status, count ?? 0] as const;
        }),
      );
      return Object.fromEntries(counts) as Record<string, number>;
    },
  });

  if (authLoading || ordersQuery.isLoading) {
    return <LoadingState label="Loading shipments…" />;
  }

  const orders = ordersQuery.data ?? [];
  const statusCounts = statsQuery.data ?? {};
  const activeStage = SHIPMENT_STAGES.find((s) => s.status === activeStatus);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/* SmeLayout title on web */}
      <Text style={styles.title}>Track Shipments</Text>
      <Text style={styles.subtitle}>Monitor your shipments in real-time and view delivery history</Text>

      {/* Stat cards — 3-col grid, tap to filter (web parity) */}
      <View style={styles.stageGrid}>
        {SHIPMENT_STAGES.map(({ status, label, icon, tile }) => {
          const isActive = activeStatus === status;
          return (
            <Pressable
              key={status}
              onPress={() => setActiveStatus(isActive ? null : status)}
              style={[styles.stageCard, isActive && styles.stageCardActive]}
            >
              <View style={styles.stageCardHead}>
                <View style={[styles.stageTile, { backgroundColor: tile.bg }]}>
                  <Ionicons name={icon} size={15} color={tile.fg} />
                </View>
                <Text style={styles.stageLabel} numberOfLines={1}>{label}</Text>
              </View>
              <Text style={styles.stageValue}>
                {statsQuery.isLoading ? '–' : statusCounts[status] ?? 0}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Active filter indicator — web parity */}
      {activeStage && (
        <View style={styles.filterBadge}>
          <Text style={styles.filterBadgeText}>
            Showing {orders.length} of {statusCounts[activeStage.status] ?? 0}{' '}
            {activeStage.label.toLowerCase()} orders
          </Text>
          <Pressable onPress={() => setActiveStatus(null)} hitSlop={8}>
            <Ionicons name="close" size={13} color={colors.textMuted} />
          </Pressable>
        </View>
      )}

      {/* Shipment cards */}
      {orders.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="car-outline" size={40} color={colors.textFaint} />
          <Text style={styles.emptyText}>
            {activeStage ? `No ${activeStage.label.toLowerCase()} orders` : 'No shipments to track yet'}
          </Text>
          <Text style={styles.emptySub}>
            {activeStage
              ? 'Orders move here as vendors progress them through fulfilment'
              : 'Orders will appear here once confirmed'}
          </Text>
        </View>
      ) : (
        orders.map((order) => (
          <Pressable
            key={order.id}
            style={styles.orderCard}
            onPress={() => router.push(`/order/${order.id}` as any)}
          >
            <View style={styles.orderTop}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.orderName} numberOfLines={1}>
                  {order.product_name || 'Order'}
                </Text>
                <Text style={styles.orderMeta}>
                  #{order.order_number} • {fmtShort(order.created_at)}
                </Text>
              </View>
              <Text style={styles.orderTotal}>{formatNaira(order.total_amount)}</Text>
            </View>

            <OrderTrackingStepper status={order.status} />

            {(order.tracking_number || order.estimated_delivery_date || order.carrier) && (
              <View style={styles.badgeRow}>
                {!!order.tracking_number && (
                  <View style={styles.infoBadge}>
                    <Text style={styles.infoBadgeText} numberOfLines={1}>
                      Tracking: {order.tracking_number}
                    </Text>
                  </View>
                )}
                {!!order.estimated_delivery_date && (
                  <View style={styles.infoBadge}>
                    <Text style={styles.infoBadgeText}>ETA: {fmtEta(order.estimated_delivery_date)}</Text>
                  </View>
                )}
                {!!order.carrier && (
                  <View style={styles.infoBadge}>
                    <Text style={styles.infoBadgeText}>{order.carrier}</Text>
                  </View>
                )}
              </View>
            )}
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing['2xl'] },
  title: { ...typography.h1, fontSize: 22, color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginTop: 2, marginBottom: spacing.lg },
  stageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stageCard: {
    width: '31%',
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.sm,
    ...shadows.card,
  },
  stageCardActive: { borderColor: colors.primary, borderWidth: 2 },
  stageCardHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  stageTile: { padding: 5, borderRadius: radius.sm },
  stageLabel: { ...typography.micro, color: colors.textMuted, flexShrink: 1 },
  stageValue: { ...typography.h2, fontSize: 18, color: colors.text },
  filterBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    marginTop: spacing.md,
  },
  filterBadgeText: { ...typography.caption, color: colors.text },
  emptyCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing['2xl'],
    alignItems: 'center',
    marginTop: spacing.md,
  },
  emptyText: { ...typography.body, color: colors.textMuted, marginTop: spacing.sm },
  emptySub: { ...typography.caption, color: colors.textMuted, marginTop: 4, textAlign: 'center' },
  orderCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginTop: spacing.md,
    ...shadows.card,
  },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.md },
  orderName: { ...typography.bodyStrong, fontSize: 14, color: colors.text },
  orderMeta: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  orderTotal: { ...typography.bodyStrong, color: colors.primary },
  stepper: { flexDirection: 'row', alignItems: 'flex-start', width: '100%' },
  stepItem: { alignItems: 'center', width: 44 },
  stepDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotDone: { backgroundColor: colors.primary },
  stepDotTodo: { backgroundColor: colors.background },
  stepDotCurrent: {
    borderWidth: 2,
    borderColor: colors.primary,
  },
  stepLabel: { ...typography.micro, fontSize: 9, color: colors.textMuted, textAlign: 'center', marginTop: 4 },
  stepLabelDone: { color: colors.text, fontWeight: '600' },
  stepLine: { flex: 1, height: 2, backgroundColor: colors.background, marginTop: 15 },
  stepLineDone: { backgroundColor: colors.primary },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.md },
  infoBadge: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  infoBadgeText: { ...typography.micro, color: colors.text },
});

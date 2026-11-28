import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useOrder, useOrderItems, useOrderStatusHistory } from '@/features/orders/queries';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { DetailSkeleton } from '@/components/Skeleton';
import { ScreenColumn } from '@/components/Responsive';
import { colors, radius, shadows, spacing, typography } from '@/theme';
import { formatNaira } from '@/utils/money';

// Web parity: TrackOrdersContent status mapping, steps, and next-step hints.
type TrackStatus = 'pending' | 'processing' | 'packed' | 'shipped' | 'in_transit' | 'delivered' | 'issue';

const mapOrderStatus = (status: string): TrackStatus => {
  switch ((status || '').toLowerCase()) {
    case 'pending':
    case 'confirmed':
      return 'pending';
    case 'processing':
      return 'processing';
    case 'packed':
      return 'packed';
    case 'shipped':
      return 'shipped';
    case 'in_transit':
      return 'in_transit';
    case 'delivered':
    case 'completed':
      return 'delivered';
    default:
      return 'issue';
  }
};

const STATUS_STEPS: { key: TrackStatus; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'pending', label: 'Placed', icon: 'time-outline' },
  { key: 'processing', label: 'Processing', icon: 'cube-outline' },
  { key: 'packed', label: 'Packed', icon: 'cube-outline' },
  { key: 'shipped', label: 'Dispatched', icon: 'car-outline' },
  { key: 'in_transit', label: 'In Transit', icon: 'car-outline' },
  { key: 'delivered', label: 'Delivered', icon: 'location-outline' },
];

const NEXT_STEP_HINTS: Record<TrackStatus, string> = {
  pending: 'Payment and order confirmation are being processed. The vendor will begin fulfilment once payment is confirmed.',
  processing: 'The vendor is preparing your order.',
  packed: 'Your order is packed and waiting for dispatch.',
  shipped: 'Your order has been dispatched and is on its way.',
  in_transit: 'Your order is in transit to your delivery address.',
  delivered: 'This order has been delivered.',
  issue: 'This order needs attention — check the timeline below or contact support.',
};

const trackStatusLabel = (status: TrackStatus, rawStatus: string) =>
  rawStatus === 'cancelled' || rawStatus === 'canceled' ? 'cancelled' :
  rawStatus === 'refunded' ? 'refunded' :
  rawStatus === 'returned' ? 'returned' :
  status === 'shipped' ? 'dispatched' :
  status === 'in_transit' ? 'in transit' :
  status;

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const order = useOrder(id);
  const items = useOrderItems(id);
  const history = useOrderStatusHistory(id);

  if (order.isLoading) return <View style={{ flex: 1, padding: 16 }}><DetailSkeleton /></View>;
  if (order.isError) return <ErrorState onRetry={() => order.refetch()} />;
  if (!order.data) return <EmptyState title="Order not found" />;

  const o: any = order.data;
  const orderNo = o.order_number || o.purchase_order_id || o.id;
  const trackStatus = mapOrderStatus(o.status ?? '');
  const stepIndex = STATUS_STEPS.findIndex((s) => s.key === trackStatus);
  const deliveryFee = o.delivery_fee ?? o.shipping_cost;
  const hasTrackingDetails = !!(o.tracking_number || o.carrier);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: `Order ${orderNo}` }} />
      <ScreenColumn>
      {/* Waybill hero — stitch 11 */}
      <View style={styles.hero}>
        <Text style={styles.heroKicker}>CONSOLIDATED WAYBILL</Text>
        <Text style={styles.heroTitle}>Order {orderNo}</Text>
        <Text style={styles.heroMeta}>Heavy Materials · ShieldVase Escrow Channel</Text>
        <View style={styles.heroChips}>
          <View style={styles.heroChip}>
            <View style={styles.chipDot} />
            <Text style={styles.heroChipText}>{(o.status ?? 'PENDING').toUpperCase()}</Text>
          </View>
          <View style={styles.heroChip}>
            <Ionicons name="shield-checkmark" size={10} color={colors.background} />
            <Text style={styles.heroChipText}>{(o.payment_status ?? 'pending').toUpperCase()}</Text>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.label}>Status</Text>
          <Text style={styles.value}>{o.status}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Payment</Text>
          <Text
            style={[
              styles.value,
              { color: o.payment_status === 'paid' ? colors.secondary : colors.warning },
            ]}
          >
            {o.payment_status ?? 'pending'}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Placed</Text>
          <Text style={styles.value}>{new Date(o.created_at).toLocaleString()}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Total</Text>
          <Text style={[styles.value, { color: colors.primary }]}>
            {formatNaira(o.total_amount)}
          </Text>
        </View>
      </View>

      {/* Tracking — web TrackOrdersContent progress/issue card + hints */}
      <Text style={styles.section}>Tracking</Text>
      {trackStatus === 'issue' ? (
        <View style={styles.issueCard}>
          <Ionicons name="warning-outline" size={16} color={colors.destructive} />
          <Text style={styles.issueText}>
            This order was {trackStatusLabel(trackStatus, o.status ?? '')}.
          </Text>
        </View>
      ) : (
        <View style={styles.card}>
          <View style={styles.stepRow}>
            {STATUS_STEPS.map((step, i) => {
              const done = i <= stepIndex;
              return (
                <View key={step.key} style={styles.stepItem}>
                  <View
                    style={[
                      styles.stepDot,
                      done && styles.stepDotDone,
                      i === stepIndex && trackStatus !== 'delivered' && styles.stepDotCurrent,
                    ]}
                  >
                    <Ionicons
                      name={done && i === STATUS_STEPS.length - 1 ? 'checkmark-circle' : step.icon}
                      size={16}
                      color={done ? colors.textOnPrimary : colors.textFaint}
                    />
                  </View>
                  <Text style={[styles.stepLabel, done && styles.stepLabelDone]} numberOfLines={2}>
                    {step.label}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      )}
      <View style={styles.hintCard}>
        <Text style={styles.hintText}>{NEXT_STEP_HINTS[trackStatus]}</Text>
      </View>

      <Text style={styles.section}>Items</Text>
      {items.isLoading ? (
        <LoadingState label="Loading items…" />
      ) : (
        (items.data ?? []).map((i) => (
          <View key={i.id} style={styles.itemRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemName}>{i.product_name}</Text>
              {!!i.vendor_name && <Text style={styles.itemMeta}>{i.vendor_name}</Text>}
              {i.selected_specs &&
                Object.values(i.selected_specs).map((s) => (
                  <Text key={s.label} style={styles.itemMeta}>
                    {s.label}: {s.value}
                  </Text>
                ))}
            </View>
            <Text style={styles.itemQty}>×{i.quantity}</Text>
            <Text style={styles.itemPrice}>{formatNaira(i.total_price)}</Text>
          </View>
        ))
      )}

      {(!!o.delivery_details || hasTrackingDetails || deliveryFee != null) && (
        <>
          <Text style={styles.section}>Delivery Details</Text>
          <View style={styles.card}>
            {!!o.delivery_details && (
              <>
                <Text style={styles.deliveryLabel}>Destination</Text>
                <Text style={styles.bodyText}>
                  {o.delivery_details.address}
                  {'\n'}
                  {o.delivery_details.city}, {o.delivery_details.state}
                  {o.delivery_details.phone ? `\n${o.delivery_details.phone}` : ''}
                </Text>
              </>
            )}
            {deliveryFee != null && (
              <View style={styles.deliveryRow}>
                <Text style={styles.deliveryLabel}>Delivery fee</Text>
                <Text style={styles.value}>{formatNaira(deliveryFee)}</Text>
              </View>
            )}
            {!!o.tracking_number && (
              <View style={styles.deliveryRow}>
                <Text style={styles.deliveryLabel}>Tracking number</Text>
                <Text style={[styles.value, { fontFamily: 'monospace' as any }]}>
                  {o.tracking_number}
                </Text>
              </View>
            )}
            {!!o.carrier && (
              <View style={styles.deliveryRow}>
                <Text style={styles.deliveryLabel}>Carrier</Text>
                <Text style={styles.value}>{o.carrier}</Text>
              </View>
            )}
            {!!o.shipping_method && (
              <View style={styles.deliveryRow}>
                <Text style={styles.deliveryLabel}>Shipping method</Text>
                <Text style={[styles.value, { textTransform: 'capitalize' }]}>
                  {o.shipping_method}
                </Text>
              </View>
            )}
            {!!o.estimated_delivery_date && (
              <View style={styles.deliveryRow}>
                <Text style={styles.deliveryLabel}>Estimated delivery</Text>
                <Text style={styles.value}>
                  {new Date(o.estimated_delivery_date).toLocaleDateString()}
                </Text>
              </View>
            )}
            {trackStatus === 'delivered' && (o.completed_at || o.updated_at) && (
              <View style={styles.deliveryRow}>
                <Text style={styles.deliveryLabel}>Delivered on</Text>
                <Text style={styles.value}>
                  {new Date(o.completed_at || o.updated_at).toLocaleDateString()}
                </Text>
              </View>
            )}
            {/* Web parity: fallback note when vendor hasn't shared tracking yet */}
            {!hasTrackingDetails && (
              <Text style={styles.deliveryNote}>
                The vendor hasn&apos;t shared tracking details yet. They&apos;ll appear here once
                the order is dispatched.
              </Text>
            )}
          </View>
        </>
      )}

      <Text style={styles.section}>Escrow Release Protocol</Text>
      <View style={styles.card}>
        {[
          ['Fund Lock Confirmed', 'DONE'],
          ['Weighbridge Verified at Depot', 'STEP 2'],
          ['GPS Transit Telemetry', 'STEP 3'],
          ['Engineer PIN Release at Site', 'STEP 4'],
        ].map(([step, tag], i) => (
          <View key={step} style={styles.escrowRow}>
            <View style={[styles.escrowDot, i === 0 && styles.escrowDotDone]}>
              {i === 0 && <Ionicons name="checkmark" size={10} color="#fff" />}
            </View>
            <Text style={styles.escrowStep}>{step}</Text>
            <Text style={[styles.escrowTag, i !== 0 && { color: colors.textMuted }]}>{tag}</Text>
          </View>
        ))}
      </View>

      {!!history.data?.length && (
        <>
          <Text style={styles.section}>Timeline</Text>
          <View style={styles.card}>
            {history.data.map((h, idx) => (
              <View key={`${h.changed_at}-${idx}`} style={styles.timelineRow}>
                <View style={styles.timelineDot} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.timelineStatus}>{h.status}</Text>
                  <Text style={styles.timelineMeta}>
                    {new Date(h.changed_at).toLocaleString()}
                    {h.notes ? ` · ${h.notes}` : ''}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </>
      )}
      </ScreenColumn>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing['4xl'] },
  card: {
    ...shadows.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    backgroundColor: colors.surfaceRaised,
  },
  hero: {
    backgroundColor: colors.navy,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  heroKicker: { ...typography.micro, color: 'rgba(255,255,255,0.5)', letterSpacing: 1 },
  heroTitle: { ...typography.h2, fontSize: 20, color: colors.background, marginTop: spacing.xs },
  heroMeta: { ...typography.caption, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  heroChips: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  heroChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  chipDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.secondaryLight },
  heroChipText: { ...typography.micro, color: colors.background },
  escrowRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  escrowDot: {
    width: 16, height: 16, borderRadius: 8,
    borderWidth: 2, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  escrowDotDone: { backgroundColor: colors.secondary, borderColor: colors.secondary },
  escrowStep: { ...typography.caption, color: colors.text, flex: 1 },
  stepRow: { flexDirection: 'row', justifyContent: 'space-between' },
  stepItem: { alignItems: 'center', flex: 1 },
  stepDot: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotDone: { backgroundColor: colors.primary },
  stepDotCurrent: { borderWidth: 2, borderColor: 'rgba(0,85,150,0.35)' },
  stepLabel: { fontSize: 10, color: colors.textMuted, marginTop: 6, textAlign: 'center' },
  stepLabelDone: { color: colors.text, fontWeight: '600' },
  issueCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: radius.md,
    padding: spacing.md,
  },
  issueText: { ...typography.caption, color: '#991B1B', flex: 1 },
  hintCard: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  hintText: { ...typography.caption, color: colors.textMuted },
  deliveryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  deliveryLabel: { ...typography.caption, color: colors.textMuted },
  deliveryNote: { ...typography.micro, color: colors.textMuted, marginTop: spacing.md },
  escrowTag: { ...typography.micro, color: colors.secondary },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  label: { ...typography.caption, color: colors.textMuted },
  value: { ...typography.bodyStrong, color: colors.text },
  section: {
    ...typography.h2,
    color: colors.text,
    marginTop: spacing['2xl'],
    marginBottom: spacing.md,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  itemName: { ...typography.bodyStrong, color: colors.text },
  itemMeta: { ...typography.micro, color: colors.textMuted, marginTop: 2 },
  itemQty: { ...typography.body, color: colors.textMuted },
  itemPrice: { ...typography.bodyStrong, color: colors.text },
  bodyText: { ...typography.body, color: colors.text, lineHeight: 22 },
  timelineRow: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.sm },
  timelineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.secondary,
    marginTop: 6,
  },
  timelineStatus: { ...typography.bodyStrong, color: colors.text },
  timelineMeta: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
});

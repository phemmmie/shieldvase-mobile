import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { SMEOrder } from '@/features/sme/api';
import { Button } from '@/components/Button';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

// Shared SME order UI — web parity with components/sme/orders/OrdersTable +
// components/sme/dashboard/MobileOrderCard and the order-details modal.
// Used by both the dashboard orders section and the /sme/orders hub.

export const fmtDate = (iso: string | null | undefined) =>
  iso ? iso.slice(0, 10) : undefined;
export const fmtTime = (iso: string | null | undefined) => (iso ? iso.slice(11, 16) : '');
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const BADGE_STYLES: Record<string, { bg: string; fg: string }> = {
  amber: { bg: '#FEF3C7', fg: '#92400E' },
  blue: { bg: '#DBEAFE', fg: '#1E40AF' },
  emerald: { bg: '#D1FAE5', fg: '#065F46' },
  orange: { bg: '#FFEDD5', fg: '#9A3412' },
  green: { bg: '#DCFCE7', fg: '#166534' },
  red: { bg: '#FEE2E2', fg: '#991B1B' },
  purple: { bg: '#F3E8FF', fg: '#6B21A8' },
  muted: { bg: '#F1F3F5', fg: '#6B7280' },
};

export const statusTone = (status: string): string => {
  switch (status.toLowerCase()) {
    case 'processing':
    case 'packed':
    case 'confirmed':
      return 'amber';
    case 'shipped':
      return 'blue';
    case 'in transit':
    case 'in_transit':
      return 'emerald';
    case 'pending':
      return 'orange';
    case 'delivered':
    case 'completed':
      return 'green';
    case 'cancelled':
    case 'canceled':
    case 'failed':
      return 'red';
    default:
      return 'muted';
  }
};

export const paymentTone = (status: string): string => {
  switch (status.toLowerCase()) {
    case 'paid':
      return 'green';
    case 'pending':
      return 'orange';
    case 'failed':
      return 'red';
    case 'refunded':
      return 'purple';
    default:
      return 'muted';
  }
};

export function Badge({ text, tone }: { text: string; tone: string }) {
  const t = BADGE_STYLES[tone] ?? BADGE_STYLES.muted;
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      <Text style={[styles.badgeText, { color: t.fg }]}>{text}</Text>
    </View>
  );
}

export function OrderCard({
  order,
  type,
  showAmount = false,
  onViewDetails,
  onTrack,
}: {
  order: SMEOrder;
  type: 'active' | 'past';
  showAmount?: boolean;
  onViewDetails: () => void;
  onTrack?: () => void;
}) {
  const status = cap(order.status.replace(/_/g, ' '));
  const payment = cap(order.payment_status || 'pending');
  return (
    <View style={styles.orderCard}>
      <View style={styles.orderTopRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.fieldLabel}>Order Number</Text>
          <Text style={styles.orderNumber} numberOfLines={1}>{order.order_number}</Text>
        </View>
        {type === 'active' && <Badge text={status} tone={statusTone(order.status)} />}
      </View>

      <View style={styles.orderGrid}>
        <View style={styles.orderCell}>
          <Text style={styles.fieldLabel}>Product</Text>
          <Text style={styles.orderValue} numberOfLines={1}>{order.product_name}</Text>
        </View>
        <View style={styles.orderCell}>
          <Text style={styles.fieldLabel}>Vendor</Text>
          <Text style={styles.orderValue} numberOfLines={1}>{order.vendor_name || 'N/A'}</Text>
        </View>
        <View style={styles.orderCell}>
          <Text style={styles.fieldLabel}>Order Date</Text>
          <Text style={styles.orderValue}>{fmtDate(order.created_at)} {fmtTime(order.created_at)}</Text>
        </View>
        <View style={styles.orderCell}>
          <Text style={styles.fieldLabel}>{type === 'active' ? 'Expected Delivery' : 'Delivery Date'}</Text>
          <Text style={styles.orderValue}>
            {type === 'active'
              ? fmtDate(order.estimated_delivery_date) || 'TBD'
              : fmtDate(order.completed_at) || 'N/A'}
          </Text>
        </View>
      </View>

      {(type === 'past' || showAmount) && (
        <View>
          <Text style={styles.fieldLabel}>{type === 'past' ? 'Total Cost' : 'Total Amount'}</Text>
          <Text style={styles.orderTotal}>{formatNaira(order.total_amount)}</Text>
        </View>
      )}

      <View>
        <Text style={styles.fieldLabel}>Payment Status</Text>
        <Badge text={payment} tone={paymentTone(order.payment_status)} />
      </View>

      <View style={styles.orderActions}>
        <Pressable style={styles.orderBtnOutline} onPress={onViewDetails}>
          <Text style={styles.orderBtnOutlineText}>View Details</Text>
        </Pressable>
        {type === 'active' && onTrack && (
          <Pressable style={styles.orderBtnPrimary} onPress={onTrack}>
            <Text style={styles.orderBtnPrimaryText}>Track</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

// Order details bottom sheet — web parity: OrdersTable's mobile modal.
export function OrderDetailsSheet({
  order,
  type,
  onClose,
  onTrack,
}: {
  order: SMEOrder | null;
  type: 'active' | 'past';
  onClose: () => void;
  onTrack?: (order: SMEOrder) => void;
}) {
  if (!order) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.sheetBackdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeadRow}>
            <View>
              <Text style={styles.sheetTitle}>Order Details</Text>
              <Text style={styles.sheetSub}>Order Number: {order.order_number}</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <Text style={styles.sheetClose}>×</Text>
            </Pressable>
          </View>
          <ScrollView style={{ maxHeight: 400 }} showsVerticalScrollIndicator={false}>
            <View style={styles.orderGrid}>
              <View style={styles.orderCell}>
                <Text style={styles.fieldLabel}>Vendor ID</Text>
                <Text style={styles.orderValue}>{order.items[0]?.vendor_text_id || 'N/A'}</Text>
              </View>
              <View style={styles.orderCell}>
                <Text style={styles.fieldLabel}>Order Date</Text>
                <Text style={styles.orderValue}>{fmtDate(order.created_at)}</Text>
              </View>
              <View style={styles.orderCell}>
                <Text style={styles.fieldLabel}>Product</Text>
                <Text style={styles.orderValue}>{order.product_name}</Text>
              </View>
              <View style={styles.orderCell}>
                <Text style={styles.fieldLabel}>Status</Text>
                <Badge text={cap(order.status.replace(/_/g, ' '))} tone={statusTone(order.status)} />
              </View>
              <View style={styles.orderCell}>
                <Text style={styles.fieldLabel}>Payment</Text>
                <Badge text={cap(order.payment_status || 'pending')} tone={paymentTone(order.payment_status)} />
              </View>
            </View>

            {order.items.length > 0 && (
              <View style={{ marginTop: spacing.md }}>
                <Text style={styles.itemsTitle}>Order Items</Text>
                <View style={styles.itemsBox}>
                  {order.items.map((item, i) => (
                    <View key={item.id} style={[styles.itemRow, i > 0 && styles.itemRowBorder]}>
                      <Text style={styles.orderValue} numberOfLines={1}>{item.product_name}</Text>
                      <View style={styles.itemMeta}>
                        <Text style={styles.cardMuted}>Qty: {item.quantity}</Text>
                        <Text style={styles.cardMuted}>{formatNaira(item.total_price ?? item.unit_price * item.quantity)}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            )}

            <View style={styles.sheetActions}>
              <View style={{ flex: 1 }}>
                <Button title="Close" variant="outline" onPress={onClose} />
              </View>
              {type === 'active' && onTrack && (
                <View style={{ flex: 1 }}>
                  <Button title="Track Shipment" onPress={() => { onTrack(order); onClose(); }} />
                </View>
              )}
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  orderCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  orderTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  orderGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  orderCell: { width: '45%', flexGrow: 1, minWidth: 120 },
  orderNumber: { ...typography.bodyStrong, color: colors.text },
  orderValue: { ...typography.body, fontSize: 14, color: colors.text },
  orderTotal: { ...typography.bodyStrong, color: colors.primary },
  fieldLabel: { ...typography.micro, color: colors.textMuted, marginBottom: 2 },
  orderActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  orderBtnOutline: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    alignItems: 'center',
    paddingVertical: 8,
  },
  orderBtnOutlineText: { ...typography.captionStrong, color: colors.text },
  orderBtnPrimary: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    alignItems: 'center',
    paddingVertical: 8,
  },
  orderBtnPrimaryText: { ...typography.captionStrong, color: colors.textOnPrimary },
  badge: { borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  badgeText: { ...typography.micro, fontWeight: '600' },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: spacing.lg,
    maxHeight: '85%',
  },
  sheetHandle: {
    width: 48,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  sheetHeadRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  sheetTitle: { ...typography.h3, color: colors.text },
  sheetSub: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  sheetClose: { fontSize: 26, color: colors.textMuted, paddingHorizontal: 4 },
  sheetActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: spacing.md },
  itemsTitle: { ...typography.bodyStrong, color: colors.text, marginBottom: spacing.xs },
  itemsBox: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden' },
  itemRow: { padding: spacing.sm, backgroundColor: colors.surface },
  itemRowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  itemMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  cardMuted: { ...typography.caption, color: colors.textMuted },
});

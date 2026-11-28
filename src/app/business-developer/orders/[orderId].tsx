import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import {
  FULFILMENT_OPEN,
  bizdevAddOrderNote,
  bizdevAdvanceFulfilment,
  bizdevFlagOrderIssue,
  bizdevUpdateOrderLogistics,
  isPaid,
  useBizDevOrder,
  useBizDevOrderHistory,
} from '@/features/bizdev/queries';
import { ORDER_STATUS_FLOW } from '@/features/vendor/queries';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/bizdev/OrderDetail.tsx — summary, logistics editor,
// fulfilment advance (paid orders only), internal notes, issue escalation,
// status history. All mutations go through the bizdev_* RPCs.
export default function BizDevOrderDetailScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { show } = useToast();
  const orderQuery = useBizDevOrder(user?.id, orderId);
  const historyQuery = useBizDevOrderHistory(orderId);

  const [carrier, setCarrier] = useState<string | null>(null);
  const [tracking, setTracking] = useState<string | null>(null);
  const [method, setMethod] = useState<string | null>(null);
  const [eta, setEta] = useState<string | null>(null);
  const [instructions, setInstructions] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');

  const order = orderQuery.data;
  const history = useMemo(() => historyQuery.data ?? [], [historyQuery.data]);
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['bizdev-orders'] });

  const saveLogistics = useMutation({
    mutationFn: () =>
      bizdevUpdateOrderLogistics({
        orderId: orderId!,
        carrier,
        trackingNumber: tracking,
        shippingMethod: method,
        estimatedDeliveryDate: eta,
        deliveryInstructions: instructions,
      }),
    onSuccess: () => {
      invalidate();
      show('success', 'Logistics updated');
    },
    onError: (e: any) => show('error', e?.message || 'Could not update logistics'),
  });

  const advance = useMutation({
    mutationFn: (target: string) => bizdevAdvanceFulfilment(orderId!, target),
    onSuccess: (_d, target) => {
      invalidate();
      show('success', `Order moved to ${target}`);
    },
    onError: (e: any) => show('error', e?.message || 'Could not update fulfilment'),
  });

  const addNote = useMutation({
    mutationFn: () => bizdevAddOrderNote(orderId!, note.trim()),
    onSuccess: () => {
      invalidate();
      setNote('');
      show('success', 'Note added');
    },
    onError: (e: any) => show('error', e?.message || 'Could not add note'),
  });

  const flagIssue = useMutation({
    mutationFn: () => bizdevFlagOrderIssue(orderId!, reason.trim(), details.trim() || undefined),
    onSuccess: () => {
      setReason('');
      setDetails('');
      show('success', 'Issue escalated to admin');
    },
    onError: (e: any) => show('error', e?.message || 'Could not flag issue'),
  });

  if (orderQuery.isLoading) return <LoadingState label="Loading order…" />;
  if (!order) return <EmptyState title="Order not found" hint="This order may not be assigned to you." />;

  const next = ORDER_STATUS_FLOW[order.status];
  const canAdvance = isPaid(order.paymentStatus) && !!next && FULFILMENT_OPEN.includes(order.status);
  const address =
    typeof order.shippingAddress === 'string'
      ? order.shippingAddress
      : order.shippingAddress
        ? JSON.stringify(order.shippingAddress)
        : '—';

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: order.orderNumber }} />
      <Text style={styles.title}>Order Details</Text>
      <Text style={styles.subtitle}>{order.orderNumber} · {order.vendorName}</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Summary</Text>
        <Detail label="Status" value={order.status.replace('_', ' ')} />
        <Detail label="Payment" value={order.paymentStatus || 'unpaid'} />
        <Detail label="Contractor" value={order.customerName} />
        <Detail label="Vendor" value={order.vendorName} />
        <Detail label="Items" value={String(order.totalItems)} />
        <Detail label="Order value" value={formatNaira(order.orderTotal)} />
        <Detail label="Created" value={formatDate(order.createdAt)} />
        <Detail label="Delivery address" value={address} />
        {order.isSettled ? <Detail label="Settlement" value="Settled" /> : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Items</Text>
        {order.items.map((item) => (
          <View key={item.id} style={styles.itemRow}>
            <Text style={styles.itemName} numberOfLines={2}>
              {item.productName} × {item.quantity}
            </Text>
            <Text style={styles.itemPrice}>{formatNaira(item.totalPrice)}</Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Logistics</Text>
        <Text style={styles.cardHint}>Carrier and tracking details shared with the contractor.</Text>
        <Field label="Carrier" value={carrier ?? order.carrier ?? ''} onChange={setCarrier} />
        <Field label="Tracking number" value={tracking ?? order.trackingNumber ?? ''} onChange={setTracking} />
        <Field label="Shipping method" value={method ?? order.shippingMethod ?? ''} onChange={setMethod} />
        <Field label="Estimated delivery" value={eta ?? order.estimatedDeliveryDate ?? ''} onChange={setEta} placeholder="e.g. 2025-02-01" />
        <Field label="Delivery instructions" value={instructions ?? order.deliveryInstructions ?? ''} onChange={setInstructions} />
        <Button title="Save logistics" size="sm" onPress={() => saveLogistics.mutate()} disabled={saveLogistics.isPending} />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Fulfilment</Text>
        <Text style={styles.cardHint}>Move a paid order along its fulfilment stages.</Text>
        {!isPaid(order.paymentStatus) ? (
          <Text style={styles.cardHint}>Order must be paid before fulfilment can advance.</Text>
        ) : canAdvance ? (
          <Button
            title={`Advance to ${next.replace('_', ' ')}`}
            size="sm"
            onPress={() => advance.mutate(next)}
            disabled={advance.isPending}
          />
        ) : (
          <Text style={styles.cardHint}>No further fulfilment steps available for this order.</Text>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Internal notes</Text>
        <Text style={styles.cardHint}>Visible to the vendor and admin teams only.</Text>
        {order.internalNotes ? <Text style={styles.noteBody}>{order.internalNotes}</Text> : null}
        <TextInput
          style={styles.textarea}
          placeholder="Add a note…"
          placeholderTextColor={colors.textFaint}
          value={note}
          onChangeText={setNote}
          multiline
        />
        <Button title="Add note" size="sm" variant="outline" onPress={() => addNote.mutate()} disabled={!note.trim() || addNote.isPending} />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Escalate an issue</Text>
        <Text style={styles.cardHint}>Creates a support ticket for the admin team.</Text>
        <Field label="Reason" value={reason} onChange={setReason} placeholder="e.g. Delayed dispatch" />
        <Field label="Details" value={details} onChange={setDetails} placeholder="Optional details" />
        <Button
          title="Flag issue"
          size="sm"
          variant="destructive"
          onPress={() => flagIssue.mutate()}
          disabled={!reason.trim() || flagIssue.isPending}
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Status history</Text>
        {history.length === 0 ? (
          <Text style={styles.cardHint}>No status changes recorded yet.</Text>
        ) : (
          history.map((h: any) => (
            <View key={h.id} style={styles.historyRow}>
              <StatusBadge status={h.status} />
              <View style={{ flex: 1, marginLeft: spacing.sm }}>
                {h.notes ? <Text style={styles.historyNote}>{h.notes}</Text> : null}
                <Text style={styles.meta}>{formatDate(h.changed_at || h.created_at)}</Text>
              </View>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (t: string) => void;
  placeholder?: string;
}) {
  return (
    <View style={{ marginBottom: spacing.sm }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.fieldInput}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textFaint}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  cardTitle: { ...typography.h3, color: colors.text },
  cardHint: { ...typography.caption, color: colors.textMuted, marginTop: 4, marginBottom: spacing.sm },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  detailLabel: { ...typography.caption, color: colors.textMuted },
  detailValue: { ...typography.body, color: colors.text, flex: 1, textAlign: 'right', marginLeft: spacing.md },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.xs },
  itemName: { ...typography.body, color: colors.text, flex: 1, marginRight: spacing.md },
  itemPrice: { ...typography.body, color: colors.text },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginBottom: 4 },
  fieldInput: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  textarea: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 70,
    marginBottom: spacing.sm,
    textAlignVertical: 'top',
  },
  noteBody: { ...typography.body, color: colors.textMuted, marginBottom: spacing.sm },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  historyNote: { ...typography.caption, color: colors.text },
  meta: { ...typography.micro, color: colors.textFaint, marginTop: 2 },
});

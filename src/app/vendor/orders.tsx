import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import {
  ORDER_STATUS_FLOW,
  ORDER_STATUS_LABELS,
  useVendorOrders,
  vendorUpdateOrderStatus,
  type VendorOrder,
} from '@/features/vendor/queries';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/vendor/Orders.tsx — metrics grid (processing / packed /
// shipped+in_transit / delivered), search by id/customer/PO, status tabs,
// and per-order actions: view details, advance status along
// ORDER_STATUS_FLOW, dispatch dialog for shipped/in_transit (tracking +
// carrier + ETA), cancel with confirm — all via vendor_update_order_status.

const TABS = ['all', 'pending', 'processing', 'packed', 'shipped', 'delivered', 'cancelled'];

export default function VendorOrdersScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { show } = useToast();
  const ordersQuery = useVendorOrders(user?.id);
  const [search, setSearch] = useState('');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [tab, setTab] = useState('all');
  const [selected, setSelected] = useState<VendorOrder | null>(null);
  const [dispatch, setDispatch] = useState<{ order: VendorOrder; status: string } | null>(null);
  const [trackingNumber, setTrackingNumber] = useState('');
  const [carrier, setCarrier] = useState('');
  const [eta, setEta] = useState('');

  const advance = useMutation({
    mutationFn: vendorUpdateOrderStatus,
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ['vendor-orders'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-orders'] });
      show('success', `Order status changed to ${vars.targetStatus}`);
      setDispatch(null);
    },
    onError: (e: any) => show('error', e?.message || 'Failed to update order status'),
  });

  const orders = useMemo(() => ordersQuery.data ?? [], [ordersQuery.data]);

  const metrics = useMemo(
    () => [
      { status: 'processing', count: orders.filter((o) => o.status === 'processing').length, icon: 'flash-outline' as const, tone: colors.warning },
      { status: 'packed', count: orders.filter((o) => o.status === 'packed').length, icon: 'cube-outline' as const, tone: colors.info },
      { status: 'shipped', count: orders.filter((o) => o.status === 'shipped' || o.status === 'in_transit').length, icon: 'car-outline' as const, tone: colors.primary },
      { status: 'delivered', count: orders.filter((o) => o.status === 'delivered').length, icon: 'checkmark-circle-outline' as const, tone: colors.success },
    ],
    [orders]
  );

  const filtered = useMemo(() => {
    let list = orders;
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (o) =>
          o.purchaseOrderId.toLowerCase().includes(q) ||
          o.clientName.toLowerCase().includes(q) ||
          o.id.toLowerCase().includes(q)
      );
    }
    if (tab !== 'all') list = list.filter((o) => o.status === tab);
    if (selectedDate) {
      list = list.filter((o) => new Date(o.created_at).toDateString() === selectedDate);
    }
    return list;
  }, [orders, search, tab, selectedDate]);

  const handleStatusChange = (order: VendorOrder, target: string) => {
    if (target === 'cancelled') {
      Alert.alert(
        'Cancel this order?',
        'This action cannot be undone.',
        [
          { text: 'Keep order', style: 'cancel' },
          {
            text: 'Cancel order',
            style: 'destructive',
            onPress: () => advance.mutate({ orderId: order.id, targetStatus: 'cancelled' }),
          },
        ]
      );
      return;
    }
    if (target === 'shipped' || target === 'in_transit') {
      setTrackingNumber('');
      setCarrier('');
      setEta('');
      setDispatch({ order, status: target });
      return;
    }
    advance.mutate({ orderId: order.id, targetStatus: target });
  };

  if (ordersQuery.isLoading) return <LoadingState label="Loading orders…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Orders Management' }} />
      <Text style={styles.title}>Orders Management</Text>
      <Text style={styles.subtitle}>Process and manage customer orders</Text>

      <View style={styles.metricRow}>
        {metrics.map((m) => (
          <Pressable
            key={m.status}
            style={[styles.metric, tab === m.status && { borderColor: m.tone }]}
            onPress={() => setTab(tab === m.status ? 'all' : m.status)}
          >
            <Ionicons name={m.icon} size={16} color={m.tone} />
            <Text style={styles.metricValue}>{m.count}</Text>
            <Text style={styles.metricLabel}>{m.status}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by order, customer or PO…"
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {/* Web parity: OrderFilters date picker — exact-day filter */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.dateRow}>
        <Pressable
          onPress={() => setSelectedDate(null)}
          style={[styles.dateChip, !selectedDate && styles.dateChipActive]}
        >
          <Text style={[styles.dateChipText, !selectedDate && styles.dateChipTextActive]}>All dates</Text>
        </Pressable>
        {Array.from({ length: 14 }, (_, i) => {
          const d = new Date();
          d.setDate(d.getDate() - i);
          const key = d.toDateString();
          const label = i === 0 ? 'Today' : i === 1 ? 'Yesterday' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
          return (
            <Pressable
              key={key}
              onPress={() => setSelectedDate(selectedDate === key ? null : key)}
              style={[styles.dateChip, selectedDate === key && styles.dateChipActive]}
            >
              <Text style={[styles.dateChipText, selectedDate === key && styles.dateChipTextActive]}>{label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs}>
        {TABS.map((t) => (
          <Pressable
            key={t}
            style={[styles.tab, tab === t && styles.tabActive]}
            onPress={() => setTab(t)}
          >
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
              {t === 'all' ? 'All' : t.replace('_', ' ')}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {filtered.length === 0 ? (
        <EmptyState title="No orders found" hint="Orders matching these filters will appear here." />
      ) : (
        filtered.map((o) => {
          const next = ORDER_STATUS_FLOW[o.status];
          return (
            <View key={o.id} style={styles.orderCard}>
              <Pressable onPress={() => setSelected(o)}>
                <View style={styles.orderTop}>
                  <Text style={styles.orderNumber} numberOfLines={1}>
                    {o.purchaseOrderId}
                  </Text>
                  <StatusBadge status={o.status} />
                </View>
                <Text style={styles.orderProduct} numberOfLines={1}>
                  {o.productName}
                </Text>
                <View style={styles.orderBottom}>
                  <Text style={styles.orderMeta} numberOfLines={1}>
                    {o.clientName} · {formatDate(o.created_at)}
                  </Text>
                  <Text style={styles.orderAmount}>{formatNaira(o.amount)}</Text>
                </View>
              </Pressable>
              {(next || o.status === 'pending' || o.status === 'processing') && (
                <View style={styles.actions}>
                  {next ? (
                    <Button
                      title={ORDER_STATUS_LABELS[next] || `Mark as ${next}`}
                      size="sm"
                      onPress={() => handleStatusChange(o, next)}
                      disabled={advance.isPending}
                    />
                  ) : null}
                  {o.status !== 'delivered' && o.status !== 'cancelled' ? (
                    <Button
                      title="Cancel"
                      size="sm"
                      variant="ghost"
                      onPress={() => handleStatusChange(o, 'cancelled')}
                      disabled={advance.isPending}
                    />
                  ) : null}
                </View>
              )}
            </View>
          );
        })
      )}

      {/* Web parity: OrderViewModal — read-only order detail sheet */}
      <Modal visible={!!selected} animationType="slide" transparent onRequestClose={() => setSelected(null)}>
        <View style={styles.sheetWrap}>
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>Order {selected?.purchaseOrderId}</Text>
              <Pressable onPress={() => setSelected(null)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>
            <ScrollView>
              {selected ? (
                <>
                  <DetailRow label="Customer" value={selected.clientName} />
                  <DetailRow label="Status" value={selected.status} />
                  <DetailRow label="Date" value={formatDate(selected.created_at)} />
                  <DetailRow label="Payment" value={selected.paymentMethod || '—'} />
                  <DetailRow label="Tracking" value={selected.trackingNumber || '—'} />
                  <DetailRow label="Address" value={selected.shippingAddress || '—'} />
                  {selected.deliveryInstructions ? (
                    <DetailRow label="Instructions" value={selected.deliveryInstructions} />
                  ) : null}
                  <Text style={styles.itemsTitle}>Items</Text>
                  {selected.items.map((item) => (
                    <View key={item.id} style={styles.itemRow}>
                      <Text style={styles.itemName} numberOfLines={2}>
                        {item.name} × {item.quantity}
                      </Text>
                      <Text style={styles.itemPrice}>{formatNaira(item.total_price)}</Text>
                    </View>
                  ))}
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Total</Text>
                    <Text style={styles.totalValue}>{formatNaira(selected.amount)}</Text>
                  </View>
                </>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Web parity: DispatchOrderDialog — tracking/carrier/ETA for shipped */}
      <Modal
        visible={!!dispatch}
        animationType="slide"
        transparent
        onRequestClose={() => setDispatch(null)}
      >
        <View style={styles.sheetWrap}>
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>Dispatch order</Text>
              <Pressable onPress={() => setDispatch(null)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>
            <Text style={styles.sheetHint}>
              Add delivery details for {dispatch?.order.purchaseOrderId}
            </Text>
            <FieldInput label="Tracking number" value={trackingNumber} onChangeText={setTrackingNumber} />
            <FieldInput label="Carrier" value={carrier} onChangeText={setCarrier} />
            <FieldInput
              label="Estimated delivery date"
              value={eta}
              onChangeText={setEta}
              placeholder="e.g. 2025-01-30"
            />
            <Button
              title={dispatch?.status === 'in_transit' ? 'Mark as In-Transit' : 'Mark as Shipped'}
              onPress={() =>
                dispatch &&
                advance.mutate({
                  orderId: dispatch.order.id,
                  targetStatus: dispatch.status,
                  trackingNumber: trackingNumber || undefined,
                  carrier: carrier || undefined,
                  estimatedDeliveryDate: eta || undefined,
                })
              }
              disabled={advance.isPending}
            />
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

function FieldInput({
  label,
  value,
  onChangeText,
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
}) {
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.fieldInput}
        value={value}
        onChangeText={onChangeText}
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
  metricRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  metric: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  metricValue: { ...typography.bodyStrong, color: colors.text },
  metricLabel: { ...typography.caption, color: colors.textMuted },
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
  tabs: { marginTop: spacing.md },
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
  tabText: { ...typography.caption, color: colors.textMuted, textTransform: 'capitalize' },
  tabTextActive: { color: colors.textOnPrimary },
  orderCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.sm,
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
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  sheetWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: spacing.md,
    maxHeight: '85%',
  },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sheetTitle: { ...typography.h3, color: colors.text, flex: 1 },
  sheetHint: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm, marginBottom: spacing.md },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  detailLabel: { ...typography.caption, color: colors.textMuted },
  detailValue: { ...typography.body, color: colors.text, flex: 1, textAlign: 'right', marginLeft: spacing.md },
  itemsTitle: { ...typography.bodyStrong, color: colors.text, marginTop: spacing.md, marginBottom: spacing.sm },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.xs },
  itemName: { ...typography.body, color: colors.textMuted, flex: 1, marginRight: spacing.md },
  itemPrice: { ...typography.body, color: colors.text },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: spacing.md,
    paddingTop: spacing.md,
  },
  totalLabel: { ...typography.bodyStrong, color: colors.text },
  totalValue: { ...typography.bodyStrong, color: colors.primary },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginBottom: 4 },
  fieldInput: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  dateRow: { marginBottom: spacing.sm },
  dateChip: {
    paddingVertical: 6,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    marginRight: spacing.xs,
  },
  dateChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  dateChipText: { ...typography.caption, color: colors.textMuted },
  dateChipTextActive: { color: colors.textOnPrimary, fontWeight: '600' },
});


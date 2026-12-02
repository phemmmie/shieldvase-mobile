import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { useAdminOrders, type AdminOrder } from '@/features/admin/queries';
import { EmptyState, LoadingState } from '@/components/States';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

const STATUS_TABS = ['all', 'pending', 'processing', 'shipped', 'delivered', 'cancelled'] as const;

// Web parity: app/(dashboard)/admin/orders — full order directory with
// search + status filter; rows drill into the shared order detail route.
// Row actions mirror web's OrderEditDialog / OrderNotifyDialog.
// `fixedStatuses` scopes the directory to a subset — used by the web-parity
// /admin/orders/active|completed|canceled pages (views/admin/orders/*).
export type AdminOrdersScreenProps = {
  fixedStatuses?: readonly string[];
  title?: string;
  subtitle?: string;
};

export default function AdminOrdersScreen({ fixedStatuses, title, subtitle }: AdminOrdersScreenProps = {}) {
  const ordersQuery = useAdminOrders();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<string>('all');
  const [actionOrder, setActionOrder] = useState<AdminOrder | null>(null);
  const [editOrder, setEditOrder] = useState<AdminOrder | null>(null);
  const [notifyOrder, setNotifyOrder] = useState<AdminOrder | null>(null);

  const scoped = useMemo(() => {
    const all = ordersQuery.data ?? [];
    return fixedStatuses ? all.filter((o) => fixedStatuses.includes(o.status)) : all;
  }, [ordersQuery.data, fixedStatuses]);
  const tabs = useMemo(
    () => (fixedStatuses ? (['all', ...fixedStatuses] as const) : STATUS_TABS),
    [fixedStatuses],
  );
  const orders = scoped;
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
      <Stack.Screen options={{ title: title ?? 'Admin · Orders' }} />
      <Text style={styles.title}>{title ?? 'Orders'}</Text>
      <Text style={styles.subtitle}>{subtitle ?? `${orders.length} orders across the platform`}</Text>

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
        {tabs.map((t) => (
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
        filtered.map((o) => (
          <OrderCard key={o.order_id} order={o} onActions={() => setActionOrder(o)} />
        ))
      )}

      {/* Action sheet */}
      <Modal visible={!!actionOrder} transparent animationType="fade" onRequestClose={() => setActionOrder(null)}>
        <Pressable style={styles.backdrop} onPress={() => setActionOrder(null)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{actionOrder?.purchase_order_id}</Text>
            <Pressable
              style={styles.sheetRow}
              onPress={() => {
                setEditOrder(actionOrder);
                setActionOrder(null);
              }}
            >
              <Ionicons name="create-outline" size={18} color={colors.primary} />
              <Text style={styles.sheetRowText}>Edit delivery details</Text>
            </Pressable>
            <Pressable
              style={styles.sheetRow}
              onPress={() => {
                setNotifyOrder(actionOrder);
                setActionOrder(null);
              }}
            >
              <Ionicons name="notifications-outline" size={18} color={colors.primary} />
              <Text style={styles.sheetRowText}>Notify buyer / vendor</Text>
            </Pressable>
            <Pressable
              style={styles.sheetRow}
              onPress={() => {
                router.push(`/order/${actionOrder!.order_id}`);
                setActionOrder(null);
              }}
            >
              <Ionicons name="eye-outline" size={18} color={colors.primary} />
              <Text style={styles.sheetRowText}>View order detail</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      <EditOrderSheet order={editOrder} onClose={() => setEditOrder(null)} />
      <NotifyOrderSheet order={notifyOrder} onClose={() => setNotifyOrder(null)} />
    </ScrollView>
  );
}

// Web parity: components/admin/OrderEditDialog.tsx — updates the order's
// tracking/carrier/delivery fields on the `orders` table.
function EditOrderSheet({ order, onClose }: { order: AdminOrder | null; onClose: () => void }) {
  return (
    <Modal visible={!!order} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheetCard}>
          {order && <EditOrderForm key={order.order_id} order={order} onClose={onClose} />}
        </View>
      </View>
    </Modal>
  );
}

function EditOrderForm({ order, onClose }: { order: AdminOrder; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { show } = useToast();
  const [form, setForm] = useState({
    tracking_number: order.tracking_number || '',
    carrier: order.carrier || '',
    estimated_delivery_date: order.estimated_delivery_date || '',
    delivery_instructions: order.delivery_instructions || '',
    notes: order.notes || '',
  });

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('orders')
        .update({
          tracking_number: form.tracking_number || null,
          carrier: form.carrier || null,
          estimated_delivery_date: form.estimated_delivery_date || null,
          delivery_instructions: form.delivery_instructions || null,
          notes: form.notes || null,
        })
        .eq('id', order.order_id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      onClose();
      show('success', 'Order updated');
    },
    onError: (e: any) => show('error', e?.message || 'Update failed'),
  });

  const field = (key: keyof typeof form, label: string, props?: object) => (
    <View key={key}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.input}
        value={form[key]}
        onChangeText={(t) => setForm((f) => ({ ...f, [key]: t }))}
        placeholderTextColor={colors.textFaint}
        {...props}
      />
    </View>
  );

  return (
    <>
      <Text style={styles.sheetTitle}>Edit order {order.purchase_order_id}</Text>
      <ScrollView style={{ maxHeight: 420 }}>
        {field('tracking_number', 'Tracking number', { placeholder: 'e.g. NG-123456' })}
        {field('carrier', 'Carrier', { placeholder: 'e.g. GIG Logistics' })}
        {field('estimated_delivery_date', 'Estimated delivery (YYYY-MM-DD)', {
          placeholder: '2024-01-31',
        })}
        {field('delivery_instructions', 'Delivery instructions', { multiline: true })}
        {field('notes', 'Internal notes', { multiline: true })}
      </ScrollView>
      <View style={styles.sheetActions}>
        <Button title="Cancel" variant="outline" size="sm" onPress={onClose} />
        <Button title="Save" size="sm" onPress={() => save.mutate()} disabled={save.isPending} />
      </View>
    </>
  );
}

// Web parity: components/admin/OrderNotifyDialog.tsx — inserts into
// `notifications` for the buyer (action_url /sme/orders) and/or the vendor
// (action_url /vendor/orders).
function NotifyOrderSheet({ order, onClose }: { order: AdminOrder | null; onClose: () => void }) {
  return (
    <Modal visible={!!order} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheetCard}>
          {order && <NotifyOrderForm key={order.order_id} order={order} onClose={onClose} />}
        </View>
      </View>
    </Modal>
  );
}

function NotifyOrderForm({ order, onClose }: { order: AdminOrder; onClose: () => void }) {
  const { show } = useToast();
  const [target, setTarget] = useState<'buyer' | 'vendor' | 'both'>('buyer');
  const [title, setTitle] = useState(`Order update: ${order.purchase_order_id}`);
  const [message, setMessage] = useState('');

  const send = useMutation({
    mutationFn: async () => {
      const rows: any[] = [];
      if ((target === 'buyer' || target === 'both') && order.sme_id)
        rows.push({
          user_id: order.sme_id,
          title,
          message,
          type: 'order_update',
          action_url: '/sme/orders',
        });
      if ((target === 'vendor' || target === 'both') && order.vendor_id)
        rows.push({
          user_id: order.vendor_id,
          title,
          message,
          type: 'order_update',
          action_url: '/vendor/orders',
        });
      if (!rows.length) throw new Error('No recipient for this notification');
      const { error } = await supabase.from('notifications').insert(rows);
      if (error) throw error;
    },
    onSuccess: () => {
      onClose();
      show('success', 'Notification sent');
    },
    onError: (e: any) => show('error', e?.message || 'Send failed'),
  });

  return (
    <>
      <Text style={styles.sheetTitle}>Notify — {order.purchase_order_id}</Text>
      <View style={styles.targetRow}>
        {(['buyer', 'vendor', 'both'] as const).map((t) => (
          <Pressable
            key={t}
            style={[styles.targetChip, target === t && styles.targetChipActive]}
            onPress={() => setTarget(t)}
          >
            <Text style={[styles.targetText, target === t && styles.targetTextActive]}>
              {t === 'buyer' ? 'Buyer' : t === 'vendor' ? 'Vendor' : 'Both'}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.fieldLabel}>Title</Text>
      <TextInput
        style={styles.input}
        value={title}
        onChangeText={setTitle}
        placeholderTextColor={colors.textFaint}
      />
      <Text style={styles.fieldLabel}>Message</Text>
      <TextInput
        style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
        value={message}
        onChangeText={setMessage}
        placeholder="Message to recipient…"
        placeholderTextColor={colors.textFaint}
        multiline
      />
      <View style={styles.sheetActions}>
        <Button title="Cancel" variant="outline" size="sm" onPress={onClose} />
        <Button
          title="Send"
          size="sm"
          onPress={() => send.mutate()}
          disabled={!title.trim() || !message.trim() || send.isPending}
        />
      </View>
    </>
  );
}

function OrderCard({ order, onActions }: { order: AdminOrder; onActions: () => void }) {
  return (
    <Pressable style={styles.card} onPress={() => router.push(`/order/${order.order_id}`)}>
      <View style={styles.cardTop}>
        <Text style={styles.orderNo}>{order.purchase_order_id}</Text>
        <View style={styles.cardTopRight}>
          <StatusBadge status={order.status} />
          <Pressable
            hitSlop={8}
            onPress={(e) => {
              e.stopPropagation();
              onActions();
            }}
          >
            <Ionicons name="ellipsis-vertical" size={16} color={colors.textMuted} />
          </Pressable>
        </View>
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
  cardTopRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: spacing.md,
  },
  sheetTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.sm },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  sheetRowText: { ...typography.body, color: colors.text },
  sheetCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: spacing.md,
    maxHeight: '85%',
  },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm, marginBottom: 4 },
  input: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  sheetActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  targetRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  targetChip: {
    flex: 1,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 6,
    alignItems: 'center',
  },
  targetChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  targetText: { ...typography.caption, color: colors.textMuted },
  targetTextActive: { color: colors.textOnPrimary },
});

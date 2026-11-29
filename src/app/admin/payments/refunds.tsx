import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/api/supabase';
import { useAdminRefunds } from '@/features/admin/queries';
import {
  AdminErrorBox,
  ChipRow,
  PaymentStatCard,
  RefundsList,
  REFUND_REASONS,
  SearchInput,
  SheetModal,
} from '@/features/admin/payments';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

type Tab = 'all' | 'pending' | 'approved' | 'rejected' | 'chargebacks';

interface OrderResult {
  id: string;
  order_number: string | null;
  purchase_order_id: string | null;
  customer_name: string | null;
  vendor_name: string | null;
  total_amount: number;
}

// Web parity: views/admin/payments/RefundsPage.tsx — stat cards, status tabs
// (incl. chargebacks), search + reason filters, and Record Refund modal.
export default function RefundsScreen() {
  const { data: refunds, isLoading, createRefundForOrder } = useAdminRefunds();
  const [tab, setTab] = useState<Tab>('all');
  const [search, setSearch] = useState('');
  const [reasonFilter, setReasonFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);

  const openCount = refunds?.filter((r: any) => r.status === 'pending').length || 0;
  const awaitingApprovalCount =
    refunds?.filter((r: any) => r.processed === false && r.status === 'pending').length || 0;
  const awaitingApprovalValue =
    refunds
      ?.filter((r: any) => r.status === 'pending')
      .reduce((sum: number, r: any) => sum + Number(r.amount || 0), 0) || 0;
  const highPriorityCount = refunds?.filter((r: any) => r.high_risk === true).length || 0;

  const statusCounts = useMemo(
    () => ({
      pending: refunds?.filter((r: any) => r.status === 'pending').length || 0,
      approved: refunds?.filter((r: any) => r.status === 'approved').length || 0,
      rejected: refunds?.filter((r: any) => r.status === 'rejected').length || 0,
      processing: refunds?.filter((r: any) => r.status === 'processing').length || 0,
    }),
    [refunds],
  );

  const shownCount = useMemo(() => {
    if (!refunds) return 0;
    const term = search.trim().toLowerCase();
    return refunds.filter((r: any) => {
      if (reasonFilter !== 'all' && r.reason !== reasonFilter) return false;
      if (term) {
        const haystack = [r.refund_id, r.orders?.order_number, r.customer_name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      return true;
    }).length;
  }, [refunds, search, reasonFilter]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Refunds & Chargebacks' }} />
      <View style={styles.headerRow}>
        <Text style={[styles.title, { flex: 1 }]}>Refunds &amp; Chargebacks</Text>
        <Button
          title="Record Refund"
          size="sm"
          fullWidth={false}
          icon={<Ionicons name="add" size={16} color={colors.textOnPrimary} />}
          onPress={() => setCreateOpen(true)}
        />
      </View>

      <View style={styles.statGrid}>
        <PaymentStatCard
          label="Open Requests"
          value={isLoading ? '...' : openCount}
          hint="Pending review"
        />
        <PaymentStatCard
          label="Awaiting Approval"
          value={isLoading ? '...' : awaitingApprovalCount}
          hint={`₦${awaitingApprovalValue.toLocaleString()} total value`}
        />
        <PaymentStatCard
          label="High Priority"
          value={isLoading ? '...' : highPriorityCount}
          hint="Requiring immediate attention"
          tone={colors.destructive}
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Refunds Management</Text>
        <View style={{ marginTop: spacing.sm }}>
          <ChipRow<Tab>
            value={tab}
            onChange={setTab}
            options={[
              { value: 'all', label: 'All' },
              { value: 'pending', label: 'Pending' },
              { value: 'approved', label: 'Approved' },
              { value: 'rejected', label: 'Rejected' },
              { value: 'chargebacks', label: 'Chargebacks' },
            ]}
          />
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search by refund ID, order ID or customer name..."
          />
          <ChipRow
            value={reasonFilter}
            onChange={setReasonFilter}
            options={[
              { value: 'all', label: 'All Reasons' },
              ...REFUND_REASONS.map((r) => ({ value: r as string, label: r })),
            ]}
          />
          <View style={styles.countsRow}>
            <CountDot color={colors.info} label={`Pending (${statusCounts.pending})`} />
            <CountDot color={colors.success} label={`Approved (${statusCounts.approved})`} />
            <CountDot color={colors.destructive} label={`Rejected (${statusCounts.rejected})`} />
            <CountDot color={colors.warning} label={`Processing (${statusCounts.processing})`} />
          </View>
          <Text style={styles.showing}>
            Showing <Text style={styles.showingStrong}>{shownCount}</Text> of{' '}
            <Text style={styles.showingStrong}>{refunds?.length || 0}</Text> refunds
          </Text>
          {tab === 'chargebacks' ? (
            <RefundsList type="chargeback" search={search} reason={reasonFilter} />
          ) : tab === 'all' ? (
            <RefundsList search={search} reason={reasonFilter} />
          ) : (
            <RefundsList status={tab} search={search} reason={reasonFilter} />
          )}
        </View>
      </View>

      {createOpen && (
        <RecordRefundModal
          visible
          onClose={() => setCreateOpen(false)}
          createRefundForOrder={createRefundForOrder}
        />
      )}
    </ScrollView>
  );
}

// Web parity: components/admin/payments/CreateRefundModal.tsx — find a paid
// order, then record amount + reason via the admin_create_refund RPC.
function RecordRefundModal({
  visible,
  onClose,
  createRefundForOrder,
}: {
  visible: boolean;
  onClose: () => void;
  createRefundForOrder: any;
}) {
  const { show } = useToast();
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<OrderResult[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<OrderResult | null>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [bankName, setBankName] = useState('');

  const runSearch = async () => {
    setSearching(true);
    try {
      let query = supabase
        .from('orders')
        .select('id, order_number, purchase_order_id, customer_name, vendor_name, total_amount')
        .eq('payment_status', 'paid')
        .order('created_at', { ascending: false })
        .limit(20);
      if (search.trim()) {
        query = query.or(
          `order_number.ilike.%${search}%,purchase_order_id.ilike.%${search}%,customer_name.ilike.%${search}%`,
        );
      }
      const { data, error } = await query;
      if (error) throw error;
      setResults(data || []);
    } finally {
      setSearching(false);
    }
  };

  const submit = async () => {
    if (!selectedOrder || !amount || !reason) return;
    try {
      await createRefundForOrder.mutateAsync({
        orderId: selectedOrder.id,
        amount: Number(amount),
        reason,
        description: description || undefined,
        bankAccount: bankAccount || undefined,
        bankName: bankName || undefined,
      });
      show('success', 'Refund recorded');
      onClose();
    } catch (e: any) {
      show('error', e?.message || 'Failed to record refund');
    }
  };

  return (
    <SheetModal visible={visible} onClose={onClose} title="Record Refund">
      <Text style={styles.muted}>
        Find the paid order this refund is for, then record the amount and reason.
      </Text>
      <AdminErrorBox error={createRefundForOrder.error} title="Could not record refund" />
      {!selectedOrder ? (
        <View style={{ marginTop: spacing.sm }}>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search by order number or customer name..."
              />
            </View>
            <Button
              title={searching ? 'Searching…' : 'Search'}
              variant="outline"
              size="sm"
              fullWidth={false}
              onPress={runSearch}
              disabled={searching}
            />
          </View>
          {searching ? (
            <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.md }} />
          ) : results.length > 0 ? (
            <View style={styles.resultsList}>
              {results.map((o) => (
                <Pressable
                  key={o.id}
                  style={styles.resultRow}
                  onPress={() => {
                    setSelectedOrder(o);
                    setAmount(String(o.total_amount ?? ''));
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.mono}>
                      {o.order_number || o.purchase_order_id || o.id.slice(0, 8)}
                    </Text>
                    <Text style={styles.muted} numberOfLines={1}>
                      {o.customer_name || 'Unknown customer'} · {o.vendor_name || 'Unknown vendor'}
                    </Text>
                  </View>
                  <Text style={styles.resultAmount}>{formatNaira(o.total_amount)}</Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Text style={styles.muted}>Search for a paid order to start a refund.</Text>
          )}
        </View>
      ) : (
        <View style={{ marginTop: spacing.sm }}>
          <View style={styles.selectedOrder}>
            <View style={{ flex: 1 }}>
              <Text style={styles.mono}>
                {selectedOrder.order_number || selectedOrder.purchase_order_id}
              </Text>
              <Text style={styles.muted}>
                {selectedOrder.customer_name} · {selectedOrder.vendor_name}
              </Text>
            </View>
            <Pressable onPress={() => setSelectedOrder(null)} hitSlop={8}>
              <Text style={styles.changeOrder}>Change order</Text>
            </Pressable>
          </View>

          <Text style={styles.fieldLabel}>Refund Amount</Text>
          <TextInput
            style={styles.input}
            value={amount}
            onChangeText={setAmount}
            keyboardType="numeric"
            placeholder="0.00"
            placeholderTextColor={colors.textFaint}
          />
          <Text style={[styles.fieldLabel, { marginTop: spacing.sm }]}>Reason</Text>
          <ChipRow
            value={reason}
            onChange={setReason}
            options={REFUND_REASONS.map((r) => ({ value: r as string, label: r }))}
          />
          <Text style={styles.fieldLabel}>Bank Account (optional)</Text>
          <TextInput
            style={styles.input}
            value={bankAccount}
            onChangeText={setBankAccount}
            placeholderTextColor={colors.textFaint}
          />
          <Text style={[styles.fieldLabel, { marginTop: spacing.sm }]}>Bank Name (optional)</Text>
          <TextInput
            style={styles.input}
            value={bankName}
            onChangeText={setBankName}
            placeholderTextColor={colors.textFaint}
          />
          <Text style={[styles.fieldLabel, { marginTop: spacing.sm }]}>Description (optional)</Text>
          <TextInput
            style={[styles.input, { height: 72, textAlignVertical: 'top', paddingTop: spacing.sm }]}
            value={description}
            onChangeText={setDescription}
            multiline
            placeholderTextColor={colors.textFaint}
          />
          <View style={styles.modalActions}>
            <Button title="Cancel" variant="outline" size="sm" fullWidth={false} onPress={onClose} />
            <Button
              title={createRefundForOrder.isPending ? 'Recording…' : 'Record Refund'}
              size="sm"
              fullWidth={false}
              disabled={!amount || !reason || createRefundForOrder.isPending}
              onPress={submit}
            />
          </View>
        </View>
      )}
    </SheetModal>
  );
}

function CountDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
      <Text style={styles.countDotText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.h2, color: colors.text },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  cardTitle: { ...typography.h3, color: colors.text },
  countsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginBottom: spacing.xs },
  countDotText: { ...typography.caption, color: colors.text },
  showing: { ...typography.caption, color: colors.textFaint, marginBottom: spacing.sm },
  showingStrong: { ...typography.captionStrong, color: colors.textMuted },
  muted: { ...typography.caption, color: colors.textMuted },
  resultsList: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    marginTop: spacing.sm,
    overflow: 'hidden',
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  resultAmount: { ...typography.captionStrong, color: colors.text },
  mono: { ...typography.caption, color: colors.text, fontVariant: ['tabular-nums'] },
  selectedOrder: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  changeOrder: { ...typography.caption, color: colors.primary, fontWeight: '600' },
  fieldLabel: { ...typography.caption, color: colors.textMuted },
  input: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    height: 42,
    marginTop: 4,
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.md },
});

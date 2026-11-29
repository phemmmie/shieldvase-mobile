import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { colors, radius, spacing, typography } from '@/theme';
import { formatNaira } from '@/utils/money';
import { formatDate } from '@/features/sme/components';
import { useAdminTransactions, useAdminRefunds, useAdminTransactionHistory } from './queries';
import { useToast } from '@/components/Toast';

// ─── Shared helpers ───

export const PURPLE = '#7C3AED';

// "Now" at module load — same pattern as NEW_CUTOFF in app/prices/index.tsx,
// keeps render pure (react-hooks/purity forbids Date.now() in render).
const NOW_AT_LOAD = Date.now();

/** Web parity: components/admin/payments/reconciliation/ReconciliationError —
 * turns Postgres/PostgREST errors into something an admin can act on. */
export function friendlyReconError(error: unknown): string {
  const e = error as any;
  if (!e) return 'Something went wrong.';
  const raw = [e.message, e.details, e.hint].filter(Boolean).join(' — ');

  if (/NOT_AUTHORIZED/i.test(raw)) return 'You do not have admin permission to perform this action.';
  if (/NO_ELIGIBLE_ORDERS/i.test(raw))
    return 'No unsettled paid orders were found for this vendor in the selected period.';
  if (/NO_ELIGIBLE_PARTICIPANTS|NO_PARTICIPANTS_SELECTED/i.test(raw))
    return 'No unsettled, completed deal participants were found for this vendor.';
  if (/INVALID_DEAL_TYPE/i.test(raw)) return 'Unknown deal type.';
  if (/ALREADY_PAID|ALREADY_SETTLED/i.test(raw))
    return 'This settlement has already been processed.';
  if (/FOR UPDATE is not allowed/i.test(raw))
    return 'Database function error while locking orders. Please contact support.';
  if (/permission denied/i.test(raw))
    return 'Permission denied. Your admin role may not have access to this data.';
  if (/could not find the function|schema cache/i.test(raw))
    return 'This feature is not available yet — the backend function is missing.';
  if (/Failed to fetch|NetworkError/i.test(raw))
    return 'Network error — check your connection and try again.';
  if (/JWT|not authenticated/i.test(raw)) return 'Your session expired. Please sign in again.';
  return raw || 'An unexpected error occurred.';
}

export function AdminErrorBox({
  error,
  title = 'Unable to load data',
  onRetry,
}: {
  error: unknown;
  title?: string;
  onRetry?: () => void;
}) {
  if (!error) return null;
  const code = (error as any)?.code;
  return (
    <View style={styles.errorBox}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Ionicons name="warning-outline" size={16} color={colors.destructive} />
        <Text style={styles.errorTitle}>{title}</Text>
      </View>
      <Text style={styles.errorText}>{friendlyReconError(error)}</Text>
      {code ? <Text style={styles.errorCode}>Error code: {code}</Text> : null}
      {onRetry ? (
        <Pressable style={styles.errorRetry} onPress={onRetry}>
          <Ionicons name="refresh" size={14} color={colors.text} />
          <Text style={styles.errorRetryText}>Try again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' });
}

export function PaymentStatCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: string;
}) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, tone ? { color: tone } : null]}>{value}</Text>
      {hint ? <Text style={styles.statHint}>{hint}</Text> : null}
    </View>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <View style={styles.searchField}>
      <Ionicons name="search" size={16} color={colors.textFaint} />
      <TextInput
        style={styles.searchInput}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textFaint}
        autoCapitalize="none"
      />
    </View>
  );
}

export function ChipRow<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
      {options.map((o) => (
        <Pressable
          key={o.value}
          style={[styles.chip, value === o.value && styles.chipActive]}
          onPress={() => onChange(o.value)}
        >
          <Text style={[styles.chipText, value === o.value && styles.chipTextActive]}>
            {o.label}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function RowLine({
  label,
  value,
  strong,
  valueColor,
}: {
  label: string;
  value: string;
  strong?: boolean;
  valueColor?: string;
}) {
  return (
    <View style={styles.rowLine}>
      <Text style={[styles.rowLineLabel, strong && styles.rowLineStrong]}>{label}</Text>
      <Text
        style={[
          styles.rowLineValue,
          strong && styles.rowLineStrong,
          valueColor ? { color: valueColor } : null,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

// Bottom-sheet modal shell — same pattern as admin/contact-submissions.
export function SheetModal({
  visible,
  onClose,
  title,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1 }}>{typeof title === 'string' ? (
              <Text style={styles.sheetTitle}>{title}</Text>
            ) : title}</View>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </Pressable>
          </View>
          <ScrollView style={styles.sheetBody} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function toCsvCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Write rows to a CSV file in cache and open the share sheet — mirrors
 * sme/reports.tsx export. */
export async function exportCsvFile(
  rows: Record<string, unknown>[],
  filename: string,
  dialogTitle: string,
): Promise<void> {
  if (!rows.length) throw new Error('Nothing to export');
  const header = Object.keys(rows[0]).map(toCsvCell).join(',');
  const lines = rows.map((r) => Object.values(r).map(toCsvCell).join(','));
  const file = new File(Paths.cache, `${filename}-${Date.now()}.csv`);
  if (file.exists) file.delete();
  file.write([header, ...lines].join('\n'));
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle });
  }
}

// ─── Badges & labels ───

export function StatusPill({ label, color }: { label: string; color: string }) {
  return (
    <View style={[styles.pill, { backgroundColor: color + '1F' }]}>
      <Text style={[styles.pillText, { color }]}>{label}</Text>
    </View>
  );
}

const TX_STATUS: Record<string, { label: string; color: string }> = {
  completed: { label: 'Completed', color: colors.success },
  pending: { label: 'Pending', color: colors.warning },
  failed: { label: 'Failed', color: colors.destructive },
  flagged: { label: 'Flagged', color: PURPLE },
};

export function TxStatusBadge({ status }: { status: string }) {
  const s = TX_STATUS[status];
  if (!s) return null;
  return <StatusPill label={s.label} color={s.color} />;
}

const REFUND_STATUS: Record<string, { label: string; color: string }> = {
  pending: { label: 'Pending Review', color: colors.info },
  approved: { label: 'Approved', color: colors.success },
  rejected: { label: 'Rejected', color: colors.destructive },
  processing: { label: 'Processing', color: colors.warning },
  chargeback: { label: 'Chargeback', color: PURPLE },
};

export function RefundStatusBadge({ status, type }: { status: string; type?: string }) {
  const key = type === 'chargeback' ? 'chargeback' : status;
  const s = REFUND_STATUS[key];
  if (!s) return null;
  return <StatusPill label={s.label} color={s.color} />;
}

const HISTORY_TYPE: Record<string, { label: string; color: string }> = {
  payment: { label: 'Payment', color: colors.success },
  refund: { label: 'Refund', color: colors.destructive },
  payout: { label: 'Payout', color: colors.info },
};

export function HistoryTypeBadge({ type }: { type: string }) {
  const s = HISTORY_TYPE[type] || { label: type.charAt(0).toUpperCase() + type.slice(1), color: colors.textMuted };
  return <StatusPill label={s.label} color={s.color} />;
}

export function paymentMethodLabel(method?: string | null, cardLast4?: string | null): string {
  switch (method) {
    case 'card':
      return `Card${cardLast4 ? ` •••• ${cardLast4}` : ''}`;
    case 'bank':
      return 'Bank Transfer';
    case 'mobile':
      return 'Mobile Money';
    case 'crypto':
      return 'Cryptocurrency';
    default:
      return method || '—';
  }
}

// ─── Vendor revenue breakdown ───

export function VendorRevenueBreakdown({ orderItems }: { orderItems: any[] }) {
  const vendorRevenueMap = new Map<
    string,
    { vendorId: string; vendorName: string; itemCount: number; totalRevenue: number }
  >();
  orderItems?.forEach((item: any) => {
    const vendorId = item.vendor_products?.vendor_id;
    const vendorName =
      item.vendor_products?.vendor_profiles?.business_name || 'Unknown Vendor';
    const itemRevenue = Number(item.total_price || 0);
    if (vendorId) {
      const existing = vendorRevenueMap.get(vendorId);
      if (existing) {
        existing.itemCount += item.quantity;
        existing.totalRevenue += itemRevenue;
      } else {
        vendorRevenueMap.set(vendorId, {
          vendorId,
          vendorName,
          itemCount: item.quantity,
          totalRevenue: itemRevenue,
        });
      }
    }
  });
  const vendors = Array.from(vendorRevenueMap.values());
  if (!vendors.length) {
    return <Text style={styles.muted}>No vendor data available</Text>;
  }
  const total = vendors.reduce((s, v) => s + v.totalRevenue, 0);
  return (
    <View>
      <View style={styles.vrbHeader}>
        <Ionicons name="business-outline" size={16} color={colors.text} />
        <Text style={styles.vrbTitle}>Vendor Revenue Breakdown</Text>
      </View>
      {vendors.map((v) => (
        <View key={v.vendorId} style={styles.vrbRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.vrbName}>{v.vendorName}</Text>
            <Text style={styles.muted}>
              {v.itemCount} item{v.itemCount !== 1 ? 's' : ''}
            </Text>
          </View>
          <Text style={styles.vrbAmount}>{formatNaira(v.totalRevenue)}</Text>
        </View>
      ))}
      <View style={styles.vrbTotal}>
        <Text style={styles.vrbTotalLabel}>Total Order Value:</Text>
        <Text style={styles.vrbTotalValue}>{formatNaira(total)}</Text>
      </View>
    </View>
  );
}

// ─── Processing list (PaymentProcessingTable parity) ───

export function ProcessingList({
  search = '',
  status = 'all',
  method = 'all',
}: {
  search?: string;
  status?: string;
  method?: string;
}) {
  const { data: transactions, isLoading, error, refetch, updateTransaction, flagTransaction } =
    useAdminTransactions();
  const { show } = useToast();
  const [selected, setSelected] = useState<any>(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (transactions || []).filter((t: any) => {
      if (status !== 'all' && t.status !== status) return false;
      if (method !== 'all' && t.payment_method !== method) return false;
      if (term) {
        const haystack = [t.transaction_id, t.orders?.order_number, t.payment_method]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      return true;
    });
  }, [transactions, search, status, method]);

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (error) {
    return (
      <AdminErrorBox error={error} title="Unable to load transactions" onRetry={() => refetch()} />
    );
  }
  if (!transactions?.length) {
    return <Text style={styles.empty}>No transactions found</Text>;
  }
  if (!filtered.length) {
    return <Text style={styles.empty}>No transactions match these filters</Text>;
  }

  const act = (fn: () => Promise<unknown> | unknown, ok: string, err: string) => {
    Promise.resolve(fn())
      .then(() => show('success', ok))
      .catch((e: any) => show('error', e?.message || err));
  };

  return (
    <View>
      {filtered.map((t: any) => {
        const risk = t.risk_score || 0;
        const riskColor = risk < 30 ? colors.success : risk < 70 ? colors.warning : colors.destructive;
        return (
          <View key={t.id} style={[styles.card, t.flagged && styles.cardFlagged]}>
            <View style={styles.cardTop}>
              <Text style={styles.mono} numberOfLines={1}>{t.transaction_id}</Text>
              <TxStatusBadge status={t.status} />
            </View>
            <Text style={styles.meta}>
              {formatDateTime(t.date)} · Order {t.orders?.order_number || 'N/A'}
            </Text>
            <Text style={styles.meta} numberOfLines={1}>
              {t.orders?.customer_name || 'N/A'} · {paymentMethodLabel(t.payment_method, t.card_last4)}
            </Text>
            <View style={styles.cardBottom}>
              <Text style={styles.amount}>₦{Number(t.amount).toFixed(2)}</Text>
              <View style={styles.riskWrap}>
                <View style={[styles.riskBar, { backgroundColor: riskColor }]} />
                <Text style={[styles.riskText, { color: riskColor }]}>{risk}</Text>
              </View>
            </View>
            <View style={styles.actions}>
              {t.status === 'pending' && (
                <ActionButton
                  label="Complete"
                  icon="checkmark-circle-outline"
                  color={colors.success}
                  onPress={() =>
                    act(
                      () => updateTransaction.mutateAsync({ id: t.id, status: 'completed' }),
                      'Transaction updated',
                      'Failed to update transaction',
                    )
                  }
                />
              )}
              {(t.status === 'pending' || t.status === 'flagged') && (
                <ActionButton
                  label="Fail"
                  icon="pause-circle-outline"
                  color={colors.warning}
                  onPress={() =>
                    act(
                      () => updateTransaction.mutateAsync({ id: t.id, status: 'failed' }),
                      'Transaction updated',
                      'Failed to update transaction',
                    )
                  }
                />
              )}
              {!t.flagged && (
                <ActionButton
                  label="Flag"
                  icon="flag-outline"
                  color={PURPLE}
                  onPress={() =>
                    act(
                      () => flagTransaction.mutateAsync(t.id),
                      'Transaction flagged for review',
                      'Failed to flag transaction',
                    )
                  }
                />
              )}
              <ActionButton
                label="View"
                icon="eye-outline"
                color={colors.textMuted}
                onPress={() => setSelected(t)}
              />
            </View>
          </View>
        );
      })}

      <SheetModal visible={!!selected} onClose={() => setSelected(null)} title="Transaction Details & Vendor Revenue">
        {selected && (
          <View>
            <Detail label="Transaction ID" value={selected.transaction_id} mono />
            <Detail label="Order Number" value={selected.orders?.purchase_order_id || 'N/A'} mono />
            <Detail label="Customer" value={selected.orders?.customer_name || 'N/A'} />
            <Detail label="Total Amount" value={`₦${Number(selected.amount).toFixed(2)}`} />
            <Detail label="Date" value={formatDateTime(selected.date)} />
            <View style={styles.detailRow}>
              <Text style={styles.fieldLabel}>Status</Text>
              <TxStatusBadge status={selected.status} />
            </View>
            <View style={{ marginTop: spacing.md }}>
              <VendorRevenueBreakdown orderItems={selected.orders?.order_items || []} />
            </View>
          </View>
        )}
      </SheetModal>
    </View>
  );
}

// ─── Refunds list (RefundsTable parity) ───

export const REFUND_REASONS = ['Damaged Item', 'Wrong Item', 'Late Delivery', 'Unsatisfied', 'Other'] as const;

export function RefundsList({
  status,
  type,
  search = '',
  reason = 'all',
}: {
  status?: string;
  type?: string;
  search?: string;
  reason?: string;
}) {
  const {
    data: refunds,
    isLoading,
    error,
    refetch,
    approveRefund,
    rejectRefund,
    markRefundProcessed,
    updateRefund,
  } = useAdminRefunds();
  const { show } = useToast();
  const [selected, setSelected] = useState<any>(null);
  const [processing, setProcessing] = useState<any>(null);
  const [reference, setReference] = useState('');

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (refunds || []).filter((r: any) => {
      if (status && r.status !== status) return false;
      if (type === 'chargeback' && r.type !== 'chargeback') return false;
      if (reason !== 'all' && r.reason !== reason) return false;
      if (term) {
        const haystack = [r.refund_id, r.orders?.order_number, r.customer_name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      return true;
    });
  }, [refunds, status, type, reason, search]);

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (error) {
    return <AdminErrorBox error={error} title="Unable to load refunds" onRetry={() => refetch()} />;
  }
  if (!refunds?.length) return <Text style={styles.empty}>No refunds found</Text>;
  if (!filtered.length) return <Text style={styles.empty}>No refunds match these filters</Text>;

  const run = (fn: Promise<unknown>, ok: string, err: string) =>
    fn.then(() => show('success', ok)).catch((e: any) => show('error', e?.message || err));

  return (
    <View>
      {filtered.map((r: any) => {
        const daysAgo = Math.floor((NOW_AT_LOAD - new Date(r.date).getTime()) / 86400000);
        return (
          <Pressable key={r.id} style={[styles.card, r.high_risk && styles.cardWarn]} onPress={() => setSelected(r)}>
            <View style={styles.cardTop}>
              <Text style={styles.mono} numberOfLines={1}>{r.refund_id}</Text>
              <RefundStatusBadge status={r.status} type={r.type} />
            </View>
            <Text style={styles.meta}>
              {formatDate(r.date)} · {daysAgo} days ago · Order {r.orders?.order_number || 'N/A'}
            </Text>
            <Text style={styles.meta} numberOfLines={1}>
              {r.customer_name}
              {r.customer_email ? ` · ${r.customer_email}` : ''}
            </Text>
            <View style={styles.cardBottom}>
              <Text style={styles.amount}>₦{Number(r.amount).toFixed(2)}</Text>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.meta}>{r.reason}</Text>
                {r.type === 'chargeback' && <Text style={styles.chargeback}>Bank Initiated</Text>}
              </View>
            </View>
          </Pressable>
        );
      })}

      <SheetModal
        visible={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `Refund Details - ${selected.refund_id}` : 'Refund Details'}
      >
        {selected && (
          <View>
            <Detail label="Customer" value={selected.customer_name || 'N/A'} />
            <Detail label="Order ID" value={selected.orders?.order_number || 'N/A'} />
            <Detail label="Date Requested" value={formatDate(selected.date)} />
            <Detail label="Amount" value={`₦${Number(selected.amount).toFixed(2)}`} />
            <Detail label="Reason" value={selected.reason || '—'} />
            {selected.description ? (
              <Detail label="Description" value={selected.description} />
            ) : null}
            <Detail label="Bank Account" value={selected.bank_account || '—'} />
            <Detail label="Bank Name" value={selected.bank_name || '—'} />
            <View style={{ marginTop: spacing.md }}>
              <VendorRevenueBreakdown orderItems={selected.orders?.order_items || []} />
            </View>
            <View style={styles.modalActions}>
              {selected.status === 'pending' && (
                <>
                  <ActionButton
                    label="Reject"
                    icon="close-circle-outline"
                    color={colors.destructive}
                    onPress={() =>
                      run(rejectRefund.mutateAsync(selected.id), 'Refund rejected', 'Failed to reject refund')
                    }
                  />
                  <ActionButton
                    label="Approve"
                    icon="checkmark-circle-outline"
                    color={colors.success}
                    onPress={() =>
                      run(approveRefund.mutateAsync(selected.id), 'Refund approved', 'Failed to approve refund')
                    }
                  />
                </>
              )}
              {selected.status === 'approved' && !selected.processed && (
                <ActionButton
                  label="Process refund"
                  icon="arrow-forward-circle-outline"
                  color={colors.primary}
                  onPress={() => {
                    setProcessing(selected);
                    setReference('');
                  }}
                />
              )}
              {selected.type !== 'chargeback' && (
                <ActionButton
                  label="Mark as chargeback"
                  icon="shield-outline"
                  color={PURPLE}
                  onPress={() =>
                    run(
                      updateRefund.mutateAsync({ id: selected.id, type: 'chargeback' }),
                      'Marked as chargeback',
                      'Failed to update refund',
                    )
                  }
                />
              )}
            </View>
            {selected.processed ? (
              <Text style={styles.muted}>
                Processed {selected.processed_at ? formatDateTime(selected.processed_at) : ''}
                {selected.payment_reference ? ` · Ref: ${selected.payment_reference}` : ''}
              </Text>
            ) : null}
          </View>
        )}
      </SheetModal>

      <SheetModal
        visible={!!processing}
        onClose={() => setProcessing(null)}
        title={processing ? `Process Refund ${processing.refund_id}` : 'Process Refund'}
      >
        <Text style={styles.muted}>
          Confirm once you’ve completed the actual transfer to the customer (bank transfer or
          payment gateway dashboard) — this only records that it’s been done.
        </Text>
        <Text style={[styles.fieldLabel, { marginTop: spacing.md }]}>Payment reference (optional)</Text>
        <TextInput
          style={styles.input}
          value={reference}
          onChangeText={setReference}
          placeholder="e.g. bank transfer ref"
          placeholderTextColor={colors.textFaint}
        />
        <View style={styles.modalActions}>
          <ActionButton label="Cancel" color={colors.textMuted} onPress={() => setProcessing(null)} />
          <ActionButton
            label={markRefundProcessed.isPending ? 'Saving…' : 'Confirm Processed'}
            icon="checkmark-circle-outline"
            color={colors.primary}
            onPress={() =>
              run(
                markRefundProcessed
                  .mutateAsync({ id: processing.id, reference: reference || undefined })
                  .then(() => setProcessing(null)),
                'Refund marked as processed',
                'Failed to mark refund processed',
              )
            }
          />
        </View>
      </SheetModal>
    </View>
  );
}

// ─── Transaction history list (TransactionHistoryTable parity) ───

export function HistoryList({
  search = '',
  dateRangeDays,
  type = 'all',
  method = 'all',
  vendor = 'all',
}: {
  search?: string;
  dateRangeDays?: number | null;
  type?: string;
  method?: string;
  vendor?: string;
}) {
  const { data: transactionHistory, isLoading, error, refetch } = useAdminTransactionHistory();
  const { show } = useToast();
  const [selected, setSelected] = useState<any>(null);

  const filtered = useMemo(() => {
    const cutoff = dateRangeDays ? NOW_AT_LOAD - dateRangeDays * 86400000 : null;
    const term = search.trim().toLowerCase();
    return (transactionHistory || []).filter((t: any) => {
      if (type !== 'all' && t.type !== type) return false;
      if (method !== 'all' && t.payment_method !== method) return false;
      if (vendor !== 'all' && t.vendor_id !== vendor) return false;
      if (cutoff && new Date(t.date).getTime() < cutoff) return false;
      if (term) {
        const haystack = [t.transaction_id, t.orders?.order_number, t.vendor_profiles?.business_name, t.vendor]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      return true;
    });
  }, [transactionHistory, type, method, vendor, dateRangeDays, search]);

  const downloadRecord = async (t: any) => {
    try {
      await exportCsvFile(
        [
          {
            transaction_id: t.transaction_id,
            date: new Date(t.date).toISOString(),
            type: t.type,
            order_number: t.orders?.order_number || '',
            purchase_order_id: t.orders?.purchase_order_id || '',
            vendor: t.vendor_profiles?.business_name || t.vendor || '',
            payment_method: t.payment_method || '',
            card_last4: t.card_last4 || '',
            amount: t.type === 'refund' ? -Number(t.amount) : Number(t.amount),
          },
        ],
        `transaction_${t.transaction_id}`,
        'Download transaction record',
      );
      show('success', 'Transaction record downloaded');
    } catch (e: any) {
      show('error', e?.message || 'Export failed');
    }
  };

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (error) {
    return (
      <AdminErrorBox
        error={error}
        title="Unable to load transaction history"
        onRetry={() => refetch()}
      />
    );
  }
  if (!transactionHistory?.length) return <Text style={styles.empty}>No transaction history found</Text>;
  if (!filtered.length) return <Text style={styles.empty}>No transaction history matches these filters</Text>;

  return (
    <View>
      {filtered.map((t: any) => (
        <Pressable key={t.id} style={styles.card} onPress={() => setSelected(t)}>
          <View style={styles.cardTop}>
            <Text style={styles.mono} numberOfLines={1}>{t.transaction_id}</Text>
            <HistoryTypeBadge type={t.type} />
          </View>
          <Text style={styles.meta}>
            {formatDateTime(t.date)} · Order {t.orders?.order_number || '-'}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {t.vendor_profiles?.business_name || t.vendor || '-'}
            {t.vendor_profiles?.business_name && t.vendor ? ` · ${t.vendor}` : ''}
            {' · '}
            {paymentMethodLabel(t.payment_method, t.card_last4)}
          </Text>
          <View style={styles.cardBottom}>
            <Text
              style={[
                styles.amount,
                t.type === 'payment' && { color: colors.success },
                t.type === 'refund' && { color: colors.destructive },
              ]}
            >
              {t.type === 'refund' ? '-' : ''}₦{Number(t.amount).toFixed(2)}
            </Text>
            <View style={styles.actions}>
              <ActionButton
                label="CSV"
                icon="download-outline"
                color={colors.textMuted}
                onPress={() => downloadRecord(t)}
              />
              <ActionButton
                label="Copy ID"
                icon="copy-outline"
                color={colors.textMuted}
                onPress={() =>
                  Clipboard.setStringAsync(t.transaction_id).then(() =>
                    show('success', 'Transaction ID copied'),
                  )
                }
              />
            </View>
          </View>
        </Pressable>
      ))}

      <SheetModal visible={!!selected} onClose={() => setSelected(null)} title="Transaction Details & Vendor Revenue">
        {selected && (
          <View>
            <Detail label="Transaction ID" value={selected.transaction_id} mono />
            <Detail label="Order Number" value={selected.orders?.purchase_order_id || 'N/A'} mono />
            <View style={styles.detailRow}>
              <Text style={styles.fieldLabel}>Type</Text>
              <HistoryTypeBadge type={selected.type} />
            </View>
            <Detail label="Total Amount" value={`₦${Number(selected.amount).toFixed(2)}`} />
            <Detail label="Date" value={formatDateTime(selected.date)} />
            <Detail label="Payment Method" value={selected.payment_method || 'N/A'} />
            {selected.type === 'payment' && (
              <View style={{ marginTop: spacing.md }}>
                <VendorRevenueBreakdown orderItems={selected.orders?.order_items || []} />
              </View>
            )}
          </View>
        )}
      </SheetModal>
    </View>
  );
}

// ─── Small building blocks ───

export function ActionButton({
  label,
  icon,
  color,
  onPress,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.actionBtn} onPress={onPress} hitSlop={4}>
      {icon ? <Ionicons name={icon} size={14} color={color} /> : null}
      <Text style={[styles.actionText, { color }]}>{label}</Text>
    </Pressable>
  );
}

export function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={[styles.detailValue, mono && styles.mono]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  errorBox: {
    backgroundColor: colors.destructiveSoft,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.destructive + '44',
    padding: spacing.md,
    marginVertical: spacing.sm,
    gap: spacing.xs,
  },
  errorTitle: { ...typography.captionStrong, color: colors.destructive },
  errorText: { ...typography.caption, color: colors.text },
  errorCode: { ...typography.micro, color: colors.textMuted },
  errorRetry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    marginTop: spacing.xs,
  },
  errorRetryText: { ...typography.caption, color: colors.text },
  statCard: {
    flexGrow: 1,
    flexBasis: '45%',
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  statLabel: { ...typography.micro, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.4 },
  statValue: { ...typography.h3, color: colors.text, marginTop: 2 },
  statHint: { ...typography.micro, color: colors.textFaint, marginTop: 2 },
  searchField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
    paddingHorizontal: spacing.md,
    height: 42,
    marginBottom: spacing.sm,
  },
  searchInput: { flex: 1, ...typography.body, color: colors.text, height: '100%' },
  chips: { marginBottom: spacing.sm },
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
  chipText: { ...typography.caption, color: colors.textMuted },
  chipTextActive: { color: colors.textOnPrimary },
  rowLine: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3, gap: spacing.sm },
  rowLineLabel: { ...typography.caption, color: colors.textMuted },
  rowLineValue: { ...typography.caption, color: colors.text },
  rowLineStrong: { ...typography.bodyStrong, color: colors.text },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: spacing.md,
    maxHeight: '88%',
  },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  sheetTitle: { ...typography.h3, color: colors.text },
  sheetBody: { flexGrow: 0 },
  pill: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  pillText: { ...typography.micro, fontWeight: '600' },
  vrbHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  vrbTitle: { ...typography.bodyStrong, color: colors.text },
  vrbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    padding: spacing.sm,
    marginBottom: spacing.xs,
    gap: spacing.sm,
  },
  vrbName: { ...typography.captionStrong, color: colors.text },
  vrbAmount: { ...typography.captionStrong, color: colors.text },
  vrbTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
  },
  vrbTotalLabel: { ...typography.captionStrong, color: colors.text },
  vrbTotalValue: { ...typography.captionStrong, color: colors.primary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardFlagged: { backgroundColor: '#FDF2F8', borderColor: PURPLE + '44' },
  cardWarn: { backgroundColor: colors.warningSoft, borderColor: colors.warning + '55' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: spacing.xs, gap: spacing.sm },
  mono: { ...typography.caption, color: colors.text, fontVariant: ['tabular-nums'], flex: 1 },
  meta: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  amount: { ...typography.bodyStrong, color: colors.text },
  riskWrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  riskBar: { width: 32, height: 6, borderRadius: 3 },
  riskText: { ...typography.caption },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    backgroundColor: colors.surfaceRaised,
  },
  actionText: { ...typography.caption, fontWeight: '600' },
  center: { alignItems: 'center', paddingVertical: spacing['3xl'] },
  empty: { ...typography.body, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing['3xl'] },
  muted: { ...typography.caption, color: colors.textMuted },
  chargeback: { ...typography.micro, color: colors.destructive, fontWeight: '600' },
  modalActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  fieldLabel: { ...typography.caption, color: colors.textMuted },
  detailValue: { ...typography.body, color: colors.text, marginTop: 2 },
  detailRow: { marginTop: spacing.sm },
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
});

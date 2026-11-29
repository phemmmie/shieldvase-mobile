import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAdminTransactionHistory } from '@/features/admin/queries';
import {
  ChipRow,
  exportCsvFile,
  HistoryList,
  PaymentStatCard,
  SearchInput,
} from '@/features/admin/payments';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { colors, spacing, typography } from '@/theme';

type PeriodKey = 'today' | '7days' | '30days' | '90days' | 'year' | 'all';
type DateRangeKey = '7days' | '30days' | '90days' | 'year' | 'all';

const LOADED_AT = Date.now();

const PERIOD_DAYS: Record<PeriodKey, number | null> = {
  today: 0,
  '7days': 7,
  '30days': 30,
  '90days': 90,
  year: 365,
  all: null,
};

const DATE_RANGE_DAYS: Record<DateRangeKey, number | null> = {
  '7days': 7,
  '30days': 30,
  '90days': 90,
  year: 365,
  all: null,
};

// Web parity: views/admin/payments/HistoryPage.tsx — Financial Records +
// Analytics (stat cards, period select, type/method/vendor filters, export).
export default function TransactionHistoryScreen() {
  const { data: transactionHistory, isLoading } = useAdminTransactionHistory();
  const { show } = useToast();
  const [period, setPeriod] = useState<PeriodKey>('30days');
  const [search, setSearch] = useState('');
  const [dateRange, setDateRange] = useState<DateRangeKey>('30days');
  const [typeFilter, setTypeFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [vendorFilter, setVendorFilter] = useState('all');
  const [exporting, setExporting] = useState(false);

  const periodMetrics = useMemo(() => {
    const days = PERIOD_DAYS[period];
    const cutoff = days === null ? 0 : LOADED_AT - days * 86400000;
    const inPeriod = (transactionHistory || []).filter((t: any) => {
      const ts = new Date(t.date).getTime();
      return days === 0 ? isToday(ts) : ts >= cutoff;
    });
    return {
      payments: inPeriod.filter((t: any) => t.type === 'payment').reduce((s: number, t: any) => s + Number(t.amount), 0),
      refunds: inPeriod.filter((t: any) => t.type === 'refund').reduce((s: number, t: any) => s + Number(t.amount), 0),
      payouts: inPeriod.filter((t: any) => t.type === 'payout').reduce((s: number, t: any) => s + Number(t.amount), 0),
      fees: inPeriod.filter((t: any) => t.type === 'fee').reduce((s: number, t: any) => s + Number(t.amount), 0),
    };
  }, [transactionHistory, period]);

  const vendorOptions = useMemo(() => {
    const map = new Map<string, string>();
    (transactionHistory || []).forEach((t: any) => {
      if (t.vendor_id)
        map.set(t.vendor_id, t.vendor_profiles?.business_name || t.vendor || 'Unnamed Vendor');
    });
    return Array.from(map.entries()) as [string, string][];
  }, [transactionHistory]);

  const exportCsv = async () => {
    if (!transactionHistory?.length) return;
    setExporting(true);
    try {
      const days = DATE_RANGE_DAYS[dateRange];
      const cutoff = days ? LOADED_AT - days * 86400000 : null;
      const rows = transactionHistory
        .filter((t: any) => {
          if (typeFilter !== 'all' && t.type !== typeFilter) return false;
          if (methodFilter !== 'all' && t.payment_method !== methodFilter) return false;
          if (vendorFilter !== 'all' && t.vendor_id !== vendorFilter) return false;
          if (cutoff && new Date(t.date).getTime() < cutoff) return false;
          return true;
        })
        .map((t: any) => ({
          transaction_id: t.transaction_id,
          date: new Date(t.date).toISOString(),
          type: t.type,
          order_number: t.orders?.order_number || '',
          purchase_order_id: t.orders?.purchase_order_id || '',
          vendor: t.vendor_profiles?.business_name || t.vendor || '',
          payment_method: t.payment_method || '',
          card_last4: t.card_last4 || '',
          amount: t.type === 'refund' ? -Number(t.amount) : Number(t.amount),
        }));
      await exportCsvFile(rows, `transaction_history_${dateRange}`, 'Export transaction history');
      show('success', 'Export ready');
    } catch (e: any) {
      show('error', e?.message || 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  const periodHint = (key: PeriodKey) =>
    ({ today: 'Today', '7days': 'Last 7 days', '30days': 'Last 30 days', '90days': 'Last 90 days', year: 'Last 365 days', all: 'All time' })[key];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Transaction History' }} />
      <View style={styles.headerRow}>
        <Text style={[styles.title, { flex: 1 }]}>Transaction History</Text>
        <Button
          title={exporting ? 'Exporting…' : 'Export CSV'}
          size="sm"
          fullWidth={false}
          disabled={isLoading || exporting || !transactionHistory?.length}
          icon={<Ionicons name="download-outline" size={16} color={colors.textOnPrimary} />}
          onPress={exportCsv}
        />
      </View>

      <View style={styles.statGrid}>
        <PaymentStatCard
          label="Total Payments"
          value={`₦${periodMetrics.payments.toLocaleString()}`}
          hint={periodHint(period)}
        />
        <PaymentStatCard
          label="Total Refunds"
          value={`₦${periodMetrics.refunds.toLocaleString()}`}
          hint={periodHint(period)}
        />
        <PaymentStatCard
          label="Vendor Payouts"
          value={`₦${periodMetrics.payouts.toLocaleString()}`}
          hint={periodHint(period)}
        />
        <PaymentStatCard
          label="Platform Fees"
          value={`₦${periodMetrics.fees.toLocaleString()}`}
          hint={periodHint(period)}
        />
      </View>
      <ChipRow<PeriodKey>
        value={period}
        onChange={setPeriod}
        options={[
          { value: 'today', label: 'Today' },
          { value: '7days', label: 'Last 7 days' },
          { value: '30days', label: 'Last 30 days' },
          { value: '90days', label: 'Last 90 days' },
          { value: 'year', label: 'Last 365 days' },
          { value: 'all', label: 'All time' },
        ]}
      />

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Financial Records</Text>
        <Text style={styles.cardSubtitle}>
          Complete transaction history for audit and reconciliation
        </Text>
        <View style={{ marginTop: spacing.sm }}>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search by transaction ID, order ID, vendor..."
          />
          <ChipRow<DateRangeKey>
            value={dateRange}
            onChange={setDateRange}
            options={[
              { value: '7days', label: 'Last 7 days' },
              { value: '30days', label: 'Last 30 days' },
              { value: '90days', label: 'Last 90 days' },
              { value: 'year', label: 'This year' },
              { value: 'all', label: 'All time' },
            ]}
          />
          <ChipRow
            value={typeFilter}
            onChange={setTypeFilter}
            options={[
              { value: 'all', label: 'All Types' },
              { value: 'payment', label: 'Payments' },
              { value: 'refund', label: 'Refunds' },
              { value: 'payout', label: 'Vendor Payouts' },
              { value: 'fee', label: 'Platform Fees' },
            ]}
          />
          <ChipRow
            value={methodFilter}
            onChange={setMethodFilter}
            options={[
              { value: 'all', label: 'All Methods' },
              { value: 'card', label: 'Credit/Debit Card' },
              { value: 'bank', label: 'Bank Transfer' },
              { value: 'mobile', label: 'Mobile Money' },
              { value: 'crypto', label: 'Cryptocurrency' },
            ]}
          />
          <ChipRow
            value={vendorFilter}
            onChange={setVendorFilter}
            options={[
              { value: 'all', label: 'All Vendors' },
              ...vendorOptions.map(([id, name]) => ({ value: id, label: name })),
            ]}
          />
          <HistoryList
            search={search}
            dateRangeDays={DATE_RANGE_DAYS[dateRange]}
            type={typeFilter}
            method={methodFilter}
            vendor={vendorFilter}
          />
        </View>
      </View>
    </ScrollView>
  );
}

function isToday(ts: number): boolean {
  const d = new Date(ts);
  const now = new Date(LOADED_AT);
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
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
  cardSubtitle: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
});

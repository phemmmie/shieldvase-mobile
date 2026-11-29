import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  useAdminRefunds,
  useAdminRevenueMetrics,
  useAdminTransactions,
  useAdminTransactionHistory,
  usePaymentProcessingStats,
} from '@/features/admin/queries';
import {
  ChipRow,
  HistoryList,
  PaymentStatCard,
  ProcessingList,
  RefundsList,
  REFUND_REASONS,
  SearchInput,
} from '@/features/admin/payments';
import { LinkRow } from '@/features/sme/components';
import { colors, spacing, typography } from '@/theme';

type Tab = 'overview' | 'processing' | 'refunds' | 'history';
type DateRangeKey = '7days' | '30days' | '90days' | 'year' | 'all';

const HISTORY_DATE_RANGE_DAYS: Record<DateRangeKey, number | null> = {
  '7days': 7,
  '30days': 30,
  '90days': 90,
  year: 365,
  all: null,
};

// Web parity: views/admin/payments/PaymentsDashboard.tsx — unified overview
// of processing, refunds, and settled transaction history, with the same
// four tabs. Sub-screens (charges/reconciliation/deals) are linked below,
// mirroring the web admin sidebar.
export default function AdminPaymentsScreen() {
  const [tab, setTab] = useState<Tab>('overview');

  const { data: stats, isLoading: statsLoading } = usePaymentProcessingStats();
  const { data: transactions } = useAdminTransactions();
  const { data: refunds, isLoading: refundsLoading } = useAdminRefunds();
  const { data: transactionHistory } = useAdminTransactionHistory();
  const { data: revenue, isLoading: revLoading } = useAdminRevenueMetrics('30days');

  const openRefunds = refunds?.filter((r: any) => r.status === 'pending').length || 0;
  const refundValue =
    refunds
      ?.filter((r: any) => r.status === 'pending')
      .reduce((sum: number, r: any) => sum + Number(r.amount || 0), 0) || 0;

  // Processing tab filters
  const [procSearch, setProcSearch] = useState('');
  const [procStatus, setProcStatus] = useState('all');
  const [procMethod, setProcMethod] = useState('all');
  const procShown = useMemo(() => {
    if (!transactions) return 0;
    const term = procSearch.trim().toLowerCase();
    return transactions.filter((t: any) => {
      if (procStatus !== 'all' && t.status !== procStatus) return false;
      if (procMethod !== 'all' && t.payment_method !== procMethod) return false;
      if (term) {
        const haystack = [t.transaction_id, t.orders?.order_number, t.payment_method]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      return true;
    }).length;
  }, [transactions, procSearch, procStatus, procMethod]);

  // Refunds tab filters
  const [refundSearch, setRefundSearch] = useState('');
  const [refundReason, setRefundReason] = useState('all');
  const refundCounts = useMemo(
    () => ({
      pending: refunds?.filter((r: any) => r.status === 'pending').length || 0,
      approved: refunds?.filter((r: any) => r.status === 'approved').length || 0,
      rejected: refunds?.filter((r: any) => r.status === 'rejected').length || 0,
      processing: refunds?.filter((r: any) => r.status === 'processing').length || 0,
    }),
    [refunds],
  );
  const refundShown = useMemo(() => {
    if (!refunds) return 0;
    const term = refundSearch.trim().toLowerCase();
    return refunds.filter((r: any) => {
      if (refundReason !== 'all' && r.reason !== refundReason) return false;
      if (term) {
        const haystack = [r.refund_id, r.orders?.order_number, r.customer_name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      return true;
    }).length;
  }, [refunds, refundSearch, refundReason]);

  // History tab filters
  const [histSearch, setHistSearch] = useState('');
  const [histDateRange, setHistDateRange] = useState<DateRangeKey>('30days');
  const [histType, setHistType] = useState('all');
  const [histMethod, setHistMethod] = useState('all');
  const [histVendor, setHistVendor] = useState('all');
  const histVendorOptions = useMemo(() => {
    const map = new Map<string, string>();
    (transactionHistory || []).forEach((t: any) => {
      if (t.vendor_id)
        map.set(t.vendor_id, t.vendor_profiles?.business_name || t.vendor || 'Unnamed Vendor');
    });
    return Array.from(map.entries()) as [string, string][];
  }, [transactionHistory]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Payments & Payouts' }} />
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Payments &amp; Payouts</Text>
          <Text style={styles.subtitle}>
            Unified overview of processing, refunds, and settled transaction history.
          </Text>
        </View>
      </View>
      {!statsLoading && stats && stats.highPriority > 0 && (
        <View style={styles.alertBanner}>
          <Ionicons name="warning-outline" size={16} color={colors.warning} />
          <Text style={styles.alertText}>
            {stats.highPriority} payment{stats.highPriority !== 1 ? 's' : ''} need review
          </Text>
        </View>
      )}

      <ChipRow<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'overview', label: 'Overview' },
          { value: 'processing', label: 'Processing' },
          { value: 'refunds', label: 'Refunds' },
          { value: 'history', label: 'History' },
        ]}
      />

      {tab === 'overview' && (
        <View>
          <View style={styles.statGrid}>
            <PaymentStatCard
              label="Paid Revenue (30d)"
              value={revLoading ? '…' : `₦${(revenue?.totalRevenue || 0).toLocaleString()}`}
              hint={
                revLoading
                  ? ''
                  : `${(revenue?.revenueChange || 0) >= 0 ? '+' : ''}${(revenue?.revenueChange || 0).toFixed(1)}% vs prev`
              }
              tone={colors.success}
            />
            <PaymentStatCard
              label="Transactions Today"
              value={statsLoading ? '…' : stats?.totalToday || 0}
              hint={
                statsLoading
                  ? ''
                  : `${(stats?.todayGrowth || 0) >= 0 ? '+' : ''}${stats?.todayGrowth || 0}% vs yesterday`
              }
            />
            <PaymentStatCard
              label="Pending Verification"
              value={statsLoading ? '…' : stats?.pendingVerification || 0}
              hint={statsLoading ? '' : `${stats?.highPriority || 0} high priority`}
              tone={colors.warning}
            />
            <PaymentStatCard
              label="Flagged"
              value={statsLoading ? '…' : stats?.flaggedTransactions || 0}
              hint="Immediate attention"
              tone={colors.destructive}
            />
            <PaymentStatCard
              label="Open Refund Requests"
              value={refundsLoading ? '…' : openRefunds}
              hint={refundsLoading ? '' : `₦${refundValue.toLocaleString()} awaiting approval`}
              tone={colors.warning}
            />
            <PaymentStatCard
              label="Refunds (30d)"
              value={revLoading ? '…' : `₦${(revenue?.totalRefunds || 0).toLocaleString()}`}
              hint={
                revLoading
                  ? ''
                  : `${(revenue?.refundsChange || 0) >= 0 ? '+' : ''}${(revenue?.refundsChange || 0).toFixed(1)}% vs prev`
              }
              tone={colors.destructive}
            />
            <PaymentStatCard
              label="Net Profit (30d)"
              value={revLoading ? '…' : `₦${(revenue?.netProfit || 0).toLocaleString()}`}
              hint="Platform commission, net of VAT"
              tone={colors.success}
            />
            <PaymentStatCard
              label="Chargebacks (30d)"
              value={revLoading ? '…' : `₦${(revenue?.totalChargebacks || 0).toLocaleString()}`}
              tone={colors.destructive}
            />
          </View>

          <View style={styles.card}>
            <LinkRow
              icon="card-outline"
              label="Payment Processing"
              hint="Verify pending payments & review flagged activity"
              href={'/admin/payments/processing' as any}
            />
            <LinkRow
              icon="refresh-outline"
              label="Refunds & Chargebacks"
              hint="Review and process refund requests"
              href={'/admin/payments/refunds' as any}
            />
            <LinkRow
              icon="receipt-outline"
              label="Transaction History"
              hint="Complete audit trail with exports"
              href={'/admin/payments/history' as any}
            />
            <LinkRow
              icon="swap-horizontal-outline"
              label="Charges & Remittances"
              hint="Platform revenue by channel & onward payouts"
              href={'/admin/payments/charges' as any}
            />
            <LinkRow
              icon="calculator-outline"
              label="Vendor Reconciliation"
              hint="Vendor earnings, commissions & settlements"
              href={'/admin/payments/reconciliation' as any}
            />
            <LinkRow
              icon="pricetags-outline"
              label="Deals Payouts"
              hint="Group Buy & Price Lock vendor payouts"
              href={'/admin/payments/deals' as any}
            />
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Latest activity</Text>
            <Text style={styles.cardSubtitle}>Most recent transactions across all statuses</Text>
            <View style={{ marginTop: spacing.sm }}>
              <HistoryList />
            </View>
          </View>
        </View>
      )}

      {tab === 'processing' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Transaction Management</Text>
          <Text style={styles.cardSubtitle}>Verify pending payments and review flagged activity</Text>
          <View style={{ marginTop: spacing.sm }}>
            <SearchInput
              value={procSearch}
              onChange={setProcSearch}
              placeholder="Search by transaction ID, order ID or payment method..."
            />
            <ChipRow
              value={procStatus}
              onChange={setProcStatus}
              options={[
                { value: 'all', label: 'All Statuses' },
                { value: 'pending', label: 'Pending' },
                { value: 'completed', label: 'Completed' },
                { value: 'failed', label: 'Failed' },
                { value: 'flagged', label: 'Flagged' },
              ]}
            />
            <ChipRow
              value={procMethod}
              onChange={setProcMethod}
              options={[
                { value: 'all', label: 'All Methods' },
                { value: 'card', label: 'Credit Card' },
                { value: 'bank', label: 'Bank Transfer' },
                { value: 'mobile', label: 'Mobile Money' },
                { value: 'crypto', label: 'Cryptocurrency' },
              ]}
            />
            <View style={styles.countsRow}>
              <CountDot color={colors.success} label={`Completed (${stats?.statusCounts.completed || 0})`} />
              <CountDot color={colors.warning} label={`Pending (${stats?.statusCounts.pending || 0})`} />
              <CountDot color={colors.destructive} label={`Failed (${stats?.statusCounts.failed || 0})`} />
              <CountDot color="#7C3AED" label={`Flagged (${stats?.statusCounts.flagged || 0})`} />
            </View>
            <Text style={styles.showing}>
              Showing <Text style={styles.showingStrong}>{procShown}</Text> of{' '}
              <Text style={styles.showingStrong}>{stats?.totalTransactions || 0}</Text> transactions
            </Text>
            <ProcessingList search={procSearch} status={procStatus} method={procMethod} />
          </View>
        </View>
      )}

      {tab === 'refunds' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Refunds &amp; Chargebacks</Text>
          <Text style={styles.cardSubtitle}>
            {refundsLoading
              ? 'Loading…'
              : `${openRefunds} open request${openRefunds !== 1 ? 's' : ''}`}
          </Text>
          <View style={{ marginTop: spacing.sm }}>
            <SearchInput
              value={refundSearch}
              onChange={setRefundSearch}
              placeholder="Search by refund ID, order ID or customer name..."
            />
            <ChipRow
              value={refundReason}
              onChange={setRefundReason}
              options={[
                { value: 'all', label: 'All Reasons' },
                ...REFUND_REASONS.map((r) => ({ value: r as string, label: r })),
              ]}
            />
            <View style={styles.countsRow}>
              <CountDot color={colors.info} label={`Pending (${refundCounts.pending})`} />
              <CountDot color={colors.success} label={`Approved (${refundCounts.approved})`} />
              <CountDot color={colors.destructive} label={`Rejected (${refundCounts.rejected})`} />
              <CountDot color={colors.warning} label={`Processing (${refundCounts.processing})`} />
            </View>
            <Text style={styles.showing}>
              Showing <Text style={styles.showingStrong}>{refundShown}</Text> of{' '}
              <Text style={styles.showingStrong}>{refunds?.length || 0}</Text> refunds
            </Text>
            <RefundsList search={refundSearch} reason={refundReason} />
          </View>
        </View>
      )}

      {tab === 'history' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Financial Records</Text>
          <Text style={styles.cardSubtitle}>
            Complete transaction history for audit and reconciliation
          </Text>
          <View style={{ marginTop: spacing.sm }}>
            <SearchInput
              value={histSearch}
              onChange={setHistSearch}
              placeholder="Search by transaction ID, order ID, vendor..."
            />
            <ChipRow<DateRangeKey>
              value={histDateRange}
              onChange={setHistDateRange}
              options={[
                { value: '7days', label: 'Last 7 days' },
                { value: '30days', label: 'Last 30 days' },
                { value: '90days', label: 'Last 90 days' },
                { value: 'year', label: 'This year' },
                { value: 'all', label: 'All time' },
              ]}
            />
            <ChipRow
              value={histType}
              onChange={setHistType}
              options={[
                { value: 'all', label: 'All Types' },
                { value: 'payment', label: 'Payments' },
                { value: 'refund', label: 'Refunds' },
                { value: 'payout', label: 'Vendor Payouts' },
                { value: 'fee', label: 'Platform Fees' },
              ]}
            />
            <ChipRow
              value={histMethod}
              onChange={setHistMethod}
              options={[
                { value: 'all', label: 'All Methods' },
                { value: 'card', label: 'Credit/Debit Card' },
                { value: 'bank', label: 'Bank Transfer' },
                { value: 'mobile', label: 'Mobile Money' },
                { value: 'crypto', label: 'Cryptocurrency' },
              ]}
            />
            <ChipRow
              value={histVendor}
              onChange={setHistVendor}
              options={[
                { value: 'all', label: 'All Vendors' },
                ...histVendorOptions.map(([id, name]) => ({ value: id, label: name })),
              ]}
            />
            <HistoryList
              search={histSearch}
              dateRangeDays={HISTORY_DATE_RANGE_DAYS[histDateRange]}
              type={histType}
              method={histMethod}
              vendor={histVendor}
            />
          </View>
        </View>
      )}
    </ScrollView>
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
  headerRow: { flexDirection: 'row', alignItems: 'flex-start' },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warningSoft,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  alertText: { ...typography.captionStrong, color: colors.text },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.md,
    overflow: 'hidden',
  },
  cardTitle: { ...typography.h3, color: colors.text },
  cardSubtitle: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  countsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginBottom: spacing.xs },
  countDotText: { ...typography.caption, color: colors.text },
  showing: { ...typography.caption, color: colors.textFaint, marginBottom: spacing.sm },
  showingStrong: { ...typography.captionStrong, color: colors.textMuted },
});

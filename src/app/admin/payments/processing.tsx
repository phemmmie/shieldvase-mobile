import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAdminTransactions, usePaymentProcessingStats } from '@/features/admin/queries';
import { ChipRow, ProcessingList, SearchInput } from '@/features/admin/payments';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/payments/ProcessingPage.tsx — Payment Security
// Dashboard (dark card) + Transaction Management with filters.
export default function PaymentProcessingScreen() {
  const { data: stats, isLoading } = usePaymentProcessingStats();
  const { data: transactions } = useAdminTransactions();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');

  const shownCount = useMemo(() => {
    if (!transactions) return 0;
    const term = search.trim().toLowerCase();
    return transactions.filter((t: any) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (methodFilter !== 'all' && t.payment_method !== methodFilter) return false;
      if (term) {
        const haystack = [t.transaction_id, t.orders?.order_number, t.payment_method]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      return true;
    }).length;
  }, [transactions, search, statusFilter, methodFilter]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Payment Processing' }} />
      <Text style={styles.title}>Payment Processing</Text>
      {!isLoading && stats && stats.highPriority > 0 && (
        <View style={styles.alertBanner}>
          <Ionicons name="warning-outline" size={16} color={colors.warning} />
          <Text style={styles.alertText}>
            {stats.highPriority} payment{stats.highPriority !== 1 ? 's' : ''} require review
          </Text>
        </View>
      )}

      <View style={styles.darkCard}>
        <Text style={styles.darkTitle}>Payment Security Dashboard</Text>
        {isLoading ? (
          <Text style={styles.darkMuted}>Loading…</Text>
        ) : (
          <View style={styles.darkGrid}>
            <View style={styles.darkCell}>
              <Text style={styles.darkMuted}>Total Transactions Today</Text>
              <Text style={styles.darkValue}>{stats?.totalToday || 0}</Text>
              <Text
                style={[
                  styles.darkHint,
                  { color: (stats?.todayGrowth || 0) >= 0 ? '#4ADE80' : '#F87171' },
                ]}
              >
                {(stats?.todayGrowth || 0) >= 0 ? '+' : ''}
                {stats?.todayGrowth || 0}% from yesterday
              </Text>
            </View>
            <View style={styles.darkCell}>
              <Text style={styles.darkMuted}>Pending Verification</Text>
              <Text style={styles.darkValue}>{stats?.pendingVerification || 0}</Text>
              <Text style={[styles.darkHint, { color: colors.warning }]}>
                {stats?.highPriority || 0} high-priority
              </Text>
            </View>
            <View style={styles.darkCell}>
              <Text style={styles.darkMuted}>Flagged Transactions</Text>
              <Text style={styles.darkValue}>{stats?.flaggedTransactions || 0}</Text>
              <Text style={[styles.darkHint, { color: '#F87171' }]}>
                Requires immediate attention
              </Text>
            </View>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Transaction Management</Text>
        <View style={{ marginTop: spacing.sm }}>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search by transaction ID, order ID or payment method..."
          />
          <ChipRow
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'pending', label: 'Pending' },
              { value: 'completed', label: 'Completed' },
              { value: 'failed', label: 'Failed' },
              { value: 'flagged', label: 'Flagged' },
            ]}
          />
          <ChipRow
            value={methodFilter}
            onChange={setMethodFilter}
            options={[
              { value: 'all', label: 'All Methods' },
              { value: 'card', label: 'Credit Card' },
              { value: 'bank', label: 'Bank Transfer' },
              { value: 'mobile', label: 'Mobile Money' },
              { value: 'crypto', label: 'Cryptocurrency' },
            ]}
          />
          <Text style={styles.showing}>
            Showing <Text style={styles.showingStrong}>{shownCount}</Text> of{' '}
            <Text style={styles.showingStrong}>{stats?.totalTransactions || 0}</Text> transactions
          </Text>
          <ProcessingList search={search} status={statusFilter} method={methodFilter} />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warningSoft,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.sm,
  },
  alertText: { ...typography.captionStrong, color: colors.text },
  darkCard: {
    backgroundColor: '#030712',
    borderRadius: 12,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  darkTitle: { ...typography.bodyStrong, color: '#F3F4F6', marginBottom: spacing.sm },
  darkGrid: { gap: spacing.sm },
  darkCell: {
    backgroundColor: '#111827',
    borderRadius: radius.md,
    padding: spacing.md,
  },
  darkMuted: { ...typography.caption, color: '#9CA3AF' },
  darkValue: { ...typography.h2, color: '#FFFFFF', marginTop: 2 },
  darkHint: { ...typography.micro, marginTop: 2 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  cardTitle: { ...typography.h3, color: colors.text },
  showing: { ...typography.caption, color: colors.textFaint, marginBottom: spacing.sm },
  showingStrong: { ...typography.captionStrong, color: colors.textMuted },
});

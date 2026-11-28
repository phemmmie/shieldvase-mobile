import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { useAuth } from '@/features/auth/AuthContext';
import { useVendorSettlements } from '@/features/vendor/queries';
import { StatCard, StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { formatNaira } from '@/utils/money';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/vendor/Settlements.tsx — payout list from
// vendor_settlements with paid/pending totals.
export default function VendorSettlementsScreen() {
  const { user } = useAuth();
  const query = useVendorSettlements(user?.id);
  const settlements = useMemo(() => query.data ?? [], [query.data]);

  const paid = settlements.filter((s) => ['paid', 'settled', 'completed'].includes(s.status));
  const pending = settlements.filter((s) => !['paid', 'settled', 'completed'].includes(s.status));
  const paidTotal = paid.reduce((s, x) => s + x.amount, 0);
  const pendingTotal = pending.reduce((s, x) => s + x.amount, 0);

  if (query.isLoading) return <LoadingState label="Loading settlements…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Settlements' }} />
      <Text style={styles.title}>Settlements</Text>
      <Text style={styles.subtitle}>Track your payouts</Text>

      <View style={styles.statGrid}>
        <StatCard label="Paid out" value={formatNaira(paidTotal)} icon="checkmark-circle-outline" tone={colors.success} />
        <StatCard label="Pending" value={formatNaira(pendingTotal)} icon="time-outline" tone={colors.warning} />
      </View>

      {settlements.length === 0 ? (
        <EmptyState title="No settlements" hint="Payout records will appear here." />
      ) : (
        settlements.map((s) => (
          <View key={s.id} style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.cardTitle} numberOfLines={1}>
                {s.reference || `Settlement ${s.id.slice(0, 8)}`}
              </Text>
              <StatusBadge status={s.status} />
            </View>
            <View style={styles.cardBottom}>
              <Text style={styles.meta}>
                {formatDate(s.created_at)}
                {s.settled_at ? ` · Paid ${formatDate(s.settled_at)}` : ''}
              </Text>
              <Text style={styles.amount}>{formatNaira(s.amount)}</Text>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  statGrid: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { ...typography.bodyStrong, color: colors.text, flex: 1, marginRight: spacing.sm },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.sm },
  meta: { ...typography.caption, color: colors.textMuted, flex: 1, marginRight: spacing.sm },
  amount: { ...typography.bodyStrong, color: colors.text },
});

import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { useAuth } from '@/features/auth/AuthContext';
import { useVendorSettlements } from '@/features/vendor/queries';
import { StatCard, StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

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

  const [dealTab, setDealTab] = useState<'all' | 'order' | 'group_buy' | 'price_lock'>('all');
  const processingTotal = settlements.filter((x) => x.status === 'processing').reduce((s, x) => s + x.amount, 0);
  const list = dealTab === 'all' ? settlements : settlements.filter((x) => (x as any).deal_type === dealTab);

  if (query.isLoading) return <LoadingState label="Loading settlements…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Settlements' }} />
      <Text style={styles.title}>Settlements</Text>
      <Text style={styles.subtitle}>Track payouts for your completed sales</Text>

      <View style={styles.statGrid}>
        <StatCard label="Unsettled Sales" value={formatNaira(pendingTotal)} icon="time-outline" tone={colors.warning} />
        <StatCard
          label="Awaiting Payment"
          value={formatNaira(processingTotal)}
          icon="card-outline"
          tone={colors.info}
        />
        <StatCard label="Total Paid Out" value={formatNaira(paidTotal)} icon="checkmark-circle-outline" tone={colors.success} />
      </View>

      {/* Web parity: payouts split by deal type */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
        {(['all', 'order', 'group_buy', 'price_lock'] as const).map((k) => (
          <Pressable
            key={k}
            onPress={() => setDealTab(k)}
            style={[styles.tabChip, dealTab === k && styles.tabChipActive]}
          >
            <Text style={[styles.tabChipText, dealTab === k && styles.tabChipTextActive]}>
              {k === 'all' ? 'All' : k === 'group_buy' ? 'Group Buy' : k === 'price_lock' ? 'Price Lock' : 'Orders'}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {list.length === 0 ? (
        <EmptyState title="No settlements" hint="Payout records will appear here." />
      ) : (
        list.map((s) => (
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
  tabRow: { gap: spacing.sm, paddingVertical: spacing.sm },
  tabChip: {
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tabChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabChipText: { ...typography.caption, color: colors.textMuted },
  tabChipTextActive: { color: colors.textOnPrimary, fontWeight: '600' },
});


import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { useAdminDealTransactions } from '@/features/admin/queries';
import { EmptyState, LoadingState } from '@/components/States';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

type DealType = 'group_buy' | 'price_lock';

// Web parity: views/admin/deals/GroupBuyManagement.tsx +
// PriceLockManagement.tsx — admin_deal_transactions RPC rows with the
// computed payout status.
export default function AdminDealsScreen() {
  const [dealType, setDealType] = useState<DealType>('group_buy');
  const deals = useAdminDealTransactions(dealType);
  const rows = useMemo(() => deals.data ?? [], [deals.data]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    rows.forEach((r) => m.set(r.payout_status, (m.get(r.payout_status) || 0) + 1));
    return m;
  }, [rows]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Admin · Deals' }} />
      <Text style={styles.title}>Deal Settlements</Text>
      <Text style={styles.subtitle}>Payout eligibility across completed deals</Text>

      <View style={styles.segment}>
        {(['group_buy', 'price_lock'] as const).map((t) => (
          <Pressable key={t} style={[styles.segBtn, dealType === t && styles.segActive]} onPress={() => setDealType(t)}>
            <Text style={[styles.segText, dealType === t && styles.segTextActive]}>
              {t === 'group_buy' ? 'Group Buy' : 'Price Lock'}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.countsRow}>
        {(['paid', 'pending_payment', 'unsettled', 'not_yet_eligible'] as const).map((s) => (
          <View key={s} style={styles.countChip}>
            <Text style={styles.countValue}>{counts.get(s) || 0}</Text>
            <Text style={styles.countLabel}>{s.replace(/_/g, ' ')}</Text>
          </View>
        ))}
      </View>

      {deals.isLoading ? (
        <LoadingState label="Loading deals…" />
      ) : rows.length === 0 ? (
        <EmptyState title="No transactions" hint="No deal transactions found for this type." />
      ) : (
        rows.map((r, i) => (
          <View key={`${r.deal_id}-${i}`} style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.name} numberOfLines={1}>{r.customer_name || 'Customer'}</Text>
              <View style={[styles.badge, styles[`b_${r.payout_status}`]]}>
                <Text style={styles.badgeText}>{r.payout_status.replace(/_/g, ' ')}</Text>
              </View>
            </View>
            <Text style={styles.meta}>
              {r.deal_status} · payment {r.payment_status}
            </Text>
            <Text style={styles.amount}>{formatNaira(r.total_paid)}</Text>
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
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    marginTop: spacing.md,
  },
  segBtn: { flex: 1, borderRadius: radius.sm, paddingVertical: spacing.sm, alignItems: 'center' },
  segActive: { backgroundColor: colors.primary },
  segText: { ...typography.bodyStrong, color: colors.textMuted },
  segTextActive: { color: colors.textOnPrimary },
  countsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.sm },
  countChip: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  countValue: { ...typography.h3, color: colors.text },
  countLabel: { ...typography.caption, color: colors.textFaint, textAlign: 'center' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  name: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  badge: { borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  b_paid: { backgroundColor: colors.success + '20' },
  b_pending_payment: { backgroundColor: colors.warning + '20' },
  b_unsettled: { backgroundColor: colors.info + '20' },
  b_not_yet_eligible: { backgroundColor: colors.surfaceAlt },
  badgeText: { ...typography.caption, color: colors.textMuted },
  meta: { ...typography.caption, color: colors.textFaint, marginTop: 4 },
  amount: { ...typography.bodyStrong, color: colors.text, marginTop: spacing.xs },
});

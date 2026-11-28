import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { useAuth } from '@/features/auth/AuthContext';
import { useVendorInvoices } from '@/features/vendor/queries';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { formatNaira } from '@/utils/money';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/vendor/Invoices.tsx — transaction records across orders,
// price locks and group buys flattened into one invoice-style list.
const KIND_LABEL = { order: 'Order', price_lock: 'Price Lock', group_buy: 'Group Buy' } as const;

export default function VendorInvoicesScreen() {
  const { user } = useAuth();
  const query = useVendorInvoices(user?.id);
  const invoices = useMemo(() => query.data ?? [], [query.data]);

  if (query.isLoading) return <LoadingState label="Loading invoices…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Invoices' }} />
      <Text style={styles.title}>Invoices</Text>
      <Text style={styles.subtitle}>Transaction records</Text>

      {invoices.length === 0 ? (
        <EmptyState title="No invoices" hint="Transaction records will appear here." />
      ) : (
        invoices.map((inv) => (
          <View key={inv.id} style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.cardTitle} numberOfLines={1}>{inv.reference}</Text>
              <StatusBadge status={inv.status} />
            </View>
            <View style={styles.cardBottom}>
              <Text style={styles.meta}>
                {KIND_LABEL[inv.kind]}
                {inv.customer ? ` · ${inv.customer}` : ''} · {formatDate(inv.created_at)}
              </Text>
              <Text style={styles.amount}>{formatNaira(inv.amount)}</Text>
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

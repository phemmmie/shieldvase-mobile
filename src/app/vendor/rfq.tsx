import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { useVendorRfqs } from '@/features/vendor/queries';
import { respondToRfqAssignment } from '@/features/vendor/api';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { formatNaira } from '@/utils/money';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/vendor/RFQ.tsx — rfq_assignments list (accept/decline),
// matched RFQs via rfqs_matching_vendor RPC, vendor's existing quotation.
export default function VendorRfqScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { show } = useToast();
  const query = useVendorRfqs(user?.id);
  const rfqs = useMemo(() => query.data ?? [], [query.data]);

  const respond = useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) =>
      respondToRfqAssignment(id, accept),
    onSuccess: (_d, v) => {
      queryClient.invalidateQueries({ queryKey: ['vendor-rfq-assignments'] });
      show('success', v.accept ? 'Assignment accepted' : 'Assignment declined');
    },
    onError: (e: any) => show('error', e?.message || 'Failed to respond'),
  });

  if (query.isLoading) return <LoadingState label="Loading RFQs…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'RFQ Management' }} />
      <Text style={styles.title}>RFQ Management</Text>
      <Text style={styles.subtitle}>Bid on RFQs that match your product categories</Text>

      {rfqs.length === 0 ? (
        <EmptyState title="No RFQs" hint="Quote requests matched to your products appear here." />
      ) : (
        rfqs.map((r) => (
          <View key={r.rfq_id} style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.cardTitle} numberOfLines={1}>
                {r.title || `RFQ ${r.rfq_id.slice(0, 8)}`}
              </Text>
              {r.status ? <StatusBadge status={r.status} /> : null}
            </View>
            <Text style={styles.meta}>
              {r.created_at ? `Requested ${formatDate(r.created_at)}` : ''}
              {r.match_score != null ? ` · Match ${Math.round(r.match_score)}%` : ''}
            </Text>
            {r.my_quote ? (
              <Text style={styles.quote}>
                Your quote: {formatNaira(r.my_quote.total_amount)} · {r.my_quote.status}
              </Text>
            ) : null}
            {r.assignment_status === 'pending' && r.assignment_id ? (
              <View style={styles.actions}>
                <Button
                  title="Accept"
                  size="sm"
                  onPress={() => respond.mutate({ id: r.assignment_id!, accept: true })}
                  disabled={respond.isPending}
                />
                <Button
                  title="Decline"
                  size="sm"
                  variant="ghost"
                  onPress={() => respond.mutate({ id: r.assignment_id!, accept: false })}
                  disabled={respond.isPending}
                />
              </View>
            ) : r.assignment_status ? (
              <Text style={styles.meta}>Assignment: {r.assignment_status}</Text>
            ) : null}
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
  meta: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm },
  quote: { ...typography.caption, color: colors.primary, marginTop: 4 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
});

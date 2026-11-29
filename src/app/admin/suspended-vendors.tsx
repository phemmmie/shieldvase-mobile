import React, { useMemo } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { useSuspendedVendors } from '@/features/admin/queries';
import { EmptyState, LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { formatDate } from '@/features/sme/components';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/SuspendedVendorsPage.tsx — active suspensions
// with reinstate action (vendor_suspensions.is_active → false).
export default function SuspendedVendorsScreen() {
  const queryClient = useQueryClient();
  const { show } = useToast();
  const suspended = useSuspendedVendors();
  const rows = useMemo(() => suspended.data ?? [], [suspended.data]);

  const reinstate = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('vendor_suspensions')
        .update({ is_active: false })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-suspensions'] });
      show('success', 'Vendor reinstated');
    },
    onError: (e: any) => show('error', e?.message || 'Failed to reinstate vendor'),
  });

  if (suspended.isLoading) return <LoadingState label="Loading suspensions…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Suspended Vendors' }} />
      <Text style={styles.title}>Suspended Vendors</Text>
      <Text style={styles.subtitle}>{rows.length} active suspensions</Text>

      {rows.length === 0 ? (
        <EmptyState title="No suspensions" hint="No vendors are currently suspended." />
      ) : (
        rows.map((s) => (
          <View key={s.id} style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.name}>{s.business_name}</Text>
              <View style={styles.severity}>
                <Text style={styles.severityText}>{s.severity}</Text>
              </View>
            </View>
            {s.reason ? <Text style={styles.reason}>{s.reason}</Text> : null}
            <Text style={styles.meta}>Suspended {formatDate(s.suspended_at)}</Text>
            <View style={styles.actions}>
              <Button
                title="Reinstate vendor"
                variant="outline"
                size="sm"
                onPress={() =>
                  Alert.alert(
                    'Reinstate vendor',
                    `Lift the suspension on ${s.business_name}?`,
                    [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Reinstate', onPress: () => reinstate.mutate(s.id) },
                    ],
                  )
                }
                disabled={reinstate.isPending}
              />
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
    marginTop: spacing.md,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  severity: {
    borderRadius: 999,
    backgroundColor: colors.destructive + '15',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  severityText: { ...typography.caption, color: colors.destructive, fontWeight: '600' },
  reason: { ...typography.body, color: colors.textMuted, marginTop: spacing.sm },
  meta: { ...typography.caption, color: colors.textFaint, marginTop: 4 },
  actions: { marginTop: spacing.md, alignItems: 'flex-start' },
});

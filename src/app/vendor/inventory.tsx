import React, { useMemo } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { useVendorInventory } from '@/features/vendor/queries';
import { updateVendorStock } from '@/features/vendor/api';
import { EmptyState, LoadingState } from '@/components/States';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/vendor/Inventory.tsx → product-management/InventoryTab —
// stock status badges (healthy/low/out via reorder point), counts header,
// inline set/add/subtract stock updates on vendor_products.
const TONE = { healthy: colors.success, low: colors.warning, out: colors.destructive } as const;

export default function VendorInventoryScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { show } = useToast();
  const query = useVendorInventory(user?.id);
  const items = useMemo(() => query.data ?? [], [query.data]);

  const update = useMutation({
    mutationFn: ({ id, qty }: { id: string; qty: number }) => updateVendorStock(id, qty),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vendor-inventory'] });
      show('success', 'Stock updated');
    },
    onError: (e: any) => show('error', e?.message || 'Failed to update stock'),
  });

  const bump = (id: string, current: number, delta: number) => {
    const next = current + delta;
    if (next < 0) return;
    update.mutate({ id, qty: next });
  };

  const setStock = (id: string, current: number) => {
    Alert.prompt?.('Set stock quantity', 'Enter the new stock level', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Save',
        onPress: (v?: string) => {
          const n = parseInt(v || '', 10);
          if (!Number.isNaN(n) && n >= 0) update.mutate({ id, qty: n });
        },
      },
    ], 'plain-text', String(current));
  };

  const low = items.filter((i) => i.stockStatus === 'low').length;
  const out = items.filter((i) => i.stockStatus === 'out').length;

  if (query.isLoading) return <LoadingState label="Loading inventory…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Inventory Management' }} />
      <Text style={styles.title}>Inventory Management</Text>
      <Text style={styles.subtitle}>Track and manage your product stock levels</Text>

      <View style={styles.counts}>
        <Count label="Low stock" value={low} tone={colors.warning} />
        <Count label="Out of stock" value={out} tone={colors.destructive} />
        <Count label="Pending restock" value={low + out} tone={colors.info} />
      </View>

      {items.length === 0 ? (
        <EmptyState title="No products" hint="Your products will appear here once added." />
      ) : (
        items.map((item) => (
          <View
            key={item.id}
            style={[styles.card, item.stockStatus !== 'healthy' && { borderColor: TONE[item.stockStatus] }]}
          >
            <View style={styles.cardTop}>
              <Text style={styles.cardTitle} numberOfLines={1}>{item.productName}</Text>
              <View style={[styles.badge, { backgroundColor: TONE[item.stockStatus] + '1A' }]}>
                <Text style={[styles.badgeText, { color: TONE[item.stockStatus] }]}>
                  {item.stockStatus === 'out' ? 'Out of stock' : item.stockStatus}
                </Text>
              </View>
            </View>
            {item.sku ? <Text style={styles.sku}>SKU {item.sku}</Text> : null}
            <View style={styles.stockRow}>
              <Pressable style={styles.stepBtn} onPress={() => bump(item.id, item.currentStock, -1)}>
                <Ionicons name="remove" size={18} color={colors.text} />
              </Pressable>
              <Pressable onPress={() => setStock(item.id, item.currentStock)}>
                <Text style={styles.stockValue}>{item.currentStock}</Text>
              </Pressable>
              <Pressable style={styles.stepBtn} onPress={() => bump(item.id, item.currentStock, 1)}>
                <Ionicons name="add" size={18} color={colors.text} />
              </Pressable>
              <Text style={styles.reorder}>Reorder at {item.reorderPoint}</Text>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

function Count({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <View style={styles.count}>
      <Text style={[styles.countValue, { color: tone }]}>{value}</Text>
      <Text style={styles.countLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  counts: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  count: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.sm,
  },
  countValue: { ...typography.h3 },
  countLabel: { ...typography.micro, color: colors.textMuted },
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
  badge: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  badgeText: { ...typography.micro, textTransform: 'capitalize' },
  sku: { ...typography.caption, color: colors.textFaint, marginTop: 2 },
  stockRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  stockValue: { ...typography.h3, color: colors.text, minWidth: 40, textAlign: 'center' },
  reorder: { ...typography.caption, color: colors.textMuted, marginLeft: 'auto' },
});

import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/AuthContext';
import { useVendorInventory, useVendorProducts } from '@/features/vendor/queries';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/vendor/ProductManagement.tsx → MyProductsTab — the
// vendor's own product list with search + status. The catalog-add and
// pricing workflows stay on web; mobile lists and links to inventory.
export default function VendorProductManagementScreen() {
  const { user } = useAuth();
  const query = useVendorProducts(user?.id);
  const inventoryQuery = useVendorInventory(user?.id);
  const catalogQuery = useQuery({
    queryKey: ['vendor-available-products'],
    queryFn: async () => {
      const { data } = await supabase
        .from('unified_products')
        .select('id, name, categories(name)')
        .order('name')
        .limit(100);
      return (data || []).map((p: any) => ({
        id: p.id as string,
        name: p.name as string,
        category: (Array.isArray(p.categories) ? p.categories[0]?.name : p.categories?.name) as
          | string
          | undefined,
      }));
    },
  });
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'available' | 'my-products' | 'pricing' | 'inventory'>('available');
  const products = useMemo(() => query.data ?? [], [query.data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? products.filter((p) => p.name.toLowerCase().includes(q)) : products;
  }, [products, search]);

  if (query.isLoading) return <LoadingState label="Loading products…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Product Management' }} />
      <Text style={styles.title}>Product Management</Text>
      <Text style={styles.subtitle}>Manage your product catalog</Text>

      {/* Web parity: Available Products / My Products / Price Management /
          Inventory */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
        {([
          ['available', 'Available Products'],
          ['my-products', 'My Products'],
          ['pricing', 'Price Management'],
          ['inventory', 'Inventory'],
        ] as const).map(([k, label]) => (
          <Pressable
            key={k}
            onPress={() => setTab(k)}
            style={[styles.tabChip, tab === k && styles.tabChipActive]}
          >
            <Text style={[styles.tabChipText, tab === k && styles.tabChipTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {tab === 'available' && (
        catalogQuery.isLoading ? (
          <LoadingState label="Loading catalog…" />
        ) : (catalogQuery.data ?? []).length === 0 ? (
          <EmptyState title="No catalog products" hint="Platform products you can stock appear here." />
        ) : (
          (catalogQuery.data ?? []).map((p) => (
            <View key={p.id} style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.cardTitle} numberOfLines={1}>{p.name}</Text>
              </View>
              <Text style={styles.meta}>{p.category || 'Uncategorized'}</Text>
            </View>
          ))
        )
      )}

      {(tab === 'my-products' || tab === 'pricing') && (<>
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search your products…"
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {filtered.length === 0 ? (
        <EmptyState title="No products" hint="Products you add will appear here." />
      ) : (
        filtered.map((p) => (
          <View key={p.id} style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.cardTitle} numberOfLines={1}>{p.name}</Text>
              {p.status ? <StatusBadge status={p.status} /> : null}
            </View>
            <View style={styles.cardBottom}>
              <Text style={styles.meta}>
                {(p.stock_quantity ?? 0) > 0 ? `${p.stock_quantity} in stock` : 'Out of stock'}
                {p.created_at ? ` · Added ${formatDate(p.created_at)}` : ''}
              </Text>
              {p.price != null ? (
                <Text style={styles.amount}>
                  {formatNaira(p.price)}{p.price_unit ? `/${p.price_unit}` : ''}
                </Text>
              ) : null}
            </View>
          </View>
        ))
      )}
      </>)}

      {tab === 'inventory' && (
        inventoryQuery.isLoading ? (
          <LoadingState label="Loading inventory…" />
        ) : (inventoryQuery.data ?? []).length === 0 ? (
          <EmptyState title="No inventory" hint="Stocked products appear here." />
        ) : (
          (inventoryQuery.data ?? []).map((i) => (
            <View key={i.id} style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.cardTitle} numberOfLines={1}>{i.productName}</Text>
                <StatusBadge status={i.stockStatus} />
              </View>
              <View style={styles.cardBottom}>
                <Text style={styles.meta}>SKU {i.sku} · {i.currentStock} units</Text>
              </View>
            </View>
          ))
        )
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    marginTop: spacing.md,
  },
  searchInput: { flex: 1, ...typography.body, color: colors.text, paddingVertical: spacing.sm },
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


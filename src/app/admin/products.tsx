import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAdminVendorListings } from '@/features/admin/queries';
import { StatusBadge } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { formatNaira } from '@/utils/money';
import { colors, spacing, typography } from '@/theme';

// Web parity: pages/admin/products.tsx — vendor_products directory
// (vendor, product, price, stock, status).
export default function AdminProductsScreen() {
  const listings = useAdminVendorListings();
  const [search, setSearch] = useState('');

  const rows = useMemo(() => listings.data ?? [], [listings.data]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) => r.product_name.toLowerCase().includes(q) || r.vendor_name.toLowerCase().includes(q),
    );
  }, [rows, search]);

  if (listings.isLoading) return <LoadingState label="Loading products…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Products' }} />
      <Text style={styles.title}>Vendor Products</Text>
      <Text style={styles.subtitle}>{rows.length} vendor-listed products</Text>
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search product or vendor…"
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {filtered.length === 0 ? (
        <EmptyState title="No products" hint="No vendor products match your search." />
      ) : (
        filtered.map((r) => (
          <View key={r.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={1}>{r.product_name}</Text>
              <Text style={styles.meta} numberOfLines={1}>
                {r.vendor_name}
                {r.vendor_verified ? ' ✓' : ''}
                {r.vendor_sku ? ` · SKU ${r.vendor_sku}` : ''}
              </Text>
              <Text style={styles.meta}>
                {r.price != null ? formatNaira(r.price) : 'No price'}
                {r.price_unit ? `/${r.price_unit}` : ''}
                {' · '}
                {r.stock_quantity != null ? `${r.stock_quantity} in stock` : 'stock n/a'}
              </Text>
            </View>
            <StatusBadge status={r.status} />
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
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2, marginBottom: spacing.md },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
  },
  searchInput: { flex: 1, ...typography.body, color: colors.text, paddingVertical: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.xs,
  },
  name: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
});

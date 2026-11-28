import React, { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/AuthContext';
import { useBizDevVendorProducts, useBizDevVendors } from '@/features/bizdev/queries';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/bizdev/Products.tsx — products added across assigned
// vendors, searchable, grouped by vendor with the Add Product CTA.
export default function BizDevProductsScreen() {
  const { user } = useAuth();
  const vendorsQuery = useBizDevVendors(user?.id);
  const vendorUserIds = useMemo(
    () => (vendorsQuery.data || []).map((v) => v.userId),
    [vendorsQuery.data]
  );
  const productsQuery = useBizDevVendorProducts(user?.id, vendorUserIds);
  const [search, setSearch] = useState('');

  const vendorNames = useMemo(() => {
    const map = new Map<string, string>();
    (vendorsQuery.data || []).forEach((v) => map.set(v.userId, v.businessName));
    return map;
  }, [vendorsQuery.data]);

  const products = useMemo(() => productsQuery.data ?? [], [productsQuery.data]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (vendorNames.get(p.vendorId) || '').toLowerCase().includes(q)
    );
  }, [products, search, vendorNames]);

  if (vendorsQuery.isLoading || productsQuery.isLoading) {
    return <LoadingState label="Loading products…" />;
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Products' }} />
      <View style={styles.headRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Products</Text>
          <Text style={styles.subtitle}>Products added across your assigned vendors</Text>
        </View>
        <Pressable
          style={styles.addBtn}
          onPress={() => router.push('/business-developer/products/add' as never)}
        >
          <Ionicons name="add" size={16} color={colors.textOnPrimary} />
          <Text style={styles.addText}>Add Product</Text>
        </Pressable>
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search products or vendors…"
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {filtered.length === 0 ? (
        <EmptyState title="No products" hint="Products you add for vendors will appear here." />
      ) : (
        filtered.map((p) => (
          <View key={p.id} style={styles.card}>
            {p.image ? (
              <Image source={{ uri: p.image }} style={styles.thumb} />
            ) : (
              <View style={[styles.thumb, styles.thumbPlaceholder]} />
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle} numberOfLines={1}>{p.name}</Text>
              <Text style={styles.meta} numberOfLines={1}>
                {vendorNames.get(p.vendorId) || 'Vendor'} ·{' '}
                {(p.stockQuantity ?? 0) > 0 ? `${p.stockQuantity} in stock` : 'Out of stock'}
                {p.createdAt ? ` · ${formatDate(p.createdAt)}` : ''}
              </Text>
              <View style={styles.cardBottom}>
                {p.status ? <StatusBadge status={p.status} /> : null}
                {p.price != null ? (
                  <Text style={styles.amount}>
                    {formatNaira(p.price)}{p.priceUnit ? `/${p.priceUnit}` : ''}
                  </Text>
                ) : null}
              </View>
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
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  addText: { ...typography.caption, color: colors.textOnPrimary, fontWeight: '600' },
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
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    marginTop: spacing.sm,
  },
  thumb: { width: 52, height: 52, borderRadius: 8 },
  thumbPlaceholder: { backgroundColor: colors.border },
  cardTitle: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  amount: { ...typography.bodyStrong, color: colors.text },
});

import React, { useMemo, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import {
  useAdminUnifiedProducts,
  useAdminVendorListings,
  type AdminUnifiedProduct,
  type UnifiedTab,
} from '@/features/admin/queries';
import { EmptyState, LoadingState } from '@/components/States';
import { useToast } from '@/components/Toast';
import { formatDate, StatusBadge } from '@/features/sme/components';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

const TABS: { key: UnifiedTab | 'vendor-listed'; label: string }[] = [
  { key: 'admin', label: 'Admin' },
  { key: 'pending', label: 'Pending' },
  { key: 'deactivated', label: 'Deactivated' },
  { key: 'vendor-listed', label: 'Vendor Listed' },
];

// Web parity: views/admin/UnifiedProducts.tsx — 4 tabs over unified_products
// (admin/pending/deactivated) + vendor_products (vendor-listed), with the
// same mutations: approve (status→active), deactivate/reactivate, hide/show
// on the marketplace, and delete.
export default function AdminUnifiedProductsScreen() {
  const [tab, setTab] = useState<UnifiedTab | 'vendor-listed'>('admin');
  const [search, setSearch] = useState('');

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Unified Products' }} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Unified Products</Text>
        <Text style={styles.subtitle}>Master catalog & vendor listings</Text>

        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={16} color={colors.textFaint} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name, ID, or category…"
            placeholderTextColor={colors.textFaint}
            value={search}
            onChangeText={setSearch}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs}>
          {TABS.map((t) => (
            <Pressable key={t.key} style={[styles.tab, tab === t.key && styles.tabActive]} onPress={() => setTab(t.key)}>
              <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {tab === 'vendor-listed' ? <VendorListed search={search} /> : <UnifiedList tab={tab} search={search} />}
      </ScrollView>
    </View>
  );
}

function UnifiedList({ tab, search }: { tab: UnifiedTab; search: string }) {
  const queryClient = useQueryClient();
  const { show } = useToast();
  const products = useAdminUnifiedProducts(tab);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin-unified-products'] });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase
        .from('unified_products')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_, vars) => {
      invalidate();
      show('success', `Product ${vars.status === 'active' ? 'activated' : 'deactivated'}`);
    },
    onError: (e: any) => show('error', e?.message || 'Update failed'),
  });

  const toggleVisible = useMutation({
    mutationFn: async ({ id, visible }: { id: string; visible: boolean }) => {
      const { error } = await supabase
        .from('unified_products')
        .update({ marketplace_visible: visible, updated_at: new Date().toISOString() } as any)
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_, vars) => {
      invalidate();
      show('success', vars.visible ? 'Visible on marketplace' : 'Hidden from marketplace');
    },
    onError: (e: any) => show('error', e?.message || 'Update failed'),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      // Web delete order: vendor_products first, then the unified product.
      const { error: vpErr } = await supabase
        .from('vendor_products')
        .delete()
        .eq('unified_product_id', id);
      if (vpErr) throw vpErr;
      const { error } = await supabase.from('unified_products').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      show('success', 'Product deleted');
    },
    onError: (e: any) => show('error', e?.message || 'Delete failed'),
  });

  const rows = useMemo(() => products.data ?? [], [products.data]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.product_id.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q),
    );
  }, [rows, search]);

  if (products.isLoading) return <LoadingState label="Loading products…" />;
  if (filtered.length === 0) return <EmptyState title="No products" hint="Nothing matches this tab/filter." />;

  return (
    <>
      <Text style={styles.count}>{filtered.length} products</Text>
      {filtered.map((p) => (
        <ProductCard
          key={p.id}
          product={p}
          tab={tab}
          onActivate={() => updateStatus.mutate({ id: p.id, status: 'active' })}
          onDeactivate={() => updateStatus.mutate({ id: p.id, status: 'inactive' })}
          onToggleVisible={() => toggleVisible.mutate({ id: p.id, visible: !p.marketplace_visible })}
          onDelete={() =>
            Alert.alert('Delete product', `Delete "${p.name}" and all vendor listings?`, [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(p.id) },
            ])
          }
        />
      ))}
    </>
  );
}

function ProductCard({
  product,
  tab,
  onActivate,
  onDeactivate,
  onToggleVisible,
  onDelete,
}: {
  product: AdminUnifiedProduct;
  tab: UnifiedTab;
  onActivate: () => void;
  onDeactivate: () => void;
  onToggleVisible: () => void;
  onDelete: () => void;
}) {
  const price = product.avg_price ?? product.min_price ?? product.base_price;
  return (
    <View style={styles.card}>
      <View style={styles.cardRow}>
        {product.images[0] ? (
          <Image source={{ uri: product.images[0] }} style={styles.thumb} />
        ) : (
          <View style={[styles.thumb, styles.thumbEmpty]}>
            <Ionicons name="image-outline" size={18} color={colors.textFaint} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <View style={styles.cardTop}>
            <Text style={styles.name} numberOfLines={2}>{product.name}</Text>
            <StatusBadge status={product.status} />
          </View>
          <Text style={styles.meta}>
            {product.product_id || '—'} · {product.category} · {product.product_type}
          </Text>
          <Text style={styles.meta}>
            {product.vendor_count} vendor{product.vendor_count === 1 ? '' : 's'}
            {price != null ? ` · ${formatNaira(price)}` : ''} · {formatDate(product.created_at)}
          </Text>
          {!product.marketplace_visible && (
            <Text style={styles.hidden}>Hidden from marketplace</Text>
          )}
        </View>
      </View>
      <View style={styles.actions}>
        {tab === 'pending' && (
          <ActionPill label="Approve" icon="checkmark" onPress={onActivate} />
        )}
        {tab === 'admin' && (
          <ActionPill label="Deactivate" icon="remove-circle-outline" onPress={onDeactivate} />
        )}
        {tab === 'deactivated' && (
          <ActionPill label="Reactivate" icon="refresh" onPress={onActivate} />
        )}
        <ActionPill
          label={product.marketplace_visible ? 'Hide' : 'Show'}
          icon={product.marketplace_visible ? 'eye-off-outline' : 'eye-outline'}
          onPress={onToggleVisible}
        />
        <ActionPill label="Delete" icon="trash-outline" danger onPress={onDelete} />
      </View>
    </View>
  );
}

function VendorListed({ search }: { search: string }) {
  const listings = useAdminVendorListings();
  const rows = useMemo(() => listings.data ?? [], [listings.data]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (v) =>
        v.product_name.toLowerCase().includes(q) ||
        v.vendor_name.toLowerCase().includes(q) ||
        (v.vendor_sku || '').toLowerCase().includes(q),
    );
  }, [rows, search]);

  if (listings.isLoading) return <LoadingState label="Loading listings…" />;
  if (filtered.length === 0) return <EmptyState title="No listings" hint="No vendor listings found." />;

  return (
    <>
      <Text style={styles.count}>{filtered.length} listings</Text>
      {filtered.map((v) => (
        <View key={v.id} style={styles.card}>
          <View style={styles.cardTop}>
            <Text style={styles.name} numberOfLines={1}>{v.product_name}</Text>
            <StatusBadge status={v.status} />
          </View>
          <View style={styles.vendorRow}>
            <Text style={styles.meta}>{v.vendor_name}</Text>
            {v.vendor_verified && <Ionicons name="checkmark-circle" size={13} color={colors.success} />}
          </View>
          <Text style={styles.meta}>
            {v.price != null ? formatNaira(v.price) : 'No price'}
            {v.price_unit ? ` / ${v.price_unit}` : ''}
            {v.stock_quantity != null ? ` · stock ${v.stock_quantity}` : ''}
            {v.vendor_sku ? ` · SKU ${v.vendor_sku}` : ''}
          </Text>
        </View>
      ))}
    </>
  );
}

function ActionPill({
  label,
  icon,
  danger,
  onPress,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable style={[styles.pill, danger && styles.pillDanger]} onPress={onPress}>
      <Ionicons name={icon} size={13} color={danger ? colors.destructive : colors.primary} />
      <Text style={[styles.pillText, danger && { color: colors.destructive }]}>{label}</Text>
    </Pressable>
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
  tabs: { marginTop: spacing.sm, marginBottom: spacing.sm },
  tab: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    marginRight: spacing.sm,
    backgroundColor: colors.surface,
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { ...typography.caption, color: colors.textMuted },
  tabTextActive: { color: colors.textOnPrimary },
  count: { ...typography.caption, color: colors.textFaint, marginBottom: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardRow: { flexDirection: 'row', gap: spacing.sm },
  thumb: { width: 52, height: 52, borderRadius: 8, backgroundColor: colors.surfaceAlt },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  name: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  meta: { ...typography.caption, color: colors.textMuted, marginTop: 3 },
  hidden: { ...typography.caption, color: colors.warning, marginTop: 3 },
  vendorRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.primary + '55',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  pillDanger: { borderColor: colors.destructive + '55' },
  pillText: { ...typography.caption, color: colors.primary, fontWeight: '600' },
});

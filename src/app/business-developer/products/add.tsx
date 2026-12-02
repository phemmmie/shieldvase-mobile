import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { supabase } from '@/api/supabase';
import { useBizDevVendors } from '@/features/bizdev/queries';
import { EmptyState, LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/bizdev/AddVendorProduct.tsx — pick vendor → pick unified
// product → inventory/details → insert into vendor_products with
// status:'pending' (price is never set by BizDev — the vendor prices it
// before the listing goes live).
export default function AddVendorProductScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { show } = useToast();
  const vendorsQuery = useBizDevVendors(user?.id);
  const [vendorId, setVendorId] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<any>(null);
  const [vendorSku, setVendorSku] = useState('');
  const [priceUnit, setPriceUnit] = useState('');
  const [stockQuantity, setStockQuantity] = useState('');
  const [minOrderQuantity, setMinOrderQuantity] = useState('');
  const [leadTimeDays, setLeadTimeDays] = useState('');
  const [priceLockQty, setPriceLockQty] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [brandName, setBrandName] = useState('');
  const [availableLocations, setAvailableLocations] = useState('');

  const vendors = useMemo(() => vendorsQuery.data ?? [], [vendorsQuery.data]);
  const selectedVendor = vendors.find((v) => v.userId === vendorId);

  const productsQuery = useQuery({
    queryKey: ['unified-products-for-bizdev'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('unified_products')
        .select('id, name, product_id, category_id, images')
        .order('name')
        .limit(500);
      if (error) throw error;
      return data || [];
    },
  });

  // Web parity: AddVendorProduct filters the unified catalog by category.
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const categoriesQuery = useQuery({
    queryKey: ['categories-for-bizdev-add'],
    queryFn: async () => {
      const { data, error } = await supabase.from('categories').select('id, name');
      if (error) throw error;
      return data || [];
    },
  });
  const categoryNames = useMemo(() => {
    const map = new Map<string, string>();
    (categoriesQuery.data || []).forEach((c: any) => map.set(c.id, c.name));
    return map;
  }, [categoriesQuery.data]);
  const categoryIds = useMemo(
    () => [...new Set((productsQuery.data || []).map((p: any) => p.category_id).filter(Boolean))] as string[],
    [productsQuery.data],
  );

  const productResults = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    let list = productsQuery.data || [];
    if (categoryFilter !== 'all') list = list.filter((p: any) => p.category_id === categoryFilter);
    if (q.length < 2 && categoryFilter === 'all') return [];
    return list.filter((p: any) => !q || p.name?.toLowerCase().includes(q)).slice(0, 20);
  }, [productsQuery.data, productSearch, categoryFilter]);

  const add = useMutation({
    mutationFn: async () => {
      if (!selectedVendor || !selectedProduct) throw new Error('Missing data');
      // Web parity: resolve brand_id from the brands table by name.
      let brandId: string | null = null;
      if (brandName.trim()) {
        const { data: brand } = await supabase
          .from('brands')
          .select('id')
          .ilike('name', brandName.trim())
          .maybeSingle();
        brandId = brand?.id ?? null;
      }
      const { error } = await supabase.from('vendor_products').insert({
        vendor_id: selectedVendor.userId,
        unified_product_id: selectedProduct.id,
        vendor_sku: vendorSku || null,
        price_unit: priceUnit || null,
        stock_quantity: stockQuantity ? parseInt(stockQuantity) : null,
        total_price_lock_quantity: priceLockQty ? parseInt(priceLockQty) : null,
        min_order_quantity: minOrderQuantity ? parseInt(minOrderQuantity) : null,
        lead_time_days: leadTimeDays ? parseInt(leadTimeDays) : null,
        available_locations: availableLocations
          ? availableLocations.split(',').map((l) => l.trim()).filter(Boolean)
          : null,
        manufacturer: manufacturer || null,
        brand_id: brandId,
        status: 'pending',
      });
      if (error) {
        if (error.code === '23505')
          throw new Error('This vendor already lists this product.');
        throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bizdev-vendor-products'] });
      show('success', 'Product submitted — vendor sets the price before it goes live');
      router.back();
    },
    onError: (e: any) => show('error', e?.message || 'Failed to add product'),
  });

  if (vendorsQuery.isLoading) return <LoadingState label="Loading…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Add Vendor Product' }} />
      <Text style={styles.title}>Add Vendor Product</Text>
      <Text style={styles.subtitle}>
        Set inventory and details — the vendor sets the price before it goes live
      </Text>

      <Text style={styles.sectionTitle}>1 · Select vendor</Text>
      {vendors.length === 0 ? (
        <EmptyState title="No vendors" hint="Onboard a vendor first." />
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
          {vendors.map((v) => (
            <Pressable
              key={v.userId}
              style={[styles.chip, vendorId === v.userId && styles.chipActive]}
              onPress={() => setVendorId(v.userId)}
            >
              <Text style={[styles.chipText, vendorId === v.userId && styles.chipTextActive]} numberOfLines={1}>
                {v.businessName}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      <Text style={styles.sectionTitle}>2 · Select product</Text>
      {selectedProduct ? (
        <View style={styles.selectedProduct}>
          <Text style={styles.selectedName} numberOfLines={1}>{selectedProduct.name}</Text>
          <Pressable onPress={() => setSelectedProduct(null)} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={16} color={colors.textFaint} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search the unified catalog…"
              placeholderTextColor={colors.textFaint}
              value={productSearch}
              onChangeText={setProductSearch}
            />
          </View>
          {categoryIds.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
              {['all', ...categoryIds].map((cid) => (
                <Pressable
                  key={cid}
                  style={[styles.chip, categoryFilter === cid && styles.chipActive]}
                  onPress={() => setCategoryFilter(cid)}
                >
                  <Text style={[styles.chipText, categoryFilter === cid && styles.chipTextActive]} numberOfLines={1}>
                    {cid === 'all' ? 'All categories' : categoryNames.get(cid) || 'Category'}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          {productResults.map((p: any) => (
            <Pressable key={p.id} style={styles.resultRow} onPress={() => setSelectedProduct(p)}>
              <Text style={styles.resultName} numberOfLines={1}>{p.name}</Text>
              <Ionicons name="chevron-forward" size={14} color={colors.textFaint} />
            </Pressable>
          ))}
        </>
      )}

      <Text style={styles.sectionTitle}>3 · Inventory & details</Text>
      <View style={styles.card}>
        <Field label="Vendor SKU" value={vendorSku} onChange={setVendorSku} />
        <Field label="Price unit (e.g. bag, ton, piece)" value={priceUnit} onChange={setPriceUnit} />
        <Field label="Stock quantity" value={stockQuantity} onChange={setStockQuantity} numeric />
        <Field label="Minimum order quantity" value={minOrderQuantity} onChange={setMinOrderQuantity} numeric />
        <Field label="Total price-lock quantity" value={priceLockQty} onChange={setPriceLockQty} numeric />
        <Field label="Lead time (days)" value={leadTimeDays} onChange={setLeadTimeDays} numeric />
        <Field label="Brand" value={brandName} onChange={setBrandName} />
        <Field label="Manufacturer" value={manufacturer} onChange={setManufacturer} />
        <Field
          label="Available locations (comma separated)"
          value={availableLocations}
          onChange={setAvailableLocations}
        />
      </View>

      <Button
        title="Add product"
        onPress={() => add.mutate()}
        disabled={!selectedVendor || !selectedProduct || add.isPending}
      />
    </ScrollView>
  );
}

function Field({
  label,
  value,
  onChange,
  numeric,
}: {
  label: string;
  value: string;
  onChange: (t: string) => void;
  numeric?: boolean;
}) {
  return (
    <View style={{ marginBottom: spacing.sm }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.fieldInput}
        value={value}
        onChangeText={onChange}
        placeholder={label}
        placeholderTextColor={colors.textFaint}
        keyboardType={numeric ? 'numeric' : 'default'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  sectionTitle: { ...typography.h3, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  chips: {},
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    marginRight: spacing.sm,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.textMuted, maxWidth: 160 },
  chipTextActive: { color: colors.textOnPrimary },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
  },
  searchInput: { flex: 1, ...typography.body, color: colors.text, paddingVertical: spacing.sm },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    marginTop: spacing.xs,
  },
  resultName: { ...typography.body, color: colors.text, flex: 1 },
  selectedProduct: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.primary + '12',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.primary + '33',
    padding: spacing.sm,
  },
  selectedName: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginBottom: 4 },
  fieldInput: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
});

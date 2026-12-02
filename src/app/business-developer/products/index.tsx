import React, { useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import {
  deactivateVendorProduct,
  deleteVendorProduct,
  updateBizDevVendorProduct,
  useBizDevVendorProducts,
  useBizDevVendors,
  type BizDevVendorProduct,
} from '@/features/bizdev/queries';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { useToast } from '@/components/Toast';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/bizdev/Products.tsx — stats row, vendor selector
// (including the ?vendor= deep link from "Manage Products"), search across
// name/SKU/vendor, and the product row actions: view, edit (no price),
// deactivate (soft delete), delete (refused when the listing has orders).
export default function BizDevProductsScreen() {
  const { user } = useAuth();
  const { show } = useToast();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ vendor?: string }>();
  const vendorsQuery = useBizDevVendors(user?.id);
  const vendorUserIds = useMemo(
    () => (vendorsQuery.data || []).map((v) => v.userId),
    [vendorsQuery.data]
  );
  const productsQuery = useBizDevVendorProducts(user?.id, vendorUserIds);
  const [search, setSearch] = useState('');
  // Web parity: /business-developer/products?vendor=<user_id> presets the
  // vendor filter (used by "Manage Products" on the Vendors page).
  const [selectedVendorId, setSelectedVendorId] = useState<string | null>(params.vendor ?? null);
  const [selected, setSelected] = useState<BizDevVendorProduct | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState<Record<string, string>>({});

  const vendorNames = useMemo(() => {
    const map = new Map<string, string>();
    (vendorsQuery.data || []).forEach((v) => map.set(v.userId, v.businessName));
    return map;
  }, [vendorsQuery.data]);

  const products = useMemo(() => productsQuery.data ?? [], [productsQuery.data]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const match =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.vendorSku || '').toLowerCase().includes(q) ||
        (vendorNames.get(p.vendorId) || '').toLowerCase().includes(q);
      return match && (!selectedVendorId || p.vendorId === selectedVendorId);
    });
  }, [products, search, vendorNames, selectedVendorId]);

  // Web parity: stats computed on the filtered set.
  const stats = useMemo(
    () => ({
      total: filtered.length,
      active: filtered.filter((p) => p.status === 'active').length,
      lowStock: filtered.filter((p) => (p.stockQuantity ?? 0) > 0 && (p.stockQuantity ?? 0) < 10).length,
      outOfStock: filtered.filter((p) => (p.stockQuantity ?? 0) === 0).length,
    }),
    [filtered],
  );

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['bizdev-vendor-products'] });

  const deactivate = useMutation({
    mutationFn: (id: string) => deactivateVendorProduct(id),
    onSuccess: () => {
      show('success', 'Product deactivated');
      refresh();
      setSelected(null);
    },
    onError: (e: any) => show('error', e?.message || 'Failed to deactivate'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteVendorProduct(id),
    onSuccess: () => {
      show('success', 'Product deleted');
      refresh();
      setSelected(null);
    },
    onError: (e: any) => show('error', e?.message || 'Failed to delete'),
  });

  const saveEdit = useMutation({
    mutationFn: async () => {
      await updateBizDevVendorProduct(selected!.id, {
        vendor_sku: editForm.vendorSku?.trim() || null,
        price_unit: editForm.priceUnit?.trim() || 'unit',
        stock_quantity: parseInt(editForm.stockQuantity || '0') || 0,
        total_price_lock_quantity: editForm.totalPriceLockQuantity
          ? parseInt(editForm.totalPriceLockQuantity)
          : null,
        min_order_quantity: parseInt(editForm.minOrderQuantity || '1') || 1,
        lead_time_days: parseInt(editForm.leadTimeDays || '0') || 0,
        status: editForm.status || 'active',
        manufacturer: editForm.manufacturer?.trim() || null,
      });
    },
    onSuccess: () => {
      show('success', 'Product updated successfully');
      refresh();
      setEditOpen(false);
    },
    onError: (e: any) => show('error', e?.message || 'Failed to update product'),
  });

  const openEdit = (p: BizDevVendorProduct) => {
    setEditForm({
      vendorSku: p.vendorSku || '',
      priceUnit: p.priceUnit || 'unit',
      stockQuantity: String(p.stockQuantity ?? 0),
      totalPriceLockQuantity: p.totalPriceLockQuantity != null ? String(p.totalPriceLockQuantity) : '',
      minOrderQuantity: String(p.minOrderQuantity ?? 1),
      leadTimeDays: String(p.leadTimeDays ?? 0),
      status: p.status || 'active',
      manufacturer: p.manufacturer || '',
    });
    setEditOpen(true);
  };

  if (vendorsQuery.isLoading || productsQuery.isLoading) {
    return <LoadingState label="Loading products…" />;
  }

  const vendors = vendorsQuery.data || [];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Products' }} />
      <View style={styles.headRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Product Management</Text>
          <Text style={styles.subtitle}>View, edit, and add products for your assigned vendors</Text>
        </View>
        <Pressable
          style={styles.addBtn}
          onPress={() => router.push('/business-developer/products/add' as never)}
        >
          <Ionicons name="add" size={16} color={colors.textOnPrimary} />
          <Text style={styles.addText}>Add Product</Text>
        </Pressable>
      </View>

      <View style={styles.statsRow}>
        <Stat label="Total Products" value={stats.total} />
        <Stat label="Active" value={stats.active} tone={colors.success} />
        <Stat label="Low Stock" value={stats.lowStock} tone={colors.warning} />
        <Stat label="Out of Stock" value={stats.outOfStock} tone={colors.destructive} />
      </View>

      {vendors.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.vendorRow}>
          <Pressable
            style={[styles.chip, !selectedVendorId && styles.chipActive]}
            onPress={() => setSelectedVendorId(null)}
          >
            <Text style={[styles.chipText, !selectedVendorId && styles.chipTextActive]}>
              All vendors ({vendors.length})
            </Text>
          </Pressable>
          {vendors.map((v) => (
            <Pressable
              key={v.userId}
              style={[styles.chip, selectedVendorId === v.userId && styles.chipActive]}
              onPress={() => setSelectedVendorId(selectedVendorId === v.userId ? null : v.userId)}
            >
              <Text style={[styles.chipText, selectedVendorId === v.userId && styles.chipTextActive]} numberOfLines={1}>
                {v.businessName}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search products, SKU or vendors…"
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {vendors.length === 0 ? (
        <View>
          <EmptyState title="No vendors assigned" hint="Onboard vendors first to manage their products" />
          <Pressable
            style={[styles.addBtn, { alignSelf: 'center', marginTop: spacing.sm }]}
            onPress={() => router.push('/business-developer/vendors/onboard' as never)}
          >
            <Ionicons name="person-add-outline" size={16} color={colors.textOnPrimary} />
            <Text style={styles.addText}>Onboard Vendor</Text>
          </Pressable>
        </View>
      ) : filtered.length === 0 ? (
        <View>
          <EmptyState
            title="No products found"
            hint={search ? 'Try adjusting your search or filters' : 'Add products for your assigned vendors'}
          />
          {!search ? (
            <Pressable
              style={[styles.addBtn, { alignSelf: 'center', marginTop: spacing.sm }]}
              onPress={() => router.push('/business-developer/products/add' as never)}
            >
              <Ionicons name="add" size={16} color={colors.textOnPrimary} />
              <Text style={styles.addText}>Add First Product</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        filtered.map((p) => (
          <Pressable key={p.id} style={styles.card} onPress={() => setSelected(p)}>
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
          </Pressable>
        ))
      )}

      {/* Web parity: product detail + actions sheet */}
      <Modal visible={!!selected && !editOpen} animationType="slide" transparent onRequestClose={() => setSelected(null)}>
        <View style={styles.sheetWrap}>
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle} numberOfLines={1}>{selected?.name}</Text>
              <Pressable onPress={() => setSelected(null)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>
            <ScrollView>
              {selected ? (
                <>
                  <Detail label="Vendor" value={vendorNames.get(selected.vendorId) || '—'} />
                  <Detail label="SKU" value={selected.vendorSku || '—'} />
                  <Detail label="Manufacturer" value={selected.manufacturer || '—'} />
                  <Detail
                    label="Price"
                    value={selected.price != null ? `${formatNaira(selected.price)}${selected.priceUnit ? `/${selected.priceUnit}` : ''}` : '—'}
                  />
                  <Detail label="Stock" value={String(selected.stockQuantity ?? 0)} />
                  <Detail label="Min order qty" value={String(selected.minOrderQuantity ?? 1)} />
                  <Detail label="Lead time" value={`${selected.leadTimeDays ?? 0} days`} />
                  <Detail label="Price-lock qty" value={selected.totalPriceLockQuantity != null ? String(selected.totalPriceLockQuantity) : '—'} />
                  <Detail label="Status" value={selected.status || '—'} />
                  <Detail label="Added" value={formatDate(selected.createdAt)} />

                  <View style={styles.actionsGrid}>
                    {selected.categorySlug ? (
                      <Pressable
                        style={styles.actionBtn}
                        onPress={() => {
                          setSelected(null);
                          router.push(`/${selected.categorySlug}` as never);
                        }}
                      >
                        <Ionicons name="storefront-outline" size={15} color={colors.primary} />
                        <Text style={styles.actionText}>View on Marketplace</Text>
                      </Pressable>
                    ) : null}
                    <Pressable style={styles.actionBtn} onPress={() => openEdit(selected)}>
                      <Ionicons name="create-outline" size={15} color={colors.primary} />
                      <Text style={styles.actionText}>Edit Product</Text>
                    </Pressable>
                    <Pressable
                      style={styles.actionBtn}
                      onPress={() =>
                        Alert.alert(
                          'Deactivate product',
                          'This hides the listing from the catalog. The vendor can reactivate it later.',
                          [
                            { text: 'Cancel', style: 'cancel' },
                            { text: 'Deactivate', onPress: () => deactivate.mutate(selected.id) },
                          ],
                        )
                      }
                    >
                      <Ionicons name="eye-off-outline" size={15} color={colors.warning} />
                      <Text style={[styles.actionText, { color: colors.warning }]}>Deactivate</Text>
                    </Pressable>
                    <Pressable
                      style={styles.actionBtn}
                      onPress={() =>
                        Alert.alert(
                          'Delete product',
                          'Permanently delete this listing? Listings with order history cannot be deleted — deactivate instead.',
                          [
                            { text: 'Cancel', style: 'cancel' },
                            { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(selected.id) },
                          ],
                        )
                      }
                    >
                      <Ionicons name="trash-outline" size={15} color={colors.destructive} />
                      <Text style={[styles.actionText, { color: colors.destructive }]}>Delete</Text>
                    </Pressable>
                  </View>
                </>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Web parity: EditProductModal — catalog fields only, never price */}
      <Modal visible={editOpen} animationType="slide" transparent onRequestClose={() => setEditOpen(false)}>
        <View style={styles.sheetWrap}>
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle} numberOfLines={1}>Edit Product</Text>
              <Pressable onPress={() => setEditOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>
            <ScrollView>
              <Field label="Vendor SKU" k="vendorSku" form={editForm} set={setEditForm} />
              <Field label="Price unit" k="priceUnit" form={editForm} set={setEditForm} />
              <Field label="Stock quantity" k="stockQuantity" numeric form={editForm} set={setEditForm} />
              <Field label="Min order quantity" k="minOrderQuantity" numeric form={editForm} set={setEditForm} />
              <Field label="Lead time (days)" k="leadTimeDays" numeric form={editForm} set={setEditForm} />
              <Field label="Total price-lock quantity" k="totalPriceLockQuantity" numeric form={editForm} set={setEditForm} />
              <Field label="Manufacturer" k="manufacturer" form={editForm} set={setEditForm} />
              <Text style={styles.fieldLabel}>Status</Text>
              <View style={styles.statusRow}>
                {['active', 'inactive', 'out_of_stock'].map((s) => (
                  <Pressable
                    key={s}
                    style={[styles.chip, editForm.status === s && styles.chipActive]}
                    onPress={() => setEditForm((f) => ({ ...f, status: s }))}
                  >
                    <Text style={[styles.chipText, editForm.status === s && styles.chipTextActive]}>
                      {s.replace(/_/g, ' ')}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.priceNote}>
                Price is managed by the vendor and is not editable here.
              </Text>
              <Pressable
                style={[styles.saveBtn, saveEdit.isPending && { opacity: 0.6 }]}
                disabled={saveEdit.isPending}
                onPress={() => saveEdit.mutate()}
              >
                <Text style={styles.saveBtnText}>{saveEdit.isPending ? 'Saving…' : 'Save Changes'}</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, tone ? { color: tone } : null]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

function Field({
  label,
  k,
  numeric,
  form,
  set,
}: {
  label: string;
  k: string;
  numeric?: boolean;
  form: Record<string, string>;
  set: React.Dispatch<React.SetStateAction<Record<string, string>>>;
}) {
  return (
    <View style={{ marginTop: spacing.sm }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.fieldInput}
        value={form[k] ?? ''}
        onChangeText={(t) => set((f) => ({ ...f, [k]: t }))}
        keyboardType={numeric ? 'numeric' : 'default'}
        placeholderTextColor={colors.textFaint}
      />
    </View>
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
  statsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  stat: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    gap: 2,
  },
  statValue: { ...typography.h3, color: colors.text },
  statLabel: { ...typography.micro, color: colors.textMuted, textAlign: 'center' },
  vendorRow: { marginTop: spacing.sm },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    marginRight: spacing.sm,
    backgroundColor: colors.surface,
    maxWidth: 180,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.textMuted },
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
  sheetWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: spacing.md,
    maxHeight: '88%',
  },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sheetTitle: { ...typography.h3, color: colors.text, flex: 1, marginRight: spacing.sm },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  detailLabel: { ...typography.caption, color: colors.textMuted },
  detailValue: { ...typography.body, color: colors.text, flex: 1, textAlign: 'right', marginLeft: spacing.md },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    flexGrow: 1,
    justifyContent: 'center',
    minWidth: '45%',
  },
  actionText: { ...typography.caption, color: colors.primary, fontWeight: '600' },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm, marginBottom: 4 },
  fieldInput: {
    ...typography.body,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
  },
  statusRow: { flexDirection: 'row', gap: spacing.sm, marginTop: 4 },
  priceNote: { ...typography.caption, color: colors.textFaint, marginTop: spacing.md },
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    alignItems: 'center',
    paddingVertical: spacing.md,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  saveBtnText: { ...typography.bodyStrong, color: colors.textOnPrimary },
});

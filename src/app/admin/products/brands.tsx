import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { EmptyState, LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/products/Brands.tsx + components/admin/products/brands/*
// — `brands` table CRUD. Delete mirrors DeleteBrandDialog: usage check across
// vendor_products + unified_products decides soft-deactivate vs hard delete.

type Brand = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logo_url: string | null;
  is_active: boolean;
  created_at: string;
};

type BrandForm = { id?: string; name: string; slug: string; description: string; logo_url: string; is_active: boolean };

const slugify = (t: string) => t.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

function useBrands(search: string) {
  return useQuery({
    queryKey: ['brands', { search }],
    queryFn: async () => {
      let q = supabase.from('brands').select('*').order('name');
      if (search) q = q.ilike('name', `%${search}%`);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as Brand[];
    },
  });
}

// Web hooks/useBrands.ts getBrandUsageCount — verbatim.
async function getBrandUsageCount(brandId: string, brandName: string) {
  const [byId, byName] = await Promise.all([
    supabase.from('vendor_products').select('id', { count: 'exact', head: true }).eq('brand_id', brandId),
    supabase.from('vendor_products').select('id', { count: 'exact', head: true }).eq('brand', brandName),
  ]);
  const vp = (byId.count ?? 0) + (byName.count ?? 0);
  const { count: up } = await supabase
    .from('unified_products')
    .select('id', { count: 'exact', head: true })
    .contains('available_brands', [brandName]);
  return vp + (up ?? 0);
}

export default function AdminBrandsScreen() {
  const queryClient = useQueryClient();
  const { show } = useToast();
  const [search, setSearch] = useState('');
  const brands = useBrands(search);
  const [form, setForm] = useState<BrandForm | null>(null);
  const [viewing, setViewing] = useState<Brand | null>(null);
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['brands'] });

  const save = useMutation({
    mutationFn: async (f: BrandForm) => {
      const payload = {
        name: f.name.trim(),
        slug: f.slug.trim(),
        description: f.description.trim() || null,
        logo_url: f.logo_url.trim() || null,
        is_active: f.is_active,
      };
      const { error } = f.id
        ? await supabase.from('brands').update(payload).eq('id', f.id)
        : await supabase.from('brands').insert(payload);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      setForm(null);
      show('success', 'Brand saved');
    },
    onError: (e: Error) => show('error', e.message || 'Failed to save brand'),
  });

  const doDelete = async (brand: Brand) => {
    try {
      const usage = await getBrandUsageCount(brand.id, brand.name);
      if (usage > 0) {
        const { error } = await supabase.from('brands').update({ is_active: false }).eq('id', brand.id);
        if (error) throw error;
        show('info', `"${brand.name}" is used by ${usage} product(s); deactivated instead of deleted.`);
      } else {
        const { error } = await supabase.from('brands').delete().eq('id', brand.id);
        if (error) throw error;
        show('success', 'Brand deleted');
      }
      invalidate();
    } catch (e) {
      show('error', (e as Error).message || 'Failed to delete brand');
    }
  };

  const confirmDelete = (brand: Brand) =>
    Alert.alert('Delete Brand', `Delete "${brand.name}"? Brands in use are deactivated instead.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => doDelete(brand) },
    ]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Brands' }} />
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Brands</Text>
          <Text style={styles.subtitle}>Manage product brands shown across the marketplace</Text>
        </View>
        <Pressable
          style={styles.addBtn}
          onPress={() => setForm({ name: '', slug: '', description: '', logo_url: '', is_active: true })}
        >
          <Ionicons name="add" size={18} color={colors.textOnPrimary} />
          <Text style={styles.addBtnText}>Add Brand</Text>
        </Pressable>
      </View>

      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={16} color={colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search brands…"
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {brands.isLoading ? (
        <LoadingState label="Loading brands…" />
      ) : (brands.data ?? []).length === 0 ? (
        <EmptyState title="No brands found" hint='Click "Add Brand" to create one.' />
      ) : (
        (brands.data ?? []).map((b) => (
          <View key={b.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <View style={styles.rowTop}>
                <Text style={styles.rowName}>{b.name}</Text>
                <View style={[styles.badge, b.is_active ? styles.badgeOn : styles.badgeOff]}>
                  <Text style={styles.badgeText}>{b.is_active ? 'Active' : 'Inactive'}</Text>
                </View>
              </View>
              <Text style={styles.rowSub}>{b.slug}</Text>
              {!!b.description && <Text style={styles.rowDesc} numberOfLines={1}>{b.description}</Text>}
              <Text style={styles.rowMeta}>{new Date(b.created_at).toLocaleDateString()}</Text>
            </View>
            <View style={styles.actions}>
              <Pressable hitSlop={8} onPress={() => setViewing(b)}>
                <Ionicons name="eye-outline" size={18} color={colors.textMuted} />
              </Pressable>
              <Pressable
                hitSlop={8}
                onPress={() =>
                  setForm({ id: b.id, name: b.name, slug: b.slug, description: b.description ?? '', logo_url: b.logo_url ?? '', is_active: b.is_active })
                }
              >
                <Ionicons name="create-outline" size={18} color={colors.textMuted} />
              </Pressable>
              <Pressable hitSlop={8} onPress={() => confirmDelete(b)}>
                <Ionicons name="trash-outline" size={18} color={colors.destructive} />
              </Pressable>
            </View>
          </View>
        ))
      )}

      {/* View sheet */}
      <Modal visible={!!viewing} transparent animationType="fade" onRequestClose={() => setViewing(null)}>
        <Pressable style={styles.backdrop} onPress={() => setViewing(null)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{viewing?.name}</Text>
            {(['slug', 'description', 'logo_url', 'is_active', 'created_at'] as const).map((k) => (
              <View key={k} style={styles.sheetRow}>
                <Text style={styles.sheetLabel}>{k.replace(/_/g, ' ')}</Text>
                <Text style={styles.sheetValue}>
                  {k === 'is_active' ? (viewing?.is_active ? 'Active' : 'Inactive')
                    : k === 'created_at' ? (viewing ? new Date(viewing.created_at).toLocaleString() : '')
                    : (viewing?.[k] as string) || '—'}
                </Text>
              </View>
            ))}
          </View>
        </Pressable>
      </Modal>

      {/* Add / Edit modal */}
      <Modal visible={!!form} transparent animationType="fade" onRequestClose={() => setForm(null)}>
        <Pressable style={styles.backdrop} onPress={() => setForm(null)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetTitle}>{form?.id ? 'Edit Brand' : 'Add New Brand'}</Text>
            <Text style={styles.fieldLabel}>Name</Text>
            <TextInput
              style={styles.input}
              value={form?.name}
              onChangeText={(t) => setForm((f) => f && { ...f, name: t, slug: slugify(t) })}
              placeholder="e.g. Dangote Cement"
              placeholderTextColor={colors.textMuted}
            />
            <Text style={styles.fieldLabel}>Slug</Text>
            <TextInput
              style={styles.input}
              value={form?.slug}
              onChangeText={(t) => setForm((f) => f && { ...f, slug: t })}
              placeholder="dangote-cement"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
            />
            <Text style={styles.fieldLabel}>Description</Text>
            <TextInput
              style={[styles.input, styles.inputMulti]}
              value={form?.description}
              onChangeText={(t) => setForm((f) => f && { ...f, description: t })}
              multiline
              placeholderTextColor={colors.textMuted}
            />
            <Text style={styles.fieldLabel}>Logo URL</Text>
            <TextInput
              style={styles.input}
              value={form?.logo_url}
              onChangeText={(t) => setForm((f) => f && { ...f, logo_url: t })}
              placeholder="https://…"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
            />
            <View style={styles.switchRow}>
              <Text style={styles.fieldLabel}>Active</Text>
              <Switch value={form?.is_active ?? true} onValueChange={(v) => setForm((f) => f && { ...f, is_active: v })} />
            </View>
            <View style={styles.formActions}>
              <Button title="Cancel" variant="secondary" onPress={() => setForm(null)} />
              <Button
                title={save.isPending ? 'Saving…' : form?.id ? 'Save Changes' : 'Add Brand'}
                onPress={() => form && save.mutate(form)}
                disabled={save.isPending || !form?.name.trim() || !form?.slug.trim()}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.sm },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted },
  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.primary, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: 8,
  },
  addBtnText: { color: colors.textOnPrimary, fontWeight: '700', fontSize: 13 },
  searchWrap: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, paddingHorizontal: spacing.sm, marginBottom: spacing.sm,
  },
  searchInput: { flex: 1, paddingVertical: 10, color: colors.text },
  row: {
    flexDirection: 'row', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.sm, marginBottom: spacing.sm,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowName: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  rowSub: { ...typography.caption, color: colors.textMuted },
  rowDesc: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  rowMeta: { ...typography.caption, color: colors.textMuted, marginTop: 4, fontSize: 11 },
  badge: { borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2 },
  badgeOn: { backgroundColor: colors.successSoft },
  badgeOff: { backgroundColor: colors.background },
  badgeText: { ...typography.caption, fontSize: 11, fontWeight: '600', color: colors.text },
  actions: { justifyContent: 'space-around', alignItems: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    padding: spacing.md, maxHeight: '85%',
  },
  sheetTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.sm },
  sheetRow: { paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  sheetLabel: { ...typography.caption, color: colors.textMuted, textTransform: 'capitalize' },
  sheetValue: { ...typography.body, color: colors.text },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm, marginBottom: 4 },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: 9, color: colors.text, backgroundColor: colors.background,
  },
  inputMulti: { minHeight: 70, textAlignVertical: 'top' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.md },
});

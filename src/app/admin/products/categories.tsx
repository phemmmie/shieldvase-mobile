import React, { useMemo, useState } from 'react';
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

// Web parity: views/admin/products/Categories.tsx — expandable category tree,
// create/edit dialog, add-subcategory, delete blocked by dependencies
// (child categories, unified_products, brands — DeleteCategoryDialog verbatim).
// Simplified: metadata.field_schema editor stays web-side; mobile edits
// name/slug/description/parent/order/active/icon and preserves other metadata.

type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parent_id: string | null;
  main_category: string | null;
  is_active: boolean;
  display_order: number;
  image: string | null;
  metadata: Record<string, any> | null;
};

type FormState =
  | { mode: 'create'; parent: Category | null; name: string; slug: string; description: string; display_order: string; is_active: boolean; icon: string }
  | { mode: 'edit'; category: Category; name: string; slug: string; description: string; display_order: string; is_active: boolean; icon: string };

const slugify = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

function useAdminCategories() {
  return useQuery({
    queryKey: ['admin-categories'],
    queryFn: async () => {
      const { data, error } = await supabase.from('categories').select('*').order('display_order');
      if (error) throw error;
      return (data ?? []) as Category[];
    },
  });
}

// Web DeleteCategoryDialog dependency check — verbatim.
async function checkDependencies(id: string) {
  const [child, products, brands] = await Promise.all([
    supabase.from('categories').select('id', { count: 'exact', head: true }).eq('parent_id', id),
    supabase.from('unified_products').select('id', { count: 'exact', head: true }).or(`category_id.eq.${id},subcategory_id.eq.${id}`),
    supabase.from('brands').select('id', { count: 'exact', head: true }).eq('category_id', id),
  ]);
  return {
    childCategories: child.count ?? 0,
    unifiedProducts: products.count ?? 0,
    brands: brands.count ?? 0,
  };
}

export default function AdminCategoriesScreen() {
  const queryClient = useQueryClient();
  const { show } = useToast();
  const cats = useAdminCategories();
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [form, setForm] = useState<FormState | null>(null);
  const [viewing, setViewing] = useState<Category | null>(null);
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin-categories'] });

  const all = useMemo(() => cats.data ?? [], [cats.data]);
  const { roots, childrenOf } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const match = (c: Category) => !q || c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q);
    const visible = new Set(all.filter(match).map((c) => c.id));
    // Keep ancestors visible when a child matches.
    all.forEach((c) => {
      if (visible.has(c.id) && c.parent_id) visible.add(c.parent_id);
    });
    const kids = new Map<string | null, Category[]>();
    all.filter((c) => visible.has(c.id)).forEach((c) => {
      const list = kids.get(c.parent_id) ?? [];
      list.push(c);
      kids.set(c.parent_id, list);
    });
    return { roots: kids.get(null) ?? [], childrenOf: (id: string) => kids.get(id) ?? [] };
  }, [all, search]);

  const rootOf = (id: string): Category | undefined => {
    let cur = all.find((c) => c.id === id);
    while (cur?.parent_id) cur = all.find((c) => c.id === cur!.parent_id);
    return cur;
  };

  const save = useMutation({
    mutationFn: async (f: FormState) => {
      const parent = f.mode === 'create' ? f.parent : null;
      const root = parent ? rootOf(parent.id) ?? parent : undefined;
      const mainCategory = f.mode === 'create'
        ? (root ? root.slug : slugify(f.slug))
        : (f.mode === 'edit' && f.category.parent_id ? (rootOf(f.category.parent_id)?.slug ?? f.slug.trim()) : f.slug.trim());
      if (f.mode === 'create') {
        const { error } = await supabase.from('categories').insert({
          name: f.name.trim(),
          slug: f.slug.trim(),
          description: f.description.trim() || null,
          parent_id: parent?.id ?? null,
          is_active: f.is_active,
          display_order: parseInt(f.display_order || '0', 10) || 0,
          main_category: mainCategory,
          metadata: { field_schema: [], icon: f.icon || 'Package', is_grouping_only: false },
        });
        if (error) throw error;
      } else {
        const c = f.category;
        const { error } = await supabase.from('categories').update({
          name: f.name.trim(),
          slug: f.slug.trim(),
          description: f.description.trim() || null,
          is_active: f.is_active,
          display_order: parseInt(f.display_order || '0', 10) || 0,
          main_category: mainCategory,
          metadata: { ...(c.metadata || {}), icon: f.icon || c.metadata?.icon || 'Package' },
        }).eq('id', c.id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      invalidate();
      setForm(null);
      show('success', 'Category saved');
    },
    onError: (e: Error) => show('error', e.message || 'Failed to save category'),
  });

  const doDelete = async (c: Category) => {
    try {
      const deps = await checkDependencies(c.id);
      if (deps.childCategories + deps.unifiedProducts + deps.brands > 0) {
        Alert.alert(
          'Cannot delete',
          `"${c.name}" has dependencies: ${deps.childCategories} subcategorie(s), ${deps.unifiedProducts} product(s), ${deps.brands} brand(s).`,
        );
        return;
      }
      const { error } = await supabase.from('categories').delete().eq('id', c.id);
      if (error) throw error;
      invalidate();
      show('success', `Category "${c.name}" deleted`);
    } catch (e) {
      show('error', (e as Error).message || 'Failed to delete category');
    }
  };

  const confirmDelete = (c: Category) =>
    Alert.alert('Delete Category', `Delete "${c.name}"? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => doDelete(c) },
    ]);

  const renderRow = (c: Category, depth: number) => {
    const kids = childrenOf(c.id);
    const open = expanded[c.id] ?? !!search;
    return (
      <View key={c.id}>
        <View style={[styles.row, depth > 0 && { marginLeft: spacing.lg * Math.min(depth, 3) }]}>
          {kids.length > 0 ? (
            <Pressable hitSlop={8} onPress={() => setExpanded((e) => ({ ...e, [c.id]: !open }))}>
              <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={16} color={colors.textMuted} />
            </Pressable>
          ) : (
            <View style={{ width: 16 }} />
          )}
          <View style={{ flex: 1 }}>
            <View style={styles.rowTop}>
              <Text style={styles.rowName} numberOfLines={1}>{c.name}</Text>
              <View style={[styles.badge, c.is_active ? styles.badgeOn : styles.badgeOff]}>
                <Text style={styles.badgeText}>{c.is_active ? 'Active' : 'Inactive'}</Text>
              </View>
            </View>
            <Text style={styles.rowSub}>
              {c.slug}{kids.length > 0 ? ` · ${kids.length} sub` : ''}{c.main_category ? ` · ${c.main_category}` : ''}
            </Text>
          </View>
          <View style={styles.actions}>
            <Pressable hitSlop={8} onPress={() => setViewing(c)}>
              <Ionicons name="eye-outline" size={17} color={colors.textMuted} />
            </Pressable>
            <Pressable
              hitSlop={8}
              onPress={() =>
                setForm({ mode: 'create', parent: c, name: '', slug: '', description: '', display_order: '0', is_active: true, icon: 'Package' })
              }
            >
              <Ionicons name="add-circle-outline" size={17} color={colors.textMuted} />
            </Pressable>
            <Pressable
              hitSlop={8}
              onPress={() =>
                setForm({
                  mode: 'edit', category: c, name: c.name, slug: c.slug,
                  description: c.description ?? '', display_order: `${c.display_order ?? 0}`,
                  is_active: c.is_active, icon: c.metadata?.icon ?? 'Package',
                })
              }
            >
              <Ionicons name="create-outline" size={17} color={colors.textMuted} />
            </Pressable>
            <Pressable hitSlop={8} onPress={() => confirmDelete(c)}>
              <Ionicons name="trash-outline" size={17} color={colors.destructive} />
            </Pressable>
          </View>
        </View>
        {open && kids.map((k) => renderRow(k, depth + 1))}
      </View>
    );
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Categories' }} />
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Categories</Text>
          <Text style={styles.subtitle}>Manage the product category tree</Text>
        </View>
        <Pressable
          style={styles.addBtn}
          onPress={() => setForm({ mode: 'create', parent: null, name: '', slug: '', description: '', display_order: '0', is_active: true, icon: 'Package' })}
        >
          <Ionicons name="add" size={18} color={colors.textOnPrimary} />
          <Text style={styles.addBtnText}>Add</Text>
        </Pressable>
      </View>

      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={16} color={colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search categories…"
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {cats.isLoading ? (
        <LoadingState label="Loading categories…" />
      ) : roots.length === 0 ? (
        <EmptyState title="No categories" hint='Click "Add" to create one.' />
      ) : (
        roots.map((r) => renderRow(r, 0))
      )}

      {/* View sheet */}
      <Modal visible={!!viewing} transparent animationType="fade" onRequestClose={() => setViewing(null)}>
        <Pressable style={styles.backdrop} onPress={() => setViewing(null)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{viewing?.name}</Text>
            {([
              ['slug', viewing?.slug || '—'],
              ['parent', viewing?.parent_id ? all.find((c) => c.id === viewing.parent_id)?.name ?? '—' : 'Top level'],
              ['main category', viewing?.main_category || '—'],
              ['display order', `${viewing?.display_order ?? 0}`],
              ['icon', viewing?.metadata?.icon || 'Package'],
              ['fields', `${(viewing?.metadata?.field_schema ?? []).length} field(s)`],
              ['status', viewing?.is_active ? 'Active' : 'Inactive'],
            ] as [string, string][]).map(([k, v]) => (
              <View key={k} style={styles.sheetRow}>
                <Text style={styles.sheetLabel}>{k}</Text>
                <Text style={styles.sheetValue}>{v}</Text>
              </View>
            ))}
            {!!viewing?.description && <Text style={styles.sheetDesc}>{viewing.description}</Text>}
            <Text style={styles.note}>Field schema editing is available on the web admin.</Text>
          </View>
        </Pressable>
      </Modal>

      {/* Create / Edit modal */}
      <Modal visible={!!form} transparent animationType="fade" onRequestClose={() => setForm(null)}>
        <Pressable style={styles.backdrop} onPress={() => setForm(null)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.sheetTitle}>
                {form?.mode === 'edit' ? `Edit ${form.category.name}` : form?.parent ? `Add subcategory under ${form.parent.name}` : 'Add Category'}
              </Text>
              <Text style={styles.fieldLabel}>Name *</Text>
              <TextInput
                style={styles.input}
                value={form?.name}
                onChangeText={(t) => setForm((f) => f && { ...f, name: t, slug: f.mode === 'create' ? slugify(t) : f.slug })}
                placeholder="e.g. Door Frames"
                placeholderTextColor={colors.textMuted}
              />
              <Text style={styles.fieldLabel}>Slug *</Text>
              <TextInput
                style={styles.input}
                value={form?.slug}
                onChangeText={(t) => setForm((f) => f && { ...f, slug: t.toLowerCase() })}
                autoCapitalize="none"
                placeholderTextColor={colors.textMuted}
              />
              <Text style={styles.fieldLabel}>Description</Text>
              <TextInput
                style={[styles.input, styles.inputMulti]}
                value={form?.description}
                onChangeText={(t) => setForm((f) => f && { ...f, description: t })}
                multiline
                placeholderTextColor={colors.textMuted}
              />
              <Text style={styles.fieldLabel}>Icon (Lucide name)</Text>
              <TextInput
                style={styles.input}
                value={form?.icon}
                onChangeText={(t) => setForm((f) => f && { ...f, icon: t })}
                placeholder="Package"
                placeholderTextColor={colors.textMuted}
              />
              <Text style={styles.fieldLabel}>Display order</Text>
              <TextInput
                style={styles.input}
                value={form?.display_order}
                onChangeText={(t) => setForm((f) => f && { ...f, display_order: t.replace(/[^0-9]/g, '') })}
                keyboardType="number-pad"
                placeholderTextColor={colors.textMuted}
              />
              <View style={styles.switchRow}>
                <Text style={styles.fieldLabel}>Active</Text>
                <Switch value={form?.is_active ?? true} onValueChange={(v) => setForm((f) => f && { ...f, is_active: v })} />
              </View>
              <View style={styles.formActions}>
                <Button title="Cancel" variant="secondary" onPress={() => setForm(null)} />
                <Button
                  title={save.isPending ? 'Saving…' : 'Save'}
                  onPress={() => form && save.mutate(form)}
                  disabled={save.isPending || !form?.name.trim() || !form?.slug.trim()}
                />
              </View>
            </ScrollView>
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
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.sm, marginBottom: spacing.sm,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowName: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  rowSub: { ...typography.caption, color: colors.textMuted },
  badge: { borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2 },
  badgeOn: { backgroundColor: colors.successSoft },
  badgeOff: { backgroundColor: colors.background },
  badgeText: { ...typography.caption, fontSize: 11, fontWeight: '600', color: colors.text },
  actions: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    padding: spacing.md, maxHeight: '85%',
  },
  sheetTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.sm },
  sheetRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  sheetLabel: { ...typography.caption, color: colors.textMuted, textTransform: 'capitalize' },
  sheetValue: { ...typography.body, color: colors.text, flexShrink: 1, textAlign: 'right' },
  sheetDesc: { ...typography.body, color: colors.textMuted, marginTop: spacing.sm },
  note: { ...typography.caption, color: colors.textMuted, fontStyle: 'italic', marginTop: spacing.sm },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm, marginBottom: 4 },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: 9, color: colors.text, backgroundColor: colors.background,
  },
  inputMulti: { minHeight: 70, textAlignVertical: 'top' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.sm },
});

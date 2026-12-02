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
import { countries, statesByCountry } from '@/features/auth/registerData';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/products/Cities.tsx + components/admin/products/cities/*
// — `cities` table CRUD. Country/state selectors use the same location data as
// web lib/location-data.ts (via features/auth/registerData). Delete = hard delete.

type City = {
  id: string;
  name: string;
  state: string | null;
  country: string;
  slug: string;
  is_active: boolean;
  created_at: string;
  metadata?: Record<string, unknown> | null;
};

type CityForm = { id?: string; name: string; state: string; country: string; slug: string; is_active: boolean };

const slugify = (t: string) => t.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

function useCities() {
  return useQuery({
    queryKey: ['admin-cities'],
    queryFn: async () => {
      const { data, error } = await supabase.from('cities').select('*').order('name');
      if (error) throw error;
      return (data ?? []) as City[];
    },
  });
}

function ChipSelect({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
      {options.map((o) => (
        <Pressable key={o} style={[styles.chip, value === o && styles.chipOn]} onPress={() => onChange(o)}>
          <Text style={[styles.chipText, value === o && styles.chipTextOn]}>{o}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export default function AdminCitiesScreen() {
  const queryClient = useQueryClient();
  const { show } = useToast();
  const cities = useCities();
  const [form, setForm] = useState<CityForm | null>(null);
  const [viewing, setViewing] = useState<City | null>(null);
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin-cities'] });

  const states = useMemo(
    () => (form ? statesByCountry[form.country] ?? [] : []),
    [form],
  );

  const save = useMutation({
    mutationFn: async (f: CityForm) => {
      const payload = {
        name: f.name.trim(),
        state: f.state || null,
        country: f.country,
        slug: f.slug.trim(),
        is_active: f.is_active,
      };
      const { error } = f.id
        ? await supabase.from('cities').update(payload).eq('id', f.id)
        : await supabase.from('cities').insert(payload);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      setForm(null);
      show('success', 'City saved');
    },
    onError: (e: Error) => show('error', e.message || 'Failed to save city'),
  });

  const doDelete = async (city: City) => {
    const { error } = await supabase.from('cities').delete().eq('id', city.id);
    if (error) show('error', error.message || 'Failed to delete city');
    else {
      invalidate();
      show('success', 'City deleted');
    }
  };

  const confirmDelete = (city: City) =>
    Alert.alert('Delete City', `Are you sure you want to delete "${city.name}"? This action cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => doDelete(city) },
    ]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Cities' }} />
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Cities</Text>
          <Text style={styles.subtitle}>Manage delivery cities and coverage areas</Text>
        </View>
        <Pressable
          style={styles.addBtn}
          onPress={() => setForm({ name: '', state: '', country: 'Nigeria', slug: '', is_active: true })}
        >
          <Ionicons name="add" size={18} color={colors.textOnPrimary} />
          <Text style={styles.addBtnText}>Add City</Text>
        </Pressable>
      </View>

      {cities.isLoading ? (
        <LoadingState label="Loading cities…" />
      ) : (cities.data ?? []).length === 0 ? (
        <EmptyState title="No cities" hint='Click "Add City" to create one.' />
      ) : (
        (cities.data ?? []).map((c) => (
          <View key={c.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <View style={styles.rowTop}>
                <Text style={styles.rowName}>{c.name}</Text>
                <View style={[styles.badge, c.is_active ? styles.badgeOn : styles.badgeOff]}>
                  <Text style={styles.badgeText}>{c.is_active ? 'Active' : 'Inactive'}</Text>
                </View>
              </View>
              <Text style={styles.rowSub}>{c.state || '—'} · {c.country}</Text>
              <Text style={styles.rowMeta}>{c.slug} · {new Date(c.created_at).toLocaleDateString()}</Text>
            </View>
            <View style={styles.actions}>
              <Pressable hitSlop={8} onPress={() => setViewing(c)}>
                <Ionicons name="eye-outline" size={18} color={colors.textMuted} />
              </Pressable>
              <Pressable
                hitSlop={8}
                onPress={() =>
                  setForm({ id: c.id, name: c.name, state: c.state ?? '', country: c.country, slug: c.slug, is_active: c.is_active })
                }
              >
                <Ionicons name="create-outline" size={18} color={colors.textMuted} />
              </Pressable>
              <Pressable hitSlop={8} onPress={() => confirmDelete(c)}>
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
            {([
              ['state', viewing?.state || '—'],
              ['country', viewing?.country || '—'],
              ['slug', viewing?.slug || '—'],
              ['status', viewing?.is_active ? 'Active' : 'Inactive'],
              ['created', viewing ? new Date(viewing.created_at).toLocaleString() : '—'],
            ] as [string, string][]).map(([k, v]) => (
              <View key={k} style={styles.sheetRow}>
                <Text style={styles.sheetLabel}>{k}</Text>
                <Text style={styles.sheetValue}>{v}</Text>
              </View>
            ))}
          </View>
        </Pressable>
      </Modal>

      {/* Add / Edit modal */}
      <Modal visible={!!form} transparent animationType="fade" onRequestClose={() => setForm(null)}>
        <Pressable style={styles.backdrop} onPress={() => setForm(null)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.sheetTitle}>{form?.id ? 'Edit City' : 'Add New City'}</Text>
              <Text style={styles.fieldLabel}>Name</Text>
              <TextInput
                style={styles.input}
                value={form?.name}
                onChangeText={(t) => setForm((f) => f && { ...f, name: t, slug: slugify(t) })}
                placeholder="e.g. Ibadan"
                placeholderTextColor={colors.textMuted}
              />
              <Text style={styles.fieldLabel}>Country</Text>
              <ChipSelect
                options={[...countries]}
                value={form?.country ?? 'Nigeria'}
                onChange={(c) => setForm((f) => f && { ...f, country: c, state: '' })}
              />
              <Text style={styles.fieldLabel}>State</Text>
              {states.length > 0 ? (
                <ChipSelect
                  options={states}
                  value={form?.state ?? ''}
                  onChange={(s) => setForm((f) => f && { ...f, state: s })}
                />
              ) : (
                <TextInput
                  style={styles.input}
                  value={form?.state}
                  onChangeText={(t) => setForm((f) => f && { ...f, state: t })}
                  placeholder="State / region"
                  placeholderTextColor={colors.textMuted}
                />
              )}
              <Text style={styles.fieldLabel}>Slug</Text>
              <TextInput
                style={styles.input}
                value={form?.slug}
                onChangeText={(t) => setForm((f) => f && { ...f, slug: t })}
                autoCapitalize="none"
                placeholderTextColor={colors.textMuted}
              />
              <View style={styles.switchRow}>
                <Text style={styles.fieldLabel}>Active</Text>
                <Switch value={form?.is_active ?? true} onValueChange={(v) => setForm((f) => f && { ...f, is_active: v })} />
              </View>
              <View style={styles.formActions}>
                <Button title="Cancel" variant="secondary" onPress={() => setForm(null)} />
                <Button
                  title={save.isPending ? 'Saving…' : form?.id ? 'Save Changes' : 'Add City'}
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
  row: {
    flexDirection: 'row', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.sm, marginBottom: spacing.sm,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowName: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  rowSub: { ...typography.caption, color: colors.textMuted },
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
  sheetRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  sheetLabel: { ...typography.caption, color: colors.textMuted, textTransform: 'capitalize' },
  sheetValue: { ...typography.body, color: colors.text },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm, marginBottom: 4 },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: 9, color: colors.text, backgroundColor: colors.background,
  },
  chips: { flexGrow: 0 },
  chip: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: 6, marginRight: 6, backgroundColor: colors.background,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.textMuted },
  chipTextOn: { color: colors.textOnPrimary, fontWeight: '600' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.sm },
});

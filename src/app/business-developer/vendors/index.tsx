import React, { useMemo, useState } from 'react';
import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/AuthContext';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { useToast } from '@/components/Toast';
import { useBizDevVendors, type AssignedVendor } from '@/features/bizdev/queries';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/bizdev/Vendors.tsx — assigned-vendor table with search,
// location filter, status badges, product counts, view-details modal, and
// the Onboard Vendor CTA.
export default function BizDevVendorsScreen() {
  const { user } = useAuth();
  const query = useBizDevVendors(user?.id);
  const [search, setSearch] = useState('');
  const [location, setLocation] = useState('all');
  const [selected, setSelected] = useState<AssignedVendor | null>(null);
  const { show } = useToast();
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState<Record<string, string>>({});
  const [editableFields, setEditableFields] = useState<string[]>([]);
  const [resending, setResending] = useState(false);

  // Web parity: actions on each vendor — resend activation email via the
  // same edge function, contact via mailto, manage products link, and a
  // permission-gated edit form (bizdev_field_permissions).
  const resendActivation = async (v: any) => {
    if (!v.userId) return;
    setResending(true);
    try {
      const { data, error } = await supabase.functions.invoke('resend-vendor-activation', {
        body: { vendorUserId: v.userId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      show('success', `Activation email sent to ${v.contactEmail || 'vendor email'}`);
    } catch (e: any) {
      show('error', e?.message || 'Failed to send activation email');
    } finally {
      setResending(false);
    }
  };

  const openEdit = async (v: any) => {
    const { data: perms } = await (supabase.from as any)('bizdev_field_permissions')
      .select('field_key, visible_to_bizdev');
    const allowed = new Set(
      (perms || []).filter((p: any) => p.visible_to_bizdev).map((p: any) => p.field_key),
    );
    const fields = ['business_name', 'contact_person', 'contact_phone', 'contact_email', 'business_category', 'city', 'state']
      .filter((f) => allowed.size === 0 || allowed.has(f));
    setEditableFields(fields);
    setEditForm({
      business_name: v.businessName || '',
      contact_person: v.contactPerson || '',
      contact_phone: v.contactPhone || '',
      contact_email: v.contactEmail || '',
      business_category: v.businessCategory || '',
      city: v.city || '',
      state: v.state || '',
    });
    setEditOpen(true);
  };

  const saveEdit = useMutation({
    mutationFn: async () => {
      const payload = Object.fromEntries(
        editableFields.map((k) => [k, editForm[k]?.trim() || null]),
      );
      const { error } = await supabase
        .from('vendor_profiles')
        .update({ ...payload, updated_at: new Date().toISOString() } as any)
        .eq('id', selected!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      show('success', 'Vendor updated successfully');
      queryClient.invalidateQueries({ queryKey: ['bizdev-vendors'] });
      setEditOpen(false);
    },
    onError: (e: any) => show('error', e?.message || 'Failed to update vendor'),
  });

  const vendors = useMemo(() => query.data ?? [], [query.data]);
  const locations = useMemo(
    () => [...new Set(vendors.map((v) => v.state).filter(Boolean))].sort() as string[],
    [vendors]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vendors.filter((v) => {
      const match =
        !q ||
        v.businessName.toLowerCase().includes(q) ||
        (v.contactEmail || '').toLowerCase().includes(q) ||
        (v.businessCategory || '').toLowerCase().includes(q);
      return match && (location === 'all' || v.state === location);
    });
  }, [vendors, search, location]);

  if (query.isLoading) return <LoadingState label="Loading vendors…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'My Vendors' }} />
      <View style={styles.headRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>My Vendors</Text>
          <Text style={styles.subtitle}>Manage vendors assigned to you</Text>
        </View>
        <Pressable
          style={styles.onboardBtn}
          onPress={() => router.push('/business-developer/vendors/onboard' as never)}
        >
          <Ionicons name="person-add-outline" size={16} color={colors.textOnPrimary} />
          <Text style={styles.onboardText}>Onboard</Text>
        </Pressable>
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search vendors..."
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {locations.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters}>
          {['all', ...locations].map((l) => (
            <Pressable
              key={l}
              style={[styles.chip, location === l && styles.chipActive]}
              onPress={() => setLocation(l)}
            >
              <Text style={[styles.chipText, location === l && styles.chipTextActive]}>
                {l === 'all' ? 'All locations' : l}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      {filtered.length === 0 ? (
        <View>
          <EmptyState title="No vendors found" hint="Vendors you onboard will appear here." />
          {!search && location === 'all' ? (
            <Pressable
              style={[styles.onboardBtn, { alignSelf: 'center', marginTop: spacing.sm }]}
              onPress={() => router.push('/business-developer/vendors/onboard' as never)}
            >
              <Ionicons name="person-add-outline" size={16} color={colors.textOnPrimary} />
              <Text style={styles.onboardText}>Onboard First Vendor</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        filtered.map((v) => (
          <Pressable key={v.id} style={styles.card} onPress={() => setSelected(v)}>
            <View style={styles.cardTop}>
              <View style={{ flex: 1, marginRight: spacing.sm }}>
                <Text style={styles.cardTitle} numberOfLines={1}>{v.businessName}</Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {v.businessCategory || '—'} · {[v.city, v.state].filter(Boolean).join(', ') || '—'}
                </Text>
              </View>
              <StatusBadge status={v.verificationStatus} />
            </View>
            <View style={styles.cardBottom}>
              <Text style={styles.meta}>
                {v.productCount} products · Onboarded {formatDate(v.assignedAt || v.createdAt)}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
            </View>
          </Pressable>
        ))
      )}

      {/* Web parity: VendorDetailModal */}
      <Modal visible={!!selected} animationType="slide" transparent onRequestClose={() => setSelected(null)}>
        <View style={styles.sheetWrap}>
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle} numberOfLines={1}>{selected?.businessName}</Text>
              <Pressable onPress={() => setSelected(null)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>
            <ScrollView>
              {selected ? (
                <>
                  <Detail label="Vendor ID" value={selected.vendorId || '—'} />
                  <Detail label="Category" value={selected.businessCategory || '—'} />
                  <Detail label="Contact person" value={selected.contactPerson || '—'} />
                  <Detail label="Email" value={selected.contactEmail || '—'} />
                  <Detail label="Phone" value={selected.contactPhone || '—'} />
                  <Detail label="Address" value={selected.address || '—'} />
                  <Detail
                    label="Location"
                    value={[selected.city, selected.state, selected.country].filter(Boolean).join(', ') || '—'}
                  />
                  <Detail label="Registration no." value={selected.registrationNumber || '—'} />
                  <Detail label="Tax ID" value={selected.taxId || selected.taxNumber || '—'} />
                  <Detail label="Status" value={selected.verificationStatus} />
                  <Detail label="Products" value={String(selected.productCount)} />
                  <Detail label="Onboarded" value={formatDate(selected.assignedAt || selected.createdAt)} />

                  {/* Web parity: row actions — edit, manage products, resend activation, contact */}
                  <View style={styles.actionsGrid}>
                    <Pressable style={styles.actionBtn} onPress={() => openEdit(selected)}>
                      <Ionicons name="create-outline" size={15} color={colors.primary} />
                      <Text style={styles.actionText}>Edit Vendor</Text>
                    </Pressable>
                    <Pressable
                      style={styles.actionBtn}
                      onPress={() => {
                        setSelected(null);
                        router.push(`/business-developer/products?vendor=${selected.userId}` as never);
                      }}
                    >
                      <Ionicons name="cube-outline" size={15} color={colors.primary} />
                      <Text style={styles.actionText}>Manage Products</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.actionBtn, (resending || !selected.userId) && { opacity: 0.5 }]}
                      disabled={resending || !selected.userId}
                      onPress={() => resendActivation(selected)}
                    >
                      <Ionicons name="send-outline" size={15} color={colors.primary} />
                      <Text style={styles.actionText}>
                        {resending ? 'Sending…' : 'Resend Activation'}
                      </Text>
                    </Pressable>
                    <Pressable
                      style={[styles.actionBtn, !selected.contactEmail && { opacity: 0.5 }]}
                      disabled={!selected.contactEmail}
                      onPress={() =>
                        Linking.openURL(
                          `mailto:${selected.contactEmail}?subject=${encodeURIComponent('ShieldVase Marketplace — Vendor Communication')}`,
                        )
                      }
                    >
                      <Ionicons name="chatbox-outline" size={15} color={colors.primary} />
                      <Text style={styles.actionText}>Contact Vendor</Text>
                    </Pressable>
                  </View>
                </>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Web parity: EditVendorModal — fields gated by bizdev_field_permissions */}
      <Modal visible={editOpen} animationType="slide" transparent onRequestClose={() => setEditOpen(false)}>
        <View style={styles.sheetWrap}>
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle} numberOfLines={1}>Edit Vendor</Text>
              <Pressable onPress={() => setEditOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>
            <ScrollView>
              {editableFields.length === 0 ? (
                <Text style={styles.meta}>No fields are editable for your account.</Text>
              ) : (
                editableFields.map((key) => (
                  <View key={key} style={styles.fieldWrap}>
                    <Text style={styles.fieldLabel}>
                      {key.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')}
                    </Text>
                    <TextInput
                      style={styles.fieldInput}
                      value={editForm[key] ?? ''}
                      onChangeText={(t) => setEditForm((f) => ({ ...f, [key]: t }))}
                      placeholderTextColor={colors.textFaint}
                    />
                  </View>
                ))
              )}
              <Pressable
                style={[styles.saveBtn, saveEdit.isPending && { opacity: 0.6 }]}
                disabled={saveEdit.isPending || editableFields.length === 0}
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

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  onboardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  onboardText: { ...typography.caption, color: colors.textOnPrimary, fontWeight: '600' },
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
  filters: { marginTop: spacing.sm },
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
  chipText: { ...typography.caption, color: colors.textMuted },
  chipTextActive: { color: colors.textOnPrimary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  sheetWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: spacing.md,
    maxHeight: '85%',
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
  fieldWrap: { marginTop: spacing.sm },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginBottom: 4 },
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
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    alignItems: 'center',
    paddingVertical: spacing.md,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  saveBtnText: { ...typography.bodyStrong, color: colors.textOnPrimary },
});

import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/AuthContext';
import { useVendorGroupBuys, useVendorProducts } from '@/features/vendor/queries';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { useToast } from '@/components/Toast';
import { Button } from '@/components/Button';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/vendor/GroupBuy.tsx — header, search, Active/Completed/
// Expired tabs. Cards show product, discount, target/current quantity and
// participant counts (paid = active|completed participant status).
const TABS = ['active', 'completed', 'expired'] as const;
const MOUNTED_AT = Date.now();

export default function VendorGroupBuyScreen() {
  const { user } = useAuth();
  const query = useVendorGroupBuys(user?.id);
  const productsQuery = useVendorProducts(user?.id);
  const queryClient = useQueryClient();
  const { show } = useToast();
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    product_id: '', title: '', description: '', target_quantity: '', discount_percentage: '',
    end_date: '', min_participants: '', payment_plan: 'full_payment', unit_of_measurement: 'bags',
  });

  const create = useMutation({
    mutationFn: async () => {
      const product = (productsQuery.data ?? []).find((p) => p.id === form.product_id);
      if (!product) throw new Error('Select a product');
      if (!form.title.trim()) throw new Error('Title is required');
      const original = Number(product.price || 0);
      const discount = Number(form.discount_percentage || 0);
      const { error } = await supabase.from('group_buys').insert({
        vendor_id: user!.id,
        product_id: form.product_id,
        title: form.title.trim(),
        description: form.description.trim() || null,
        target_quantity: parseInt(form.target_quantity, 10) || 0,
        discount_percentage: discount,
        original_price: original,
        group_buy_price: discount > 0 ? original * (1 - discount / 100) : original,
        end_date: form.end_date,
        min_participants: parseInt(form.min_participants, 10) || 2,
        payment_plan: form.payment_plan,
        unit_of_measurement: form.unit_of_measurement,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      show('success', 'Group buy created successfully');
      queryClient.invalidateQueries({ queryKey: ['vendor-group-buys'] });
      setCreateOpen(false);
    },
    onError: (e: any) => show('error', e?.message || 'Failed to create group buy'),
  });
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<(typeof TABS)[number]>('active');

  const deals = useMemo(() => query.data ?? [], [query.data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deals.filter((d) => {
      const expired = new Date(d.end_date).getTime() < MOUNTED_AT;
      let matchesTab = false;
      if (tab === 'active') matchesTab = d.status === 'active' && !expired;
      else if (tab === 'completed') matchesTab = d.status === 'completed';
      else matchesTab = expired || d.status === 'expired';
      if (!matchesTab) return false;
      return !q || d.product_name.toLowerCase().includes(q);
    });
  }, [deals, search, tab]);

  if (query.isLoading) return <LoadingState label="Loading group buys…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Group Buy Deals' }} />
      <Text style={styles.title}>Group Buy Deals</Text>
      <Text style={styles.subtitle}>View group buy deals available for your products</Text>
      <Button title="+ Create Group Buy" size="sm" onPress={() => setCreateOpen(true)} />

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search group buys..."
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <View style={styles.tabs}>
        {TABS.map((t) => (
          <Pressable
            key={t}
            style={[styles.tab, tab === t && styles.tabActive]}
            onPress={() => setTab(t)}
          >
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
              {t[0].toUpperCase() + t.slice(1)}
            </Text>
          </Pressable>
        ))}
      </View>

      {filtered.length === 0 ? (
        <EmptyState title="No group buys" hint={`No ${tab} group buy deals found.`} />
      ) : (
        filtered.map((d) => (
          <View key={d.id} style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.cardTitle} numberOfLines={1}>
                {d.product_name}
              </Text>
              <StatusBadge status={d.status} />
            </View>
            <View style={styles.row}>
              {d.discount_percentage != null ? (
                <Text style={styles.meta}>Discount {d.discount_percentage}%</Text>
              ) : null}
              {d.target_quantity != null ? (
                <Text style={styles.meta}>
                  {d.current_quantity ?? 0}/{d.target_quantity} units
                </Text>
              ) : null}
            </View>
            <View style={styles.row}>
              <Text style={styles.meta}>
                {d.paidParticipants}/{d.totalParticipants} participants paid
              </Text>
              <Text style={styles.meta}>Ends {formatDate(d.end_date)}</Text>
            </View>
          </View>
        ))
      )}

      <Modal visible={createOpen} animationType="slide" transparent onRequestClose={() => setCreateOpen(false)}>
        <View style={styles.sheetWrap}>
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>Create Group Buy</Text>
              <Pressable onPress={() => setCreateOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ gap: spacing.sm }}>
              <Text style={styles.fieldLabel}>Product *</Text>
              {(productsQuery.data ?? []).map((p) => (
                <Pressable
                  key={p.id}
                  style={[styles.pickRow, form.product_id === p.id && styles.pickRowActive]}
                  onPress={() => setForm({ ...form, product_id: p.id })}
                >
                  <Text style={styles.pickText} numberOfLines={1}>{p.name}</Text>
                  {p.price != null && <Text style={styles.meta}>{"₦" + p.price.toLocaleString()}</Text>}
                </Pressable>
              ))}
              <Text style={styles.fieldLabel}>Title *</Text>
              <TextInput style={styles.input} value={form.title} onChangeText={(v) => setForm({ ...form, title: v })} placeholder="Deal title" />
              <Text style={styles.fieldLabel}>Description</Text>
              <TextInput style={styles.input} value={form.description} onChangeText={(v) => setForm({ ...form, description: v })} placeholder="Optional" />
              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Target qty *</Text>
                  <TextInput style={styles.input} value={form.target_quantity} onChangeText={(v) => setForm({ ...form, target_quantity: v })} keyboardType="numeric" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Discount %</Text>
                  <TextInput style={styles.input} value={form.discount_percentage} onChangeText={(v) => setForm({ ...form, discount_percentage: v })} keyboardType="numeric" />
                </View>
              </View>
              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Min participants</Text>
                  <TextInput style={styles.input} value={form.min_participants} onChangeText={(v) => setForm({ ...form, min_participants: v })} keyboardType="numeric" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>End date (YYYY-MM-DD) *</Text>
                  <TextInput style={styles.input} value={form.end_date} onChangeText={(v) => setForm({ ...form, end_date: v })} placeholder="2025-12-31" />
                </View>
              </View>
              <Text style={styles.fieldLabel}>Unit of measurement</Text>
              <View style={styles.chipWrap}>
                {['bags', '25kg_bag', '50kg_bag', 'ton', 'unit'].map((u) => (
                  <Pressable key={u} style={[styles.chip, form.unit_of_measurement === u && styles.chipActive]} onPress={() => setForm({ ...form, unit_of_measurement: u })}>
                    <Text style={[styles.chipText, form.unit_of_measurement === u && styles.chipTextActive]}>{u}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.fieldLabel}>Payment plan</Text>
              <View style={styles.chipWrap}>
                {['full_payment', 'installment'].map((pl) => (
                  <Pressable key={pl} style={[styles.chip, form.payment_plan === pl && styles.chipActive]} onPress={() => setForm({ ...form, payment_plan: pl })}>
                    <Text style={[styles.chipText, form.payment_plan === pl && styles.chipTextActive]}>{pl.replace('_', ' ')}</Text>
                  </Pressable>
                ))}
              </View>
              <Button title="Create deal" onPress={() => create.mutate()} loading={create.isPending} />
            </ScrollView>
          </View>
        </View>
      </Modal>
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
  tabs: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  tab: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    backgroundColor: colors.surface,
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { ...typography.caption, color: colors.textMuted },
  tabTextActive: { color: colors.textOnPrimary },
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
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  meta: { ...typography.caption, color: colors.textMuted },
  sheetWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, padding: spacing.lg, maxHeight: '88%' },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  sheetTitle: { ...typography.h3, color: colors.text },
  fieldLabel: { ...typography.caption, color: colors.textMuted },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, ...typography.body, color: colors.text },
  row2: { flexDirection: 'row', gap: spacing.sm },
  pickRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.sm },
  pickRowActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  pickText: { ...typography.bodyStrong, fontSize: 13, color: colors.text, flex: 1 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: { paddingVertical: 6, paddingHorizontal: spacing.sm, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.textMuted },
  chipTextActive: { color: colors.textOnPrimary, fontWeight: '600' },
});


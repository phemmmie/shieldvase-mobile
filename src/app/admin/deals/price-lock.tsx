import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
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
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: components/admin/deals/PriceLockAdminList — deals (locked qty
// from deposit_paid/fully_paid only), participants, reservations
// (release_price_lock_reservation RPC).

const PL_STATUSES = ['all', 'active', 'completed', 'cancelled', 'expired'] as const;
const R_FILTERS = ['all', 'active', 'expiring_soon', 'expired'] as const;

const timeLeft = (end: string | null, now: number) => {
  if (!end) return '—';
  const ms = new Date(end).getTime() - now;
  if (ms <= 0) return 'Expired';
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  return d > 0 ? `${d}d ${h}h` : `${h}h`;
};

export default function PriceLockManagementScreen() {
  const { show } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'deals' | 'participants' | 'reservations'>('deals');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [rFilter, setRFilter] = useState<(typeof R_FILTERS)[number]>('active');
  const [rSearch, setRSearch] = useState('');

  const dealsQuery = useQuery({
    queryKey: ['admin-price-locks'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('price_locks')
        .select(`*, vendor_products!inner(unified_products(name))`)
        .order('created_at', { ascending: false });
      if (error) throw error;
      const vendorIds = [...new Set(data?.map((pl: any) => pl.vendor_id) || [])] as string[];
      const { data: vendorProfiles } = vendorIds.length
        ? await supabase.from('vendor_profiles').select('user_id, business_name').in('user_id', vendorIds)
        : { data: [] };
      const vendorMap = Object.fromEntries((vendorProfiles || []).map((v: any) => [v.user_id, v]));
      const { data: allParticipants } = await supabase
        .from('price_lock_participants')
        .select('price_lock_id, locked_quantity, payment_status');
      const lockedMap: Record<string, number> = {};
      (allParticipants || []).forEach((p: any) => {
        if (p.payment_status === 'deposit_paid' || p.payment_status === 'fully_paid') {
          lockedMap[p.price_lock_id] = (lockedMap[p.price_lock_id] || 0) + (Number(p.locked_quantity) || 0);
        }
      });
      return (data ?? []).map((pl: any) => ({
        ...pl,
        vendor_profile: vendorMap[pl.vendor_id],
        actual_locked_quantity: lockedMap[pl.id] || 0,
      }));
    },
  });

  const participantsQuery = useQuery({
    queryKey: ['admin-price-lock-participants'],
    enabled: tab === 'participants',
    queryFn: async () => {
      const { data, error } = await supabase
        .from('price_lock_participants')
        .select(`*, price_locks(id, title, locked_price, end_date, status, vendor_id, vendor_products!inner(unified_products(name)))`)
        .order('joined_at', { ascending: false });
      if (error) throw error;
      const smeIds = [...new Set(data?.map((p: any) => p.sme_id) || [])] as string[];
      const vendorIds = [...new Set(data?.map((p: any) => p.price_locks?.vendor_id).filter(Boolean) || [])] as string[];
      const [smeRes, vendorRes] = await Promise.all([
        smeIds.length ? supabase.from('sme_profiles').select('user_id, business_name, contact_person').in('user_id', smeIds) : { data: [] },
        vendorIds.length ? supabase.from('vendor_profiles').select('user_id, business_name').in('user_id', vendorIds) : { data: [] },
      ]);
      const smeMap = Object.fromEntries((smeRes.data || []).map((s: any) => [s.user_id, s]));
      const vendorMap = Object.fromEntries((vendorRes.data || []).map((v: any) => [v.user_id, v]));
      return (data ?? []).map((p: any) => ({ ...p, sme_profile: smeMap[p.sme_id], vendor_profile: vendorMap[p.price_locks?.vendor_id] }));
    },
  });

  const reservationsQuery = useQuery({
    queryKey: ['admin-price-lock-reservations'],
    enabled: tab === 'reservations',
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('price_lock_participants')
        .select(`*, price_locks(id, title, locked_price, end_date, vendor_id, vendor_products!inner(unified_products(name)))`)
        .eq('payment_status', 'deposit_paid')
        .is('released_at', null)
        .order('reservation_expires_at', { ascending: true });
      if (error) throw error;
      const smeIds = [...new Set((data || []).map((p: any) => p.sme_id))] as string[];
      const vendorIds = [...new Set((data || []).map((p: any) => p.price_locks?.vendor_id).filter(Boolean))] as string[];
      const [smeRes, vendorRes] = await Promise.all([
        smeIds.length ? supabase.from('sme_profiles').select('user_id, business_name').in('user_id', smeIds) : { data: [] },
        vendorIds.length ? supabase.from('vendor_profiles').select('user_id, business_name').in('user_id', vendorIds) : { data: [] },
      ]);
      const smeMap = Object.fromEntries((smeRes.data || []).map((s: any) => [s.user_id, s]));
      const vendorMap = Object.fromEntries((vendorRes.data || []).map((v: any) => [v.user_id, v]));
      return (data ?? []).map((p: any) => ({ ...p, sme_profile: smeMap[p.sme_id], vendor_profile: vendorMap[p.price_locks?.vendor_id] }));
    },
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin-price-locks'] });

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from('price_locks').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      show('success', 'Status updated');
    },
    onError: () => show('error', 'Failed to update status'),
  });

  const deleteDeal = useMutation({
    mutationFn: async (deal: any) => {
      const { count } = await supabase
        .from('price_lock_participants')
        .select('id', { count: 'exact', head: true })
        .eq('price_lock_id', deal.id)
        .in('payment_status', ['deposit_paid', 'fully_paid']);
      if ((count ?? 0) > 0) throw new Error('Blocked — deal has paid participants');
      const { error } = await supabase.from('price_locks').delete().eq('id', deal.id).select('id');
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      show('success', 'Price lock deal deleted');
    },
    onError: (e: Error) => show('error', e.message || 'Failed to delete deal'),
  });

  const release = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).rpc('release_price_lock_reservation', { p_participant_id: id, p_reason: 'admin_released' });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-price-lock-reservations'] });
      show('success', 'Reservation released');
    },
    onError: (e: Error) => show('error', e.message || 'Failed to release reservation'),
  });

  const deals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (dealsQuery.data ?? []).filter((d: any) =>
      (statusFilter === 'all' || d.status === statusFilter) &&
      (!q || d.title?.toLowerCase().includes(q) || d.vendor_products?.unified_products?.name?.toLowerCase().includes(q)),
    );
  }, [dealsQuery.data, search, statusFilter]);

  const participants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (participantsQuery.data ?? []).filter((p: any) =>
      (statusFilter === 'all' || p.status === statusFilter) &&
      (!q || p.sme_profile?.business_name?.toLowerCase().includes(q) || p.price_locks?.title?.toLowerCase().includes(q)),
    );
  }, [participantsQuery.data, search, statusFilter]);

  const reservations = useMemo(() => {
    const q = rSearch.trim().toLowerCase();
    const now = reservationsQuery.dataUpdatedAt;
    const soon = now + 48 * 3600 * 1000;
    return (reservationsQuery.data ?? []).filter((r: any) => {
      const exp = r.reservation_expires_at ? new Date(r.reservation_expires_at).getTime() : null;
      const state = exp == null ? 'active' : exp < now ? 'expired' : exp < soon ? 'expiring_soon' : 'active';
      return (rFilter === 'all' || state === rFilter) &&
        (!q || r.sme_profile?.business_name?.toLowerCase().includes(q) || r.price_locks?.title?.toLowerCase().includes(q));
    });
  }, [reservationsQuery.data, reservationsQuery.dataUpdatedAt, rFilter, rSearch]);

  const confirmDelete = (d: any) =>
    Alert.alert('Delete Deal', `Delete "${d.title}"? Deals with paid participants are blocked.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteDeal.mutate(d) },
    ]);

  const statusPicker = (d: any) =>
    Alert.alert('Set Status', d.title, [
      ...PL_STATUSES.filter((s) => s !== 'all' && s !== d.status).map((s) => ({
        text: `Set ${s}`,
        onPress: () => setStatus.mutate({ id: d.id, status: s }),
      })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);

  const confirmRelease = (r: any) =>
    Alert.alert(
      'Release Reservation',
      'Release this reservation? The stock goes back to the vendor pool. Deposit refunds are handled separately.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Release', style: 'destructive', onPress: () => release.mutate(r.id) },
      ],
    );

  const searchAndFilter = (
    <>
      <TextInput
        style={styles.input}
        placeholder={tab === 'reservations' ? 'Search SME or deal…' : 'Search title, product or SME…'}
        placeholderTextColor={colors.textMuted}
        value={tab === 'reservations' ? rSearch : search}
        onChangeText={tab === 'reservations' ? setRSearch : setSearch}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
        {(tab === 'reservations' ? R_FILTERS : PL_STATUSES).map((s) => {
          const on = tab === 'reservations' ? rFilter === s : statusFilter === s;
          return (
            <Pressable key={s} style={[styles.chip, on && styles.chipOn]} onPress={() => (tab === 'reservations' ? setRFilter(s as any) : setStatusFilter(s))}>
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{s === 'all' ? 'All' : s.replace(/_/g, ' ')}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </>
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Price Lock Management' }} />
      <Text style={styles.title}>Price Lock Management</Text>
      <Text style={styles.subtitle}>Monitor and manage all price lock deals</Text>

      <View style={styles.tabRow}>
        {(['deals', 'participants', 'reservations'] as const).map((t) => (
          <Pressable key={t} style={[styles.tabBtn, tab === t && styles.tabBtnOn]} onPress={() => setTab(t)}>
            <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>
              {t === 'deals' ? 'Deals' : t === 'participants' ? 'Participants' : 'Reservations'}
            </Text>
          </Pressable>
        ))}
      </View>

      {searchAndFilter}

      {tab === 'deals' && (
        dealsQuery.isLoading ? (
          <LoadingState label="Loading deals…" />
        ) : deals.length === 0 ? (
          <EmptyState title="No price lock deals" hint="Deals created by vendors appear here." />
        ) : (
          deals.map((d: any) => (
            <View key={d.id} style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>{d.title}</Text>
                <Text style={styles.rowSub} numberOfLines={1}>{d.vendor_products?.unified_products?.name} · {d.vendor_profile?.business_name || 'Unknown'}</Text>
                <Text style={styles.rowMeta}>
                  {d.actual_locked_quantity || 0}/{d.total_available_quantity} locked · {formatNaira(d.locked_price)} · {timeLeft(d.end_date, dealsQuery.dataUpdatedAt)} left · ends {d.end_date ? new Date(d.end_date).toLocaleDateString() : '—'}
                </Text>
                <View style={styles.badgeRow}>
                  <View style={[styles.badge, d.status === 'active' ? styles.badgeOn : styles.badgeOff]}>
                    <Text style={[styles.badgeText, d.status === 'active' ? styles.badgeTextOn : styles.badgeTextOff]}>{d.status}</Text>
                  </View>
                  {d.status === 'active' && d.completion_notified_at && (
                    <View style={[styles.badge, styles.badgeInfo]}>
                      <Text style={[styles.badgeText, { color: colors.primary }]}>Ready to complete</Text>
                    </View>
                  )}
                </View>
                <View style={styles.actionRow}>
                  <Pressable style={styles.actionChip} onPress={() => statusPicker(d)}>
                    <Ionicons name="swap-horizontal-outline" size={13} color={colors.primary} />
                    <Text style={styles.actionText}>Status</Text>
                  </Pressable>
                  <Pressable style={styles.actionChip} onPress={() => confirmDelete(d)}>
                    <Ionicons name="trash-outline" size={13} color={colors.destructive} />
                    <Text style={[styles.actionText, { color: colors.destructive }]}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ))
        )
      )}

      {tab === 'participants' && (
        participantsQuery.isLoading ? (
          <LoadingState label="Loading participants…" />
        ) : participants.length === 0 ? (
          <EmptyState title="No participants" hint="SMEs that joined price locks appear here." />
        ) : (
          participants.map((p: any) => (
            <View key={p.id} style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{p.sme_profile?.business_name || 'SME'}</Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {p.price_locks?.title} · {p.price_locks?.vendor_products?.unified_products?.name}
                </Text>
                <Text style={styles.rowMeta}>
                  {p.locked_quantity} × {formatNaira(p.price_locks?.locked_price ?? 0)} · deposit {formatNaira(p.deposit_amount ?? 0)} · balance {formatNaira(p.balance_due ?? 0)} · {p.joined_at ? new Date(p.joined_at).toLocaleDateString() : ''}
                </Text>
                <View style={styles.badgeRow}>
                  <View style={[styles.badge, styles.badgeInfo]}>
                    <Text style={[styles.badgeText, { color: colors.primary }]}>{p.payment_status?.replace(/_/g, ' ')}</Text>
                  </View>
                  <View style={[styles.badge, p.status === 'active' || p.status === 'completed' ? styles.badgeOn : styles.badgeOff]}>
                    <Text style={[styles.badgeText, p.status === 'active' || p.status === 'completed' ? styles.badgeTextOn : styles.badgeTextOff]}>{p.status}</Text>
                  </View>
                </View>
              </View>
            </View>
          ))
        )
      )}

      {tab === 'reservations' && (
        reservationsQuery.isLoading ? (
          <LoadingState label="Loading reservations…" />
        ) : reservations.length === 0 ? (
          <EmptyState title="No reservations" hint="Deposit-paid, unreleased reservations appear here." />
        ) : (
          reservations.map((r: any) => {
            const exp = r.reservation_expires_at ? new Date(r.reservation_expires_at).getTime() : null;
            const expired = exp != null && exp < reservationsQuery.dataUpdatedAt;
            return (
              <View key={r.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{r.sme_profile?.business_name || 'SME'}</Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {r.price_locks?.title} · {r.price_locks?.vendor_products?.unified_products?.name} · {r.vendor_profile?.business_name}
                  </Text>
                  <Text style={styles.rowMeta}>
                    {r.locked_quantity} units · deposit {formatNaira(r.deposit_amount ?? 0)} · balance {formatNaira(r.balance_due ?? 0)} · expires {exp ? new Date(exp).toLocaleString() : '—'}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <View style={[styles.badge, expired ? styles.badgeDanger : styles.badgeOn]}>
                    <Text style={[styles.badgeText, expired ? { color: colors.destructive } : styles.badgeTextOn]}>
                      {expired ? 'Expired' : 'Active'}
                    </Text>
                  </View>
                  <Button title="Release" variant="destructive" onPress={() => confirmRelease(r)} disabled={release.isPending} />
                </View>
              </View>
            );
          })
        )
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  tabRow: { flexDirection: 'row', gap: 6, marginTop: spacing.md, marginBottom: spacing.sm },
  tabBtn: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.md, paddingVertical: 8, backgroundColor: colors.surface,
  },
  tabBtnOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { ...typography.caption, color: colors.textMuted, fontWeight: '600' },
  tabTextOn: { color: colors.textOnPrimary },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: 8, color: colors.text, backgroundColor: colors.surface,
  },
  chipRow: { flexGrow: 0, marginTop: spacing.sm },
  chip: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill,
    paddingHorizontal: spacing.sm, paddingVertical: 6, marginRight: 6, backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.textMuted, textTransform: 'capitalize' },
  chipTextOn: { color: colors.textOnPrimary, fontWeight: '600' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.sm, marginTop: spacing.sm,
  },
  rowTitle: { ...typography.bodyStrong, color: colors.text },
  rowSub: { ...typography.caption, color: colors.textMuted },
  rowMeta: { ...typography.caption, fontSize: 11, color: colors.textMuted, marginTop: 2 },
  badgeRow: { flexDirection: 'row', gap: 6, marginTop: 6 },
  badge: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  badgeOn: { backgroundColor: colors.successSoft },
  badgeOff: { backgroundColor: colors.border },
  badgeInfo: { backgroundColor: colors.primarySoft },
  badgeDanger: { backgroundColor: colors.destructiveSoft },
  badgeText: { ...typography.caption, fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
  badgeTextOn: { color: colors.success },
  badgeTextOff: { color: colors.textMuted },
  actionRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  actionChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm,
    paddingHorizontal: spacing.sm, paddingVertical: 4,
  },
  actionText: { ...typography.caption, fontSize: 11, fontWeight: '600', color: colors.primary },
});

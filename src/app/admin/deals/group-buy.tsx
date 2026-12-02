import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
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

// Web parity: components/admin/deals/GroupBuyAdminList — deals tab (search,
// status filter, progress from verified participants only, status changes,
// deadline extension, guarded delete) + SME participants tab.

const GB_STATUSES = ['all', 'active', 'completed', 'cancelled', 'expired'] as const;
const P_STATUSES = ['all', 'active', 'completed', 'pending', 'cancelled'] as const;

export default function GroupBuyManagementScreen() {
  const { show } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'deals' | 'participants'>('deals');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [pSearch, setPSearch] = useState('');
  const [pStatus, setPStatus] = useState('all');
  const [extendDeal, setExtendDeal] = useState<any>(null);
  const [extendDate, setExtendDate] = useState('');

  const dealsQuery = useQuery({
    queryKey: ['admin-group-buys'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('group_buys')
        .select(`*, vendor_products!inner(unified_products(name)), group_buy_participants(status, quantity)`)
        .order('created_at', { ascending: false });
      if (error) throw error;
      const vendorIds = [...new Set(data?.map((d: any) => d.vendor_id).filter(Boolean))] as string[];
      let vendorMap: Record<string, string> = {};
      if (vendorIds.length) {
        const { data: vendors } = await supabase.from('vendor_profiles').select('user_id, business_name').in('user_id', vendorIds);
        vendorMap = Object.fromEntries(vendors?.map((v: any) => [v.user_id, v.business_name]) || []);
      }
      return (data ?? []).map((d: any) => ({
        ...d,
        vendor_business_name: vendorMap[d.vendor_id] || 'Unknown Vendor',
        verified_quantity: (d.group_buy_participants || [])
          .filter((p: any) => p.status === 'active' || p.status === 'completed')
          .reduce((s: number, p: any) => s + (Number(p.quantity) || 0), 0),
      }));
    },
  });

  const participantsQuery = useQuery({
    queryKey: ['admin-group-buy-participants'],
    enabled: tab === 'participants',
    queryFn: async () => {
      const { data, error } = await supabase
        .from('group_buy_participants')
        .select(`*, group_buys(id, title, group_buy_price, original_price, discount_percentage, end_date, status, vendor_id, vendor_products!inner(unified_products(name)))`)
        .order('joined_at', { ascending: false });
      if (error) throw error;
      const smeIds = [...new Set(data?.map((p: any) => p.sme_id) || [])] as string[];
      const vendorIds = [...new Set(data?.map((p: any) => p.group_buys?.vendor_id).filter(Boolean) || [])] as string[];
      const [smeRes, vendorRes] = await Promise.all([
        smeIds.length ? supabase.from('sme_profiles').select('user_id, business_name, contact_person, sme_id').in('user_id', smeIds) : { data: [] },
        vendorIds.length ? supabase.from('vendor_profiles').select('user_id, business_name').in('user_id', vendorIds) : { data: [] },
      ]);
      const smeMap = Object.fromEntries((smeRes.data || []).map((s: any) => [s.user_id, s]));
      const vendorMap = Object.fromEntries((vendorRes.data || []).map((v: any) => [v.user_id, v]));
      return (data ?? []).map((p: any) => ({ ...p, sme_profile: smeMap[p.sme_id], vendor_profile: vendorMap[p.group_buys?.vendor_id] }));
    },
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin-group-buys'] });

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from('group_buys').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      show('success', 'Status updated');
    },
    onError: () => show('error', 'Failed to update status'),
  });

  const extendDeadline = useMutation({
    mutationFn: async ({ id, iso }: { id: string; iso: string }) => {
      const { error } = await supabase.from('group_buys').update({ end_date: iso, updated_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      setExtendDeal(null);
      show('success', 'Deadline extended');
    },
    onError: () => show('error', 'Failed to extend deadline'),
  });

  const deleteDeal = useMutation({
    mutationFn: async (deal: any) => {
      const { count } = await supabase
        .from('group_buy_participants')
        .select('id', { count: 'exact', head: true })
        .eq('group_buy_id', deal.id)
        .eq('status', 'active');
      if ((count ?? 0) > 0) throw new Error('Blocked — deal has active participants');
      const { error } = await supabase.from('group_buys').delete().eq('id', deal.id).select('id');
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      show('success', 'Group buy deal deleted');
    },
    onError: (e: Error) => show('error', e.message || 'Failed to delete deal'),
  });

  const deals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (dealsQuery.data ?? []).filter((d: any) =>
      (statusFilter === 'all' || d.status === statusFilter) &&
      (!q || d.title?.toLowerCase().includes(q) || d.vendor_products?.unified_products?.name?.toLowerCase().includes(q)),
    );
  }, [dealsQuery.data, search, statusFilter]);

  const participants = useMemo(() => {
    const q = pSearch.trim().toLowerCase();
    return (participantsQuery.data ?? []).filter((p: any) =>
      (pStatus === 'all' || p.status === pStatus) &&
      (!q || p.sme_profile?.business_name?.toLowerCase().includes(q) || p.group_buys?.title?.toLowerCase().includes(q)),
    );
  }, [participantsQuery.data, pSearch, pStatus]);

  const confirmDelete = (d: any) =>
    Alert.alert('Delete Deal', `Delete "${d.title}"? Deals with active participants are blocked.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteDeal.mutate(d) },
    ]);

  const statusPicker = (d: any) =>
    Alert.alert('Set Status', d.title, [
      ...GB_STATUSES.filter((s) => s !== 'all' && s !== d.status).map((s) => ({
        text: `Set ${s}`,
        onPress: () => setStatus.mutate({ id: d.id, status: s }),
      })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Group Buy Management' }} />
      <Text style={styles.title}>Group Buy Management</Text>
      <Text style={styles.subtitle}>Monitor and manage all group buy deals</Text>

      <View style={styles.tabRow}>
        {(['deals', 'participants'] as const).map((t) => (
          <Pressable key={t} style={[styles.tabBtn, tab === t && styles.tabBtnOn]} onPress={() => setTab(t)}>
            <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>{t === 'deals' ? 'Group Buy Deals' : 'SME Participants'}</Text>
          </Pressable>
        ))}
      </View>

      {tab === 'deals' ? (
        <>
          <TextInput
            style={styles.input}
            placeholder="Search title or product…"
            placeholderTextColor={colors.textMuted}
            value={search}
            onChangeText={setSearch}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
            {GB_STATUSES.map((s) => (
              <Pressable key={s} style={[styles.chip, statusFilter === s && styles.chipOn]} onPress={() => setStatusFilter(s)}>
                <Text style={[styles.chipText, statusFilter === s && styles.chipTextOn]}>{s === 'all' ? 'All' : s}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {dealsQuery.isLoading ? (
            <LoadingState label="Loading deals…" />
          ) : deals.length === 0 ? (
            <EmptyState title="No group buy deals" hint="Deals created by vendors appear here." />
          ) : (
            deals.map((d: any) => (
              <View key={d.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{d.title}</Text>
                  <Text style={styles.rowSub} numberOfLines={1}>{d.vendor_products?.unified_products?.name} · {d.vendor_business_name}</Text>
                  <Text style={styles.rowMeta}>
                    {d.verified_quantity}/{d.target_quantity} joined · {d.discount_percentage}% off · ends {d.end_date ? new Date(d.end_date).toLocaleDateString() : '—'}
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
                    <Pressable
                      style={styles.actionChip}
                      onPress={() => {
                        setExtendDeal(d);
                        setExtendDate(d.end_date ? new Date(d.end_date).toISOString().slice(0, 10) : '');
                      }}
                    >
                      <Ionicons name="time-outline" size={13} color={colors.primary} />
                      <Text style={styles.actionText}>Extend</Text>
                    </Pressable>
                    <Pressable style={styles.actionChip} onPress={() => confirmDelete(d)}>
                      <Ionicons name="trash-outline" size={13} color={colors.destructive} />
                      <Text style={[styles.actionText, { color: colors.destructive }]}>Delete</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            ))
          )}
        </>
      ) : (
        <>
          <TextInput
            style={styles.input}
            placeholder="Search SME or deal…"
            placeholderTextColor={colors.textMuted}
            value={pSearch}
            onChangeText={setPSearch}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
            {P_STATUSES.map((s) => (
              <Pressable key={s} style={[styles.chip, pStatus === s && styles.chipOn]} onPress={() => setPStatus(s)}>
                <Text style={[styles.chipText, pStatus === s && styles.chipTextOn]}>{s === 'all' ? 'All' : s}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {participantsQuery.isLoading ? (
            <LoadingState label="Loading participants…" />
          ) : participants.length === 0 ? (
            <EmptyState title="No participants" hint="SMEs that joined group buys appear here." />
          ) : (
            participants.map((p: any) => (
              <View key={p.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{p.sme_profile?.business_name || 'SME'}</Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {p.group_buys?.title} · {p.group_buys?.vendor_products?.unified_products?.name}
                  </Text>
                  <Text style={styles.rowMeta}>
                    {p.vendor_profile?.business_name || 'Vendor'} · {p.quantity} × {formatNaira(p.group_buys?.group_buy_price ?? 0)} = {formatNaira((p.quantity ?? 0) * (p.group_buys?.group_buy_price ?? 0))} · {p.joined_at ? new Date(p.joined_at).toLocaleDateString() : ''}
                  </Text>
                </View>
                <View style={[styles.badge, p.status === 'active' || p.status === 'completed' ? styles.badgeOn : styles.badgeOff]}>
                  <Text style={[styles.badgeText, p.status === 'active' || p.status === 'completed' ? styles.badgeTextOn : styles.badgeTextOff]}>{p.status}</Text>
                </View>
              </View>
            ))
          )}
        </>
      )}

      <Modal visible={!!extendDeal} transparent animationType="fade" onRequestClose={() => setExtendDeal(null)}>
        <Pressable style={styles.backdrop} onPress={() => setExtendDeal(null)}>
          <Pressable style={styles.dialog} onPress={() => {}}>
            <Text style={styles.dialogTitle}>Extend Deadline</Text>
            <Text style={styles.dialogSub}>{extendDeal?.title}</Text>
            <TextInput
              style={styles.input}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.textMuted}
              value={extendDate}
              onChangeText={setExtendDate}
              autoCapitalize="none"
            />
            <View style={styles.dialogActions}>
              <Button title="Cancel" variant="secondary" onPress={() => setExtendDeal(null)} />
              <Button
                title={extendDeadline.isPending ? 'Saving…' : 'Extend'}
                disabled={extendDeadline.isPending || !/^\d{4}-\d{2}-\d{2}$/.test(extendDate)}
                onPress={() => extendDeal && extendDeadline.mutate({ id: extendDeal.id, iso: new Date(`${extendDate}T23:59:59`).toISOString() })}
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
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: spacing.md },
  dialog: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md },
  dialogTitle: { ...typography.h3, color: colors.text },
  dialogSub: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.sm },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.md },
});

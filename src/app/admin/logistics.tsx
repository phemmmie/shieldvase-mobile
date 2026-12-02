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
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/logistics/LogisticsCompaniesPage — logistics_companies
// list w/ status filter tabs, detail sheet, approve/reject via
// admin_update_logistics_company_status RPC.

const STATUSES = ['all', 'pending', 'under_review', 'approved', 'rejected'] as const;
const STATUS_LABEL: Record<string, string> = { all: 'All', pending: 'Pending', under_review: 'Under Review', approved: 'Approved', rejected: 'Rejected' };

type Company = Record<string, any> & { id: string };

export default function AdminLogisticsScreen() {
  const { show } = useToast();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<(typeof STATUSES)[number]>('all');
  const [selected, setSelected] = useState<Company | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');

  const companiesQuery = useQuery({
    queryKey: ['admin-logistics-companies'],
    queryFn: async () => {
      const { data: companies, error } = await supabase
        .from('logistics_companies')
        .select('*')
        .order('submitted_at', { ascending: false });
      if (error) throw error;
      const bizdevIds = [...new Set((companies ?? []).map((c) => c.onboarded_by_bizdev_id).filter(Boolean))] as string[];
      let bizdevMap: Record<string, string> = {};
      if (bizdevIds.length) {
        const { data: profiles } = await supabase.from('bizdev_profiles').select('user_id, full_name, email').in('user_id', bizdevIds);
        bizdevMap = Object.fromEntries((profiles ?? []).map((b: any) => [b.user_id, b.full_name || b.email || b.user_id.slice(0, 8)]));
      }
      return { companies: (companies ?? []) as Company[], bizdevMap };
    },
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status, reason: r }: { id: string; status: string; reason?: string }) => {
      const { error } = await (supabase as any).rpc('admin_update_logistics_company_status', {
        _company_id: id, _status: status, _reason: r,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-logistics-companies'] });
      show('success', 'Company status updated');
      setSelected(null);
      setRejecting(false);
      setReason('');
    },
    onError: (e: Error) => show('error', e.message || 'Failed to update company status'),
  });

  const companies = useMemo(() => companiesQuery.data?.companies ?? [], [companiesQuery.data]);
  const bizdevMap = useMemo(() => companiesQuery.data?.bizdevMap ?? {}, [companiesQuery.data]);
  const filtered = useMemo(
    () => (statusFilter === 'all' ? companies : companies.filter((c) => c.verification_status === statusFilter)),
    [companies, statusFilter],
  );

  const info = (label: string, value?: string | null) => (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value || '—'}</Text>
    </View>
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Logistics Companies' }} />
      <Text style={styles.title}>Logistics Companies</Text>
      <Text style={styles.subtitle}>Review and approve logistics provider applications</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabBar}>
        {STATUSES.map((s) => (
          <Pressable key={s} style={[styles.chip, statusFilter === s && styles.chipOn]} onPress={() => setStatusFilter(s)}>
            <Text style={[styles.chipText, statusFilter === s && styles.chipTextOn]}>
              {STATUS_LABEL[s]}{s !== 'all' ? ` (${companies.filter((c) => c.verification_status === s).length})` : ` (${companies.length})`}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {companiesQuery.isLoading ? (
        <LoadingState label="Loading companies…" />
      ) : filtered.length === 0 ? (
        <EmptyState title="No companies" hint="Logistics company applications appear here." />
      ) : (
        filtered.map((c) => (
          <Pressable key={c.id} style={styles.row} onPress={() => setSelected(c)}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{c.company_name}</Text>
              <Text style={styles.rowSub}>{c.registration_number || '—'} · {c.contact_person_name || c.company_email || '—'}</Text>
              <Text style={styles.rowMeta}>
                {[c.city, c.state].filter(Boolean).join(', ') || '—'}
                {c.service_states?.length ? ` · serves ${c.service_states.slice(0, 2).join(', ')}${c.service_states.length > 2 ? ` +${c.service_states.length - 2}` : ''}` : ''}
                {' · '}{new Date(c.submitted_at || c.created_at).toLocaleDateString()}
              </Text>
              <Text style={styles.rowMeta}>Onboarded: {c.onboarded_by_bizdev_id ? bizdevMap[c.onboarded_by_bizdev_id] ?? 'BizDev' : c.onboarding_source?.replace(/_/g, ' ') || 'direct'}</Text>
            </View>
            <View style={[styles.badge, c.verification_status === 'approved' ? styles.badgeOn : c.verification_status === 'rejected' ? styles.badgeDanger : styles.badgeOff]}>
              <Text style={[styles.badgeText, c.verification_status === 'approved' ? styles.badgeTextOn : c.verification_status === 'rejected' ? { color: colors.destructive } : styles.badgeTextOff]}>
                {STATUS_LABEL[c.verification_status] ?? c.verification_status}
              </Text>
            </View>
          </Pressable>
        ))
      )}

      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => { setSelected(null); setRejecting(false); setReason(''); }}>
        <Pressable style={styles.backdrop} onPress={() => { setSelected(null); setRejecting(false); setReason(''); }}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            {selected && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.sheetHead}>
                  <Text style={styles.sheetTitle}>{selected.company_name}</Text>
                  <Pressable hitSlop={8} onPress={() => { setSelected(null); setRejecting(false); setReason(''); }}>
                    <Ionicons name="close" size={20} color={colors.textMuted} />
                  </Pressable>
                </View>
                {info('Registration #', selected.registration_number)}
                {info('Contact', selected.contact_person_name)}
                {info('Email', selected.company_email)}
                {info('Phone', selected.company_phone || selected.contact_phone)}
                {info('Location', [selected.city, selected.state, selected.country].filter(Boolean).join(', '))}
                {info('Service states', selected.service_states?.join(', '))}
                {info('Fleet size', selected.fleet_size != null ? `${selected.fleet_size}` : null)}
                {info('Vehicle types', Array.isArray(selected.vehicle_types) ? selected.vehicle_types.join(', ') : null)}
                {info('Onboarded by', selected.onboarded_by_bizdev_id ? bizdevMap[selected.onboarded_by_bizdev_id] : selected.onboarding_source?.replace(/_/g, ' ') || 'direct')}
                {info('Submitted', selected.submitted_at ? new Date(selected.submitted_at).toLocaleString() : null)}
                {selected.rejection_reason ? info('Rejection reason', selected.rejection_reason) : null}

                {selected.verification_status === 'pending' && (
                  <View style={styles.actionBlock}>
                    {rejecting ? (
                      <>
                        <TextInput
                          style={styles.input}
                          placeholder="Rejection reason (required)"
                          placeholderTextColor={colors.textMuted}
                          value={reason}
                          onChangeText={setReason}
                          multiline
                        />
                        <View style={styles.actionRow}>
                          <Button title="Cancel" variant="secondary" onPress={() => { setRejecting(false); setReason(''); }} />
                          <Button
                            title={updateStatus.isPending ? 'Rejecting…' : 'Confirm reject'}
                            variant="destructive"
                            disabled={!reason.trim() || updateStatus.isPending}
                            onPress={() => updateStatus.mutate({ id: selected.id, status: 'rejected', reason })}
                          />
                        </View>
                      </>
                    ) : (
                      <View style={styles.actionRow}>
                        <Button
                          title={updateStatus.isPending ? 'Approving…' : 'Approve'}
                          disabled={updateStatus.isPending}
                          onPress={() =>
                            Alert.alert('Approve Company', `Approve ${selected.company_name}?`, [
                              { text: 'Cancel', style: 'cancel' },
                              { text: 'Approve', onPress: () => updateStatus.mutate({ id: selected.id, status: 'approved' }) },
                            ])
                          }
                        />
                        <Button title="Reject" variant="destructive" onPress={() => setRejecting(true)} />
                      </View>
                    )}
                  </View>
                )}
              </ScrollView>
            )}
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
  tabBar: { flexGrow: 0, marginTop: spacing.md, marginBottom: spacing.sm },
  chip: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill,
    paddingHorizontal: spacing.sm, paddingVertical: 6, marginRight: 6, backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.textMuted },
  chipTextOn: { color: colors.textOnPrimary, fontWeight: '600' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.sm, marginTop: spacing.sm,
  },
  rowTitle: { ...typography.bodyStrong, color: colors.text },
  rowSub: { ...typography.caption, color: colors.textMuted },
  rowMeta: { ...typography.caption, fontSize: 11, color: colors.textMuted, marginTop: 2 },
  badge: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  badgeOn: { backgroundColor: colors.successSoft },
  badgeOff: { backgroundColor: colors.border },
  badgeDanger: { backgroundColor: colors.destructiveSoft },
  badgeText: { ...typography.caption, fontSize: 11, fontWeight: '700' },
  badgeTextOn: { color: colors.success },
  badgeTextOff: { color: colors.textMuted },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    padding: spacing.md, maxHeight: '85%',
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  sheetTitle: { ...typography.h3, color: colors.text, flex: 1 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, gap: spacing.sm },
  infoLabel: { ...typography.caption, color: colors.textMuted },
  infoValue: { ...typography.body, color: colors.text, flexShrink: 1, textAlign: 'right' },
  actionBlock: { marginTop: spacing.md, marginBottom: spacing.sm },
  actionRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.sm },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: 8, color: colors.text, backgroundColor: colors.background,
    minHeight: 60, textAlignVertical: 'top',
  },
});

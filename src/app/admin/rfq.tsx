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

// Web parity: views/admin/RFQManagement + components/admin/rfq/RFQDetailDialog
// — status filter tabs, rfqs list w/ items/quotations/assignments counts,
// detail sheet (overview/vendors/bids/messages), status transitions,
// vendor assignment via match_vendors_for_rfq, awarding via
// admin_award_full_quotation RPC, rfq_messages relay.

type RFQ = Record<string, any> & { id: string };

const STATUS_TABS = ['all', 'submitted', 'open', 'reviewing', 'awarded', 'cancelled'] as const;
const STATUS_LABEL: Record<string, string> = {
  all: 'All', submitted: 'Pending', open: 'Bidding', reviewing: 'Reviewing', awarded: 'Awarded', cancelled: 'Cancelled',
};

export default function AdminRFQScreen() {
  const { show } = useToast();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_TABS)[number]>('all');
  const [selected, setSelected] = useState<RFQ | null>(null);

  const rfqsQuery = useQuery({
    queryKey: ['admin-rfqs'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('rfqs')
        .select(`*, rfq_items(*), quotations(id, vendor_id, total_amount, unit_price, delivery_days, status, created_at, rebid_count, bid_rank, is_winning_bid, auto_awarded, admin_override), rfq_assignments(id, vendor_id, status, match_score, invited_at, responded_at, declined_reason)`)
        .order('created_at', { ascending: false });
      if (error) throw error;
      const smeIds = [...new Set((data || []).map((r: any) => r.sme_id).filter(Boolean))] as string[];
      let smeMap: Record<string, any> = {};
      if (smeIds.length) {
        const { data: smes } = await supabase.from('sme_profiles').select('user_id, business_name, sme_id').in('user_id', smeIds);
        smeMap = Object.fromEntries((smes || []).map((s: any) => [s.user_id, s]));
      }
      return (data || []).map((r: any) => ({ ...r, sme_profiles: smeMap[r.sme_id] ?? null })) as RFQ[];
    },
  });

  const rfqs = useMemo(() => rfqsQuery.data ?? [], [rfqsQuery.data]);
  const filtered = useMemo(() => (statusFilter === 'all' ? rfqs : rfqs.filter((r) => r.status === statusFilter)), [rfqs, statusFilter]);
  const counts = useMemo(() => rfqs.reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {}), [rfqs]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'RFQ Management' }} />
      <Text style={styles.title}>RFQ Management</Text>
      <Text style={styles.subtitle}>Review, assign and award requests for quotation</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabBar}>
        {STATUS_TABS.map((s) => (
          <Pressable key={s} style={[styles.chip, statusFilter === s && styles.chipOn]} onPress={() => setStatusFilter(s)}>
            <Text style={[styles.chipText, statusFilter === s && styles.chipTextOn]}>
              {STATUS_LABEL[s]}{s === 'all' ? ` (${rfqs.length})` : counts[s] ? ` (${counts[s]})` : ''}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {rfqsQuery.isLoading ? (
        <LoadingState label="Loading RFQs…" />
      ) : filtered.length === 0 ? (
        <EmptyState title="No RFQs" hint="No requests match this status." />
      ) : (
        filtered.map((r) => (
          <Pressable key={r.id} style={styles.row} onPress={() => setSelected(r)}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>
                {r.rfq_number || r.id.slice(0, 8)}
                {r.is_guest ? ' · guest' : ''}
              </Text>
              <Text style={styles.rowSub} numberOfLines={1}>
                {r.is_guest ? r.guest_name || 'Guest' : r.sme_profiles?.business_name || 'SME'}
                {r.title ? ` — ${r.title}` : ''}
              </Text>
              <Text style={styles.rowMeta}>
                {r.rfq_items?.length ?? 0} items · {r.rfq_assignments?.length ?? 0} assigned · {r.quotations?.length ?? 0} bids · {r.created_at ? new Date(r.created_at).toLocaleDateString() : '—'}
              </Text>
            </View>
            <View style={[styles.statusBadge, r.status === 'awarded' && styles.statusAwarded]}>
              <Text style={styles.statusText}>{r.status}</Text>
            </View>
          </Pressable>
        ))
      )}

      {selected && (
        <RFQDetailSheet
          rfq={filtered.find((r) => r.id === selected.id) ?? rfqs.find((r) => r.id === selected.id) ?? selected}
          onClose={() => setSelected(null)}
          onChanged={() => queryClient.invalidateQueries({ queryKey: ['admin-rfqs'] })}
          show={show}
        />
      )}
    </ScrollView>
  );
}

function RFQDetailSheet({ rfq, onClose, onChanged, show }: { rfq: RFQ; onClose: () => void; onChanged: () => void; show: (k: 'success' | 'error' | 'info', m: string) => void }) {
  const [tab, setTab] = useState<'overview' | 'vendors' | 'bids' | 'messages'>('overview');
  const [messageText, setMessageText] = useState('');
  const [recipient, setRecipient] = useState<'sme' | 'vendor'>('sme');
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const editable = ['draft', 'submitted', 'reviewing'].includes(rfq.status);
  const assignedIds = new Set((rfq.rfq_assignments ?? []).map((a: any) => a.vendor_id));

  const matched = useQuery({
    queryKey: ['rfq-matched-vendors', rfq.id],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('match_vendors_for_rfq', { p_rfq_id: rfq.id });
      if (error) throw error;
      const vendorIds = (data as any[])?.map((r: any) => r.vendor_id) ?? [];
      if (!vendorIds.length) return [];
      const { data: vendors } = await supabase
        .from('vendor_profiles')
        .select('user_id, business_name, vendor_id, city, state, business_category, rating')
        .in('user_id', vendorIds);
      return (data as any[]).map((m: any) => ({ ...m, vendor: vendors?.find((v: any) => v.user_id === m.vendor_id) ?? null }));
    },
  });

  const messages = useQuery({
    queryKey: ['rfq-messages', rfq.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('rfq_messages').select('*').eq('rfq_id', rfq.id).order('created_at', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const after = () => {
    onChanged();
  };

  const updateStatus = useMutation({
    mutationFn: async (status: string) => {
      const { error } = await supabase.from('rfqs').update({ status }).eq('id', rfq.id);
      if (error) throw error;
    },
    onSuccess: after,
    onError: (e: Error) => show('error', e.message),
  });

  const assignVendors = useMutation({
    mutationFn: async (vendorIds: string[]) => {
      const { data: u } = await supabase.auth.getUser();
      const scores = Object.fromEntries((matched.data ?? []).map((m: any) => [m.vendor_id, m.match_score]));
      const rows = vendorIds.map((vid) => ({ rfq_id: rfq.id, vendor_id: vid, status: 'invited', match_score: scores[vid] ?? null, assigned_by: u.user?.id ?? null }));
      const { error } = await supabase.from('rfq_assignments').upsert(rows, { onConflict: 'rfq_id,vendor_id' as any, ignoreDuplicates: true });
      if (error) throw error;
      await supabase.from('rfqs').update({ status: 'open' }).eq('id', rfq.id).in('status', ['draft', 'submitted', 'reviewing']);
      try {
        const { data: vendors } = await supabase.from('vendor_profiles').select('contact_email, business_email').in('user_id', vendorIds);
        const emails = (vendors ?? []).map((v: any) => v.business_email || v.contact_email).filter(Boolean);
        if (emails.length) {
          await supabase.functions.invoke('send-rfq-email', { body: { event: 'vendor_assigned', to: emails, rfq_number: rfq.rfq_number || rfq.id } });
        }
      } catch { /* email is best-effort, same as web */ }
    },
    onSuccess: () => {
      setPicked(new Set());
      after();
      show('success', 'Vendors invited');
    },
    onError: (e: Error) => show('error', e.message),
  });

  const removeAssignment = useMutation({
    mutationFn: async (assignmentId: string) => {
      const { error } = await supabase.from('rfq_assignments').delete().eq('id', assignmentId);
      if (error) throw error;
    },
    onSuccess: () => {
      after();
      show('success', 'Vendor removed');
    },
    onError: (e: Error) => show('error', e.message),
  });

  const awardBid = useMutation({
    mutationFn: async ({ quotationId, vendorId, override }: { quotationId: string; vendorId: string; override: boolean }) => {
      const { error } = await (supabase as any).rpc('admin_award_full_quotation', {
        _rfq_id: rfq.id, _quotation_id: quotationId, _override: override,
      });
      if (error) throw error;
      try {
        const { data: winner } = await supabase.from('vendor_profiles').select('contact_email, business_email').eq('user_id', vendorId).maybeSingle();
        const winnerEmail = (winner as any)?.business_email || (winner as any)?.contact_email;
        if (winnerEmail) {
          await supabase.functions.invoke('send-rfq-email', { body: { event: 'bid_awarded', to: winnerEmail, rfq_number: rfq.rfq_number || rfq.id } });
        }
      } catch { /* best-effort */ }
    },
    onSuccess: () => {
      after();
      show('success', 'Bid awarded');
    },
    onError: (e: Error) => show('error', e.message),
  });

  const sendMessage = useMutation({
    mutationFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from('rfq_messages').insert({
        rfq_id: rfq.id,
        sender_id: u.user?.id ?? null,
        sender_role: 'admin',
        recipient_role: recipient,
        recipient_id: recipient === 'sme' ? rfq.sme_id : null,
        message: messageText.trim(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setMessageText('');
      messages.refetch();
    },
    onError: (e: Error) => show('error', e.message),
  });

  const sortedQuotes = useMemo(
    () => [...(rfq.quotations ?? [])].sort((a: any, b: any) => (a.bid_rank ?? 999) - (b.bid_rank ?? 999)),
    [rfq.quotations],
  );

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.sheetHead}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>{rfq.rfq_number || 'RFQ'}</Text>
              <Text style={styles.sheetSub}>{rfq.status}</Text>
            </View>
            <Pressable hitSlop={8} onPress={onClose}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </Pressable>
          </View>

          <View style={styles.detailTabs}>
            {(['overview', 'vendors', 'bids', 'messages'] as const).map((t) => (
              <Pressable key={t} style={[styles.dTab, tab === t && styles.dTabOn]} onPress={() => setTab(t)}>
                <Text style={[styles.dTabText, tab === t && styles.dTabTextOn]}>
                  {t === 'vendors' ? `Vendors (${rfq.rfq_assignments?.length ?? 0})` : t === 'bids' ? `Bids (${sortedQuotes.length})` : t === 'messages' ? `Messages (${messages.data?.length ?? 0})` : 'Overview'}
                </Text>
              </Pressable>
            ))}
          </View>

          <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
            {tab === 'overview' && (
              <View>
                <InfoRow label="Requester" value={rfq.is_guest ? `${rfq.guest_name || 'Guest'} · ${rfq.guest_email || ''}` : rfq.sme_profiles?.business_name || 'SME'} />
                <InfoRow label="Created" value={rfq.created_at ? new Date(rfq.created_at).toLocaleString() : '—'} />
                <InfoRow label="Title" value={rfq.title || '—'} />
                <InfoRow label="Deadline" value={rfq.deadline ? new Date(rfq.deadline).toLocaleDateString() : '—'} />
                <Text style={styles.sectionHead}>Items ({rfq.rfq_items?.length ?? 0})</Text>
                {(rfq.rfq_items ?? []).map((item: any) => {
                  const markupType = item.markup_type || 'percent';
                  const markupValue = Number(item.markup_value || 0);
                  const target = Number(item.target_price || 0);
                  const final = item.final_unit_price != null
                    ? Number(item.final_unit_price)
                    : markupType === 'multiplier' ? target * (markupValue || 1) : target * (1 + markupValue / 100);
                  const total = Number(item.quantity || 0) * final;
                  return (
                    <View key={item.id} style={styles.itemRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemName}>{item.product_name}</Text>
                        <Text style={styles.itemMeta}>{item.category}{item.subcategory ? ` / ${item.subcategory}` : ''}</Text>
                        <Text style={styles.itemMeta}>Qty {item.quantity ?? '—'} {item.unit ?? ''} · target {formatNaira(target)} · markup {markupType === 'multiplier' ? `×${markupValue}` : `${markupValue}%`}</Text>
                      </View>
                      <Text style={styles.itemTotal}>{total ? formatNaira(total) : '—'}</Text>
                    </View>
                  );
                })}
                {editable && <Text style={styles.hint}>Item qty/price editing is available on the web dashboard.</Text>}
                {rfq.notes ? (
                  <>
                    <Text style={styles.sectionHead}>Notes</Text>
                    <Text style={styles.notesText}>{rfq.notes}</Text>
                  </>
                ) : null}
                <View style={styles.statusActions}>
                  {rfq.status === 'submitted' && (
                    <>
                      <Button title="Open for Bids" onPress={() => updateStatus.mutate('open')} disabled={updateStatus.isPending} />
                      <Button title="Cancel RFQ" variant="destructive" onPress={() => updateStatus.mutate('cancelled')} disabled={updateStatus.isPending} />
                    </>
                  )}
                  {rfq.status === 'open' && (
                    <Button title="Move to Reviewing" variant="secondary" onPress={() => updateStatus.mutate('reviewing')} disabled={updateStatus.isPending} />
                  )}
                </View>
              </View>
            )}

            {tab === 'vendors' && (
              <View>
                <Text style={styles.sectionHead}>Currently Assigned ({rfq.rfq_assignments?.length ?? 0})</Text>
                {(rfq.rfq_assignments ?? []).length === 0 ? (
                  <Text style={styles.hint}>No vendors assigned yet.</Text>
                ) : (
                  (rfq.rfq_assignments ?? []).map((a: any) => (
                    <View key={a.id} style={styles.itemRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemName}>{a.vendor_id?.slice(0, 8)}…</Text>
                        <Text style={styles.itemMeta}>{a.status}{a.match_score != null ? ` · score ${a.match_score}` : ''}{a.declined_reason ? ` · ${a.declined_reason}` : ''}</Text>
                      </View>
                      <Pressable hitSlop={8} onPress={() => removeAssignment.mutate(a.id)}>
                        <Ionicons name="close-circle-outline" size={18} color={colors.destructive} />
                      </Pressable>
                    </View>
                  ))
                )}
                <Text style={styles.sectionHead}>Suggested Matches</Text>
                {matched.isLoading ? (
                  <LoadingState label="Matching vendors…" />
                ) : (matched.data ?? []).length === 0 ? (
                  <Text style={styles.hint}>No matching vendors found for this RFQ&apos;s categories.</Text>
                ) : (
                  (matched.data ?? []).map((m: any) => {
                    const already = assignedIds.has(m.vendor_id);
                    const sel = picked.has(m.vendor_id);
                    return (
                      <Pressable
                        key={m.vendor_id}
                        style={[styles.itemRow, already && { opacity: 0.4 }]}
                        disabled={already}
                        onPress={() => setPicked((p) => { const n = new Set(p); if (n.has(m.vendor_id)) n.delete(m.vendor_id); else n.add(m.vendor_id); return n; })}
                      >
                        <Ionicons name={sel || already ? 'checkbox' : 'square-outline'} size={18} color={sel ? colors.primary : colors.textMuted} />
                        <View style={{ flex: 1, marginLeft: spacing.sm }}>
                          <Text style={styles.itemName}>{m.vendor?.business_name || m.vendor_id.slice(0, 8)}</Text>
                          <Text style={styles.itemMeta}>{m.vendor?.city || '—'} · {m.vendor?.business_category || '—'} · score {m.match_score ?? 0}</Text>
                        </View>
                      </Pressable>
                    );
                  })
                )}
                {picked.size > 0 && (
                  <View style={{ marginTop: spacing.sm }}>
                    <Button
                      title={assignVendors.isPending ? 'Inviting…' : `Invite ${picked.size} Vendor(s)`}
                      onPress={() => assignVendors.mutate([...picked])}
                      disabled={assignVendors.isPending}
                    />
                  </View>
                )}
              </View>
            )}

            {tab === 'bids' && (
              <View>
                {sortedQuotes.length === 0 ? (
                  <Text style={styles.hint}>No bids yet.</Text>
                ) : (
                  sortedQuotes.map((q: any) => (
                    <View key={q.id} style={styles.itemRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemName}>{q.bid_rank ? `#${q.bid_rank}` : '—'} · {String(q.vendor_id).slice(0, 8)}…</Text>
                        <Text style={styles.itemMeta}>
                          {formatNaira(q.total_amount)} · {q.delivery_days ?? '—'} days
                          {q.rebid_count > 0 ? ` · rebid ${q.rebid_count}/3` : ''}
                          {q.is_winning_bid ? ' · WINNING' : ''}
                          {q.auto_awarded ? ' · auto' : ''}
                          {q.admin_override ? ' · override' : ''}
                        </Text>
                      </View>
                      {rfq.status !== 'awarded' && (
                        <View style={{ alignItems: 'flex-end', gap: 4 }}>
                          {q.is_winning_bid ? (
                            <Button title="Award" onPress={() => awardBid.mutate({ quotationId: q.id, vendorId: q.vendor_id, override: false })} disabled={awardBid.isPending} />
                          ) : (
                            <Pressable
                              onPress={() =>
                                Alert.alert('Override Award', 'Award this non-lowest bid? (admin override)', [
                                  { text: 'Cancel', style: 'cancel' },
                                  { text: 'Award anyway', onPress: () => awardBid.mutate({ quotationId: q.id, vendorId: q.vendor_id, override: true }) },
                                ])
                              }
                            >
                              <Text style={styles.overrideLink}>Award (override)</Text>
                            </Pressable>
                          )}
                        </View>
                      )}
                    </View>
                  ))
                )}
              </View>
            )}

            {tab === 'messages' && (
              <View>
                {(messages.data ?? []).length === 0 ? (
                  <Text style={styles.hint}>No messages yet.</Text>
                ) : (
                  (messages.data ?? []).map((m: any) => (
                    <View key={m.id} style={styles.msgRow}>
                      <Text style={styles.msgMeta}>{m.sender_role} → {m.recipient_role} · {m.created_at ? new Date(m.created_at).toLocaleString() : ''}</Text>
                      <Text style={styles.msgText}>{m.message}</Text>
                    </View>
                  ))
                )}
                <View style={styles.msgComposer}>
                  <View style={{ flexDirection: 'row', gap: 6, marginBottom: spacing.sm }}>
                    {(['sme', 'vendor'] as const).map((r) => (
                      <Pressable key={r} style={[styles.chip, recipient === r && styles.chipOn]} onPress={() => setRecipient(r)}>
                        <Text style={[styles.chipText, recipient === r && styles.chipTextOn]}>To {r === 'sme' ? 'SME' : 'Vendors'}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <TextInput
                    style={styles.msgInput}
                    placeholder="Type a message…"
                    placeholderTextColor={colors.textMuted}
                    value={messageText}
                    onChangeText={setMessageText}
                    multiline
                  />
                  <View style={{ marginTop: spacing.sm, alignSelf: 'flex-end' }}>
                    <Button title="Send" onPress={() => sendMessage.mutate()} disabled={!messageText.trim() || sendMessage.isPending} />
                  </View>
                </View>
              </View>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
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
  statusBadge: {
    borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 3,
    backgroundColor: colors.primarySoft,
  },
  statusAwarded: { backgroundColor: colors.successSoft },
  statusText: { ...typography.caption, fontSize: 11, fontWeight: '700', color: colors.text, textTransform: 'capitalize' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    padding: spacing.md, height: '92%',
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { ...typography.h3, color: colors.text },
  sheetSub: { ...typography.caption, color: colors.textMuted, textTransform: 'capitalize' },
  detailTabs: { flexDirection: 'row', gap: 4, marginTop: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  dTab: { paddingVertical: 8, paddingHorizontal: 6, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  dTabOn: { borderBottomColor: colors.primary },
  dTabText: { ...typography.caption, color: colors.textMuted },
  dTabTextOn: { color: colors.primary, fontWeight: '700' },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, gap: spacing.sm },
  infoLabel: { ...typography.caption, color: colors.textMuted },
  infoValue: { ...typography.body, color: colors.text, flexShrink: 1, textAlign: 'right' },
  sectionHead: { ...typography.bodyStrong, fontSize: 13, color: colors.text, marginTop: spacing.md, marginBottom: 4 },
  itemRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  itemName: { ...typography.bodyStrong, fontSize: 13, color: colors.text },
  itemMeta: { ...typography.caption, fontSize: 11, color: colors.textMuted },
  itemTotal: { ...typography.bodyStrong, color: colors.text },
  hint: { ...typography.caption, color: colors.textMuted, fontStyle: 'italic', marginTop: spacing.sm },
  notesText: { ...typography.body, color: colors.text },
  statusActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, flexWrap: 'wrap' },
  overrideLink: { ...typography.caption, color: colors.primary, fontWeight: '600' },
  msgRow: { paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  msgMeta: { ...typography.caption, fontSize: 11, color: colors.textMuted },
  msgText: { ...typography.body, color: colors.text, marginTop: 2 },
  msgComposer: { marginTop: spacing.md },
  msgInput: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: 8, color: colors.text,
    backgroundColor: colors.background, minHeight: 70, textAlignVertical: 'top',
  },
});

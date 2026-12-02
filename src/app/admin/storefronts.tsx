import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { EmptyState, LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/Storefronts.tsx — vendor_storefronts approval +
// storefront_enquiries inbox (reply → notifications insert, forward →
// vendor_messages relay). No direct SME↔vendor contact.

type Storefront = Record<string, any> & { id: string; vendorName?: string };
type Enquiry = Record<string, any> & { id: string };

export default function AdminStorefrontsScreen() {
  const { show } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'storefronts' | 'enquiries'>('storefronts');
  const [sfSearch, setSfSearch] = useState('');
  const [sfStatus, setSfStatus] = useState('all');
  const [enqSearch, setEnqSearch] = useState('');
  const [enqStatus, setEnqStatus] = useState('all');
  const [replyText, setReplyText] = useState<Record<string, string>>({});

  const storefrontsQuery = useQuery({
    queryKey: ['admin-storefronts'],
    queryFn: async () => {
      const { data } = await (supabase.from as any)('vendor_storefronts')
        .select('id, vendor_id, slug, tagline, status, admin_approved, created_at')
        .order('created_at', { ascending: false });
      const ids = [...new Set<string>((data || []).map((s: any) => s.vendor_id as string))];
      const { data: dirs } = ids.length
        ? await supabase.from('vendor_directory').select('user_id, business_name').in('user_id', ids)
        : { data: [] as any[] };
      const names = new Map((dirs || []).map((d: any) => [d.user_id, d.business_name]));
      return (data || []).map((s: any) => ({ ...s, vendorName: names.get(s.vendor_id) || 'Vendor' })) as Storefront[];
    },
  });

  const enquiriesQuery = useQuery({
    queryKey: ['admin-storefront-enquiries'],
    queryFn: async () => {
      const { data } = await (supabase.from as any)('storefront_enquiries')
        .select('*, vendor_storefronts(slug, vendor_id)')
        .order('created_at', { ascending: false });
      return (data || []) as Enquiry[];
    },
  });

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await (supabase.from as any)('vendor_storefronts')
        .update({ status, admin_approved: status === 'active' }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-storefronts'] }),
    onError: (e: Error) => show('error', e.message || 'Update failed'),
  });

  const reply = useMutation({
    mutationFn: async (enq: Enquiry) => {
      const text = replyText[enq.id]?.trim();
      if (!text) throw new Error('Type a reply first');
      const { error } = await (supabase.from as any)('storefront_enquiries')
        .update({ admin_reply: text, replied_at: new Date().toISOString(), status: 'resolved' })
        .eq('id', enq.id);
      if (error) throw error;
      if (enq.email) {
        const { data: sme } = await supabase.from('sme_profiles')
          .select('user_id').ilike('contact_email', enq.email).maybeSingle();
        if (sme?.user_id) {
          await supabase.from('notifications').insert({
            user_id: sme.user_id,
            title: 'Response to your storefront enquiry',
            message: text,
            type: 'info',
          });
        }
      }
    },
    onSuccess: () => {
      setReplyText({});
      queryClient.invalidateQueries({ queryKey: ['admin-storefront-enquiries'] });
      show('success', 'Reply saved — enquirer notified where possible');
    },
    onError: (e: Error) => show('error', e.message || 'Reply failed'),
  });

  const forward = useMutation({
    mutationFn: async (enq: Enquiry) => {
      const vendorId = enq.vendor_storefronts?.vendor_id;
      if (!vendorId) throw new Error('No vendor on storefront');
      await supabase.from('vendor_messages').insert({
        sender_id: (await supabase.auth.getUser()).data.user?.id,
        recipient_id: vendorId,
        subject: `Storefront enquiry — ${enq.name}`,
        content: `From: ${enq.name}\nEmail: ${enq.email || '—'}\nPhone: ${enq.phone || '—'}\n\n${enq.message}`,
      } as any);
      const { error } = await (supabase.from as any)('storefront_enquiries')
        .update({ forwarded_to_vendor: true, status: 'forwarded' }).eq('id', enq.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-storefront-enquiries'] });
      show('success', 'Forwarded to vendor');
    },
    onError: (e: Error) => show('error', e.message || 'Forward failed'),
  });

  const storefronts = useMemo(() => storefrontsQuery.data ?? [], [storefrontsQuery.data]);
  const enquiries = useMemo(() => enquiriesQuery.data ?? [], [enquiriesQuery.data]);
  const unforwarded = useMemo(() => enquiries.filter((e) => !e.forwarded_to_vendor).length, [enquiries]);

  const filteredSf = useMemo(() => storefronts.filter((s) =>
    (sfStatus === 'all' || s.status === sfStatus) &&
    (!sfSearch || s.vendorName?.toLowerCase().includes(sfSearch.toLowerCase()) || s.slug?.toLowerCase().includes(sfSearch.toLowerCase())),
  ), [storefronts, sfStatus, sfSearch]);

  const filteredEnq = useMemo(() => enquiries.filter((e) =>
    (enqStatus === 'all' || (enqStatus === 'unforwarded' ? !e.forwarded_to_vendor : e.status === enqStatus)) &&
    (!enqSearch || e.name?.toLowerCase().includes(enqSearch.toLowerCase()) || e.message?.toLowerCase().includes(enqSearch.toLowerCase()) || e.email?.toLowerCase().includes(enqSearch.toLowerCase())),
  ), [enquiries, enqStatus, enqSearch]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Storefronts' }} />
      <Text style={styles.title}>Storefronts</Text>
      <Text style={styles.subtitle}>Approve vendor storefronts and relay SME enquiries</Text>

      <View style={styles.tabRow}>
        <Pressable style={[styles.tabBtn, tab === 'storefronts' && styles.tabBtnOn]} onPress={() => setTab('storefronts')}>
          <Text style={[styles.tabText, tab === 'storefronts' && styles.tabTextOn]}>Storefronts</Text>
        </Pressable>
        <Pressable style={[styles.tabBtn, tab === 'enquiries' && styles.tabBtnOn]} onPress={() => setTab('enquiries')}>
          <Text style={[styles.tabText, tab === 'enquiries' && styles.tabTextOn]}>Enquiries ({unforwarded})</Text>
        </Pressable>
      </View>

      {tab === 'storefronts' ? (
        <>
          <View style={styles.filterRow}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="Search vendor or slug…"
              placeholderTextColor={colors.textMuted}
              value={sfSearch}
              onChangeText={setSfSearch}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {['all', 'pending', 'active', 'suspended'].map((s) => (
                <Pressable key={s} style={[styles.chip, sfStatus === s && styles.chipOn]} onPress={() => setSfStatus(s)}>
                  <Text style={[styles.chipText, sfStatus === s && styles.chipTextOn]}>{s === 'all' ? 'All' : s}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
          {storefrontsQuery.isLoading ? (
            <LoadingState label="Loading storefronts…" />
          ) : filteredSf.length === 0 ? (
            <EmptyState title="No storefronts" hint="No storefronts match the filters." />
          ) : (
            filteredSf.map((s) => (
              <View key={s.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{s.vendorName}</Text>
                  <Text style={styles.rowSub}>/store/{s.slug}{s.tagline ? ` — ${s.tagline}` : ''}</Text>
                  <Text style={styles.rowMeta}>{s.created_at ? new Date(s.created_at).toLocaleDateString() : ''}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <View style={[styles.badge, s.status === 'active' ? styles.badgeOn : s.status === 'suspended' ? styles.badgeDanger : styles.badgeOff]}>
                    <Text style={[styles.badgeText, s.status === 'active' ? styles.badgeTextOn : s.status === 'suspended' ? styles.badgeTextDanger : styles.badgeTextOff]}>{s.status}</Text>
                  </View>
                  {s.status !== 'active' ? (
                    <Button title="Approve" onPress={() => setStatus.mutate({ id: s.id, status: 'active' })} disabled={setStatus.isPending} />
                  ) : (
                    <Button title="Suspend" variant="destructive" onPress={() => setStatus.mutate({ id: s.id, status: 'suspended' })} disabled={setStatus.isPending} />
                  )}
                </View>
              </View>
            ))
          )}
        </>
      ) : (
        <>
          <View style={styles.filterRow}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="Search name, email, message…"
              placeholderTextColor={colors.textMuted}
              value={enqSearch}
              onChangeText={setEnqSearch}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {['all', 'unforwarded', 'open', 'forwarded', 'resolved'].map((s) => (
                <Pressable key={s} style={[styles.chip, enqStatus === s && styles.chipOn]} onPress={() => setEnqStatus(s)}>
                  <Text style={[styles.chipText, enqStatus === s && styles.chipTextOn]}>{s === 'all' ? 'All' : s}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
          {enquiriesQuery.isLoading ? (
            <LoadingState label="Loading enquiries…" />
          ) : filteredEnq.length === 0 ? (
            <EmptyState title="No enquiries" hint="Storefront enquiries land here." />
          ) : (
            filteredEnq.map((e) => (
              <View key={e.id} style={styles.enqCard}>
                <View style={styles.enqHead}>
                  <Text style={styles.rowTitle}>{e.name}{e.company ? ` · ${e.company}` : ''}</Text>
                  <View style={[styles.badge, e.forwarded_to_vendor ? styles.badgeOn : styles.badgeOff]}>
                    <Text style={[styles.badgeText, e.forwarded_to_vendor ? styles.badgeTextOn : styles.badgeTextOff]}>
                      {e.forwarded_to_vendor ? 'forwarded' : e.status}
                    </Text>
                  </View>
                </View>
                <Text style={styles.rowMeta}>{e.email || '—'}{e.phone ? ` · ${e.phone}` : ''} · /store/{e.vendor_storefronts?.slug}</Text>
                <Text style={styles.enqMsg}>{e.message}</Text>
                {!e.forwarded_to_vendor && (
                  <View style={{ marginTop: 4 }}>
                    <Button
                      title={forward.isPending ? 'Forwarding…' : 'Forward to vendor'}
                      variant="secondary"
                      onPress={() => forward.mutate(e)}
                      disabled={forward.isPending}
                    />
                  </View>
                )}
                {e.admin_reply ? (
                  <Text style={styles.replyText}>Your reply: {e.admin_reply}</Text>
                ) : (
                  <View style={styles.replyRow}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="Type a reply…"
                      placeholderTextColor={colors.textMuted}
                      value={replyText[e.id] || ''}
                      onChangeText={(t) => setReplyText((p) => ({ ...p, [e.id]: t }))}
                    />
                    <Button title="Reply" variant="secondary" onPress={() => reply.mutate(e)} disabled={reply.isPending} />
                  </View>
                )}
              </View>
            ))
          )}
        </>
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
  filterRow: { gap: spacing.sm },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: 8, color: colors.text, backgroundColor: colors.surface,
  },
  chip: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill,
    paddingHorizontal: spacing.sm, paddingVertical: 6, marginLeft: 6, backgroundColor: colors.surface,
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
  badge: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  badgeOn: { backgroundColor: colors.successSoft },
  badgeOff: { backgroundColor: colors.border },
  badgeDanger: { backgroundColor: colors.destructiveSoft },
  badgeText: { ...typography.caption, fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
  badgeTextOn: { color: colors.success },
  badgeTextOff: { color: colors.textMuted },
  badgeTextDanger: { color: colors.destructive },
  enqCard: {
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.sm, marginTop: spacing.sm,
  },
  enqHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  enqMsg: { ...typography.body, color: colors.text, marginTop: 6 },
  replyText: { ...typography.caption, color: colors.textMuted, backgroundColor: colors.background, borderRadius: radius.sm, padding: spacing.sm, marginTop: 6 },
  replyRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', marginTop: 6 },
});

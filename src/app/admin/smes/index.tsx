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
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { EmptyState, LoadingState } from '@/components/States';
import { formatDate } from '@/features/sme/components';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/smes/AllSMEsPage.tsx + shared/smes/SMEsSection —
// sme_profiles joined with profiles + order aggregates. Status derives like
// web useSMEs.determineStatus: no verification documents → pending.
type SmeRow = Record<string, any> & {
  id: string;
  user_id: string;
  sme_id: string | null;
  business_name: string;
  industry: string | null;
  state: string | null;
  country: string | null;
  verification_documents: string[] | null;
  created_at: string;
  email?: string;
  phone?: string;
  full_name?: string;
  status: 'active' | 'pending' | 'suspended';
  orders_count: number;
  total_spent: number;
};

function useSMEs() {
  return useQuery({
    queryKey: ['admin-smes'],
    queryFn: async () => {
      const { data: smeProfiles, error } = await supabase.from('sme_profiles').select('*');
      if (error) throw error;
      const ids = (smeProfiles ?? []).map((s) => s.user_id);
      const [{ data: profiles }, { data: orders }] = await Promise.all([
        ids.length ? supabase.from('profiles').select('user_id, email, phone, full_name').in('user_id', ids) : { data: [] as any[] },
        ids.length ? supabase.from('orders').select('sme_id, id, total_amount, status').in('sme_id', ids) : { data: [] as any[] },
      ]);
      return (smeProfiles ?? []).map((sme) => {
        const profile = profiles?.find((p) => p.user_id === sme.user_id);
        const smeOrders = (orders ?? []).filter((o) => o.sme_id === sme.user_id);
        const spent = smeOrders
          .filter((o) => o.status === 'completed' || o.status === 'delivered')
          .reduce((s, o) => s + (Number(o.total_amount) || 0), 0);
        return {
          ...sme,
          email: profile?.email,
          phone: profile?.phone,
          full_name: profile?.full_name,
          status: !sme.verification_documents || sme.verification_documents.length === 0 ? 'pending' : 'active',
          orders_count: smeOrders.length,
          total_spent: spent,
        } as SmeRow;
      });
    },
  });
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.fieldValue}>{value || 'N/A'}</Text>
    </View>
  );
}

export default function AdminSmesScreen() {
  const smes = useSMEs();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<SmeRow | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = smes.data ?? [];
    if (!q) return rows;
    return rows.filter((s) =>
      s.business_name?.toLowerCase().includes(q) ||
      s.sme_id?.toLowerCase().includes(q) ||
      s.full_name?.toLowerCase().includes(q) ||
      s.email?.toLowerCase().includes(q) ||
      s.industry?.toLowerCase().includes(q),
    );
  }, [smes.data, search]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'SMEs Management' }} />
      <Text style={styles.title}>SMEs Management</Text>
      <Text style={styles.subtitle}>Manage and monitor SME activities on the platform</Text>

      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={16} color={colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name, ID, email, industry…"
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
        />
      </View>
      <Text style={styles.countLine}>{filtered.length} SMEs</Text>

      {smes.isLoading ? (
        <LoadingState label="Loading SMEs…" />
      ) : filtered.length === 0 ? (
        <EmptyState title="No SMEs" hint="No SMEs match your search." />
      ) : (
        filtered.map((s) => (
          <Pressable key={s.id} style={styles.row} onPress={() => setSelected(s)}>
            <View style={{ flex: 1 }}>
              <View style={styles.rowTop}>
                <Text style={styles.rowName} numberOfLines={1}>{s.business_name}</Text>
                <View style={[styles.badge, s.status === 'active' ? styles.badgeOn : styles.badgeWarn]}>
                  <Text style={styles.badgeText}>{s.status}</Text>
                </View>
              </View>
              {!!s.full_name && <Text style={styles.rowSub}>{s.full_name} · {s.sme_id || 'N/A'}</Text>}
              <Text style={styles.rowSub} numberOfLines={1}>{[s.email, s.phone].filter(Boolean).join(' · ')}</Text>
              <Text style={styles.rowMeta}>
                {s.industry || '—'} · {[s.state, s.country].filter(Boolean).join(', ') || '—'} · joined {formatDate(s.created_at)}
              </Text>
              <Text style={styles.rowMeta}>{s.orders_count} orders · {formatNaira(s.total_spent)} spent</Text>
            </View>
            <Pressable
              hitSlop={8}
              onPress={() => s.email && Linking.openURL(`mailto:${s.email}`)}
              style={styles.mailBtn}
            >
              <Ionicons name="mail-outline" size={18} color={colors.primary} />
            </Pressable>
          </Pressable>
        ))
      )}

      {/* View sheet — web SMEViewDialog */}
      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle} numberOfLines={1}>{selected?.business_name}</Text>
              <Pressable onPress={() => setSelected(null)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {selected && (
                <>
                  <Field label="SME ID" value={selected.sme_id} />
                  <Field label="Owner" value={selected.full_name} />
                  <Field label="Email" value={selected.email} />
                  <Field label="Phone" value={selected.phone} />
                  <Field label="Industry" value={selected.industry} />
                  <Field label="Location" value={[selected.state, selected.country].filter(Boolean).join(', ') || null} />
                  <Field label="Joined" value={formatDate(selected.created_at)} />
                  <Field label="Orders" value={`${selected.orders_count}`} />
                  <Field label="Total Spent" value={formatNaira(selected.total_spent)} />
                  <Field label="Annual Revenue" value={selected.annual_revenue != null ? formatNaira(selected.annual_revenue) : null} />
                  <Field label="Credit Score" value={selected.credit_score != null ? `${selected.credit_score}` : null} />
                  <Field label="Verification Documents" value={`${selected.verification_documents?.length ?? 0} uploaded`} />
                  <Field label="Status" value={selected.status} />
                </>
              )}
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
  searchWrap: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, paddingHorizontal: spacing.sm, marginTop: spacing.md,
  },
  searchInput: { flex: 1, paddingVertical: 10, color: colors.text },
  countLine: { ...typography.caption, color: colors.textMuted, marginVertical: spacing.sm },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.sm, marginBottom: spacing.sm,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowName: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  rowSub: { ...typography.caption, color: colors.textMuted },
  rowMeta: { ...typography.caption, color: colors.textMuted, marginTop: 3, fontSize: 11 },
  badge: { borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2 },
  badgeOn: { backgroundColor: colors.successSoft },
  badgeWarn: { backgroundColor: colors.primarySoft },
  badgeText: { ...typography.caption, fontSize: 11, fontWeight: '600', color: colors.text, textTransform: 'capitalize' },
  mailBtn: {
    width: 34, height: 34, borderRadius: radius.md, borderWidth: 1,
    borderColor: colors.border, alignItems: 'center', justifyContent: 'center',
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    padding: spacing.md, maxHeight: '85%',
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  sheetTitle: { ...typography.h3, color: colors.text, flex: 1 },
  field: { paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  fieldLabel: { ...typography.caption, fontSize: 11, color: colors.textMuted },
  fieldValue: { ...typography.body, color: colors.text },
});

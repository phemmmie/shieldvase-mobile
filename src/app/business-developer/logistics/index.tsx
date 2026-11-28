import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/AuthContext';
import { useBizDevLogisticsPartners } from '@/features/bizdev/queries';
import { StatusBadge } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/bizdev/LogisticsPartners.tsx — stats (total / pending /
// approved+active / needs review), search, status filter, partner cards.
const STATUS_FILTERS = ['all', 'pending', 'under_review', 'approved', 'rejected', 'suspended'];

export default function BizDevLogisticsScreen() {
  const { user } = useAuth();
  const query = useBizDevLogisticsPartners(user?.id);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const partners = useMemo(() => query.data ?? [], [query.data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return partners.filter((p: any) => {
      const match =
        !q ||
        (p.company_name || '').toLowerCase().includes(q) ||
        (p.registration_number || '').toLowerCase().includes(q) ||
        (p.company_email || '').toLowerCase().includes(q) ||
        (p.contact_person_name || '').toLowerCase().includes(q);
      return match && (status === 'all' || p.verification_status === status);
    });
  }, [partners, search, status]);

  const stats = useMemo(
    () => ({
      total: partners.length,
      pending: partners.filter((p: any) => p.verification_status === 'pending').length,
      approved: partners.filter((p: any) => p.verification_status === 'approved' && p.is_active).length,
      needsReview: partners.filter((p: any) => ['rejected', 'suspended'].includes(p.verification_status)).length,
    }),
    [partners]
  );

  if (query.isLoading) return <LoadingState label="Loading partners…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Logistics Partners' }} />
      <View style={styles.headRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Logistics Partners</Text>
          <Text style={styles.subtitle}>Onboard and track logistics companies</Text>
        </View>
        <Pressable
          style={styles.addBtn}
          onPress={() => router.push('/business-developer/logistics/onboard' as never)}
        >
          <Ionicons name="add" size={16} color={colors.textOnPrimary} />
          <Text style={styles.addText}>Onboard</Text>
        </Pressable>
      </View>

      <View style={styles.counts}>
        <Count label="Total" value={stats.total} />
        <Count label="Pending" value={stats.pending} tone={colors.warning} />
        <Count label="Active" value={stats.approved} tone={colors.success} />
        <Count label="Needs Review" value={stats.needsReview} tone={colors.destructive} />
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search partners…"
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters}>
        {STATUS_FILTERS.map((s) => (
          <Pressable
            key={s}
            style={[styles.chip, status === s && styles.chipActive]}
            onPress={() => setStatus(s)}
          >
            <Text style={[styles.chipText, status === s && styles.chipTextActive]}>
              {s === 'all' ? 'All' : s.replace('_', ' ')}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {filtered.length === 0 ? (
        <EmptyState title="No partners" hint="Logistics partners you submit will appear here." />
      ) : (
        filtered.map((p: any) => (
          <View key={p.id} style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.cardTitle} numberOfLines={1}>
                {p.company_name || 'Logistics Partner'}
              </Text>
              {p.verification_status ? <StatusBadge status={p.verification_status} /> : null}
            </View>
            <Text style={styles.meta} numberOfLines={1}>
              {[p.contact_person_name, p.company_email].filter(Boolean).join(' · ')}
            </Text>
            {p.registration_number ? (
              <Text style={styles.meta}>Reg: {p.registration_number}</Text>
            ) : null}
          </View>
        ))
      )}
    </ScrollView>
  );
}

function Count({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <View style={styles.count}>
      <Text style={[styles.countValue, tone ? { color: tone } : null]}>{value}</Text>
      <Text style={styles.countLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  addText: { ...typography.caption, color: colors.textOnPrimary, fontWeight: '600' },
  counts: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  count: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.sm,
  },
  countValue: { ...typography.h3, color: colors.text },
  countLabel: { ...typography.micro, color: colors.textMuted },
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
  chipText: { ...typography.caption, color: colors.textMuted, textTransform: 'capitalize' },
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
  cardTitle: { ...typography.bodyStrong, color: colors.text, flex: 1, marginRight: spacing.sm },
  meta: { ...typography.caption, color: colors.textMuted, marginTop: 4 },
});

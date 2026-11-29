import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAdminLogisticsCompanies } from '@/features/admin/queries';
import { EmptyState, LoadingState } from '@/components/States';
import { formatDate } from '@/features/sme/components';
import { colors, radius, spacing, typography } from '@/theme';

const TABS = ['all', 'pending', 'under_review', 'approved', 'rejected', 'suspended'] as const;

// Web parity: views/admin/logistics/LogisticsPartnersPage.tsx —
// logistics_companies directory with search + verification-status tabs.
export default function AdminLogisticsScreen() {
  const companiesQuery = useAdminLogisticsCompanies();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<(typeof TABS)[number]>('all');

  const companies = useMemo(() => companiesQuery.data ?? [], [companiesQuery.data]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies.filter((c) => {
      if (tab !== 'all' && c.verification_status !== tab) return false;
      return !q || c.company_name.toLowerCase().includes(q);
    });
  }, [companies, search, tab]);

  if (companiesQuery.isLoading) return <LoadingState label="Loading partners…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Admin · Logistics' }} />
      <Text style={styles.title}>Logistics Partners</Text>
      <Text style={styles.subtitle}>{companies.length} registered companies</Text>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search companies…"
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs}>
        {TABS.map((t) => (
          <Pressable key={t} style={[styles.tab, tab === t && styles.tabActive]} onPress={() => setTab(t)}>
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>{t.replace('_', ' ')}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {filtered.length === 0 ? (
        <EmptyState title="No partners" hint="No logistics companies match this filter." />
      ) : (
        filtered.map((c) => (
          <View key={c.id} style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.name} numberOfLines={1}>{c.company_name}</Text>
              <View style={[styles.badge, c.is_active && c.verification_status === 'approved' && styles.badgeOk]}>
                <Text style={styles.badgeText}>{c.verification_status}</Text>
              </View>
            </View>
            <Text style={styles.meta}>
              Onboarded by {c.onboarded_by_name} · {formatDate(c.created_at)}
            </Text>
          </View>
        ))
      )}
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
  tabs: { marginTop: spacing.sm, marginBottom: spacing.sm },
  tab: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    marginRight: spacing.sm,
    backgroundColor: colors.surface,
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { ...typography.caption, color: colors.textMuted, textTransform: 'capitalize' },
  tabTextActive: { color: colors.textOnPrimary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  name: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  badge: {
    borderRadius: 999,
    backgroundColor: colors.warning + '20',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  badgeOk: { backgroundColor: colors.success + '20' },
  badgeText: { ...typography.caption, color: colors.textMuted, textTransform: 'capitalize' },
  meta: { ...typography.caption, color: colors.textFaint, marginTop: 4 },
});

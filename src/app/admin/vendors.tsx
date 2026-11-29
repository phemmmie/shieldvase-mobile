import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAdminVendors, type AdminVendor } from '@/features/admin/queries';
import { EmptyState, LoadingState } from '@/components/States';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

const TABS = ['all', 'active', 'pending', 'suspended'] as const;

// Web parity: app/(dashboard)/admin/vendors — vendor directory with
// search + status filter (active/pending/suspended buckets).
export default function AdminVendorsScreen() {
  const vendorsQuery = useAdminVendors();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<(typeof TABS)[number]>('all');

  const vendors = useMemo(() => vendorsQuery.data ?? [], [vendorsQuery.data]);
  const bucket = (v: AdminVendor) => (v.is_suspended ? 'suspended' : v.status);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vendors.filter((v) => {
      if (tab !== 'all' && bucket(v) !== tab) return false;
      if (!q) return true;
      return v.business_name.toLowerCase().includes(q) || v.email.toLowerCase().includes(q);
    });
  }, [vendors, search, tab]);

  if (vendorsQuery.isLoading) return <LoadingState label="Loading vendors…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Admin · Vendors' }} />
      <Text style={styles.title}>Vendors</Text>
      <Text style={styles.subtitle}>{vendors.length} registered vendors</Text>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by business name or email…"
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs}>
        {TABS.map((t) => (
          <Pressable key={t} style={[styles.tab, tab === t && styles.tabActive]} onPress={() => setTab(t)}>
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>{t}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {filtered.length === 0 ? (
        <EmptyState title="No vendors" hint="No vendors match the current filters." />
      ) : (
        filtered.map((v) => (
          <View key={v.user_id} style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.name} numberOfLines={1}>{v.business_name}</Text>
              <StatusBadge status={bucket(v)} />
            </View>
            {v.email ? <Text style={styles.email}>{v.email}</Text> : null}
            <View style={styles.cardBottom}>
              <Text style={styles.meta}>
                {v.product_count} products · {formatNaira(v.order_total)} orders · joined {formatDate(v.created_at)}
              </Text>
            </View>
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
  tabText: { ...typography.caption, color: colors.textMuted },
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
  email: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  cardBottom: { marginTop: spacing.sm },
  meta: { ...typography.caption, color: colors.textFaint },
});

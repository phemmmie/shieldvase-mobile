import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/AuthContext';
import { useVendorGroupBuys } from '@/features/vendor/queries';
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
});

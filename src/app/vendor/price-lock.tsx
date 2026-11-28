import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/AuthContext';
import { useVendorPriceLocks } from '@/features/vendor/queries';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { formatNaira } from '@/utils/money';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/vendor/PriceLock.tsx — header, search, Active/Completed/
// Expired tabs. Cards show product, locked price, verified locked quantity
// (derived from participant payment_status) and participant count.
const TABS = ['active', 'completed', 'expired'] as const;
const MOUNTED_AT = Date.now();

export default function VendorPriceLockScreen() {
  const { user } = useAuth();
  const query = useVendorPriceLocks(user?.id);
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

  if (query.isLoading) return <LoadingState label="Loading price locks…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Price Lock Deals' }} />
      <Text style={styles.title}>Price Lock Deals</Text>
      <Text style={styles.subtitle}>View price lock deals available for your products</Text>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search price locks..."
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
        <EmptyState title="No price locks" hint={`No ${tab} price lock deals found.`} />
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
              {d.locked_price != null ? (
                <Text style={styles.meta}>Locked at {formatNaira(d.locked_price)}</Text>
              ) : null}
              <Text style={styles.meta}>
                {d.verified_locked_quantity} verified locked
                {d.current_locked_quantity != null ? ` / ${d.current_locked_quantity} total` : ''}
              </Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.meta}>{d.participants.length} participants</Text>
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

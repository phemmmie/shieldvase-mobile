import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useShippingPartners } from '@/features/vendor/queries';
import { EmptyState, LoadingState } from '@/components/States';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/vendor/ShippingPartners.tsx — searchable partner list
// (name / locations) with rating and status.
export default function ShippingPartnersScreen() {
  const query = useShippingPartners();
  const [search, setSearch] = useState('');
  const partners = useMemo(() => query.data ?? [], [query.data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return partners;
    return partners.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.locations.some((l) => l.toLowerCase().includes(q))
    );
  }, [partners, search]);

  if (query.isLoading) return <LoadingState label="Loading partners…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Shipping Partners' }} />
      <Text style={styles.title}>Shipping Partners</Text>
      <Text style={styles.subtitle}>Manage shipping collaborations and delivery network</Text>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search partners or locations…"
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {filtered.length === 0 ? (
        <EmptyState title="No partners" hint="Shipping partners will appear here." />
      ) : (
        filtered.map((p) => (
          <View key={p.id} style={styles.card}>
            <View style={styles.cardTop}>
              <Ionicons name="bus-outline" size={18} color={colors.primary} />
              <Text style={styles.cardTitle} numberOfLines={1}>{p.name}</Text>
              {p.rating != null ? (
                <View style={styles.rating}>
                  <Ionicons name="star" size={12} color={colors.warning} />
                  <Text style={styles.ratingText}>{p.rating}</Text>
                </View>
              ) : null}
            </View>
            {p.locations.length > 0 ? (
              <Text style={styles.meta}>
                <Ionicons name="location-outline" size={12} color={colors.textMuted} />{' '}
                {p.locations.join(', ')}
              </Text>
            ) : null}
            {p.contact_phone ? <Text style={styles.meta}>{p.contact_phone}</Text> : null}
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardTitle: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  ratingText: { ...typography.caption, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm },
});

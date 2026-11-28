import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useVendorCategories } from '@/features/vendor/queries';
import { EmptyState, LoadingState } from '@/components/States';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/vendor/ProductCategories.tsx — browse category tree with
// per-category product counts; tapping opens the public category page.
export default function VendorProductCategoriesScreen() {
  const query = useVendorCategories();
  const [search, setSearch] = useState('');
  const categories = useMemo(() => query.data ?? [], [query.data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q ? categories.filter((c) => c.name.toLowerCase().includes(q)) : categories;
    const roots = list.filter((c) => !c.parent_id);
    const children = list.filter((c) => c.parent_id);
    // Roots first with their children nested beneath.
    return roots.flatMap((r) => [r, ...children.filter((c) => c.parent_id === r.id)]);
  }, [categories, search]);

  if (query.isLoading) return <LoadingState label="Loading categories…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Product Categories' }} />
      <Text style={styles.title}>Product Categories</Text>
      <Text style={styles.subtitle}>Browse product types</Text>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search categories…"
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {filtered.length === 0 ? (
        <EmptyState title="No categories" hint="Categories matching your search appear here." />
      ) : (
        filtered.map((c) => (
          <Pressable
            key={c.id}
            style={[styles.row, c.parent_id && styles.childRow]}
            onPress={() => router.push(`/category/${c.id}`)}
          >
            <Ionicons
              name={c.parent_id ? 'return-down-forward-outline' : 'pricetag-outline'}
              size={16}
              color={c.parent_id ? colors.textFaint : colors.primary}
            />
            <Text style={styles.rowTitle} numberOfLines={1}>{c.name}</Text>
            <Text style={styles.count}>{c.product_count}</Text>
            <Ionicons name="chevron-forward" size={14} color={colors.textFaint} />
          </Pressable>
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  childRow: { marginLeft: spacing.lg, backgroundColor: colors.background },
  rowTitle: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  count: { ...typography.caption, color: colors.textMuted },
});

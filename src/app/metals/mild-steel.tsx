import React, { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/subcategories/metals/MildSteel.tsx —
// MildSteelSidebar (category list) + ProductGrid over static
// data/metalProducts. On web "View Details" links to /metals/products/[id]
// which has no route; on mobile it deep-links into the real catalog.
const CATEGORIES = [
  { id: 'mild-steel', name: 'Mild Steel', description: 'Long products' },
  { id: 'stainless-steel', name: 'Stainless Steel', description: 'Structural steel products' },
  { id: 'steel-pipes', name: 'Steel Pipes', description: 'Various pipes and tubes' },
];

interface MetalProduct {
  id: string;
  title: string;
  description: string;
  price: string;
  image: string;
  category: string;
  availableIn: { city: string; brand: string }[];
}

const PRODUCTS: MetalProduct[] = [
  {
    id: '1',
    title: 'Steel Pipes',
    description: 'High-quality steel pipes for industrial applications',
    price: '$500/ton',
    image: 'https://lovable-uploads.s3.amazonaws.com/881c5b52-9441-4163-a949-ece4ba247290.png',
    category: 'pipes',
    availableIn: [
      { city: 'Lagos', brand: 'Steel Corp' },
      { city: 'Abuja', brand: 'Metal Works' },
    ],
  },
  {
    id: '2',
    title: 'Steel Coils',
    description: 'Premium quality steel coils for manufacturing',
    price: '$600/ton',
    image: 'https://lovable-uploads.s3.amazonaws.com/c862b11b-1bed-46f5-b3c5-f6668dbde03f.png',
    category: 'coils',
    availableIn: [
      { city: 'Port Harcourt', brand: 'Metal Industries' },
      { city: 'Kano', brand: 'Steel Works' },
    ],
  },
];

export default function MildSteelScreen() {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const filtered = useMemo(
    () => (selectedCategory ? PRODUCTS.filter((p) => p.category === selectedCategory) : PRODUCTS),
    [selectedCategory],
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Mild Steel' }} />
      <Text style={styles.title}>Mild Steel Products</Text>
      <Text style={styles.subtitle}>Browse our selection of high-quality mild steel products</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters}>
        <Pressable
          style={[styles.chip, selectedCategory === null && styles.chipActive]}
          onPress={() => setSelectedCategory(null)}
        >
          <Text style={[styles.chipText, selectedCategory === null && styles.chipTextActive]}>
            All Products
          </Text>
        </Pressable>
        {CATEGORIES.map((c) => (
          <Pressable
            key={c.id}
            style={[styles.chip, selectedCategory === c.id && styles.chipActive]}
            onPress={() => setSelectedCategory(c.id)}
          >
            <Text style={[styles.chipText, selectedCategory === c.id && styles.chipTextActive]}>
              {c.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {filtered.map((p) => (
        <View key={p.id} style={styles.card}>
          <Image source={{ uri: p.image }} style={styles.image} resizeMode="cover" />
          <View style={styles.cardBody}>
            <Text style={styles.cardTitle}>{p.title}</Text>
            <Text style={styles.cardDesc}>{p.description}</Text>
            <Text style={styles.cardPrice}>{p.price}</Text>
            <View style={styles.availRow}>
              {p.availableIn.map((a) => (
                <View key={`${a.city}-${a.brand}`} style={styles.availChip}>
                  <Text style={styles.availText}>
                    {a.city} · {a.brand}
                  </Text>
                </View>
              ))}
            </View>
            <Pressable
              style={styles.detailsBtn}
              onPress={() => router.push('/category/construction-materials?search=steel' as any)}
            >
              <Text style={styles.detailsBtnText}>View Details</Text>
            </Pressable>
          </View>
        </View>
      ))}
      {filtered.length === 0 && (
        <Text style={styles.empty}>No products found for this category.</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FDF5E6' },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h1, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 4 },
  filters: { marginVertical: spacing.md },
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
  chipText: { ...typography.caption, color: colors.textMuted },
  chipTextActive: { color: colors.textOnPrimary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    marginBottom: spacing.md,
  },
  image: { width: '100%', height: 160, backgroundColor: colors.surfaceAlt },
  cardBody: { padding: spacing.md },
  cardTitle: { ...typography.h3, color: colors.text },
  cardDesc: { ...typography.body, color: colors.textMuted, marginTop: 4 },
  cardPrice: { ...typography.bodyStrong, color: colors.primary, marginTop: spacing.sm },
  availRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm },
  availChip: {
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  availText: { ...typography.caption, color: colors.textMuted },
  detailsBtn: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    marginTop: spacing.md,
  },
  detailsBtnText: { ...typography.bodyStrong, color: colors.primary },
  empty: { ...typography.body, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.xl },
});

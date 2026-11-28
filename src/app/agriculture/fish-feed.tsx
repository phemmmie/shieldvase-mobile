import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { FeaturedProductsTable, type LandedProduct } from '@/features/landers/FeaturedProductsTable';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/agriculture/FishFeed.tsx
const PRODUCTS: LandedProduct[] = [
  { name: 'Fish Feed', subCategory: 'Floating fish feed', price: '-', quantity: 0, city: 'Ogun State', brand: 'Chemical and Allied Products' },
  { name: 'Fish Feed', subCategory: 'Sinking fish feed', price: '-', quantity: 0, city: 'Lagos', brand: 'Dangote Cement' },
  { name: 'Fish Feed', subCategory: 'Pelleted feed', price: '-', quantity: 0, city: 'Abuja', brand: 'Falcon Chemicals' },
  { name: 'Fish Feed', subCategory: 'Extruded feed', price: '-', quantity: 0, city: 'Ibadan', brand: 'BUA Cement' },
  { name: 'Fish Feed', subCategory: 'Fry feed', price: '-', quantity: 0, city: 'Kano', brand: 'NNPC' },
  { name: 'Fish Feed', subCategory: 'Grow-out feed', price: '-', quantity: 0, city: 'Kaduna', brand: 'Seplat Petroleum Development' },
];

export default function FishFeedScreen() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Fish Feed' }} />
      <View style={styles.hero}>
        <Ionicons name="fish-outline" size={44} color={colors.primary} />
        <Text style={styles.title}>Fish Feed Products</Text>
        <Text style={styles.subtitle}>
          Explore our comprehensive range of high-quality fish feed products, specially formulated
          to enhance growth, health, and productivity in your aquaculture operations.
        </Text>
      </View>
      <View style={styles.categoryCard}>
        <Text style={styles.categoryTitle}>Fish Feed Products</Text>
        <Text style={styles.categoryDesc}>
          Premium quality fish feed for optimal growth and health of your aquaculture.
        </Text>
      </View>
      <FeaturedProductsTable products={PRODUCTS} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FDF5E6' },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  hero: { alignItems: 'center', paddingVertical: spacing.lg },
  title: { ...typography.h1, color: colors.text, marginTop: spacing.sm, textAlign: 'center' },
  subtitle: { ...typography.body, color: colors.textMuted, textAlign: 'center', marginTop: spacing.sm },
  categoryCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  categoryTitle: { ...typography.h3, color: colors.text },
  categoryDesc: { ...typography.body, color: colors.textMuted, marginTop: 4, textAlign: 'center' },
});

import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { FeaturedProductsTable, type LandedProduct } from '@/features/landers/FeaturedProductsTable';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/agriculture/ChickenFeed.tsx
const PRODUCTS: LandedProduct[] = [
  { name: 'Chicken Feed', subCategory: 'Starter feed', price: '-', quantity: 0, city: 'Ogun State', brand: 'Chemical and Allied Products' },
  { name: 'Chicken Feed', subCategory: 'Grower feed', price: '-', quantity: 0, city: 'Lagos', brand: 'Dangote Cement' },
  { name: 'Chicken Feed', subCategory: 'Layer feed', price: '-', quantity: 0, city: 'Abuja', brand: 'Falcon Chemicals' },
  { name: 'Chicken Feed', subCategory: 'Broiler feed', price: '-', quantity: 0, city: 'Ibadan', brand: 'BUA Cement' },
  { name: 'Chicken Feed', subCategory: 'Organic feed', price: '-', quantity: 0, city: 'Kano', brand: 'NNPC' },
  { name: 'Chicken Feed', subCategory: 'Medicated feed', price: '-', quantity: 0, city: 'Kaduna', brand: 'Seplat Petroleum Development' },
];

export default function ChickenFeedScreen() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Chicken Feed' }} />
      <View style={styles.hero}>
        <Ionicons name="leaf-outline" size={44} color={colors.primary} />
        <Text style={styles.title}>Chicken Feed Products</Text>
        <Text style={styles.subtitle}>
          Discover our comprehensive range of high-quality chicken feed products, scientifically
          formulated to meet the nutritional needs of your poultry at every stage of growth and
          production.
        </Text>
      </View>
      <View style={styles.categoryCard}>
        <Text style={styles.categoryTitle}>Chicken Feed Products</Text>
        <Text style={styles.categoryDesc}>
          High-quality chicken feed products formulated for different growth stages and production
          needs.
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

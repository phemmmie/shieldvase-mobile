import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { FeaturedProductsTable } from '@/features/landers/FeaturedProductsTable';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/agriculture/Poultry.tsx — hero, category card, two
// sub-lander links (chicken-feed / fish-feed), featured products table.
export default function PoultryScreen() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Poultry Products' }} />
      <View style={styles.hero}>
        <Ionicons name="egg-outline" size={44} color={colors.primary} />
        <Text style={styles.title}>Poultry Products</Text>
        <Text style={styles.subtitle}>
          A comprehensive platform for all your poultry farming needs. Explore a wide range of
          poultry products, from live poultry and poultry meat to eggs and processed poultry,
          tailored to meet the demands of farmers and agricultural businesses.
        </Text>
      </View>

      <View style={styles.categoryCard}>
        <Text style={styles.categoryTitle}>Poultry Products</Text>
        <Text style={styles.categoryDesc}>High-quality poultry products for your farming needs</Text>
      </View>

      <View style={styles.linkGrid}>
        <Pressable style={styles.linkCard} onPress={() => router.push('/agriculture/chicken-feed' as any)}>
          <Ionicons name="leaf-outline" size={28} color={colors.primary} />
          <Text style={styles.linkTitle}>Chicken Feed</Text>
          <Text style={styles.linkDesc}>
            Find the best feed for your chickens, including starter, grower, layer, and broiler feed.
          </Text>
          <Text style={styles.linkCta}>Browse Catalog</Text>
        </Pressable>
        <Pressable style={styles.linkCard} onPress={() => router.push('/agriculture/fish-feed' as any)}>
          <Ionicons name="fish-outline" size={28} color={colors.primary} />
          <Text style={styles.linkTitle}>Fish Feed</Text>
          <Text style={styles.linkDesc}>
            Discover high-quality fish feed for all stages of fish growth, from fry to grow-out.
          </Text>
          <Text style={styles.linkCta}>Learn More</Text>
        </Pressable>
      </View>

      <FeaturedProductsTable />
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
    marginBottom: spacing.md,
  },
  categoryTitle: { ...typography.h3, color: colors.text },
  categoryDesc: { ...typography.body, color: colors.textMuted, marginTop: 4, textAlign: 'center' },
  linkGrid: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  linkCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    alignItems: 'center',
  },
  linkTitle: { ...typography.h3, color: colors.text, marginTop: spacing.sm },
  linkDesc: { ...typography.caption, color: colors.textMuted, textAlign: 'center', marginTop: 4 },
  linkCta: { ...typography.caption, color: colors.primary, fontWeight: '600', marginTop: spacing.sm },
});

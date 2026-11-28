import React, { useMemo } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { useAuth } from '@/features/auth/AuthContext';
import { useVendorProfile, useVendorStorefront } from '@/features/vendor/queries';
import { StatCard } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { formatNaira } from '@/utils/money';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/vendor/Storefront.tsx — storefront info, publish state,
// product grid preview, referral stats.
export default function VendorStorefrontScreen() {
  const { user } = useAuth();
  const query = useVendorStorefront(user?.id);
  const profileQuery = useVendorProfile(user?.id);
  const data = query.data;

  const products = useMemo(() => data?.products ?? [], [data?.products]);
  const inStock = products.filter((p) => (p.stock_quantity ?? 0) > 0).length;

  if (query.isLoading) return <LoadingState label="Loading storefront…" />;

  const storefront = data?.storefront;
  const slug = storefront?.slug || profileQuery.data?.vendor_id;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'My Storefront' }} />
      <Text style={styles.title}>My Storefront</Text>
      <Text style={styles.subtitle}>Your public branded page</Text>

      {storefront?.banner_url ? (
        <Image source={{ uri: storefront.banner_url }} style={styles.banner} resizeMode="cover" />
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          {storefront?.headline || profileQuery.data?.business_name || 'Your storefront'}
        </Text>
        {storefront?.description ? (
          <Text style={styles.meta}>{storefront.description}</Text>
        ) : null}
        <Text style={styles.meta}>
          Status: {storefront?.is_published ? 'Published' : 'Not published'}
          {slug ? ` · /store/${slug}` : ''}
        </Text>
        {slug ? (
          <View style={{ marginTop: spacing.sm }}>
            <Button
              title="Preview storefront"
              variant="outline"
              size="sm"
              onPress={() => router.push(`/store/${slug}`)}
            />
          </View>
        ) : null}
      </View>

      <View style={styles.statGrid}>
        <StatCard label="Live products" value={String(products.length)} icon="cube-outline" tone={colors.primary} />
        <StatCard label="In stock" value={String(inStock)} icon="checkmark-circle-outline" tone={colors.success} />
        <StatCard label="Referral orders" value={String(data?.referralOrderCount ?? 0)} icon="people-outline" tone={colors.info} />
      </View>

      <Text style={styles.sectionTitle}>Products</Text>
      {products.length === 0 ? (
        <EmptyState title="No products" hint="Add products to show them on your storefront." />
      ) : (
        products.map((p) => (
          <View key={p.id} style={styles.productRow}>
            {p.image ? (
              <Image source={{ uri: p.image }} style={styles.thumb} />
            ) : (
              <View style={[styles.thumb, styles.thumbPlaceholder]} />
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle} numberOfLines={1}>{p.name}</Text>
              <Text style={styles.rowMeta}>
                {(p.stock_quantity ?? 0) > 0 ? `${p.stock_quantity} in stock` : 'Out of stock'}
              </Text>
            </View>
            {p.price != null ? (
              <Text style={styles.rowAmount}>
                {formatNaira(p.price)}{p.price_unit ? `/${p.price_unit}` : ''}
              </Text>
            ) : null}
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
  banner: { width: '100%', height: 140, borderRadius: 12, marginTop: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  cardTitle: { ...typography.h3, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted, marginTop: 4 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  sectionTitle: { ...typography.h3, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  thumb: { width: 44, height: 44, borderRadius: 8 },
  thumbPlaceholder: { backgroundColor: colors.border },
  rowTitle: { ...typography.bodyStrong, color: colors.text },
  rowMeta: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  rowAmount: { ...typography.bodyStrong, color: colors.text },
});

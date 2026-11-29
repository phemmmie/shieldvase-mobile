import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { useAdminStats } from '@/features/admin/queries';
import { LinkRow, StatCard } from '@/features/sme/components';
import { LoadingState } from '@/components/States';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/Dashboard.tsx — platform-wide stat cards with
// period-over-period % change, plus the admin navigation menu.
export default function AdminDashboardScreen() {
  const stats = useAdminStats(30);

  if (stats.isLoading) return <LoadingState label="Loading dashboard…" />;

  const s = stats.data;
  const change = (n?: number) => `${(n ?? 0) >= 0 ? '+' : ''}${n ?? 0}% vs prior 30 days`;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Admin Dashboard' }} />
      <Text style={styles.title}>Admin Dashboard</Text>
      <Text style={styles.subtitle}>Platform overview — last 30 days</Text>

      <View style={styles.statsGrid}>
        <StatCard icon="storefront-outline" label="Vendors" value={`${s?.totalVendors ?? 0}`} />
        <StatCard icon="people-outline" label="SMEs" value={`${s?.totalSMEs ?? 0}`} />
        <StatCard icon="cube-outline" label="Products" value={`${s?.totalProducts ?? 0}`} />
        <StatCard icon="cart-outline" label="Orders" value={`${s?.totalOrders ?? 0}`} />
      </View>
      <Text style={styles.changeLine}>{change(s?.vendorsChange).replace('prior 30 days', 'vendors')} · {change(s?.ordersChange).replace('prior 30 days', 'orders')}</Text>

      <Text style={styles.sectionTitle}>Operations</Text>
      <View style={styles.card}>
        <LinkRow icon="card-outline" label="Payments & Payouts" hint="Processing, refunds, charges & settlements" href={'/admin/payments' as any} />
        <LinkRow icon="cart-outline" label="Orders" hint="All orders across the platform" href={'/admin/orders' as any} />
        <LinkRow icon="alert-circle-outline" label="Order disputes" hint="Customer & vendor dispute resolution" href={'/admin/disputes' as any} />
        <LinkRow icon="storefront-outline" label="Vendors" hint="Vendor directory & status" href={'/admin/vendors' as any} />
        <LinkRow icon="ban-outline" label="Suspended vendors" hint="Active suspensions & reinstatement" href={'/admin/suspended-vendors' as any} />
        <LinkRow icon="bus-outline" label="Logistics partners" hint="Logistics companies & verification" href={'/admin/logistics' as any} />
        <LinkRow icon="pricetags-outline" label="Deal settlements" hint="Group buy & price lock payouts" href={'/admin/deals' as any} />
        <LinkRow icon="chatbubbles-outline" label="Messages" hint="Vendor ↔ admin conversations" href={'/admin/messages' as any} />
        <LinkRow icon="mail-outline" label="Contact submissions" hint="Support inbox from the contact form" href={'/admin/contact-submissions' as any} />
      </View>

      <Text style={styles.sectionTitle}>Catalog</Text>
      <View style={styles.card}>
        <LinkRow icon="cube-outline" label="Unified products" hint="Catalog products, approval & visibility" href={'/admin/unified-products' as any} />
        <LinkRow icon="list-outline" label="Vendor products" hint="Vendor-listed products directory" href={'/admin/products' as any} />
        <LinkRow icon="images-outline" label="Media library" hint="Product & static S3 assets" href={'/admin/media' as any} />
        <LinkRow icon="help-circle-outline" label="FAQ management" hint="Categories & Q&A content" href={'/admin/faq' as any} />
        <LinkRow icon="document-text-outline" label="Guides" hint="Published & draft guides" href={'/admin/guides' as any} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  sectionTitle: { ...typography.h3, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  changeLine: { ...typography.caption, color: colors.textFaint, marginTop: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
});

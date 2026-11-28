import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { useAuth } from '@/features/auth/AuthContext';
import { useBizDevVendorProducts, useBizDevVendors } from '@/features/bizdev/queries';
import { StatCard } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/bizdev/Analytics.tsx — KPI cards, 6-month onboarding
// trend, cumulative growth, products-per-vendor, top performing vendors.
export default function BizDevAnalyticsScreen() {
  const { user } = useAuth();
  const vendorsQuery = useBizDevVendors(user?.id);
  const vendorUserIds = useMemo(
    () => (vendorsQuery.data || []).map((v) => v.userId),
    [vendorsQuery.data]
  );
  const productsQuery = useBizDevVendorProducts(user?.id, vendorUserIds);

  const vendors = useMemo(() => vendorsQuery.data ?? [], [vendorsQuery.data]);
  const products = useMemo(() => productsQuery.data ?? [], [productsQuery.data]);

  const analytics = useMemo(() => {
    const now = new Date();
    const thisMonth = vendors.filter((v) => {
      const d = new Date(v.assignedAt || v.createdAt);
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }).length;
    const verified = vendors.filter((v) => v.verificationStatus === 'verified').length;
    const verificationRate = vendors.length ? Math.round((verified / vendors.length) * 100) : 0;

    const trend = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
      const count = vendors.filter((v) => {
        const vd = new Date(v.assignedAt || v.createdAt);
        return vd.getFullYear() === d.getFullYear() && vd.getMonth() === d.getMonth();
      }).length;
      return {
        month: d.toLocaleString('en', { month: 'short' }),
        count,
        cumulative: vendors.filter(
          (v) => new Date(v.assignedAt || v.createdAt) < new Date(d.getFullYear(), d.getMonth() + 1, 1)
        ).length,
      };
    });

    const perVendor = [...vendors]
      .sort((a, b) => b.productCount - a.productCount)
      .slice(0, 8)
      .map((v) => ({ name: v.businessName, count: v.productCount }));

    return { thisMonth, verified, verificationRate, trend, perVendor };
  }, [vendors]);

  if (vendorsQuery.isLoading || productsQuery.isLoading) {
    return <LoadingState label="Loading analytics…" />;
  }

  const maxTrend = Math.max(...analytics.trend.map((t) => t.count), 1);
  const maxCumulative = Math.max(...analytics.trend.map((t) => t.cumulative), 1);
  const maxVendor = Math.max(...analytics.perVendor.map((v) => v.count), 1);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Performance Analytics' }} />
      <Text style={styles.title}>Performance Analytics</Text>
      <Text style={styles.subtitle}>Track your onboarding and product metrics</Text>

      <View style={styles.statGrid}>
        <StatCard label="Total vendors" value={String(vendors.length)} icon="people-outline" tone={colors.success} />
        <StatCard label="This month" value={String(analytics.thisMonth)} icon="calendar-outline" tone={colors.info} />
        <StatCard label="Verified" value={`${analytics.verificationRate}%`} icon="checkmark-circle-outline" tone={colors.warning} />
        <StatCard label="Products added" value={String(products.length)} icon="cube-outline" tone="#9333EA" />
      </View>

      <Text style={styles.sectionTitle}>Monthly Onboarding Trend</Text>
      <View style={styles.card}>
        {analytics.trend.map((t) => (
          <View key={t.month} style={styles.barRow}>
            <Text style={styles.barLabel}>{t.month}</Text>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: `${(t.count / maxTrend) * 100}%` }]} />
            </View>
            <Text style={styles.barValue}>{t.count}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.sectionTitle}>Cumulative Growth</Text>
      <View style={styles.card}>
        {analytics.trend.map((t) => (
          <View key={t.month} style={styles.barRow}>
            <Text style={styles.barLabel}>{t.month}</Text>
            <View style={styles.barTrack}>
              <View
                style={[styles.barFill, styles.barFillAlt, { width: `${(t.cumulative / maxCumulative) * 100}%` }]}
              />
            </View>
            <Text style={styles.barValue}>{t.cumulative}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.sectionTitle}>Products Per Vendor</Text>
      {analytics.perVendor.length === 0 ? (
        <EmptyState title="No vendor data" hint="Vendor product counts appear after onboarding." />
      ) : (
        <View style={styles.card}>
          {analytics.perVendor.map((v) => (
            <View key={v.name} style={styles.barRow}>
              <Text style={styles.barLabelWide} numberOfLines={1}>{v.name}</Text>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${(v.count / maxVendor) * 100}%` }]} />
              </View>
              <Text style={styles.barValue}>{v.count}</Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  sectionTitle: { ...typography.h3, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 4 },
  barLabel: { ...typography.caption, color: colors.textMuted, width: 34 },
  barLabelWide: { ...typography.caption, color: colors.textMuted, width: 100 },
  barTrack: { flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.border },
  barFill: { height: 10, borderRadius: 5, backgroundColor: colors.primary },
  barFillAlt: { backgroundColor: colors.success },
  barValue: { ...typography.caption, color: colors.text, width: 28, textAlign: 'right' },
});

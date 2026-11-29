import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import {
  AdminErrorBox, ChipRow, PaymentStatCard, StatusPill,
} from '@/features/admin/payments';
import {
  useAdminAbandonedCarts, useAdminEngagementMetrics,
  useFeatureEngagement, useUserActivity,
} from '@/features/admin/analytics';
import { MiniBars, BarRow } from '@/features/admin/charts';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/analytics/EngagementPage.tsx — DAU/MAU, retention,
// user activity chart, feature engagement, abandoned carts.

const RANGE_OPTIONS = [
  { value: '7days', label: '7 days' },
  { value: '30days', label: '30 days' },
  { value: '90days', label: '90 days' },
] as const;

const ngn = (n: number) => `₦${n.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;

export default function EngagementScreen() {
  const [dateRange, setDateRange] = useState<string>('30days');

  const metrics = useAdminEngagementMetrics(dateRange);
  const activity = useUserActivity(dateRange === '7days' ? '7days' : '30days');
  const features = useFeatureEngagement(dateRange);
  const carts = useAdminAbandonedCarts(dateRange);

  const m = metrics.data;
  const maxFeatureViews = Math.max(1, ...(features.data ?? []).map((f) => f.views));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Engagement' }} />
      <Text style={styles.title}>User Engagement</Text>
      <Text style={styles.subtitle}>Active users, retention, feature usage, abandoned carts</Text>

      <ChipRow options={RANGE_OPTIONS as any} value={dateRange} onChange={setDateRange} />

      <AdminErrorBox
        error={metrics.error ?? activity.error ?? features.error ?? carts.error}
        onRetry={() => { metrics.refetch(); activity.refetch(); features.refetch(); carts.refetch(); }}
      />

      <View style={styles.statsRow}>
        <PaymentStatCard label="Daily active" value={m?.dailyActiveUsers ?? '…'} />
        <PaymentStatCard label="Monthly active" value={m?.monthlyActiveUsers ?? '…'} />
      </View>
      <View style={styles.statsRow}>
        <PaymentStatCard label="Retention rate" value={m ? `${m.retentionRate.toFixed(1)}%` : '…'} />
        <PaymentStatCard label="Cart abandonment" value={m ? `${m.abandonedCartRate.toFixed(1)}%` : '…'} tone="#B45309" />
      </View>

      <Text style={styles.sectionTitle}>User activity</Text>
      <View style={styles.card}>
        {activity.isLoading ? (
          <Text style={styles.empty}>Loading activity…</Text>
        ) : (activity.data ?? []).length === 0 ? (
          <Text style={styles.empty}>No activity in this window.</Text>
        ) : (
          <>
            <Text style={styles.legend}>New users (bars)</Text>
            <MiniBars
              data={(activity.data ?? []).map((d) => ({ label: d.date.slice(5), value: d.newUsers }))}
            />
            <Text style={[styles.legend, { marginTop: spacing.sm }]}>Returning users (bars)</Text>
            <MiniBars
              data={(activity.data ?? []).map((d) => ({ label: d.date.slice(5), value: d.returningUsers }))}
            />
          </>
        )}
      </View>

      <Text style={styles.sectionTitle}>Feature engagement</Text>
      <View style={styles.card}>
        {features.isLoading ? (
          <Text style={styles.empty}>Loading features…</Text>
        ) : (features.data ?? []).length === 0 ? (
          <Text style={styles.empty}>No feature activity in this window.</Text>
        ) : (
          (features.data ?? []).map((f) => (
            <BarRow
              key={f.feature}
              label={f.feature}
              value={f.views}
              max={maxFeatureViews}
              right={`${f.views} views · ${f.interactions} interactions`}
            />
          ))
        )}
      </View>

      <Text style={styles.sectionTitle}>Abandoned carts</Text>
      {carts.isLoading ? (
        <Text style={styles.empty}>Loading carts…</Text>
      ) : (carts.data ?? []).length === 0 ? (
        <Text style={styles.empty}>No abandoned carts in this window.</Text>
      ) : (
        (carts.data ?? []).map((c) => (
          <View key={c.id} style={styles.card}>
            <View style={styles.cartHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cartUser}>{c.user}</Text>
                <Text style={styles.cartMeta}>{c.company} · {c.time}</Text>
              </View>
              <StatusPill
                label={c.recovered ? 'recovered' : 'abandoned'}
                color={c.recovered ? '#16A34A' : '#DC2626'}
              />
            </View>
            <Text style={styles.cartProducts} numberOfLines={2}>{c.products}</Text>
            <Text style={styles.cartValue}>{ngn(c.value)}</Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  statsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  sectionTitle: { ...typography.body, fontWeight: '700', color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  card: {
    backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md, marginBottom: spacing.sm,
  },
  empty: { color: colors.textMuted, ...typography.caption, marginTop: spacing.sm },
  legend: { ...typography.micro, color: colors.textMuted, marginBottom: spacing.xs },
  cartHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cartUser: { ...typography.caption, fontWeight: '700', color: colors.text },
  cartMeta: { ...typography.micro, color: colors.textMuted, marginTop: 2 },
  cartProducts: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm },
  cartValue: { ...typography.body, fontWeight: '700', color: colors.text, marginTop: spacing.xs },
});

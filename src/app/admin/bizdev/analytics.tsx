import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AdminErrorBox, PaymentStatCard, SearchInput, StatusPill,
} from '@/features/admin/payments';
import { useAdminBizDevAnalytics, type BizDevWithVendors } from '@/features/admin/bizdev';
import { BarRow } from '@/features/admin/charts';
import { GEO_STATUS_BADGE } from '@/features/admin/geo';
import { formatTs } from '@/utils/time';
import { LoadingState } from '@/components/States';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/bizdev/BizDevAnalytics.tsx — per-bizdev stat cards,
// category distribution bars, and an expandable per-bizdev vendor breakdown.

const VERIFICATION_COLORS: Record<string, string> = {
  verified: '#16A34A',
  pending: '#B45309',
  rejected: '#DC2626',
};

export default function BizDevAnalyticsScreen() {
  const analytics = useAdminBizDevAnalytics();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [vendorSearch, setVendorSearch] = useState('');

  if (analytics.isLoading) return <LoadingState label="Loading bizdev analytics…" />;

  const bizdevs = analytics.data ?? [];
  const totalVendors = bizdevs.reduce((s, b) => s + b.onboardedVendorsCount, 0);
  const totalProducts = bizdevs.reduce((s, b) => s + b.totalProducts, 0);
  const totalActive = bizdevs.reduce((s, b) => s + b.activeProducts, 0);
  const geoMismatches = bizdevs.reduce((s, b) => s + b.vendorsGeoMismatch, 0);
  const maxVendors = Math.max(1, ...bizdevs.map((b) => b.onboardedVendorsCount));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'BizDev Analytics' }} />
      <Text style={styles.title}>BizDev Analytics</Text>
      <Text style={styles.subtitle}>Vendor onboarding performance per business developer</Text>

      <AdminErrorBox error={analytics.error} onRetry={() => analytics.refetch()} />

      <View style={styles.statsRow}>
        <PaymentStatCard label="BizDevs" value={bizdevs.length} />
        <PaymentStatCard label="Vendors" value={totalVendors} />
      </View>
      <View style={styles.statsRow}>
        <PaymentStatCard label="Products" value={totalProducts} />
        <PaymentStatCard label="Active products" value={totalActive} />
      </View>

      {geoMismatches > 0 ? (
        <View style={styles.warnBox}>
          <Ionicons name="warning-outline" size={16} color="#B45309" />
          <Text style={styles.warnText}>
            {geoMismatches} vendor{geoMismatches === 1 ? '' : 's'} captured outside their registered state.
          </Text>
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>Vendors per BizDev</Text>
      <View style={styles.card}>
        {bizdevs.map((b) => (
          <BarRow
            key={b.id}
            label={b.fullName}
            value={b.onboardedVendorsCount}
            max={maxVendors}
            right={`${b.onboardedVendorsCount}`}
          />
        ))}
        {bizdevs.length === 0 ? <Text style={styles.empty}>No bizdev data.</Text> : null}
      </View>

      <Text style={styles.sectionTitle}>Individual performance breakdown</Text>
      <SearchInput value={vendorSearch} onChange={setVendorSearch} placeholder="Search vendors…" />

      {bizdevs.map((b) => (
        <BizDevCard
          key={b.id}
          bizdev={b}
          expanded={expanded === b.id}
          onToggle={() => setExpanded(expanded === b.id ? null : b.id)}
          vendorSearch={vendorSearch}
        />
      ))}
    </ScrollView>
  );
}

function BizDevCard({
  bizdev,
  expanded,
  onToggle,
  vendorSearch,
}: {
  bizdev: BizDevWithVendors;
  expanded: boolean;
  onToggle: () => void;
  vendorSearch: string;
}) {
  const q = vendorSearch.trim().toLowerCase();
  const vendors = q
    ? bizdev.vendors.filter(
        (v) =>
          v.businessName.toLowerCase().includes(q) ||
          v.contactEmail.toLowerCase().includes(q) ||
          (v.businessCategory ?? '').toLowerCase().includes(q) ||
          (v.city ?? '').toLowerCase().includes(q) ||
          (v.state ?? '').toLowerCase().includes(q),
      )
    : bizdev.vendors;

  const topCategories = Object.entries(bizdev.categoryDistribution)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return (
    <View style={styles.card}>
      <Pressable style={styles.bizHeader} onPress={onToggle}>
        <View style={{ flex: 1 }}>
          <Text style={styles.bizName}>{bizdev.fullName}</Text>
          <Text style={styles.bizMeta}>
            {bizdev.email}
            {bizdev.bizdevId ? ` · ${bizdev.bizdevId}` : ''}
          </Text>
        </View>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={colors.textMuted}
        />
      </Pressable>

      <View style={styles.statsRow}>
        <PaymentStatCard label="Vendors" value={bizdev.onboardedVendorsCount} />
        <PaymentStatCard label="Products" value={bizdev.totalProducts} hint={`${bizdev.activeProducts} active`} />
      </View>
      <View style={styles.statsRow}>
        <PaymentStatCard
          label="Geo match"
          value={bizdev.vendorsGeoMatch}
          hint={`${bizdev.vendorsGeoMismatch} mismatch · ${bizdev.vendorsWithGeoCaptured} captured`}
          tone={bizdev.vendorsGeoMismatch > 0 ? '#DC2626' : '#16A34A'}
        />
        <PaymentStatCard
          label="Categories"
          value={Object.keys(bizdev.categoryDistribution).length}
          hint={topCategories.map(([c]) => c).join(', ') || '—'}
        />
      </View>

      {expanded ? (
        <View style={styles.vendorList}>
          {vendors.length === 0 ? (
            <Text style={styles.empty}>No vendors match.</Text>
          ) : (
            vendors.map((v) => {
              const geo = GEO_STATUS_BADGE[v.geoStatus];
              return (
                <View key={v.id} style={styles.vendorRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.vendorName}>{v.businessName}</Text>
                    <Text style={styles.vendorMeta}>
                      {[v.city, v.state].filter(Boolean).join(', ') || 'N/A'} · {v.productCount} products
                      {v.assignedAt ? ` · assigned ${formatTs(v.assignedAt, false)}` : ''}
                    </Text>
                    <Text style={styles.vendorMeta}>
                      {geo.label}
                      {v.geoDistanceKm != null ? ` (${v.geoDistanceKm.toFixed(0)} km)` : ''}
                    </Text>
                  </View>
                  <StatusPill
                    label={v.verificationStatus}
                    color={VERIFICATION_COLORS[v.verificationStatus] ?? colors.textMuted}
                  />
                </View>
              );
            })
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, fontWeight: '700', color: colors.text },
  subtitle: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  statsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  warnBox: {
    flexDirection: 'row', gap: spacing.sm, alignItems: 'center',
    backgroundColor: '#FEF3C7', borderRadius: 8, padding: spacing.sm, marginTop: spacing.md,
  },
  warnText: { color: '#B45309', ...typography.caption, flex: 1 },
  sectionTitle: { ...typography.body, fontWeight: '700', color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  card: {
    backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md, marginTop: spacing.sm,
  },
  empty: { color: colors.textMuted, ...typography.caption },
  bizHeader: { flexDirection: 'row', alignItems: 'center' },
  bizName: { ...typography.body, fontWeight: '700', color: colors.text },
  bizMeta: { ...typography.micro, color: colors.textMuted, marginTop: 2 },
  vendorList: { marginTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  vendorRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  vendorName: { ...typography.caption, fontWeight: '600', color: colors.text },
  vendorMeta: { ...typography.micro, color: colors.textMuted, marginTop: 2 },
});

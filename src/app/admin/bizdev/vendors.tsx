import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import {
  AdminErrorBox, PaymentStatCard, SearchInput, StatusPill,
} from '@/features/admin/payments';
import { useAdminBizDevAnalytics } from '@/features/admin/bizdev';
import { formatTs } from '@/utils/time';
import { LoadingState } from '@/components/States';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/admin/bizdev/BizDevVendorConnections.tsx —
// VendorConnectionsTable with showBizDevColumn across all bizdevs.

const VERIFICATION_COLORS: Record<string, string> = {
  verified: '#16A34A',
  pending: '#B45309',
  rejected: '#DC2626',
};

export default function BizDevVendorsScreen() {
  const analytics = useAdminBizDevAnalytics();
  const [search, setSearch] = useState('');

  const rows = useMemo(() => {
    const all = (analytics.data ?? []).flatMap((b) =>
      b.vendors.map((v) => ({ ...v, bizdevName: b.fullName })),
    );
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (v) =>
        v.businessName.toLowerCase().includes(q) ||
        v.contactEmail.toLowerCase().includes(q) ||
        (v.businessCategory ?? '').toLowerCase().includes(q) ||
        (v.city ?? '').toLowerCase().includes(q) ||
        (v.state ?? '').toLowerCase().includes(q) ||
        (v.bizdevName ?? '').toLowerCase().includes(q),
    );
  }, [analytics.data, search]);

  if (analytics.isLoading) return <LoadingState label="Loading vendor connections…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Vendor Connections' }} />
      <Text style={styles.title}>BizDev Vendor Connections</Text>
      <Text style={styles.subtitle}>
        All vendors onboarded by business developers · {rows.length} vendors
      </Text>

      <AdminErrorBox error={analytics.error} onRetry={() => analytics.refetch()} />
      <SearchInput value={search} onChange={setSearch} placeholder="Search vendors…" />

      {rows.length === 0 ? (
        <Text style={styles.empty}>No vendor connections found.</Text>
      ) : (
        rows.map((v) => (
          <View key={v.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{v.businessName}</Text>
                <Text style={styles.meta}>{v.contactEmail}</Text>
              </View>
              <StatusPill
                label={v.verificationStatus}
                color={VERIFICATION_COLORS[v.verificationStatus] ?? colors.textMuted}
              />
            </View>
            <View style={styles.statsRow}>
              <PaymentStatCard label="Products" value={v.productCount} />
              <PaymentStatCard label="Active" value={v.activeProductCount} />
            </View>
            <Text style={styles.meta}>
              {v.businessCategory || 'N/A'} · {[v.city, v.state].filter(Boolean).join(', ') || 'N/A'}
            </Text>
            <Text style={styles.meta}>
              BizDev: {v.bizdevName} · Assigned {v.assignedAt ? formatTs(v.assignedAt, false) : 'N/A'} ·
              Onboarded {formatTs(v.createdAt, false)}
            </Text>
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
  empty: { color: colors.textMuted, ...typography.caption, marginTop: spacing.md },
  card: {
    backgroundColor: colors.surface, borderRadius: 10, borderWidth: 1,
    borderColor: colors.border, padding: spacing.md, marginTop: spacing.md,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { ...typography.body, fontWeight: '700', color: colors.text },
  meta: { ...typography.micro, color: colors.textMuted, marginTop: 4 },
  statsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
});

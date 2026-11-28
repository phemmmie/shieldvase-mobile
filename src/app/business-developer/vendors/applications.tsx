import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/AuthContext';
import { useBizDevVendors } from '@/features/bizdev/queries';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/bizdev/VendorApplications.tsx — summary counts
// (pending / approved / rejected), searchable applications table with
// status badges. Approval/rejection stays with admin.
export default function VendorApplicationsScreen() {
  const { user } = useAuth();
  const query = useBizDevVendors(user?.id);
  const [search, setSearch] = useState('');
  const vendors = useMemo(() => query.data ?? [], [query.data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter(
      (v) =>
        v.businessName.toLowerCase().includes(q) ||
        (v.contactEmail || '').toLowerCase().includes(q) ||
        (v.businessCategory || '').toLowerCase().includes(q)
    );
  }, [vendors, search]);

  const pending = filtered.filter((v) => v.verificationStatus === 'pending');
  const verified = filtered.filter((v) => v.verificationStatus === 'verified');
  const rejected = filtered.filter((v) => v.verificationStatus === 'rejected');

  if (query.isLoading) return <LoadingState label="Loading applications…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Vendor Applications' }} />
      <Text style={styles.title}>Vendor Applications</Text>
      <Text style={styles.subtitle}>
        View vendor applications you&apos;ve submitted — approval/rejection is handled by admin
      </Text>

      <View style={styles.counts}>
        <Count icon="time-outline" label="Awaiting Admin Review" value={pending.length} tone={colors.warning} />
        <Count icon="checkmark-circle-outline" label="Approved" value={verified.length} tone={colors.success} />
        <Count icon="close-circle-outline" label="Rejected" value={rejected.length} tone={colors.destructive} />
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search vendors..."
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {filtered.length === 0 ? (
        <EmptyState title="No vendor applications" hint="Vendors you onboard will appear here" />
      ) : (
        filtered.map((v) => (
          <View key={v.id} style={styles.card}>
            <View style={styles.cardTop}>
              <View style={{ flex: 1, marginRight: spacing.sm }}>
                <Text style={styles.cardTitle} numberOfLines={1}>{v.businessName}</Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {v.businessCategory || '—'} · {v.contactEmail || '—'}
                </Text>
              </View>
              <StatusBadge status={v.verificationStatus} />
            </View>
            <Text style={styles.meta}>
              {[v.city, v.state].filter(Boolean).join(', ') || '—'} · Applied{' '}
              {formatDate(v.createdAt)}
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

function Count({
  icon,
  label,
  value,
  tone,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <View style={styles.count}>
      <Ionicons name={icon} size={18} color={tone} />
      <Text style={styles.countValue}>{value}</Text>
      <Text style={styles.countLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  counts: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  count: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  countValue: { ...typography.h3, color: colors.text },
  countLabel: { ...typography.micro, color: colors.textMuted, textAlign: 'center' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    marginTop: spacing.md,
  },
  searchInput: { flex: 1, ...typography.body, color: colors.text, paddingVertical: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted, marginTop: 4 },
});

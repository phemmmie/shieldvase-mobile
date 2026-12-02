import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, router } from 'expo-router';
import { useAuth } from '@/features/auth/AuthContext';
import {
  useBizDevLogisticsPartners,
  useBizDevPendingApplications,
  useBizDevVendorProducts,
  useBizDevVendors,
} from '@/features/bizdev/queries';
import { LinkRow, StatCard, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/business-developer/Dashboard.tsx — month-range selector, stats grid
// (vendors / pending apps / products / partners / vendors in range), quick
// actions, recent vendors + logistics partners.

const MONTH_OPTIONS = [
  { label: 'This Month', value: '0' },
  { label: 'Last Month', value: '1' },
  { label: 'Last 3 Months', value: '3' },
  { label: 'Last 6 Months', value: '6' },
];

const QUICK_ACTIONS = [
  { title: 'Onboard New Vendor', description: 'Register a new vendor to the platform', icon: 'person-add-outline' as const, href: '/business-developer/vendors/onboard', tone: colors.success },
  { title: 'Review Verifications', description: 'Verify pending vendor profiles', icon: 'clipboard-outline' as const, href: '/business-developer/verifications', tone: colors.warning },
  { title: 'Add Vendor Product', description: 'Add products for assigned vendors', icon: 'cube-outline' as const, href: '/business-developer/products/add', tone: '#9333EA' },
  { title: 'Onboard Logistics Partner', description: 'Submit a logistics company for verification', icon: 'bus-outline' as const, href: '/business-developer/logistics/onboard', tone: '#0D9488' },
  { title: 'View All Vendors', description: 'Manage your assigned vendors', icon: 'storefront-outline' as const, href: '/business-developer/vendors', tone: colors.info },
];

export default function BizDevDashboard() {
  const { user, userType, loading } = useAuth();
  const vendorsQuery = useBizDevVendors(user?.id);
  const pendingQuery = useBizDevPendingApplications(user?.id);
  const partnersQuery = useBizDevLogisticsPartners(user?.id);
  const vendorUserIds = useMemo(
    () => (vendorsQuery.data || []).map((v) => v.userId),
    [vendorsQuery.data]
  );
  const productsQuery = useBizDevVendorProducts(user?.id, vendorUserIds);
  const [monthRange, setMonthRange] = useState('0');

  const vendors = useMemo(() => vendorsQuery.data ?? [], [vendorsQuery.data]);
  const partners = useMemo(() => partnersQuery.data ?? [], [partnersQuery.data]);
  const products = useMemo(() => productsQuery.data ?? [], [productsQuery.data]);

  const vendorsInRange = useMemo(() => {
    const now = new Date();
    const months = parseInt(monthRange, 10);
    const start =
      months === 0
        ? new Date(now.getFullYear(), now.getMonth(), 1)
        : new Date(now.getFullYear(), now.getMonth() - months, 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return vendors.filter((v) => {
      const d = new Date(v.assignedAt || v.createdAt);
      return d >= start && d <= end;
    }).length;
  }, [vendors, monthRange]);

  const periodLabel = MONTH_OPTIONS.find((m) => m.value === monthRange)?.label || 'This Month';
  const userName = user?.email?.split('@')[0] || 'Developer';

  if (loading || vendorsQuery.isLoading) {
    return <LoadingState label="Loading dashboard…" />;
  }

  if (!user) {
    return <EmptyState title="Sign in required" hint="Sign in to view your dashboard." />;
  }

  if (userType !== 'business_developer') {
    return (
      <EmptyState
        title="Business Developer accounts only"
        hint="This dashboard is available to business developers."
      />
    );
  }

  const recentVendors = [...vendors]
    .sort((a, b) => new Date(b.assignedAt || b.createdAt).getTime() - new Date(a.assignedAt || a.createdAt).getTime())
    .slice(0, 5);
  const recentPartners = [...partners]
    .sort((a: any, b: any) => new Date(b.submitted_at || b.created_at).getTime() - new Date(a.submitted_at || a.created_at).getTime())
    .slice(0, 5);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Business Developer Dashboard' }} />
      <Text style={styles.title}>Business Developer Dashboard</Text>
      <Text style={styles.subtitle}>Welcome back, {userName}</Text>

      <View style={styles.rangeRow}>
        {MONTH_OPTIONS.map((o) => (
          <Pressable
            key={o.value}
            style={[styles.rangeChip, monthRange === o.value && styles.rangeChipActive]}
            onPress={() => setMonthRange(o.value)}
          >
            <Text style={[styles.rangeText, monthRange === o.value && styles.rangeTextActive]}>
              {o.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.statGrid}>
        <Pressable onPress={() => router.push('/business-developer/vendors' as never)}>
          <StatCard label="Total Vendors Onboarded" value={String(vendors.length)} icon="people-outline" tone={colors.success} />
        </Pressable>
        <Pressable onPress={() => router.push('/business-developer/vendors/applications' as never)}>
          <StatCard label="Pending Applications" value={String(pendingQuery.data?.length ?? 0)} icon="time-outline" tone={colors.warning} />
        </Pressable>
        <Pressable onPress={() => router.push('/business-developer/products' as never)}>
          <StatCard label="Total Products Added" value={String(products.length)} icon="cube-outline" tone="#9333EA" />
        </Pressable>
        <Pressable onPress={() => router.push('/business-developer/logistics' as never)}>
          <StatCard label="Logistics Partners" value={String(partners.length)} icon="bus-outline" tone="#0D9488" />
        </Pressable>
        <Pressable onPress={() => router.push('/business-developer/analytics' as never)}>
          <StatCard label={`Vendors · ${periodLabel}`} value={String(vendorsInRange)} icon="trending-up-outline" tone={colors.info} />
        </Pressable>
      </View>

      <Text style={styles.sectionTitle}>Quick Actions</Text>
      <View style={styles.card}>
        {QUICK_ACTIONS.map((a) => (
          <LinkRow key={a.href} icon={a.icon} label={a.title} hint={a.description} href={a.href} />
        ))}
      </View>

      <Text style={styles.sectionTitle}>Recently Onboarded Vendors</Text>
      {recentVendors.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="people-outline" size={36} color={colors.textFaint} />
          <Text style={styles.emptyText}>No vendors assigned yet</Text>
          <Pressable onPress={() => router.push('/business-developer/vendors/onboard' as never)}>
            <Text style={styles.emptyLink}>Onboard your first vendor</Text>
          </Pressable>
        </View>
      ) : (
        recentVendors.map((v) => (
          <View key={v.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle} numberOfLines={1}>{v.businessName}</Text>
              <Text style={styles.rowMeta}>
                {[v.city, v.state].filter(Boolean).join(', ') || '—'} · {formatDate(v.assignedAt || v.createdAt)}
              </Text>
            </View>
            <Text style={styles.rowMeta}>{v.productCount} products</Text>
          </View>
        ))
      )}
      {vendors.length > 5 && (
        <Pressable style={styles.viewAll} onPress={() => router.push('/business-developer/vendors' as never)}>
          <Text style={styles.emptyLink}>View all vendors →</Text>
        </Pressable>
      )}

      <Text style={styles.sectionTitle}>Recent Logistics Partners</Text>
      {recentPartners.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="bus-outline" size={36} color={colors.textFaint} />
          <Text style={styles.emptyText}>No logistics partners yet</Text>
          <Pressable onPress={() => router.push('/business-developer/logistics/onboard' as never)}>
            <Text style={styles.emptyLink}>Onboard your first partner</Text>
          </Pressable>
        </View>
      ) : (
        recentPartners.map((p: any) => (
          <View key={p.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle} numberOfLines={1}>{p.company_name || p.name || 'Partner'}</Text>
              <Text style={styles.rowMeta}>{formatDate(p.submitted_at || p.created_at)}</Text>
            </View>
            {p.verification_status ? (
              <Text style={styles.rowMeta}>{p.verification_status}</Text>
            ) : null}
          </View>
        ))
      )}
      {partners.length > 5 && (
        <Pressable style={styles.viewAll} onPress={() => router.push('/business-developer/logistics' as never)}>
          <Text style={styles.emptyLink}>View all partners →</Text>
        </Pressable>
      )}

      {/* Web parity: Pending Verifications card */}
      <Text style={styles.sectionTitle}>Pending Verifications</Text>
      <View style={styles.verifyCard}>
        {(pendingQuery.data?.length ?? 0) === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: spacing.lg }}>
            <Ionicons name="clipboard-outline" size={36} color={colors.textFaint} />
            <Text style={styles.emptyText}>No pending verifications</Text>
          </View>
        ) : (
          <>
            <Text style={styles.rowMeta}>
              {pendingQuery.data?.length} vendor profiles need your review
            </Text>
            <Pressable
              style={styles.verifyBtn}
              onPress={() => router.push('/business-developer/verifications' as never)}
            >
              <Text style={styles.verifyBtnText}>Review Verifications →</Text>
            </Pressable>
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  rangeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  rangeChip: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    backgroundColor: colors.surface,
  },
  rangeChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  rangeText: { ...typography.caption, color: colors.textMuted },
  rangeTextActive: { color: colors.textOnPrimary },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  sectionTitle: { ...typography.h3, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  rowTitle: { ...typography.bodyStrong, color: colors.text },
  rowMeta: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.sm,
  },
  emptyText: { ...typography.body, color: colors.textMuted, marginTop: spacing.sm },
  emptyLink: { ...typography.bodyStrong, color: colors.primary, marginTop: spacing.sm },
  viewAll: { alignItems: 'center', paddingVertical: spacing.sm },
  verifyCard: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  verifyBtn: { marginTop: spacing.sm },
  verifyBtnText: { ...typography.bodyStrong, color: colors.primary },
});


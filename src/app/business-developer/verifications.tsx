import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/AuthContext';
import { useBizDevVendors, type AssignedVendor } from '@/features/bizdev/queries';
import { StatusBadge } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { colors, spacing, typography } from '@/theme';

// Web parity: views/bizdev/Verifications.tsx — summary counts, expandable
// vendor rows with per-section completeness checks.
const SECTIONS = [
  { key: 'business_info', label: 'Business Information', description: 'Business name, category, registration number' },
  { key: 'contact_info', label: 'Contact Details', description: 'Contact person, email, phone number' },
  { key: 'location', label: 'Location & Address', description: 'Country, state, city, street address' },
  { key: 'tax_compliance', label: 'Tax & Compliance', description: 'Tax ID, tax number, certifications' },
];

function sectionComplete(v: AssignedVendor, key: string): boolean {
  switch (key) {
    case 'business_info':
      return !!(v.businessName && v.businessCategory && v.registrationNumber);
    case 'contact_info':
      return !!(v.contactPerson && v.contactEmail && v.contactPhone);
    case 'location':
      return !!(v.country && v.state && v.city);
    case 'tax_compliance':
      return !!(v.taxId || v.taxNumber);
    default:
      return false;
  }
}

export default function BizDevVerificationsScreen() {
  const { user } = useAuth();
  const query = useBizDevVendors(user?.id);
  const [expanded, setExpanded] = useState<string | null>(null);
  const vendors = useMemo(() => query.data ?? [], [query.data]);

  const pending = vendors.filter((v) => v.verificationStatus !== 'verified');
  const verified = vendors.filter((v) => v.verificationStatus === 'verified');

  if (query.isLoading) return <LoadingState label="Loading verifications…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Verifications' }} />
      <Text style={styles.title}>Verifications</Text>
      <Text style={styles.subtitle}>Review and verify vendor submitted documents</Text>

      <View style={styles.counts}>
        <Count label="Pending Review" value={pending.length} tone={colors.warning} />
        <Count label="Verified" value={verified.length} tone={colors.success} />
        <Count label="Total Assigned" value={vendors.length} tone={colors.primary} />
      </View>

      {vendors.length === 0 ? (
        <EmptyState title="No vendors to verify" hint="Vendors assigned to you will appear here" />
      ) : (
        vendors.map((v) => {
          const isOpen = expanded === v.id;
          const done = SECTIONS.filter((s) => sectionComplete(v, s.key)).length;
          return (
            <View key={v.id} style={styles.card}>
              <Pressable
                style={styles.cardHead}
                onPress={() => setExpanded(isOpen ? null : v.id)}
              >
                <Ionicons name="business-outline" size={18} color={colors.textMuted} />
                <View style={{ flex: 1, marginLeft: spacing.sm }}>
                  <Text style={styles.cardTitle}>{v.businessName || 'Unnamed Vendor'}</Text>
                  <Text style={styles.meta}>
                    {done}/{SECTIONS.length} sections complete · {v.contactEmail || '—'}
                  </Text>
                </View>
                <StatusBadge status={v.verificationStatus} />
                <Ionicons
                  name={isOpen ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={colors.textFaint}
                />
              </Pressable>
              {isOpen ? (
                <View style={styles.sections}>
                  {SECTIONS.map((s) => {
                    const ok = sectionComplete(v, s.key);
                    return (
                      <View key={s.key} style={styles.sectionRow}>
                        <Ionicons
                          name={ok ? 'checkmark-circle' : 'close-circle'}
                          size={16}
                          color={ok ? colors.success : colors.destructive}
                        />
                        <View style={{ flex: 1, marginLeft: spacing.sm }}>
                          <Text style={styles.sectionLabel}>{s.label}</Text>
                          <Text style={styles.meta}>{s.description}</Text>
                        </View>
                        <Text
                          style={[
                            styles.sectionBadge,
                            { color: ok ? colors.success : colors.textMuted },
                          ]}
                        >
                          {ok ? 'Complete' : 'Incomplete'}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

function Count({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <View style={styles.count}>
      <Text style={[styles.countValue, { color: tone }]}>{value}</Text>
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
  },
  countValue: { ...typography.h3 },
  countLabel: { ...typography.micro, color: colors.textMuted },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: spacing.sm,
    overflow: 'hidden',
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    gap: spacing.xs,
  },
  cardTitle: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  sections: { borderTopWidth: 1, borderTopColor: colors.border, padding: spacing.md, gap: spacing.sm },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderRadius: 8,
    padding: spacing.sm,
  },
  sectionLabel: { ...typography.caption, color: colors.text, fontWeight: '600' },
  sectionBadge: { ...typography.micro, fontWeight: '600' },
});

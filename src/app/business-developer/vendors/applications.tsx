import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/AuthContext';
import { useBizDevVendors, type AssignedVendor } from '@/features/bizdev/queries';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: components/bizdev/VendorReviewModal.tsx — read-only review of
// the full vendor profile with per-section + overall completion %.
const REVIEW_SECTIONS: {
  key: string;
  label: string;
  fields: { key: keyof AssignedVendor; label: string; required?: boolean }[];
}[] = [
  {
    key: 'business',
    label: 'Business Details',
    fields: [
      { key: 'businessName', label: 'Business Name', required: true },
      { key: 'businessCategory', label: 'Category', required: true },
      { key: 'description', label: 'Description' },
      { key: 'registrationNumber', label: 'Registration Number' },
      { key: 'taxId', label: 'Tax ID' },
      { key: 'taxNumber', label: 'Tax Number' },
      { key: 'establishedYear', label: 'Year Established' },
      { key: 'employeeCount', label: 'Employee Count' },
      { key: 'websiteUrl', label: 'Website' },
    ],
  },
  {
    key: 'contact',
    label: 'Contact & Location',
    fields: [
      { key: 'contactPerson', label: 'Contact Person', required: true },
      { key: 'contactEmail', label: 'Email', required: true },
      { key: 'contactPhone', label: 'Phone', required: true },
      { key: 'address', label: 'Address' },
      { key: 'city', label: 'City', required: true },
      { key: 'state', label: 'State', required: true },
      { key: 'country', label: 'Country', required: true },
      { key: 'postalCode', label: 'Postal Code' },
    ],
  },
  {
    key: 'banking',
    label: 'Banking & Docs',
    fields: [
      { key: 'bankName', label: 'Bank Name' },
      { key: 'accountNumber', label: 'Account Number' },
      { key: 'accountName', label: 'Account Name' },
      { key: 'vendorId', label: 'Vendor ID' },
      { key: 'verificationStatus', label: 'Verification Status' },
    ],
  },
];

const isEmpty = (v: unknown) => v === null || v === undefined || v === '';

export default function VendorApplicationsScreen() {
  const { user } = useAuth();
  const query = useBizDevVendors(user?.id);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<AssignedVendor | null>(null);
  const [tab, setTab] = useState('business');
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
          <Pressable key={v.id} style={styles.card} onPress={() => { setSelected(v); setTab('business'); }}>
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
          </Pressable>
        ))
      )}

      {/* Web parity: VendorReviewModal */}
      <Modal visible={!!selected} animationType="slide" transparent onRequestClose={() => setSelected(null)}>
        <View style={styles.sheetWrap}>
          <View style={styles.sheet}>
            {selected ? (
              <>
                <View style={styles.sheetHead}>
                  <View style={{ flex: 1, marginRight: spacing.sm }}>
                    <Text style={styles.sheetTitle} numberOfLines={1}>{selected.businessName}</Text>
                    <Text style={styles.meta}>Full vendor profile — approval is handled by admin</Text>
                  </View>
                  <StatusBadge status={selected.verificationStatus} />
                  <Pressable onPress={() => setSelected(null)} hitSlop={8} style={{ marginLeft: spacing.sm }}>
                    <Ionicons name="close" size={22} color={colors.textMuted} />
                  </Pressable>
                </View>
                <ReviewBody vendor={selected} tab={tab} onTab={setTab} />
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function ReviewBody({
  vendor,
  tab,
  onTab,
}: {
  vendor: AssignedVendor;
  tab: string;
  onTab: (t: string) => void;
}) {
  const completionOf = (s: (typeof REVIEW_SECTIONS)[number]) =>
    Math.round((s.fields.filter((f) => !isEmpty(vendor[f.key])).length / s.fields.length) * 100);
  const overall = Math.round(REVIEW_SECTIONS.reduce((sum, s) => sum + completionOf(s), 0) / REVIEW_SECTIONS.length);
  const tone = overall >= 80 ? colors.success : overall >= 50 ? colors.warning : colors.destructive;
  const section = REVIEW_SECTIONS.find((s) => s.key === tab)!;

  return (
    <ScrollView>
      <View style={styles.progressCard}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={styles.progressLabel}>Profile Completion</Text>
          <Text style={[styles.progressLabel, { color: tone }]}>{overall}%</Text>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${overall}%`, backgroundColor: tone }]} />
        </View>
      </View>

      {vendor.rejectionReason ? (
        <View style={styles.rejectBanner}>
          <Ionicons name="alert-circle-outline" size={18} color={colors.destructive} />
          <View style={{ flex: 1 }}>
            <Text style={styles.rejectTitle}>Rejection Reason</Text>
            <Text style={styles.rejectText}>{vendor.rejectionReason}</Text>
          </View>
        </View>
      ) : null}

      <View style={styles.reviewTabs}>
        {REVIEW_SECTIONS.map((s) => (
          <Pressable
            key={s.key}
            style={[styles.reviewTab, tab === s.key && styles.reviewTabActive]}
            onPress={() => onTab(s.key)}
          >
            <Text style={[styles.reviewTabText, tab === s.key && styles.reviewTabTextActive]} numberOfLines={1}>
              {s.label}
            </Text>
            <Text style={[styles.reviewTabPct, tab === s.key && styles.reviewTabTextActive]}>
              {completionOf(s)}%
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.reviewCard}>
        {section.fields.map((f) => {
          const val = vendor[f.key];
          return (
            <View key={f.key} style={styles.reviewField}>
              <Text style={styles.reviewLabel}>
                {f.label}
                {f.required ? <Text style={{ color: colors.destructive }}> *</Text> : null}
              </Text>
              <Text style={[styles.reviewValue, isEmpty(val) && styles.reviewEmpty]}>
                {isEmpty(val) ? 'Not provided' : String(val)}
              </Text>
            </View>
          );
        })}
      </View>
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
  sheetWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: spacing.md,
    maxHeight: '88%',
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center' },
  sheetTitle: { ...typography.h3, color: colors.text },
  progressCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
    gap: spacing.xs,
  },
  progressLabel: { ...typography.caption, color: colors.textMuted, fontWeight: '600' },
  progressTrack: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: radius.pill },
  rejectBanner: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.destructive + '14',
    borderWidth: 1,
    borderColor: colors.destructive + '33',
    borderRadius: radius.md,
    padding: spacing.sm,
    marginTop: spacing.sm,
  },
  rejectTitle: { ...typography.caption, color: colors.destructive, fontWeight: '700' },
  rejectText: { ...typography.caption, color: colors.destructive, marginTop: 2 },
  reviewTabs: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.md },
  reviewTab: {
    flex: 1,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: 4,
    backgroundColor: colors.surface,
  },
  reviewTabActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  reviewTabText: { ...typography.caption, fontSize: 11, color: colors.textMuted, textAlign: 'center' },
  reviewTabTextActive: { color: colors.primary, fontWeight: '700' },
  reviewTabPct: { ...typography.caption, fontSize: 10, color: colors.textFaint, marginTop: 2 },
  reviewCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  reviewField: { marginTop: spacing.sm },
  reviewLabel: { ...typography.caption, color: colors.textMuted },
  reviewValue: { ...typography.body, color: colors.text, marginTop: 2 },
  reviewEmpty: { color: colors.textFaint, fontStyle: 'italic' },
});

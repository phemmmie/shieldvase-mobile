import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { EmptyState, LoadingState } from '@/components/States';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/logistics/LogisticsPartnersPage.tsx — partner records
// grouped by the bizdev who onboarded them. Stats row, search + bizdev/status
// filters, and the full detail sheet (timestamps, contact, fleet, dispatch).
type Company = Record<string, any> & {
  id: string;
  company_name: string;
  registration_number: string | null;
  company_email: string | null;
  company_phone: string | null;
  contact_person_name: string | null;
  verification_status: string;
  is_active: boolean | null;
  onboarding_source: string | null;
  onboarded_by_bizdev_id: string | null;
  submitted_at: string | null;
  created_at: string;
};

const asRecord = (v: unknown): Record<string, any> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : {};
const asStrArr = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((i): i is string => typeof i === 'string') : [];
const ts = (v?: string | null) => (v ? new Date(v).toLocaleString() : 'Not recorded');

function usePartnerCompanies() {
  return useQuery({
    queryKey: ['admin-logistics-companies'],
    queryFn: async () => {
      const { data: companies, error } = await supabase
        .from('logistics_companies')
        .select('*')
        .order('submitted_at', { ascending: false });
      if (error) throw error;

      const bizdevIds = [...new Set(
        (companies ?? [])
          .map((c) => c.onboarded_by_bizdev_id)
          .filter((id): id is string => Boolean(id)),
      )];
      let bizdevMap: Record<string, string> = {};
      if (bizdevIds.length) {
        const { data: profiles, error: pErr } = await supabase
          .from('bizdev_profiles')
          .select('user_id, full_name, email')
          .in('user_id', bizdevIds);
        if (pErr) throw pErr;
        bizdevMap = (profiles ?? []).reduce<Record<string, string>>((acc, p) => {
          acc[p.user_id] = p.full_name || p.email || p.user_id.slice(0, 8);
          return acc;
        }, {});
      }
      return { companies: (companies ?? []) as Company[], bizdevMap };
    },
  });
}

function DetailField({ label, value }: { label: string; value?: string | null }) {
  return (
    <View style={styles.detailField}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value || 'N/A'}</Text>
    </View>
  );
}

function BadgeList({ items }: { items: string[] }) {
  if (!items.length) return <Text style={styles.detailValue}>N/A</Text>;
  return (
    <View style={styles.badgeList}>
      {items.map((i) => (
        <View key={i} style={styles.miniBadge}>
          <Text style={styles.miniBadgeText}>{i}</Text>
        </View>
      ))}
    </View>
  );
}

const STATUS_FILTERS = ['all', 'pending', 'under_review', 'approved', 'rejected', 'suspended'] as const;

export default function LogisticsPartnersScreen() {
  const q = usePartnerCompanies();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>('all');
  const [bizdevFilter, setBizdevFilter] = useState('all');
  const [selected, setSelected] = useState<Company | null>(null);

  const companies = useMemo(() => q.data?.companies ?? [], [q.data?.companies]);
  const bizdevMap = useMemo(() => q.data?.bizdevMap ?? {}, [q.data?.bizdevMap]);

  const onboardedBy = (c: Company) =>
    c.onboarded_by_bizdev_id
      ? bizdevMap[c.onboarded_by_bizdev_id] || c.onboarded_by_bizdev_id.slice(0, 8)
      : c.onboarding_source === 'admin'
        ? 'Admin'
        : 'Self service';

  const filtered = useMemo(() => {
    const s = search.toLowerCase();
    return companies.filter((c) => {
      const matchesSearch =
        !s ||
        c.company_name?.toLowerCase().includes(s) ||
        c.registration_number?.toLowerCase().includes(s) ||
        c.company_email?.toLowerCase().includes(s) ||
        c.contact_person_name?.toLowerCase().includes(s) ||
        onboardedBy(c).toLowerCase().includes(s);
      const matchesStatus = statusFilter === 'all' || c.verification_status === statusFilter;
      const matchesBizdev = bizdevFilter === 'all' || c.onboarded_by_bizdev_id === bizdevFilter;
      return matchesSearch && matchesStatus && matchesBizdev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companies, search, statusFilter, bizdevFilter, bizdevMap]);

  const stats = useMemo(() => ({
    total: companies.length,
    bizdev: companies.filter((c) => c.onboarded_by_bizdev_id).length,
    pending: companies.filter((c) => c.verification_status === 'pending').length,
    approved: companies.filter((c) => c.verification_status === 'approved').length,
  }), [companies]);

  const fleet = asRecord(selected?.fleet_details);
  const hours = asRecord(selected?.operating_hours);
  const dispatch = asRecord(fleet.dispatch_contact);
  const vehicleMix = Array.isArray(selected?.vehicle_types)
    ? selected.vehicle_types
        .map((v: any) => {
          const r = asRecord(v);
          const count = Number(r.count || 0);
          return count > 0 ? `${r.label || r.type || 'Vehicle'}: ${count}` : null;
        })
        .filter((x: string | null): x is string => Boolean(x))
    : [];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Partner Connections' }} />
      <Text style={styles.title}>Logistics Partner Connections</Text>
      <Text style={styles.subtitle}>
        Retrieve logistics partner records by the business developer who onboarded them.
      </Text>

      <View style={styles.statsRow}>
        {([
          ['bus-outline', stats.total, 'Total Partners'],
          ['people-outline', stats.bizdev, 'BizDev Connected'],
          ['time-outline', stats.pending, 'Pending'],
          ['checkmark-circle-outline', stats.approved, 'Approved'],
        ] as const).map(([icon, value, label]) => (
          <View key={label} style={styles.statCard}>
            <Ionicons name={icon} size={18} color={colors.primary} />
            <Text style={styles.statValue}>{value}</Text>
            <Text style={styles.statLabel}>{label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={16} color={colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search partner, registration, BizDev…"
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
        <Pressable style={[styles.chip, bizdevFilter === 'all' && styles.chipOn]} onPress={() => setBizdevFilter('all')}>
          <Text style={[styles.chipText, bizdevFilter === 'all' && styles.chipTextOn]}>All sources</Text>
        </Pressable>
        {Object.entries(bizdevMap).map(([id, name]) => (
          <Pressable key={id} style={[styles.chip, bizdevFilter === id && styles.chipOn]} onPress={() => setBizdevFilter(id)}>
            <Text style={[styles.chipText, bizdevFilter === id && styles.chipTextOn]}>{name}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
        {STATUS_FILTERS.map((s) => (
          <Pressable key={s} style={[styles.chip, statusFilter === s && styles.chipOn]} onPress={() => setStatusFilter(s)}>
            <Text style={[styles.chipText, statusFilter === s && styles.chipTextOn]}>
              {s === 'all' ? 'All statuses' : s.replace(/_/g, ' ')}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {q.isLoading ? (
        <LoadingState label="Loading partners…" />
      ) : filtered.length === 0 ? (
        <EmptyState title="No partners" hint="No logistics partners match the selected filters." />
      ) : (
        filtered.map((c) => (
          <Pressable key={c.id} style={styles.row} onPress={() => setSelected(c)}>
            <View style={{ flex: 1 }}>
              <View style={styles.rowTop}>
                <Text style={styles.rowName} numberOfLines={1}>{c.company_name}</Text>
                <StatusBadge status={c.verification_status} />
              </View>
              <Text style={styles.rowSub}>{c.registration_number || '—'}</Text>
              <Text style={styles.rowSub} numberOfLines={1}>
                {c.contact_person_name} · {c.company_email}
              </Text>
              <Text style={styles.rowMeta}>
                {onboardedBy(c)} · {(c.onboarding_source ?? '').replace(/_/g, ' ')} · {formatDate(c.submitted_at || c.created_at)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </Pressable>
        ))
      )}

      {/* Detail sheet */}
      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>{selected?.company_name}</Text>
                <Text style={styles.sheetSubtitle}>Application, lifecycle, and BizDev connection</Text>
              </View>
              <Pressable onPress={() => setSelected(null)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {selected && (
                <>
                  <View style={styles.badgeRow}>
                    <StatusBadge status={selected.verification_status} />
                    <View style={styles.miniBadge}>
                      <Text style={styles.miniBadgeText}>{(selected.onboarding_source ?? '').replace(/_/g, ' ')}</Text>
                    </View>
                  </View>

                  <Text style={styles.sectionTitle}>Lifecycle</Text>
                  <DetailField label="Onboarded By" value={onboardedBy(selected)} />
                  <DetailField label="Submitted By" value={selected.submitted_by_user_id} />
                  <DetailField label="Submitted" value={ts(selected.submitted_at || selected.created_at)} />
                  <DetailField label="Last Updated" value={ts(selected.updated_at)} />
                  <DetailField label="Approved / Verified" value={ts(selected.approved_at || selected.verified_at)} />
                  <DetailField label="Rejected" value={ts(selected.rejected_at)} />
                  <DetailField label="Suspended" value={ts(selected.suspended_at)} />
                  <DetailField label="Last Activity" value={ts(selected.last_activity_at)} />

                  <Text style={styles.sectionTitle}>Company</Text>
                  <DetailField label="Registration Number" value={selected.registration_number} />
                  <DetailField label="Contact Person" value={selected.contact_person_name} />
                  <DetailField label="Company Email" value={selected.company_email} />
                  <DetailField label="Company Phone" value={selected.company_phone} />
                  <DetailField label="Location" value={[selected.city, selected.state, selected.country].filter(Boolean).join(', ')} />
                  <DetailField label="Fleet" value={selected.total_vehicles != null ? `${selected.total_vehicles} vehicles` : null} />
                  <DetailField label="Coverage Radius" value={selected.coverage_radius_km ? `${selected.coverage_radius_km} km` : null} />
                  <DetailField label="Years in Operation" value={selected.years_in_operation != null ? `${selected.years_in_operation}` : null} />
                  <DetailField label="Avg Daily Deliveries" value={selected.average_daily_deliveries != null ? `${selected.average_daily_deliveries}` : null} />
                  <DetailField label="Operating Hours" value={hours.opens_at || hours.closes_at ? `${hours.opens_at || 'Open'} - ${hours.closes_at || 'Close'}` : null} />
                  <View style={styles.detailField}>
                    <Text style={styles.detailLabel}>Service States</Text>
                    <BadgeList items={asStrArr(selected.service_states)} />
                  </View>

                  <Text style={styles.sectionTitle}>Fleet & Capacity</Text>
                  <View style={styles.detailField}>
                    <Text style={styles.detailLabel}>Vehicle Mix</Text>
                    <BadgeList items={vehicleMix} />
                  </View>
                  <DetailField label="Ownership Model" value={fleet.vehicle_ownership_model ? `${fleet.vehicle_ownership_model}` : null} />
                  <DetailField label="Drivers / Riders" value={fleet.driver_count != null ? `${fleet.driver_count}` : null} />
                  <DetailField label="Loaders / Helpers" value={fleet.helper_count != null ? `${fleet.helper_count}` : null} />
                  <DetailField label="Max Payload (kg)" value={fleet.max_payload_weight_kg != null ? `${fleet.max_payload_weight_kg}` : null} />
                  <DetailField label="Max Volume (m³)" value={fleet.max_cargo_volume_m3 != null ? `${fleet.max_cargo_volume_m3}` : null} />
                  <DetailField label="Max Cargo Length (m)" value={fleet.max_cargo_length_m != null ? `${fleet.max_cargo_length_m}` : null} />
                  <View style={styles.detailField}>
                    <Text style={styles.detailLabel}>Operating Days</Text>
                    <BadgeList items={asStrArr(hours.days)} />
                  </View>

                  <Text style={styles.sectionTitle}>Dispatch, Handling & Compliance</Text>
                  <DetailField label="Dispatch Contact" value={[dispatch.name, dispatch.email, dispatch.phone].filter(Boolean).join(' • ') || null} />
                  <DetailField label="Emergency Contact" value={fleet.emergency_contact_phone ? `${fleet.emergency_contact_phone}` : null} />
                  <View style={styles.detailField}>
                    <Text style={styles.detailLabel}>Marketplace Handling</Text>
                    <BadgeList items={asStrArr(selected.specializations)} />
                  </View>
                  <View style={styles.detailField}>
                    <Text style={styles.detailLabel}>Services</Text>
                    <BadgeList items={asStrArr(selected.delivery_types)} />
                  </View>
                  <View style={styles.detailField}>
                    <Text style={styles.detailLabel}>Loading Equipment</Text>
                    <BadgeList items={asStrArr(fleet.loading_equipment)} />
                  </View>
                  <View style={styles.detailField}>
                    <Text style={styles.detailLabel}>Packaging Support</Text>
                    <BadgeList items={asStrArr(fleet.packaging_support)} />
                  </View>
                  <View style={styles.detailField}>
                    <Text style={styles.detailLabel}>Tracking Methods</Text>
                    <BadgeList items={asStrArr(fleet.tracking_methods)} />
                  </View>
                  <View style={styles.detailField}>
                    <Text style={styles.detailLabel}>Proof of Delivery</Text>
                    <BadgeList items={asStrArr(fleet.proof_of_delivery)} />
                  </View>
                  <View style={styles.detailField}>
                    <Text style={styles.detailLabel}>Certifications</Text>
                    <BadgeList items={asStrArr(selected.certifications)} />
                  </View>
                  <View style={styles.detailField}>
                    <Text style={styles.detailLabel}>Licenses / Permits</Text>
                    <BadgeList items={asStrArr(selected.licenses)} />
                  </View>

                  {!!selected.rejection_reason && (
                    <View style={styles.rejectBox}>
                      <Text style={styles.rejectTitle}>Rejection Reason</Text>
                      <Text style={styles.rejectText}>{selected.rejection_reason}</Text>
                    </View>
                  )}
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  statCard: {
    flexGrow: 1, minWidth: '45%', backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    padding: spacing.sm, gap: 2,
  },
  statValue: { ...typography.h3, color: colors.text },
  statLabel: { ...typography.caption, color: colors.textMuted },
  searchWrap: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, paddingHorizontal: spacing.sm, marginTop: spacing.md,
  },
  searchInput: { flex: 1, paddingVertical: 10, color: colors.text },
  filterRow: { marginTop: spacing.sm, flexGrow: 0 },
  chip: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill,
    paddingHorizontal: spacing.sm, paddingVertical: 6, marginRight: 6, backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.textMuted, textTransform: 'capitalize' },
  chipTextOn: { color: colors.textOnPrimary, fontWeight: '600' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.sm, marginTop: spacing.sm,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowName: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  rowSub: { ...typography.caption, color: colors.textMuted },
  rowMeta: { ...typography.caption, color: colors.textMuted, marginTop: 4, fontSize: 11, textTransform: 'capitalize' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    padding: spacing.md, maxHeight: '90%',
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.sm },
  sheetTitle: { ...typography.h3, color: colors.text },
  sheetSubtitle: { ...typography.caption, color: colors.textMuted },
  badgeRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', marginBottom: spacing.sm },
  sectionTitle: { ...typography.bodyStrong, color: colors.text, marginTop: spacing.md, marginBottom: 2 },
  detailField: { paddingVertical: 5 },
  detailLabel: { ...typography.caption, fontSize: 11, color: colors.textMuted },
  detailValue: { ...typography.body, color: colors.text },
  badgeList: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 2 },
  miniBadge: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm,
    paddingHorizontal: 6, paddingVertical: 2, backgroundColor: colors.background,
  },
  miniBadgeText: { ...typography.caption, fontSize: 11, color: colors.text, textTransform: 'capitalize' },
  rejectBox: {
    borderWidth: 1, borderColor: colors.destructive, backgroundColor: colors.destructiveSoft,
    borderRadius: radius.md, padding: spacing.sm, marginTop: spacing.md, marginBottom: spacing.sm,
  },
  rejectTitle: { ...typography.bodyStrong, color: colors.destructive, fontSize: 13 },
  rejectText: { ...typography.body, color: colors.destructive, marginTop: 2 },
});

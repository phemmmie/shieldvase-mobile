import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth/AuthContext';
import { useBizDevLogisticsPartners } from '@/features/bizdev/queries';
import { StatusBadge, formatDate } from '@/features/sme/components';
import { EmptyState, LoadingState } from '@/components/States';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/bizdev/LogisticsPartners.tsx — stats (total / pending /
// approved+active / needs review), search, status filter, partner cards,
// and the full partner detail dialog.
const STATUS_FILTERS = ['all', 'pending', 'under_review', 'approved', 'rejected', 'suspended'];

const asRecord = (v: any): Record<string, any> =>
  v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const asStringArray = (v: any): string[] =>
  Array.isArray(v) ? v.filter((i): i is string => typeof i === 'string') : [];
const joinList = (v: any) => {
  const list = asStringArray(v);
  return list.length ? list.join(', ') : null;
};

export default function BizDevLogisticsScreen() {
  const { user } = useAuth();
  const query = useBizDevLogisticsPartners(user?.id);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState<any | null>(null);
  const partners = useMemo(() => query.data ?? [], [query.data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return partners.filter((p: any) => {
      const match =
        !q ||
        (p.company_name || '').toLowerCase().includes(q) ||
        (p.registration_number || '').toLowerCase().includes(q) ||
        (p.company_email || '').toLowerCase().includes(q) ||
        (p.contact_person_name || '').toLowerCase().includes(q);
      return match && (status === 'all' || p.verification_status === status);
    });
  }, [partners, search, status]);

  const stats = useMemo(
    () => ({
      total: partners.length,
      pending: partners.filter((p: any) => p.verification_status === 'pending').length,
      approved: partners.filter((p: any) => p.verification_status === 'approved' && p.is_active).length,
      needsReview: partners.filter((p: any) => ['rejected', 'suspended'].includes(p.verification_status)).length,
    }),
    [partners]
  );

  if (query.isLoading) return <LoadingState label="Loading partners…" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Logistics Partners' }} />
      <View style={styles.headRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Logistics Partners</Text>
          <Text style={styles.subtitle}>Onboard and track logistics companies</Text>
        </View>
        <Pressable
          style={styles.addBtn}
          onPress={() => router.push('/business-developer/logistics/onboard' as never)}
        >
          <Ionicons name="add" size={16} color={colors.textOnPrimary} />
          <Text style={styles.addText}>Onboard</Text>
        </Pressable>
      </View>

      <View style={styles.counts}>
        <Count label="Total" value={stats.total} />
        <Count label="Pending" value={stats.pending} tone={colors.warning} />
        <Count label="Active" value={stats.approved} tone={colors.success} />
        <Count label="Needs Review" value={stats.needsReview} tone={colors.destructive} />
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search partners…"
          placeholderTextColor={colors.textFaint}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters}>
        {STATUS_FILTERS.map((s) => (
          <Pressable
            key={s}
            style={[styles.chip, status === s && styles.chipActive]}
            onPress={() => setStatus(s)}
          >
            <Text style={[styles.chipText, status === s && styles.chipTextActive]}>
              {s === 'all' ? 'All' : s.replace('_', ' ')}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {filtered.length === 0 ? (
        <EmptyState title="No partners" hint="Logistics partners you submit will appear here." />
      ) : (
        filtered.map((p: any) => (
          <Pressable key={p.id} style={styles.card} onPress={() => setSelected(p)}>
            <View style={styles.cardTop}>
              <Text style={styles.cardTitle} numberOfLines={1}>
                {p.company_name || 'Logistics Partner'}
              </Text>
              {p.verification_status ? <StatusBadge status={p.verification_status} /> : null}
            </View>
            <Text style={styles.meta} numberOfLines={1}>
              {[p.contact_person_name, p.company_email].filter(Boolean).join(' · ')}
            </Text>
            {p.registration_number ? (
              <Text style={styles.meta}>Reg: {p.registration_number}</Text>
            ) : null}
          </Pressable>
        ))
      )}

      {/* Web parity: partner detail dialog */}
      <Modal visible={!!selected} animationType="slide" transparent onRequestClose={() => setSelected(null)}>
        <View style={styles.sheetWrap}>
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle} numberOfLines={1}>{selected?.company_name}</Text>
              {selected?.verification_status ? <StatusBadge status={selected.verification_status} /> : null}
              <Pressable onPress={() => setSelected(null)} hitSlop={8} style={{ marginLeft: spacing.sm }}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>
            <ScrollView>{selected ? <PartnerDetail p={selected} /> : null}</ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function PartnerDetail({ p }: { p: any }) {
  const fleet = asRecord(p.fleet_details);
  const hours = asRecord(p.operating_hours);
  const dispatch = asRecord(fleet.dispatch_contact);
  const vehicleMix = Array.isArray(p.vehicle_types)
    ? p.vehicle_types
        .map((v: any) => {
          if (!v || typeof v !== 'object') return null;
          const count = Number(v.count || 0);
          return count > 0 ? `${v.label || v.type || 'Vehicle'}: ${count}` : null;
        })
        .filter(Boolean)
        .join(', ')
    : null;

  return (
    <>
      <Section title="Company">
        <Detail label="Registration Number" value={p.registration_number} />
        <Detail label="Tax ID" value={p.tax_id} />
        <Detail label="Email" value={p.company_email} />
        <Detail label="Phone" value={p.company_phone} />
        <Detail label="Website" value={p.website_url} />
        <Detail label="Total Vehicles" value={p.total_vehicles != null ? String(p.total_vehicles) : null} />
        <Detail label="Years in Operation" value={p.years_in_operation != null ? String(p.years_in_operation) : null} />
        <Detail label="Avg Daily Deliveries" value={p.average_daily_deliveries != null ? String(p.average_daily_deliveries) : null} />
      </Section>
      <Section title="Contact">
        <Detail label="Contact Person" value={p.contact_person_name} />
        <Detail label="Position" value={p.contact_person_position} />
        <Detail label="Contact Email" value={p.contact_person_email} />
        <Detail label="Contact Phone" value={p.contact_person_phone} />
        <Detail
          label="Address"
          value={[p.street_address, p.city, p.state, p.postal_code, p.country].filter(Boolean).join(', ') || null}
        />
      </Section>
      <Section title="Coverage">
        <Detail label="Service States" value={joinList(p.service_states)} />
        <Detail label="Service Cities" value={joinList(p.service_cities)} />
        <Detail label="Delivery Types" value={joinList(p.delivery_types)} />
        <Detail label="Specializations" value={joinList(p.specializations)} />
        <Detail label="Coverage Radius" value={p.coverage_radius_km ? `${p.coverage_radius_km} km` : null} />
        <Detail label="Operating Days" value={joinList(hours.days)} />
      </Section>
      <Section title="Fleet & Operations">
        <Detail label="Vehicle Mix" value={vehicleMix || null} />
        <Detail label="Ownership Model" value={fleet.vehicle_ownership_model ? String(fleet.vehicle_ownership_model) : null} />
        <Detail label="Drivers / Riders" value={fleet.driver_count != null ? String(fleet.driver_count) : null} />
        <Detail label="Loaders / Helpers" value={fleet.helper_count != null ? String(fleet.helper_count) : null} />
        <Detail label="Max Payload (kg)" value={fleet.max_payload_weight_kg != null ? String(fleet.max_payload_weight_kg) : null} />
        <Detail label="Max Volume (m³)" value={fleet.max_cargo_volume_m3 != null ? String(fleet.max_cargo_volume_m3) : null} />
        <Detail label="Max Cargo Length (m)" value={fleet.max_cargo_length_m != null ? String(fleet.max_cargo_length_m) : null} />
        <Detail
          label="Dispatch Contact"
          value={[dispatch.name, dispatch.phone].filter(Boolean).join(' · ') || null}
        />
        <Detail label="Emergency Contact" value={fleet.emergency_contact_phone ? String(fleet.emergency_contact_phone) : null} />
        <Detail label="Loading Equipment" value={joinList(fleet.loading_equipment)} />
        <Detail label="Packaging Support" value={joinList(fleet.packaging_support)} />
        <Detail label="Tracking Methods" value={joinList(fleet.tracking_methods)} />
        <Detail label="Proof of Delivery" value={joinList(fleet.proof_of_delivery)} />
        <Detail label="Certifications" value={joinList(p.certifications)} />
        <Detail label="Licenses / Permits" value={joinList(p.licenses)} />
      </Section>
      <Section title="Timeline">
        <Detail label="Submitted" value={formatDate(p.submitted_at || p.created_at)} />
        <Detail label="Last Updated" value={p.updated_at ? formatDate(p.updated_at) : null} />
        <Detail label="Approved / Verified" value={p.approved_at || p.verified_at ? formatDate(p.approved_at || p.verified_at) : null} />
        <Detail label="Rejected" value={p.rejected_at ? formatDate(p.rejected_at) : null} />
        <Detail label="Suspended" value={p.suspended_at ? formatDate(p.suspended_at) : null} />
      </Section>
      <View style={{ height: spacing.md }} />
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Detail({ label, value }: { label: string; value: string | null }) {
  if (value === null || value === undefined || value === '') return null;
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

function Count({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <View style={styles.count}>
      <Text style={[styles.countValue, tone ? { color: tone } : null]}>{value}</Text>
      <Text style={styles.countLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  addText: { ...typography.caption, color: colors.textOnPrimary, fontWeight: '600' },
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
  countValue: { ...typography.h3, color: colors.text },
  countLabel: { ...typography.micro, color: colors.textMuted },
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
  filters: { marginTop: spacing.sm },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    marginRight: spacing.sm,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.textMuted, textTransform: 'capitalize' },
  chipTextActive: { color: colors.textOnPrimary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { ...typography.bodyStrong, color: colors.text, flex: 1, marginRight: spacing.sm },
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
  sheetTitle: { ...typography.h3, color: colors.text, flex: 1, marginRight: spacing.sm },
  section: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  sectionTitle: { ...typography.bodyStrong, color: colors.text, marginBottom: spacing.xs },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  detailLabel: { ...typography.caption, color: colors.textMuted, flexShrink: 0 },
  detailValue: { ...typography.body, color: colors.text, flex: 1, textAlign: 'right', marginLeft: spacing.md },
});

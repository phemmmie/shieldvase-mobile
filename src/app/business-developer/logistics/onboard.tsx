import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { onboardLogisticsPartner } from '@/features/bizdev/queries';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/bizdev/LogisticsPartnerOnboard.tsx — submits the same
// structured payload to the bizdev_onboard_logistics_partner RPC, including
// vehicle_types counts, the nested fleet_details/operating_hours objects,
// option-grid multi-selects (labels, like web), and silent geo capture for
// metadata + audit_metadata. Web splits it into a wizard; mobile groups the
// same fields into sections.
const FLEET_OPTIONS = [
  { value: 'motorbike', label: 'Motorbikes / Dispatch Bikes' },
  { value: 'tricycle', label: 'Tricycles / Keke' },
  { value: 'car', label: 'Cars' },
  { value: 'suv', label: 'SUVs / Crossovers' },
  { value: 'minivan', label: 'Minivans / MPVs' },
  { value: 'cargo_van', label: 'Cargo Vans' },
  { value: 'pickup_truck', label: 'Pickup Trucks' },
  { value: 'box_truck', label: 'Box Trucks' },
  { value: 'flatbed_truck', label: 'Flatbed Trucks' },
  { value: 'tipper_truck', label: 'Tipper Trucks' },
  { value: 'tanker_truck', label: 'Tanker Trucks' },
  { value: 'refrigerated_truck', label: 'Refrigerated Trucks' },
  { value: 'crane_truck', label: 'Crane Trucks / Hiab' },
  { value: 'lowbed_trailer', label: 'Lowbed / Heavy Haulage Trailers' },
  { value: 'container_truck', label: 'Container / Articulated Trucks' },
];

const SERVICE_OPTIONS = [
  'Same Day', 'Next Day', 'Standard Delivery', 'Express Delivery',
  'Scheduled Delivery', 'Last-Mile Delivery', 'Inter-State Haulage',
  'International / Cross-Border', 'Vendor Pickup & Buyer Drop-Off',
  'Warehousing / Storage', 'Distribution & Multi-Drop',
  'Reverse Logistics / Returns', 'Port Clearance Support',
  'White-Glove / Assisted Delivery', 'Delivery + Installation Support',
];

const HANDLING_OPTIONS = [
  'Cement, aggregates & bulk construction',
  'Steel, timber, pipes & long materials',
  'Glass, tiles, sanitary ware & fragile finishing',
  'Paints, solvents & industrial chemicals',
  'Hazardous goods (permit required)',
  'Produce, grains & animal feed',
  'Fertilizers, pesticides & farm inputs',
  'Agricultural machinery & spare parts',
  'Cold chain, perishables & veterinary supplies',
  'Generators, solar, batteries & energy equipment',
  'Polymer resins, plastics & packaging materials',
  'Palletized warehouse cargo',
  'Oversized and heavy loads',
  'Secured and high-value cargo',
];

const EQUIPMENT_OPTIONS = [
  'Tail lift', 'Pallet jack', 'Forklift access', 'Mobile crane / crane support',
  'Winch / loading ramps', 'Straps, blankets & cargo nets',
  'Hand trucks / dollies', 'Temperature monitoring', 'Barcode / QR scanning',
];

const PACKAGING_OPTIONS = [
  'Palletizing', 'Crating', 'Shrink wrapping', 'Strapping', 'Labeling',
  'Delivery documentation',
];

const TRACKING_OPTIONS = [
  'GPS tracking', 'Fleet telematics', 'Driver mobile app',
  'Manual dispatch updates', 'API / system tracking',
];

const POD_OPTIONS = ['Signature', 'Photo evidence', 'OTP / code confirmation', 'Geotagged delivery'];

const OWNERSHIP_MODELS = [
  { value: 'owned', label: 'Owned fleet' },
  { value: 'leased', label: 'Leased fleet' },
  { value: 'partner_fleet', label: 'Partner / subcontracted fleet' },
  { value: 'mixed', label: 'Mixed fleet model' },
];

const OPERATING_DAYS = [
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
];

const TEXT_SECTIONS: {
  title: string;
  fields: { key: string; label: string; required?: boolean; numeric?: boolean; list?: boolean }[];
}[] = [
  {
    title: 'Company details',
    fields: [
      { key: 'company_name', label: 'Company name', required: true },
      { key: 'registration_number', label: 'Registration number', required: true },
      { key: 'tax_id', label: 'Tax ID' },
      { key: 'company_email', label: 'Company email', required: true },
      { key: 'company_phone', label: 'Company phone', required: true },
      { key: 'website_url', label: 'Website URL' },
      { key: 'years_in_operation', label: 'Years in operation', numeric: true },
    ],
  },
  {
    title: 'Address',
    fields: [
      { key: 'street_address', label: 'Street address', required: true },
      { key: 'city', label: 'City', required: true },
      { key: 'state', label: 'State', required: true },
      { key: 'postal_code', label: 'Postal code', required: true },
      { key: 'country', label: 'Country' },
      { key: 'latitude', label: 'Latitude', numeric: true },
      { key: 'longitude', label: 'Longitude', numeric: true },
    ],
  },
  {
    title: 'Contact person',
    fields: [
      { key: 'contact_person_name', label: 'Full name', required: true },
      { key: 'contact_person_position', label: 'Position' },
      { key: 'contact_person_email', label: 'Email', required: true },
      { key: 'contact_person_phone', label: 'Phone', required: true },
    ],
  },
  {
    title: 'Coverage',
    fields: [
      { key: 'service_states', label: 'Service states (comma separated)', list: true },
      { key: 'service_cities', label: 'Service cities (comma separated)', list: true },
      { key: 'coverage_radius_km', label: 'Coverage radius (km)', numeric: true },
      { key: 'average_daily_deliveries', label: 'Average daily deliveries', numeric: true },
    ],
  },
  {
    title: 'Fleet capacity',
    fields: [
      { key: 'driver_count', label: 'Drivers / riders', numeric: true },
      { key: 'helper_count', label: 'Loaders / helpers', numeric: true },
      { key: 'max_payload_weight_kg', label: 'Max payload (kg)', numeric: true },
      { key: 'max_cargo_volume_m3', label: 'Max volume (m³)', numeric: true },
      { key: 'max_cargo_length_m', label: 'Max cargo length (m)', numeric: true },
      { key: 'dispatch_contact_name', label: 'Dispatch contact name' },
      { key: 'dispatch_contact_email', label: 'Dispatch contact email' },
      { key: 'dispatch_contact_phone', label: 'Dispatch contact phone' },
      { key: 'emergency_contact_phone', label: 'Emergency contact phone' },
    ],
  },
  {
    title: 'Insurance',
    fields: [
      { key: 'insurance_provider', label: 'Insurance provider', required: true },
      { key: 'insurance_policy_number', label: 'Policy number', required: true },
      { key: 'insurance_expiry_date', label: 'Expiry date (YYYY-MM-DD)', required: true },
      { key: 'insurance_coverage_amount', label: 'Coverage amount', numeric: true },
    ],
  },
  {
    title: 'Bank details',
    fields: [
      { key: 'bank_name', label: 'Bank name', required: true },
      { key: 'account_number', label: 'Account number', required: true },
      { key: 'account_name', label: 'Account name', required: true },
      { key: 'bank_code', label: 'Bank code' },
    ],
  },
  {
    title: 'Other',
    fields: [
      { key: 'certifications', label: 'Certifications (comma separated)', list: true },
      { key: 'licenses', label: 'Licenses (comma separated)', list: true },
      { key: 'notes', label: 'Notes' },
    ],
  },
];

const REQUIRED_KEYS = TEXT_SECTIONS.flatMap((s) => s.fields.filter((f) => f.required).map((f) => f.key));

export default function LogisticsPartnerOnboardScreen() {
  const queryClient = useQueryClient();
  const { show } = useToast();
  const [form, setForm] = useState<Record<string, string>>({});
  const [fleetCounts, setFleetCounts] = useState<Record<string, string>>({});
  const [deliveryTypes, setDeliveryTypes] = useState<string[]>([]);
  const [specializations, setSpecializations] = useState<string[]>([]);
  const [operatingDays, setOperatingDays] = useState<string[]>([]);
  const [loadingEquipment, setLoadingEquipment] = useState<string[]>([]);
  const [packagingSupport, setPackagingSupport] = useState<string[]>([]);
  const [trackingMethods, setTrackingMethods] = useState<string[]>([]);
  const [proofOfDelivery, setProofOfDelivery] = useState<string[]>([]);
  const [ownershipModel, setOwnershipModel] = useState('');
  const [capturedGeo, setCapturedGeo] = useState<{ latitude: number | null; longitude: number | null }>({
    latitude: null,
    longitude: null,
  });
  const set = (k: string, v: string) => setForm((s) => ({ ...s, [k]: v }));
  const toggle = (list: string[], setList: (v: string[]) => void, item: string) =>
    setList(list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);

  // Web parity: silent geo capture — audit_metadata + street lat/lng prefill.
  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;
        const pos =
          (await Location.getLastKnownPositionAsync()) ??
          (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
        if (!pos) return;
        const { latitude, longitude } = pos.coords;
        setCapturedGeo({ latitude, longitude });
        setForm((s) => ({
          ...s,
          latitude: s.latitude || String(latitude),
          longitude: s.longitude || String(longitude),
        }));
      } catch {
        // Non-fatal.
      }
    })();
  }, []);

  const optionalNumber = (v: string | undefined) => (v?.trim() ? Number(v) : null);
  const splitList = (v: string | undefined) =>
    (v || '').split(',').map((x) => x.trim()).filter(Boolean);
  const fleetTotal = FLEET_OPTIONS.reduce(
    (sum, o) => sum + (parseInt(fleetCounts[o.value] || '0') || 0),
    0,
  );

  const onboard = useMutation({
    mutationFn: async () => {
      const vehicleTypes = FLEET_OPTIONS.map((o) => ({
        type: o.value,
        label: o.label,
        count: parseInt(fleetCounts[o.value] || '0') || 0,
      })).filter((v) => v.count > 0);

      const payload: Record<string, unknown> = {
        company_name: form.company_name?.trim(),
        registration_number: form.registration_number?.trim(),
        tax_id: form.tax_id || undefined,
        company_email: form.company_email?.trim(),
        company_phone: form.company_phone?.trim(),
        website_url: form.website_url || undefined,
        street_address: form.street_address?.trim(),
        city: form.city?.trim(),
        state: form.state?.trim(),
        postal_code: form.postal_code?.trim(),
        country: form.country || 'Nigeria',
        contact_person_name: form.contact_person_name?.trim(),
        contact_person_position: form.contact_person_position || undefined,
        contact_person_email: form.contact_person_email?.trim(),
        contact_person_phone: form.contact_person_phone?.trim(),
        total_vehicles: fleetTotal,
        vehicle_types: vehicleTypes,
        fleet_details: {
          vehicle_ownership_model: ownershipModel || null,
          max_payload_weight_kg: optionalNumber(form.max_payload_weight_kg),
          max_cargo_volume_m3: optionalNumber(form.max_cargo_volume_m3),
          max_cargo_length_m: optionalNumber(form.max_cargo_length_m),
          driver_count: optionalNumber(form.driver_count),
          helper_count: optionalNumber(form.helper_count),
          loading_equipment: loadingEquipment,
          packaging_support: packagingSupport,
          tracking_methods: trackingMethods,
          proof_of_delivery: proofOfDelivery,
          dispatch_contact: {
            name: form.dispatch_contact_name || null,
            email: form.dispatch_contact_email || null,
            phone: form.dispatch_contact_phone || null,
          },
          emergency_contact_phone: form.emergency_contact_phone || null,
        },
        service_states: splitList(form.service_states),
        service_cities: splitList(form.service_cities),
        coverage_radius_km: optionalNumber(form.coverage_radius_km),
        delivery_types: deliveryTypes,
        specializations,
        insurance_provider: form.insurance_provider?.trim(),
        insurance_policy_number: form.insurance_policy_number?.trim(),
        insurance_expiry_date: form.insurance_expiry_date,
        insurance_coverage_amount: optionalNumber(form.insurance_coverage_amount),
        bank_name: form.bank_name?.trim(),
        account_number: form.account_number?.trim(),
        account_name: form.account_name?.trim(),
        bank_code: form.bank_code || undefined,
        years_in_operation: optionalNumber(form.years_in_operation),
        average_daily_deliveries: optionalNumber(form.average_daily_deliveries),
        certifications: splitList(form.certifications),
        licenses: splitList(form.licenses),
        operating_hours: {
          days: operatingDays,
          opens_at: form.operating_hours_start || null,
          closes_at: form.operating_hours_end || null,
        },
        notes: form.notes || undefined,
        metadata: {
          street_latitude: form.latitude || null,
          street_longitude: form.longitude || null,
        },
        audit_metadata: {
          latitude: capturedGeo.latitude,
          longitude: capturedGeo.longitude,
        },
      };
      return onboardLogisticsPartner(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bizdev-logistics-partners'] });
      show('success', 'Logistics partner submitted for admin review');
      router.back();
    },
    onError: (e: any) => show('error', e?.message || 'Failed to onboard partner'),
  });

  const missingRequired = REQUIRED_KEYS.some((k) => !form[k]?.trim());

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Onboard Logistics Partner' }} />
      <Text style={styles.title}>Onboard Logistics Partner</Text>
      <Text style={styles.subtitle}>Submit a logistics company for admin verification</Text>

      {TEXT_SECTIONS.slice(0, 3).map((section) => (
        <View key={section.title} style={styles.card}>
          <Text style={styles.cardTitle}>{section.title}</Text>
          {section.fields.map((f) => (
            <View key={f.key}>
              <Text style={styles.fieldLabel}>
                {f.label}
                {f.required ? ' *' : ''}
              </Text>
              <TextInput
                style={styles.input}
                value={form[f.key] || ''}
                onChangeText={(t) => set(f.key, t)}
                placeholder={f.label}
                placeholderTextColor={colors.textFaint}
                keyboardType={f.numeric ? 'numeric' : 'default'}
                autoCapitalize="sentences"
              />
            </View>
          ))}
        </View>
      ))}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Fleet composition *</Text>
        <Text style={styles.hint}>Enter the count for each vehicle type (total: {fleetTotal})</Text>
        {FLEET_OPTIONS.map((o) => (
          <View key={o.value} style={styles.fleetRow}>
            <Text style={styles.fleetLabel} numberOfLines={1}>{o.label}</Text>
            <TextInput
              style={styles.fleetInput}
              value={fleetCounts[o.value] || ''}
              onChangeText={(t) => setFleetCounts((s) => ({ ...s, [o.value]: t.replace(/[^0-9]/g, '') }))}
              keyboardType="numeric"
              placeholder="0"
              placeholderTextColor={colors.textFaint}
            />
          </View>
        ))}
        <Text style={styles.fieldLabel}>Fleet ownership model</Text>
        <View style={styles.optionGrid}>
          {OWNERSHIP_MODELS.map((o) => (
            <Pressable
              key={o.value}
              style={[styles.optionChip, ownershipModel === o.value && styles.optionChipActive]}
              onPress={() => setOwnershipModel(ownershipModel === o.value ? '' : o.value)}
            >
              <Text style={[styles.optionText, ownershipModel === o.value && styles.optionTextActive]}>
                {o.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {TEXT_SECTIONS.slice(3, 4).map((section) => (
        <View key={section.title} style={styles.card}>
          <Text style={styles.cardTitle}>{section.title}</Text>
          {section.fields.map((f) => (
            <View key={f.key}>
              <Text style={styles.fieldLabel}>
                {f.label}
                {f.required ? ' *' : ''}
              </Text>
              <TextInput
                style={styles.input}
                value={form[f.key] || ''}
                onChangeText={(t) => set(f.key, t)}
                placeholder={f.label}
                placeholderTextColor={colors.textFaint}
                keyboardType={f.numeric ? 'numeric' : 'default'}
                autoCapitalize="sentences"
              />
            </View>
          ))}
          <OptionGrid title="Delivery types" options={SERVICE_OPTIONS} selected={deliveryTypes} onToggle={(i) => toggle(deliveryTypes, setDeliveryTypes, i)} />
          <OptionGrid title="Product handling / specializations" options={HANDLING_OPTIONS} selected={specializations} onToggle={(i) => toggle(specializations, setSpecializations, i)} />
        </View>
      ))}

      {TEXT_SECTIONS.slice(4, 5).map((section) => (
        <View key={section.title} style={styles.card}>
          <Text style={styles.cardTitle}>{section.title}</Text>
          {section.fields.map((f) => (
            <View key={f.key}>
              <Text style={styles.fieldLabel}>{f.label}</Text>
              <TextInput
                style={styles.input}
                value={form[f.key] || ''}
                onChangeText={(t) => set(f.key, t)}
                placeholder={f.label}
                placeholderTextColor={colors.textFaint}
                keyboardType={f.numeric ? 'numeric' : 'default'}
              />
            </View>
          ))}
          <OptionGrid title="Loading equipment" options={EQUIPMENT_OPTIONS} selected={loadingEquipment} onToggle={(i) => toggle(loadingEquipment, setLoadingEquipment, i)} />
          <OptionGrid title="Packaging support" options={PACKAGING_OPTIONS} selected={packagingSupport} onToggle={(i) => toggle(packagingSupport, setPackagingSupport, i)} />
          <OptionGrid title="Tracking methods" options={TRACKING_OPTIONS} selected={trackingMethods} onToggle={(i) => toggle(trackingMethods, setTrackingMethods, i)} />
          <OptionGrid title="Proof of delivery" options={POD_OPTIONS} selected={proofOfDelivery} onToggle={(i) => toggle(proofOfDelivery, setProofOfDelivery, i)} />
        </View>
      ))}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Operating hours</Text>
        <OptionGrid title="Operating days" options={OPERATING_DAYS} selected={operatingDays} onToggle={(i) => toggle(operatingDays, setOperatingDays, i)} />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.fieldLabel}>Opens at</Text>
            <TextInput
              style={styles.input}
              value={form.operating_hours_start || ''}
              onChangeText={(t) => set('operating_hours_start', t)}
              placeholder="08:00"
              placeholderTextColor={colors.textFaint}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.fieldLabel}>Closes at</Text>
            <TextInput
              style={styles.input}
              value={form.operating_hours_end || ''}
              onChangeText={(t) => set('operating_hours_end', t)}
              placeholder="18:00"
              placeholderTextColor={colors.textFaint}
            />
          </View>
        </View>
      </View>

      {TEXT_SECTIONS.slice(5).map((section) => (
        <View key={section.title} style={styles.card}>
          <Text style={styles.cardTitle}>{section.title}</Text>
          {section.fields.map((f) => (
            <View key={f.key}>
              <Text style={styles.fieldLabel}>
                {f.label}
                {f.required ? ' *' : ''}
              </Text>
              <TextInput
                style={styles.input}
                value={form[f.key] || ''}
                onChangeText={(t) => set(f.key, t)}
                placeholder={f.label}
                placeholderTextColor={colors.textFaint}
                keyboardType={f.numeric ? 'numeric' : 'default'}
                autoCapitalize="sentences"
              />
            </View>
          ))}
        </View>
      ))}

      <Text style={styles.hint}>
        Bank fields are stored for admin verification and settlement preparation; they are not shown
        in the BizDev partner list.
      </Text>

      <Button
        title="Submit partner"
        onPress={() => onboard.mutate()}
        disabled={onboard.isPending || missingRequired || fleetTotal === 0}
      />
    </ScrollView>
  );
}

function OptionGrid({
  title,
  options,
  selected,
  onToggle,
}: {
  title: string;
  options: string[];
  selected: string[];
  onToggle: (item: string) => void;
}) {
  return (
    <View style={{ marginTop: spacing.sm }}>
      <Text style={styles.fieldLabel}>{title}</Text>
      <View style={styles.optionGrid}>
        {options.map((o) => {
          const active = selected.includes(o);
          return (
            <Pressable
              key={o}
              style={[styles.optionChip, active && styles.optionChipActive]}
              onPress={() => onToggle(o)}
            >
              <Ionicons
                name={active ? 'checkbox' : 'square-outline'}
                size={14}
                color={active ? colors.primary : colors.textFaint}
              />
              <Text style={[styles.optionText, active && styles.optionTextActive]}>{o}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  cardTitle: { ...typography.h3, color: colors.text, marginBottom: spacing.sm },
  hint: { ...typography.caption, color: colors.textFaint, marginBottom: spacing.sm, marginTop: spacing.xs },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm, marginBottom: 4 },
  input: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  fleetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
    gap: spacing.sm,
  },
  fleetLabel: { ...typography.caption, color: colors.text, flex: 1 },
  fleetInput: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    width: 64,
    textAlign: 'center',
  },
  optionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  optionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    backgroundColor: colors.surface,
  },
  optionChipActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  optionText: { ...typography.caption, fontSize: 11, color: colors.textMuted },
  optionTextActive: { color: colors.primary, fontWeight: '600' },
});

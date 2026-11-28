import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { onboardLogisticsPartner } from '@/features/bizdev/queries';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/bizdev/LogisticsPartnerOnboard.tsx — submits the same
// payload shape to the bizdev_onboard_logistics_partner RPC. Web splits it
// into a multi-step wizard; mobile groups the fields into sections.
const SECTIONS: {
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
    title: 'Fleet & coverage',
    fields: [
      { key: 'total_vehicles', label: 'Total vehicles', required: true, numeric: true },
      { key: 'number_of_bikes', label: 'Bikes', numeric: true },
      { key: 'number_of_cars', label: 'Cars', numeric: true },
      { key: 'number_of_vans', label: 'Vans', numeric: true },
      { key: 'number_of_trucks', label: 'Trucks', numeric: true },
      { key: 'service_states', label: 'Service states (comma separated)', list: true },
      { key: 'service_cities', label: 'Service cities (comma separated)', list: true },
      { key: 'coverage_radius_km', label: 'Coverage radius (km)', numeric: true },
      { key: 'delivery_types', label: 'Delivery types (comma separated)', list: true },
      { key: 'average_daily_deliveries', label: 'Average daily deliveries', numeric: true },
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

const REQUIRED_KEYS = SECTIONS.flatMap((s) => s.fields.filter((f) => f.required).map((f) => f.key));

export default function LogisticsPartnerOnboardScreen() {
  const queryClient = useQueryClient();
  const { show } = useToast();
  const [form, setForm] = useState<Record<string, string>>({});
  const set = (k: string, v: string) => setForm((s) => ({ ...s, [k]: v }));

  const onboard = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {};
      SECTIONS.flatMap((s) => s.fields).forEach((f) => {
        const raw = (form[f.key] || '').trim();
        if (!raw) return;
        if (f.list) payload[f.key] = raw.split(',').map((x) => x.trim()).filter(Boolean);
        else if (f.numeric) payload[f.key] = Number(raw);
        else payload[f.key] = raw;
      });
      if (!payload.country) payload.country = 'Nigeria';
      return onboardLogisticsPartner(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bizdev-logistics-partners'] });
      show('success', 'Logistics partner submitted for verification');
      Alert.alert('Partner submitted', 'The logistics company has been submitted for admin verification.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    },
    onError: (e: any) => show('error', e?.message || 'Failed to submit partner'),
  });

  const missingRequired = REQUIRED_KEYS.some((k) => !(form[k] || '').trim());

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Onboard Logistics Partner' }} />
      <Text style={styles.title}>Onboard Logistics Partner</Text>
      <Text style={styles.subtitle}>Submit a logistics company for verification</Text>

      {SECTIONS.map((section) => (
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
              />
            </View>
          ))}
        </View>
      ))}

      <Button
        title="Submit for verification"
        onPress={() => onboard.mutate()}
        disabled={onboard.isPending || missingRequired}
      />
    </ScrollView>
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
});

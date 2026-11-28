import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/bizdev/VendorOnboard.tsx — vendor registration via the
// register-vendor edge function. Web splits this into a multi-step wizard;
// mobile groups the same fields into sections. Document upload and the
// silent geo-capture stay web-side for now (documented gap).
const SECTIONS: { title: string; fields: { key: string; label: string; required?: boolean; keyboard?: 'email-address' | 'phone-pad' | 'numeric' }[] }[] = [
  {
    title: 'Business details',
    fields: [
      { key: 'businessName', label: 'Business name', required: true },
      { key: 'businessCategory', label: 'Business category' },
      { key: 'registrationNumber', label: 'Registration number' },
      { key: 'description', label: 'Description' },
      { key: 'websiteUrl', label: 'Website URL' },
    ],
  },
  {
    title: 'Contact',
    fields: [
      { key: 'fullName', label: 'Contact person full name', required: true },
      { key: 'email', label: 'Business email', required: true, keyboard: 'email-address' },
      { key: 'phone', label: 'Phone', required: true, keyboard: 'phone-pad' },
      { key: 'contactPerson', label: 'Contact person' },
      { key: 'contactEmail', label: 'Contact email', keyboard: 'email-address' },
      { key: 'contactPhone', label: 'Contact phone', keyboard: 'phone-pad' },
    ],
  },
  {
    title: 'Location',
    fields: [
      { key: 'country', label: 'Country' },
      { key: 'state', label: 'State' },
      { key: 'city', label: 'City' },
      { key: 'address', label: 'Street address' },
      { key: 'postalCode', label: 'Postal code' },
      { key: 'digitalPostcode', label: 'Digital postcode' },
    ],
  },
  {
    title: 'Tax & compliance',
    fields: [
      { key: 'taxId', label: 'Tax ID' },
      { key: 'taxNumber', label: 'Tax number' },
      { key: 'establishedYear', label: 'Year established', keyboard: 'numeric' },
      { key: 'employeeCount', label: 'Employee count', keyboard: 'numeric' },
      { key: 'annualRevenue', label: 'Annual revenue', keyboard: 'numeric' },
      { key: 'certifications', label: 'Certifications (comma separated)' },
    ],
  },
];

export default function VendorOnboardScreen() {

  const queryClient = useQueryClient();
  const { show } = useToast();
  const [form, setForm] = useState<Record<string, string>>({});
  const set = (k: string, v: string) => setForm((s) => ({ ...s, [k]: v }));

  const onboard = useMutation({
    mutationFn: async () => {
      if (!form.email?.trim()) throw new Error('Business email address is required');
      const { data, error } = await supabase.functions.invoke('register-vendor', {
        body: {
          email: form.email,
          fullName: form.fullName,
          phone: form.phone,
          businessName: form.businessName,
          businessCategory: form.businessCategory || 'General',
          country: form.country,
          state: form.state,
          city: form.city,
          postalCode: form.postalCode,
          digitalPostcode: form.digitalPostcode,
          address: form.address,
          contactPerson: form.contactPerson || form.fullName,
          contactEmail: form.contactEmail || form.email,
          contactPhone: form.contactPhone || form.phone,
          websiteUrl: form.websiteUrl,
          taxId: form.taxId,
          registrationNumber: form.registrationNumber,
          taxNumber: form.taxNumber,
          establishedYear: form.establishedYear ? parseInt(form.establishedYear) : null,
          employeeCount: form.employeeCount ? parseInt(form.employeeCount) : null,
          annualRevenue: form.annualRevenue ? parseFloat(form.annualRevenue) : null,
          certifications: form.certifications
            ? form.certifications.split(',').map((c) => c.trim()).filter(Boolean)
            : null,
          description: form.description,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bizdev-vendors'] });
      show('success', 'Vendor application submitted for review');
      Alert.alert('Vendor onboarded', 'The application has been submitted for admin review.', [
        { text: 'View vendors', onPress: () => router.back() },
      ]);
    },
    onError: (e: any) => show('error', e?.message || 'Failed to onboard vendor'),
  });

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Onboard Vendor' }} />
      <Text style={styles.title}>Onboard New Vendor</Text>
      <Text style={styles.subtitle}>Register a new vendor to the platform</Text>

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
                keyboardType={f.keyboard || 'default'}
                autoCapitalize={f.keyboard === 'email-address' ? 'none' : 'sentences'}
              />
            </View>
          ))}
        </View>
      ))}

      <Text style={styles.note}>
        Document upload and on-site geolocation capture are completed during admin verification.
      </Text>

      <Button
        title="Submit application"
        onPress={() => onboard.mutate()}
        disabled={onboard.isPending || !form.email?.trim() || !form.businessName?.trim()}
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
  note: { ...typography.caption, color: colors.textFaint, marginTop: spacing.md, marginBottom: spacing.sm },
});

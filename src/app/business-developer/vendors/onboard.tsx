import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { useAuth } from '@/features/auth/AuthContext';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/bizdev/VendorOnboard.tsx — vendor registration via the
// register-vendor edge function. Web splits this into a multi-step wizard;
// mobile groups the same fields into sections. Document upload stays
// web-side for now (documented gap).
const MASTER_CATEGORIES = ['Construction', 'Polymers', 'Chemicals', 'Energy', 'Agriculture'] as const;
type MasterCategory = (typeof MASTER_CATEGORIES)[number];

const SECTIONS: { title: string; fields: { key: string; label: string; required?: boolean; keyboard?: 'email-address' | 'phone-pad' | 'numeric' }[] }[] = [
  {
    title: 'Business details',
    fields: [
      { key: 'businessName', label: 'Business name', required: true },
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
      { key: 'latitude', label: 'Latitude', keyboard: 'numeric' },
      { key: 'longitude', label: 'Longitude', keyboard: 'numeric' },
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

  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { show } = useToast();
  const [form, setForm] = useState<Record<string, string>>({});
  const set = (k: string, v: string) => setForm((s) => ({ ...s, [k]: v }));
  const [productCategories, setProductCategories] = useState<MasterCategory[]>([]);
  const [primaryCategory, setPrimaryCategory] = useState<MasterCategory | null>(null);
  const [capturedGeo, setCapturedGeo] = useState<{ latitude: number | null; longitude: number | null }>({
    latitude: null,
    longitude: null,
  });

  // Web parity: silent geo capture prefills the location fields (web's
  // LocationSelector + useSilentGeoCapture).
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
        // Non-fatal — fields stay manually editable.
      }
    })();
  }, []);

  const toggleCategory = (cat: MasterCategory) => {
    setProductCategories((sel) => {
      const has = sel.includes(cat);
      const next = has ? sel.filter((c) => c !== cat) : [...sel, cat];
      if (has && primaryCategory === cat) setPrimaryCategory(null);
      if (!has && !primaryCategory) setPrimaryCategory(cat);
      return next;
    });
  };

  const onboard = useMutation({
    mutationFn: async () => {
      if (!form.email?.trim()) throw new Error('Business email address is required');
      if (!form.businessName?.trim() || !form.fullName?.trim() || !form.phone?.trim())
        throw new Error('Business name, contact name and phone are required');
      if (productCategories.length === 0 || !primaryCategory)
        throw new Error('Select at least one product category and a primary category');
      const { data, error } = await supabase.functions.invoke('register-vendor', {
        body: {
          email: form.email,
          fullName: form.fullName,
          phone: form.phone,
          businessName: form.businessName,
          // Derive business_category from the primary product category (web parity).
          businessCategory: primaryCategory || productCategories[0] || 'General',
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
          latitude: form.latitude ? parseFloat(form.latitude) : null,
          longitude: form.longitude ? parseFloat(form.longitude) : null,
          capturedLatitude: capturedGeo.latitude,
          capturedLongitude: capturedGeo.longitude,
          bizdevUserId: user?.id,
          productCategories,
          primaryCategory,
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

      {SECTIONS.map((section, idx) => (
        <React.Fragment key={section.title}>
          <View style={styles.card}>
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
          {idx === 0 ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Product Categories *</Text>
              <Text style={styles.catHint}>
                Select the master categories this vendor will supply. RFQs in these categories will auto-route to them.
              </Text>
              {MASTER_CATEGORIES.map((cat) => {
                const checked = productCategories.includes(cat);
                const isPrimary = primaryCategory === cat;
                return (
                  <View key={cat} style={[styles.catRow, checked && styles.catRowActive]}>
                    <Pressable style={styles.catMain} onPress={() => toggleCategory(cat)}>
                      <Ionicons
                        name={checked ? 'checkbox' : 'square-outline'}
                        size={20}
                        color={checked ? colors.primary : colors.textFaint}
                      />
                      <Text style={styles.catName}>{cat}</Text>
                      {isPrimary ? (
                        <View style={styles.primaryBadge}>
                          <Text style={styles.primaryBadgeText}>Primary</Text>
                        </View>
                      ) : null}
                    </Pressable>
                    {checked && !isPrimary ? (
                      <Pressable onPress={() => setPrimaryCategory(cat)} hitSlop={8}>
                        <Text style={styles.setPrimary}>Set primary</Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : null}
        </React.Fragment>
      ))}

      <Text style={styles.note}>
        Document upload is completed during admin verification. Location is captured automatically when permitted.
      </Text>

      <Button
        title="Submit application"
        onPress={() => onboard.mutate()}
        disabled={
          onboard.isPending ||
          !form.email?.trim() ||
          !form.businessName?.trim() ||
          !form.fullName?.trim() ||
          !form.phone?.trim() ||
          productCategories.length === 0 ||
          !primaryCategory
        }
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
  catHint: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.sm },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginTop: spacing.xs,
    backgroundColor: colors.surface,
  },
  catRowActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft ?? colors.surface },
  catMain: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 },
  catName: { ...typography.body, color: colors.text },
  primaryBadge: {
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  primaryBadgeText: { ...typography.caption, fontSize: 10, color: colors.textOnPrimary, fontWeight: '700' },
  setPrimary: { ...typography.caption, color: colors.primary, fontWeight: '600' },
});

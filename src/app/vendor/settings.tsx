import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { useVendorProfile } from '@/features/vendor/queries';
import { updateVendorProfile } from '@/features/vendor/api';
import { LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/vendor/Settings.tsx → VendorSettingsContainer — editable
// vendor_profiles business fields (name, category, location, contacts).
const FIELDS: { key: string; label: string }[] = [
  { key: 'business_name', label: 'Business name' },
  { key: 'business_category', label: 'Business category' },
  { key: 'address', label: 'Address' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'country', label: 'Country' },
  { key: 'contact_phone', label: 'Contact phone' },
  { key: 'tax_id', label: 'Tax ID' },
];

export default function VendorSettingsScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { show } = useToast();
  const profileQuery = useVendorProfile(user?.id);
  // Edits-only map; fields fall back to profile values until edited.
  const [edits, setEdits] = useState<Record<string, string>>({});

  const save = useMutation({
    mutationFn: () => {
      const patch = Object.fromEntries(
        Object.entries(edits).filter(([, v]) => v.trim() !== '')
      );
      return updateVendorProfile(user!.id, patch);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vendor-profile'] });
      show('success', 'Settings saved');
    },
    onError: (e: any) => show('error', e?.message || 'Failed to save settings'),
  });

  if (profileQuery.isLoading) return <LoadingState label="Loading settings…" />;

  const profile = profileQuery.data;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Settings' }} />
      <Text style={styles.title}>Settings</Text>
      <Text style={styles.subtitle}>Account settings</Text>

      <View style={styles.card}>
        {profile?.vendor_id ? (
          <Text style={styles.vendorId}>Vendor ID: {profile.vendor_id}</Text>
        ) : null}
        {profile?.email ? <Text style={styles.meta}>Email: {profile.email}</Text> : null}
        {profile?.full_name ? <Text style={styles.meta}>Contact: {profile.full_name}</Text> : null}
      </View>

      {FIELDS.map((f) => (
        <View key={f.key} style={styles.field}>
          <Text style={styles.fieldLabel}>{f.label}</Text>
          <TextInput
            style={styles.input}
            value={edits[f.key] ?? (profileQuery.data as any)?.[f.key] ?? ''}
            onChangeText={(t) => setEdits((s) => ({ ...s, [f.key]: t }))}
            placeholder={f.label}
            placeholderTextColor={colors.textFaint}
          />
        </View>
      ))}

      <Button title="Save settings" onPress={() => save.mutate()} disabled={save.isPending} />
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
  vendorId: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted, marginTop: 4 },
  field: { marginTop: spacing.md },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginBottom: 4 },
  input: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
});

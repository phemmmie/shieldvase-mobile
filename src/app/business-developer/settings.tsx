import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { supabase } from '@/api/supabase';
import { LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/bizdev/Settings.tsx — bizdev_profiles edit (full name,
// phone, department), email shown read-only.
export default function BizDevSettingsScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { show } = useToast();
  const [edits, setEdits] = useState<Record<string, string>>({});

  const profileQuery = useQuery({
    queryKey: ['bizdev-profile-settings', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bizdev_profiles')
        .select('*')
        .eq('user_id', user!.id)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('bizdev_profiles')
        .update({
          full_name: edits.full_name ?? profileQuery.data?.full_name,
          phone: edits.phone ?? profileQuery.data?.phone,
          department: edits.department ?? profileQuery.data?.department,
        })
        .eq('user_id', user!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bizdev-profile-settings'] });
      show('success', 'Profile updated successfully');
    },
    onError: () => show('error', 'Failed to update profile'),
  });

  if (profileQuery.isLoading) return <LoadingState label="Loading settings…" />;
  const profile: any = profileQuery.data || {};

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Settings' }} />
      <Text style={styles.title}>Settings</Text>
      <Text style={styles.subtitle}>Manage your account settings</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Profile Information</Text>
        <Text style={styles.fieldLabel}>Email</Text>
        <View style={styles.readonly}>
          <Text style={styles.readonlyText}>{user?.email || '—'}</Text>
        </View>
        <Text style={styles.fieldLabel}>Full Name</Text>
        <TextInput
          style={styles.input}
          value={edits.full_name ?? profile.full_name ?? ''}
          onChangeText={(t) => setEdits((s) => ({ ...s, full_name: t }))}
          placeholder="Your full name"
          placeholderTextColor={colors.textFaint}
        />
        <Text style={styles.fieldLabel}>Phone Number</Text>
        <TextInput
          style={styles.input}
          value={edits.phone ?? profile.phone ?? ''}
          onChangeText={(t) => setEdits((s) => ({ ...s, phone: t }))}
          placeholder="+234 xxx xxx xxxx"
          placeholderTextColor={colors.textFaint}
          keyboardType="phone-pad"
        />
        <Text style={styles.fieldLabel}>Department</Text>
        <TextInput
          style={styles.input}
          value={edits.department ?? profile.department ?? ''}
          onChangeText={(t) => setEdits((s) => ({ ...s, department: t }))}
          placeholder="Your department"
          placeholderTextColor={colors.textFaint}
        />
        <Button title="Save changes" onPress={() => save.mutate()} disabled={save.isPending} />
      </View>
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
  readonly: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    opacity: 0.7,
  },
  readonlyText: { ...typography.body, color: colors.textMuted },
});

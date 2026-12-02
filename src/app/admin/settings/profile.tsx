import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';
import { LoadingState } from '@/components/States';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/features/auth/AuthContext';
import { colors, radius, spacing, typography } from '@/theme';

// Web parity: views/admin/settings/ProfilePage.tsx — admin_profiles self-edit
// (full_name/email/phone/department/avatar_url) + Account Information card +
// Site Branding tab (site_settings row key='site_branding'). Image uploads to
// the product-images bucket stay web-side (no image-picker in the binary).

type Branding = { site_name: string; favicon_url: string | null; logo_url: string | null };

function useAdminProfile(userId: string | null) {
  return useQuery({
    queryKey: ['admin-profile', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from('admin_profiles').select('*').eq('user_id', userId).single();
      if (error) throw error;
      return data;
    },
  });
}

function useSiteBranding() {
  return useQuery({
    queryKey: ['site-branding'],
    queryFn: async (): Promise<Branding> => {
      const { data, error } = await supabase
        .from('site_settings')
        .select('setting_value')
        .eq('setting_key', 'site_branding')
        .maybeSingle();
      if (error) throw error;
      return (data?.setting_value as Branding) ?? { site_name: 'ShieldVase Marketplace', favicon_url: null, logo_url: null };
    },
  });
}

const ago = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : 'Never');

export default function AdminProfileScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { show } = useToast();
  const [tab, setTab] = useState<'profile' | 'branding'>('profile');

  const profile = useAdminProfile(user?.id ?? null);
  const branding = useSiteBranding();

  const [form, setForm] = useState({ full_name: '', email: '', phone: '', department: '' });
  const [siteName, setSiteName] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingBranding, setSavingBranding] = useState(false);

  // Sync fetched data into the form during render (React-recommended
  // alternative to setState-in-effect).
  const [syncedProfile, setSyncedProfile] = useState(profile.data);
  if (profile.data !== syncedProfile) {
    setSyncedProfile(profile.data);
    if (profile.data) {
      setForm({
        full_name: profile.data.full_name ?? '',
        email: profile.data.email ?? '',
        phone: profile.data.phone ?? '',
        department: profile.data.department ?? '',
      });
    }
  }
  const [syncedBranding, setSyncedBranding] = useState(branding.data);
  if (branding.data !== syncedBranding) {
    setSyncedBranding(branding.data);
    if (branding.data) setSiteName(branding.data.site_name);
  }

  const saveProfile = async () => {
    if (!profile.data) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('admin_profiles')
        .update({
          full_name: form.full_name,
          email: form.email,
          phone: form.phone,
          department: form.department,
        })
        .eq('id', profile.data.id);
      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ['admin-profile'] });
      show('success', 'Profile updated successfully');
    } catch {
      show('error', 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const saveBranding = async () => {
    setSavingBranding(true);
    try {
      const value: Branding = { ...(branding.data ?? { favicon_url: null, logo_url: null }), site_name: siteName };
      const { error } = await supabase
        .from('site_settings')
        .upsert({
          setting_key: 'site_branding',
          setting_value: value,
          description: 'Site branding settings including favicon, logo, and site name',
          updated_at: new Date().toISOString(),
        }, { onConflict: 'setting_key' });
      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ['site-branding'] });
      show('success', 'Site branding updated successfully');
    } catch {
      show('error', 'Failed to update site branding');
    } finally {
      setSavingBranding(false);
    }
  };

  if (profile.isLoading) return <LoadingState label="Loading profile…" />;

  const p = profile.data;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Admin Profile' }} />
      <Text style={styles.title}>Admin Profile</Text>
      <Text style={styles.subtitle}>Manage your admin account and site branding</Text>

      <View style={styles.tabRow}>
        {(['profile', 'branding'] as const).map((t) => (
          <Pressable key={t} style={[styles.tabBtn, tab === t && styles.tabBtnOn]} onPress={() => setTab(t)}>
            <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>
              {t === 'profile' ? 'Profile' : 'Site Branding'}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'profile' ? (
        <>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Personal Details</Text>
            <Text style={styles.cardDesc}>Update your personal details and profile picture</Text>
            <View style={styles.avatarRow}>
              {p?.avatar_url ? (
                <Image source={{ uri: p.avatar_url }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.avatarFallback]}>
                  <Ionicons name="person" size={30} color={colors.textMuted} />
                </View>
              )}
              <Text style={styles.avatarNote}>Profile photo upload is available on the web dashboard.</Text>
            </View>
            {([
              ['full_name', 'Full Name'],
              ['email', 'Email Address'],
              ['phone', 'Phone Number'],
              ['department', 'Department'],
            ] as const).map(([key, label]) => (
              <View key={key}>
                <Text style={styles.fieldLabel}>{label}</Text>
                <TextInput
                  style={styles.input}
                  value={form[key]}
                  onChangeText={(t) => setForm((f) => ({ ...f, [key]: t }))}
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize={key === 'email' ? 'none' : 'sentences'}
                />
              </View>
            ))}
            <Button title={saving ? 'Saving…' : 'Save Changes'} onPress={saveProfile} disabled={saving} />
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Account Information</Text>
            <Text style={styles.cardDesc}>Read-only account details</Text>
            {([
              ['User ID', p?.user_id],
              ['Account Status', p?.is_active === false ? 'Inactive' : 'Active'],
              ['Role', p?.admin_role],
              ['Last Active', ago(p?.last_active)],
            ] as [string, string | null][]).map(([k, v]) => (
              <View key={k} style={styles.infoRow}>
                <Text style={styles.infoLabel}>{k}</Text>
                <Text style={styles.infoValue} numberOfLines={1}>{v ?? '—'}</Text>
              </View>
            ))}
          </View>
        </>
      ) : (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Site Branding</Text>
          <Text style={styles.cardDesc}>Configure site-wide branding including favicon and logo</Text>
          {branding.data?.logo_url && (
            <Image source={{ uri: branding.data.logo_url }} style={styles.logo} contentFit="contain" />
          )}
          <Text style={styles.fieldLabel}>Site Name</Text>
          <TextInput
            style={styles.input}
            value={siteName}
            onChangeText={setSiteName}
            placeholder="ShieldVase Marketplace"
            placeholderTextColor={colors.textMuted}
          />
          <Text style={styles.hint}>Logo and favicon uploads are handled on the web dashboard.</Text>
          <Button title={savingBranding ? 'Saving…' : 'Save Branding'} onPress={saveBranding} disabled={savingBranding} />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  tabRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.sm },
  tabBtn: {
    flex: 1, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
    paddingVertical: 8, alignItems: 'center', backgroundColor: colors.surface,
  },
  tabBtnOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { ...typography.caption, color: colors.textMuted, fontWeight: '600' },
  tabTextOn: { color: colors.textOnPrimary },
  card: {
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: spacing.md, marginTop: spacing.sm,
  },
  cardTitle: { ...typography.bodyStrong, color: colors.text },
  cardDesc: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.sm },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  avatar: { width: 56, height: 56, borderRadius: 28 },
  avatarFallback: { backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  avatarNote: { ...typography.caption, color: colors.textMuted, flex: 1 },
  fieldLabel: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm, marginBottom: 4 },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.sm, paddingVertical: 9, color: colors.text, backgroundColor: colors.background,
    marginBottom: spacing.xs,
  },
  hint: { ...typography.caption, color: colors.textMuted, fontStyle: 'italic', marginVertical: spacing.sm },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  infoLabel: { ...typography.caption, color: colors.textMuted },
  infoValue: { ...typography.body, color: colors.text, flexShrink: 1 },
  logo: { width: '100%', height: 48, marginVertical: spacing.sm },
});
